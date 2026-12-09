import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClassRename, parseStayIds, planPromotion } from '../src/lib/promotion.js';

const classes = [{ id: 'c1', name: 'Primary 5' }, { id: 'c2', name: 'Primary 6' }];
const pupils = [{ id: 'a', classId: 'c1' }, { id: 'b', classId: 'c1' }, { id: 'c', classId: 'c2' }];

test('each class moves up and the last class graduates', () => {
  const plan = planPromotion(classes, pupils);
  assert.deepEqual(plan.moves, [{ pupilId: 'a', toClassId: 'c2' }, { pupilId: 'b', toClassId: 'c2' }]);
  assert.deepEqual(plan.graduates, ['c']);
  assert.equal(plan.steps[1].toName, null);
});
test('pupils who repeat stay where they are, in any class', () => {
  const plan = planPromotion(classes, pupils, ['b', 'c']);
  assert.deepEqual(plan.moves, [{ pupilId: 'a', toClassId: 'c2' }]);
  assert.deepEqual(plan.graduates, []);
  assert.equal(plan.steps[0].staying, 1);
});
test('empty classes are skipped', () => {
  assert.equal(planPromotion(classes, []).steps.length, 0);
});
test('rename and stay list validation', () => {
  assert.equal(parseClassRename('  Primary   5A ').name, 'Primary 5A');
  assert.ok(parseClassRename('x').error);
  assert.ok(parseStayIds([{ $ne: 1 }]).error);
  assert.deepEqual(parseStayIds(undefined), { ids: [] });
});
