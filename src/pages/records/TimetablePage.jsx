import { useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, SelectField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { getRecordClasses, getTimetable, saveTimetable } from '../../services/dataService';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// Class teacher or administrator: type the week's lessons for a class. Pupils and parents see it.
export default function TimetablePage() {
  const info = useAsync(getRecordClasses, []);
  return (
    <>
      <PageHeader title="Timetable" subtitle="Set the weekly lessons for a class. Pupils and their parents see it on their pages." />
      <DataState state={info} label="Loading your classes…">
        {(data) => {
          const mine = data.classes.filter((c) => c.canManage);
          return mine.length === 0 ? (
            <Alert tone="info" title="No classes to manage">Only a class teacher or the administrator can set a timetable. Ask the administrator to make you class teacher on the Staff page.</Alert>
          ) : (
            <Content classes={mine} />
          );
        }}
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
          <SelectField id="tt-class" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className="sm:max-w-xs">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </div>
      </Card>
      <ClassTimetable key={classId} classId={classId} />
    </div>
  );
}

function ClassTimetable({ classId }) {
  const data = useAsync(() => getTimetable(classId), [classId]);
  return <DataState state={data} label="Loading timetable…">{(d) => <Editor classId={classId} subjects={d.subjects} initial={d.entries} />}</DataState>;
}

function Editor({ classId, subjects, initial }) {
  const [entries, setEntries] = useState(initial.map((e, i) => ({ ...e, key: i })));
  const [next, setNext] = useState(initial.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const touch = () => { setError(''); setDone(''); };

  const add = (day) => { touch(); setEntries((l) => [...l, { key: next, day, time: '', subject: subjects[0] ?? '' }]); setNext((n) => n + 1); };
  const change = (key, patch) => { touch(); setEntries((l) => l.map((e) => (e.key === key ? { ...e, ...patch } : e))); };
  const remove = (key) => { touch(); setEntries((l) => l.filter((e) => e.key !== key)); };
  // Copies one day's lessons to every other day: most schools run the same times each day.
  const copyDay = (day) => {
    touch();
    const source = entries.filter((e) => e.day === day);
    let k = next;
    const copies = DAYS.filter((d) => d !== day).flatMap((d) => source.map((e) => ({ key: k++, day: d, time: e.time, subject: e.subject })));
    setNext(k);
    setEntries([...source, ...copies]);
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setDone('');
    try {
      const order = (e) => DAYS.indexOf(e.day);
      const sorted = entries.map((e, i) => ({ e, i })).sort((a, b) => order(a.e) - order(b.e) || a.i - b.i).map(({ e }) => e);
      await saveTimetable(classId, sorted.map(({ day, time, subject }) => ({ day, time, subject })));
      setDone('Timetable saved. Pupils and parents can see it now.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {subjects.length === 0 && <Alert tone="info" title="No subjects for this class yet">Add the subjects first on the Results page. Then you can pick them from a list here.</Alert>}
      {DAYS.map((day) => {
        const rows = entries.filter((e) => e.day === day);
        return (
          <Card key={day} aria-labelledby={`tt-${day}`}>
            <CardHeader id={`tt-${day}`} icon={CalendarDays} title={day} />
            <CardBody>
              {rows.length === 0 && <p className="text-sm text-navy-700">No lessons yet.</p>}
              <ul className="space-y-3">
                {rows.map((e) => (
                  <li key={e.key} className="flex flex-wrap items-end gap-2">
                    <div>
                      <label htmlFor={`t-${e.key}`} className="mb-1 block text-xs font-semibold text-navy-800">Time</label>
                      <input id={`t-${e.key}`} value={e.time} onChange={(ev) => change(e.key, { time: ev.target.value })} placeholder="8:00 – 8:40" maxLength={20}
                        className="h-11 w-40 rounded-lg border border-navy-400 bg-white px-3 text-base text-navy-900 focus:border-navy-700 focus:outline-2 focus:outline-marian-500/50" />
                    </div>
                    <div className="min-w-[10rem] flex-1">
                      <label htmlFor={`s-${e.key}`} className="mb-1 block text-xs font-semibold text-navy-800">Subject</label>
                      <input id={`s-${e.key}`} list={`subj-${classId}`} value={e.subject} onChange={(ev) => change(e.key, { subject: ev.target.value })} maxLength={60}
                        className="h-11 w-full rounded-lg border border-navy-400 bg-white px-3 text-base text-navy-900 focus:border-navy-700 focus:outline-2 focus:outline-marian-500/50" />
                    </div>
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(e.key)} aria-label={`Remove ${day} ${e.time} ${e.subject}`}>Remove</Button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => add(day)}>Add a lesson</Button>
                {rows.length > 0 && <Button size="sm" variant="ghost" onClick={() => copyDay(day)}>Copy {day} to every day</Button>}
              </div>
            </CardBody>
          </Card>
        );
      })}
      <datalist id={`subj-${classId}`}>{subjects.map((s) => <option key={s} value={s} />)}</datalist>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      {done && <p role="status" className="text-sm font-semibold text-green-800">{done}</p>}
      <Button loading={busy} onClick={save}>Save timetable</Button>
    </div>
  );
}
