CREATE TABLE IF NOT EXISTS galactic_fleets (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 commander_id CHAR(36) NOT NULL,
 name VARCHAR(120) NOT NULL,
 funding ENUM('treasury','commander') NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 archived BOOLEAN NOT NULL DEFAULT FALSE,
 payload JSON NOT NULL,
 INDEX (campaign_id,archived),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS galactic_fleet_ships (
 ship_id CHAR(36) PRIMARY KEY,
 fleet_id CHAR(36) NOT NULL,
 INDEX (fleet_id),
 FOREIGN KEY (fleet_id) REFERENCES galactic_fleets(id) ON DELETE CASCADE,
 FOREIGN KEY (ship_id) REFERENCES ships(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS galactic_fleet_daily (
 ship_id CHAR(36) NOT NULL,
 day_key DATE NOT NULL,
 kind ENUM('mission','service') NOT NULL,
 PRIMARY KEY (ship_id,day_key,kind),
 FOREIGN KEY (ship_id) REFERENCES ships(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
