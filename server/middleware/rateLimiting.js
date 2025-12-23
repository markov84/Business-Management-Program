import rateLimit from 'express-rate-limit';
import slowDown from 'express-slow-down';
import { redis } from '../config/database.js';
import logger from '../utils/logger.js';

// Create custom store using Redis if available
const createRedisStore = () => {
  if (!redis) return undefined;
  
  return {
    incr: async (key) => {
      try {
        const current = await redis.increment(`rate_limit:${key}`, 1);
        if (current === 1) {
          await redis.expire(`rate_limit:${key}`, 60); // 1 minute window
        }
        return current;
      } catch (error) {
        logger.logError('Redis rate limit store error', error);
        return 1; // Fallback to allow request
      }
    },
    decrement: async (key) => {
      try {
        return await redis.increment(`rate_limit:${key}`, -1);
      } catch (error) {
        logger.logError('Redis rate limit decrement error', error);
        return 0;
      }
    },
    resetKey: async (key) => {
      try {
        return await redis.del(`rate_limit:${key}`);
      } catch (error) {
        logger.logError('Redis rate limit reset error', error);
        return false;
      }
    }
  };
};

// Key generator that considers user authentication
const generateKey = (req) => {
  // Prioritize user ID if authenticated, otherwise use IP
  if (req.user && req.user.userId) {
    return `user:${req.user.userId}`;
  }
  
  // Use forwarded IP if behind proxy, otherwise connection IP
  const ip = req.ip || 
             req.connection.remoteAddress || 
             req.socket.remoteAddress ||
             (req.connection.socket ? req.connection.socket.remoteAddress : null);
  
  return `ip:${ip}`;
};

// Custom message handler
const rateLimitMessage = (req, res) => {
  const message = req.user 
    ? 'Твърде много заявки от вашия профил. Моля, опитайте отново по-късно.'
    : 'Твърде много заявки от вашия IP адрес. Моля, опитайте отново по-късно.';
  
  logger.logRequest('Rate limit exceeded', req, {
    ip: req.ip,
    userId: req.user?.userId,
    userAgent: req.get('User-Agent')
  });

  return res.status(429).json({
    success: false,
    error: {
      message,
      code: 'RATE_LIMIT_EXCEEDED',
      statusCode: 429,
      retryAfter: Math.ceil(60) // seconds
    }
  });
};

// Basic rate limiting - applies to all routes
export const basicRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP/user to 100 requests per windowMs
  message: rateLimitMessage,
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  keyGenerator: generateKey,
  store: createRedisStore(),
  skip: (req) => {
    // Skip rate limiting for health checks and admin users
    if (req.path === '/health' || req.path === '/api/v2/health') {
      return true;
    }
    
    if (req.user && req.user.role === 'admin') {
      return true; // Admins bypass basic rate limiting
    }
    
    return false;
  },
  onLimitReached: (req, res, options) => {
    logger.logRequest('Rate limit reached', req, {
      ip: req.ip,
      userId: req.user?.userId,
      limit: options.max,
      window: options.windowMs
    });
  }
});

// Strict rate limiting for authentication routes
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit to 5 login attempts per 15 minutes
  message: rateLimitMessage,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: generateKey,
  store: createRedisStore(),
  skipSuccessfulRequests: true, // Don't count successful requests
  onLimitReached: (req, res, options) => {
    logger.logAuth('Auth rate limit reached', req.ip, {
      userId: req.body?.email || req.body?.username,
      attempts: options.max,
      window: options.windowMs
    });
  }
});

// API rate limiting for general API routes
export const apiRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // Limit to 30 requests per minute
  message: rateLimitMessage,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: generateKey,
  store: createRedisStore(),
  skip: (req) => {
    // More lenient for authenticated users
    if (req.user) {
      return false;
    }
    return false;
  }
});

