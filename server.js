const { port } = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
  process.exit(1);
});

const start = async () => {
  await connectDB();
  app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
};

start();
