CREATE TABLE IF NOT EXISTS multiplayer_profiles (
 campaign_id CHAR(36) PRIMARY KEY,
 enabled BOOLEAN NOT NULL DEFAULT FALSE,
 alias VARCHAR(100) NOT NULL,
 continuity VARCHAR(100) NOT NULL,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS global_missions (
 week_key CHAR(10) PRIMARY KEY,
 starts_ms BIGINT UNSIGNED NOT NULL,
 ends_ms BIGINT UNSIGNED NOT NULL,
 title VARCHAR(120) NOT NULL,
 narrative VARCHAR(1000) NOT NULL,
 objectives JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS global_actions (
 week_key CHAR(10) NOT NULL,
 campaign_id CHAR(36) NOT NULL,
 objective_no TINYINT UNSIGNED NOT NULL,
 user_id CHAR(36) NOT NULL,
 character_name VARCHAR(100) NOT NULL,
 action_text VARCHAR(1000) NOT NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (week_key,campaign_id,objective_no,user_id),
 FOREIGN KEY (week_key) REFERENCES global_missions(week_key) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS global_completions (
 week_key CHAR(10) NOT NULL,
 campaign_id CHAR(36) NOT NULL,
 objective_no TINYINT UNSIGNED NOT NULL,
 approved_ms BIGINT UNSIGNED NOT NULL,
 approved_by CHAR(36) NULL,
 PRIMARY KEY (week_key,campaign_id,objective_no),
 FOREIGN KEY (week_key) REFERENCES global_missions(week_key) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (approved_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS multiplayer_links (
 id CHAR(36) PRIMARY KEY,
 campaign_a CHAR(36) NOT NULL,
 campaign_b CHAR(36) NOT NULL,
 proposed_by CHAR(36) NOT NULL,
 kind ENUM('alliance','meeting') NOT NULL,
 status ENUM('pending','accepted','declined','closed') NOT NULL DEFAULT 'pending',
 title VARCHAR(120) NOT NULL,
 premise VARCHAR(1000) NOT NULL,
 continuity VARCHAR(100) NOT NULL,
 era VARCHAR(100) NOT NULL,
 galaxy_date VARCHAR(70) NOT NULL,
 location VARCHAR(120) NOT NULL,
 scheduled_ms BIGINT UNSIGNED NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 INDEX (campaign_a,status),
 INDEX (campaign_b,status),
 FOREIGN KEY (campaign_a) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_b) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (proposed_by) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS multiplayer_turns (
 id CHAR(36) PRIMARY KEY,
 link_id CHAR(36) NOT NULL,
 campaign_id CHAR(36) NOT NULL,
 user_id CHAR(36) NOT NULL,
 character_name VARCHAR(100) NOT NULL,
 campaign_alias VARCHAR(100) NOT NULL,
 action_text VARCHAR(1000) NOT NULL,
 dice_value TINYINT UNSIGNED NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 INDEX (link_id,created_ms),
 FOREIGN KEY (link_id) REFERENCES multiplayer_links(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
