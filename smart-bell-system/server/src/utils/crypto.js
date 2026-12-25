import crypto from 'crypto';
import { env } from '../config/env.js';

function key() {
  return crypto.createHash('sha256').update(env.authPayloadSecret).digest();
}

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedKey: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyHint: String(plain).slice(-4),
  };
}

export function decryptSecret({ encryptedKey, iv, authTag }) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  const out = Buffer.concat([decipher.update(Buffer.from(encryptedKey, 'base64')), decipher.final()]);
  return out.toString('utf8');
}
