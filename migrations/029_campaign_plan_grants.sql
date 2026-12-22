CREATE TABLE IF NOT EXISTS campaign_plan_grants (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 tier ENUM('adventure','voyager','navigator','constellation') NOT NULL,
 granted_by CHAR(36) NOT NULL,
 granted_ms BIGINT UNSIGNED NOT NULL,
 expires_ms BIGINT UNSIGNED NULL,
 reason VARCHAR(500) NOT NULL DEFAULT '',
 revoked_by CHAR(36) NULL,
 revoked_ms BIGINT UNSIGNED NULL,
 INDEX(campaign_id,revoked_ms,granted_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
