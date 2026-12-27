import assert from 'node:assert/strict';

process.env.GOOGLE_CLIENT_ID = 'oauth-state-test-client';
process.env.GOOGLE_CLIENT_SECRET = 'oauth-state-test-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:4000/api/auth/google/callback';

const { createApp } = await import('./index.js');
const app = await createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

try {
  const start = await fetch(`${base}/api/auth/google/start`, { redirect: 'manual' });
  assert.equal(start.status, 302);
  const authorizationUrl = new URL(start.headers.get('location'));
  const state = authorizationUrl.searchParams.get('state');
  assert.match(state, /^[A-Za-z0-9_-]{43}$/);
  const cookie = (start.headers.getSetCookie() || [])
    .map((value) => value.split(';', 1)[0])
    .find((value) => value.startsWith(`sb_oauth_${state}=`));
  assert.equal(cookie, `sb_oauth_${state}=${state}`);

  const missingCookie = await fetch(`${base}/api/auth/google/callback?state=${state}&error=access_denied`, { redirect: 'manual' });
  assert.match(missingCookie.headers.get('location'), /error=invalid_oauth_state/);

  const validCallback = await fetch(`${base}/api/auth/google/callback?state=${state}&error=access_denied`, {
    redirect: 'manual',
    headers: { cookie },
  });
  assert.match(validCallback.headers.get('location'), /error=access_denied/);

  const replay = await fetch(`${base}/api/auth/google/callback?state=${state}&error=access_denied`, {
    redirect: 'manual',
    headers: { cookie },
  });
  assert.match(replay.headers.get('location'), /error=invalid_oauth_state/);
  console.log('oauth-state.test.js: browser binding and one-time state checks passed');
} finally {
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
}
