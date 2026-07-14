import sqlite3 from 'sqlite3';

const dbPath = 'C:\\Users\\isaac\\.gemini\\antigravity\\scratch\\geo-optiqa\\server\\enomai_aio.db';
const db = new sqlite3.Database(dbPath);

db.all("SELECT * FROM users WHERE email = 'isaac_268@hotmail.com'", (err, users) => {
  if (err) {
    console.error("Error reading users:", err.message);
  } else {
    console.log("=== USER DETAILS ===");
    console.log(users);
  }
  
  db.all("SELECT * FROM audit_logs WHERE email = 'isaac_268@hotmail.com'", (err, logs) => {
    if (err) {
      console.error("Error reading audit logs:", err.message);
    } else {
      console.log("=== AUDIT LOGS FOR USER ===");
      console.log(logs);
    }
    db.close();
  });
});
