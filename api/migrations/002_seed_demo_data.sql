-- =============================================================================
-- BMS2 — Demo Seed Data (Local Development & Demo Only)
-- Demo Accounts:
--   admin@bms.local  / Admin@1234  (role: admin)
--   staff@bms.local  / Staff@1234  (role: staff)
--   viewer@bms.local / Viewer@1234 (role: viewer)
-- =============================================================================

SET NAMES utf8mb4;

-- 1. Demo Users ---------------------------------------------------------------
INSERT INTO users (id, name, email, password_hash, role, is_active)
VALUES
  (1, 'BMS System Admin', 'admin@bms.local', '$2a$10$fIEEDTQSX7NXXHkJG5k.C.epcLmzwg/KF1QYwCiLVDUFEqGbNglP2', 'admin', 1),
  (2, 'Facilities Staff', 'staff@bms.local', '$2a$10$t9vvLY9PjmsNONaFkj42A.iK3s9HRXCsZivqyj3n.Tb7sveynLjzC', 'staff', 1),
  (3, 'Campus Energy Viewer', 'viewer@bms.local', '$2a$10$k4g5v/oCtixAhubNDIr8qehDn3UVBGNDv6qu.dmi38cMtN9tjnBjC', 'viewer', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  role = VALUES(role),
  is_active = VALUES(is_active);

-- 2. Spatial Hierarchy (Buildings -> Floors -> Rooms) -------------------------
INSERT INTO buildings (id, name, address)
VALUES
  (1, 'Main Innovation Building', 'CamTech Campus, Phnom Penh')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  address = VALUES(address);

INSERT INTO floors (id, building_id, level, name)
VALUES
  (1, 1, 1, 'Floor 1 — Ground & Common Spaces'),
  (2, 1, 2, 'Floor 2 — Meeting Rooms & Labs')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO rooms (id, floor_id, name, room_number)
VALUES
  (1, 1, 'Main Lobby', 'F1-100'),
  (2, 1, 'Study Room A', 'F1-102'),
  (3, 2, 'Meeting Room 1', 'F2-201'),
  (4, 2, 'Server & IoT Lab', 'F2-204')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  room_number = VALUES(room_number);

-- 3. Simulated Building Devices (mapped to Home Assistant virtual entities) ---
INSERT INTO devices (
  id, room_id, label, type, ha_entity_id, current_state,
  supports_temperature, target_temperature, metadata, is_active
)
VALUES
  (
    1, 3, 'Meeting Room 1 AC', 'ac', 'climate.meeting_room_ac_1', 'cool',
    1, 24.0, JSON_OBJECT('wattage', 1500, 'domain', 'climate'), 1
  ),
  (
    2, 2, 'Study Room Light 1', 'light', 'switch.study_light_1', 'on',
    0, NULL, JSON_OBJECT('wattage', 60, 'domain', 'switch'), 1
  ),
  (
    3, 1, 'Lobby Fan 2', 'switch', 'switch.lobby_fan_2', 'off',
    0, NULL, JSON_OBJECT('wattage', 75, 'domain', 'switch'), 1
  ),
  (
    4, 4, 'Floor 2 Lab AC', 'ac', 'climate.floor2_lab_ac_1', 'cool',
    1, 23.0, JSON_OBJECT('wattage', 1800, 'domain', 'climate'), 1
  ),
  (
    5, 3, 'Floor 2 Corridor Light', 'light', 'light.bms_7', 'off',
    0, NULL, JSON_OBJECT('wattage', 45, 'domain', 'light'), 1
  )
ON DUPLICATE KEY UPDATE
  label = VALUES(label),
  metadata = VALUES(metadata),
  is_active = VALUES(is_active);

-- 4. Static Energy Thresholds -------------------------------------------------
INSERT INTO energy_thresholds (id, scope, scope_id, threshold_kwh, severity, created_by)
VALUES
  (1, 'device', 1, 0.20, 'warning', 1),
  (2, 'device', 4, 0.25, 'critical', 1),
  (3, 'floor', 2, 0.45, 'warning', 1)
ON DUPLICATE KEY UPDATE
  threshold_kwh = VALUES(threshold_kwh),
  severity = VALUES(severity);

-- 5. Sample Energy Readings (last 3 five-minute ticks for instant demo charts) -
INSERT IGNORE INTO energy_readings (device_id, value_kwh, is_anomaly, anomaly_score, measured_at)
VALUES
  (1, 0.1250, 0, 0.0410, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)),
  (1, 0.1250, 0, 0.0390, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)),
  (1, 0.1250, 0, 0.0420, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE)),
  (2, 0.0050, 0, 0.0120, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)),
  (2, 0.0050, 0, 0.0120, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)),
  (2, 0.0050, 0, 0.0110, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE)),
  (4, 0.1500, 0, 0.0550, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)),
  (4, 0.1500, 0, 0.0530, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)),
  (4, 0.1500, 0, 0.0500, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE));
