const { verifyToken } = require('../utils/jwt');
const prisma = require('../utils/prisma');
const config = require('../config/env');

const USER_SELECT = {
  id: true,
  email: true,
  username: true,
  role: true,
  authProvider: true,
  displayName: true,
  bio: true,
  avatarUrl: true,
  createdAt: true,
};

function extractToken(req) {
  if (req.cookies) {
    if (req.cookies[config.jwtCookieName]) return req.cookies[config.jwtCookieName];
    if (req.cookies.token) return req.cookies.token;
  }
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

async function resolveUser(req) {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.id }, select: USER_SELECT });
    return user || null;
  } catch {
    return null;
  }
}

async function optionalAuth(req, res, next) {
  req.user = await resolveUser(req);
  next();
}

async function authRequired(req, res, next) {
  const user = await resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
  req.user = user;
  next();
}

function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Administrator access required', code: 'FORBIDDEN' });
  }
  next();
}

module.exports = { authRequired, optionalAuth, adminRequired, USER_SELECT };
