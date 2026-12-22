CREATE TABLE IF NOT EXISTS donations (
 id CHAR(36) PRIMARY KEY,
 amount_cents INT UNSIGNED NOT NULL,
 provider_mode ENUM('test','live') NOT NULL,
 payment_id VARCHAR(64) NULL UNIQUE,
 checkout_url VARCHAR(1000) NULL,
 status VARCHAR(32) NOT NULL DEFAULT 'creating',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX(status,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS subscription_shutdown (
 attempt_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 provider_mode ENUM('test','live') NOT NULL,
 customer_id VARCHAR(64) NOT NULL,
 subscription_id VARCHAR(64) NOT NULL,
 attempts INT UNSIGNED NOT NULL DEFAULT 0,
 next_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
 completed_ms BIGINT UNSIGNED NULL,
 INDEX(completed_ms,next_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO subscription_shutdown(attempt_id,campaign_id,provider_mode,customer_id,subscription_id)
 SELECT attempt_id,campaign_id,provider_mode,customer_id,subscription_id FROM campaign_billing WHERE subscription_id IS NOT NULL AND customer_id IS NOT NULL;
UPDATE campaign_billing SET state='cancelled',checkout_url=NULL WHERE state='pending' AND subscription_id IS NULL;
