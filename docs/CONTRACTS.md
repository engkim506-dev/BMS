# BMS2 — System Contracts & Role Matrix

Agreed interface specifications for parallel development across **Backend (`api/`)**, **Web (`web/`)**, **ML (`ml-service/`)**, and **Device/Energy Simulation (`infra/`)**.

---

## 1. Role-Based Access Control (RBAC) Matrix

Users sign in with **email + password** (`POST /api/auth/login`) and receive a signed **JWT valid for 8 hours**.

| Capability | Route | `admin` | `staff` | `viewer` |
|---|---|:---:|:---:|:---:|
| Sign in / View profile | `POST /api/auth/login`, `GET /api/auth/me` | Yes | Yes | Yes |
| Manage users (create / deactivate / role) | `/api/users` | Yes | No | No |
| Manage spatial hierarchy (buildings/floors/rooms) | `/api/buildings`, `/api/floors`, `/api/rooms` | Yes | Read | Read |
| Register / update / deactivate devices | `POST/PUT/DELETE /api/devices` | Yes | No | No |
| Control device state (`on` / `off` / `cool` + temp) | `POST /api/devices/:id/state` | Yes | Yes | No |
| View device dashboard | `GET /api/devices` | Yes | Yes | Yes |
| View historical energy & 24h ML forecast | `GET /api/energy`, `GET /api/energy/forecast` | Yes | Yes | Yes |
| Configure energy thresholds | `POST/PUT/DELETE /api/alerts/thresholds` | Yes | No | No |
| Acknowledge / resolve alerts | `PATCH /api/alerts/:id/status` | Yes | Yes | No |
| View control logs & alert history | `GET /api/logs`, `GET /api/alerts` | Yes | Yes | Yes |

- Missing/expired JWT -> `401 Unauthorized`
- Insufficient role -> `403 Forbidden`

---

## 2. Contract A — Device Discovery (Node-RED <-> Express)

Node-RED polls Express every **60 seconds** so newly registered devices start generating simulated energy without restarting Node-RED.

- **Request:**
  ```http
  GET /api/devices/discovery
  X-Ingest-Key: <INGEST_KEY>
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "poll_interval_seconds": 60,
    "devices": [
      {
        "id": 1,
        "label": "Meeting Room 1 AC",
        "type": "ac",
        "ha_entity_id": "climate.meeting_room_ac_1",
        "wattage": 1500,
        "is_active": true
      }
    ]
  }
  ```

---

## 3. Contract B — Energy Batch Ingestion (Node-RED -> Express)

Every **5 minutes**, Node-RED reads each active device's live state from Home Assistant (`GET /api/states/<ha_entity_id>`), computes simulated energy:

```text
kWh = (wattage / 1000) * (5 / 60) * on_factor * time_factor
```
- `on_factor`: `1.0` when `state` is `on` or `cool`; `0.0` when `off`
- `time_factor`: `1.0` weekday daytime (08:00–18:00), `0.1` night (22:00–06:00), `0.3` weekend, `0.5` shoulder hours

Node-RED posts all readings in a single batch:

- **Request:**
  ```http
  POST /api/energy
  Content-Type: application/json
  X-Ingest-Key: <INGEST_KEY>
  ```
  ```json
  {
    "readings": [
      {
        "device_id": 1,
        "value_kwh": 0.125,
        "measured_at": "2026-12-04T07:00:00Z"
      }
    ]
  }
  ```
- **Express Validation Rules:**
  1. Verify `X-Ingest-Key` (`401` if invalid).
  2. Reject negative or physically impossible `value_kwh` (`0 <= value_kwh <= 50` kWh per 5-min interval).
  3. Deduplicate on `(device_id, measured_at)` (`UNIQUE KEY uq_device_measured_at`).
  4. Evaluate static `energy_thresholds` + call ML microservice `POST /detect-anomaly`.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "accepted": 4,
    "rejected": 0,
    "duplicates_skipped": 0,
    "alerts_created": 0
  }
  ```

---

## 4. Device Control Contract (Browser -> Express -> Home Assistant -> MySQL)

- **Request:**
  ```http
  POST /api/devices/:id/state
  Authorization: Bearer <JWT>
  Content-Type: application/json
  ```
  ```json
  {
    "state": "off",
    "target_temperature": 24.0
  }
  ```
- **Strict Execution Order:**
  1. Verify JWT (`401`) and role is `admin` or `staff` (`403`).
  2. Lookup device `:id` in MySQL (`404` if not found / inactive).
  3. Call Home Assistant `POST /api/services/<domain>/<service>` (`5s` timeout).
  4. **If HA returns `200 OK`:**
     - `UPDATE devices SET current_state = ? WHERE id = ?`
     - `INSERT INTO control_logs (..., result = 'success')`
     - Return `200 OK` with updated device state.
  5. **If HA fails or times out:**
     - Do **NOT** modify `devices.current_state`.
     - `INSERT INTO control_logs (..., result = 'failed')`
     - Return `502 Bad Gateway` (`{ "error": "Cannot reach device controller" }`).

---

## 5. Known Demo Timing Delays

1. **Device discovery (~60 seconds):** Newly added devices appear in Node-RED on its next 60-second discovery poll.
2. **Energy chart lag (up to 5 minutes):** Device cards update immediately on toggle (reading `devices.current_state`), whereas historical energy charts update on Node-RED's 5-minute batch tick.
3. **Dashboard auto-refresh (~60 seconds):** React polls Express every 60 seconds for fresh readings and alerts.
