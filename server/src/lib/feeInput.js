import { parseDay } from './dates.js';

// Validation for fees and payments typed in by the administrator. Amounts are whole naira.
const MAX_AMOUNT = 10_000_000;
const blank = (v) => v === '' || v === null || v === undefined;

function wholeNaira(value) {
  if (blank(value)) return { error: 'Enter an amount.' };
  const n = Number(String(value).replace(/[,\s₦]/g, ''));
  if (!Number.isFinite(n) || !Number.isInteger(n)) return { error: 'Enter the amount in whole naira, for example 45000.' };
  if (n <= 0) return { error: 'The amount must be more than zero.' };
  if (n > MAX_AMOUNT) return { error: 'That amount is too large. Please check it.' };
  return { n };
}

export function parseFeeItem({ label, amount } = {}) {
  const text = typeof label === 'string' ? label.trim() : '';
  if (!text) return { error: 'Enter what the fee is for, for example Tuition.' };
  if (text.length > 80) return { error: 'The fee name is too long.' };
  const a = wholeNaira(amount);
  if (a.error) return { error: a.error };
  return { label: text, amount: a.n };
}

// paidAt: "YYYY-MM-DD" (defaults to today); never in the future.
export function parsePayment({ amount, paidAt, reference } = {}, today) {
  const a = wholeNaira(amount);
  if (a.error) return { error: a.error };
  let day = today;
  if (!blank(paidAt)) {
    day = parseDay(paidAt);
    if (!day) return { error: 'Choose a valid payment date.' };
    if (day > today) return { error: 'The payment date cannot be in the future.' };
  }
  const ref = typeof reference === 'string' ? reference.trim() : '';
  if (ref.length > 60) return { error: 'The reference is too long.' };
  return { amount: a.n, paidAt: day, reference: ref || undefined };
}

// What a pupil owes this term: balance > 0 still to pay, < 0 paid in advance.
export function summarizeFees(items, payments) {
  const due = items.reduce((sum, i) => sum + i.amount, 0);
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  return { due, paid, balance: due - paid };
}
