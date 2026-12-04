## Summary
<!-- Briefly describe what this PR implements or fixes -->

## Scope
- [ ] `api/` (Express Core API / MySQL)
- [ ] `web/` (React 18 Frontend)
- [ ] `ml-service/` (Python FastAPI ML Service)
- [ ] `infra/` (Docker Compose / Home Assistant / Node-RED / Mosquitto)
- [ ] `docs/` (Contracts / Architecture / Runbook)

## BMS Architecture Safety Check
- [ ] Clients only communicate with Express (`:5000`) — no direct MySQL or Home Assistant calls from browser.
- [ ] Device control paths confirm with Home Assistant **before** updating `devices.current_state` or logging `success`.
- [ ] Protected routes enforce JWT authentication and RBAC (`admin`, `staff`, `viewer`).
- [ ] No `.env` files, tokens, passwords, or secrets are committed or logged.

## Verification
- [ ] `api`: `npm run lint && npm test` passes
- [ ] `web`: `npm run lint && npm test && npm run build` passes
- [ ] `ml-service`: `pytest` passes
