import test from 'node:test';
import assert from 'node:assert/strict';
import { limitForParent } from '../src/lib/parentView.js';

test('parents lose the subject scores but keep the summary', () => {
  const out = limitForParent({ id: 'p', average: { score: 71 }, position: { rank: 3 }, results: [{ subject: 'Maths', total: 80 }], fees: { paid: 1 } });
  assert.deepEqual(out.results, []);
  assert.equal(out.limited, true);
  assert.equal(out.average.score, 71);
  assert.equal(out.fees.paid, 1);
});
