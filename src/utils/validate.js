const { AppError } = require('./errors');

function parseSection(schema, data, label) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = (result.error.issues || []).map((i) => ({
      path: `${label}${i.path && i.path.length ? `.${i.path.join('.')}` : ''}`,
      message: i.message,
    }));
    throw new AppError(issues[0]?.message || `Invalid ${label}`, 400, 'VALIDATION_ERROR', issues);
  }
  return result.data;
}

function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (params) req.params = parseSection(params, req.params, 'params');
      if (query) req.query = parseSection(query, req.query, 'query');
      if (body) req.body = parseSection(body, req.body || {}, 'body');
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { validate };
