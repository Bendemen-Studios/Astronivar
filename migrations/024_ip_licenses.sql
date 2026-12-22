CREATE TABLE IF NOT EXISTS ip_free_licenses (
 user_id CHAR(36) NOT NULL,
 terms_version VARCHAR(40) NOT NULL,
 accepted_ms BIGINT UNSIGNED NOT NULL,
 terms_text TEXT NOT NULL,
 PRIMARY KEY(user_id,terms_version),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ip_commercial_licenses (
 id CHAR(36) PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 tier ENUM('basic','advanced') NOT NULL,
 terms_version VARCHAR(40) NOT NULL,
 terms_text TEXT NOT NULL,
 accepted_ms BIGINT UNSIGNED NOT NULL,
 company VARCHAR(160) NOT NULL,
 billing_address VARCHAR(255) NOT NULL,
 kvk CHAR(8) NOT NULL,
 vat_number VARCHAR(20) NOT NULL,
 email VARCHAR(254) NOT NULL,
 amount_cents INT UNSIGNED NOT NULL,
 provider_mode ENUM('test','live') NOT NULL,
 customer_id VARCHAR(64) NULL UNIQUE,
 payment_id VARCHAR(64) NULL UNIQUE,
 subscription_id VARCHAR(64) NULL UNIQUE,
 checkout_url VARCHAR(1000) NULL,
 first_status VARCHAR(32) NOT NULL DEFAULT 'creating',
 paid_until_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
 canceled_requested BOOLEAN NOT NULL DEFAULT FALSE,
 renewal_stopped BOOLEAN NOT NULL DEFAULT FALSE,
 revoked BOOLEAN NOT NULL DEFAULT FALSE,
 next_check_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
 INDEX(user_id,accepted_ms),
 INDEX(next_check_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ip_license_payments (
 payment_id VARCHAR(64) PRIMARY KEY,
 license_id CHAR(36) NOT NULL,
 status VARCHAR(32) NOT NULL,
 paid_ms BIGINT UNSIGNED NULL,
 INDEX(license_id),
 FOREIGN KEY(license_id) REFERENCES ip_commercial_licenses(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
