// JWT Token Management System
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

class TokenService {
  constructor() {
    this.accessTokenSecret = process.env.JWT_ACCESS_SECRET || 'your-access-token-secret';
    this.refreshTokenSecret = process.env.JWT_REFRESH_SECRET || 'your-refresh-token-secret';
    this.accessTokenExpiry = '15m'; // 15 минути
    this.refreshTokenExpiry = '7d'; // 7 дни
    
    // В памет съхранение за refresh токени (в продукция използвайте Redis)
    this.refreshTokens = new Map();
    this.blacklistedTokens = new Set();
  }

  // Генериране на access token
  generateAccessToken(payload) {
    return jwt.sign(payload, this.accessTokenSecret, {
      expiresIn: this.accessTokenExpiry,
      issuer: 'lighting-store-management',
      audience: 'lighting-store-users'
    });
  }

  // Генериране на refresh token
  generateRefreshToken(userId) {
    const payload = {
      userId: userId,
      tokenId: crypto.randomBytes(16).toString('hex'),
      type: 'refresh'
    };
    
    const token = jwt.sign(payload, this.refreshTokenSecret, {
      expiresIn: this.refreshTokenExpiry,
      issuer: 'lighting-store-management',
      audience: 'lighting-store-users'
    });

    // Запазваме refresh токена в паметта
    this.refreshTokens.set(payload.tokenId, {
      userId: userId,
      token: token,
      createdAt: new Date(),
      lastUsed: new Date(),
      userAgent: null, // Ще се попълва при използване
      ipAddress: null  // Ще се попълва при използване
    });

    return token;
  }

