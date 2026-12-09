import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeeItem, parsePayment, summarizeFees } from '../src/lib/feeInput.js';
import { deactivationProblem, parseAssignments, parseStaff } from '../src/lib/staffInput.js';

const today = new Date(Date.UTC(2026, 11, 9));
const A = 'a'.repeat(24);
const B = 'b'.repeat(24);

test('fee item: valid, with commas, and refused cases', () => {
  assert.deepEqual(parseFeeItem({ label: ' Tuition ', amount: '45,000' }), { label: 'Tuition', amount: 45000 });
  assert.ok(parseFeeItem({ label: '', amount: 10 }).error);
  assert.ok(parseFeeItem({ label: 'X', amount: 0 }).error);
  assert.ok(parseFeeItem({ label: 'X', amount: 12.5 }).error);
  assert.ok(parseFeeItem({ label: 'X', amount: 'abc' }).error);
  assert.ok(parseFeeItem({ label: 'X', amount: 99_999_999 }).error);
});
test('payment: date defaults to today, future refused, reference optional', () => {
  const ok = parsePayment({ amount: 20000 }, today);
  assert.equal(ok.amount, 20000);
  assert.equal(ok.paidAt.getTime(), today.getTime());
  assert.equal(ok.reference, undefined);
  assert.equal(parsePayment({ amount: 5, paidAt: '2026-12-01', reference: ' R1 ' }, today).reference, 'R1');
  assert.match(parsePayment({ amount: 5, paidAt: '2026-12-20' }, today).error, /future/);
  assert.ok(parsePayment({ amount: -5 }, today).error);
  assert.ok(parsePayment({ amount: 5, paidAt: 'nope' }, today).error);
});
test('fee summary: owing, settled and paid in advance', () => {
  assert.deepEqual(summarizeFees([{ amount: 70000 }, { amount: 12000 }], [{ amount: 60000 }]), { due: 82000, paid: 60000, balance: 22000 });
  assert.equal(summarizeFees([{ amount: 100 }], [{ amount: 150 }]).balance, -50);
  assert.deepEqual(summarizeFees([], []), { due: 0, paid: 0, balance: 0 });
});
test('staff: cleans the email and refuses bad input', () => {
  assert.deepEqual(parseStaff({ name: ' Mrs Ade ', email: 'Ade@School.org ', role: 'teacher' }), { name: 'Mrs Ade', email: 'ade@school.org', role: 'teacher' });
  assert.ok(parseStaff({ name: 'A', email: 'x@y.org', role: 'teacher' }).error);
  assert.ok(parseStaff({ name: 'Mrs Ade', email: 'nope', role: 'teacher' }).error);
  assert.ok(parseStaff({ name: 'Mrs Ade', email: 'a@b.org', role: 'parent' }).error);
  assert.ok(parseStaff({ name: 'Mrs Ade', email: 'a@b.org', role: 'student' }).error);
});
test('assignments: subjects must belong to the class, no duplicates, ids checked', () => {
  const subjects = ['Mathematics', 'English Language'];
  const ok = parseAssignments({ classTeacherId: A, subjectTeachers: [{ subject: 'Mathematics', teacherId: B }] }, subjects);
  assert.deepEqual(ok, { classTeacherId: A, subjectTeachers: [{ subject: 'Mathematics', teacherId: B }] });
  assert.equal(parseAssignments({ classTeacherId: null, subjectTeachers: [] }, subjects).classTeacherId, null);
  assert.ok(parseAssignments({ classTeacherId: A, subjectTeachers: [{ subject: 'Art', teacherId: B }] }, subjects).error);
  assert.ok(parseAssignments({ classTeacherId: A, subjectTeachers: [{ subject: 'Mathematics', teacherId: B }, { subject: 'Mathematics', teacherId: A }] }, subjects).error);
  assert.ok(parseAssignments({ classTeacherId: { $ne: 1 }, subjectTeachers: [] }, subjects).error);
  assert.ok(parseAssignments({ classTeacherId: A, subjectTeachers: [{ subject: 'Mathematics', teacherId: 'x' }] }, subjects).error);
});
test('deactivation: not yourself, not the last admin', () => {
  assert.match(deactivationProblem({ target: { _id: A, role: 'admin', active: true }, actorId: A, activeAdmins: 2 }), /own account/);
  assert.match(deactivationProblem({ target: { _id: B, role: 'admin', active: true }, actorId: A, activeAdmins: 1 }), /at least one/);
  assert.equal(deactivationProblem({ target: { _id: B, role: 'admin', active: true }, actorId: A, activeAdmins: 2 }), null);
  assert.equal(deactivationProblem({ target: { _id: B, role: 'teacher', active: true }, actorId: A, activeAdmins: 1 }), null);
});
