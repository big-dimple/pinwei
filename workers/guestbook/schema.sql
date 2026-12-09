CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'comment',
  work_id TEXT NOT NULL DEFAULT 'home',
  work_title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '夜场访客',
  contact TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  reply TEXT NOT NULL DEFAULT '',
  replied_at TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'XX',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_public
  ON messages (kind, status, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_work
  ON messages (work_id, kind, status, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_status
  ON messages (status, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_rate
  ON messages (ip_hash, created_at DESC);
