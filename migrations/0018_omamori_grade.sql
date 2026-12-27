-- お守り grades (experiment charm_ladder): a charm is sold in three grades (OMAMORI.grades in src/lib/shared.ts), each at
-- its own price. The grade is kept with the charm; charms given before this are 'nami', the plain one.
ALTER TABLE omamori ADD COLUMN grade TEXT NOT NULL DEFAULT 'nami';
