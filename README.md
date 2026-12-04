# BMS2 — Building Management System

Role-based campus **Building Management System (BMS)** for monitoring and controlling virtual building devices (air conditioners, lights, and fans/switches), simulating 5-minute energy consumption, detecting anomalies, and forecasting 24-hour energy demand.

> **Phase 2 Deliverable:** Reproducible local stack with 3-zone Docker network isolation, 10 normalized MySQL tables + seed data, Express API gateway, React 18 web client, Python FastAPI ML microservice, Home Assistant virtual entities, Node-RED 5-minute energy simulator, Eclipse Mosquitto MQTT broker, linting, automated tests, and GitHub Actions CI.

---

## 1. System Architecture & Security Zones

```text
ZONE 1 · CLIENTS (Untrusted — client_net)
  ├── Browser: React 18 + Vite + Tailwind + Chart.js (:3000) ──► JWT (8h)
  ├── Node-RED: 60s discovery + 5-min kWh simulator (:1880) ───► X-Ingest-Key
  └── OpenClaw + Telegram (Term 3, :18789 — out of MVP) ───────► Scoped Service JWT
                                  │
                                  ▼  (Single Door In)
ZONE 2 · CORE VAULT (Trusted — core_net)
  ├── Express API (:5000)  [CORS · Helmet · Rate-Limit · JWT · RBAC · Validator]
  ├── MySQL 8.0 (:3306 internal only — NEVER exposed outside core_net)
  └── Python ML Service (:8000 internal — IsolationForest & RandomForestRegressor)
                                  │
                                  ▼  (REST 5s timeout + MQTT)
ZONE 3 · DEVICES (Semi-Trusted — device_net)
  ├── Home Assistant (:8123)  [Device State Truth — virtual climate, light, switch]
  └── Eclipse Mosquitto (:1883)  [MQTT Event Bus — bms/<id>/set & bms/<id>/state]
```

### Non-Negotiable Design Rules
1. **One Door In:** Clients (`web`, `nodered`, mobile, future agent) talk **only** to Express (`:5000`). MySQL (`:3306`) is isolated inside `core_net` with no host port exposed.
2. **Home Assistant First, Log Second:** Device toggles call Home Assistant (`:8123`) first. Express updates `devices.current_state` and writes `control_logs (result='success')` **only after** HA returns `200 OK`. If HA fails or times out (`5s`), `current_state` stays untouched, `control_logs (result='failed')` is recorded, and Express returns `502`.

---

## 2. Repository Structure

```text
BMS/
├── .github/
│   ├── workflows/ci.yml            # GitHub Actions CI (API, Web, ML, Docker/Flow checks)
│   └── PULL_REQUEST_TEMPLATE.md    # PR architecture & test checklist
├── api/                            # Zone 2: Express.js API Gateway (:5000)
│   ├── migrations/
│   │   ├── 001_init_schema.sql     # 10 normalized InnoDB tables (utf8mb4)
│   │   └── 002_seed_demo_data.sql  # Demo users, rooms, devices, thresholds & readings
│   ├── scripts/                    # Standalone CLI runners (db:migrate, db:seed)
│   ├── src/                        # Express app, auth/RBAC, HA & ML clients, routes
│   └── tests/                      # Supertest + node:test API & contract suite
├── web/                            # Zone 1: React 18 + Vite + Tailwind + Chart.js (:3000)
│   ├── src/                        # UI components, API client, energy helpers
│   └── tests/                      # Vitest unit tests
├── ml-service/                     # Zone 2: Python 3 + FastAPI + Scikit-learn (:8000)
│   ├── app/main.py                 # /health, /detect-anomaly, /forecast
│   └── tests/test_ml.py            # Pytest suite
├── infra/                          # Zone 1/3 Simulation Configs
│   ├── homeassistant/              # configuration.yaml + 18:00 shutdown automations.yaml
│   ├── nodered/                    # flows.json (60s discovery + 5-min kWh batch) & settings.js
│   └── mosquitto/                  # mosquitto.conf (:1883)
├── docs/
│   └── CONTRACTS.md                # RBAC matrix, Contract A (Discovery) & Contract B (Energy)
├── CONTRIBUTING.md                 # Branching strategy, commit conventions & PR rules
├── docker-compose.yml              # Full reproducible local stack + healthchecks
└── .env.example                    # Safe environment variable template
```

---

## 3. Quick Start — Clone to Running Demo (Docker Compose)

### Prerequisites
- **Docker Desktop** (or Docker Engine 24+ with `docker compose`)
- **Git**

### Step 1: Clone & Create Local `.env`
```bash
git clone https://github.com/engkim506-dev/BMS.git
cd BMS
cp .env.example .env
```

