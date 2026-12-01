import fs from 'fs';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import { encryptField, isEncryptedField } from './utils/cryptoVault.js';
import { createSerializedTransaction } from './utils/dbTransaction.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbPath = process.env.DATABASE_PATH;
if (!dbPath) {
  const mountedDbPath = '/app/db/enomai_aio.db';
  const mountedAltPath = '/app/db/geo-optiqa.db';
  if (fs.existsSync(mountedDbPath)) {
    dbPath = mountedDbPath;
  } else if (fs.existsSync(mountedAltPath)) {
    dbPath = mountedAltPath;
  } else if (fs.existsSync('/app/db')) {
    dbPath = mountedDbPath;
  } else {
    dbPath = path.resolve(__dirname, 'enomai_aio.db');
  }
}
console.log(`[DB] Initializing SQLite database at: ${dbPath}`);
console.log(`Initializing SQLite database at: ${dbPath}`);

let db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    applySafeJournalPragmas(db);
  }
});

// Helper to recreate database connection when stale file handle/IO error is encountered
function applySafeJournalPragmas(conn) {
  if (!conn) return;
  const isGcsMount = String(dbPath || '').startsWith('/app/db');
  const journalMode = isGcsMount ? 'DELETE' : 'WAL';
  const syncMode = isGcsMount ? 'FULL' : 'NORMAL';
  conn.run('PRAGMA busy_timeout = 30000;', (e) => {
    if (e) console.error('Error setting busy_timeout:', e.message);
  });
  conn.run(`PRAGMA journal_mode = ${journalMode};`, (e) => {
    if (e) console.error(`Error setting journal_mode=${journalMode}:`, e.message);
  });
  conn.run(`PRAGMA synchronous = ${syncMode};`, (e) => {
    if (e) console.error(`Error setting synchronous=${syncMode}:`, e.message);
  });
  conn.run('PRAGMA locking_mode = NORMAL;', (e) => {
    if (e) console.error('Error setting locking_mode:', e.message);
  });
}

function recreateDbConnection() {
  console.log('[DB] Recreating database connection due to stale file handle / disk I/O error.');
  try {
    db.close();
  } catch (e) {}
  
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error reopening database:', err.message);
    } else {
      console.log('Reopened database connection successfully.');
      applySafeJournalPragmas(db);
    }
  });
}

// Wrapper query runner with automatic retry on stale GCS handles
function runQueryWithRetry(method, sql, params, attempt = 1) {
  return new Promise((resolve, reject) => {
    db[method](sql, params, function (err, result) {
      if (err) {
        const errMsg = err.message.toLowerCase();
        if ((errMsg.includes('ioerr') || errMsg.includes('stale') || errMsg.includes('disk i/o')) && attempt < 3) {
          console.warn(`[DB WARNING] Query failed with IO/Stale handle error: "${err.message}". Reopening DB connection (Attempt ${attempt})...`);
          recreateDbConnection();
          setTimeout(() => {
            runQueryWithRetry(method, sql, params, attempt + 1)
              .then(resolve)
              .catch(reject);
          }, 250);
        } else {
          reject(err);
        }
      } else {
        if (method === 'run') {
          resolve(this);
        } else {
          resolve(result);
        }
      }
    });
  });
}

// Helper to run query inside Promise
export const deductTokenAtomic = (userId) => new Promise((resolve, reject) => {
  db.run('UPDATE users SET tokens_remaining = tokens_remaining - 1 WHERE id = ? AND tokens_remaining > 0', [userId], function (err) {
    if (err) return reject(err);
    resolve(this.changes > 0);
  });
});

export const refundTokenAtomic = (userId) => new Promise((resolve, reject) => {
  db.run('UPDATE users SET tokens_remaining = tokens_remaining + 1 WHERE id = ?', [userId], function (err) {
    if (err) return reject(err);
    resolve(this.changes > 0);
  });
});

export const dbRun = (sql, params = []) => {
  return runQueryWithRetry('run', sql, params);
};