// Upload rate limiting
export const uploadRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10, // Limit to 10 uploads per minute
  message: (req, res) => {
    return res.status(429).json({
      success: false,
      error: {
        message: 'Твърде много качвания на файлове. Моля, изчакайте малко.',
        code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
        statusCode: 429,
        retryAfter: 60
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: generateKey,
  store: createRedisStore()
});

// Slow down middleware for additional protection
export const slowDownMiddleware = slowDown({
  windowMs: 15 * 60 * 1000, // 15 minutes
  delayAfter: 50, // Allow 50 requests per 15 minutes at full speed
  delayMs: (hits) => hits * 100, // Add 100ms delay per request after delayAfter
  maxDelayMs: 5000, // Max delay of 5 seconds
  keyGenerator: generateKey,
  skip: (req) => {
    // Skip for admins and health checks
    return req.path === '/health' || 
           req.path === '/api/v2/health' || 
           (req.user && req.user.role === 'admin');
  },
  onLimitReached: (req, res, options) => {
    logger.logRequest('Slow down triggered', req, {
      ip: req.ip,
      userId: req.user?.userId,
      delay: options.delayMs,
      hits: options.hits
    });
  }
});

// Advanced rate limiting with different tiers based on user role
export const createTieredRateLimit = (limits) => {
  return rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: (req) => {
      if (req.user) {
        const role = req.user.role;
        return limits[role] || limits.default || 30;
      }
      return limits.anonymous || 10;
    },
    message: rateLimitMessage,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    store: createRedisStore(),
    skip: (req) => {
      return req.user && req.user.role === 'admin'; // Admins bypass tiered limits
    }
  });
};

// Role-specific rate limits
export const customerRateLimit = createTieredRateLimit({
  customer: 60,
  employee: 120,
  manager: 180,
  admin: 999,
  anonymous: 15,
  default: 30
});

// Heavy operation rate limiting (reports, exports, etc.)
export const heavyOperationRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 3, // Only 3 heavy operations per 5 minutes
  message: (req, res) => {
    return res.status(429).json({
      success: false,
      error: {
        message: 'Твърде много тежки операции. Моля, изчакайте 5 минути.',
        code: 'HEAVY_OPERATION_RATE_LIMIT',
        statusCode: 429,
        retryAfter: 300
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: generateKey,
  store: createRedisStore(),
  skip: (req) => req.user && req.user.role === 'admin'
});

// Search rate limiting
export const searchRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // 20 searches per minute
  message: (req, res) => {
    return res.status(429).json({
      success: false,
      error: {
        message: 'Твърде много търсения. Моля, изчакайте малко.',
        code: 'SEARCH_RATE_LIMIT',
        statusCode: 429,
        retryAfter: 60
      }
    });
  },
  keyGenerator: generateKey,
  store: createRedisStore()
});

// IP-based suspicious activity detection
export const suspiciousActivityDetector = (req, res, next) => {
  const ip = req.ip;
  const userAgent = req.get('User-Agent');
  
  // Check for common bot indicators
  if (userAgent && (
    userAgent.includes('bot') ||
    userAgent.includes('crawler') ||
    userAgent.includes('spider') ||
    userAgent.length < 10 ||
    !userAgent.includes('Mozilla')
  )) {
    logger.logRequest('Suspicious user agent detected', req, {
      ip,
      userAgent,
      blocked: false
    });
  }
  
  // Check for rapid sequential requests (potential automated attacks)
  const key = `suspicious:${ip}`;
  
  if (redis) {
    redis.increment(key, 1)
      .then(count => {
        if (count === 1) {
          redis.expire(key, 10); // 10 second window
        } else if (count > 20) { // More than 20 requests in 10 seconds
          logger.logRequest('Suspicious activity detected', req, {
            ip,
            requestCount: count,
            window: '10 seconds'
          });
          
          // Could implement temporary IP blocking here
        }
      })
      .catch(err => {
        logger.logError('Suspicious activity detector error', err);
      });
  }
  
  next();
};

// Rate limit status endpoint
export const getRateLimitStatus = async (req, res) => {
  try {
    const key = generateKey(req);
    
    if (redis) {
      const current = await redis.get(`rate_limit:${key}`) || 0;
      return res.json({
        success: true,
        data: {
          key,
          current: parseInt(current),
          resetTime: Date.now() + (60 * 1000) // Next minute
        }
      });
    }
    
    return res.json({
      success: true,
      data: {
        key,
        message: 'Rate limiting using memory store - status not available'
      }
    });
    
  } catch (error) {
    logger.logError('Rate limit status error', error);
    return res.status(500).json({
      success: false,
      error: {
        message: 'Грешка при проверка на статуса',
        code: 'RATE_LIMIT_STATUS_ERROR'
      }
    });
  }
};

export default {
  basicRateLimit,
  authRateLimit,
  apiRateLimit,
  uploadRateLimit,
  slowDownMiddleware,
  customerRateLimit,
  heavyOperationRateLimit,
  searchRateLimit,
  suspiciousActivityDetector,
  getRateLimitStatus,
  createTieredRateLimit
};