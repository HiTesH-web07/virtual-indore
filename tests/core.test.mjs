import test from 'node:test';
import assert from 'node:assert/strict';
import { districtForPosition } from '../dist/shared/types.js';

test('district lookup maps the four city zones', () => {
  assert.equal(districtForPosition(0, 18), 'rajwada');
  assert.equal(districtForPosition(-34, -28), 'vijay-nagar');
  assert.equal(districtForPosition(34, -24), 'new-palasia');
  assert.equal(districtForPosition(0, -48), 'apollo-tower');
});

import { districtSpawns, referralTransitions } from '../dist/shared/types.js';

test('district spawns are collision-free arrival points', () => {
  assert.deepEqual(districtSpawns.rajwada, [0, 0, 9.5]);
  assert.ok(Math.hypot(districtSpawns.rajwada[0], districtSpawns.rajwada[2] - 18) > 5.35);
  for (const spawn of Object.values(districtSpawns)) assert.equal(spawn[1], 0);
});

test('referral status only moves forward through valid steps', () => {
  assert.deepEqual(referralTransitions.sent, ['viewed', 'needs_information', 'declined']);
  assert.ok(!referralTransitions.sent.includes('accepted'));
  assert.ok(!referralTransitions.sent.includes('submitted'));
  assert.deepEqual(referralTransitions.accepted, ['submitted']);
  assert.deepEqual(referralTransitions.declined, []);
  assert.deepEqual(referralTransitions.submitted, []);
});
