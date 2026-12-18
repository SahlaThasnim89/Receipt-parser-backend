export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant TEXT NOT NULL,
  date TEXT NOT NULL,
  currency TEXT,
  total REAL NOT NULL,
  items TEXT NOT NULL,
  image_path TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_receipts_created_at ON receipts (created_at);
`;
