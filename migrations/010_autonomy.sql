CREATE TABLE IF NOT EXISTS galaxy_cycles (
 campaign_id CHAR(36) PRIMARY KEY,
 due_ms BIGINT NULL,
 payload JSON NOT NULL,
 INDEX (due_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS galaxy_chronicle (
 campaign_id CHAR(36) NOT NULL,
 cycle_no INT UNSIGNED NOT NULL,
 entry_json JSON NOT NULL,
 PRIMARY KEY (campaign_id,cycle_no),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS galaxy_player_mode (
 campaign_id CHAR(36) NOT NULL,
 user_id CHAR(36) NOT NULL,
 PRIMARY KEY (campaign_id,user_id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
