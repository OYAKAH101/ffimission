import { ExternalLink, FileText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui';
import { useAsync } from '../../hooks/useAsync';
import DataState from './DataState';
import { deleteScan, getPupilScans, scanFileUrl } from '../../services/dataService';
import { formatShortDate } from '../../utils/format';

// The scanned or photographed result sheets for one pupil. `canRemove` is for staff only.
export default function ResultSheets({ pupilId, canRemove = false, reloadKey = 0 }) {
  const scans = useAsync(() => getPupilScans(pupilId), [pupilId, reloadKey]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  const remove = async (id) => {
    setBusy(id);
    setError('');
    try {
      await deleteScan(id);
      scans.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <DataState state={scans} label="Loading result sheets…">
      {(rows) =>
        rows.length === 0 ? (
          <p className="text-sm text-navy-700">No result sheets uploaded yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-navy-100">
              {rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="size-5 shrink-0 text-navy-600" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{s.title}</p>
                      <p className="text-xs text-navy-600">{s.term}, {s.session} · added {formatShortDate(s.uploadedAt)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <a href={scanFileUrl(s.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-navy-300 px-3 py-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50">
                      <ExternalLink className="size-4" aria-hidden="true" /> Open
                    </a>
                    {canRemove && <Button size="sm" variant="ghost" icon={Trash2} loading={busy === s.id} onClick={() => remove(s.id)} aria-label={`Remove ${s.title}`}>Remove</Button>}
                  </div>
                </li>
              ))}
            </ul>
            {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
          </>
        )
      }
    </DataState>
  );
}
