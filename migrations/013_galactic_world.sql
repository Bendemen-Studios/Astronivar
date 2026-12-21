CREATE TABLE IF NOT EXISTS planetary_maps (
 location_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 payload JSON NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 INDEX (campaign_id),
 FOREIGN KEY (location_id) REFERENCES galaxy_locations(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS planetary_rewards (
 quest_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 amount INT UNSIGNED NOT NULL,
 claimed BOOLEAN NOT NULL DEFAULT FALSE,
 FOREIGN KEY (quest_id) REFERENCES story_entries(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS multiplayer_positions (
 link_id CHAR(36) NOT NULL,
 character_id CHAR(36) NOT NULL,
 campaign_id CHAR(36) NOT NULL,
 x TINYINT UNSIGNED NOT NULL,
 y TINYINT UNSIGNED NOT NULL,
 PRIMARY KEY (link_id,character_id),
 FOREIGN KEY (link_id) REFERENCES multiplayer_links(id) ON DELETE CASCADE,
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS business_automation (
 business_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT FALSE,
 daily_income INT UNSIGNED NOT NULL DEFAULT 0,
 payroll BOOLEAN NOT NULL DEFAULT FALSE,
 last_day CHAR(10) NULL,
 INDEX (enabled,last_day),
 FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
