import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { env } from '../config/env.js';

const blockedIpv4 = new BlockList();

for (const subnet of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
]) {
  const [address, prefix] = subnet.split('/');
  blockedIpv4.addSubnet(address, Number(prefix), 'ipv4');
}

const blockedIpv6 = new BlockList();
for (const subnet of [
  ['::', 3],
  ['4000::', 2],
  ['8000::', 1],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
]) {
  blockedIpv6.addSubnet(subnet[0], subnet[1], 'ipv6');
}

function normalizeHostname(hostname) {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
}

function configuredHostname(value) {
  try {
    return normalizeHostname(new URL(value).hostname);
  } catch {
    return '';
  }
}

export function isPublicAddress(address, family = isIP(address)) {
  const type = family === 4 ? 'ipv4' : family === 6 ? 'ipv6' : '';
  const blocked = family === 4 ? blockedIpv4 : blockedIpv6;
  return !!type && isIP(address) === family && !blocked.check(address, type);
}

function lookupWithTimeout(hostname) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Endpoint DNS lookup timed out')), 5000);
    lookup(hostname, { all: true, verbatim: true }).then(
      (addresses) => {
        clearTimeout(timer);
        resolve(addresses);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function resolvePublicEndpoint(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl).trim());
  } catch {
    throw new Error('Invalid endpoint URL');
  }

  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
    throw new Error('Endpoint URL is not allowed');
  }

  const hostname = normalizeHostname(url.hostname);
  const applicationHosts = [env.appBaseUrl, env.apiBaseUrl].map(configuredHostname).filter(Boolean);
  if (applicationHosts.includes(hostname)) {
    throw new Error('Endpoint cannot point to this application');
  }
  const literalFamily = isIP(hostname);
  const addresses = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await lookupWithTimeout(hostname);

  if (!addresses.length || addresses.some(({ address, family }) => !isPublicAddress(address, family))) {
    throw new Error('Endpoint must resolve only to public IP addresses');
  }

  return { url, address: addresses[0].address, family: addresses[0].family };
}

export function postJsonToEndpoint(target, headers, body) {
  const { url, address, family } = target;
  const request = (url.protocol === 'https:' ? httpsRequest : httpRequest);

  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(5000),
      lookup(_hostname, options, callback) {
        if (options?.all) {
          callback(null, [{ address, family }]);
        } else {
          callback(null, address, family);
        }
      },
    }, (res) => {
      res.resume();
      resolve({ status: res.statusCode || 0, ok: !!res.statusCode && res.statusCode >= 200 && res.statusCode < 300 });
    });

    req.on('error', reject);
    req.end(body);
  });
}