// Helper to query all inside Promise
export const dbAll = (sql, params = []) => {
  return runQueryWithRetry('all', sql, params);
};

// Helper to query single row inside Promise
export const dbGet = (sql, params = []) => {
  return runQueryWithRetry('get', sql, params);
};

function rawDbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export const dbTransaction = createSerializedTransaction(rawDbRun);

export function closeDb() {
  return new Promise((resolve) => {
    try {
      db.close(() => resolve());
    } catch {
      resolve();
    }
  });
}

export async function recordTokenLedger({
  userId,
  delta,
  balanceAfter = null,
  reason,
  endpoint = null,
  idempotencyKey = null,
  referenceId = null,
  metadata = null,
}) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : null;
  const metaStr = metadata == null ? null : (typeof metadata === 'string' ? metadata : JSON.stringify(metadata));
  return dbRun(
    `INSERT INTO token_ledger (user_id, delta, balance_after, reason, endpoint, idempotency_key, reference_id, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      Number(delta) || 0,
      balanceAfter !== null && balanceAfter !== undefined ? Number(balanceAfter) : null,
      String(reason || 'ADJUSTMENT'),
      endpoint || null,
      cleanKey || null,
      referenceId != null ? String(referenceId) : null,
      metaStr,
    ]
  );
}

export async function deductTokenWithLedger(
  userId,
  { endpoint = null, idempotencyKey = null, target = null, reason = 'AUDIT_DEBIT' } = {}
) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : null;
  if (cleanKey) {
    const existing = await dbGet(
      'SELECT id, balance_after FROM token_ledger WHERE idempotency_key = ? AND reason = ?',
      [cleanKey, reason]
    );
    if (existing) {
      const userRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
      return {
        deducted: false,
        alreadyCharged: true,
        outOfTokens: false,
        balanceAfter: userRow ? userRow.tokens_remaining : existing.balance_after,
      };
    }
  }

  const deducted = await deductTokenAtomic(userId);
  if (!deducted) {
    const userRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
    return {
      deducted: false,
      alreadyCharged: false,
      outOfTokens: true,
      balanceAfter: userRow ? userRow.tokens_remaining : 0,
    };
  }

  const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
  const balanceAfter = freshUser ? freshUser.tokens_remaining : 0;

  try {
    await recordTokenLedger({
      userId,
      delta: -1,
      balanceAfter,
      reason,
      endpoint,
      idempotencyKey: cleanKey,
      metadata: target ? { target } : null,
    });
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (cleanKey && (msg.includes('unique') || msg.includes('constraint'))) {
      await refundTokenAtomic(userId).catch(() => {});
      const restored = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
      return {
        deducted: false,
        alreadyCharged: true,
        outOfTokens: false,
        balanceAfter: restored ? restored.tokens_remaining : balanceAfter + 1,
      };
    }
    throw err;
  }

  return {
    deducted: true,
    alreadyCharged: false,
    outOfTokens: false,
    balanceAfter,
  };
}

export async function refundTokenWithLedger(
  userId,
  { endpoint = null, idempotencyKey = null, target = null, reason = 'AUDIT_REFUND', referenceId = null } = {}
) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : null;
  if (cleanKey) {
    const existing = await dbGet(
      'SELECT id, balance_after FROM token_ledger WHERE idempotency_key = ? AND reason = ?',
      [cleanKey, reason]
    );
    if (existing) {
      const userRow = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
      return {
        refunded: false,
        alreadyRefunded: true,
        balanceAfter: userRow ? userRow.tokens_remaining : existing.balance_after,
      };
    }
  }

  await refundTokenAtomic(userId);
  const freshUser = await dbGet('SELECT tokens_remaining FROM users WHERE id = ?', [userId]);
  const balanceAfter = freshUser ? freshUser.tokens_remaining : null;

  try {
    await recordTokenLedger({
      userId,
      delta: 1,
      balanceAfter,
      reason,
      endpoint,
      idempotencyKey: cleanKey,
      referenceId,
      metadata: target ? { target } : null,
    });
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (cleanKey && (msg.includes('unique') || msg.includes('constraint'))) {
      await deductTokenAtomic(userId).catch(() => {});
      return { refunded: false, alreadyRefunded: true, balanceAfter };
    }
    throw err;
  }

  return { refunded: true, alreadyRefunded: false, balanceAfter };
}

export async function getIdempotencyRecord(idempotencyKey, userId) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : '';
  if (!cleanKey) return null;
  return dbGet(
    'SELECT * FROM audit_idempotency WHERE idempotency_key = ? AND user_id = ?',
    [cleanKey, userId]
  );
}

export async function claimIdempotencyKey({ idempotencyKey, userId, endpoint, normalizedTarget }) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : '';
  if (!cleanKey) return { claimed: true, existing: null };

  const res = await dbRun(
    `INSERT OR IGNORE INTO audit_idempotency
     (idempotency_key, user_id, endpoint, normalized_target, status, tokens_charged, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'in_progress', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    [cleanKey, userId, endpoint, normalizedTarget]
  );
  if ((res?.changes || 0) > 0) {
    return { claimed: true, existing: null };
  }
  const existing = await dbGet(
    'SELECT * FROM audit_idempotency WHERE idempotency_key = ?',
    [cleanKey]
  );
  if (existing && existing.user_id === userId && existing.status === 'failed') {
    await dbRun(
      `UPDATE audit_idempotency SET status = 'in_progress', updated_at = CURRENT_TIMESTAMP WHERE idempotency_key = ? AND status = 'failed'`,
      [cleanKey]
    );
    return { claimed: true, existing: null };
  }
  return { claimed: false, existing };
}

