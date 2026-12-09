import { useState } from 'react';
import { Copy, KeyRound, UserCog, UserPlus } from 'lucide-react';
import { Alert, Badge, Button, Card, CardBody, CardHeader, SelectField, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { createStaff, getAssignments, getStaff, resetStaffPassword, saveAssignments, setStaffActive } from '../../services/dataService';

const STATE = {
  never: { tone: 'warning', label: 'Not signed in yet' },
  active: { tone: 'success', label: 'Active' },
  locked: { tone: 'danger', label: 'Locked' },
  inactive: { tone: 'neutral', label: 'Deactivated' },
};
const ROLE_LABEL = { teacher: 'Teacher', admin: 'Administrator', parent: 'Parent' };

// ============================================================================
// Administrator: create teacher (and administrator) accounts, give each a temporary
// password, and choose which classes and subjects each teacher handles.
// ============================================================================
export default function AdminStaffPage() {
  const staff = useAsync(getStaff, []);
  const [issued, setIssued] = useState(null); // the password just made: kept in memory only
  const [version, setVersion] = useState(0); // bumps when staff change, so the teacher lists below refresh
  const changed = () => {
    staff.reload();
    setVersion((n) => n + 1);
  };

  return (
    <>
      <PageHeader title="Staff" subtitle="Create accounts for teachers and administrators, and choose who teaches which class." />
      <div className="space-y-6">
        <AddStaffForm onAdded={(credentials) => { setIssued(credentials); changed(); }} />
        {issued && <IssuedCard credentials={issued} onClear={() => setIssued(null)} />}
        <DataState state={staff} label="Loading staff…">
          {(rows) => <StaffTable rows={rows} onChanged={changed} onIssued={setIssued} />}
        </DataState>
        <Assignments key={version} onSaved={staff.reload} />
      </div>
    </>
  );
}

function AddStaffForm({ onAdded }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('teacher');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) return setError('Enter the person’s full name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    setError('');
    try {
      const { credentials } = await createStaff(name.trim(), email.trim(), role);
      onAdded(credentials);
      setName('');
      setEmail('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="add-staff-title">
      <CardHeader id="add-staff-title" icon={UserPlus} title="Add a staff account" description="They sign in with this email and the temporary password, then choose their own." />
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField id="s-name" label="Full name" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} disabled={busy} autoComplete="off" />
          <TextField id="s-email" label="Email (their login)" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} disabled={busy} autoComplete="off" />
          <SelectField id="s-role" label="Role" value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
            <option value="teacher">Teacher</option>
            <option value="admin">Administrator (sees everything)</option>
          </SelectField>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <Button type="submit" size="lg" icon={UserPlus} loading={busy} className="w-full sm:w-auto">{busy ? 'Creating…' : 'Create account'}</Button>
      </form>
    </Card>
  );
}

