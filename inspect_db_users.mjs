import sqlite3 from 'sqlite3';
import path from 'path';

const dbPath = path.resolve('server/enomai_aio.db');
const db = new sqlite3.Database(dbPath);

console.log('Reading users from:', dbPath);

db.all("SELECT id, email, username, is_admin, is_premium, tokens_remaining, created_at FROM users", [], (err, rows) => {
  if (err) {
    console.error('Database query error:', err.message);
  } else {
    console.log('--- USER DATABASE RECORDS ---');
    console.dir(rows, { depth: null });
  }
  db.close();
});
