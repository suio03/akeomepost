-- 質問・アイデア: questions and ideas left on the home page, and the replies under them (one level: a reply's parent is
-- always a question). owner = 1 marks the site's own answers, which are written straight into D1 (there is no admin page).
CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER,
  name TEXT,
  body TEXT NOT NULL,
  owner INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX questions_list ON questions (hidden, parent_id, created_at);
CREATE INDEX questions_ip ON questions (ip_hash, created_at);
