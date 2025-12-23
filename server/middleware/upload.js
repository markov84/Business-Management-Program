import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import fs from 'fs/promises';
import logger from '../utils/logger.js';
import { AppError } from './errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure storage paths
const UPLOAD_PATHS = {
  images: path.join(__dirname, '../../uploads/images'),
  documents: path.join(__dirname, '../../uploads/documents'),
  temp: path.join(__dirname, '../../uploads/temp'),
  avatars: path.join(__dirname, '../../uploads/avatars'),
  products: path.join(__dirname, '../../uploads/products')
};

// Ensure upload directories exist
const ensureDirectoriesExist = async () => {
  try {
    for (const [type, dirPath] of Object.entries(UPLOAD_PATHS)) {
      await fs.mkdir(dirPath, { recursive: true });
      logger.info(`Upload directory created/verified: ${type} - ${dirPath}`);
    }
  } catch (error) {
    logger.logError('Error creating upload directories', error);
  }
};

// Initialize directories
ensureDirectoriesExist();

// File type validation
const ALLOWED_FILE_TYPES = {
  images: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    extensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    maxSize: 10 * 1024 * 1024 // 10MB
  },
  documents: {
    mimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'],
    extensions: ['.pdf', '.doc', '.docx', '.txt'],
    maxSize: 5 * 1024 * 1024 // 5MB
  },
  avatars: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    extensions: ['.jpg', '.jpeg', '.png', '.webp'],
    maxSize: 2 * 1024 * 1024 // 2MB
  }
};

// Generate unique filename
const generateFileName = (originalName, type = 'general') => {
  const timestamp = Date.now();
  const uuid = uuidv4().split('-')[0];
  const extension = path.extname(originalName).toLowerCase();
  return `${type}_${timestamp}_${uuid}${extension}`;
};

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = UPLOAD_PATHS.temp;
    
    // Determine upload path based on field name or file type
    if (file.fieldname === 'avatar') {
      uploadPath = UPLOAD_PATHS.avatars;
    } else if (file.fieldname === 'productImages' || file.fieldname === 'images') {
      uploadPath = UPLOAD_PATHS.products;
    } else if (file.mimetype.startsWith('image/')) {
      uploadPath = UPLOAD_PATHS.images;
    } else {
      uploadPath = UPLOAD_PATHS.documents;
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const fileName = generateFileName(file.originalname, file.fieldname);
    cb(null, fileName);
  }
});

// File filter function
const fileFilter = (req, file, cb) => {
  try {
    const extension = path.extname(file.originalname).toLowerCase();
    let allowedTypes = ALLOWED_FILE_TYPES.images;
    
    // Determine file type restrictions based on field
    if (file.fieldname === 'avatar') {
      allowedTypes = ALLOWED_FILE_TYPES.avatars;
    } else if (file.fieldname === 'documents') {
      allowedTypes = ALLOWED_FILE_TYPES.documents;
    }
    
    // Check mime type and extension
    if (allowedTypes.mimeTypes.includes(file.mimetype) && 
        allowedTypes.extensions.includes(extension)) {
      cb(null, true);
    } else {
      const error = new AppError(
        `Неподдържан тип файл. Позволени са: ${allowedTypes.extensions.join(', ')}`,
        400,
        'UNSUPPORTED_FILE_TYPE'
      );
      cb(error, false);
    }
  } catch (error) {
    cb(error, false);
  }
};

// Base multer configuration
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size
    files: 10, // Maximum 10 files at once
    fields: 20, // Maximum 20 non-file fields
    fieldNameSize: 50, // Maximum field name size
    fieldSize: 1024 * 1024, // Maximum field value size (1MB)
  }
});

// Image processing middleware using Sharp
export const processImages = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return next();
    }
    
    const processedFiles = [];
    
    for (const file of req.files) {
      if (file.mimetype.startsWith('image/')) {
        try {
          // Create processed versions of the image
          const processedVersions = await processImageFile(file);
          processedFiles.push({
            ...file,
            processed: processedVersions
          });
        } catch (error) {
          logger.logError('Image processing error', error, { fileName: file.filename });
          // Keep original file if processing fails
          processedFiles.push(file);
        }
      } else {
        processedFiles.push(file);
      }
    }
    
    req.files = processedFiles;
    next();
  } catch (error) {
    logger.logError('Image processing middleware error', error);
    next(error);
  }
};

// Process individual image file
const processImageFile = async (file) => {
  const basePath = path.dirname(file.path);
  const fileName = path.parse(file.filename).name;
  const extension = '.webp'; // Convert all to WebP for optimization
  
  const versions = {
    original: file.path,
    thumbnail: path.join(basePath, `${fileName}_thumb${extension}`),
    medium: path.join(basePath, `${fileName}_medium${extension}`),
    large: path.join(basePath, `${fileName}_large${extension}`)
  };
  
  try {
    const imageBuffer = await fs.readFile(file.path);
    
    // Create thumbnail (150x150)
    await sharp(imageBuffer)
      .resize(150, 150, { fit: 'cover', position: 'center' })
      .webp({ quality: 80 })
      .toFile(versions.thumbnail);
    
    // Create medium size (400x400)
    await sharp(imageBuffer)
      .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(versions.medium);
    
    // Create large size (800x800)
    await sharp(imageBuffer)
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90 })
      .toFile(versions.large);
    
    logger.info('Image processed successfully', {
      original: file.filename,
      sizes: Object.keys(versions)
    });
    
    return versions;
  } catch (error) {
    logger.logError('Image processing failed', error, { fileName: file.filename });
    throw error;
  }
};

