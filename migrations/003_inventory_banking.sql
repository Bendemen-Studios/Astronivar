CREATE TABLE IF NOT EXISTS character_wallets (
 character_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 balance BIGINT UNSIGNED NOT NULL DEFAULT 0,
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 INDEX (campaign_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS credit_transactions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 request_id CHAR(36) NOT NULL,
 actor_id CHAR(36) NOT NULL,
 kind ENUM('opening','deposit','expense','transfer') NOT NULL,
 from_ref VARCHAR(36) NULL,
 to_ref VARCHAR(36) NULL,
 from_name VARCHAR(120) NULL,
 to_name VARCHAR(120) NULL,
 amount BIGINT UNSIGNED NOT NULL,
 from_balance BIGINT UNSIGNED NULL,
 to_balance BIGINT UNSIGNED NULL,
 note VARCHAR(300) NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY (campaign_id,request_id),
 INDEX (campaign_id,id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO credit_transactions(campaign_id,request_id,actor_id,kind,to_ref,to_name,amount,to_balance,note)
 SELECT id,id,created_by,'opening','treasury','Campaign treasury',treasury,treasury,'Opening balance from v0.2' FROM campaigns WHERE treasury>0;
CREATE TABLE IF NOT EXISTS inventory_items (
 id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 character_id CHAR(36) NULL,
 name VARCHAR(100) NOT NULL,
 category VARCHAR(60) NOT NULL,
 description TEXT NOT NULL,
 quantity INT UNSIGNED NOT NULL,
 equipped INT UNSIGNED NOT NULL DEFAULT 0,
 unit_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX (campaign_id,character_id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (character_id) REFERENCES characters(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS inventory_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 actor_id CHAR(36) NOT NULL,
 item_id CHAR(36) NOT NULL,
 item_name VARCHAR(100) NOT NULL,
 action ENUM('grant','adjust','consume','equip','transfer') NOT NULL,
 from_ref VARCHAR(36) NULL,
 to_ref VARCHAR(36) NULL,
 quantity INT NOT NULL,
 details JSON NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX (campaign_id,id),
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_id) REFERENCES users(id),
 FOREIGN KEY (item_id) REFERENCES inventory_items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
