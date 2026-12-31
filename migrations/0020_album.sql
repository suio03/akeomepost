-- 年賀状アルバム: saving it as pictures and printing it are paid for once per post, through Waffo Pancake
-- (src/server/waffo.ts). A row is one try: `id` is ours and travels on Waffo's order as orderMerchantExternalId.
-- The post has the album once a row is 'paid'. Rows stay when the post is deleted: they are the record of the money.
CREATE TABLE album_orders (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  cents INTEGER NOT NULL,      -- the price asked, in US cents (Waffo shows the buyer their own currency)
  status TEXT NOT NULL,        -- created | paid | refunded
  payment TEXT,                -- Waffo's payment id
  vid TEXT,                    -- the analytics visitor who started it, so the money is counted under their visit
  ip_hash TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX album_orders_post ON album_orders (post_id, status);
