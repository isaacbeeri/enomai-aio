import sqlite3 from 'sqlite3';

const dbPath = 'C:\\Users\\isaac\\.gemini\\antigravity\\scratch\\geo-optiqa\\server\\enomai_aio.db';
const db = new sqlite3.Database(dbPath);

db.all("SELECT id, email, tokens_remaining, is_premium, tokens_last_reset FROM users", (err, users) => {
  if (err) {
    console.error("Error reading users:", err.message);
  } else {
    console.log("=== USERS REGISTRY ===");
    console.log(users);
  }
  
  db.all("SELECT * FROM audit_logs LIMIT 10", (err, logs) => {
    if (err) {
      console.error("Error reading audit logs:", err.message);
    } else {
      console.log("=== AUDIT LOGS ===");
      console.log(logs);
    }
    db.close();
  });
});
