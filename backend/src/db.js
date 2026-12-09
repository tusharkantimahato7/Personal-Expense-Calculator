const fs = require('node:fs/promises');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const INSTANCE_DIR = path.join(__dirname, '..', 'instance');
const DB_PATH = path.join(INSTANCE_DIR, 'expenses.db');

function normalizeParams(params) {
  if (params.length === 1 && Array.isArray(params[0])) {
    return params[0];
  }
  return params;
}

function toPlainRow(row) {
  return row ? { ...row } : undefined;
}

function createAsyncAdapter(rawDb) {
  return {
    async exec(sql) {
      rawDb.exec(sql);
    },
    async get(sql, ...params) {
      const statement = rawDb.prepare(sql);
      return toPlainRow(statement.get(...normalizeParams(params)));
    },
    async all(sql, ...params) {
      const statement = rawDb.prepare(sql);
      return statement.all(...normalizeParams(params)).map(toPlainRow);
    },
    async run(sql, ...params) {
      const statement = rawDb.prepare(sql);
      const info = statement.run(...normalizeParams(params));
      return {
        lastID: Number(info.lastInsertRowid),
        changes: Number(info.changes),
      };
    },
    async close() {
      rawDb.close();
    },
  };
}

async function initDb(dbPath = process.env.BACKEND_DB_PATH || DB_PATH) {
  if (dbPath !== ':memory:') {
    await fs.mkdir(path.dirname(dbPath), { recursive: true });
  }

  const rawDb = new DatabaseSync(dbPath);
  const db = createAsyncAdapter(rawDb);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      expense_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL CHECK(amount >= 0),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
  `);

  return db;
}

module.exports = {
  initDb,
  DB_PATH,
};
