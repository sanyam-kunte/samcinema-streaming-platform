const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

function cleanCredential(val) {
  if (!val) return null;
  const trimmed = String(val).trim().replace(/^"|"$/g, '');
  if (!trimmed) return null;
  if (/^(your_|change-me|REPLACE_WITH)/i.test(trimmed)) return null;
  return trimmed;
}

const jwtSecret = process.env.JWT_SECRET ? String(process.env.JWT_SECRET).trim() : '';
if (!jwtSecret || /^(change-me|REPLACE_WITH)/i.test(jwtSecret)) {
  throw new Error('JWT_SECRET must be set to a strong non-placeholder secret in .env');
}

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.DATABASE_URL,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5000',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtCookieName: process.env.JWT_COOKIE_NAME || 'samcinema_token',
  cookieSecret: cleanCredential(process.env.COOKIE_SECRET) || jwtSecret,
  tmdb: {
    apiKey: cleanCredential(process.env.TMDB_API_KEY),
    accessToken: cleanCredential(process.env.TMDB_ACCESS_TOKEN),
    baseUrl: process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3',
    imageBaseUrl: process.env.TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p',
  },
  watchmode: {
    apiKey: cleanCredential(process.env.WATCHMODE_API_KEY),
    baseUrl: process.env.WATCHMODE_BASE_URL || 'https://api.watchmode.com/v1',
    defaultRegion: (process.env.WATCHMODE_REGION || 'IN').toUpperCase(),
  },
  cloudflare: {
    accountId: cleanCredential(process.env.CLOUDFLARE_ACCOUNT_ID),
    apiToken: cleanCredential(process.env.CLOUDFLARE_API_TOKEN),
    customerCode: cleanCredential(process.env.CLOUDFLARE_CUSTOMER_CODE || process.env.CLOUDFLARE_STREAM_CUSTOMER),
    signingKeyId: cleanCredential(process.env.CLOUDFLARE_SIGNING_KEY_ID),
    signingKeyPem: cleanCredential(process.env.CLOUDFLARE_SIGNING_KEY_PEM),
  },
  google: {
    clientId: cleanCredential(process.env.GOOGLE_CLIENT_ID),
    clientSecret: cleanCredential(process.env.GOOGLE_CLIENT_SECRET),
    callbackUrl:
      cleanCredential(process.env.GOOGLE_CALLBACK_URL) ||
      `${process.env.FRONTEND_URL || 'http://localhost:5000'}/api/auth/google/callback`,
  },
  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 900000,
    max: Number(process.env.RATE_LIMIT_MAX) || 300,
  },
};

module.exports = config;
