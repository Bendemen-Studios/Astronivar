CREATE TABLE IF NOT EXISTS live_sessions (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 title VARCHAR(120) NOT NULL,
 mode ENUM('online','hybrid','table') NOT NULL,
 started_by CHAR(36) NOT NULL,
 started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 ended_at TIMESTAMP NULL DEFAULT NULL,
 active_campaign CHAR(36) GENERATED ALWAYS AS (IF(ended_at IS NULL,RTRIM(campaign_id),NULL)) PERSISTENT,
 UNIQUE KEY one_active_session (active_campaign),
 INDEX (campaign_id,started_at),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (started_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
