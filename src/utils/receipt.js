import { formatNaira } from './format';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Opens a clean receipt in a new tab and offers to print it (or save as PDF).
export function printReceipt({ pupilName, className, amount, paidAt, reference }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const date = new Date(paidAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment receipt</title>
<style>body{font-family:Georgia,serif;max-width:480px;margin:24px auto;padding:0 16px;color:#111}h1{font-size:20px;margin:0}h2{font-size:15px;font-weight:normal;margin:4px 0 20px}
table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #ddd;font-size:15px}td:first-child{color:#555;width:40%}.amt{font-size:22px;font-weight:bold}
button{margin-top:20px;padding:12px 20px;font-size:16px}@media print{button{display:none}}</style></head><body>
<h1>Mission of the Immaculate Nursery and Primary School</h1><h2>Payment receipt</h2>
<table><tr><td>Pupil</td><td>${esc(pupilName)}</td></tr>${className ? `<tr><td>Class</td><td>${esc(className)}</td></tr>` : ""}
<tr><td>Amount paid</td><td class="amt">${esc(formatNaira(amount))}</td></tr><tr><td>Date paid</td><td>${esc(date)}</td></tr>
<tr><td>Reference</td><td>${esc(reference || '—')}</td></tr></table>
<p style="margin-top:28px;font-size:13px;color:#555">Received with thanks. Keep this receipt for your records.</p>
<button onclick="window.print()">Print or save as PDF</button></body></html>`);
  w.document.close();
  return true;
}
