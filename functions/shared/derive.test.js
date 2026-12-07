const assert = require('assert');
const { computeWetBulb, statusFor } = require('./derive');

const vectors = [
  { T: 35, RH: 50, wetBulb: 26.6, status: 'BROOD OK' },
  { T: 25, RH: 40, wetBulb: 16.38, status: 'COOL' },
];

for (const v of vectors) {
  const wb = computeWetBulb(v.T, v.RH);
  assert.strictEqual(wb.toFixed(2), v.wetBulb.toFixed(2), `wetBulb for ${v.T}/${v.RH}`);
  assert.strictEqual(statusFor(wb), v.status, `status for ${v.T}/${v.RH}`);
  console.log(`OK  T=${v.T} RH=${v.RH} -> ${wb.toFixed(2)} ${statusFor(wb)}`);
}

// Band edges
assert.strictEqual(statusFor(19.99), 'COOL');
assert.strictEqual(statusFor(20), 'BROOD OK');
assert.strictEqual(statusFor(27.99), 'BROOD OK');
assert.strictEqual(statusFor(28), 'OVERHEAT');
console.log('OK  band edges');
