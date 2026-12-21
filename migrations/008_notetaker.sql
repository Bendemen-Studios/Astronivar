CREATE TABLE IF NOT EXISTS session_notes (
 session_id CHAR(36) PRIMARY KEY,
 draft MEDIUMTEXT NOT NULL DEFAULT '',
 revision INT UNSIGNED NOT NULL DEFAULT 0,
 recording_id CHAR(36) NULL,
 recording_owner CHAR(36) NULL,
 recording_until TIMESTAMP NULL,
 FOREIGN KEY (session_id) REFERENCES live_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS note_chunks (
 session_id CHAR(36) NOT NULL,
 id CHAR(36) NOT NULL,
 seq BIGINT UNSIGNED AUTO_INCREMENT UNIQUE,
 source ENUM('audio','manual') NOT NULL,
 transcript TEXT NOT NULL,
 actor_id CHAR(36) NOT NULL,
 created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (session_id,id),
 INDEX (session_id,seq),
 FOREIGN KEY (session_id) REFERENCES live_sessions(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS note_quota (
 id TINYINT PRIMARY KEY,
 day_key DATE NOT NULL,
 day_count INT UNSIGNED NOT NULL,
 minute_key BIGINT NOT NULL,
 minute_count INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
