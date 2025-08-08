const { Pool } = require('pg');
const mongoose = require('mongoose');
const logger = require('../utils/logger');

// PostgreSQL connection
const postgresPool = new Pool({
  connectionString: process.env.POSTGRES_URI,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test PostgreSQL connection
postgresPool.on('connect', () => {
  logger.info('Connected to PostgreSQL database');
});

postgresPool.on('error', (err) => {
  logger.error('Unexpected error on idle client', err);
  process.exit(-1);
});

// MongoDB connection
const connectMongoDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    logger.info('Connected to MongoDB database');
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

// Initialize database connections
const connectDB = async () => {
  try {
    await connectMongoDB();
    logger.info('All database connections established');
  } catch (error) {
    logger.error('Database connection failed:', error);
    process.exit(1);
  }
};

// Graceful shutdown
const closeConnections = async () => {
  try {
    await postgresPool.end();
    await mongoose.connection.close();
    logger.info('Database connections closed');
  } catch (error) {
    logger.error('Error closing database connections:', error);
  }
};

process.on('SIGINT', closeConnections);
process.on('SIGTERM', closeConnections);

module.exports = {
  connectDB,
  postgresPool,
  closeConnections
}; 