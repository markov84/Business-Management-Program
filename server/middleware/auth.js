import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Protect routes
const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from the token
      req.user = await User.findById(decoded.id).select('-password').populate('storeId', 'name address');

      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Потребителят не е намерен'
        });
      }

      if (!req.user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'Профилът е деактивиран'
        });
      }

      next();
    } catch (error) {
      console.error('Token verification error:', error);
      return res.status(401).json({
        success: false,
        message: 'Не сте оторизирани да достъпите този ресурс'
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Не сте оторизирани да достъпите този ресурс, няма токен'
    });
  }
};

// Grant access to specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Роля ${req.user.role} няма достъп до този ресурс`
      });
    }
    next();
  };
};

// Check if user belongs to specific store or is admin
const checkStoreAccess = (req, res, next) => {
  const { storeId } = req.params;
  
  if (req.user.role === 'admin') {
    return next();
  }
  
  if (req.user.storeId && req.user.storeId._id.toString() === storeId) {
    return next();
  }
  
  return res.status(403).json({
    success: false,
    message: 'Нямате достъп до този магазин'
  });
};

// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE
  });
};

export { protect, authorize, checkStoreAccess, generateToken };