-- 特別版カード, after New Year: the owner picks letters (`picks`, ids as a JSON array) and one song is made from them,
-- with up to three short lines for the card (`lines`, a JSON array of {letter, text}; each text stands in that letter
-- word for word). `make` is where the song stands (NULL: not started; queued, writing, singing, saving, done, failed).
ALTER TABLE specials ADD COLUMN picks TEXT;
ALTER TABLE specials ADD COLUMN make TEXT;
ALTER TABLE specials ADD COLUMN reason TEXT;
ALTER TABLE specials ADD COLUMN title TEXT;
ALTER TABLE specials ADD COLUMN lyrics TEXT;
ALTER TABLE specials ADD COLUMN lines TEXT;
ALTER TABLE specials ADD COLUMN task TEXT;
ALTER TABLE specials ADD COLUMN track TEXT;
ALTER TABLE specials ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;
ALTER TABLE specials ADD COLUMN started_at INTEGER;
