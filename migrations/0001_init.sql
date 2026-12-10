-- EduDops accounts, progress and saved lab sessions (Cloudflare D1 / SQLite).

CREATE TABLE users (
  id         TEXT PRIMARY KEY,              -- Google account id ("sub")
  email      TEXT NOT NULL,
  name       TEXT NOT NULL,
  photo      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen  TEXT
);

-- Sign-in sessions. Only a SHA-256 hash of the cookie token is stored.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL               -- unix seconds
);
CREATE INDEX sessions_user ON sessions(user_id);

-- Everything a learner has finished: "a:<lesson-slug>" or "m:<lab>:<mission>".
-- XP is copied from the site's catalog on the server, never taken from the browser.
CREATE TABLE progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item    TEXT NOT NULL,
  xp      INTEGER NOT NULL,
  done_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item)
);

-- The full state of each lab (terminal, files, missions), so it resumes on any device.
CREATE TABLE lab_sessions (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lab_id   TEXT NOT NULL,
  data     TEXT NOT NULL,                   -- JSON saved by the lab page
  saved_at INTEGER NOT NULL,                -- ms since epoch; newest save wins
  PRIMARY KEY (user_id, lab_id)
);
