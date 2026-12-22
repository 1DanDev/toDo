-- Replace the kind CHECK while preserving the incremental cursor and tombstones.
CREATE TABLE entities_v4 (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('task','list','subtask','session','dailyGoal','settings')),
  data TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO entities_v4(id,kind,data,deleted,revision)
  SELECT id,kind,data,deleted,revision FROM entities;
DROP TABLE entities;
ALTER TABLE entities_v4 RENAME TO entities;
CREATE UNIQUE INDEX entities_revision_idx ON entities(revision);
-- Leave applied untouched: it protects retries from older clients.
