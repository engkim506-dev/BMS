# Phase 2 — File-by-File Testing Guide

Use this checklist from your project root (`BMS/`) to verify **every individual file** in the Phase 2 foundation, in exact dependency order.

---

## 1. Root & Security Config Files

### 1.1 `.env.example` & `.gitignore`
- **What it does:** Provides safe local config defaults while preventing `.env` secrets from ever being tracked by Git.
- **How to test:**
  ```bash
  cp .env.example .env
  git status -s
  ```
- **Expected output:** `.env` does **not** appear in `git status -s` (meaning `.gitignore` properly blocks it).

### 1.2 `docker-compose.yml`
- **What it does:** Defines all 7 containers, health checks, and the 3 isolated networks (`client_net`, `core_net`, `device_net`).
- **How to test:**
  ```bash
  docker compose --env-file .env config --services
  ```
- **Expected output:** Lists all 7 services with zero syntax errors:
  `mysql`, `ml-service`, `mosquitto`, `homeassistant`, `api`, `nodered`, `web`.

---

## 2. Database Schema & Seed Files (`api/migrations/` & `api/scripts/`)

*(Requires Docker running `bms-mysql`: `docker compose up -d mysql`)*

### 2.1 `api/migrations/001_init_schema.sql`
- **What it does:** Creates the 10 normalized MySQL `InnoDB` (`utf8mb4`) tables and foreign keys/unique indexes.
- **How to test:**
  ```bash
  docker exec -i bms-mysql mysql -ubms_app -pbms_local_app_change_me bms_db -e "SHOW TABLES;"
  ```
- **Expected output:** Exactly 10 tables:
  `alerts`, `buildings`, `control_logs`, `devices`, `energy_predictions`, `energy_readings`, `energy_thresholds`, `floors`, `rooms`, `users`.

### 2.2 `api/migrations/002_seed_demo_data.sql`
- **What it does:** Inserts demo roles (`admin`, `staff`, `viewer`), building/floor/room hierarchy, 5 virtual devices, thresholds, and initial energy readings.
- **How to test:**
  ```bash
  docker exec -i bms-mysql mysql -ubms_app -pbms_local_app_change_me bms_db \
    -e "SELECT id, email, role FROM users; SELECT id, label, ha_entity_id, current_state FROM devices;"
  ```
- **Expected output:** 3 users (`admin@bms.local`, `staff@bms.local`, `viewer@bms.local`) and 5 devices (`climate.meeting_room_ac_1`, `switch.study_light_1`, `switch.lobby_fan_2`, `climate.floor2_lab_ac_1`, `light.bms_7`).

### 2.3 `api/scripts/migrate.js` & `api/scripts/seed.js`
- **What they do:** Standalone Node CLI scripts to re-apply migrations/seeds against any configured MySQL instance (`DB_HOST`, `DB_PORT`).
- **How to test (inside running `bms-api` container):**
  ```bash
  docker compose up -d api
  docker exec -it bms-api npm run db:migrate
  docker exec -it bms-api npm run db:seed
  ```
- **Expected output:**
  `[db] Schema migration complete.` and `[db] Demo seed data applied successfully.`

---

## 3. Express Core API Files (`api/`)

*(Run `cd api && npm install` once before running standalone file checks below.)*

### 3.1 `api/eslint.config.js` (Code Quality Across All `api/` JS Files)
- **How to test:**
  ```bash
  cd api && npm run lint
  ```
- **Expected output:** Exits cleanly with no errors or warnings.

### 3.2 `api/src/config/env.js` (Production Secret Fail-Fast Guard)
- **What it does:** Loads `.env` and refuses to boot in `production` if unsafe default secrets (`change-me...` or `dev-only...`) are still set.
- **How to test:**
  ```bash
  cd api
  NODE_ENV=production JWT_SECRET=change-me node -e "require('./src/config/env')"
  ```
- **Expected output:** Throws `Error: Unsafe JWT_SECRET in production environment` (confirming unsafe secrets are blocked in prod).

### 3.3 `api/src/services/haClient.js` (Home Assistant Client + Mock Mode)
- **What it does:** Wraps the 4 Home Assistant REST calls (`/api/`, `/api/states`, `/api/states/<id>`, `/api/services/<domain>/<service>`) with timeouts and `HA_MOCK_MODE`.
- **How to test:**
  ```bash
  cd api
  HA_MOCK_MODE=true node -e "require('./src/services/haClient').checkHaHealth().then(console.log)"
  ```
- **Expected output:** `{ ok: true, mock: true, error: undefined }`

### 3.4 `api/src/middleware/auth.js`, `api/src/routes/health.js`, `api/src/routes/contracts.js` & `api/tests/api.test.js`
- **What they do:**
  - `health.js`: `/health` liveness and `/api/health` Zone 2 readiness
  - `auth.js`: JWT verification (`requireAuth`), RBAC (`requireRole`), and timing-safe `X-Ingest-Key` check (`requireIngestKey`)
  - `contracts.js`: Contract A (`GET /api/devices/discovery`), Contract B (`POST /api/energy` range check + duplicate skip), and role-protected routes
  - `api.test.js`: Automated Supertest suite exercising all of the above
- **How to test:**
  ```bash
  cd api
  node --test tests/api.test.js
  ```
