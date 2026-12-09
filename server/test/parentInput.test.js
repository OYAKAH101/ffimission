import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChildIds, parseParent } from '../src/lib/parentInput.js';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);

test('parent: cleans name and email, de-duplicates children', () => {
  assert.deepEqual(parseParent({ name: ' Mr Eze ', email: 'Eze@Mail.com ', pupilIds: [A, B, A] }), { name: 'Mr Eze', email: 'eze@mail.com', pupilIds: [A, B] });
});
test('parent: refuses bad names, emails and missing children', () => {
  assert.ok(parseParent({ name: 'E', email: 'a@b.org', pupilIds: [A] }).error);
  assert.ok(parseParent({ name: 'Mr Eze', email: 'nope', pupilIds: [A] }).error);
  assert.match(parseParent({ name: 'Mr Eze', email: 'a@b.org', pupilIds: [] }).error, /at least one child/);
  assert.ok(parseParent({ name: 'Mr Eze', email: 'a@b.org' }).error);
});
test('children: only real ids, not objects, not too many', () => {
  assert.ok(parseChildIds([{ $ne: 1 }]).error);
  assert.ok(parseChildIds(['abc']).error);
  assert.ok(parseChildIds(Array.from({ length: 13 }, (_, i) => String(i).padStart(24, 'a'))).error);
  assert.deepEqual(parseChildIds([A]), { pupilIds: [A] });
});
