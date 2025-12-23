import logger from '../utils/logger.js';

// Advanced error handling middleware with detailed logging and user-friendly responses
export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error details
  logger.logError('API Error', err, {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.userId,
    body: req.method !== 'GET' ? req.body : undefined,
    params: req.params,
    query: req.query,
    stack: err.stack
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Ресурсът не беше намерен';
    error = { 
      message,
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      field: err.path,
      value: err.value
    };
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const value = err.keyValue[field];
    const message = getDuplicateFieldMessage(field, value);
    error = { 
      message,
      statusCode: 400,
      code: 'DUPLICATE_FIELD',
      field,
      value
    };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(val => ({
      field: val.path,
      message: getValidationMessage(val.path, val.kind, val.value),
      value: val.value,
      kind: val.kind
    }));
    
    error = { 
      message: 'Невалидни данни',
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      errors
    };
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    error = { 
      message: 'Невалиден токен за достъп',
      statusCode: 401,
      code: 'INVALID_TOKEN'
    };
  }

  if (err.name === 'TokenExpiredError') {
    error = { 
      message: 'Токенът за достъп е изтекъл',
      statusCode: 401,
      code: 'TOKEN_EXPIRED'
    };
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    error = { 
      message: 'Файлът е твърде голям. Максималният размер е 10MB',
      statusCode: 400,
      code: 'FILE_TOO_LARGE'
    };
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    error = { 
      message: 'Твърде много файлове. Максималният брой е 10',
      statusCode: 400,
      code: 'TOO_MANY_FILES'
    };
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    error = { 
      message: 'Неочакван файл в заявката',
      statusCode: 400,
      code: 'UNEXPECTED_FILE'
    };
  }

  // Rate limiting errors
  if (err.status === 429) {
    error = { 
      message: 'Твърде много заявки. Моля, опитайте отново по-късно',
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: err.retryAfter
    };
  }

  // MongoDB connection errors
  if (err.name === 'MongoNetworkError' || err.name === 'MongoTimeoutError') {
    error = { 
      message: 'Проблем с връзката към базата данни. Моля, опитайте отново',
      statusCode: 503,
      code: 'DATABASE_CONNECTION_ERROR'
    };
  }

  // Redis connection errors
  if (err.code === 'ECONNREFUSED' && err.port === 6379) {
    logger.logError('Redis connection failed', err);
    // Don't expose Redis errors to users, continue without caching
    error = { 
      message: 'Временен проблем със системата',
      statusCode: 503,
      code: 'CACHE_SERVICE_ERROR'
    };
  }

  // Default to 500 server error
  const statusCode = error.statusCode || 500;
  const message = error.message || 'Възникна неочаквана грешка';
  const code = error.code || 'INTERNAL_SERVER_ERROR';

  // Prepare response
  const response = {
    success: false,
    error: {
      message,
      code,
      statusCode
    }
  };

  // Add additional error details in development
  if (process.env.NODE_ENV === 'development') {
    response.error.stack = err.stack;
    response.error.details = {
      originalError: err.name,
      field: error.field,
      value: error.value,
      errors: error.errors
    };
  }

  // Add validation errors if present
  if (error.errors) {
    response.error.validation = error.errors;
  }

  // Add retry information for rate limiting
  if (error.retryAfter) {
    response.error.retryAfter = error.retryAfter;
    res.set('Retry-After', error.retryAfter);
  }

  res.status(statusCode).json(response);
};

// Get user-friendly messages for duplicate field errors
const getDuplicateFieldMessage = (field, value) => {
  const messages = {
    email: `Email адресът "${value}" вече се използва`,
    username: `Потребителското име "${value}" вече е заето`,
    phone: `Телефонният номер "${value}" вече е регистриран`,
    sku: `Продуктовият код "${value}" вече съществува`,
    orderNumber: `Номер на поръчка "${value}" вече се използва`,
    vatNumber: `ДДС номер "${value}" вече е регистриран`
  };

  return messages[field] || `Стойността "${value}" за полето "${field}" вече съществува`;
};

// Get user-friendly validation messages
const getValidationMessage = (path, kind, value) => {
  const fieldNames = {
    firstName: 'Име',
    lastName: 'Фамилия',
    email: 'Email адрес',
    password: 'Парола',
    phone: 'Телефон',
    username: 'Потребителско име',
    name: 'Име',
    description: 'Описание',
    address: 'Адрес',
    city: 'Град',
    price: 'Цена',
    quantity: 'Количество',
    sku: 'Код на продукта',
    category: 'Категория'
  };

  const fieldName = fieldNames[path] || path;
  
  switch (kind) {
    case 'required':
      return `${fieldName} е задължително поле`;
    case 'unique':
      return `${fieldName} вече съществува`;
    case 'min':
      return `${fieldName} трябва да бъде поне ${value} символа`;
    case 'max':
      return `${fieldName} не може да надвишава ${value} символа`;
    case 'minlength':
      return `${fieldName} трябва да бъде поне ${value} символа`;
    case 'maxlength':
      return `${fieldName} не може да надвишава ${value} символа`;
    case 'enum':
      return `${fieldName} има невалидна стойност`;
    case 'match':
      return `${fieldName} има невалиден формат`;
    case 'user defined':
      return `${fieldName} не отговаря на изискванията`;
    default:
      return `${fieldName} има невалидна стойност`;
  }
};

// Not found middleware
export const notFound = (req, res, next) => {
  const error = new Error(`Не е намерен ресурс - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

// Async error handler wrapper
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Custom error classes
export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'APP_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message, errors = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.errors = errors;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Невалидни данни за вход') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

export class AuthorizationError extends AppError {
  constructor(message = 'Нямате достъп до този ресурс') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Ресурсът не беше намерен') {
    super(message, 404, 'NOT_FOUND_ERROR');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Конфликт с текущото състояние на ресурса') {
    super(message, 409, 'CONFLICT_ERROR');
  }
}

export class DatabaseError extends AppError {
  constructor(message = 'Грешка в базата данни') {
    super(message, 500, 'DATABASE_ERROR');
  }
}

export class ExternalServiceError extends AppError {
  constructor(message = 'Проблем с външна услуга', service = 'unknown') {
    super(message, 503, 'EXTERNAL_SERVICE_ERROR');
    this.service = service;
  }
}

// Error response helper
export const sendErrorResponse = (res, error) => {
  if (error instanceof AppError) {
    const response = {
      success: false,
      error: {
        message: error.message,
        code: error.code,
        statusCode: error.statusCode
      }
    };

    if (error.errors) {
      response.error.validation = error.errors;
    }

    if (error.service) {
      response.error.service = error.service;
    }

    return res.status(error.statusCode).json(response);
  }

  // Handle unknown errors
  logger.logError('Unknown error', error);
  return res.status(500).json({
    success: false,
    error: {
      message: 'Възникна неочаквана грешка',
      code: 'UNKNOWN_ERROR',
      statusCode: 500
    }
  });
};

// Success response helper
export const sendSuccessResponse = (res, data = null, message = 'Успешна операция', statusCode = 200) => {
  const response = {
    success: true,
    message
  };

  if (data !== null) {
    response.data = data;
  }

  return res.status(statusCode).json(response);
};

// Paginated response helper
export const sendPaginatedResponse = (res, data, pagination, message = 'Данните са извлечени успешно') => {
  return res.json({
    success: true,
    message,
    data,
    pagination
  });
};

export default {
  errorHandler,
  notFound,
  asyncHandler,
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  DatabaseError,
  ExternalServiceError,
  sendErrorResponse,
  sendSuccessResponse,
  sendPaginatedResponse
};