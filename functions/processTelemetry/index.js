const { computeWetBulb, statusFor } = require('../shared/derive');

module.exports = async function (context, message) {
  let m = message;
  if (Buffer.isBuffer(m)) m = m.toString('utf-8');
  if (typeof m === 'string') {
    try {
      m = JSON.parse(m);
    } catch (e) {
      context.log.error('Message is not valid JSON, skipped');
      return;
    }
  }

  const temperature = Number(m.temperature);
  const humidity = Number(m.humidity);
  if (!Number.isFinite(temperature) || !Number.isFinite(humidity)) {
    context.log.warn('Missing or invalid temperature/humidity, skipped');
    return;
  }

  const timestamp = context.bindingData.enqueuedTimeUtc
    ? new Date(context.bindingData.enqueuedTimeUtc).toISOString()
    : new Date().toISOString();

  const wetBulb = computeWetBulb(temperature, humidity); // rounded to 2 dp
  const status = statusFor(wetBulb); // uses the rounded value

  const doc = {
    id: `${m.deviceId}-${Date.parse(timestamp)}`,
    deviceId: m.deviceId,
    scenario: m.scenario,
    temperature,
    humidity,
    wetBulb,
    status,
    timestamp,
  };

  context.bindings.outDoc = doc;
  context.bindings.signalRMessages = [{ target: 'newReading', arguments: [doc] }];
  context.log(`processTelemetry ${doc.deviceId} T=${temperature} RH=${humidity} wetBulb=${wetBulb} ${status}`);
};
