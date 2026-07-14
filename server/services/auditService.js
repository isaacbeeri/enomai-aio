import { dbRun } from '../db.js';

export async function logUserAction(userId, email, action, details = {}) {
  try {
    const timestamp = new Date().toISOString();
    const detailsStr = typeof details === 'string' ? details : JSON.stringify(details);
    
    await dbRun(
      `INSERT INTO audit_logs (user_id, email, action, details, timestamp)
       VALUES (?, ?, ?, ?, ?)`,
      [userId || null, email || 'guest', action, detailsStr, timestamp]
    );
  } catch (err) {
    console.error(`[AUDIT ERROR] Failed to log action "${action}" for ${email || 'guest'}:`, err.message);
  }
}
