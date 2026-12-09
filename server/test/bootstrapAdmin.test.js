import test from 'node:test';
import assert from 'node:assert/strict';
import { bootstrapPlan } from '../src/lib/bootstrapAdmin.js';

const good = { ADMIN_NAME: 'Sr. Mary', ADMIN_EMAIL: 'Office@School.org ', ADMIN_PASSWORD: 'Long-enough-pass-1' };
test('nothing set means skip', () => assert.deepEqual(bootstrapPlan({}), { skip: true }));
test('valid settings are cleaned up', () => {
  assert.deepEqual(bootstrapPlan(good), { name: 'Sr. Mary', email: 'office@school.org', password: 'Long-enough-pass-1' });
});
test('half-configured or weak settings are refused with a reason', () => {
  assert.match(bootstrapPlan({ ...good, ADMIN_NAME: '' }).error, /ADMIN_NAME/);
  assert.match(bootstrapPlan({ ...good, ADMIN_EMAIL: 'nope' }).error, /ADMIN_EMAIL/);
  assert.match(bootstrapPlan({ ...good, ADMIN_PASSWORD: 'short1' }).error, /12 characters/);
  assert.match(bootstrapPlan({ ...good, ADMIN_PASSWORD: 'aaaaaaaaaaaaaaaa' }).error, /ADMIN_PASSWORD/);
});
