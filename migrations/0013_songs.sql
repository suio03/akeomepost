-- 歌の贈りもの: a writer pays to have their letter sung for the post's owner. One song per letter. The row is made when
-- payment starts (status unpaid) and holds the writer's choices: style (see SONG in src/lib/shared.ts) and call_name,
-- how the owner's name is sung. status: unpaid, paid, writing (the words are being written), singing (the music is
-- being made, `task` is the maker's run), done, failed (`reason`). track1/track2 are the two versions in R2.
-- `tries` counts runs started, so a song that keeps failing stops. started_at: when the last run was started (runs are
-- counted per day, and a run that never ends is given up); updated_at then moves each time the maker is asked.
CREATE TABLE songs (
  letter_id INTEGER PRIMARY KEY,
  post_id TEXT NOT NULL,
  writer_hash TEXT NOT NULL,
  style TEXT NOT NULL,
  call_name TEXT,
  status TEXT NOT NULL,
  reason TEXT,
  title TEXT,
  lyrics TEXT,
  task TEXT,
  track1 TEXT,
  track2 TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX songs_post ON songs (post_id);
-- What a payment was for: NULL is 記念切手セット, 'song' a song (letter_id says which letter).
ALTER TABLE pass_orders ADD COLUMN item TEXT;
ALTER TABLE pass_orders ADD COLUMN letter_id INTEGER;
