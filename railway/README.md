# Railway version (S09)

One Node service does: ingest (`POST /telemetry`), wetBulb and status, storage (Postgres), API
(`/api/getReadings`, `/api/getHistory`), live dashboard (`/`, Server-Sent Events at `/events`),
email alert (temperature outside 32 to 37 C) and silent-device alert (15 minutes).

Environment variables on Railway:

| Name | Value |
|---|---|
| `DATABASE_URL` | reference from the Railway Postgres service |
| `INGEST_KEY` | a long random string; same value in the device `secrets.h` |
| `RESEND_API_KEY` | key from resend.com (free) |
| `ALERT_EMAIL` | your email (with Resend's test sender it must be the email of your Resend account) |
| `DEVICE_ID` | `s09-2026512834` |

Local test: `npm test` (no database needed).
