import sqlite3 from 'sqlite3';

const dbPath = 'C:/Users/isaac/.gemini/antigravity/scratch/geo-optiqa/server/enomai_aio.db';
const db = new sqlite3.Database(dbPath);

db.all('PRAGMA table_info(users)', [], (err, columns) => {
  console.log('User Columns:', columns ? columns.map(c => c.name) : err);
  db.all('SELECT id, username, email FROM users', [], (err, rows) => {
    console.log('User Rows:', rows);
  });
});
