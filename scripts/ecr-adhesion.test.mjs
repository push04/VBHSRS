import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, stoppingM, muAvailable, BRAKE, fogRisk } from '../ecr/assets/adhesion.mjs';
const base = { temperature_2m: 12, relative_humidity_2m: 50, dew_point_2m: 2, precipitation: 0, visibility: 10000 };
test('classification matches the Python model', () => {
  assert.equal(classify(base), 'dry');
  assert.equal(classify({ ...base, precipitation: 1 }), 'wet');
  assert.equal(classify({ ...base, relative_humidity_2m: 98, dew_point_2m: 11.5 }), 'dew_or_fog');
  assert.equal(classify({ ...base, relative_humidity_2m: 88 }), 'damp');
  assert.equal(classify({ ...base, visibility: 400 }), 'dew_or_fog');
});
test('stopping distance parity with Python (dry emergency, LHB/ICF/MEMU = 737/702/434 m)', () => {
  const d = k => Math.round(stoppingM(BRAKE[k].v, BRAKE[k].emg, BRAKE[k].build, muAvailable(BRAKE[k].v, 'dry')));
  assert.deepEqual([d('LHB'), d('ICF'), d('MEMU')], [737, 702, 434]);
  assert.ok(Math.abs(stoppingM(100, 1, 0, 1) - 385.8) < 0.5);
});
test('fog risk formula', () => { assert.equal(fogRisk(10, 10, 100, 0), 1); assert.equal(fogRisk(20, 5, 60, 5), 0); });
