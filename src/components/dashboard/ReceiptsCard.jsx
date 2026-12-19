import { useRef, useState } from 'react';
import { ExternalLink, Receipt, Send } from 'lucide-react';
import { Badge, Button, Card, CardBody, CardHeader, TextField } from '../ui';
import DataState from './DataState';
import { useAsync } from '../../hooks/useAsync';
import { getMyReceipts, receiptFileUrl, sendReceipt } from '../../services/dataService';
import { formatNaira, formatShortDate } from '../../utils/format';

const MAX_BYTES = 10 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const TONE = { pending: 'warning', confirmed: 'success', rejected: 'danger' };
const LABEL = { pending: 'Waiting for the office', confirmed: 'Confirmed', rejected: 'Not accepted' };
const todayText = () => new Date().toLocaleDateString('en-CA');

// A parent sends a photo of the bank slip or transfer. The office confirms it, and the fees balance updates.
export default function ReceiptsCard({ pupilId, childName, onConfirmedChange }) {
  const receipts = useAsync(() => getMyReceipts(pupilId), [pupilId]);
  return (
    <Card aria-labelledby={`rc-${pupilId}`}>
      <CardHeader id={`rc-${pupilId}`} icon={Receipt} title="Send a payment receipt" description={`For ${childName}. The office checks it, then updates the fees balance.`} />
      <CardBody>
        <Form pupilId={pupilId} onSent={receipts.reload} />
        <DataState state={receipts} label="Loading your receipts…">
          {(rows) => {
            onConfirmedChange?.(rows.filter((r) => r.status === 'confirmed').length);
            return rows.length === 0 ? null : (
              <ul className="mt-5 divide-y divide-navy-100 text-sm">
                {rows.map((r) => (
                  <li key={r.id} className="py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-navy-900">{formatNaira(r.amount)} · paid {formatShortDate(r.paidAt)}</span>
                      <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                    </div>
                    {r.reference && <p className="text-xs text-navy-600">Reference: {r.reference}</p>}
                    {r.status === 'rejected' && r.note && <p className="mt-1 text-sm text-red-700">Reason: {r.note}</p>}
                    <a href={receiptFileUrl(r.id)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-marian-700 underline"><ExternalLink className="size-3.5" aria-hidden="true" />View what you sent</a>
                  </li>
                ))}
              </ul>
            );
          }}
        </DataState>
      </CardBody>
    </Card>
  );
}

function Form({ pupilId, onSent }) {
  const input = useRef(null);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(todayText());
  const [reference, setReference] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const pick = (event) => {
    const f = event.target.files?.[0];
    setDone('');
    if (!f) return setFile(null);
    if (!OK_TYPES.includes(f.type)) return setError('Choose a photo (JPG, PNG) or a PDF.');
    if (f.size > MAX_BYTES) return setError('That file is bigger than 10 MB. Take a smaller photo.');
    setError('');
    setFile(f);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!file) return setError('Attach a photo or PDF of the receipt.');
    setBusy(true);
    setError('');
    try {
      await sendReceipt(pupilId, { amount, paidAt, reference: reference.trim() }, file);
      setDone('Sent. The office will check it and confirm.');
      setAmount('');
      setReference('');
      setFile(null);
      if (input.current) input.current.value = '';
      onSent();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id={`rc-amt-${pupilId}`} label="Amount paid (₦)" inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} disabled={busy} autoComplete="off" />
        <div>
          <label htmlFor={`rc-d-${pupilId}`} className="mb-1.5 block text-sm font-semibold text-navy-900">Date paid</label>
          <input id={`rc-d-${pupilId}`} type="date" value={paidAt} max={todayText()} disabled={busy} onChange={(e) => e.target.value && setPaidAt(e.target.value)}
            className="h-12 w-full rounded-lg border border-navy-400 bg-white px-3 text-base text-navy-900 focus:border-navy-700 focus:outline-2 focus:outline-marian-500/50" />
        </div>
      </div>
      <TextField id={`rc-ref-${pupilId}`} label="Bank reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} disabled={busy} autoComplete="off" />
      <div>
        <label htmlFor={`rc-f-${pupilId}`} className="mb-1.5 block text-sm font-semibold text-navy-900">Photo or PDF of the receipt</label>
        <input ref={input} id={`rc-f-${pupilId}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} className="block w-full text-sm text-navy-900" />
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      {done && <p role="status" className="text-sm font-semibold text-green-800">{done}</p>}
      <Button type="submit" icon={Send} loading={busy}>Send receipt</Button>
    </form>
  );
}