- **Expected output:** `pass 6` (`fail 0`) across all 6 subtests:
  1. `GET /health` -> `200`
  2. `GET /api/health` -> `200`
  3. `GET /api/devices/discovery` -> `401` without key, `200` with `X-Ingest-Key`
  4. `POST /api/energy` -> accepts `0.125`, skips duplicate timestamp, rejects `-3.5` and `9999`
  5. `viewer` JWT -> `200` on `GET /api/devices`, `403` on toggle & `/api/users`
  6. `staff` JWT -> `200` on toggle, `403` on `/api/users`; `admin` JWT -> `200` on `/api/users`

---

## 4. Python ML Microservice Files (`ml-service/`)

*(Run `cd ml-service && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt` once first.)*

### 4.1 `ml-service/app/main.py` & `ml-service/tests/test_ml.py`
- **What they do:**
  - `GET /health`: Reports `IsolationForest` and `RandomForestRegressor` ready
  - `POST /detect-anomaly`: Flags sudden kWh spikes (`is_anomaly: true`) while keeping normal ticks `false`
  - `POST /forecast`: Generates 24 hourly future `predicted_kwh` points
- **How to test each test case individually or together:**
  ```bash
  cd ml-service
  .venv/bin/pytest tests/test_ml.py -v
  ```
- **Expected output:**
  - `test_health_endpoint PASSED`
  - `test_detect_anomaly_flags_extreme_spike PASSED`
  - `test_forecast_returns_24_hourly_predictions PASSED`

---

## 5. React 18 Web Client Files (`web/`)

*(Run `cd web && npm install` once first.)*

### 5.1 `web/src/utils/energyMath.js` & `web/tests/app.test.js`
- **What they do:** Implements and unit-tests the 5-minute energy formula `kWh = (wattage / 1000) * (5 / 60) * onFactor * timeFactor`.
- **How to test:**
  ```bash
  cd web && npx vitest run tests/app.test.js
  ```
- **Expected output:** `3 passed` (`1500W` day -> `0.125 kWh`, night `0.1` -> `0.0125 kWh`, `off` -> `0 kWh`).

### 5.2 `web/eslint.config.js`, `web/src/services/apiClient.js`, `web/src/App.jsx` & `web/vite.config.js`
- **What they do:** Lint rules, `/api` client wrapper, 3-Zone status dashboard UI, and Vite dev proxy/production bundler.
- **How to test:**
  ```bash
  cd web
  npm run lint
  npm run build
  ```
- **Expected output:** Zero lint errors + `dist/index.html` and `dist/assets/*` built cleanly.

---

## 6. Zone 1 & Zone 3 Infrastructure Files (`infra/`)

### 6.1 `infra/nodered/flows.json` & `infra/nodered/settings.js`
- **What they do:** Configures Node-RED environment bindings (`settings.js`) and wires the 12-node discovery + 5-min kWh simulation flow (`flows.json`).
- **How to test file syntax & embedded JS functions (no Docker required):**
  ```bash
  node -e "
  const fs = require('fs');
  const settings = require('./infra/nodered/settings.js');
  const flows = JSON.parse(fs.readFileSync('./infra/nodered/flows.json', 'utf8'));
  for (const n of flows) {
    if (n.type === 'function') new Function('msg', 'flow', 'global', n.func);
  }
  console.log('settings.js flowFile:', settings.flowFile, '| Validated nodes:', flows.length);
  "
  ```
- **Expected output:** `settings.js flowFile: flows.json | Validated nodes: 12`
- **Live runtime test (with Docker up):** Open `http://localhost:1880`, click the inject button on **`Every 60s (Discovery Poll)`**, then **`Every 5 Min (Meter Tick)`**, and check the right-hand **Debug** sidebar for `{ discovered_count: 3 }` and `{ accepted: 3, rejected: 0 }`.

### 6.2 `infra/mosquitto/mosquitto.conf`
- **What it does:** Starts the Eclipse Mosquitto MQTT broker on `:1883`.
- **How to test (with `docker compose up -d mosquitto`):**
  ```bash
  docker exec bms-mosquitto sh -c "
    mosquitto_sub -h 127.0.0.1 -p 1883 -t 'bms/test' -C 1 > /tmp/mqtt_out &
    sleep 1
    mosquitto_pub -h 127.0.0.1 -p 1883 -t 'bms/test' -m 'mqtt_ok'
    wait
    cat /tmp/mqtt_out
  "
  ```
- **Expected output:** `mqtt_ok`

### 6.3 `infra/homeassistant/configuration.yaml` & `infra/homeassistant/automations.yaml`
- **What they do:** Defines the 5 virtual building entities (`climate.meeting_room_ac_1`, `climate.floor2_lab_ac_1`, `switch.study_light_1`, `switch.lobby_fan_2`, `light.bms_7`) and the `18:00` weekday shutdown automation.
- **How to test config validity inside Home Assistant container:**
  ```bash
  docker compose up -d homeassistant
  docker exec bms-homeassistant python3 -m homeassistant --script check_config --config /config
  ```
- **Expected output:** Exits `0` with no configuration errors; entities appear at `http://localhost:8123` under **Developer Tools → States**.

---

## 7. CI Pipeline File (`.github/workflows/ci.yml`)

- **What it does:** Automatically runs Sections 1, 3, 4, 5, and `flows.json` checks on every `push` and `pull_request` to `main` or `develop`.
- **How to test:** Push a branch or commit to `https://github.com/engkim506-dev/BMS` and inspect the **Actions** tab — all 4 jobs (`API`, `Web`, `ML Service`, `Infra Config & Secret Guard`) should show green checkmarks.
