const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const cache = require('../utils/cache');
const { AppError } = require('../utils/errors');

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

function isConfigured() {
  return Boolean(config.google.clientId && config.google.clientSecret);
}

function ensureConfigured() {
  if (!isConfigured()) {
    throw new AppError(
      'Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
      503,
      'GOOGLE_NOT_CONFIGURED'
    );
  }
}

function generateAuthChallenge() {
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { state, nonce, codeVerifier, codeChallenge };
}

function buildAuthorizationUrl({ state, codeChallenge, nonce }) {
  ensureConfigured();
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', config.google.clientId);
  url.searchParams.set('redirect_uri', config.google.callbackUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('access_type', 'online');
  return url.toString();
}

async function exchangeCodeForTokens({ code, codeVerifier }) {
  ensureConfigured();
  const body = new URLSearchParams({
    code,
    client_id: config.google.clientId,
    client_secret: config.google.clientSecret,
    redirect_uri: config.google.callbackUrl,
    grant_type: 'authorization_code',
    code_verifier: codeVerifier,
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id_token) {
    throw new AppError(
      data.error_description || data.error || 'Failed to exchange Google authorization code',
      401,
      'GOOGLE_TOKEN_EXCHANGE_FAILED'
    );
  }
  return data;
}

async function getGoogleJwks(forceRefresh = false) {
  const key = 'google:oauth:jwks';
  if (forceRefresh) cache.del(key);
  return cache.remember(key, 3600_000, async () => {
    const res = await fetch(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new AppError('Unable to fetch Google public signing keys', 502, 'GOOGLE_JWKS_ERROR');
    const data = await res.json();
    if (!Array.isArray(data.keys)) throw new AppError('Invalid Google JWKS payload', 502, 'GOOGLE_JWKS_ERROR');
    return data.keys;
  });
}

async function verifyIdToken(idToken, { expectedNonce } = {}) {
  ensureConfigured();
  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded?.header?.kid;
  if (!kid) throw new AppError('Invalid Google ID token header', 401, 'INVALID_GOOGLE_TOKEN');

  let keys = await getGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === kid);
  if (!jwk) {
    keys = await getGoogleJwks(true);
    jwk = keys.find((k) => k.kid === kid);
  }
  if (!jwk) throw new AppError('Google signing key not found', 401, 'INVALID_GOOGLE_TOKEN');

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  let payload;
  try {
    payload = jwt.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      audience: config.google.clientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
    });
  } catch (err) {
    throw new AppError(`Google ID token verification failed: ${err.message}`, 401, 'INVALID_GOOGLE_TOKEN');
  }

  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new AppError('Google login nonce mismatch', 401, 'GOOGLE_NONCE_MISMATCH');
  }
  if (!payload.sub || !payload.email || payload.email_verified !== true) {
    throw new AppError('Google account must have a verified email address', 403, 'GOOGLE_EMAIL_UNVERIFIED');
  }

  return {
    googleId: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    displayName: payload.name ? String(payload.name).trim() : '',
    avatarUrl: payload.picture ? String(payload.picture) : null,
  };
}

function sanitizeNextPath(nextParam) {
  if (!nextParam || typeof nextParam !== 'string') return 'main.html';
  const raw = nextParam.trim();
  if (!raw || raw.startsWith('//') || raw.includes('\\') || /^[a-z]+:/i.test(raw) || raw.includes('..') || raw.includes('@') || /[\r\n]/.test(raw)) {
    return 'main.html';
  }
  const clean = raw.replace(/^\/+/, '');
  try {
    const parsed = new URL(`/${clean}`, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return 'main.html';
    return `${parsed.pathname.slice(1)}${parsed.search}` || 'main.html';
  } catch {
    return 'main.html';
  }
}

module.exports = {
  isConfigured,
  ensureConfigured,
  generateAuthChallenge,
  buildAuthorizationUrl,
  exchangeCodeForTokens,
  verifyIdToken,
  sanitizeNextPath,
};
