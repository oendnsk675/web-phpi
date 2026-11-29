const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const deriveKey = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = 'scrypt$32768$8$3';
const keyLength = 32;

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, keyLength, options);
  return [format, salt.toString('hex'), key.toString('hex')].join('$');
}

async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (
    parts.length !== 6 ||
    parts.slice(0, 4).join('$') !== format ||
    !/^[a-f0-9]{32}$/.test(parts[4]) ||
    !/^[a-f0-9]{64}$/.test(parts[5])
  )
    return false;
  const key = await deriveKey(
    password,
    Buffer.from(parts[4], 'hex'),
    keyLength,
    options,
  );
  return timingSafeEqual(key, Buffer.from(parts[5], 'hex'));
}

module.exports = { hashPassword, verifyPassword };
