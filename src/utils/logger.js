function formatLog(level, message, meta) {
  const ts = new Date().toISOString();
  const base = `[${ts}] ${level.toUpperCase()}: ${message}`;
  if (!meta || Object.keys(meta).length === 0) return base;
  return `${base} ${JSON.stringify(meta)}`;
}

const logger = {
  info: (msg, meta) => console.log(formatLog('info', msg, meta)),
  warn: (msg, meta) => console.warn(formatLog('warn', msg, meta)),
  error: (msg, meta) => console.error(formatLog('error', msg, meta)),
};

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    if (req.path.startsWith('/api') || req.path === '/health' || res.statusCode >= 400) {
      logger.info(`${req.method} ${req.originalUrl} ${res.statusCode}`, {
        ms: Number(ms.toFixed(1)),
        ip: req.ip,
      });
    }
  });
  next();
}

module.exports = { logger, requestLogger };
