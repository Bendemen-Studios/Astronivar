CREATE TABLE IF NOT EXISTS galactic_holdings (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 location_id CHAR(36) NOT NULL,
 owner_ref VARCHAR(36) NOT NULL,
 name VARCHAR(120) NOT NULL,
 kind ENUM('estate','colony','station') NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 payload JSON NOT NULL,
 archived BOOLEAN NOT NULL DEFAULT FALSE,
 automation_actor CHAR(36) NULL,
 due_ms BIGINT UNSIGNED NULL,
 INDEX (campaign_id,archived),
 INDEX (due_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
