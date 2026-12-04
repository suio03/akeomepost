-- A writer can point their letter at their own post, so the owner can write back (返事).
ALTER TABLE letters ADD COLUMN reply_post TEXT;
