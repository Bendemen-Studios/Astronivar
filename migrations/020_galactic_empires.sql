CREATE TABLE IF NOT EXISTS industry_operations (
 business_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 payload JSON NOT NULL,
 INDEX (campaign_id),
 FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS industry_offers (
 id CHAR(36) PRIMARY KEY,
 seller_campaign_id CHAR(36) NOT NULL,
 buyer_campaign_id CHAR(36) NOT NULL,
 seller_business_id CHAR(36) NOT NULL,
 seller_user_id CHAR(36) NOT NULL,
 buyer_business_id CHAR(36) NULL,
 alliance_id CHAR(36) NOT NULL,
 resource ENUM('ore','alloy','components','services') NOT NULL,
 quantity INT UNSIGNED NOT NULL,
 price BIGINT UNSIGNED NOT NULL,
 status ENUM('open','filled','cancelled') NOT NULL DEFAULT 'open',
 created_ms BIGINT UNSIGNED NOT NULL,
 INDEX (seller_campaign_id,status),
 INDEX (buyer_campaign_id,status),
 FOREIGN KEY (seller_campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (buyer_campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
 FOREIGN KEY (seller_business_id) REFERENCES businesses(id) ON DELETE CASCADE,
 FOREIGN KEY (buyer_business_id) REFERENCES businesses(id) ON DELETE SET NULL,
 FOREIGN KEY (alliance_id) REFERENCES multiplayer_links(id) ON DELETE CASCADE,
 FOREIGN KEY (seller_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
