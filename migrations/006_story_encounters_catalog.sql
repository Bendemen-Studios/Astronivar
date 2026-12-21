CREATE TABLE IF NOT EXISTS story_entries (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 kind ENUM('missions','factions','npcs') NOT NULL,
 visible BOOLEAN NOT NULL DEFAULT FALSE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 data JSON NOT NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX (campaign_id,kind,visible),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS encounters (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 state JSON NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 started_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 ended_at TIMESTAMP(3) NULL DEFAULT NULL,
 active_campaign CHAR(36) GENERATED ALWAYS AS (IF(ended_at IS NULL,RTRIM(campaign_id),NULL)) PERSISTENT,
 UNIQUE KEY one_active_encounter (active_campaign),
 INDEX (campaign_id,started_at),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS session_reports (
 session_id CHAR(36) PRIMARY KEY,
 summary TEXT NOT NULL,
 gm_notes TEXT NOT NULL,
 published BOOLEAN NOT NULL DEFAULT FALSE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (session_id) REFERENCES live_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS campaign_catalog (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 kind ENUM('ship','vehicle','item') NOT NULL,
 name VARCHAR(100) NOT NULL,
 category VARCHAR(60) NOT NULL,
 model VARCHAR(100) NOT NULL,
 source VARCHAR(500) NOT NULL,
 identity_key CHAR(64) NOT NULL,
 UNIQUE KEY catalog_identity (campaign_id,identity_key),
 INDEX (campaign_id,kind),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX IF NOT EXISTS dice_rolls_session_window ON dice_rolls (campaign_id,visibility,created_at);
