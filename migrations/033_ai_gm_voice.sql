ALTER TABLE campaign_settings ADD COLUMN IF NOT EXISTS ai_gm_language ENUM('nl','en') NOT NULL DEFAULT 'en';
ALTER TABLE ai_gm_turns ADD COLUMN IF NOT EXISTS language ENUM('nl','en') NOT NULL DEFAULT 'en';