export async function completeIdempotencyKey(idempotencyKey, { responseJson, historyId = null, tokensCharged = 0 } = {}) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : '';
  if (!cleanKey) return;
  const serialized = typeof responseJson === 'string' ? responseJson : JSON.stringify(responseJson);
  await dbRun(
    `UPDATE audit_idempotency
     SET status = 'completed', response_json = ?, history_id = ?, tokens_charged = ?, updated_at = CURRENT_TIMESTAMP
     WHERE idempotency_key = ?`,
    [serialized, historyId, Number(tokensCharged) || 0, cleanKey]
  );
}

export async function failIdempotencyKey(idempotencyKey) {
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : '';
  if (!cleanKey) return;
  await dbRun(
    `UPDATE audit_idempotency SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE idempotency_key = ?`,
    [cleanKey]
  );
}

export async function findRecentCompletedIdempotency(userId, endpoint, normalizedTarget, windowSeconds = 60) {
  const rows = await dbAll(
    `SELECT * FROM audit_idempotency
     WHERE user_id = ? AND endpoint = ? AND normalized_target = ? AND status = 'completed'
       AND datetime(updated_at) >= datetime('now', ?)
     ORDER BY updated_at DESC LIMIT 1`,
    [userId, endpoint, normalizedTarget, `-${Math.max(1, Number(windowSeconds) || 60)} seconds`]
  );
  return rows[0] || null;
}

