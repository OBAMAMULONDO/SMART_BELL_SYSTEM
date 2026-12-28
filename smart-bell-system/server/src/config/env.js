import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const prodEnvPath = path.resolve(process.cwd(), '.env.production');

dotenv.config(isProd && fs.existsSync(prodEnvPath) ? { path: prodEnvPath } : undefined);
const sessionSecret = process.env.SESSION_SECRET || (isProd ? '' : 'dev-session-secret-change-me');
const authPayloadSecret = process.env.AUTH_PAYLOAD_SECRET || (isProd ? '' : 'dev-auth-payload-secret-change-me');

if (isProd) {
  const weak = [sessionSecret, authPayloadSecret].some((v) => !v || v.length < 32 || /change-me|dev-|default/i.test(v));
  if (weak) throw new Error('SESSION_SECRET and AUTH_PAYLOAD_SECRET must be set to strong values in production');
}

function normalizeUrl(value, fallback = '') {
  let s = String(value || fallback || '').trim();
  if (!s) return '';
  if (/^(https?:\/\/)+/i.test(s)) s = s.replace(/^(https?:\/\/)+/i, '$1');
  else if (!/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(s)) s = `https://${s}`;
  return s.replace(/\/+$/, '');
}

export const env = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || '',
  appBaseUrl: normalizeUrl(process.env.APP_BASE_URL, 'http://localhost:5173'),
  apiBaseUrl: normalizeUrl(process.env.API_BASE_URL, 'http://localhost:4000'),
  sessionSecret,
  authPayloadSecret,
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri: normalizeUrl(process.env.GOOGLE_REDIRECT_URI, 'http://localhost:4000/api/auth/google/callback'),
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  githubRedirectUri: normalizeUrl(process.env.GITHUB_REDIRECT_URI, 'http://localhost:4000/api/auth/github/callback'),
  nodeEnv,
  isProd,
  trustProxy: process.env.TRUST_PROXY === 'true' ? 1 : false,
  corsOrigins: (process.env.CORS_ORIGINS || process.env.APP_BASE_URL || 'http://localhost:5173')
    .split(',').map((s) => normalizeUrl(s)).filter(Boolean),
  posthogApiKey: process.env.POSTHOG_API_KEY || '',
  posthogApiHost: process.env.POSTHOG_API_HOST || '',
};
