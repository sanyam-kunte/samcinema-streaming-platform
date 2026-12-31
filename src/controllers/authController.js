const crypto = require('crypto');
const bcrypt = require('bcrypt');
const prisma = require('../utils/prisma');
const { signToken } = require('../utils/jwt');
const { AppError } = require('../utils/errors');
const { USER_SELECT } = require('../middleware/auth');
const config = require('../config/env');
const googleAuth = require('../services/googleAuth');

const SALT_ROUNDS = 10;
const OAUTH_STATE_COOKIE = 'samcinema_oauth_state';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

function setAuthCookie(res, user) {
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  res.cookie(config.jwtCookieName, token, cookieOptions());
  return token;
}

function getProviders(req, res) {
  res.json({
    google: {
      enabled: googleAuth.isConfigured(),
      callbackUrl: config.google.callbackUrl,
    },
  });
}

async function register(req, res) {
  const { email, username, password, displayName } = req.body;
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: cleanEmail }, { username: cleanUsername }],
    },
  });
  if (existing) {
    throw new AppError('Email or username is already registered', 409, 'DUPLICATE_USER');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: cleanEmail,
      username: cleanUsername,
      displayName: displayName?.trim() || cleanUsername,
      passwordHash,
      authProvider: 'local',
      role: 'USER',
      preferences: {
        create: {
          favoriteGenres: [],
          language: 'en',
          country: config.watchmode.defaultRegion || 'IN',
          autoplayNext: true,
        },
      },
    },
    select: USER_SELECT,
  });

  setAuthCookie(res, user);
  res.status(201).json({ user });
}

async function login(req, res) {
  const { email, username, login: loginField, password } = req.body;
  const identifier = (loginField || email || username || '').trim();
  if (!identifier) {
    throw new AppError('Email or username is required', 400, 'MISSING_IDENTIFIER');
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier.toLowerCase() }, { username: identifier }],
    },
  });
  if (!user) throw new AppError('Invalid email/username or password', 401, 'INVALID_CREDENTIALS');

  if (!user.passwordHash) {
    throw new AppError(
      'This account uses Google Sign-In. Please click "Continue with Google" below.',
      400,
      'GOOGLE_ACCOUNT_NO_PASSWORD'
    );
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new AppError('Invalid email/username or password', 401, 'INVALID_CREDENTIALS');

  setAuthCookie(res, user);
  res.json({
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      authProvider: user.authProvider,
      displayName: user.displayName,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    },
  });
}

async function generateUniqueUsername(baseCandidate) {
  const sanitized = String(baseCandidate || 'viewer')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 22) || 'viewer';
  const base = sanitized.length >= 3 ? sanitized : `user_${sanitized}`;

  const existing = await prisma.user.findUnique({ where: { username: base } });
  if (!existing) return base;

  for (let i = 0; i < 6; i += 1) {
    const candidate = `${base.slice(0, 24)}_${crypto.randomInt(1000, 9999)}`;
    const taken = await prisma.user.findUnique({ where: { username: candidate } });
    if (!taken) return candidate;
  }
  return `user_${crypto.randomBytes(4).toString('hex')}`;
}

async function upsertGoogleUser({ googleId, email, displayName, avatarUrl }) {
  let user = await prisma.user.findUnique({ where: { googleId } });

  if (!user) {
    const byEmail = await prisma.user.findUnique({ where: { email } });
    if (byEmail) {
      user = await prisma.user.update({
        where: { id: byEmail.id },
        data: {
          googleId,
          authProvider: byEmail.passwordHash ? 'both' : 'google',
          displayName: byEmail.displayName || displayName || byEmail.username,
          avatarUrl: byEmail.avatarUrl || avatarUrl || null,
        },
        select: USER_SELECT,
      });
      return user;
    }

    const prefix = email.split('@')[0] || displayName || 'viewer';
    const username = await generateUniqueUsername(prefix);
    user = await prisma.user.create({
      data: {
        email,
        username,
        displayName: displayName || username,
        avatarUrl: avatarUrl || null,
        googleId,
        passwordHash: null,
        authProvider: 'google',
        role: 'USER',
        preferences: {
          create: {
            favoriteGenres: [],
            language: 'en',
            country: config.watchmode.defaultRegion || 'IN',
            autoplayNext: true,
          },
        },
      },
      select: USER_SELECT,
    });
    return user;
  }

  return prisma.user.update({
    where: { id: user.id },
    data: {
      displayName: user.displayName || displayName || user.username,
      avatarUrl: avatarUrl || user.avatarUrl || null,
    },
    select: USER_SELECT,
  });
}