// Initialize Schemas
export const initDb = async () => {
  // 1. Users table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      email TEXT UNIQUE NOT NULL,
      password TEXT, -- Nullable for OAuth
      oauth_provider TEXT DEFAULT 'local',
      oauth_id TEXT,
      tokens_remaining INTEGER DEFAULT 5,
      is_premium INTEGER DEFAULT 0,
      tokens_last_reset TEXT,
      hide_quick_start_guide INTEGER DEFAULT 0,
      mfa_secret TEXT,
      mfa_enabled INTEGER DEFAULT 0,
      mfa_enforced INTEGER DEFAULT 0,
      has_agreed_tc INTEGER DEFAULT 0,
      approval_status TEXT DEFAULT 'approved',
      token_version INTEGER DEFAULT 0,
      reset_code_hash TEXT,
      reset_code_expires INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Schema Upgrade Checks for older instances
  try {
    const columns = await dbAll("PRAGMA table_info(users)");
    const hasUsername = columns.some(c => c.name === 'username');
    const hasMfaSecret = columns.some(c => c.name === 'mfa_secret');
    const hasMfaEnabled = columns.some(c => c.name === 'mfa_enabled');
    
    if (!hasUsername) {
      console.log('Migrating database: adding username column.');
      await dbRun('ALTER TABLE users ADD COLUMN username TEXT');
      // Update any existing user's username to be based on their email prefix
      const existing = await dbAll('SELECT id, email FROM users');
      for (const u of existing) {
        const usernamePrefix = u.email.split('@')[0] + '_' + Math.floor(Math.random() * 1000);
        await dbRun('UPDATE users SET username = ? WHERE id = ?', [usernamePrefix, u.id]);
      }
    }
    if (!hasMfaSecret) {
      console.log('Migrating database: adding mfa_secret column.');
      await dbRun('ALTER TABLE users ADD COLUMN mfa_secret TEXT');
    }
    if (!hasMfaEnabled) {
      console.log('Migrating database: adding mfa_enabled column.');
      await dbRun('ALTER TABLE users ADD COLUMN mfa_enabled INTEGER DEFAULT 0');
    }
    const hasMfaEnforced = columns.some(c => c.name === 'mfa_enforced');
    if (!hasMfaEnforced) {
      console.log('Migrating database: adding mfa_enforced column.');
      await dbRun('ALTER TABLE users ADD COLUMN mfa_enforced INTEGER DEFAULT 0');
    }
    const hasIsAdmin = columns.some(c => c.name === 'is_admin');
    if (!hasIsAdmin) {
      console.log('Migrating database: adding is_admin column.');
      await dbRun('ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0');
    }
    const hasAgreedTc = columns.some(c => c.name === 'has_agreed_tc');
    if (!hasAgreedTc) {
      console.log('Migrating database: adding has_agreed_tc column.');
      await dbRun('ALTER TABLE users ADD COLUMN has_agreed_tc INTEGER DEFAULT 0');
    }
    const hasApprovalStatus = columns.some(c => c.name === 'approval_status');
    if (!hasApprovalStatus) {
      console.log('Migrating database: adding approval_status column.');
      await dbRun("ALTER TABLE users ADD COLUMN approval_status TEXT DEFAULT 'approved'");
    }
    if (!columns.some(c => c.name === 'token_version')) {
      console.log('Migrating database: adding token_version column.');
      await dbRun('ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0');
    }
    if (!columns.some(c => c.name === 'reset_code_hash')) {
      console.log('Migrating database: adding reset_code_hash column.');
      await dbRun('ALTER TABLE users ADD COLUMN reset_code_hash TEXT');
    }
    if (!columns.some(c => c.name === 'reset_code_expires')) {
      console.log('Migrating database: adding reset_code_expires column.');
      await dbRun('ALTER TABLE users ADD COLUMN reset_code_expires INTEGER');
    }
  } catch (err) {
    console.error('Database migration upgrade check failed:', err.message);
  }

  // 2. Q&A Pairs table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS qa_pairs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      website_url TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      search_intent TEXT DEFAULT 'informational',
      keywords TEXT, -- JSON array of keywords
      language TEXT DEFAULT 'english',
      referral_check TEXT, -- JSON object of citation checks
      validated INTEGER DEFAULT 0,
      validation_note TEXT DEFAULT 'Verified against live crawled site signals',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  try {
    const columns = await dbAll("PRAGMA table_info(qa_pairs)");
    const hasReferral = columns.some(c => c.name === 'referral_check');
    if (!hasReferral) {
      console.log('Migrating database: adding referral_check column.');
      await dbRun('ALTER TABLE qa_pairs ADD COLUMN referral_check TEXT');
    }
    const hasValidated = columns.some(c => c.name === 'validated');
    if (!hasValidated) {
      console.log('Migrating database: adding validated column to qa_pairs.');
      await dbRun('ALTER TABLE qa_pairs ADD COLUMN validated INTEGER DEFAULT 0');
    }
    const hasValidationNote = columns.some(c => c.name === 'validation_note');
    if (!hasValidationNote) {
      console.log('Migrating database: adding validation_note column to qa_pairs.');
      await dbRun("ALTER TABLE qa_pairs ADD COLUMN validation_note TEXT DEFAULT 'Pending verification'");
    }
    if (!columns.some(c => c.name === 'source_url')) {
      await dbRun('ALTER TABLE qa_pairs ADD COLUMN source_url TEXT');
    }
    if (!columns.some(c => c.name === 'source_quote')) {
      await dbRun('ALTER TABLE qa_pairs ADD COLUMN source_quote TEXT');
    }
    if (!columns.some(c => c.name === 'grounding_status')) {
      await dbRun("ALTER TABLE qa_pairs ADD COLUMN grounding_status TEXT DEFAULT 'pending'");
    }
    if (!columns.some(c => c.name === 'ai_provider')) {
      await dbRun('ALTER TABLE qa_pairs ADD COLUMN ai_provider TEXT');
    }
    try {
      await dbRun(`
        DELETE FROM qa_pairs 
        WHERE id NOT IN (
          SELECT MIN(id) 
          FROM qa_pairs 
          GROUP BY user_id, website_url, lower(trim(question)), lower(trim(language))
        )
      `);
    } catch (e) {
      console.warn('Historical Q&A duplicate cleanup notice:', e.message);
    }
  } catch (err) {
    console.error('Database migration upgrade check for qa_pairs failed:', err.message);
  }

  // 3. Analysis History table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS analysis_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT,
      website_url TEXT NOT NULL,
      geo_traits TEXT, -- JSON object
      geo_overall_score REAL,
      google_parameters TEXT, -- JSON object
      google_overall_score REAL,
      analysis_date TEXT,
      company_name TEXT,
      logo_url TEXT,
      cross_validation TEXT, -- JSON object with verified engine scores
      meta_json TEXT, -- JSON object with live_signals and entity_grounding
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Migration check for analysis_history columns
  try {
    const tableInfo = await dbAll("PRAGMA table_info(analysis_history)");
    const hasCompanyName = tableInfo.some(col => col.name === 'company_name');
    const hasLogoUrl = tableInfo.some(col => col.name === 'logo_url');
    const hasCrossValidation = tableInfo.some(col => col.name === 'cross_validation');
    const hasMetaJson = tableInfo.some(col => col.name === 'meta_json');
    if (!hasCompanyName) {
      console.log('Migrating database: adding company_name column to analysis_history.');
      await dbRun('ALTER TABLE analysis_history ADD COLUMN company_name TEXT');
    }
    if (!hasLogoUrl) {
      console.log('Migrating database: adding logo_url column to analysis_history.');
      await dbRun('ALTER TABLE analysis_history ADD COLUMN logo_url TEXT');
    }
    if (!hasCrossValidation) {
      console.log('Migrating database: adding cross_validation column to analysis_history.');
      await dbRun('ALTER TABLE analysis_history ADD COLUMN cross_validation TEXT');
    }
    if (!hasMetaJson) {
      console.log('Migrating database: adding meta_json column to analysis_history.');
      await dbRun('ALTER TABLE analysis_history ADD COLUMN meta_json TEXT');
    }
    if (!tableInfo.some(c => c.name === 'telemetry_json')) {
      await dbRun('ALTER TABLE analysis_history ADD COLUMN telemetry_json TEXT');
    }
    if (!tableInfo.some(c => c.name === 'crawl_status')) {
      await dbRun("ALTER TABLE analysis_history ADD COLUMN crawl_status TEXT DEFAULT 'completed'");
    }
  } catch (err) {
    console.error('Database migration upgrade check for analysis_history failed:', err.message);
  }

  // 4. API Keys table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      key_name TEXT,
      api_key TEXT UNIQUE NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      last_used_at TEXT,
      status TEXT DEFAULT 'active',
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 5. Competitive Monitors table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS competitive_monitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      target_url TEXT NOT NULL,
      competitor_urls TEXT, -- JSON array
      schedule TEXT DEFAULT 'daily',
      last_run_results TEXT, -- JSON object
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 5.b Competitive Run History table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS competitive_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      query TEXT NOT NULL,
      website_url TEXT NOT NULL,
      competitor_urls TEXT, -- JSON array
      simulations TEXT, -- JSON object of simulated engine results
      analysis_date TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 5.c Brand Safety Run History table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS brand_safety_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      website_url TEXT NOT NULL,
      company_name TEXT,
      logo_url TEXT,
      total_probes INTEGER DEFAULT 0,
      verified_facts INTEGER DEFAULT 0,
      hallucinations_detected INTEGER DEFAULT 0,
      safety_score INTEGER DEFAULT 100,
      results TEXT, -- JSON array
      analysis_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 6. Public Try Usage log
  await dbRun(`
    CREATE TABLE IF NOT EXISTS try_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      website_url TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT,
      referrer TEXT
    )
  `);

  // 7. Audit Logs table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      email TEXT,
      action TEXT NOT NULL,
      details TEXT,
      timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // 8. Research Reports table (dynamic academic articles)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS research_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT,
      content TEXT NOT NULL,
      source_links TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 9. Integration Credentials table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS integration_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT UNIQUE,
      encrypted_token TEXT NOT NULL,
      iv TEXT NOT NULL,
      auth_tag TEXT NOT NULL,
      organization_urn TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 10. Blocked Email Domains table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS blocked_domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT UNIQUE NOT NULL,
      blocked_by_user_id INTEGER,
      blocked_by_email TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 11. Audit Idempotency table (prevents double-fire & duplicate charges)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS audit_idempotency (
      idempotency_key TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL,
      normalized_target TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      response_json TEXT,
      history_id INTEGER,
      tokens_charged INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 12. Token Ledger table (immutable debit/refund/grant history)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS token_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      delta INTEGER NOT NULL,
      balance_after INTEGER,
      reason TEXT NOT NULL,
      endpoint TEXT,
      idempotency_key TEXT,
      reference_id TEXT,
      metadata_json TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    await dbRun('CREATE INDEX IF NOT EXISTS idx_audit_idemp_lookup ON audit_idempotency(user_id, endpoint, normalized_target, created_at)');
    await dbRun('CREATE UNIQUE INDEX IF NOT EXISTS idx_token_ledger_idemp ON token_ledger(idempotency_key, reason) WHERE idempotency_key IS NOT NULL');
    await dbRun('CREATE INDEX IF NOT EXISTS idx_token_ledger_user ON token_ledger(user_id, created_at)');
  } catch (idxErr) {
    console.warn('[DB WARNING] Index creation notice:', idxErr.message);
  }

  // Enforce Super Admin status for isaac.beeri@gmail.com
    try {
      await dbRun("UPDATE users SET is_premium = 1, is_admin = 1, approval_status = 'approved' WHERE LOWER(email) = 'isaac.beeri@gmail.com'");
      console.log('[DB] Super Admin verified.');
    } catch (e) {
      console.error('[DB ERROR] Failed to set admin status:', e.message);
    }
    // Migrate any legacy plaintext MFA secrets to AES-256-GCM at rest
    try {
      const mfaRows = await dbAll("SELECT id, mfa_secret FROM users WHERE mfa_secret IS NOT NULL AND mfa_secret != ''");
      let migratedMfa = 0;
      for (const row of (mfaRows || [])) {
        if (!isEncryptedField(row.mfa_secret)) {
          const enc = encryptField(row.mfa_secret);
          await dbRun('UPDATE users SET mfa_secret = ? WHERE id = ?', [enc, row.id]);
          migratedMfa++;
        }
      }
      if (migratedMfa > 0) {
        console.log(`[DB] Encrypted ${migratedMfa} legacy MFA secret(s) at rest.`);
      }
    } catch (mfaMigErr) {
      console.warn('[DB WARNING] MFA secret encryption migration skipped:', mfaMigErr.message);
    }
    console.log('Database tables verified/created successfully.');
};

export default db;
