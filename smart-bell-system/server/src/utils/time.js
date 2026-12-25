export function isHHMM(v) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(v || ''));
}

export function sortTimes(times) {
  return [...times].sort();
}
