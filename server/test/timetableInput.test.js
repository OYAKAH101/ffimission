import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimetable } from '../src/lib/timetableInput.js';

test('a valid week is trimmed and kept in order', () => {
  const r = parseTimetable([{ day: 'Monday', time: ' 8:00 ', subject: ' Maths ' }, { day: 'Friday', time: '9:00', subject: 'Games' }]);
  assert.deepEqual(r.rows, [{ day: 'Monday', time: '8:00', subject: 'Maths' }, { day: 'Friday', time: '9:00', subject: 'Games' }]);
});
test('bad days, blanks and huge lists are refused', () => {
  assert.ok(parseTimetable([{ day: 'Sunday', time: '8:00', subject: 'Maths' }]).error);
  assert.ok(parseTimetable([{ day: 'Monday', time: '', subject: 'Maths' }]).error);
  assert.ok(parseTimetable([{ day: 'Monday', time: '8:00', subject: '' }]).error);
  assert.ok(parseTimetable(Array.from({ length: 81 }, () => ({ day: 'Monday', time: '8', subject: 'x' }))).error);
  assert.ok(parseTimetable('nope').error);
  assert.deepEqual(parseTimetable([]).rows, []);
});
