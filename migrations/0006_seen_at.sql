-- Posts are no longer deleted on February 1: they stay until the owner deletes them.
-- seen_at: when the owner last opened the post (written at most once a day). A post whose owner has not opened it
-- for IDLE_DAYS (see src/lib/shared.ts) is deleted by the daily cron; NULL counts from created_at.
ALTER TABLE posts ADD COLUMN seen_at INTEGER;
