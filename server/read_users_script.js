import sqlite3 from 'sqlite3';
import path from 'path';

const dbPath = path.resolve('server/enomai_aio.db');
const db = new sqlite3.Database(dbPath);

db.all("SELECT id, username, email, password, is_premium, oauth_provider, mfa_enabled FROM users", (err, rows) => {
  if (err) {
    console.error('Error querying DB:', err);
  } else {
    console.log('--- USER ACCOUNTS LIST ---');
    if (rows && rows.length > 0) {
      rows.forEach(u => {
        console.log(`ID: ${u.id} | Username: ${u.username} | Email: ${u.email} | OAuth: ${u.oauth_provider} | HasPassword: ${Boolean(u.password)}`);
      });
    } else {
      console.log('No user records found in local DB.');
    }
  }
  db.close();
});
