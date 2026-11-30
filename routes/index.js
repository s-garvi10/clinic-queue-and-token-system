const router = require('express').Router();

router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'API is running',
    data: { uptime: Math.round(process.uptime()) },
  });
});

module.exports = router;
