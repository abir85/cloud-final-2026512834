# SenseCloud Final Project: Scenario S09 Beehive Monitor

## 1. Student
- Name: Hossain MD Abir (호사인 엠디 아비르)
- Student ID: 2026512834
- Scenario: S09, Beehive Monitor
- Customer: a beekeeper who keeps a sensor inside a hive; the brood nest must stay near 35 °C.

Card settings: device ID `s09-2026512834`, `scenario = "S09"`, sending interval 45 s, tags `course = cloud-final`, `scenario = S09`.

> **Important note about the platform.** I could not get an Azure subscription (see problem 2 below), so the
> running system is built on **Railway**. The folder `railway/` is the deployed system. The folders `functions/`,
> `logicapp/`, `dashboard/` and `firmware/sketch.ino` contain my Azure version, which was written but **never
> deployed or tested on Azure**. I kept them in the repository to show the intended Azure design.

## 2. Architecture (deployed on Railway)

```
Wokwi ESP32-S3 + DHT22   (every 45 s)
        | HTTPS POST /telemetry, JSON, header X-Api-Key
        v
Railway service "cloud-final-2026512834" (Node.js)
   |-- computes wetBulb (Stull) and status
   |-- stores the reading in ----------------> Railway Postgres  (table readings)
   |-- pushes the reading live (SSE /events) -> Dashboard in the browser (served by the same service)
   |-- temperature outside 32 to 37 C ------> Resend email API -> alert email
   '-- timer: no reading for 15 minutes ----> Resend email API -> silent-device email

Dashboard --GET /api/getReadings, /api/getHistory--> same Railway service --> Postgres
```

## 3. Resource inventory

Railway has no resource tags. The required tags are written here and in the Railway project description instead.

| Resource name | Type | Tier or plan | Region | Tags |
|---|---|---|---|---|
| cloud-final-2026512834 | Railway service (Node.js, from GitHub repo, root `/railway`) | Trial plan | US East | course=cloud-final, scenario=S09 (documented, Railway has no tags) |
| Postgres | Railway database | Trial plan | US East | course=cloud-final, scenario=S09 (documented) |
| Resend | Email API (alerts) | Free | n/a | n/a |
| abir85/cloud-final-2026512834 | GitHub repository | Free | n/a | n/a |

Environment variables of the service: `DATABASE_URL`, `INGEST_KEY`, `DEVICE_ID`, `RESEND_API_KEY`, `ALERT_EMAIL` (values are not in the repository).

## 4. Derived metric and status

Stull wet-bulb temperature, computed in `railway/derive.js` (same code as `functions/shared/derive.js`):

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

Test vectors (run `npm test` in `railway/`):

| T | RH | wetBulb | status | Email alert |
|---|---|---|---|---|
| 35 | 50 | 26.60 | BROOD OK | No (35 is inside 32-37) |
| 25 | 40 | 16.38 | COOL | Yes (25 is outside 32-37) |

Colours on the dashboard: COOL blue, BROOD OK green, OVERHEAT red.

Alert: temperature outside 32 to 37 °C. Subject: `[S09] Beehive ALERT: <temperature> C, <humidity> %`.
Silent-device alert: email when no telemetry for 15 minutes (`[S09] Beehive SILENT: no telemetry for 15 minutes`).
Dashboard widget: wetBulb trend arrow vs previous reading (↑ if rose by more than 0.5, ↓ if fell by more than 0.5, → otherwise).

## 5. Extension: C3 History API and chart

- What: `GET /api/getHistory?from=<ISO>&to=<ISO>` returns the readings of my device in a time range, and the dashboard draws a line chart of `wetBulb` for the range the user picks.
- How: the service runs a parameterised SQL query (`WHERE device_id = $1 AND ts >= $2 AND ts <= $3 ORDER BY ts`), capped at 1000 rows. The dashboard uses Chart.js.
- Why I chose it: C3 is not a self-study option, so I could build it with what we learned in class (an API, a database query and a browser dashboard) and be sure that I can explain and change every line during the defense. It also helps my customer: a beekeeper wants to see how the wet-bulb value of the hive changed over the last hours or days, not only the latest reading, to see whether the brood nest stayed in the BROOD OK band.

## 6. Problems and solutions

1. **Git push was rejected with 403.** `git push` failed with `Permission to abir85/cloud-final-2026512834.git denied to <another user>`. Windows had cached the GitHub login of a different account in Credential Manager, so Git pushed as that account. Solution: I listed the saved credentials with `cmdkey /list | findstr github`, deleted the entry with `cmdkey /delete:git:https://github.com`, and ran `git push` again. Git Credential Manager asked me to sign in in the browser and I authorised with my own account.

2. **Could not get an Azure for Students subscription.** Signing in with my personal Outlook account sent me to the paid sign-up that asks for a credit card, and the student offer said I was not eligible. With my other account the verification page said that my school email had already been used this year, and the Azure portal showed 0 subscriptions. Reason: the student offer is linked to one Microsoft account per student, and my lab account could not be found. Solution: I could not create the Azure resources, so I rebuilt the pipeline on Railway (Node.js service, Postgres, email API) and kept my Azure code in the repository.

3. **The first Wokwi sketch could not connect (`failed rc=-2`).** The MQTT client for IoT Hub connected to WiFi but the connection to the server failed again and again. The state code -2 of PubSubClient means that the connection to the server could not be made; the host in `secrets.h` was only a placeholder. Solution: for the Railway version the device sends the reading with an HTTPS POST (`railway/sketch_http.ino`) to the Railway URL, and the real URL and key are in `secrets.h`, which is not in the repository.

4. **First Railway deploy failed during the build.** Railway looked for `package.json` in the repository root, but my service is in the folder `railway/`. Solution: in the service settings I set the Root Directory to `/railway`, and the next deploy was successful.

5. **Data was lost on restart.** The first version of the server kept the readings in memory. Solution: I added a Railway Postgres database, `DATABASE_URL` as a variable, and the server now stores every reading in the table `readings`. If the database is not reachable, the server falls back to memory and writes a message to the log.

## 7. Demo video

Link: (paste the unlisted YouTube or Google Drive link here)

## Repository layout

- `railway/` the deployed system: `server.js`, `derive.js`, `public/index.html` (dashboard), `sketch_http.ino`, `test.js`
- `firmware/` Wokwi project files (`diagram.json`, Wokwi link, Azure/MQTT sketch; `secrets.h` is git-ignored)
- `functions/`, `logicapp/`, `dashboard/` Azure version, written but not deployed
- `docs/evidence/` screenshots
