import mongoose from 'mongoose';
import { createClient } from 'redis';
import logger from '../utils/logger.js';

let redisClient = null;

// Enhanced MongoDB connection with advanced options
export const connectDB = async () => {
  try {
    const options = {
      // Connection settings
      maxPoolSize: 10, // Maximum number of connections
      serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
      socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
      bufferMaxEntries: 0, // Disable mongoose buffering
      bufferCommands: false, // Disable mongoose buffering
      
      // Replica set settings
      family: 4, // Use IPv4, skip trying IPv6
      
      // Authentication (if needed)
      // authSource: 'admin',
      
      // SSL/TLS settings for production
      ...(process.env.NODE_ENV === 'production' && {
        ssl: true,
        sslValidate: true,
      }),
    };

    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI, options);
    
    logger.info('✅ MongoDB connected successfully', {
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name,
    });

    // Connection event listeners
    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected. Attempting to reconnect...');
    });

    mongoose.connection.on('reconnected', () => {
      logger.info('MongoDB reconnected');
    });

    // Enable mongoose debugging in development
    if (process.env.NODE_ENV === 'development') {
      mongoose.set('debug', (collectionName, method, query, doc) => {
        logger.debug('Mongoose Debug', {
          collection: collectionName,
          method,
          query: JSON.stringify(query),
          doc: doc ? JSON.stringify(doc) : undefined,
        });
      });
    }

    // Create indexes for better performance
    await createIndexes();

  } catch (error) {
    logger.error('MongoDB connection failed:', error);
    process.exit(1);
  }
};

// Enhanced Redis connection with clustering support
export const connectRedis = async () => {
  if (!process.env.REDIS_URL && !process.env.REDIS_HOST) {
    logger.warn('Redis configuration not found, skipping Redis connection');
    return null;
  }

  try {
    const redisConfig = {
      url: process.env.REDIS_URL,
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD,
      db: parseInt(process.env.REDIS_DB) || 0,
      
      // Connection options
      connectTimeout: 10000,
      lazyConnect: true,
      maxRetriesPerRequest: 3,
      retryDelayOnFailover: 100,
      enableReadyCheck: false,
      maxRetriesPerRequest: null,
      
      // Connection pool settings
      family: 4,
      keepAlive: true,
      
      // TLS for production
      ...(process.env.NODE_ENV === 'production' && 
          process.env.REDIS_TLS === 'true' && {
        tls: {
          checkServerIdentity: () => undefined,
        },
      }),
    };

    redisClient = createClient(redisConfig);

    // Error handling
    redisClient.on('error', (err) => {
      logger.error('Redis Client Error:', err);
    });

    redisClient.on('connect', () => {
      logger.info('Redis client connecting...');
    });

    redisClient.on('ready', () => {
      logger.info('✅ Redis connected successfully', {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        db: process.env.REDIS_DB || 0,
      });
    });

    redisClient.on('end', () => {
      logger.warn('Redis connection ended');
    });

    redisClient.on('reconnecting', () => {
      logger.info('Redis client reconnecting...');
    });

    // Connect to Redis
    await redisClient.connect();

    // Test the connection
    await redisClient.ping();
    
    return redisClient;
  } catch (error) {
    logger.error('Redis connection failed:', error);
    return null;
  }
};

