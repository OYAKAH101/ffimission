import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHomework } from '../src/lib/homeworkInput.js';

test('valid homework is cleaned', () => {
  const r = parseHomework({ subject: ' Maths ', title: '  Do   exercise 4 ', due: '2026-12-15' });
  assert.equal(r.subject, 'Maths');
  assert.equal(r.title, 'Do exercise 4');
  assert.equal(r.due.toISOString(), '2026-12-15T00:00:00.000Z');
});
test('bad input is refused with a plain message', () => {
  assert.ok(parseHomework({ subject: '', title: 'Do it please', due: '2026-12-15' }).error);
  assert.ok(parseHomework({ subject: 'Maths', title: 'ab', due: '2026-12-15' }).error);
  assert.ok(parseHomework({ subject: 'Maths', title: 'Do exercise 4', due: '2026-02-31' }).error);
  assert.ok(parseHomework({ subject: 'Maths', title: 'x'.repeat(301), due: '2026-12-15' }).error);
});
test('subject teachers are limited to their own subjects', () => {
  assert.ok(parseHomework({ subject: 'English', title: 'Read chapter 2', due: '2026-12-15' }, ['Maths']).error);
  assert.ok(!parseHomework({ subject: 'Maths', title: 'Read chapter 2', due: '2026-12-15' }, ['Maths']).error);
});
