const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const clinicConfig = require('./config/clinic');
const authRoutes = require('./routes/authRoutes');
const tokenRoutes = require('./routes/tokenRoutes');
const prescriptionRoutes = require('./routes/prescriptionRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const clinicRoutes = require('./routes/clinicRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const frontendDist = path.join(__dirname, '../frontend/dist');

// Security, CORS, body parsing, and request logging middleware chain
app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(express.static(frontendDist));
app.use(express.static(path.join(__dirname, '../public')));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Health check & single-clinic info endpoints
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: `${clinicConfig.name} API is running`,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/clinic', (req, res) => {
  res.status(200).json({
    success: true,
    data: clinicConfig,
  });
});

// Mount feature routes
app.use('/api/auth', authRoutes);
app.use('/api/tokens', tokenRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/clinics', clinicRoutes);

if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(frontendDist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
}

// 404 and global error handlers
app.use(notFound);
app.use(errorHandler);

module.exports = app;
