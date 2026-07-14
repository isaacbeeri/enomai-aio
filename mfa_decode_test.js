import crypto from 'crypto';

function base32DecodeBugged(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let clean = base32.replace(/=+$/, '').toUpperCase();
  let length = clean.length;
  let bits = 0;
  let value = 0;
  let index = 0;
  const output = new Uint8Array(((length * 5) / 8) | 0);

  for (let i = 0; i < length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      output[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function base32DecodeCorrect(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let clean = base32.replace(/=+$/, '').toUpperCase();
  const length = clean.length;
  const output = [];
  let buffer = 0;
  let bitsLeft = 0;

  for (let i = 0; i < length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) throw new Error('Invalid base32 character: ' + clean[i]);

    buffer = (buffer << 5) | val;
    bitsLeft += 5;

    if (bitsLeft >= 8) {
      output.push((buffer >> (bitsLeft - 8)) & 0xff);
      bitsLeft -= 8;
      buffer &= (1 << bitsLeft) - 1;
    }
  }
  return Buffer.from(output);
}

const testSecret = 'RPYUFZYD4KABCDEF';
console.log('Original Secret:', testSecret);

try {
  const decBug = base32DecodeBugged(testSecret);
  console.log('Bugged Decoded Hex:', decBug.toString('hex'));
} catch (e) {
  console.log('Bugged Decoded Error:', e.message);
}

try {
  const decCorr = base32DecodeCorrect(testSecret);
  console.log('Correct Decoded Hex:', decCorr.toString('hex'));
} catch (e) {
  console.log('Correct Decoded Error:', e.message);
}
