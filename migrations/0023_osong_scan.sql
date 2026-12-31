-- The owner's songs (0021): the record of the content-safety scans of a song, which Waffo (the payment provider) asks
-- every AI generation to keep. JSON {in, out}: the request ids of the scan of the letters before the words are written
-- and of the words before they are shown or sung; "off" where no scan was configured, "error" where it did not answer.
ALTER TABLE osongs ADD COLUMN scan TEXT;
