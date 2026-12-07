# SenseCloud Final Project: Scenario S09 Beehive Monitor

## 1. Student
- Name: Hossain MD Abir (호사인 엠디 아비르)
- Student ID: 2026512834
- Scenario: S09, Beehive Monitor
- Customer: a beekeeper who keeps a sensor inside a hive; the brood nest must stay near 35 °C.

Card settings: device ID `s09-2026512834`, `scenario = "S09"`, sending interval 45 s, tags `course = cloud-final`, `scenario = S09`.

## 2. Architecture

```
Wokwi ESP32-S3 + DHT22
        | MQTT (TLS, one connection, application/json, utf-8)
        v
   Azure IoT Hub (F1) ---- route: archive ----> Blob Storage (raw JSON)
        |  \---- route: events (built-in endpoint)
        |                         |
        |                         v
        |              Function processTelemetry
        |               |-> Cosmos DB (wetBulb, status)
        |               '-> Azure SignalR -> Dashboard (live)
        |
        '--> Event Grid (filter temp outside 32-37) --> Logic App --> Alert email

Dashboard --HTTP--> getReadings / getHistory (Functions, CORS) --> Cosmos DB
Azure Monitor: silent-device alert (no telemetry for 15 min) --> email
```

## 3. Resource inventory

Fill in your real names. Every row must carry the tags `course = cloud-final` and `scenario = S09`.

| Resource name | Type | Tier / plan | Region | Tags |
|---|---|---|---|---|
| TODO | IoT Hub | F1 (free) | TODO | course=cloud-final, scenario=S09 |
| TODO | Storage account | Standard LRS | TODO | course=cloud-final, scenario=S09 |
| TODO | Cosmos DB account | Free tier | TODO | course=cloud-final, scenario=S09 |
| TODO | Function App | Consumption | TODO | course=cloud-final, scenario=S09 |
| TODO | Azure SignalR Service | Free | TODO | course=cloud-final, scenario=S09 |
| TODO | Event Grid subscription / topic | Basic | TODO | course=cloud-final, scenario=S09 |
| TODO | Logic App | Consumption | TODO | course=cloud-final, scenario=S09 |
| TODO | Azure Monitor alert rule + action group | n/a | TODO | course=cloud-final, scenario=S09 |

## 4. Derived metric and status

Stull wet-bulb temperature, computed in `functions/shared/derive.js` and used by `processTelemetry`:

```
wetBulb = T*atan(0.151977*sqrt(RH+8.313659)) + atan(T+RH) - atan(RH-1.676331)
          + 0.00391838*RH^1.5*atan(0.023101*RH) - 4.686035      (atan in radians)
```

The result is rounded to 2 decimals, stored as `wetBulb`, and the rounded value picks `status`:

| wetBulb | status |
|---|---|
| below 20 | COOL |
| 20 up to (not incl.) 28 | BROOD OK |
| 28 or higher | OVERHEAT |

Test vectors (run `npm test` in `functions/`):

| T | RH | wetBulb | status | Email alert |
|---|---|---|---|---|
| 35 | 50 | 26.60 | BROOD OK | No (35 is inside 32-37) |
| 25 | 40 | 16.38 | COOL | Yes (25 is outside 32-37) |

Colours on the dashboard: COOL blue, BROOD OK green, OVERHEAT red.

Alert: Event Grid advanced filter `NumberNotInRange data.body.temperature, 32 to 37`.
Subject: `[S09] Beehive ALERT: <temperature> C, <humidity> %`.
Silent-device alert: email when no telemetry for 15 minutes.
Dashboard widget: wetBulb trend arrow vs previous reading (↑ if rose by more than 0.5, ↓ if fell by more than 0.5, → otherwise).

## 5. Extension: C3 History API and chart

- What: `getHistory?from=<ISO>&to=<ISO>` returns the readings of my device in a time range, and the dashboard draws a line chart of `wetBulb` for the range the user picks.
- How: the Function runs a parameterised Cosmos DB query (`WHERE c.deviceId = @d AND c.timestamp >= @from AND c.timestamp <= @to ORDER BY c.timestamp ASC`), restricted to one partition and capped at 1000 rows to save RU. The dashboard uses Chart.js.
- Why: TODO write your own reason here (for example: it was not self-study, it reuses the Cosmos DB query skills from class, and a beekeeper wants to see the brood temperature trend over a day).

## 6. Problems and solutions

TODO: write at least three real problems you met and how you solved them.

1. TODO
2. TODO
3. TODO

## 7. Demo video

TODO: link (unlisted YouTube or Google Drive, max 5 minutes, check it opens in a private window).

## Repository layout

- `firmware/` Wokwi sketch, diagram.json, Wokwi link (`secrets.h` is git-ignored)
- `functions/` processTelemetry, getReadings, getHistory, negotiate (+ `shared/`)
- `dashboard/` index.html
- `logicapp/` workflow JSON
- `docs/evidence/` screenshots
