const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');
const config = require('./config/env');
const prisma = require('./utils/prisma');
const cache = require('./utils/cache');
const { logger, requestLogger } = require('./utils/logger');
const tmdb = require('./services/tmdb');
const watchmode = require('./services/watchmode');
const cf = require('./services/cloudflare');
const errorHandler = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  const rootDir = path.join(__dirname, '..');

  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://image.tmdb.org',
          'https://api.themoviedb.org',
          'https://*.watchmode.com',
          'https://cdn.watchmode.com',
          'https://*.cloudflarestream.com',
          'https://videodelivery.net',
          'https://*.googleusercontent.com',
        ],
        mediaSrc: ["'self'", 'blob:', 'https://*.cloudflarestream.com', 'https://videodelivery.net'],
        connectSrc: ["'self'", 'https://*.cloudflarestream.com', 'https://videodelivery.net', 'https://upload.videodelivery.net'],
        frameSrc: ["'self'", 'https://www.youtube.com', 'https://www.youtube-nocookie.com'],
        workerSrc: ["'self'", 'blob:'],
        fontSrc: ["'self'", 'data:'],
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false,
  }));

  app.use(cors({ origin: config.frontendUrl, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser(config.cookieSecret));
  app.use(requestLogger);

  const apiLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.', code: 'RATE_LIMITED' },
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts, please wait and retry.', code: 'AUTH_RATE_LIMITED' },
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);

  // Entry page & clean aliases
  app.get('/', (req, res) => res.sendFile(path.join(rootDir, 'main.html')));
  app.get('/register.html', (req, res) => res.sendFile(path.join(rootDir, 'create new acount.html')));

  // Static frontend assets served from same origin
  app.use(express.static(rootDir, {
    dotfiles: 'ignore',
    index: false,
  }));

  app.get('/health', async (req, res) => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      integrations: {
        tmdb: tmdb.isConfigured(),
        watchmode: watchmode.isConfigured(),
        cloudflare: cf.isConfigured(),
      },
      cache: cache.stats(),
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // API routes
  app.use(require('./routes/movies'));
  app.use(require('./routes/tvshows'));
  app.use(require('./routes/search'));
  app.use(require('./routes/trailers'));
  app.use(require('./routes/watchmode'));
  app.use(require('./routes/auth'));
  app.use(require('./routes/watchlist'));
  app.use(require('./routes/favorites'));
  app.use(require('./routes/history'));
  app.use(require('./routes/progress'));
  app.use(require('./routes/preferences'));
  app.use(require('./routes/cloudflare'));
  app.use(require('./routes/admin'));
  app.use(require('./routes/featured'));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(config.port, () => {
    logger.info(`SamCinema OTT server running on http://localhost:${config.port}`);
    logger.info('Integration status', {
      tmdb: tmdb.isConfigured(),
      watchmode: watchmode.isConfigured(),
      cloudflare: cf.isConfigured(),
    });
  });
}

module.exports = { createApp };
