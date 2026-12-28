-- 早めに読む (experiment early_read): the owner pays to open letters before New Year. A row gives the right to open one
-- letter, or every letter of the post when letter_id is 0 (also those that arrive later). Prices: EARLY in src/lib/shared.ts.
CREATE TABLE early (
  post_id TEXT NOT NULL,
  letter_id INTEGER NOT NULL,
  order_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, letter_id)
);
