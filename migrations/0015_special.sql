-- 特別版カード: a post's owner pays once to have the pop-up card made special. The row is made when payment starts
-- (status unpaid) and becomes paid once PayPal has taken the payment. `stand`: the letters (ids, a JSON array, in order)
-- whose writers stand on the card, when the owner chose them; NULL is the first ten who wrote.
-- In pass_orders these payments have item 'special' (writer_hash there is the owner's hash, or the browser's writer key).
CREATE TABLE specials (
  post_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  stand TEXT,
  paid_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
