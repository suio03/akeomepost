-- 絵柄面 layout the writer picks (ids in src/lib/shared.ts: DESIGNS). NULL on letters written before this: the first one.
ALTER TABLE letters ADD COLUMN design TEXT;
