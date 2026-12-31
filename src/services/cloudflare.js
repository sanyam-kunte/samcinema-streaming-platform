const axios = require('axios');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { AppError } = require('../utils/errors');

function isConfigured() {
  return Boolean(config.cloudflare.accountId && config.cloudflare.apiToken);
}

function ensureConfigured() {
  if (!isConfigured()) {
    throw new AppError(
      'Cloudflare Stream is not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.',
      503,
      'CLOUDFLARE_NOT_CONFIGURED'
    );
  }
}

function getClient() {
  ensureConfigured();
  return axios.create({
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/stream`,
    headers: {
      Authorization: `Bearer ${config.cloudflare.apiToken}`,
      'Content-Type': 'application/json',
    },
    timeout: 20000,
  });
}

function mapCloudflareError(err, fallbackMsg, fallbackCode) {
  if (err instanceof AppError) return err;
  const errCode = err.response?.data?.errors?.[0]?.code;
  const msgText = err.response?.data?.messages?.[0]?.message || err.response?.data?.errors?.[0]?.message || '';
  if (err.response?.status === 403 && (errCode === 10002 || /stream not enabled/i.test(msgText))) {
    return new AppError(
      'Cloudflare Stream is not enabled on this Cloudflare account (or the API token lacks Account > Stream permissions). Enable Cloudflare Stream in the Cloudflare Dashboard.',
      503,
      'CLOUDFLARE_STREAM_NOT_ENABLED'
    );
  }
  return new AppError(msgText || fallbackMsg, 502, fallbackCode);
}

async function createDirectUpload({
  maxDurationSeconds = 14400,
  requireSignedUrls = true,
  allowedOrigins,
  meta = {},
} = {}) {
  const client = getClient();
  const payload = {
    maxDurationSeconds: Number(maxDurationSeconds) || 14400,
    requireSignedUrls: Boolean(requireSignedUrls),
    meta,
  };
  if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
    payload.allowedOrigins = allowedOrigins;
  }
  try {
    const { data } = await client.post('/direct_upload', payload);
    if (!data?.success || !data?.result) {
      throw new AppError('Cloudflare direct upload initialization failed', 502, 'CLOUDFLARE_UPLOAD_ERROR');
    }
    return data.result; // { uploadURL, uid }
  } catch (err) {
    throw mapCloudflareError(err, 'Cloudflare direct upload failed', 'CLOUDFLARE_UPLOAD_ERROR');
  }
}

async function getVideo(cfVideoId) {
  const client = getClient();
  try {
    const { data } = await client.get(`/${encodeURIComponent(cfVideoId)}`);
    if (!data?.success || !data?.result) {
      throw new AppError('Cloudflare video lookup failed', 502, 'CLOUDFLARE_VIDEO_ERROR');
    }
    return data.result;
  } catch (err) {
    if (err.response?.status === 404) {
      throw new AppError('Video asset not found on Cloudflare Stream', 404, 'CLOUDFLARE_NOT_FOUND');
    }
    throw mapCloudflareError(err, 'Cloudflare video lookup failed', 'CLOUDFLARE_VIDEO_ERROR');
  }
}

async function deleteVideo(cfVideoId) {
  const client = getClient();
  try {
    const { data } = await client.delete(`/${encodeURIComponent(cfVideoId)}`);
    if (!data?.success) {
      throw new AppError('Cloudflare video deletion failed', 502, 'CLOUDFLARE_DELETE_ERROR');
    }
    return true;
  } catch (err) {
    if (err.response?.status === 404) return true;
    const mapped = mapCloudflareError(err, 'Cloudflare video deletion failed', 'CLOUDFLARE_DELETE_ERROR');
    if (mapped.code === 'CLOUDFLARE_STREAM_NOT_ENABLED') return true;
    throw mapped;
  }
}

function signTokenLocally(cfVideoId, expiresInSec = 3600) {
  const pem = config.cloudflare.signingKeyPem.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: cfVideoId,
    kid: config.cloudflare.signingKeyId,
    exp: now + expiresInSec,
    nbf: now - 30,
    accessRules: [{ type: 'any', action: 'allow' }],
  };
  return jwt.sign(payload, pem, {
    algorithm: 'RS256',
    keyid: config.cloudflare.signingKeyId,
  });
}

async function createSignedToken(cfVideoId, { expiresInSec = 3600, downloadable = false } = {}) {
  if (config.cloudflare.signingKeyId && config.cloudflare.signingKeyPem) {
    return signTokenLocally(cfVideoId, expiresInSec);
  }
  const client = getClient();
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  try {
    const { data } = await client.post(`/${encodeURIComponent(cfVideoId)}/token`, {
      exp,
      downloadable: Boolean(downloadable),
    });
    if (!data?.success || !data?.result?.token) {
      throw new AppError('Failed to generate Cloudflare signed playback token', 502, 'CLOUDFLARE_TOKEN_ERROR');
    }
    return data.result.token;
  } catch (err) {
    throw mapCloudflareError(err, 'Cloudflare token generation failed', 'CLOUDFLARE_TOKEN_ERROR');
  }
}

function buildHlsUrl(cfVideoId, token) {
  const host = config.cloudflare.customerCode
    ? `https://customer-${config.cloudflare.customerCode}.cloudflarestream.com`
    : 'https://videodelivery.net';
  const base = `${host}/${cfVideoId}/manifest/video.m3u8`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

async function getAuthorizedPlayback(asset) {
  if (!asset || !asset.cfVideoId) {
    throw new AppError('Authorized video asset not found', 404, 'VIDEO_ASSET_NOT_FOUND');
  }
  ensureConfigured();
  let token = null;
  if (asset.requireSignedUrls !== false) {
    token = await createSignedToken(asset.cfVideoId, { expiresInSec: 7200, downloadable: false });
  }
  return {
    hlsUrl: buildHlsUrl(asset.cfVideoId, token),
    signed: Boolean(token),
    expiresInSec: token ? 7200 : null,
  };
}

module.exports = {
  isConfigured,
  ensureConfigured,
  createDirectUpload,
  getVideo,
  deleteVideo,
  createSignedToken,
  buildHlsUrl,
  getAuthorizedPlayback,
};