  // Генериране на двойка токени
  generateTokenPair(userPayload) {
    const accessToken = this.generateAccessToken(userPayload);
    const refreshToken = this.generateRefreshToken(userPayload.userId);
    
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresIn: 15 * 60, // 15 минути в секунди
      refreshTokenExpiresIn: 7 * 24 * 60 * 60 // 7 дни в секунди
    };
  }

  // Верифициране на access token
  verifyAccessToken(token) {
    try {
      // Проверка дали токенът е в черния списък
      if (this.blacklistedTokens.has(token)) {
        throw new Error('Token is blacklisted');
      }

      const decoded = jwt.verify(token, this.accessTokenSecret);
      return {
        valid: true,
        decoded: decoded,
        expired: false
      };
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return {
          valid: false,
          decoded: null,
          expired: true,
          error: 'Token expired'
        };
      } else if (error.name === 'JsonWebTokenError') {
        return {
          valid: false,
          decoded: null,
          expired: false,
          error: 'Invalid token'
        };
      } else {
        return {
          valid: false,
          decoded: null,
          expired: false,
          error: error.message
        };
      }
    }
  }

  // Верифициране на refresh token
  verifyRefreshToken(token) {
    try {
      const decoded = jwt.verify(token, this.refreshTokenSecret);
      
      // Проверяваме дали токенът съществува в нашия store
      const storedToken = this.refreshTokens.get(decoded.tokenId);
      
      if (!storedToken) {
        throw new Error('Refresh token not found');
      }

      if (storedToken.token !== token) {
        throw new Error('Invalid refresh token');
      }

      return {
        valid: true,
        decoded: decoded,
        stored: storedToken
      };
    } catch (error) {
      return {
        valid: false,
        decoded: null,
        error: error.message
      };
    }
  }

  // Рефрешване на токени
  refreshTokens(refreshToken, userAgent = null, ipAddress = null) {
    const verification = this.verifyRefreshToken(refreshToken);
    
    if (!verification.valid) {
      return {
        success: false,
        message: 'Invalid refresh token',
        error: verification.error
      };
    }

    const { decoded, stored } = verification;

    // Актуализираме информацията за последното използване
    stored.lastUsed = new Date();
    stored.userAgent = userAgent;
    stored.ipAddress = ipAddress;

    // Генерираме нови токени
    const userPayload = {
      userId: decoded.userId,
      // Тук можете да добавите допълнителни данни за потребителя
    };

    const newTokens = this.generateTokenPair(userPayload);

    // Премахваме старият refresh token
    this.refreshTokens.delete(decoded.tokenId);

    return {
      success: true,
      tokens: newTokens
    };
  }

  // Добавяне на токен в черния списък
  blacklistToken(token) {
    this.blacklistedTokens.add(token);
    
    // Автоматично почистване на изтекли токени от черния списък (опционално)
    setTimeout(() => {
      this.blacklistedTokens.delete(token);
    }, 15 * 60 * 1000); // 15 минути
  }

  // Отзовавоне на refresh token
  revokeRefreshToken(tokenId) {
    if (this.refreshTokens.has(tokenId)) {
      this.refreshTokens.delete(tokenId);
      return true;
    }
    return false;
  }

  // Отзовавоне на всички refresh токени за даден потребител
  revokeAllUserTokens(userId) {
    let revokedCount = 0;
    
    for (const [tokenId, tokenData] of this.refreshTokens.entries()) {
      if (tokenData.userId === userId) {
        this.refreshTokens.delete(tokenId);
        revokedCount++;
      }
    }
    
    return revokedCount;
  }

  // Получаване на активни сесии за потребител
  getUserActiveSessions(userId) {
    const sessions = [];
    
    for (const [tokenId, tokenData] of this.refreshTokens.entries()) {
      if (tokenData.userId === userId) {
        sessions.push({
          tokenId: tokenId,
          createdAt: tokenData.createdAt,
          lastUsed: tokenData.lastUsed,
          userAgent: tokenData.userAgent,
          ipAddress: tokenData.ipAddress,
          isCurrentSession: false // Ще се определи от middleware
        });
      }
    }
    
    return sessions.sort((a, b) => b.lastUsed - a.lastUsed);
  }

  // Почистване на изтекли refresh токени
  cleanupExpiredTokens() {
    let cleanedCount = 0;
    const now = new Date();
    
    for (const [tokenId, tokenData] of this.refreshTokens.entries()) {
      try {
        jwt.verify(tokenData.token, this.refreshTokenSecret);
      } catch (error) {
        if (error.name === 'TokenExpiredError') {
          this.refreshTokens.delete(tokenId);
          cleanedCount++;
        }
      }
    }
    
    // Почистване на blacklist-а
    this.blacklistedTokens.clear(); // Simplified cleanup
    
    return cleanedCount;
  }

  // Статистики за токените
  getTokenStatistics() {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    
    let activeTokens = 0;
    let tokensLast24h = 0;
    const userCounts = new Map();
    
    for (const [tokenId, tokenData] of this.refreshTokens.entries()) {
      activeTokens++;
      
      if (tokenData.lastUsed >= last24Hours) {
        tokensLast24h++;
      }
      
      const userId = tokenData.userId;
      userCounts.set(userId, (userCounts.get(userId) || 0) + 1);
    }
    
    return {
      activeRefreshTokens: activeTokens,
      blacklistedTokens: this.blacklistedTokens.size,
      activeUsersLast24h: tokensLast24h,
      uniqueActiveUsers: userCounts.size,
      averageSessionsPerUser: userCounts.size > 0 ? activeTokens / userCounts.size : 0
    };
  }

  // Създаване на middleware за проверка на токени
  createAuthMiddleware() {
    return (req, res, next) => {
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          success: false,
          message: 'Access token required',
          code: 'NO_TOKEN'
        });
      }

      const token = authHeader.substring(7);
      const verification = this.verifyAccessToken(token);

      if (!verification.valid) {
        return res.status(401).json({
          success: false,
          message: verification.expired ? 'Token expired' : 'Invalid token',
          code: verification.expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
          error: verification.error
        });
      }

      req.user = verification.decoded;
      req.token = token;
      next();
    };
  }

  // Опционален middleware за проверка на роли
  createRoleMiddleware(requiredRoles = []) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      if (requiredRoles.length > 0) {
        const userRoles = req.user.roles || [];
        const hasRequiredRole = requiredRoles.some(role => userRoles.includes(role));
        
        if (!hasRequiredRole) {
          return res.status(403).json({
            success: false,
            message: 'Insufficient permissions'
          });
        }
      }

      next();
    };
  }
}

export default new TokenService();