import { useState } from 'react';
import { Check, ExternalLink, Receipt, X } from 'lucide-react';
import { Alert, Badge, Button, Card, CardBody, CardHeader, TextField } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { confirmReceipt, getAdminReceipts, receiptFileUrl, rejectReceipt } from '../../services/dataService';
import { formatNaira, formatShortDate } from '../../utils/format';

const TABS = [['pending', 'Waiting'], ['confirmed', 'Confirmed'], ['rejected', 'Not accepted']];

// Administrator: payment receipts sent by parents. Open the slip, compare with the bank, then confirm or reject.
export default function AdminReceiptsPage() {
  const [status, setStatus] = useState('pending');
  const list = useAsync(() => getAdminReceipts(status), [status]);
  return (
    <>
      <PageHeader title="Payment receipts" subtitle="Receipts parents have sent. Confirming one records the payment on the child’s fees." />
      <div className="space-y-6">
        <div role="group" aria-label="Show" className="flex gap-2">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${status === key ? 'border-navy-800 bg-navy-800 text-white' : 'border-navy-300 bg-white text-navy-900'}`}>{label}</button>
          ))}
        </div>
        <Card aria-labelledby="rcpt-title">
          <CardHeader id="rcpt-title" icon={Receipt} title={TABS.find((t) => t[0] === status)[1]} />
          <CardBody>
            <DataState state={list} label="Loading receipts…">
              {(rows) =>
                rows.length === 0 ? (
                  <p className="text-sm text-navy-700">{status === 'pending' ? 'No receipts waiting. Nice and clear.' : 'Nothing here yet.'}</p>
                ) : (
                  <ul className="divide-y divide-navy-100">
                    {rows.map((r) => <Row key={r.id} r={r} onChanged={list.reload} />)}
                  </ul>
                )
              }
            </DataState>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function Row({ r, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-navy-900">{formatNaira(r.amount)} for {r.pupilName}</p>
          <p className="text-sm text-navy-700">{r.className} · sent by {r.parentName}</p>
          <p className="text-xs text-navy-600">Paid {formatShortDate(r.paidAt)}{r.reference ? ` · reference ${r.reference}` : ''} · sent {formatShortDate(r.sentAt)}</p>
          {r.status === 'rejected' && r.note && <p className="mt-1 text-sm text-red-700">Reason: {r.note}</p>}
        </div>
        {r.status !== 'pending' && <Badge tone={r.status === 'confirmed' ? 'success' : 'danger'}>{r.status === 'confirmed' ? 'Confirmed' : 'Not accepted'}</Badge>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <a href={receiptFileUrl(r.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-navy-300 px-3 py-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50"><ExternalLink className="size-4" aria-hidden="true" />Open receipt</a>
        {r.status === 'pending' && !rejecting && (
          <>
            <Button size="sm" icon={Check} loading={busy} onClick={() => run(() => confirmReceipt(r.id))}>Confirm payment</Button>
            <Button size="sm" variant="secondary" icon={X} onClick={() => setRejecting(true)}>Reject</Button>
          </>
        )}
      </div>
      {rejecting && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-navy-50 p-3">
          <TextField id={`rj-${r.id}`} label="Reason the parent will see" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="min-w-[14rem] flex-1" autoComplete="off" />
          <Button size="sm" loading={busy} onClick={() => run(() => rejectReceipt(r.id, note))}>Send rejection</Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
    </li>
  );
}
