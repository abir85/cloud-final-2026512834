# Logic App workflow

`workflow.json` below is a template. Before submitting, open your real Logic App
in the portal, go to **Logic app code view / Code tab**, and paste the exact
JSON here (replace `workflow.json`). Remove any connection IDs or keys.

Required behaviour (card S09):

- Trigger: Event Grid (IoT Hub `DeviceTelemetry` events)
- Event Grid advanced filter: `NumberNotInRange` on `data.body.temperature`, range 32 to 37
- Subject: `[S09] Beehive ALERT: <temperature> C, <humidity> %`
