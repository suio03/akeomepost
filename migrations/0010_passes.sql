-- 記念切手セット: who has bought the season's set of foil stamps. There are no accounts, so the buyer is the browser's
-- writer key (hashed, as on letters). source says where the row came from ('test' or the payment provider); txn is the
-- provider's transaction id, kept so a payment is counted once and can be found again.
CREATE TABLE passes (
  writer_hash TEXT NOT NULL,
  season INTEGER NOT NULL,
  source TEXT NOT NULL,
  txn TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (writer_hash, season)
);
CREATE UNIQUE INDEX passes_txn ON passes (txn) WHERE txn IS NOT NULL;
