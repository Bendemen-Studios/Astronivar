CREATE TABLE IF NOT EXISTS galaxy_locations (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 name VARCHAR(120) NOT NULL,
 kind ENUM('planet','moon','station','system','other') NOT NULL,
 region VARCHAR(100) NOT NULL DEFAULT '',
 x SMALLINT UNSIGNED NOT NULL,
 y SMALLINT UNSIGNED NOT NULL,
 description TEXT NOT NULL,
 hidden BOOLEAN NOT NULL DEFAULT FALSE,
 archived BOOLEAN NOT NULL DEFAULT FALSE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY (campaign_id,name),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS galaxy_routes (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 origin_id CHAR(36) NOT NULL,
 destination_id CHAR(36) NOT NULL,
 name VARCHAR(120) NOT NULL,
 hours INT UNSIGNED NOT NULL,
 fuel_cost INT UNSIGNED NOT NULL DEFAULT 0,
 hidden BOOLEAN NOT NULL DEFAULT FALSE,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 UNIQUE KEY (campaign_id,origin_id,destination_id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (origin_id) REFERENCES galaxy_locations(id),
 FOREIGN KEY (destination_id) REFERENCES galaxy_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ships (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 owner_character_id CHAR(36) NULL,
 location_id CHAR(36) NULL,
 name VARCHAR(120) NOT NULL,
 ship_class VARCHAR(100) NOT NULL DEFAULT '',
 status ENUM('docked','active','damaged','retired','destroyed') NOT NULL DEFAULT 'docked',
 stats JSON NOT NULL,
 notes TEXT NOT NULL,
 upgrades JSON NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX (campaign_id,owner_character_id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (owner_character_id) REFERENCES characters(id),
 FOREIGN KEY (location_id) REFERENCES galaxy_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ship_crew (
 ship_id CHAR(36) NOT NULL,
 character_id CHAR(36) NOT NULL,
 duty VARCHAR(80) NOT NULL,
 PRIMARY KEY (ship_id,character_id),
 FOREIGN KEY (ship_id) REFERENCES ships(id) ON DELETE CASCADE,
 FOREIGN KEY (character_id) REFERENCES characters(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ship_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 ship_id CHAR(36) NOT NULL,
 actor_id CHAR(36) NOT NULL,
 action ENUM('created','updated','travel') NOT NULL,
 from_location CHAR(36) NULL,
 to_location CHAR(36) NULL,
 route_id CHAR(36) NULL,
 route_name VARCHAR(120) NULL,
 hours INT UNSIGNED NULL,
 fuel_cost INT UNSIGNED NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX (ship_id,id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (ship_id) REFERENCES ships(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
