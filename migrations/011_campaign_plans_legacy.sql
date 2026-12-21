CREATE TABLE IF NOT EXISTS campaign_settings (
 campaign_id CHAR(36) PRIMARY KEY,
 mode ENUM('manual','automatic') NOT NULL DEFAULT 'manual',
 invite_code CHAR(48) NULL UNIQUE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS campaign_billing (
 campaign_id CHAR(36) PRIMARY KEY,
 attempt_id CHAR(36) NOT NULL UNIQUE,
 payer_id CHAR(36) NOT NULL,
 tier ENUM('adventure','hyperspace','star_cruiser','death_star') NOT NULL,
 provider_mode ENUM('test','live') NOT NULL DEFAULT 'live',
 customer_id VARCHAR(64) NULL,
 first_payment_id VARCHAR(64) NULL UNIQUE,
 subscription_id VARCHAR(64) NULL UNIQUE,
 checkout_url VARCHAR(1000) NULL,
 paid_until BIGINT UNSIGNED NOT NULL DEFAULT 0,
 state ENUM('pending','active','cancelled','failed') NOT NULL DEFAULT 'pending',
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (payer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS campaign_payments (
 payment_id VARCHAR(64) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 attempt_id CHAR(36) NOT NULL,
 paid_at BIGINT UNSIGNED NOT NULL,
 expires_at BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS quest_participants (
 quest_id CHAR(36) NOT NULL,
 user_id CHAR(36) NOT NULL,
 character_id CHAR(36) NOT NULL,
 joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (quest_id,user_id),
 FOREIGN KEY (quest_id) REFERENCES story_entries(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id),
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS quest_contributions (
 id CHAR(36) PRIMARY KEY,
 quest_id CHAR(36) NOT NULL,
 user_id CHAR(36) NOT NULL,
 objective_index INT UNSIGNED NOT NULL,
 objective_text VARCHAR(250) NOT NULL,
 description VARCHAR(1000) NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY (quest_id) REFERENCES story_entries(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS character_legacy (
 character_id CHAR(36) PRIMARY KEY,
 age_years INT UNSIGNED NOT NULL DEFAULT 18,
 auto_age BOOLEAN NOT NULL DEFAULT FALSE,
 age_day INT UNSIGNED NOT NULL DEFAULT 1,
 social_status VARCHAR(100) NOT NULL DEFAULT '',
 family_name VARCHAR(100) NOT NULL DEFAULT '',
 heir_id CHAR(36) NULL,
 notes TEXT NOT NULL,
 estate_completed BOOLEAN NOT NULL DEFAULT FALSE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
 FOREIGN KEY (heir_id) REFERENCES characters(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS legacy_relationships (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 character_id CHAR(36) NOT NULL,
 related_id CHAR(36) NOT NULL,
 kind ENUM('partner','parent','child','sibling','relative','friend','rival') NOT NULL,
 UNIQUE KEY relation_pair (character_id,related_id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
 FOREIGN KEY (related_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ai_gm_turns (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 actor_id CHAR(36) NOT NULL,
 character_name VARCHAR(100) NOT NULL,
 action_text VARCHAR(1000) NOT NULL,
 narration TEXT NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 INDEX (campaign_id,created_ms),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
