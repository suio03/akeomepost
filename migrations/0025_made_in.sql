-- The app or browser a post was made in (src/lib/madeIn.ts), from the User-Agent of the request that made it. Only that
-- app holds the owner key, so after New Year the page can name it to an owner who opens the post elsewhere. NULL: unknown.
ALTER TABLE posts ADD COLUMN made_in TEXT;
