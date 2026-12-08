// Local test: node test.js
const assert = require('assert');
process.env.DEVICE_ID = 's09-2026512834';
const { server } = require('./server');

async function call(port, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json() };
}

server.listen(0, async () => {
  const port = server.address().port;
  const base = { deviceId: 's09-2026512834', scenario: 'S09' };
  try {
    let r = await call(port, 'POST', '/telemetry', { ...base, temperature: 35, humidity: 50 });
    assert.strictEqual(r.data.wetBulb, 26.6);
    assert.strictEqual(r.data.status, 'BROOD OK');
    r = await call(port, 'POST', '/telemetry', { ...base, temperature: 25, humidity: 40 });
    assert.strictEqual(r.data.wetBulb, 16.38);
    assert.strictEqual(r.data.status, 'COOL');
    r = await call(port, 'POST', '/telemetry', { ...base, temperature: 'x', humidity: 40 });
    assert.strictEqual(r.status, 400);
    r = await call(port, 'GET', '/api/getReadings?count=15');
    assert.strictEqual(r.data.length, 2);
    const to = new Date(Date.now() + 1000).toISOString();
    const from = new Date(Date.now() - 60000).toISOString();
    r = await call(port, 'GET', `/api/getHistory?from=${from}&to=${to}`);
    assert.strictEqual(r.data.length, 2);
    r = await call(port, 'GET', '/api/getHistory?from=bad&to=bad');
    assert.strictEqual(r.status, 400);
    console.log('ALL TESTS PASSED');
  } catch (e) {
    console.error('FAILED', e);
    process.exitCode = 1;
  }
  server.close();
  process.exit(process.exitCode || 0);
});
