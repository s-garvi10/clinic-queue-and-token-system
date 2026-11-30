const AppError = require('./AppError');

const allowed = {
  waiting: ['in_consultation', 'skipped', 'cancelled'],
  in_consultation: ['completed'],
  completed: [],
  skipped: [],
  cancelled: [],
};

const assertTransition = (from, to) => {
  if (!allowed[from] || !allowed[from].includes(to)) {
    throw new AppError(`A ${from} token cannot be moved to ${to}`, 400);
  }
};

module.exports = { allowed, assertTransition };
