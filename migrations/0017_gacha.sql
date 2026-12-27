-- 新春ガチャ: a post's owner turns a capsule machine. Each turn gives one 置きもの (an ornament that stands on the post's
-- shelf, seen by every visitor) and a fortune. Turns are earned by letters (GACHA.freeAt) or bought in packs.
-- `gacha`: the turns of one post: free ones used, paid ones bought and used.
-- `gacha_pulls`: one row a turn: the ornament (`item`), the fortune (`luck`, an index of GACHA.lucks), whether it was a
-- paid turn, and whether the post already had the ornament (`dup`).
-- In pass_orders these payments have item 'gacha' (writer_hash there is the owner's hash, or the browser's writer key).
CREATE TABLE gacha (
  post_id TEXT PRIMARY KEY,
  free_used INTEGER NOT NULL DEFAULT 0,
  bought INTEGER NOT NULL DEFAULT 0,
  paid_used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE gacha_pulls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  item TEXT NOT NULL,
  luck INTEGER NOT NULL,
  paid INTEGER NOT NULL,
  dup INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX gacha_pulls_post ON gacha_pulls (post_id, id);
