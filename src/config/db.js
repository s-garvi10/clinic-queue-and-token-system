const mongoose = require('mongoose');

/**
 * Connect to MongoDB using Mongoose.
 * @param {string} [uri] - Optional MongoDB connection URI (defaults to process.env.MONGO_URI).
 * @returns {Promise<typeof mongoose>}
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }
  const conn = await mongoose.connect(uri);
  return conn;
}

module.exports = { connectDB };