// Create database indexes for optimal performance
const createIndexes = async () => {
  try {
    const db = mongoose.connection.db;
    
    // User indexes
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    await db.collection('users').createIndex({ username: 1 }, { unique: true });
    await db.collection('users').createIndex({ role: 1 });
    await db.collection('users').createIndex({ storeId: 1 });
    await db.collection('users').createIndex({ isActive: 1 });
    
    // Product indexes
    await db.collection('products').createIndex({ sku: 1 }, { unique: true });
    await db.collection('products').createIndex({ name: 'text', description: 'text', tags: 'text' });
    await db.collection('products').createIndex({ category: 1 });
    await db.collection('products').createIndex({ brand: 1 });
    await db.collection('products').createIndex({ 'price.retail': 1 });
    await db.collection('products').createIndex({ isActive: 1 });
    await db.collection('products').createIndex({ totalSold: -1 });
    await db.collection('products').createIndex({ averageRating: -1 });
    
    // Store indexes
    await db.collection('stores').createIndex({ 'address.city': 1 });
    await db.collection('stores').createIndex({ manager: 1 });
    await db.collection('stores').createIndex({ isActive: 1 });
    await db.collection('stores').createIndex({ 'inventory.product': 1 });
    
    // Customer indexes
    try {
      await db.collection('customers').dropIndex('email_1');
    } catch (error) {
      if (error.codeName !== 'IndexNotFound') {
        logger.warn('Unable to drop legacy customer email index', { error: error.message });
      }
    }
    await db.collection('customers').createIndex(
      { email: 1 },
      {
        unique: true,
        sparse: true,
        partialFilterExpression: { email: { $exists: true, $ne: null } }
      }
    );
    await db.collection('customers').createIndex({ phone: 1 });
    await db.collection('customers').createIndex({ 'address.city': 1 });
    await db.collection('customers').createIndex({ customerType: 1 });
    await db.collection('customers').createIndex({ 'loyaltyProgram.tier': 1 });
    await db.collection('customers').createIndex({ totalSpent: -1 });
    await db.collection('customers').createIndex({ lastOrderDate: -1 });
    await db.collection('customers').createIndex({ registrationStore: 1 });
    
    // Order indexes
    await db.collection('orders').createIndex({ orderNumber: 1 }, { unique: true });
    await db.collection('orders').createIndex({ customer: 1 });
    await db.collection('orders').createIndex({ store: 1 });
    await db.collection('orders').createIndex({ status: 1 });
    await db.collection('orders').createIndex({ paymentStatus: 1 });
    await db.collection('orders').createIndex({ createdAt: -1 });
    await db.collection('orders').createIndex({ 'deliveryInfo.scheduledDate': 1 });
    await db.collection('orders').createIndex({ 'items.product': 1 });
    
    // Compound indexes for complex queries
    await db.collection('orders').createIndex({ store: 1, status: 1, createdAt: -1 });
    await db.collection('orders').createIndex({ customer: 1, createdAt: -1 });
    await db.collection('products').createIndex({ category: 1, isActive: 1 });
    await db.collection('customers').createIndex({ registrationStore: 1, isActive: 1 });
    
    logger.info('✅ Database indexes created successfully');
  } catch (error) {
    logger.error('Error creating database indexes:', error);
  }
};

// Redis utility functions
export const redis = {
  get: async (key) => {
    if (!redisClient) return null;
    try {
      return await redisClient.get(key);
    } catch (error) {
      logger.error('Redis GET error:', error);
      return null;
    }
  },

  set: async (key, value, expirationInSeconds = 3600) => {
    if (!redisClient) return false;
    try {
      await redisClient.setEx(key, expirationInSeconds, JSON.stringify(value));
      return true;
    } catch (error) {
      logger.error('Redis SET error:', error);
      return false;
    }
  },

  del: async (key) => {
    if (!redisClient) return false;
    try {
      await redisClient.del(key);
      return true;
    } catch (error) {
      logger.error('Redis DEL error:', error);
      return false;
    }
  },

  exists: async (key) => {
    if (!redisClient) return false;
    try {
      return await redisClient.exists(key);
    } catch (error) {
      logger.error('Redis EXISTS error:', error);
      return false;
    }
  },

  increment: async (key, value = 1) => {
    if (!redisClient) return null;
    try {
      return await redisClient.incrBy(key, value);
    } catch (error) {
      logger.error('Redis INCREMENT error:', error);
      return null;
    }
  },

  expire: async (key, seconds) => {
    if (!redisClient) return false;
    try {
      await redisClient.expire(key, seconds);
      return true;
    } catch (error) {
      logger.error('Redis EXPIRE error:', error);
      return false;
    }
  },

  // Cache utilities
  cache: {
    get: async (key) => {
      const cached = await redis.get(`cache:${key}`);
      return cached ? JSON.parse(cached) : null;
    },

    set: async (key, value, ttl = 3600) => {
      return await redis.set(`cache:${key}`, value, ttl);
    },

    invalidate: async (pattern) => {
      if (!redisClient) return false;
      try {
        const keys = await redisClient.keys(`cache:${pattern}*`);
        if (keys.length > 0) {
          await redisClient.del(keys);
        }
        return true;
      } catch (error) {
        logger.error('Redis cache invalidation error:', error);
        return false;
      }
    }
  },

  // Session utilities
  session: {
    get: async (sessionId) => {
      const session = await redis.get(`session:${sessionId}`);
      return session ? JSON.parse(session) : null;
    },

    set: async (sessionId, sessionData, ttl = 86400) => { // 24 hours default
      return await redis.set(`session:${sessionId}`, sessionData, ttl);
    },

    destroy: async (sessionId) => {
      return await redis.del(`session:${sessionId}`);
    }
  }
};

// Graceful shutdown
export const closeConnections = async () => {
  try {
    await mongoose.connection.close();
    logger.info('MongoDB connection closed');
    
    if (redisClient) {
      await redisClient.quit();
      logger.info('Redis connection closed');
    }
  } catch (error) {
    logger.error('Error closing database connections:', error);
  }
};

export default { connectDB, connectRedis, redis, closeConnections };