-- 質問・アイデア: visitors report a bad entry, at most once per network. From LIMITS.qaReportsToHide networks on, the
-- entry is hidden until it is reviewed (there is no admin page: reviewed straight in D1).
-- questions.hidden: 0 shown, 1 hidden by us, 2 hidden by reports and waiting for review.
-- questions.kept = 1: reviewed and fine, so reports no longer hide it (to restore one: hidden = 0, kept = 1).
CREATE TABLE qa_reports (
  question_id INTEGER NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (question_id, ip_hash)
);
CREATE INDEX qa_reports_ip ON qa_reports (ip_hash, created_at);
ALTER TABLE questions ADD COLUMN kept INTEGER NOT NULL DEFAULT 0;
