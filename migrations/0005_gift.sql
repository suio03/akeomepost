-- 先に出す年賀状: someone writes to a friend who has no post yet. The post is made for the friend and waits to be received.
-- gift_writer: the sender (their writer hash); stays for good. gift_hash: hash of the key in the link the friend receives
-- the post with; NULL once received (the post then has its own owner key, which the sender never sees).
ALTER TABLE posts ADD COLUMN gift_writer TEXT;
ALTER TABLE posts ADD COLUMN gift_hash TEXT;
