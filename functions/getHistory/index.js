// Extension C3: readings in a time range, GET /api/getHistory?from=<ISO>&to=<ISO>
const { getContainer } = require('../shared/cosmos');

const DEVICE_ID = process.env.DEVICE_ID || 's09-2026512834';
const MAX_ROWS = 1000;

module.exports = async function (context, req) {
  const from = new Date(req.query.from);
  const to = new Date(req.query.to);
  if (isNaN(from) || isNaN(to) || from > to) {
    context.res = { status: 400, body: { error: 'Use ?from=<ISO date>&to=<ISO date> with from <= to' } };
    return;
  }

  try {
    const { resources } = await getContainer()
      .items.query(
        {
          query:
            'SELECT TOP @max c.deviceId, c.temperature, c.humidity, c.wetBulb, c.status, c.timestamp ' +
            'FROM c WHERE c.deviceId = @d AND c.timestamp >= @from AND c.timestamp <= @to ' +
            'ORDER BY c.timestamp ASC',
          parameters: [
            { name: '@max', value: MAX_ROWS },
            { name: '@d', value: DEVICE_ID },
            { name: '@from', value: from.toISOString() },
            { name: '@to', value: to.toISOString() },
          ],
        },
        { partitionKey: DEVICE_ID }
      )
      .fetchAll();

    context.res = { headers: { 'Content-Type': 'application/json' }, body: resources };
  } catch (e) {
    context.log.error(e.message);
    context.res = { status: 500, body: { error: 'query failed' } };
  }
};
