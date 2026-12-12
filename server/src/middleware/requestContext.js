import { randomUUID } from 'node:crypto';

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,64}$/;

/**
 * Attaches a sanitized correlation `req.requestId` and echoes `X-Request-Id` on responses.
 */
export function requestContext(req, res, next) {
  const incomingId = req.get('x-request-id');
  const requestId =
    incomingId && SAFE_REQUEST_ID_PATTERN.test(incomingId.trim())
      ? incomingId.trim()
      : randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  return next();
}

export default requestContext;
