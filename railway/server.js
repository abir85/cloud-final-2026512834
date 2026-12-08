// S09 Beehive Monitor, Railway version.
// One Node service: ingest endpoint, processing, storage, API, live stream (SSE),
// email alert (temperature outside 32 to 37 C) and silent-device alert (15 minutes).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { computeWetBulb, statusFor } = require('./derive');

const PORT = process.env.PORT || 3000;
const DEVICE_ID = process.env.DEVICE_ID || 's09-2026512834';
const INGEST_KEY = process.env.INGEST_KEY || ''; // shared secret from the device
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const ALERT_EMAIL = process.env.ALERT_EMAIL || '';
const ALERT_FROM = process.env.ALERT_FROM || 'onboarding@resend.dev';
const SILENT_MS = 15 * 60 * 1000;

// ---------- storage: memory first, Postgres when DATABASE_URL works ----------
const mem = [];
let store = {
  async insert(d) { mem.push(d); if (mem.length > 5000) mem.shift(); },
  async latest(n) { return mem.filter((x) => x.deviceId === DEVICE_ID).slice(-n); },
  async range(from, to) {
    return mem.filter((x) => x.deviceId === DEVICE_ID && x.timestamp >= from && x.timestamp <= to).slice(0, 1000);
  },
};
console.log('storage: memory');

async function initPostgres() {
  const url = process.env.DATABASE_URL;
  if (!url) return console.log('DATABASE_URL not set, staying on memory storage');
  try {
    const { Pool } = require('pg');
    // Railway private network (railway.internal) has no TLS; the public proxy does.
    const ssl = /railway\.internal/.test(url) ? false : { rejectUnauthorized: false };
    const pool = new Pool({ connectionString: url, ssl });
    await pool.query(`CREATE TABLE IF NOT EXISTS readings (
      id TEXT PRIMARY KEY, device_id TEXT, scenario TEXT, temperature REAL, humidity REAL,
      wet_bulb REAL, status TEXT, ts TIMESTAMPTZ)`);
    const map = (r) => ({ id: r.id, deviceId: r.device_id, scenario: r.scenario, temperature: r.temperature,
      humidity: r.humidity, wetBulb: r.wet_bulb, status: r.status, timestamp: r.ts.toISOString() });
    store = {
      async insert(d) {
        await pool.query('INSERT INTO readings VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [d.id, d.deviceId, d.scenario, d.temperature, d.humidity, d.wetBulb, d.status, d.timestamp]);
      },
      async latest(n) {
        const r = await pool.query('SELECT * FROM readings WHERE device_id=$1 ORDER BY ts DESC LIMIT $2', [DEVICE_ID, n]);
        return r.rows.map(map).reverse();
      },
      async range(from, to) {
        const r = await pool.query('SELECT * FROM readings WHERE device_id=$1 AND ts>=$2 AND ts<=$3 ORDER BY ts ASC LIMIT 1000',
          [DEVICE_ID, from, to]);
        return r.rows.map(map);
      },
    };
    console.log('storage: postgres');
  } catch (e) {
    console.error('Postgres failed, staying on memory storage:', e.message);
  }
}
initPostgres();

// ---------- email ----------
async function sendEmail(subject, html) {
  console.log('EMAIL:', subject);
  if (!RESEND_API_KEY || !ALERT_EMAIL) return;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: ALERT_FROM, to: [ALERT_EMAIL], subject, html }),
    });
    if (!r.ok) console.error('email failed', r.status, await r.text());
  } catch (e) {
    console.error('email error', e.message);
  }
}

// ---------- live stream ----------
const clients = new Set();
function broadcast(doc) {
  const msg = `event: reading\ndata: ${JSON.stringify(doc)}\n\n`;
  for (const res of clients) res.write(msg);
}

// ---------- processing ----------
let lastTs = Date.now();
let silentSent = false;

async function processReading(body) {
  const temperature = Number(body.temperature);
  const humidity = Number(body.humidity);
  if (!body.deviceId || !Number.isFinite(temperature) || !Number.isFinite(humidity)) {
    return { error: 'deviceId, temperature and humidity are required' };
  }
  const timestamp = new Date().toISOString();
  const wetBulb = computeWetBulb(temperature, humidity); // rounded to 2 dp
  const status = statusFor(wetBulb); // uses the rounded value
  const doc = {
    id: `${body.deviceId}-${Date.now()}`,
    deviceId: body.deviceId,
    scenario: body.scenario,
    temperature,
    humidity,
    wetBulb,
    status,
    timestamp,
  };
  await store.insert(doc);
  broadcast(doc);
  lastTs = Date.now();
  silentSent = false;
  // Alert rule from the card: temperature outside 32 to 37 C
  if (temperature < 32 || temperature > 37) {
    sendEmail(`[S09] Beehive ALERT: ${temperature} C, ${humidity} %`,
      `<p>Device ${doc.deviceId}: temperature ${temperature} C, humidity ${humidity} %, wetBulb ${wetBulb}, status ${status}.</p>`);
  }
  return { doc };
}

setInterval(() => {
  if (!silentSent && Date.now() - lastTs > SILENT_MS) {
    silentSent = true;
    sendEmail('[S09] Beehive SILENT: no telemetry for 15 minutes',
      `<p>Device ${DEVICE_ID} sent no telemetry for 15 minutes.</p>`);
  }
}, 60 * 1000);

// ---------- http ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10000) req.destroy(); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      return res.end();
    }
    if (req.method === 'POST' && url.pathname === '/telemetry') {
      if (INGEST_KEY && req.headers['x-api-key'] !== INGEST_KEY) return json(res, 401, { error: 'bad key' });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'invalid JSON' }); }
      const r = await processReading(body);
      return r.error ? json(res, 400, r) : json(res, 200, r.doc);
    }
    if (req.method === 'GET' && url.pathname === '/api/getReadings') {
      let n = parseInt(url.searchParams.get('count'), 10);
      if (!Number.isInteger(n) || n < 1) n = 15;
      return json(res, 200, await store.latest(Math.min(n, 100)));
    }
    if (req.method === 'GET' && url.pathname === '/api/getHistory') {
      const from = new Date(url.searchParams.get('from'));
      const to = new Date(url.searchParams.get('to'));
      if (isNaN(from) || isNaN(to) || from > to) return json(res, 400, { error: 'use ?from=<ISO>&to=<ISO>' });
      return json(res, 200, await store.range(from.toISOString(), to.toISOString()));
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
    }
    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: 'server error' });
  }
});

if (require.main === module) server.listen(PORT, () => console.log('listening on', PORT));
module.exports = { server };
