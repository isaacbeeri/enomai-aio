import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/server/db.js';
let content = fs.readFileSync(filePath, 'utf8');

const target = `  // Enforce Super Admin status for isaac.beeri@gmail.com
    try {
      await dbRun("UPDATE users SET tokens_remaining = 5, is_premium = 0, is_admin = 0 WHERE LOWER(email) != 'isaac.beeri@gmail.com'");
      await dbRun("UPDATE users SET tokens_remaining = 999999, is_premium = 1, is_admin = 1 WHERE LOWER(email) = 'isaac.beeri@gmail.com'");
      console.log('[DB] Regular users set to 5 tokens; Admin set to 999,999 tokens.');
    } catch (e) {`;

const replacement = `  // Enforce Super Admin status for isaac.beeri@gmail.com
    try {
      await dbRun("UPDATE users SET is_premium = 1, is_admin = 1 WHERE LOWER(email) = 'isaac.beeri@gmail.com'");
      console.log('[DB] Super Admin verified.');
    } catch (e) {`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully updated server/db.js in OneDrive');
} else {
  // Let's do a CRLF-safe replacement if target has newlines
  const lines = content.split('\r\n');
  const targetIndex = lines.findIndex(l => l.includes("UPDATE users SET tokens_remaining = 5"));
  if (targetIndex !== -1) {
    lines.splice(targetIndex, 3, 
      `      await dbRun("UPDATE users SET is_premium = 1, is_admin = 1 WHERE LOWER(email) = 'isaac.beeri@gmail.com'");`,
      `      console.log('[DB] Super Admin verified.');`
    );
    fs.writeFileSync(filePath, lines.join('\r\n'), 'utf8');
    console.log('Successfully updated server/db.js via line index replacement');
  } else {
    console.error('Target query lines not found in db.js');
  }
}
