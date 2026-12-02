const AppError = require('../utils/AppError');

/** Validates req[source] against a zod schema and replaces it with the parsed value. */
const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.') || source}: ${i.message}`);
    return next(new AppError(400, details.join('; '), 'VALIDATION_ERROR'));
  }
  if (source === 'query') req.validQuery = result.data;
  else req[source] = result.data;
  return next();
};

module.exports = validate;
