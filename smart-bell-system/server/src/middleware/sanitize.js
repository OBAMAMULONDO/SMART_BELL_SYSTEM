const DANGEROUS = /(^\$|\.)/;

function clean(value) {
  if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) value[i] = clean(value[i]); return value; }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (DANGEROUS.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') { delete value[k]; continue; }
      value[k] = clean(value[k]);
    }
  }
  return value;
}

export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') clean(req.body);
  if (req.query && typeof req.query === 'object') clean(req.query);
  if (req.params && typeof req.params === 'object') clean(req.params);
  next();
}
