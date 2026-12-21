CREATE TABLE IF NOT EXISTS ship_operations (
 ship_id CHAR(36) PRIMARY KEY,
 campaign_id CHAR(36) NOT NULL,
 payload JSON NOT NULL,
 INDEX (campaign_id),
 FOREIGN KEY (ship_id) REFERENCES ships(id) ON DELETE CASCADE,
 FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS shared_expeditions (
 link_id CHAR(36) PRIMARY KEY,
 payload JSON NOT NULL,
 FOREIGN KEY (link_id) REFERENCES multiplayer_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
