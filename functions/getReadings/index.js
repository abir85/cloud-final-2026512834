const { getContainer } = require('../shared/cosmos');

const DEVICE_ID = process.env.DEVICE_ID || 's09-2026512834';

module.exports = async function (context, req) {
  let n = parseInt(req.query.count, 10);
  if (!Number.isInteger(n) || n < 1) n = 15;
  n = Math.min(n, 100);

  try {
    const { resources } = await getContainer()
      .items.query(
        {
          query:
            'SELECT TOP @n c.id, c.deviceId, c.scenario, c.temperature, c.humidity, c.wetBulb, c.status, c.timestamp ' +
            'FROM c WHERE c.deviceId = @d ORDER BY c.timestamp DESC',
          parameters: [
            { name: '@n', value: n },
            { name: '@d', value: DEVICE_ID },
          ],
        },
        { partitionKey: DEVICE_ID }
      )
      .fetchAll();

    context.res = {
      headers: { 'Content-Type': 'application/json' },
      body: resources.reverse(), // oldest first
    };
  } catch (e) {
    context.log.error(e.message);
    context.res = { status: 500, body: { error: 'query failed' } };
  }
};
