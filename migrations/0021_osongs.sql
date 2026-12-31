-- Songs a post's owner has made from the letters they opened, after New Year. letter_id 0: みんなからの歌, one song from
-- the letters in `picks` (ids, a JSON array, in order); otherwise この手紙を歌に, the song of that one letter.
-- The song is made before any payment and the owner hears its first seconds; `paid` 1 opens the whole song, its
-- words, the file and `share`, the token of the address friends can hear it at. `make`: queued, writing, singing,
-- saving, done, failed (`reason`). `credits`: which letter each sung line came from, a JSON array of {line, letter}.
-- `size` and `secs` are the file's, for cutting the part heard before payment.
-- In pass_orders these payments have item 'osong' (letter_id says which song).
CREATE TABLE osongs (
  post_id TEXT NOT NULL,
  letter_id INTEGER NOT NULL DEFAULT 0,
  picks TEXT,
  paid INTEGER NOT NULL DEFAULT 0,
  paid_at INTEGER,
  yen INTEGER,
  share TEXT,
  make TEXT NOT NULL,
  reason TEXT,
  title TEXT,
  lyrics TEXT,
  credits TEXT,
  task TEXT,
  track TEXT,
  size INTEGER,
  secs REAL,
  tries INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, letter_id)
);
CREATE INDEX osongs_started ON osongs (started_at);
