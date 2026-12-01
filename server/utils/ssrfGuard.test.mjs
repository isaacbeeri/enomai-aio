import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { isPrivateOrReservedIp, assertPublicUrl } from './ssrfGuard.js';
import { generateMfaSecret, verifyTotp } from '../services/mfaService.js';
import { encryptField, decryptField, isEncryptedField, encryptTokenParts, decryptTokenParts } from './cryptoVault.js';

function base32DecodeForTest(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(base32).replace(/\s+/g, '').replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  let index = 0;
  const output = new Uint8Array(((clean.length * 5) / 8) | 0);
  for (let i = 0; i < clean.length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) throw new Error('Invalid base32');
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      output[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function generateCurrentTotp(secret) {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buffer = Buffer.alloc(8);
  let tmp = counter;
  for (let j = 7; j >= 0; j--) {
    buffer[j] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const hash = crypto.createHmac('sha1', base32DecodeForTest(secret)).update(buffer).digest();
  const offset = hash[hash.length - 1] & 0xf;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  return String(binary % 1000000).padStart(6, '0');
}

test('isPrivateOrReservedIp blocks private/reserved IPv4 and allows public IPv4', () => {
  const blocked = [
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.254',
    '192.0.2.1',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
    '',
    'not-an-ip',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('172.32.0.1'), false);
});

test('isPrivateOrReservedIp blocks loopback/ULA/link-local/IPv4-mapped IPv6 and allows public IPv6', () => {
  const blocked = [
    '::',
    '::1',
    '[::1]',
    '::ffff:127.0.0.1',
    '[::ffff:127.0.0.1]',
    '::ffff:169.254.169.254',
    '::ffff:a9fe:a9fe',
    '0:0:0:0:0:ffff:7f00:0001',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'ff02::1',
    '2001:db8::1',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);
});

test('assertPublicUrl blocks metadata, localhost, bracketed IPv6, non-HTTP, and credentials', async () => {
  const blockedUrls = [
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://localhost:3001/api/admin/users',
    'http://[::1]/',
    'http://[::ffff:169.254.169.254]/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'http://user:pass@8.8.8.8/',
  ];
  for (const u of blockedUrls) {
    await assert.rejects(() => assertPublicUrl(u), (err) => {
      assert.ok(err.statusCode === 400 || err.statusCode === 403, `Unexpected status for ${u}: ${err.statusCode}`);
      return true;
    });
  }

  const ok = await assertPublicUrl('https://8.8.8.8/');
  assert.equal(ok.address, '8.8.8.8');
  assert.equal(ok.family, 4);
});

test('verifyTotp accepts valid 6-digit code once and rejects immediate replay', () => {
  const secret = generateMfaSecret();
  const code = generateCurrentTotp(secret);
  assert.equal(verifyTotp(code, secret), true);
  assert.equal(verifyTotp(code, secret), false);
});

test('cryptoVault encrypts and decrypts MFA fields at rest with backwards-compatible plaintext read', () => {
  const plain = 'JBSWY3DPEHPK3PXP';
  assert.equal(isEncryptedField(plain), false);
  assert.equal(decryptField(plain), plain);

  const enc = encryptField(plain);
  assert.equal(isEncryptedField(enc), true);
  assert.notEqual(enc, plain);
  assert.equal(decryptField(enc), plain);
  assert.equal(encryptField(enc), enc);

  const parts = encryptTokenParts('oauth-access-token-sample');
  assert.equal(decryptTokenParts(parts.encryptedData, parts.iv, parts.authTag), 'oauth-access-token-sample');
});
