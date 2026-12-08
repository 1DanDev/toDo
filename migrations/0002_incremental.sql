ALTER TABLE entities ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
UPDATE entities SET revision = rowid;
CREATE UNIQUE INDEX entities_revision_idx ON entities(revision);
