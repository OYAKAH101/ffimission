import { useMemo, useState } from 'react';
import { KeyRound, UserPlus, Users } from 'lucide-react';
import { Alert, Badge, Button, Card, CardBody, CardHeader, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { createParent, getAdminPupils, getParents, resetParentPassword, setParentActive, setParentChildren } from '../../services/dataService';
import { IssuedCard } from './AdminStaffPage';

const STATE = {
  never: { tone: 'warning', label: 'Not signed in yet' },
  active: { tone: 'success', label: 'Active' },
  locked: { tone: 'danger', label: 'Locked' },
  inactive: { tone: 'neutral', label: 'Deactivated' },
};

// ============================================================================
// Administrator: create parent accounts and choose which children each parent sees.
// ============================================================================
export default function AdminParentsPage() {
  const parents = useAsync(getParents, []);
  const pupils = useAsync(getAdminPupils, []);
  const [issued, setIssued] = useState(null);

  return (
    <>
      <PageHeader title="Parents" description="Give each parent a login and link their children. A parent sees only the children linked here." />
      <div className="space-y-6">
        {issued && <IssuedCard credentials={issued} onClear={() => setIssued(null)} />}
        <DataState state={pupils} label="Loading pupils…">
          {(list) =>
            list.length === 0 ? (
              <Alert tone="info" title="No pupils yet">Add pupils first in Pupil records, then come back to create their parents.</Alert>
            ) : (
              <>
                <AddParentForm pupils={list} onAdded={(c) => { setIssued(c); parents.reload(); }} />
                <DataState state={parents} label="Loading parents…">
                  {(rows) => <ParentList rows={rows} pupils={list} onChanged={parents.reload} onIssued={setIssued} />}
                </DataState>
              </>
            )
          }
        </DataState>
      </div>
    </>
  );
}

// Checkbox list of pupils, grouped by class.
function ChildPicker({ pupils, selected, onChange }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const p of pupils) map.set(p.className || 'Not assigned', [...(map.get(p.className || 'Not assigned') ?? []), p]);
    return [...map.entries()];
  }, [pupils]);
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-navy-900">Children ({selected.length} chosen)</legend>
      {groups.map(([cls, list]) => (
        <div key={cls}>
          <p className="text-xs font-bold uppercase tracking-wide text-navy-600">{cls}</p>
          <div className="mt-1 grid gap-1 sm:grid-cols-2">
            {list.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm text-navy-800">
                <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} />
                {p.name}
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

function AddParentForm({ pupils, onAdded }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [kids, setKids] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) return setError('Enter the parent’s full name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (kids.length === 0) return setError('Choose at least one child.');
    setBusy(true);
    setError('');
    try {
      const { credentials } = await createParent(name.trim(), email.trim(), kids);
      onAdded(credentials);
      setName('');
      setEmail('');
      setKids([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="add-parent-title">
      <CardHeader id="add-parent-title" icon={UserPlus} title="Add a parent account" description="They sign in with this email and a temporary password, then choose their own." />
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="pa-name" label="Parent’s full name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField id="pa-email" label="Email (their login)" autoComplete="off" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <ChildPicker pupils={pupils} selected={kids} onChange={setKids} />
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <Button type="submit" loading={busy} icon={UserPlus}>Create parent account</Button>
      </form>
    </Card>
  );
}

function ParentList({ rows, pupils, onChanged, onIssued }) {
  const [busyId, setBusyId] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [editing, setEditing] = useState(null); // { id, kids }
  const [messages, setMessages] = useState({});

  const run = async (row, action) => {
    setBusyId(row.id);
    setMessages((m) => ({ ...m, [row.id]: '' }));
    try {
      await action();
      onChanged();
    } catch (err) {
      setMessages((m) => ({ ...m, [row.id]: err.message }));
    } finally {
      setBusyId(null);
      setConfirming(null);
    }
  };

  return (
    <Card aria-labelledby="parents-title">
      <CardHeader id="parents-title" icon={Users} title="Parent accounts" />
      <CardBody>
        {rows.length === 0 ? (
          <p className="text-sm text-navy-700">No parent accounts yet.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {rows.map((row) => {
              const state = STATE[row.state] ?? STATE.active;
              const isEditing = editing?.id === row.id;
              return (
                <li key={row.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-navy-900">{row.name}</p>
                      <p className="text-sm text-navy-700">{row.email}</p>
                      <p className="mt-1 text-xs text-navy-600">
                        {row.children.length ? row.children.map((c) => `${c.name} (${c.className})`).join(' · ') : 'No children linked'}
                      </p>
                    </div>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </div>
                  {isEditing ? (
                    <div className="mt-3 space-y-3 rounded-lg bg-navy-50 p-3">
                      <ChildPicker pupils={pupils} selected={editing.kids} onChange={(kids) => setEditing({ id: row.id, kids })} />
                      <div className="flex gap-2">
                        <Button size="sm" loading={busyId === row.id} disabled={editing.kids.length === 0} onClick={() => run(row, async () => { await setParentChildren(row.id, editing.kids); setEditing(null); })}>Save children</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setEditing({ id: row.id, kids: row.children.map((c) => c.id) })}>Edit children</Button>
                      {confirming === `reset:${row.id}` ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-navy-50 p-2">
                          <span className="text-sm text-navy-800">Make a new temporary password for {row.name}? The old one stops working.</span>
                          <Button size="sm" loading={busyId === row.id} onClick={() => run(row, async () => onIssued(await resetParentPassword(row.id)))}>Yes, make new</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setConfirming(`reset:${row.id}`)}>New password</Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => run(row, () => setParentActive(row.id, row.state === 'inactive'))}>
                        {row.state === 'inactive' ? 'Reactivate' : 'Deactivate'}
                      </Button>
                    </div>
                  )}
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