function googleStart(req, res) {
  const nextPath = googleAuth.sanitizeNextPath(req.query.next);
  if (!googleAuth.isConfigured()) {
    if (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers.accept.includes('text/html')) {
      throw new AppError(
        'Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
        503,
        'GOOGLE_NOT_CONFIGURED'
      );
    }
    return res.redirect(`/sign_in.html?error=google_not_configured&next=${encodeURIComponent(nextPath)}`);
  }

  const { state, nonce, codeVerifier, codeChallenge } = googleAuth.generateAuthChallenge();
  res.cookie(
    OAUTH_STATE_COOKIE,
    JSON.stringify({ state, nonce, codeVerifier, nextPath }),
    {
      httpOnly: true,
      signed: true,
      secure: config.isProd,
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000,
      path: '/',
    }
  );

  const authUrl = googleAuth.buildAuthorizationUrl({ state, codeChallenge, nonce });
  return res.redirect(authUrl);
}

async function googleCallback(req, res) {
  const clearStateOpts = { path: '/', httpOnly: true, signed: true, secure: config.isProd, sameSite: 'lax' };
  const rawCookie = req.signedCookies?.[OAUTH_STATE_COOKIE];
  res.clearCookie(OAUTH_STATE_COOKIE, clearStateOpts);

  if (req.query.error) {
    return res.redirect(`/sign_in.html?error=${encodeURIComponent(String(req.query.error))}`);
  }

  let saved;
  try {
    saved = rawCookie ? JSON.parse(rawCookie) : null;
  } catch {
    saved = null;
  }

  if (!saved || !req.query.code || !req.query.state || req.query.state !== saved.state) {
    return res.redirect('/sign_in.html?error=google_state_invalid');
  }

  try {
    const tokens = await googleAuth.exchangeCodeForTokens({
      code: String(req.query.code),
      codeVerifier: saved.codeVerifier,
    });
    const profile = await googleAuth.verifyIdToken(tokens.id_token, { expectedNonce: saved.nonce });
    const user = await upsertGoogleUser(profile);
    setAuthCookie(res, user);
    return res.redirect(`/${googleAuth.sanitizeNextPath(saved.nextPath)}`);
  } catch (err) {
    return res.redirect(`/sign_in.html?error=${encodeURIComponent(err.code || 'google_auth_failed')}`);
  }
}

async function googleTokenLogin(req, res) {
  const { idToken } = req.body;
  const profile = await googleAuth.verifyIdToken(idToken);
  const user = await upsertGoogleUser(profile);
  setAuthCookie(res, user);
  res.json({ user });
}

function logout(req, res) {
  const opts = { path: '/', httpOnly: true, secure: config.isProd, sameSite: 'lax' };
  res.clearCookie(config.jwtCookieName, opts);
  res.clearCookie('token', opts);
  res.json({ ok: true });
}

async function me(req, res) {
  const [accountMeta, preferences, watchlistCount, favoritesCount, historyCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: req.user.id },
      select: { passwordHash: true, googleId: true, authProvider: true },
    }),
    prisma.userPreference.findUnique({ where: { userId: req.user.id } }),
    prisma.watchlistItem.count({ where: { userId: req.user.id } }),
    prisma.favorite.count({ where: { userId: req.user.id } }),
    prisma.watchHistory.count({ where: { userId: req.user.id } }),
  ]);

  res.json({
    user: {
      ...req.user,
      hasPassword: Boolean(accountMeta?.passwordHash),
      googleLinked: Boolean(accountMeta?.googleId),
      authProvider: accountMeta?.authProvider || req.user.authProvider || 'local',
    },
    preferences: preferences || {
      favoriteGenres: [],
      language: 'en',
      country: config.watchmode.defaultRegion || 'IN',
      autoplayNext: true,
    },
    counts: { watchlist: watchlistCount, favorites: favoritesCount, history: historyCount },
  });
}

async function updateProfile(req, res) {
  const { username, displayName, bio, avatarUrl } = req.body;
  const data = {};

  if (username !== undefined) {
    const clean = username.trim();
    if (clean !== req.user.username) {
      const taken = await prisma.user.findUnique({ where: { username: clean } });
      if (taken) throw new AppError('Username is already taken', 409, 'DUPLICATE_USERNAME');
      data.username = clean;
    }
  }
  if (displayName !== undefined) data.displayName = displayName.trim() || null;
  if (bio !== undefined) data.bio = bio.trim() || null;
  if (avatarUrl !== undefined) data.avatarUrl = avatarUrl.trim() || null;

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data,
    select: USER_SELECT,
  });
  res.json({ user });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const record = await prisma.user.findUnique({ where: { id: req.user.id } });

  if (record.passwordHash) {
    if (!currentPassword) throw new AppError('Current password is required', 400, 'CURRENT_PASSWORD_REQUIRED');
    const valid = await bcrypt.compare(currentPassword, record.passwordHash);
    if (!valid) throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await prisma.user.update({
    where: { id: req.user.id },
    data: {
      passwordHash,
      authProvider: record.googleId ? 'both' : 'local',
    },
  });
  res.json({ ok: true });
}

module.exports = {
  getProviders,
  register,
  login,
  googleStart,
  googleCallback,
  googleTokenLogin,
  logout,
  me,
  updateProfile,
  changePassword,
  upsertGoogleUser,
};
