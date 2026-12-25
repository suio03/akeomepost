-- 復元コード: a buyer's set follows them to another browser (an app's own browser, a new phone). The code is made from
-- the buyer's row and a secret, never stored: code_hash finds the row when the code is typed elsewhere. A row given by a
-- code has source 'restore' and origin = the buyer's writer_hash, so the uses of one code can be counted.
ALTER TABLE passes ADD COLUMN code_hash TEXT;
ALTER TABLE passes ADD COLUMN origin TEXT;
CREATE INDEX passes_code ON passes (code_hash) WHERE code_hash IS NOT NULL;
CREATE INDEX passes_origin ON passes (origin) WHERE origin IS NOT NULL;
