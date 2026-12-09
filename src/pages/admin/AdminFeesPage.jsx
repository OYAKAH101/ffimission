import { useState } from 'react';
import { Trash2, Wallet } from 'lucide-react';
import { Alert, Badge, Button, Card, CardBody, CardHeader, SelectField, TextField } from '../../components/ui';
import { printReceipt } from '../../utils/receipt';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { addFeeItem, deleteFeeItem, deletePayment, getAdminClasses, getFeeSheet, recordPayment } from '../../services/dataService';
import { formatNaira, formatShortDate } from '../../utils/format';

const todayText = () => new Date().toLocaleDateString('en-CA');

// ============================================================================
// Administrator: set what each class owes this term, and record payments as they come in.
// Pupils and parents then see the charges, what has been paid and what is still to pay.
// ============================================================================
export default function AdminFeesPage() {
  const classes = useAsync(getAdminClasses, []);
  return (
    <>
      <PageHeader title="School fees" subtitle="Set the fees for each class, record payments, and see who still owes." />
      <DataState state={classes} label="Loading classes…">
        {(list) =>
          list.length === 0 ? (
            <Alert tone="info" title="No classes yet">Add the classes first in Pupil records.</Alert>
          ) : (
            <ClassFees classes={list} />
          )
        }
      </DataState>
    </>
  );
}

function ClassFees({ classes }) {
  const [classId, setClassId] = useState(classes[0].id);
  const sheet = useAsync(() => getFeeSheet(classId), [classId]);
  return (
    <div className="space-y-6">
      <Card aria-labelledby="fc-title">
        <CardHeader id="fc-title" icon={Wallet} title="Class" />
        <CardBody>
          <SelectField id="f-class" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className="sm:max-w-xs">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </CardBody>
      </Card>
      <DataState state={sheet} label="Loading fees…">
        {(data) => (
          <>
            <FeeItems classId={classId} data={data} onChanged={sheet.reload} />
            <Balances data={data} onChanged={sheet.reload} />
          </>
        )}
      </DataState>
    </div>
  );
}

function FeeItems({ classId, data, onChanged }) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = data.items.reduce((sum, i) => sum + i.amount, 0);

  const add = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await addFeeItem(classId, label, amount);
      setLabel('');
      setAmount('');
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id) => {
    setBusy(true);
    setError('');
    try {
      await deleteFeeItem(id);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="fi-title">
      <CardHeader id="fi-title" icon={Wallet} title={`Fees for this class: ${data.term.session}, ${data.term.term}`} description="Every pupil in the class is charged these." />
      <CardBody>
        {data.items.length === 0 ? (
          <p className="text-sm text-navy-700">No fees set yet. Add the first one below, for example Tuition.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {data.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <span className="font-semibold text-navy-900">{item.label}</span>
                <span className="flex items-center gap-2">
                  <span className="font-bold text-navy-900">{formatNaira(item.amount)}</span>
                  <Button size="sm" variant="ghost" icon={Trash2} disabled={busy} onClick={() => remove(item.id)} aria-label={`Remove ${item.label}`}>Remove</Button>
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between py-2 text-sm font-bold text-navy-900"><span>Total per pupil</span><span>{formatNaira(total)}</span></li>
          </ul>
        )}
        <form onSubmit={add} noValidate className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <TextField id="fi-label" label="Fee name" value={label} onChange={(e) => { setLabel(e.target.value); setError(''); }} disabled={busy} className="sm:flex-1" autoComplete="off" />
          <TextField id="fi-amount" label="Amount (₦)" inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} disabled={busy} className="sm:w-40" autoComplete="off" />
          <Button type="submit" loading={busy}>Add fee</Button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
      </CardBody>
    </Card>
  );
}

function Balances({ data, onChanged }) {
  const totals = data.pupils.reduce((t, p) => ({ due: t.due + p.due, paid: t.paid + p.paid, balance: t.balance + Math.max(p.balance, 0) }), { due: 0, paid: 0, balance: 0 });
  return (
    <Card aria-labelledby="bal-title">
      <CardHeader id="bal-title" icon={Wallet} title="Payments and balances" description="Record each payment when the money is received." />
      <CardBody>
        {data.pupils.length === 0 ? (
          <p className="text-sm text-navy-700">There are no pupils in this class yet.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-navy-700">
              Expected {formatNaira(totals.due)} · received {formatNaira(totals.paid)} · still owed {formatNaira(totals.balance)}
            </p>
            <ul className="divide-y divide-navy-100">
              {data.pupils.map((pupil) => <PupilRow key={pupil.id} pupil={pupil} noFees={data.items.length === 0} onChanged={onChanged} />)}
            </ul>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function PupilRow({ pupil, noFees, onChanged }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(todayText());
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(null);

  const status = pupil.due === 0 ? { tone: 'neutral', text: 'No fees set' } : pupil.balance > 0 ? { tone: 'warning', text: `Owes ${formatNaira(pupil.balance)}` } : pupil.balance === 0 ? { tone: 'success', text: 'Paid in full' } : { tone: 'info', text: `Paid ${formatNaira(-pupil.balance)} extra` };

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
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (await run(() => recordPayment(pupil.id, amount, paidAt, reference))) {
      setAmount('');
      setReference('');
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-navy-900">{pupil.name}</p>
          <p className="text-sm text-navy-700">Due {formatNaira(pupil.due)} · paid {formatNaira(pupil.paid)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={status.tone}>{status.text}</Badge>
          <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Close' : 'Record payment'}</Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 rounded-lg bg-navy-50 p-3">
          {noFees && <p className="mb-2 text-sm text-navy-800">No fees are set for this class yet, so this payment will show as paid in advance.</p>}
          <form onSubmit={submit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <TextField id={`pay-a-${pupil.id}`} label="Amount (₦)" inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} disabled={busy} className="sm:w-36" autoComplete="off" />
            <div>
              <label htmlFor={`pay-d-${pupil.id}`} className="mb-1.5 block text-sm font-semibold text-navy-900">Date paid</label>
              <input id={`pay-d-${pupil.id}`} type="date" value={paidAt} max={todayText()} disabled={busy} onChange={(e) => e.target.value && setPaidAt(e.target.value)}
                className="h-12 rounded-lg border border-navy-400 bg-white px-3 text-base text-navy-900 focus:border-navy-700 focus:outline-2 focus:outline-marian-500/50" />
            </div>
            <TextField id={`pay-r-${pupil.id}`} label="Receipt or bank reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} disabled={busy} className="sm:flex-1" autoComplete="off" />
            <Button type="submit" loading={busy}>Save payment</Button>
          </form>
          {pupil.payments.length > 0 && (
            <ul className="mt-3 divide-y divide-navy-100 text-sm">
              {pupil.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span>{formatNaira(p.amount)} on {formatShortDate(new Date(p.paidAt))}{p.reference ? ` (${p.reference})` : ''}</span>
                  {confirming === p.id ? (
                    <span className="flex items-center gap-2">
                      <span>Remove this payment?</span>
                      <Button size="sm" loading={busy} onClick={async () => { await run(() => deletePayment(p.id)); setConfirming(null); }}>Yes, remove</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
                    </span>
                  ) : (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => printReceipt({ pupilName: pupil.name, amount: p.amount, paidAt: p.paidAt, reference: p.reference })} aria-label={`Print receipt for ${formatNaira(p.amount)}`}>Receipt</Button>
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirming(p.id)} aria-label={`Remove payment of ${formatNaira(p.amount)}`}>Remove</Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
        </div>
      )}
    </li>
  );
}
