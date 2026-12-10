-- One picture per letter, kept in R2 (binding IMAGES) under this key; its MIME type alongside.
ALTER TABLE letters ADD COLUMN image TEXT;
ALTER TABLE letters ADD COLUMN image_type TEXT;

-- Every picture upload, to cap them per network.
CREATE TABLE uploads (ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX uploads_ip ON uploads (ip_hash, created_at);

-- Networks barred from uploading pictures (set by the operator after reviewing letter_reports).
CREATE TABLE blocked (ip_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL);

-- A letter the owner reported. The letter leaves the post; a copy stays here (and its picture under reports/ in R2) for review.
CREATE TABLE letter_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  letter_id INTEGER NOT NULL,
  from_name TEXT NOT NULL,
  body TEXT NOT NULL,
  image TEXT,
  image_type TEXT,
  writer_ip TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX letter_reports_open ON letter_reports (resolved, created_at);
