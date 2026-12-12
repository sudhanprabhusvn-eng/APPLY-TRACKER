const VALID_SAME_SITE = new Set(['lax', 'strict', 'none']);

/**
 * Parses a URL/origin string into a normalized HTTP/HTTPS origin (`scheme://host[:port]`).
 * Returns null for missing values, malformed URLs, non-HTTP(S) protocols, or opaque `'null'`.
 * @param {string} value
 * @returns {string | null}
 */
export function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin && parsed.origin !== 'null' ? parsed.origin : null;
  } catch {
    return null;
  }
}

/**
 * Parses comma-separated CLIENT_URL values into unique normalized origins.
 * Falls back to http://localhost:5173 in non-production environments when unset.
 * @param {string} [rawClientUrl]
 * @returns {string[]}
 */
export function getAllowedClientOrigins(
  rawClientUrl = process.env.CLIENT_URL,
  nodeEnv = process.env.NODE_ENV
) {
  const raw = typeof rawClientUrl === 'string' ? rawClientUrl.trim() : '';
  if (!raw) {
    return nodeEnv === 'production' ? [] : ['http://localhost:5173'];
  }

  const origins = raw
    .split(',')
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);

  return [...new Set(origins)];
}

/**
 * Resolves Express `trust proxy` configuration safely without blindly trusting proxy headers.
 * @param {string} [rawValue]
 * @returns {boolean | number | string}
 */
export function resolveTrustProxySetting(rawValue = process.env.TRUST_PROXY) {
  if (!rawValue) return false;
  const normalized = String(rawValue).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  if (/^\d+$/.test(normalized)) return Number(normalized);
  if (normalized === 'loopback') return 'loopback';
  return false;
}

/**
 * Resolves cookie SameSite attribute (`lax` default, or `strict` / `none` for cross-origin HTTPS).
 * @param {string} [rawSameSite]
 * @returns {'lax' | 'strict' | 'none'}
 */
export function getCookieSameSiteSetting(rawSameSite = process.env.COOKIE_SAMESITE) {
  const normalized =
    typeof rawSameSite === 'string' ? rawSameSite.trim().toLowerCase() : 'lax';
  if (!normalized) return 'lax';
  if (VALID_SAME_SITE.has(normalized)) {
    return normalized;
  }
  return 'lax';
}

/**
 * Validates mandatory production and security-sensitive environment settings.
 * Returns `{ errors, warnings }` without ever exposing secret values.
 */
export function validateRuntimeEnvironment(env = process.env) {
  const errors = [];
  const warnings = [];
  const isProd = env.NODE_ENV === 'production';

  const jwtSecret = env.JWT_SECRET?.trim() || '';
  const mongoUri = env.MONGODB_URI?.trim() || '';
  const rawSameSite = env.COOKIE_SAMESITE?.trim()?.toLowerCase() || '';
  const origins = getAllowedClientOrigins(env.CLIENT_URL, env.NODE_ENV);

  if (rawSameSite && !VALID_SAME_SITE.has(rawSameSite)) {
    errors.push('COOKIE_SAMESITE must be one of: lax, strict, none.');
  }

  if (rawSameSite === 'none' && !isProd) {
    warnings.push(
      'COOKIE_SAMESITE=none forces Secure cookies; ensure HTTPS is used or browsers may reject cookies on plain HTTP.'
    );
  }

  if (isProd) {
    if (!jwtSecret) {
      errors.push('JWT_SECRET is required in production mode.');
    } else if (jwtSecret.length < 32) {
      errors.push('JWT_SECRET must be at least 32 characters in production mode.');
    }

    if (!mongoUri) {
      errors.push('MONGODB_URI is required in production mode.');
    }

    if (origins.length === 0) {
      errors.push(
        'CLIENT_URL must contain at least one valid http/https origin in production mode.'
      );
    }
  } else {
    if (!jwtSecret) {
      warnings.push(
        'JWT_SECRET is not set. Authentication token issuance and verification will fail until configured.'
      );
    }
    if (!mongoUri) {
      warnings.push(
        'MONGODB_URI is not set. Starting server without MongoDB; /api/health remains active while database-backed routes return 503.'
      );
    }
  }

  return { errors, warnings };
}