// Avatar upload middleware
export const uploadAvatar = upload.single('avatar');

// Product images upload middleware
export const uploadProductImages = upload.array('images', 10);

// Document upload middleware
export const uploadDocuments = upload.array('documents', 5);

// General file upload middleware
export const uploadFiles = upload.array('files', 10);

// Single file upload middleware
export const uploadSingleFile = upload.single('file');

// Multiple field upload middleware
export const uploadMultipleFields = upload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'images', maxCount: 10 },
  { name: 'documents', maxCount: 5 }
]);

// File upload error handler
export const handleUploadErrors = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    let message = 'Грешка при качване на файл';
    let code = 'FILE_UPLOAD_ERROR';
    
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'Файлът е твърде голям. Максималният размер е 10MB';
        code = 'FILE_TOO_LARGE';
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Твърде много файлове. Максималният брой е 10';
        code = 'TOO_MANY_FILES';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Неочакван файл в заявката';
        code = 'UNEXPECTED_FILE';
        break;
      case 'LIMIT_PART_COUNT':
        message = 'Твърде много части в заявката';
        code = 'TOO_MANY_PARTS';
        break;
      case 'LIMIT_FIELD_KEY':
        message = 'Името на полето е твърде дълго';
        code = 'FIELD_NAME_TOO_LONG';
        break;
      case 'LIMIT_FIELD_VALUE':
        message = 'Стойността на полето е твърде дълга';
        code = 'FIELD_VALUE_TOO_LONG';
        break;
      case 'LIMIT_FIELD_COUNT':
        message = 'Твърде много полета в заявката';
        code = 'TOO_MANY_FIELDS';
        break;
      default:
        message = error.message;
    }
    
    logger.logError('Multer upload error', error, {
      code: error.code,
      field: error.field,
      userId: req.user?.userId
    });
    
    return res.status(400).json({
      success: false,
      error: {
        message,
        code,
        statusCode: 400
      }
    });
  }
  
  next(error);
};

// Clean up temporary files
export const cleanupTempFiles = async (filePaths) => {
  if (!filePaths || !Array.isArray(filePaths)) return;
  
  try {
    for (const filePath of filePaths) {
      await fs.unlink(filePath);
    }
    logger.info('Temporary files cleaned up', { count: filePaths.length });
  } catch (error) {
    logger.logError('Error cleaning up temporary files', error);
  }
};

// Get file URL for client access
export const getFileUrl = (filePath, req) => {
  if (!filePath) return null;
  
  const relativePath = path.relative(path.join(__dirname, '../../'), filePath);
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return `${baseUrl}/${relativePath.replace(/\\/g, '/')}`;
};

// Get multiple file URLs
export const getFileUrls = (files, req) => {
  if (!files || !Array.isArray(files)) return [];
  
  return files.map(file => {
    const urls = {
      original: getFileUrl(file.path, req)
    };
    
    if (file.processed) {
      for (const [size, path] of Object.entries(file.processed)) {
        urls[size] = getFileUrl(path, req);
      }
    }
    
    return {
      filename: file.filename,
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      urls
    };
  });
};

// Validate file requirements
export const validateFileRequirements = (requirements) => {
  return (req, res, next) => {
    const { required = false, minFiles = 0, maxFiles = 10, allowedTypes = [] } = requirements;
    
    if (required && (!req.files || req.files.length === 0)) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Задължително е да качите поне един файл',
          code: 'FILES_REQUIRED',
          statusCode: 400
        }
      });
    }
    
    if (req.files) {
      if (req.files.length < minFiles) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Трябва да качите поне ${minFiles} файла`,
            code: 'INSUFFICIENT_FILES',
            statusCode: 400
          }
        });
      }
      
      if (req.files.length > maxFiles) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Можете да качите максимум ${maxFiles} файла`,
            code: 'TOO_MANY_FILES',
            statusCode: 400
          }
        });
      }
      
      if (allowedTypes.length > 0) {
        const invalidFiles = req.files.filter(file => 
          !allowedTypes.includes(file.mimetype)
        );
        
        if (invalidFiles.length > 0) {
          return res.status(400).json({
            success: false,
            error: {
              message: `Неподдържани типове файлове. Позволени са: ${allowedTypes.join(', ')}`,
              code: 'INVALID_FILE_TYPES',
              statusCode: 400,
              invalidFiles: invalidFiles.map(f => f.originalname)
            }
          });
        }
      }
    }
    
    next();
  };
};

// Delete uploaded files
export const deleteUploadedFiles = async (files) => {
  if (!files || !Array.isArray(files)) return;
  
  try {
    for (const file of files) {
      // Delete original file
      if (file.path) {
        await fs.unlink(file.path);
      }
      
      // Delete processed versions
      if (file.processed) {
        for (const processedPath of Object.values(file.processed)) {
          await fs.unlink(processedPath);
        }
      }
    }
    logger.info('Uploaded files deleted', { count: files.length });
  } catch (error) {
    logger.logError('Error deleting uploaded files', error);
  }
};

export default {
  uploadAvatar,
  uploadProductImages,
  uploadDocuments,
  uploadFiles,
  uploadSingleFile,
  uploadMultipleFields,
  processImages,
  handleUploadErrors,
  cleanupTempFiles,
  getFileUrl,
  getFileUrls,
  validateFileRequirements,
  deleteUploadedFiles,
  UPLOAD_PATHS,
  ALLOWED_FILE_TYPES
};