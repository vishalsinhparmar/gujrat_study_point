import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto';

const settings = {N: 65536, r: 8, p: 1, maxmem: 96 * 1024 * 1024};
const fallbackSalt = Buffer.alloc(16);
const fallbackHash = Buffer.alloc(64);

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, settings, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export async function hashPassword(password: string) {
  if (password.length < 14 || Buffer.byteLength(password) > 256) {
    throw new Error('Use a password of at least 14 characters and at most 256 UTF-8 bytes.');
  }
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt-v1:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded?: string) {
  if (Buffer.byteLength(password) > 256) return false;
  const match = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(encoded ?? '');
  const salt = match ? Buffer.from(match[1], 'hex') : fallbackSalt;
  const existing = match ? Buffer.from(match[2], 'hex') : fallbackHash;
  const actual = await derive(password, salt);
  return timingSafeEqual(actual, existing) && Boolean(match);
}
