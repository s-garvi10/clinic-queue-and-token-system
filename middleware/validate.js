const AppError = require('../utils/AppError');

const checkField = (field, value, rule) => {
  if (rule.type === 'string' && typeof value !== 'string') return `${field} must be a string`;
  if (rule.type === 'number' && typeof value !== 'number') return `${field} must be a number`;
  if (rule.type === 'array' && !Array.isArray(value)) return `${field} must be an array`;

  if (rule.minLength !== undefined && value.length < rule.minLength) {
    return `${field} must have at least ${rule.minLength} ${rule.type === 'array' ? 'item(s)' : 'characters'}`;
  }
  if (rule.min !== undefined && value < rule.min) return `${field} must be at least ${rule.min}`;
  if (rule.enum && !rule.enum.includes(value)) return `${field} must be one of: ${rule.enum.join(', ')}`;
  if (rule.pattern && !rule.pattern.test(value)) return rule.message || `${field} is not valid`;
  if (rule.custom) return rule.custom(value);

  return null;
};

module.exports =
  (rules, source = 'body') =>
  (req, res, next) => {
    const data = req[source] || {};
    const errors = [];

    for (const [field, rule] of Object.entries(rules)) {
      const value = data[field];
      const empty = value === undefined || value === null || value === '';

      if (empty) {
        if (rule.required) errors.push(`${field} is required`);
        continue;
      }

      const problem = checkField(field, value, rule);
      if (problem) errors.push(problem);
    }

    if (errors.length) {
      return next(new AppError('Validation failed', 400, errors));
    }
    next();
  };
