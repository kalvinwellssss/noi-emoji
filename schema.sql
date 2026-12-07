-- Bảng xếp hạng Nối Emoji (Cloudflare D1)
-- Dán toàn bộ nội dung này vào tab "Console" của database D1 rồi bấm Execute.

CREATE TABLE IF NOT EXISTS scores (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  score      INTEGER NOT NULL,
  round      INTEGER NOT NULL,
  cleared    INTEGER NOT NULL DEFAULT 0,
  duration   INTEGER NOT NULL,
  ip_hash    TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, round DESC, duration ASC);
CREATE INDEX IF NOT EXISTS idx_scores_ip   ON scores (ip_hash, created_at);