export function IssuedCard({ credentials, onClear }) {
  const [note, setNote] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${credentials.name}\nLogin: ${credentials.email}\nTemporary password: ${credentials.password}`);
      setNote('Copied.');
    } catch {
      setNote('Your browser blocked copying. Select the text instead.');
    }
  };
  return (
    <Alert tone="success" title={`Give this to ${credentials.name} now`}>
      <p className="text-sm">This password is shown <strong>once</strong> and is not stored anywhere you can read. If it is lost, use <em>New password</em> in the table.</p>
      <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="font-semibold">Role</dt><dd>{ROLE_LABEL[credentials.role]}</dd>
        <dt className="font-semibold">Login (email)</dt><dd className="font-mono">{credentials.email}</dd>
        <dt className="font-semibold">Temporary password</dt><dd className="font-mono font-bold">{credentials.password}</dd>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" icon={Copy} onClick={copy}>Copy</Button>
        <Button size="sm" variant="ghost" onClick={onClear}>I have given it. Hide.</Button>
        <span role="status" className="text-sm">{note}</span>
      </div>
    </Alert>
  );
}

function StaffTable({ rows, onChanged, onIssued }) {
  const [busyId, setBusyId] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [messages, setMessages] = useState({});
  const say = (id, text) => setMessages((m) => ({ ...m, [id]: text }));

  const run = async (row, action) => {
    setBusyId(row.id);
    say(row.id, '');
    try {
      await action();
      onChanged();
    } catch (err) {
      say(row.id, err.message);
    } finally {
      setBusyId(null);
      setConfirming(null);
    }
  };

  return (
    <Card aria-labelledby="staff-title">
      <CardHeader id="staff-title" icon={UserCog} title="Staff accounts" />
      <CardBody>
        {rows.length === 0 ? (
          <p className="text-sm text-navy-700">No staff accounts yet.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {rows.map((row) => {
              const state = STATE[row.state] ?? STATE.active;
              return (
                <li key={row.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-navy-900">{row.name}{row.isYou ? ' (you)' : ''}</p>
                      <p className="text-sm text-navy-700">{ROLE_LABEL[row.role]} · {row.email}</p>
                      {row.duties.length > 0 && <p className="mt-1 text-xs text-navy-600">{row.duties.join(' · ')}</p>}
                    </div>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {confirming === `reset:${row.id}` ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-navy-50 p-2">
                        <span className="text-sm text-navy-800">Make a new temporary password for {row.name}? The old one stops working.</span>
                        <Button size="sm" loading={busyId === row.id} onClick={() => run(row, async () => onIssued(await resetStaffPassword(row.id)))}>Yes, make new</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setConfirming(`reset:${row.id}`)}>New password</Button>
                    )}
                    {!row.isYou && (
                      <Button size="sm" variant="ghost" loading={busyId === row.id && confirming !== `reset:${row.id}`} onClick={() => run(row, () => setStaffActive(row.id, row.state === 'inactive'))}>
                        {row.state === 'inactive' ? 'Reactivate' : 'Deactivate'}
                      </Button>
                    )}
                  </div>
                  {messages[row.id] && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{messages[row.id]}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

// ------------------------------------------------------------- who teaches what

function Assignments({ onSaved }) {
  const data = useAsync(getAssignments, []);
  return (
    <DataState state={data} label="Loading classes…">
      {({ teachers, classes }) =>
        classes.length === 0 ? (
          <Alert tone="info" title="No classes yet">Add the classes first in Pupil records.</Alert>
        ) : teachers.length === 0 ? (
          <Alert tone="info" title="No teachers yet">Create a teacher account above, then choose who teaches each class here.</Alert>
        ) : (
          <AssignmentCard classes={classes} teachers={teachers} onSaved={onSaved} />
        )
      }
    </DataState>
  );
}

function AssignmentCard({ classes, teachers, onSaved }) {
  const [classId, setClassId] = useState(classes[0].id);
  return (
    <Card aria-labelledby="assign-title">
      <CardHeader id="assign-title" icon={UserCog} title="Who teaches what" description="The class teacher takes the register and can enter every subject. A subject teacher enters only their own subject." />
      <CardBody>
        <SelectField id="as-class" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className="sm:max-w-xs">
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <ClassAssignment key={classId} cls={classes.find((c) => c.id === classId)} teachers={teachers} onSaved={onSaved} />
      </CardBody>
    </Card>
  );
}

function ClassAssignment({ cls, teachers, onSaved }) {
  const [classTeacher, setClassTeacher] = useState(cls.classTeacherId ?? '');
  const [bySubject, setBySubject] = useState(Object.fromEntries(cls.subjectTeachers.map((s) => [s.subject, s.teacherId])));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ tone: '', text: '' });

  const save = async () => {
    setBusy(true);
    setMessage({ tone: '', text: '' });
    try {
      const subjectTeachers = cls.subjects.filter((s) => bySubject[s]).map((s) => ({ subject: s, teacherId: bySubject[s] }));
      await saveAssignments(cls.id, classTeacher || null, subjectTeachers);
      setMessage({ tone: 'ok', text: `Saved for ${cls.name}.` });
      onSaved?.();
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const options = [<option key="none" value="">Nobody yet</option>, ...teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)];
  return (
    <div className="mt-4 space-y-4">
      <SelectField id="as-ct" label="Class teacher" value={classTeacher} onChange={(e) => { setClassTeacher(e.target.value); setMessage({ tone: '', text: '' }); }} disabled={busy} className="sm:max-w-xs">
        {options}
      </SelectField>
      {cls.subjects.length === 0 ? (
        <p className="text-sm text-navy-700">This class has no subjects yet. Add them on the Results page, then come back to choose a teacher for each subject.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {cls.subjects.map((subject) => (
            <SelectField key={subject} id={`as-${subject}`} label={subject} value={bySubject[subject] ?? ''} onChange={(e) => { setBySubject((m) => ({ ...m, [subject]: e.target.value })); setMessage({ tone: '', text: '' }); }} disabled={busy}>
              {options}
            </SelectField>
          ))}
        </div>
      )}
      {message.text && <p role={message.tone === 'bad' ? 'alert' : 'status'} className={`text-sm font-semibold ${message.tone === 'bad' ? 'text-red-700' : 'text-green-800'}`}>{message.text}</p>}
      <Button size="lg" loading={busy} onClick={save}>{busy ? 'Saving…' : 'Save assignments'}</Button>
    </div>
  );
}
