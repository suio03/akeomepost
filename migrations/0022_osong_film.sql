-- The owner's songs (0021): the words of みんなからの歌 are written before payment and the music after it, and the song
-- can be bought with its video (film), drawn by the Renderer container.
-- rewrites: times the unpaid words were written again. aid: the maker's id of the kept version, to ask for line times.
-- times: JSON [{t, line}], when each line is sung. film: 1 once the video is paid for (film_yen). fstate: '' | queued |
-- working | done | failed. fkey: the render job's key. fat: when it began. ffile: the mp4 in R2. fanon: 1 = no names in it.
ALTER TABLE osongs ADD COLUMN rewrites INTEGER NOT NULL DEFAULT 0;
ALTER TABLE osongs ADD COLUMN aid TEXT;
ALTER TABLE osongs ADD COLUMN times TEXT;
ALTER TABLE osongs ADD COLUMN film INTEGER NOT NULL DEFAULT 0;
ALTER TABLE osongs ADD COLUMN film_yen INTEGER;
ALTER TABLE osongs ADD COLUMN fstate TEXT NOT NULL DEFAULT '';
ALTER TABLE osongs ADD COLUMN fkey TEXT;
ALTER TABLE osongs ADD COLUMN fat INTEGER;
ALTER TABLE osongs ADD COLUMN ffile TEXT;
ALTER TABLE osongs ADD COLUMN freason TEXT;
ALTER TABLE osongs ADD COLUMN ftries INTEGER NOT NULL DEFAULT 0;
ALTER TABLE osongs ADD COLUMN fanon INTEGER NOT NULL DEFAULT 0;
