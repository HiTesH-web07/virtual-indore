import test from 'node:test';
import assert from 'node:assert/strict';
import { districtForPosition } from '../dist/shared/types.js';

test('district lookup maps the four city zones', () => {
  assert.equal(districtForPosition(0, 18), 'rajwada');
  assert.equal(districtForPosition(-34, -28), 'vijay-nagar');
  assert.equal(districtForPosition(34, -24), 'new-palasia');
  assert.equal(districtForPosition(0, -48), 'apollo-tower');
});
