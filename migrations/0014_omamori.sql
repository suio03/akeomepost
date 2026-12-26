-- お守り: a writer pays to hang a charm on their letter for the post's owner. One per letter. The row is made when
-- payment starts (status unpaid) with the kind chosen (see OMAMORI in src/lib/shared.ts) and becomes paid once PayPal
-- has taken the payment. Everyone who can see the post sees a paid charm on that letter.
-- In pass_orders these payments have item 'omamori'.
CREATE TABLE omamori (
  letter_id INTEGER PRIMARY KEY,
  post_id TEXT NOT NULL,
  writer_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX omamori_post ON omamori (post_id);
