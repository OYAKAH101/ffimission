import { useState } from 'react';
import { NotebookPen, Trash2 } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, SelectField, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { addHomework, deleteHomework, getHomework, getRecordClasses } from '../../services/dataService';
import { formatShortDate } from '../../utils/format';

const todayText = () => new Date().toLocaleDateString('en-CA');

// Teachers and the administrator: set homework for a class. Pupils and their parents see it on their dashboards.
export default function HomeworkPage() {
  const info = useAsync(getRecordClasses, []);
  return (
    <>
      <PageHeader title="Homework" subtitle="Set homework for a class. Pupils and their parents see it on their dashboards." />
      <DataState state={info} label="Loading your classes…">
        {(data) =>
          data.classes.length === 0 ? (
            <Alert tone="info" title="No classes yet">You are not assigned to a class yet. The administrator assigns classes on the Staff page.</Alert>
          ) : (
            <Content classes={data.classes} />
          )
        }
      </DataState>
    </>
  );
}

function Content({ classes }) {
  const [classId, setClassId] = useState(classes[0].id);
  return (
    <div className="space-y-6">
      <Card>
        <div className="p-5">
          <SelectField id="hw-class" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className="sm:max-w-xs">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </div>
      </Card>
      <ClassHomework key={classId} classId={classId} />
    </div>
  );
}

function ClassHomework({ classId }) {
  const data = useAsync(() => getHomework(classId), [classId]);
  return (
    <DataState state={data} label="Loading homework…">
      {({ subjects, homework }) => (
        <>
          {subjects.length === 0 ? (
            <Alert tone="info" title="No subjects for this class yet">Add the class’s subjects first on the Results page, then come back to set homework.</Alert>
          ) : (
            <AddForm classId={classId} subjects={subjects} onAdded={data.reload} />
          )}
          <List classId={classId} rows={homework} onChanged={data.reload} />
        </>
      )}
    </DataState>
  );
}

function AddForm({ classId, subjects, onAdded }) {
  const [subject, setSubject] = useState(subjects[0]);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(todayText());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      await addHomework(classId, { subject, title, due });
      setTitle('');
      setDone('Homework saved. Pupils and parents can see it now.');
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="hw-add-title">
      <CardHeader id="hw-add-title" icon={NotebookPen} title="Set homework" />
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="hw-subject" label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={busy}>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </SelectField>
          <div>
            <label htmlFor="hw-due" className="mb-1.5 block text-sm font-semibold text-navy-900">Due on</label>
            <input id="hw-due" type="date" value={due} min={todayText()} disabled={busy} onChange={(e) => e.target.value && setDue(e.target.value)}
              className="h-12 w-full rounded-lg border border-navy-400 bg-white px-3 text-base text-navy-900 focus:border-navy-700 focus:outline-2 focus:outline-marian-500/50" />
          </div>
        </div>
        <TextField id="hw-title" label="What must the pupils do?" value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} maxLength={300} disabled={busy} autoComplete="off" />
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        {done && <p role="status" className="text-sm font-semibold text-green-800">{done}</p>}
        <Button type="submit" loading={busy}>Save homework</Button>
      </form>
    </Card>
  );
}

function List({ classId, rows, onChanged }) {
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const remove = async (id) => {
    setBusy(true);
    setError('');
    try {
      await deleteHomework(classId, id);
      setConfirming(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="hw-list-title">
      <CardHeader id="hw-list-title" icon={NotebookPen} title="Homework for this class" />
      <CardBody>
        {rows.length === 0 ? (
          <p className="text-sm text-navy-700">No homework set yet.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {rows.map((h) => (
              <li key={h.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-bold text-navy-900">{h.subject}</p>
                  <p className="text-sm text-navy-800">{h.title}</p>
                  <p className="text-xs text-navy-600">Due {formatShortDate(h.due)}</p>
                </div>
                {h.mine &&
                  (confirming === h.id ? (
                    <span className="flex items-center gap-2 text-sm">
                      Remove?
                      <Button size="sm" loading={busy} onClick={() => remove(h.id)}>Yes</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>No</Button>
                    </span>
                  ) : (
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirming(h.id)} aria-label={`Remove ${h.subject} homework`}>Remove</Button>
                  ))}
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
      </CardBody>
    </Card>
  );
}
