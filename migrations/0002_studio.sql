CREATE TABLE studio_drafts (
 id TEXT PRIMARY KEY, brief TEXT NOT NULL, owner TEXT,
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX studio_age ON studio_drafts(created);
CREATE TABLE studio_images (
 id TEXT PRIMARY KEY, draft TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL,
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX studio_images_draft ON studio_images(draft);
