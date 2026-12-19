import { useRef, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import ResultSheets from '../../components/dashboard/ResultSheets';
import DataState from '../../components/dashboard/DataState';
import { SelectField } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { findPupilsForScan, getRecordClasses, getScanClassPupils, uploadScan } from '../../services/dataService';

const MAX_BYTES = 10 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// Admin and teachers: find a pupil by login name (or name) and attach a scanned or photographed
// result sheet. The pupil then sees it on their own dashboard.
export default function ResultScansPage() {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);
  const [pupil, setPupil] = useState(null);
  const [error, setError] = useState('');

  const search = async (event) => {
    event.preventDefault();
    if (query.trim().length < 2) return setError('Type at least 2 letters of the pupil’s login name or name.');
    setSearching(true);
    setError('');
    try {
      setFound(await findPupilsForScan(query.trim()));
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <>
      <PageHeader title="Upload results" subtitle="Attach a scanned or photographed result sheet to a pupil. They can then open it on their own dashboard." />
      <div className="space-y-6">
        <ByClass />
        <Card aria-labelledby="scan-find">
          <CardHeader id="scan-find" icon={Search} title="Or find one pupil by login name" />
          <form onSubmit={search} noValidate className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
            <TextField id="scan-q" label="Pupil’s login name or name" value={query} onChange={(e) => { setQuery(e.target.value); setError(''); }} autoComplete="off" className="sm:flex-1" />
            <Button type="submit" loading={searching}>Search</Button>
          </form>
          {error && <p role="alert" className="px-5 pb-4 text-sm font-semibold text-red-700">{error}</p>}
          {found && (
            <div className="px-5 pb-5">
              {found.length === 0 ? (
                <p className="text-sm text-navy-700">No pupil found. Teachers can only find pupils in their own classes.</p>
              ) : (
                <ul className="divide-y divide-navy-100 rounded-lg border border-navy-100">
                  {found.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => setPupil(p)} aria-pressed={pupil?.id === p.id} className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-navy-50 ${pupil?.id === p.id ? 'bg-navy-50' : ''}`}>
                        <span className="font-semibold text-navy-900">{p.name}</span>
                        <span className="text-sm text-navy-700">{p.className}{p.username ? ` · ${p.username}` : ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>
        {pupil ? <Upload2 key={pupil.id} pupil={pupil} /> : <Alert tone="info" title="Next step">Search for a pupil above and tap their name.</Alert>}
      </div>
    </>
  );
}

function Upload2({ pupil }) {
  const input = useRef(null);
  const [title, setTitle] = useState('Term results');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [version, setVersion] = useState(0);

  const pick = (event) => {
    const f = event.target.files?.[0];
    setDone('');
    if (!f) return setFile(null);
    if (!OK_TYPES.includes(f.type)) return setError('Choose a photo (JPG, PNG) or a PDF.');
    if (f.size > MAX_BYTES) return setError('That file is bigger than 10 MB. Take a smaller photo or compress the PDF.');
    setError('');
    setFile(f);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!file || busy) return setError(file ? '' : 'Choose the file first.');
    setBusy(true);
    setError('');
    try {
      await uploadScan(pupil.id, title.trim() || 'Term results', file);
      setDone(`Uploaded for ${pupil.name}. They can open it on their dashboard now.`);
      setFile(null);
      if (input.current) input.current.value = '';
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="scan-up">
      <CardHeader id="scan-up" icon={Upload} title={`Upload for ${pupil.name}`} description={`${pupil.className}${pupil.username ? ` · login ${pupil.username}` : ''}`} />
      <CardBody>
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextField id="scan-title" label="Name of this sheet" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" />
          <div>
            <label htmlFor="scan-file" className="mb-1.5 block text-sm font-semibold text-navy-900">Scanned sheet (photo or PDF, up to 10 MB)</label>
            <input ref={input} id="scan-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} className="block w-full text-sm text-navy-900" />
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          {done && <p role="status" className="text-sm font-semibold text-green-800">{done}</p>}
          <Button type="submit" icon={Upload} loading={busy}>Upload result sheet</Button>
        </form>
        <h3 className="mb-2 mt-6 font-display text-base font-bold text-navy-900">Sheets already uploaded</h3>
        <ResultSheets pupilId={pupil.id} canRemove reloadKey={version} />
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Pick a class, see every pupil in a list, and attach each pupil's sheet from its own row.
// ---------------------------------------------------------------------------
function ByClass() {
  const info = useAsync(getRecordClasses, []);
  return (
    <DataState state={info} label="Loading your classes…">
      {(data) =>
        data.classes.length === 0 ? (
          <Alert tone="info" title="No classes yet">You are not assigned to a class yet. The administrator assigns classes on the Staff page.</Alert>
        ) : (
          <ClassList classes={data.classes} />
        )
      }
    </DataState>
  );
}

function ClassList({ classes }) {
  const [classId, setClassId] = useState(classes[0].id);
  const [title, setTitle] = useState('Term results');
  return (
    <Card aria-labelledby="scan-class">
      <CardHeader id="scan-class" icon={Upload} title="Upload for a whole class" description="Choose the class, then tap Choose file beside each pupil. It uploads as soon as you pick the file." />
      <CardBody>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="sc-class" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <TextField id="sc-title" label="Name of the sheets" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" />
        </div>
        <PupilRows key={classId} classId={classId} title={title} />
      </CardBody>
    </Card>
  );
}

function PupilRows({ classId, title }) {
  const list = useAsync(() => getScanClassPupils(classId), [classId]);
  return (
    <DataState state={list} label="Loading pupils…">
      {(pupils) =>
        pupils.length === 0 ? (
          <p className="mt-4 text-sm text-navy-700">No pupils in this class yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-navy-100">
            {pupils.map((p) => <PupilRow key={p.id} pupil={p} title={title} onDone={list.reload} />)}
          </ul>
        )
      }
    </DataState>
  );
}

function PupilRow({ pupil, title, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);

  const pick = async (event) => {
    const f = event.target.files?.[0];
    event.target.value = '';
    if (!f) return;
    setMsg('');
    if (!OK_TYPES.includes(f.type)) return setError('Choose a photo (JPG, PNG) or a PDF.');
    if (f.size > MAX_BYTES) return setError('That file is bigger than 10 MB.');
    setBusy(true);
    setError('');
    try {
      await uploadScan(pupil.id, title.trim() || 'Term results', f);
      setMsg('Uploaded.');
      setVersion((v) => v + 1);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-navy-900">{pupil.name}</p>
          <p className="text-xs text-navy-600">{pupil.username ?? 'no login yet'} · {pupil.sheets} sheet{pupil.sheets === 1 ? '' : 's'} this term</p>
        </div>
        <div className="flex items-center gap-2">
          {pupil.sheets > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="text-sm font-semibold text-marian-700 underline">{open ? 'Hide' : 'View'}</button>}
          <label className={`inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg border border-navy-300 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 ${busy ? 'opacity-60' : ''}`}>
            <Upload className="size-4" aria-hidden="true" />{busy ? 'Uploading…' : 'Choose file'}
            <input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} className="sr-only" aria-label={`Choose result sheet for ${pupil.name}`} />
          </label>
        </div>
      </div>
      {msg && <p role="status" className="mt-1 text-sm font-semibold text-green-800">{msg}</p>}
      {error && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
      {open && <div className="mt-2"><ResultSheets pupilId={pupil.id} canRemove reloadKey={version} /></div>}
    </li>
  );
}
