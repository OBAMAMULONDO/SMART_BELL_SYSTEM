export function sendApiError(res, e, fallback = 'Request could not be completed.') {
  const status = Number(e?.status || e?.statusCode || 400);
  const safeStatus = status >= 400 && status < 600 ? status : 400;
  // Only expose explicit operational messages that don't look like internals.
  const msg = String(e?.publicMessage || e?.expose ? e.message : (safeStatus < 500 ? e?.message : fallback) || fallback);
  const safe = /[A-Za-z0-9 .,'()\-:\/]{1,180}/.test(msg) && !/(\/home\/|stack|mongodb|mongoose|E11000|at\s+\w|node_modules)/i.test(msg)
    ? msg
    : (safeStatus < 500 ? 'Invalid request.' : fallback);
  return res.status(safeStatus).json({ error: safe });
}
