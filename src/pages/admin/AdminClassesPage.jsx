import { useState } from 'react';
import { CircleArrowUp, Pencil, School, X } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { getClassOverview, previewPromotion, removeClassSubject, renameClass, runPromotion } from '../../services/dataService';

// ============================================================================
// Administrator: see every class in one place, rename it, tidy its subjects, and promote the
// whole school at the end of the session.
// ============================================================================
export default function AdminClassesPage() {
  const data = useAsync(getClassOverview, []);
  return (
    <>
      <PageHeader title="Classes" description="Each class with its teacher, subjects and pupils. Add classes in Pupil records; set teachers on the Staff page." />
      <div className="space-y-6">
        <DataState state={data} label="Loading classes…">
          {(classes) =>
            classes.length === 0 ? (
              <Alert tone="info" title="No classes yet">Open Pupil records and tap the button to add Creche to Primary 6 in one go.</Alert>
            ) : (
              <>
                <PromotionCard classes={classes} onDone={data.reload} />
                {classes.map((cls) => <ClassCard key={cls.id} cls={cls} onChanged={data.reload} />)}
              </>
            )
          }
        </DataState>
      </div>
    </>
  );
}

function ClassCard({ cls, onChanged }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(cls.name);
  const [showPupils, setShowPupils] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onChanged();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby={`cls-${cls.id}`}>
      <CardHeader id={`cls-${cls.id}`} icon={School} title={cls.name} description={`${cls.pupils.length} pupil${cls.pupils.length === 1 ? '' : 's'} · Class teacher: ${cls.classTeacher ?? 'not set'}`} />
      <CardBody>
        {renaming ? (
          <div className="flex flex-wrap items-end gap-2">
            <TextField id={`rn-${cls.id}`} label="New class name" value={name} onChange={(e) => setName(e.target.value)} />
            <Button size="sm" loading={busy} onClick={async () => { if (await run(() => renameClass(cls.id, name))) setRenaming(false); }}>Save name</Button>
            <Button size="sm" variant="ghost" onClick={() => { setRenaming(false); setName(cls.name); }}>Cancel</Button>
          </div>
        ) : (
          <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setRenaming(true)}>Rename</Button>
        )}
        <div className="mt-3">
          <p className="text-sm font-semibold text-navy-900">Subjects</p>
          {cls.subjects.length === 0 ? (
            <p className="text-sm text-navy-700">None yet. Add them on the Results page.</p>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-2">
              {cls.subjects.map((s) => (
                <li key={s} className="flex items-center gap-1 rounded-full bg-navy-50 px-3 py-1 text-sm text-navy-800">
                  {s}
                  <button type="button" aria-label={`Remove ${s} from ${cls.name}`} disabled={busy} onClick={() => run(() => removeClassSubject(cls.id, s))} className="rounded-full p-0.5 hover:bg-navy-100"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className="mt-3 text-sm font-semibold text-marian-700 underline" aria-expanded={showPupils} onClick={() => setShowPupils((v) => !v)}>
          {showPupils ? 'Hide pupils' : 'Show pupils'}
        </button>
        {showPupils && (cls.pupils.length ? <ol className="mt-2 list-decimal pl-6 text-sm text-navy-800">{cls.pupils.map((p) => <li key={p.id}>{p.name}</li>)}</ol> : <p className="mt-2 text-sm text-navy-700">No pupils in this class.</p>)}
        {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
      </CardBody>
    </Card>
  );
}

function PromotionCard({ classes, onDone }) {
  const [open, setOpen] = useState(false);
  const [stay, setStay] = useState([]);
  const [plan, setPlan] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (id) => { setPlan(null); setStay((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="promo-title">
      <CardHeader id="promo-title" icon={CircleArrowUp} title="End-of-session promotion" description="Moves every class up one year. Do this once, after the last term’s results are final." />
      <CardBody>
        {result && (
          <Alert tone="success" title="Promotion done">
            {result.moved} pupil{result.moved === 1 ? '' : 's'} moved up and {result.graduated} graduated. Their logins were switched off. Past results, attendance and payments are kept.
          </Alert>
        )}
        {!open ? (
          <Button variant="secondary" icon={CircleArrowUp} onClick={() => { setOpen(true); setResult(null); }}>Start promotion</Button>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-navy-800">Tick any pupil who will <strong>repeat</strong> their class. Everyone else moves up. Pupils in the last class graduate and can no longer sign in.</p>
            {classes.filter((c) => c.pupils.length).map((c) => (
              <fieldset key={c.id}>
                <legend className="text-xs font-bold uppercase tracking-wide text-navy-600">{c.name}</legend>
                <div className="mt-1 grid gap-1 sm:grid-cols-2">
                  {c.pupils.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm text-navy-800">
                      <input type="checkbox" checked={stay.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {plan && (
              <div role="status" className="rounded-lg bg-navy-50 p-3 text-sm text-navy-900">
                <p className="font-semibold">This will happen:</p>
                <ul className="mt-1 list-disc pl-5">
                  {plan.steps.map((s) => (
                    <li key={s.fromId}>{s.fromName}: {s.count} {s.toName ? `move to ${s.toName}` : 'graduate'}{s.staying ? `, ${s.staying} repeat` : ''}</li>
                  ))}
                </ul>
              </div>
            )}
            {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" loading={busy && !plan} onClick={() => run(async () => setPlan(await previewPromotion(stay)))}>Preview</Button>
              {plan && (
                <Button loading={busy} onClick={() => run(async () => { setResult(await runPromotion(stay)); setOpen(false); setPlan(null); setStay([]); onDone(); })}>Yes, promote now</Button>
              )}
              <Button variant="ghost" onClick={() => { setOpen(false); setPlan(null); setStay([]); }}>Cancel</Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
