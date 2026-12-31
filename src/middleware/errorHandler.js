const { logger } = require('../utils/logger');
const config = require('../config/env');

function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body';
  } else if (err.code === 'P2002') {
    status = 409;
    code = 'CONFLICT';
    message = 'Record already exists';
  } else if (err.code === 'P2025') {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Record not found';
  } else if (err.code === 'P2003') {
    status = 400;
    code = 'FOREIGN_KEY_ERROR';
    message = 'Referenced record does not exist';
  }

  if (status >= 500) {
    if (String(code).endsWith('NOT_CONFIGURED')) {
      logger.warn(message, { path: req.originalUrl, code });
    } else {
      logger.error(message, { path: req.originalUrl, method: req.method, stack: err.stack });
    }
    if (config.isProd) message = 'Internal server error';
  }

  const payload = { error: message, code };
  if (details) payload.details = details;
  res.status(status).json(payload);
}

module.exports = errorHandler;
