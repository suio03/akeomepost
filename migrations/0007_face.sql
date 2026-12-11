-- 絵柄面: the picture side of a letter. The stamp is its picture; the writer also picks the greeting and the paper colour
-- (ids in src/lib/shared.ts: GREETS, TONES). NULL on letters written before this: see faceOf().
ALTER TABLE letters ADD COLUMN greet TEXT;
ALTER TABLE letters ADD COLUMN tone TEXT;
