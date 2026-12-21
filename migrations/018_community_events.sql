CREATE TABLE IF NOT EXISTS community_events (
 event_key CHAR(7) PRIMARY KEY,
 starts_ms BIGINT UNSIGNED NOT NULL,
 ends_ms BIGINT UNSIGNED NOT NULL,
 payload JSON NOT NULL,
 finished BOOLEAN NOT NULL DEFAULT FALSE,
 INDEX (finished,ends_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS community_event_players (
 event_key CHAR(7) NOT NULL,
 user_id CHAR(36) NOT NULL,
 avatar_name VARCHAR(80) NOT NULL,
 avatar_role ENUM('Pathfinder','Engineer','Diplomat','Vanguard') NOT NULL,
 joined_ms BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (event_key,user_id),
 FOREIGN KEY (event_key) REFERENCES community_events(event_key) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS community_event_actions (
 event_key CHAR(7) NOT NULL,
 chapter_no TINYINT UNSIGNED NOT NULL,
 user_id CHAR(36) NOT NULL,
 choice_no TINYINT UNSIGNED NOT NULL,
 die TINYINT UNSIGNED NOT NULL,
 bonus TINYINT UNSIGNED NOT NULL,
 passed BOOLEAN NOT NULL,
 note VARCHAR(300) NOT NULL,
 created_ms BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (event_key,chapter_no,user_id),
 INDEX (event_key,chapter_no,created_ms),
 FOREIGN KEY (event_key,user_id) REFERENCES community_event_players(event_key,user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
