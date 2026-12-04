-- =============================================================================
-- BMS2 — Relational Database Schema (10 Normalized InnoDB Tables)
-- Source: BMS-System-Diagrams.docx & ARCHITECTURE-DIAGRAMS.pdf
-- Charset: utf8mb4 / Collation: utf8mb4_unicode_ci
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. users --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'staff', 'viewer') NOT NULL DEFAULT 'viewer',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. buildings ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS buildings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  address VARCHAR(255) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. floors -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS floors (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id INT UNSIGNED NOT NULL,
  level INT NOT NULL,
  name VARCHAR(100) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_floors_building_level (building_id, level),
  CONSTRAINT fk_floors_building
    FOREIGN KEY (building_id) REFERENCES buildings (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. rooms --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  floor_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  room_number VARCHAR(50) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_rooms_floor
    FOREIGN KEY (floor_id) REFERENCES floors (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. devices (current_state is a read cache; Home Assistant is state truth) ---
CREATE TABLE IF NOT EXISTS devices (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  label VARCHAR(150) NOT NULL,
  type ENUM('ac', 'light', 'switch', 'meter') NOT NULL,
  ha_entity_id VARCHAR(150) NOT NULL,
  current_state ENUM('on', 'off', 'cool') NOT NULL DEFAULT 'off',
  supports_temperature TINYINT(1) NOT NULL DEFAULT 0,
  target_temperature DECIMAL(4,1) DEFAULT NULL,
  metadata JSON DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_devices_ha_entity_id (ha_entity_id),
  CONSTRAINT fk_devices_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. energy_readings (5-min Node-RED ticks + ML IsolationForest flags) --------
CREATE TABLE IF NOT EXISTS energy_readings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  device_id INT UNSIGNED NOT NULL,
  value_kwh DECIMAL(10,4) NOT NULL,
  is_anomaly TINYINT(1) NOT NULL DEFAULT 0,
  anomaly_score DECIMAL(6,4) DEFAULT NULL,
  measured_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_energy_device_measured_at (device_id, measured_at),
  KEY idx_energy_measured_at (measured_at),
  CONSTRAINT fk_energy_readings_device
    FOREIGN KEY (device_id) REFERENCES devices (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. energy_predictions (24h ML RandomForestRegressor demand forecast) --------
CREATE TABLE IF NOT EXISTS energy_predictions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  device_id INT UNSIGNED NOT NULL,
  target_time DATETIME NOT NULL,
  predicted_kwh DECIMAL(10,4) NOT NULL,
  model_name VARCHAR(100) NOT NULL DEFAULT 'RandomForestRegressor',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_predictions_device_target (device_id, target_time),
  CONSTRAINT fk_energy_predictions_device
    FOREIGN KEY (device_id) REFERENCES devices (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. energy_thresholds --------------------------------------------------------
CREATE TABLE IF NOT EXISTS energy_thresholds (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  scope ENUM('building', 'floor', 'room', 'device') NOT NULL,
  scope_id INT UNSIGNED NOT NULL,
  threshold_kwh DECIMAL(10,2) NOT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'warning',
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_thresholds_scope (scope, scope_id),
  CONSTRAINT fk_thresholds_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. alerts (static threshold + ML anomaly breaches) --------------------------
CREATE TABLE IF NOT EXISTS alerts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  threshold_id INT UNSIGNED DEFAULT NULL,
  device_id INT UNSIGNED NOT NULL,
  alert_source ENUM('threshold', 'ml_anomaly') NOT NULL,
  message VARCHAR(255) DEFAULT NULL,
  location_label VARCHAR(255) DEFAULT NULL,
  value_kwh DECIMAL(10,4) NOT NULL,
  anomaly_score DECIMAL(6,4) DEFAULT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'warning',
  status ENUM('active', 'acknowledged', 'resolved') NOT NULL DEFAULT 'active',
  triggered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME DEFAULT NULL,
  resolved_by INT UNSIGNED DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_alerts_status_triggered (status, triggered_at),
  CONSTRAINT fk_alerts_threshold
    FOREIGN KEY (threshold_id) REFERENCES energy_thresholds (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_alerts_device
    FOREIGN KEY (device_id) REFERENCES devices (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_alerts_resolved_by
    FOREIGN KEY (resolved_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. control_logs (written ONLY after Home Assistant confirms or fails) ------
CREATE TABLE IF NOT EXISTS control_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  device_id INT UNSIGNED NOT NULL,
  action VARCHAR(50) NOT NULL,
  payload JSON DEFAULT NULL,
  result ENUM('success', 'failed') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_control_logs_device_created (device_id, created_at),
  KEY idx_control_logs_user_created (user_id, created_at),
  CONSTRAINT fk_control_logs_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_control_logs_device
    FOREIGN KEY (device_id) REFERENCES devices (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
