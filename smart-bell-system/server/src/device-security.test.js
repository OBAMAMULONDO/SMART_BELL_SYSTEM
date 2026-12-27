import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { isPublicAddress, postJsonToEndpoint, resolvePublicEndpoint } from './services/endpointSecurity.js';

assert.equal(isPublicAddress('8.8.8.8'), true);
assert.equal(isPublicAddress('2001:4860:4860::8888'), true);

for (const address of [
  '127.0.0.1',
  '10.0.0.1',
  '169.254.169.254',
  '192.168.1.2',
  '::1',
  'fc00::1',
  'fe80::1',
  '::ffff:127.0.0.1',
]) {
  assert.equal(isPublicAddress(address), false, `${address} must not be public`);
}

for (const url of [
  'http://127.0.0.1/',
  'http://169.254.169.254/latest/meta-data/',
  'http://[::1]/',
  'file:///etc/passwd',
  'http://user:pass@example.com/',
]) {
  await assert.rejects(resolvePublicEndpoint(url), undefined, `${url} must be rejected`);
}

const publicIpTarget = await resolvePublicEndpoint('https://8.8.8.8/path');
assert.equal(publicIpTarget.url.toString(), 'https://8.8.8.8/path');
assert.equal(publicIpTarget.address, '8.8.8.8');

await assert.rejects(resolvePublicEndpoint('http://localhost/'));
await assert.rejects(resolvePublicEndpoint('http://127.1/'));

let requests = 0;
const redirectServer = createServer((req, res) => {
  requests += 1;
  res.writeHead(302, { location: 'http://127.0.0.1/internal' }).end();
});
await new Promise((resolve) => redirectServer.listen(0, '127.0.0.1', resolve));
const target = {
  url: new URL(`http://127.0.0.1:${redirectServer.address().port}/device`),
  address: '127.0.0.1',
  family: 4,
};
const response = await postJsonToEndpoint(target, { 'content-type': 'application/json' }, '{}');
assert.equal(response.status, 302);
assert.equal(requests, 1, 'redirects must not be followed');
redirectServer.closeAllConnections?.();
await new Promise((resolve) => redirectServer.close(resolve));

console.log('device-security.test.js: destination validation checks passed');
