CREATE TABLE IF NOT EXISTS user_safety (
 user_id CHAR(36) PRIMARY KEY,
 play_age_confirmed_at TIMESTAMP NULL DEFAULT NULL,
 adult_confirmed_at TIMESTAMP NULL DEFAULT NULL,
 state ENUM('active','suspended','erased') NOT NULL DEFAULT 'active',
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS privacy_requests (
 id CHAR(36) PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 kind ENUM('access','correction','erasure','restriction','objection','portability') NOT NULL,
 details VARCHAR(2000) NOT NULL,
 status ENUM('open','review','completed','declined','cancelled') NOT NULL DEFAULT 'open',
 response VARCHAR(2000) NOT NULL DEFAULT '',
 created_ms BIGINT UNSIGNED NOT NULL,
 updated_ms BIGINT UNSIGNED NOT NULL,
 INDEX (user_id,created_ms), INDEX (status,created_ms),
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS safety_reports (
 id CHAR(36) PRIMARY KEY,
 reporter_id CHAR(36) NULL,
 reporter_email VARCHAR(254) NULL,
 receipt_hash CHAR(64) NOT NULL UNIQUE,
 locator VARCHAR(500) NOT NULL,
 reason VARCHAR(2000) NOT NULL,
 kind ENUM('illegal','community','privacy','appeal') NOT NULL,
 status ENUM('open','review','resolved','dismissed') NOT NULL DEFAULT 'open',
 decision VARCHAR(2000) NOT NULL DEFAULT '',
 target_user_id CHAR(36) NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 updated_ms BIGINT UNSIGNED NOT NULL,
 INDEX (status,created_ms),
 FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE SET NULL,
 FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS purchase_contracts (
 attempt_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 payer_id CHAR(36) NOT NULL,
 tier VARCHAR(40) NOT NULL,
 price_cents INT UNSIGNED NOT NULL,
 terms_version VARCHAR(20) NOT NULL,
 terms_text TEXT NOT NULL,
 accepted_ms BIGINT UNSIGNED NOT NULL,
 paid_ms BIGINT UNSIGNED NULL,
 INDEX (payer_id,accepted_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (payer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS withdrawal_requests (
 attempt_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 payer_id CHAR(36) NOT NULL,
 requested_ms BIGINT UNSIGNED NOT NULL,
 status ENUM('received','review','completed','declined') NOT NULL DEFAULT 'received',
 renewal_stopped BOOLEAN NOT NULL DEFAULT FALSE,
 response VARCHAR(2000) NOT NULL DEFAULT '',
 INDEX (payer_id,requested_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (payer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS legal_mail_outbox (
 id CHAR(36) PRIMARY KEY,
 dedupe_key VARCHAR(120) NOT NULL UNIQUE,
 recipient VARCHAR(254) NOT NULL,
 subject VARCHAR(200) NOT NULL,
 body TEXT NOT NULL,
 attempts INT UNSIGNED NOT NULL DEFAULT 0,
 next_ms BIGINT UNSIGNED NOT NULL,
 sent_ms BIGINT UNSIGNED NULL,
 INDEX (sent_ms,next_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
