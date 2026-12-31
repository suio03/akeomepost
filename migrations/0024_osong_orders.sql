-- The owner's songs after New Year (みんなからの歌, この手紙を歌に, the video) are paid for through Waffo Pancake, like
-- 年賀状アルバム (0020). A row is one try: `id` is ours and travels on Waffo's order as orderMerchantExternalId.
-- What was bought is given once, when the row turns 'paid' (settleOsong in src/server/api.ts). Rows stay when the
-- post is deleted: they are the record of the money.
CREATE TABLE osong_orders (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  letter_id INTEGER NOT NULL,  -- 0: みんなからの歌
  item TEXT NOT NULL,          -- osong | osong+film | film
  yen INTEGER NOT NULL,        -- the price our page showed
  film_yen INTEGER,            -- the video's part of it
  cents INTEGER NOT NULL,      -- the price asked at Waffo, in US cents (Waffo shows the buyer their own currency)
  arm TEXT,                    -- the price arm of the post
  status TEXT NOT NULL,        -- created | paid | refunded
  payment TEXT,                -- Waffo's payment id
  vid TEXT,                    -- the analytics visitor who started it
  ip_hash TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX osong_orders_post ON osong_orders (post_id, created_at);
CREATE INDEX osong_orders_ip ON osong_orders (ip_hash, created_at);
