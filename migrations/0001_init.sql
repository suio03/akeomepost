-- A post (ポスト) is one person's New Year mailbox; each friend drops at most one letter in it.
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  theme TEXT NOT NULL,
  season INTEGER NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX posts_ip ON posts (ip_hash, created_at);
CREATE INDEX posts_season ON posts (season);

CREATE TABLE letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  from_name TEXT NOT NULL,
  sticker TEXT NOT NULL,
  body TEXT NOT NULL,
  writer_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  opened_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (post_id, writer_hash)
);
CREATE INDEX letters_post ON letters (post_id, id);
CREATE INDEX letters_ip ON letters (ip_hash, created_at);

CREATE TABLE reports (
  post_id TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, ip_hash)
);
