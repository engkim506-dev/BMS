# Contributing & Branch Rules — BMS2

This guide defines our repository workflow, branch naming rules, code checks, and non-negotiable architectural invariants agreed in **Phase 2 (Set up development foundation)**.

---

## 1. Non-Negotiable Architecture Rules

Every pull request must preserve these three rules:

1. **One Door In:** Browser (`web`), Mobile (future), Node-RED (`nodered`), and OpenClaw (`agent`, Term 3) talk **only** to Express (`api` on `:5000`). Nothing outside `core_net` may connect to MySQL (`:3306`) directly.
2. **Home Assistant First, Log Second:** On any device toggle or temperature change, Express must call Home Assistant (`:8123`) **first**. Only after Home Assistant confirms (`200 OK`) may Express update `devices.current_state` and insert `result = 'success'` into `control_logs`. On timeout or failure, preserve `current_state`, log `result = 'failed'`, and return `502`.
3. **Never Commit Secrets:** Never commit `.env`, `HA_TOKEN`, `JWT_SECRET`, database passwords, or tokens into Git or log statements. Update `.env.example` with safe placeholder values whenever adding a new environment variable.

---

## 2. Branch Strategy

| Branch | Purpose | Rules |
|---|---|---|
| `main` | Stable, demo-ready releases | Protected. Merge via Pull Request only after CI passes and at least 1 teammate reviews. |
| `develop` | Active integration branch | Default base branch for feature work during sprints. CI must pass before merging. |
| `feat/<scope>-<short-desc>` | New feature work | Examples: `feat/api-jwt-login`, `feat/web-device-cards`, `feat/nodered-energy-loop` |
| `fix/<scope>-<short-desc>` | Bug fixes | Examples: `fix/api-ha-timeout`, `fix/web-token-expiry` |
| `chore/<scope>-<short-desc>` | Infra, docs, CI, migrations | Examples: `chore/docker-healthchecks`, `chore/db-seed-data` |

### Valid `<scope>` prefixes
- `api` — Express backend (`api/`)
- `web` — React web frontend (`web/`)
- `ml` — Python FastAPI ML microservice (`ml-service/`)
- `infra` — Docker Compose, Home Assistant, Node-RED, Mosquitto (`infra/`)
- `docs` — Architecture, contracts, runbooks (`docs/`)

---

## 3. Commit Message Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<scope>): <imperative summary>

Examples:
feat(api): enforce HA-first confirmation on POST /api/devices/:id/state
feat(web): add role-aware sidebar for admin, staff, and viewer
fix(infra): deduplicate Node-RED energy batch timestamps
chore(db): add 10-table normalized MySQL schema and demo seed
```

---

## 4. Local Pre-PR Checklist

Before opening a Pull Request, run all checks locally:

```bash
# 1. Backend lint & tests
cd api && npm run lint && npm test

# 2. Frontend lint, tests & production build
cd ../web && npm run lint && npm test && npm run build

# 3. ML microservice lint & tests
cd ../ml-service && pytest
```
