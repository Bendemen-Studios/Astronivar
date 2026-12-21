CREATE TABLE IF NOT EXISTS community_event_legacy (
 event_key CHAR(7) NOT NULL,
 user_id CHAR(36) NOT NULL,
 character_id CHAR(36) NOT NULL,
 relationship ENUM('same_character','family','associate') NOT NULL,
 PRIMARY KEY (event_key,user_id),
 INDEX (character_id),
 FOREIGN KEY (event_key,user_id) REFERENCES community_event_players(event_key,user_id) ON DELETE CASCADE,
 FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS user_terms_acceptance (
 user_id CHAR(36) NOT NULL,
 terms_version VARCHAR(20) NOT NULL,
 accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id,terms_version),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