### Step 2: Launch All Services
```bash
docker compose up --build -d
docker compose ps
```
On first startup, MySQL automatically runs `001_init_schema.sql` (creating all 10 tables) and `002_seed_demo_data.sql` (seeding demo users, spatial hierarchy, virtual devices, thresholds, and sample readings).

### Step 3: Verify Health & Open Services

| Service | Local URL / Port | Purpose |
|---|---|---|
| **React Web App** | `http://localhost:3000` | Staff / Admin / Viewer dashboard |
| **Express API Health** | `http://localhost:5000/api/health` | Zone 2 readiness report (MySQL, HA, ML) |
| **Home Assistant** | `http://localhost:8123` | Virtual building state machine (`climate`, `switch`, `light`) |
| **Node-RED Editor** | `http://localhost:1880` | 60s device discovery + 5-min simulated meter flow |
| **Mosquitto MQTT** | `localhost:1883` | MQTT event bus (`bms/<id>/set`, `bms/<id>/state`) |
| **MySQL 8.0** | `mysql:3306` *(internal)* | Unexposed outside `core_net` |
| **ML Microservice** | `ml-service:8000` *(internal)* | Anomaly detection & 24h demand forecasting |

### Step 4: Connect Real Home Assistant Token (When Ready for Phase 3/6)
By default, `.env.example` sets `HA_MOCK_MODE=true` so you can develop API and UI features immediately before completing Home Assistant's onboarding wizard. To switch to live Home Assistant virtual entities:
1. Open `http://localhost:8123` and finish the 1-minute onboarding screen.
2. Click your profile (bottom-left) → **Security** → **Long-Lived Access Tokens** → **Create Token**.
3. Paste the token into `.env` as `HA_TOKEN=<your_token>` and set `HA_MOCK_MODE=false`.
4. Restart `api` and `nodered`:
   ```bash
   docker compose up -d --force-recreate api nodered
   ```

---

## 4. Seeded Demo Accounts & Virtual Devices

### Demo Accounts *(Local Development Only)*

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Admin** | `admin@bms.local` | `Admin@1234` | Full access: manage users, hierarchy, devices, thresholds, control, logs |
| **Staff** | `staff@bms.local` | `Staff@1234` | Control devices, acknowledge/resolve alerts, view dashboard & charts |
| **Viewer** | `viewer@bms.local` | `Viewer@1234` | Read-only access to dashboard, energy charts,forecasts, and logs |

### Pre-Seeded Virtual Devices

| ID | Label | Room | HA Entity ID | Initial State | Power |
|---:|---|---|---|---|---:|
| 1 | Meeting Room 1 AC | Meeting Room 1 (F2) | `climate.meeting_room_ac_1` | `cool` (24.0°C) | 1500 W |
| 2 | Study Room Light 1 | Study Room A (F1) | `switch.study_light_1` | `on` | 60 W |
| 3 | Lobby Fan 2 | Main Lobby (F1) | `switch.lobby_fan_2` | `off` | 75 W |
| 4 | Floor 2 Lab AC | Server & IoT Lab (F2) | `climate.floor2_lab_ac_1` | `cool` (23.0°C) | 1800 W |
| 5 | Floor 2 Corridor Light | Meeting Room 1 (F2) | `light.bms_7` | `off` | 45 W |

---

## 5. Running Services, Linting & Tests Without Docker

### Backend (`api/`)
```bash
cd api
npm install
npm run lint        # ESLint check
npm test            # Health, Contract A/B, and RBAC test suite
npm run dev         # Starts Express on http://localhost:5000
npm run db:migrate  # Applies 001_init_schema.sql against configured MySQL
npm run db:seed     # Applies 002_seed_demo_data.sql against configured MySQL
```

### Frontend (`web/`)
```bash
cd web
npm install
npm run lint        # ESLint check
npm test            # Vitest unit tests
npm run build       # Production Vite bundle check
npm run dev         # Starts Vite on http://localhost:3000 (proxies /api -> :5000)
```

### ML Microservice (`ml-service/`)
```bash
cd ml-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```

---

## 6. Known Demo Delays & Recovery Commands

1. **New device discovery (~60 seconds):** After an Admin adds a device, Node-RED picks it up on its next 60-second `GET /api/devices/discovery` poll — no restart required.
2. **Energy chart lag (up to 5 minutes):** Device cards update immediately on toggle (`devices.current_state`), while historical energy charts update on Node-RED's 5-minute `POST /api/energy` batch cycle.
3. **Full clean reset (wipes local DB & volumes):**
   ```bash
   docker compose down -v
   docker compose up --build -d
   ```

See [`docs/CONTRACTS.md`](./docs/CONTRACTS.md) for API payload contracts and [`CONTRIBUTING.md`](./CONTRIBUTING.md) for branch and PR rules.
