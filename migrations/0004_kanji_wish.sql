-- 絵馬: the owner's one wish for the new year, shown on the post.
ALTER TABLE posts ADD COLUMN wish TEXT;

-- One-tap answers from visitors, at most one of each kind per visitor and post:
-- kind 'kanji' = the character they chose for the owner's year (value), kind 'cheer' = they cheered the owner's wish.
CREATE TABLE taps (
  post_id TEXT NOT NULL,
  writer_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, writer_hash, kind)
);
CREATE INDEX taps_ip ON taps (ip_hash, created_at);
