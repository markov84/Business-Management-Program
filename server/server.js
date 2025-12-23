import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import salesRouter from './routes/sales.js';
import employeesRouter from './routes/employees.js';
import User from './models/User.js';
import Order from './models/Order.js';
import Invoice from './models/Invoice.js';
import Inventory from './models/Inventory.js';
import { sendMail, isEmailConfigured } from './services/emailService.js';
import { uploadProductImages, processImages, getFileUrl } from './middleware/upload.js';

// Load environment variables
dotenv.config();

// ES Module dirname workaround
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

const MEASURE_UNITS = ['бр.', 'м', 'опаковка'];
const VAT_PERCENT = 20;
const normalizeUnit = (value) => (
  typeof value === 'string' && MEASURE_UNITS.includes(value) ? value : 'бр.'
);
const clampQuantity = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
  return numeric;
};

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Serve static files from React build
app.use(express.static('../client/build'));

// API routers
app.use('/api/sales', salesRouter);
app.use('/api/v1/sales', salesRouter);
app.use('/api/v1/employees', employeesRouter);

// MongoDB Connection - Using env variable
const MONGO_URI = process.env.MONGODB_URI || 'mongodb+srv://Markov84:Markov84@cluster0.kbpabsk.mongodb.net/programa?retryWrites=true&w=majority&appName=Cluster0';

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB connection established');

    try {
      // Create collections if they don't exist
      await Product.createCollection().catch(() => {});
      await Store.createCollection().catch(() => {});
      await StockTransfer.createCollection().catch(() => {});
      await User.createCollection().catch(() => {});
      await Inventory.createCollection().catch(() => {});
      await Order.createCollection().catch(() => {});
      await Customer.createCollection().catch(() => {});
      await Invoice.createCollection().catch(() => {});
      await StockRequest.createCollection().catch(() => {});
      
      // Drop problematic old index if it exists
      try {
        await mongoose.connection.db.collection('stocktransfers').dropIndex('transferId_1');
      } catch (indexError) {
        // Index doesn't exist, that's fine
      }
      
      console.log('✅ MongoDB collections ready');
    } catch (error) {
      console.error('Грешка при създаване на колекции:', error);
    }
  })
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Product Schema
const ProductSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: String,
  costPrice: { type: Number }, // Cost price in BGN
  sellPrice: { type: Number }, // Sell price in BGN
  category: { type: String },
  supplier: String,
  brand: String,
  model: String,
  sku: { type: String, unique: true, trim: true, uppercase: true },
  barcode: { type: String, unique: true, sparse: true }, // Unique barcode
  imageUrl: String,
  stock: { type: Number, default: 0 },
  unitOfMeasure: { type: String, enum: MEASURE_UNITS, default: 'бр.' },
  isActive: { type: Boolean, default: true },
  specifications: mongoose.Schema.Types.Mixed
}, { timestamps: true });

const Product = mongoose.model('Product', ProductSchema);

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const buildCaseInsensitiveFilter = (value) => ({ $regex: new RegExp(`^${escapeRegex(value)}$`, 'i') });
const normalizeText = (value = '') => value.trim().toLowerCase();
const isSameText = (a, b) => normalizeText(a || '') === normalizeText(b || '');

// Helper functions
const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET || 'super_secret_key_change_in_production',
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

const matchPassword = async (enteredPassword, hashedPassword) => {
  return await bcrypt.compare(enteredPassword, hashedPassword);
};

const getUserDisplayName = (user) => {
  if (!user) {
    return 'Потребител';
  }
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (fullName) {
    return fullName;
  }
  return user.username || user.email || 'Потребител';
};

const resolveDocumentId = (raw) => {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw === 'string') {
    return raw;
  }
  if (typeof raw === 'object') {
    if (typeof raw._id === 'string') {
      return raw._id;
    }
    if (raw._id && typeof raw._id.toString === 'function') {
      return raw._id.toString();
    }
    if (typeof raw.id === 'string') {
      return raw.id;
    }
    if (raw.id && typeof raw.id.toString === 'function') {
      return raw.id.toString();
    }
  }
  if (typeof raw.toString === 'function') {
    const candidate = raw.toString();
    return candidate === '[object Object]' ? null : candidate;
  }
  return null;
};

// Routes
app.get('/api/v1/test', (req, res) => {
  res.json({
    success: true,
    message: 'Business Management System Server Running! 🌟',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Login validation
const loginValidation = [
  body('login').notEmpty().withMessage('Email или потребителско име е задължително'),
  body('password').notEmpty().withMessage('Паролата е задължителна')
];

// Login endpoint
app.post('/api/v1/auth/login', loginValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    const { login, password } = req.body;
    const normalizedLogin = (login || '').trim();


    // Find user by email or username from MongoDB (include password field)
    const user = await User.findOne({ 
      $or: [
        { email: normalizedLogin.toLowerCase() },
        { username: normalizedLogin },
        { username: { $regex: new RegExp(`^${escapeRegex(normalizedLogin)}$`, 'i') } }
      ],
      isActive: true
    }).select('+password');

    if (!user) {

      return res.status(401).json({
        success: false,
        message: 'Невалидни данни за вход'
      });
    }



    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Профилът е деактивиран'
      });
    }

    // Check password
    const isPasswordValid = await matchPassword(password, user.password);
    if (!isPasswordValid) {

      return res.status(401).json({
        success: false,
        message: 'Невалидни данни за вход'
      });
    }

    // Update last login
    await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });

    // Generate token
    const token = generateToken(user._id);


    res.json({
      success: true,
      token,
      data: {
        id: user._id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name,
        role: user.role,
        lastLogin: new Date()
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при вход в системата'
    });
  }
});

// Protected middleware
const protect = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Не сте оторизирани да достъпите този ресурс'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_key_change_in_production');
    const user = await User.findById(decoded.id);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Потребителят не е намерен'
      });
    }
    
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Невалиден токен'
    });
  }
};

const checkStoreAccess = (req, res, next) => {
  const { storeId } = req.params;

  if (!storeId) {
    return res.status(400).json({ success: false, message: 'Липсва идентификатор на магазин' });
  }

  if (req.user.role === 'admin' || req.user.role === 'manager') {
    return next();
  }

  const normalizeUserStoreId = () => {
    const rawStoreField = req.user.store || req.user.storeId;
    if (!rawStoreField) {
      return null;
    }

    if (typeof rawStoreField === 'string') {
      return rawStoreField;
    }

    if (rawStoreField?._id) {
      return rawStoreField._id.toString();
    }

    if (mongoose.Types.ObjectId.isValid(rawStoreField)) {
      return rawStoreField.toString();
    }

    return null;
  };

  const userStoreId = normalizeUserStoreId();

  if (userStoreId && userStoreId === storeId.toString()) {
    return next();
  }

  return res.status(403).json({ success: false, message: 'Нямате достъп до този магазин' });
};

// Get current user
app.get('/api/v1/auth/me', protect, (req, res) => {
  // req.user is already set by protect middleware from MongoDB
  const user = req.user;
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Потребителят не е намерен'
    });
  }

  res.json({
    success: true,
    data: {
      id: user._id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`,
      role: user.role
    }
  });
});

// Get user profile (extended info)
app.get('/api/v1/auth/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('store', 'name address');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Потребителят не е намерен'
      });
    }

    res.json({
      success: true,
      data: {
        id: user._id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        address: user.address,
        city: user.city,
        role: user.role,
        store: user.store,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на профила',
      error: error.message
    });
  }
});

// Update user profile
app.put('/api/v1/auth/profile', protect, async (req, res) => {
  try {
    const { firstName, lastName, phone, address, city } = req.body;
    
    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        firstName,
        lastName,
        phone,
        address,
        city
      },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      data: {
        id: updatedUser._id,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        phone: updatedUser.phone,
        address: updatedUser.address,
        city: updatedUser.city
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при обновяване на профила',
      error: error.message
    });
  }
});

// Change password
app.put('/api/v1/auth/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Моля въведете текущата и новата парола'
      });
    }



    // Get user with password field
    const user = await User.findById(req.user.id).select('+password');
    
    // Check current password
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Текущата парола е грешна'
      });
    }

    // Hash new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    
    // Update password
    await User.findByIdAndUpdate(req.user.id, {
      password: hashedNewPassword
    });

    res.json({
      success: true,
      message: 'Паролата е променена успешно'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при промяна на паролата',
      error: error.message
    });
  }
});

// Create new user (admin only)
app.post('/api/v1/users', protect, async (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Достъп отказан. Само администратори могат да създават потребители.'
      });
    }

    const { username, email, password, role, firstName, lastName, phone, address, city, store } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Потребителското име, имейл и парола са задължителни'
      });
    }



    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Потребител с това име или имейл вече съществува'
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = new User({
      username,
      email,
      password: hashedPassword,
      role: role || 'employee',
      firstName,
      lastName,
      phone,
      address,
      city,
      store,
      isActive: true
    });

    await newUser.save();

    // Return user without password
    const userResponse = {
      id: newUser._id,
      username: newUser.username,
      email: newUser.email,
      role: newUser.role,
      firstName: newUser.firstName,
      lastName: newUser.lastName,
      phone: newUser.phone,
      address: newUser.address,
      city: newUser.city,
      store: newUser.store,
      createdAt: newUser.createdAt
    };

    res.status(201).json({
      success: true,
      data: userResponse,
      message: 'Потребителят е създаден успешно'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на потребител',
      error: error.message
    });
  }
});

// EUR conversion rate (BGN to EUR)
const EUR_TO_BGN_RATE = 1.95583; // 1 EUR = 1.95583 BGN (exact peg)
const BGN_TO_EUR_RATE = Number((1 / EUR_TO_BGN_RATE).toFixed(5)); // 1 BGN = 0.51129 EUR (exact peg)

// Products API Routes
// Get product categories (must be before /:id route)
app.get('/api/v1/products/categories', protect, async (req, res) => {
  try {
    // Return all available categories from schema enum
    const schemaCategories = [
      'Полилеи',
      'Плафониери',
      'Настолни лампи',
      'Аплици',
      'Лампиони',
      'LED осветление',
      'Външно осветление',
      'LED Крушки',
      'LED Пури',
      'LED Ленти',
      'Ключове и Контакти'
    ];
    res.json({ success: true, data: schemaCategories });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при зареждане на категории', error: error.message });
  }
});

// Get top selling products
app.get('/api/v1/products/top-selling', protect, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 100);
    const products = await Product.find({ isActive: true })
      .sort({ totalSold: -1, updatedAt: -1 })
      .limit(limit)
      .select('name brand model sellPrice totalSold stock imageUrl category');

    res.json({
      success: true,
      count: products.length,
      data: products
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при зареждане на топ продуктите', error: error.message });
  }
});

// Get low stock products for a store
app.get('/api/v1/products/low-stock/:storeId', protect, async (req, res) => {
  try {
    const requestedStoreId = req.params.storeId;
    const normalizedStoreId = !requestedStoreId || requestedStoreId === 'all' || requestedStoreId === 'undefined' || requestedStoreId === 'null'
      ? 'all'
      : requestedStoreId;
    const customThreshold = parseInt(req.query.threshold, 10);
    const threshold = Number.isFinite(customThreshold) && customThreshold >= 0 ? customThreshold : 1;

    if (normalizedStoreId !== 'all') {
      if (!mongoose.Types.ObjectId.isValid(normalizedStoreId)) {
        return res.status(400).json({ success: false, message: 'Невалиден идентификатор на магазин' });
      }

      const storeExists = await Store.exists({ _id: normalizedStoreId });
      if (!storeExists) {
        return res.status(404).json({ success: false, message: 'Магазинът не е намерен' });
      }
    }

    const storeFilter = normalizedStoreId === 'all' ? {} : { store: normalizedStoreId };
    const inventoryRecords = await Inventory.find(storeFilter)
      .populate('product')
      .populate('store');

    const lowStockItems = inventoryRecords
      .filter(record => {
        const minStock = Number.isFinite(record.minStock) ? record.minStock : threshold;
        return record.quantity <= minStock || record.quantity <= threshold;
      })
      .map(record => ({
        product: record.product,
        store: record.store,
        quantity: record.quantity,
        minStock: record.minStock,
        deficit: Math.max(0, (record.minStock || threshold) - record.quantity)
      }));

    res.json({
      success: true,
      count: lowStockItems.length,
      data: lowStockItems
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при зареждане на продукти с ниски наличности', error: error.message });
  }
});

// Get all products
app.get('/api/v1/products', async (req, res) => {
  try {
    const { category, search, page = 1, limit = 10, isActive } = req.query;
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 500);
    const skip = (parsedPage - 1) * parsedLimit;

    const filter = {};
    if (isActive !== 'all') {
      filter.isActive = true;
    }
    if (category && category !== 'all') {
      filter.category = category;
    }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } }
      ];
    }

    const productsRaw = await Product.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parsedLimit)
      .lean();

    const total = await Product.countDocuments(filter);
    const productIds = productsRaw.map((product) => product._id);

    let inventoryByProduct = {};
    if (productIds.length) {
      const inventoryRecords = await Inventory.find({ product: { $in: productIds } })
        .populate('store', 'name city type address')
        .lean();

      inventoryByProduct = inventoryRecords.reduce((acc, record) => {
        const key = record.product?.toString();
        if (!key) {
          return acc;
        }
        if (!acc[key]) {
          acc[key] = [];
        }
        acc[key].push(record);
        return acc;
      }, {});
    }

    const bulkStockUpdates = [];
    const products = productsRaw.map((product) => {
      const inventory = inventoryByProduct[product._id.toString()] || [];
      const totalStock = inventory.reduce((sum, inv) => sum + clampQuantity(inv.quantity), 0);
      const hasInventoryRecords = inventory.length > 0;
      const effectiveStock = hasInventoryRecords
        ? totalStock
        : (typeof product.stock === 'number' ? product.stock : 0);

      if (hasInventoryRecords && effectiveStock !== product.stock) {
        bulkStockUpdates.push({
          updateOne: {
            filter: { _id: product._id },
            update: { $set: { stock: effectiveStock } }
          }
        });
      }

      const inventoryByStore = inventory.map((inv) => {
        const storeDoc = inv.store || {};
        return {
          storeId: storeDoc._id || inv.store,
          storeName: storeDoc.name || 'Непознат магазин',
          city: storeDoc.city,
          type: storeDoc.type,
          quantity: clampQuantity(inv.quantity),
          minStock: inv.minStock || 0,
          lastUpdated: inv.updatedAt || inv.createdAt
        };
      });

      return {
        ...product,
        stock: effectiveStock,
        totalStock: effectiveStock,
        inventoryByStore
      };
    });

    if (bulkStockUpdates.length) {
      await Product.bulkWrite(bulkStockUpdates, { ordered: false });
    }

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          current: parsedPage,
          pages: Math.ceil(total / parsedLimit),
          total
        }
      }
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ success: false, message: 'Грешка при зареждане на продукти', error: error.message });
  }
});

// Search product by barcode
app.get('/api/v1/products/barcode/:barcode', protect, async (req, res) => {
  try {
    const product = await Product.findOne({ barcode: req.params.barcode, isActive: true });
    
    if (!product) {
      return res.status(404).json({ success: false, message: 'Продукт с този баркод не е намерен' });
    }

    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при търсене на продукт', error: error.message });
  }
});

// Get single product
app.get('/api/v1/products/:id', protect, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Продуктът не е намерен' });
    }
    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при зареждане на продукт', error: error.message });
  }
});

// Create product
// Helper function to generate barcode
const generateBarcode = () => {
  const timestamp = Date.now().toString();
  const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `${timestamp.slice(-8)}${randomSuffix}`;
};

const generateSKU = () => {
  const timestamp = Date.now().toString();
  const randomSegment = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `SKU-${timestamp.slice(-6)}-${randomSegment}`.toUpperCase();
};

app.post('/api/v1/products', protect, async (req, res) => {
  try {

    const { name, description, sellPrice, costPrice, category, supplier, brand, model, barcode, imageUrl, stock, specifications, sku, unitOfMeasure } = req.body;
    const sanitizedName = typeof name === 'string' ? name.trim() : '';
    const sanitizedDescription = typeof description === 'string' ? description.trim() : '';
    const sanitizedBrand = typeof brand === 'string' ? brand.trim() : '';
    const sanitizedModel = typeof model === 'string' ? model.trim() : '';
    const sanitizedBarcode = typeof barcode === 'string' ? barcode.trim() : '';
    const sanitizedImageUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';
    const requestedStoreId = req.body.storeId || req.body.targetStoreId;
    const supplierValue = typeof supplier === 'object' && supplier !== null
      ? (supplier.name || supplier.company || '')
      : supplier;
    const sanitizedSupplier = typeof supplierValue === 'string' ? supplierValue.trim() : '';
    const sanitizedSku = typeof sku === 'string' ? sku.trim().toUpperCase() : '';
    const parsedSellPrice = Number(sellPrice);
    const parsedCostPrice = Number.isFinite(Number(costPrice)) ? Number(costPrice) : 0;
    const parsedStockValue = Number(stock);
    const hasValidStock = Number.isInteger(parsedStockValue) && parsedStockValue >= 0;
    let preferredStore = null;
    if (requestedStoreId) {
      if (!mongoose.Types.ObjectId.isValid(requestedStoreId)) {
        return res.status(400).json({
          success: false,
          message: 'Невалиден магазин. Моля, изберете съществуващ магазин.'
        });
      }
      preferredStore = await Store.findById(requestedStoreId);
      if (!preferredStore) {
        return res.status(404).json({
          success: false,
          message: 'Посоченият магазин не е намерен'
        });
      }
    }
    
    console.log('Creating product with stock:', stock, 'typeof:', typeof stock, 'parsed:', parsedStockValue);

    if (!sanitizedName || !category || !sanitizedModel || Number.isNaN(parsedSellPrice) || parsedSellPrice <= 0 || !hasValidStock) {
      return res.status(400).json({
        success: false,
        message: 'Име, Категория, Цена (дребно), Модел и Наличност са задължителни полета'
      });
    }

    const duplicateFilters = [];
    if (sanitizedName) {
      duplicateFilters.push({ name: buildCaseInsensitiveFilter(sanitizedName) });
      if (sanitizedModel) {
        duplicateFilters.push({
          name: buildCaseInsensitiveFilter(sanitizedName),
          model: buildCaseInsensitiveFilter(sanitizedModel)
        });
      }
    }
    if (sanitizedBarcode) {
      duplicateFilters.push({ barcode: buildCaseInsensitiveFilter(sanitizedBarcode) });
    }
    if (sanitizedSku) {
      duplicateFilters.push({ sku: buildCaseInsensitiveFilter(sanitizedSku) });
    }

    if (duplicateFilters.length > 0) {
      const existingProduct = await Product.findOne({ $or: duplicateFilters }).lean();
      if (existingProduct) {
        const conflictMessage = (() => {
          if (sanitizedBarcode && isSameText(existingProduct.barcode, sanitizedBarcode)) {
            return 'Продукт с този баркод вече съществува в базата данни.';
          }
          if (sanitizedSku && isSameText(existingProduct.sku, sanitizedSku)) {
            return 'Продукт с този SKU код вече съществува в базата данни.';
          }
          if (
            sanitizedName && sanitizedModel &&
            isSameText(existingProduct.name, sanitizedName) &&
            isSameText(existingProduct.model, sanitizedModel)
          ) {
            return 'Продукт с това име и модел вече съществува в базата данни.';
          }
          if (sanitizedName && isSameText(existingProduct.name, sanitizedName)) {
            return 'Продукт с това име вече е добавен.';
          }
          return 'Този продукт вече съществува в базата данни.';
        })();

        return res.status(409).json({
          success: false,
          message: conflictMessage,
          data: {
            product: existingProduct
          }
        });
      }
    }

    const product = new Product({
      name: sanitizedName,
      description: sanitizedDescription || undefined,
      sellPrice: parsedSellPrice,
      costPrice: Number.isFinite(parsedCostPrice) && parsedCostPrice > 0 ? parsedCostPrice : 0,
      category,
      supplier: sanitizedSupplier || undefined,
      brand: sanitizedBrand || undefined,
      model: sanitizedModel,
      sku: sanitizedSku || generateSKU(),
      barcode: sanitizedBarcode || generateBarcode(),
      imageUrl: sanitizedImageUrl || undefined,
      stock: parsedStockValue,
      specifications,
      unitOfMeasure: normalizeUnit(unitOfMeasure)
    });

    await product.save();
    
    // Create default inventory entry for the selected/main store
    const stockQuantity = parsedStockValue;
    if (stockQuantity > 0) {
      const targetStoreDoc = preferredStore || await Store.findOne();
      if (targetStoreDoc) {
        await Inventory.findOneAndUpdate(
          { product: product._id, store: targetStoreDoc._id },
          {
            $set: {
              quantity: stockQuantity,
              minStock: Math.max(1, Math.floor(stockQuantity * 0.1)),
              lastUpdated: new Date()
            }
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
      }
    }
    
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    console.error('Create product error:', error);
    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || {})[0] || 'стойност';
      return res.status(400).json({
        success: false,
        message: `Полето ${duplicateField.toUpperCase()} вече съществува. Моля, въведете уникална стойност.`,
        error: error.message
      });
    }
    res.status(500).json({ success: false, message: 'Грешка при създаване на продукт', error: error.message });
  }
});

// Upload product images from local device
app.post('/api/v1/uploads/products', protect, (req, res) => {
  const userRole = (req.user?.role || '').toLowerCase();
  if (userRole === 'guest') {
    return res.status(403).json({ success: false, message: 'Нямате права да качвате снимки' });
  }

  uploadProductImages(req, res, async (uploadError) => {
    if (uploadError) {
      console.error('Upload product image error:', uploadError);
      const message = uploadError.message || 'Грешка при качване на файл';
      return res.status(400).json({ success: false, message });
    }

    try {
      await new Promise((resolve, reject) => {
        processImages(req, res, (processError) => {
          if (processError) {
            return reject(processError);
          }
          return resolve();
        });
      });

      if (!req.files || !req.files.length) {
        return res.status(400).json({ success: false, message: 'Моля, изберете снимка за качване' });
      }

      const files = req.files.map((file) => {
        const urls = {
          original: getFileUrl(file.path, req)
        };

        if (file.processed) {
          Object.entries(file.processed).forEach(([variant, variantPath]) => {
            urls[variant] = getFileUrl(variantPath, req);
          });
        }

        return {
          filename: file.filename,
          mimetype: file.mimetype,
          size: file.size,
          urls
        };
      });

      const mainFile = files[0];
      const defaultUrl = mainFile.urls.medium || mainFile.urls.large || mainFile.urls.original;

      return res.status(201).json({
        success: true,
        message: 'Снимката е качена успешно',
        data: {
          files,
          defaultUrl
        }
      });
    } catch (processingError) {
      console.error('Image processing error:', processingError);
      return res.status(500).json({ success: false, message: 'Грешка при обработката на снимката' });
    }
  });
});

// Update product
app.put('/api/v1/products/:id', protect, async (req, res) => {
  try {
    console.log('Updating product with ID:', req.params.id);
    console.log('Update data - stock:', req.body.stock, 'typeof:', typeof req.body.stock);

    const { name, description, sellPrice, costPrice, category, supplier, brand, model, barcode, imageUrl, stock, specifications, sku, unitOfMeasure } = req.body;
    const supplierValue = typeof supplier === 'object' && supplier !== null
      ? (supplier.name || supplier.company || '')
      : supplier;
    const sanitizedSupplier = typeof supplierValue === 'string' ? supplierValue.trim() : '';
    const sanitizedSku = typeof sku === 'string' ? sku.trim().toUpperCase() : '';
    
    if (!name || !sellPrice || !category) {
      return res.status(400).json({ 
        success: false, 
        message: 'Име, продажна цена и категория са задължителни полета' 
      });
    }

    const updatedData = {
      name,
      description,
      sellPrice: parseFloat(sellPrice),
      costPrice: parseFloat(costPrice) || 0,
      category,
      supplier: sanitizedSupplier || undefined,
      brand,
      model,
      ...(sanitizedSku ? { sku: sanitizedSku } : {}),
      barcode,
      imageUrl,
      stock: parseInt(stock) || 0,
      specifications,
      unitOfMeasure: normalizeUnit(unitOfMeasure)
    };

    const product = await Product.findByIdAndUpdate(req.params.id, updatedData, { new: true });
    
    if (!product) {
      return res.status(404).json({ success: false, message: 'Продуктът не е намерен' });
    }
    
    // Update inventory records if stock changed
    const newStock = parseInt(stock) || 0;
    if (newStock !== undefined && newStock >= 0) {
      // Find existing inventory records for this product
      const inventoryRecords = await Inventory.find({ product: req.params.id });
      
      if (inventoryRecords.length > 0) {
        // Update existing inventory records proportionally
        const totalCurrentStock = inventoryRecords.reduce((sum, inv) => sum + inv.quantity, 0);
        
        if (totalCurrentStock > 0) {
          // Distribute new stock proportionally among existing records
          for (let inv of inventoryRecords) {
            const proportion = inv.quantity / totalCurrentStock;
            const newQuantity = Math.round(newStock * proportion);
            await Inventory.findByIdAndUpdate(inv._id, { quantity: newQuantity });
          }
        } else {
          // Set first inventory record to new stock
          await Inventory.findByIdAndUpdate(inventoryRecords[0]._id, { quantity: newStock });
        }
      } else if (newStock > 0) {
        // Create new inventory record if none exists and stock > 0
        const stores = await Store.find().limit(1);
        if (stores.length > 0) {
          await Inventory.create({
            product: req.params.id,
            store: stores[0]._id,
            quantity: newStock,
            minStock: Math.max(1, Math.floor(newStock * 0.1))
          });
        }
      }
    }
    
    console.log('Product updated successfully - new stock:', product.stock);
    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при обновяване на продукт', error: error.message });
  }
});

// Delete product
app.delete('/api/v1/products/:id', protect, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Достъп отказан. Само администратор може да изтрие продукт.'
      });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ success: false, message: 'Продуктът не е намерен' });
    }

    const { permanent, mode } = req.query;
    const hardDelete =
      (typeof permanent === 'string' && permanent.toLowerCase() === 'true') ||
      (typeof mode === 'string' && ['hard', 'permanent'].includes(mode.toLowerCase()));

    if (hardDelete) {
      await Inventory.deleteMany({ product: product._id });
      await product.deleteOne();
      return res.json({ success: true, message: 'Продуктът е изтрит окончателно' });
    }

    if (!product.isActive) {
      return res.json({ success: true, message: 'Продуктът вече е неактивен' });
    }

    product.isActive = false;
    await product.save();

    res.json({ success: true, message: 'Продуктът е маркиран като неактивен' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при изтриване на продукт', error: error.message });
  }
});

// Store Schema
const StoreSchema = new mongoose.Schema({
  name: { type: String, required: true },
  address: String,
  city: String,
  phone: String,
  manager: String,
  isActive: { type: Boolean, default: true },
  inventory: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
      set: clampQuantity
    },
    minStock: { type: Number, default: 0, min: 0 },
    location: { type: String }
  }]
}, { timestamps: true });

const Store = mongoose.models.Store || mongoose.model('Store', StoreSchema);

// Fallback helper so legacy products without sellPrice still report value
const resolveSellPrice = (product) => {
  if (!product) return 0;

  const candidates = [
    product.sellPrice,
    product.price?.retail,
    product.price?.purchase,
    product.costPrice
  ];

  for (const val of candidates) {
    if (typeof val === 'number' && !Number.isNaN(val)) {
      return val;
    }
  }

  return 0;
};

// Helper function to check if today is December 31st
const isLastDayOfYear = () => {
  const now = new Date();
  return now.getMonth() === 11 && now.getDate() === 31; // December (11) and 31st
};

// Stock Transfer Schema
const StockTransferSchema = new mongoose.Schema({
  transferNumber: { type: String, required: true, unique: true },
  year: { type: Number }, // Add year field for better indexing (not required for backward compatibility)
  fromStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
  toStore: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Store',
    validate: {
      validator: function(v) {
        return this.type !== 'transfer' || v != null;
      },
      message: 'toStore е задължителен за transfer операции'
    }
  },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, enum: MEASURE_UNITS, default: 'бр.' },
    reason: String
  }],
  status: { 
    type: String, 
    enum: ['pending', 'approved', 'shipped', 'received', 'cancelled'], 
    default: 'pending' 
  },
  type: { 
    type: String, 
    enum: ['transfer', 'writeoff', 'adjustment', 'damaged', 'defective', 'lost'], 
    default: 'transfer' 
  },
  notes: String,
  createdBy: String,
  approvedBy: String,
  processedAt: Date
}, { timestamps: true });

// Add compound index for efficient yearly queries
StockTransferSchema.index({ year: 1, transferNumber: 1 });
StockTransferSchema.index({ createdAt: 1 });

// Add validation middleware
StockTransferSchema.pre('validate', function() {
  if (this.type === 'transfer' && !this.toStore) {
    this.invalidate('toStore', 'toStore is required for transfer operations');
  }
});

const StockTransfer = mongoose.model('StockTransfer', StockTransferSchema);

const STOCK_REQUEST_PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const STOCK_REQUEST_STATUSES = ['pending', 'approved', 'ordered', 'fulfilled', 'rejected'];
const STOCK_REQUEST_POPULATE = [
  { path: 'store', select: 'name city address' },
  { path: 'product', select: 'name sku barcode sellPrice costPrice' },
  { path: 'requestedBy', select: 'firstName lastName email role username storeId' },
  { path: 'items.product', select: 'name sku barcode sellPrice costPrice' }
];

const StockRequestItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  productName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, enum: MEASURE_UNITS, default: 'бр.' },
  notes: { type: String, trim: true },
  unitPriceNet: { type: Number, min: 0 },
  unitPriceGross: { type: Number, min: 0 },
  totalNet: { type: Number, min: 0 },
  totalWithVAT: { type: Number, min: 0 },
  vatAmount: { type: Number, min: 0 }
}, { _id: false });

const StockRequestSchema = new mongoose.Schema({
  items: { type: [StockRequestItemSchema], default: [] },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  productName: { type: String, required: true, trim: true },
  store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
  storeName: { type: String, trim: true },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, enum: MEASURE_UNITS, default: 'бр.' },
  priority: { type: String, enum: STOCK_REQUEST_PRIORITIES, default: 'normal' },
  status: { type: String, enum: STOCK_REQUEST_STATUSES, default: 'pending' },
  notes: { type: String, trim: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestedByName: { type: String, trim: true },
  requestNumber: { type: String, trim: true },
  referenceCode: { type: String, trim: true },
  storeSequence: { type: Number, min: 1 },
  globalSequence: { type: Number, min: 1 },
  history: [{
    status: { type: String, enum: STOCK_REQUEST_STATUSES },
    comment: { type: String, trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedByName: { type: String, trim: true },
    updatedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

StockRequestSchema.pre('validate', function(next) {
  if ((!Array.isArray(this.items) || this.items.length === 0) && this.productName) {
    this.items = [{
      product: this.product,
      productName: this.productName,
      quantity: this.quantity || 1,
      unit: this.unit || 'бр.'
    }];
  }

  if (Array.isArray(this.items) && this.items.length > 0) {
    const primaryItem = this.items[0];
    if (!this.productName && primaryItem.productName) {
      this.productName = primaryItem.productName;
    }
    if (!this.quantity && primaryItem.quantity) {
      this.quantity = primaryItem.quantity;
    }
    if (!this.product && primaryItem.product) {
      this.product = primaryItem.product;
    }
    if (!this.unit && primaryItem.unit) {
      this.unit = primaryItem.unit;
    }
  }

  next();
});

StockRequestSchema.index({ status: 1, priority: 1 });
StockRequestSchema.index({ store: 1 });
StockRequestSchema.index({ requestedBy: 1 });
StockRequestSchema.index({ requestNumber: 1 });

const StockRequest = mongoose.model('StockRequest', StockRequestSchema);

const normalizeEmailRecipients = (input) => {
  if (!input) {
    return [];
  }

  let list = [];
  if (Array.isArray(input)) {
    list = input;
  } else if (typeof input === 'string') {
    list = input.split(/[,;]/);
  } else {
    return [];
  }

  return list
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter((entry) => entry && entry.includes('@'));
};

const resolveItemsForEmail = (request) => {
  if (Array.isArray(request.items) && request.items.length > 0) {
    return request.items.map((item) => ({
      ...item,
      unit: item.unit || request.unit || 'бр.'
    }));
  }
  if (request.productName) {
    return [{
      productName: request.productName,
      quantity: request.quantity,
      product: request.product,
      unit: request.unit || 'бр.'
    }];
  }
  return [];
};

const buildStockRequestEmailContent = ({ request, storeDoc, requester, clientUrl }) => {
  const storeName = storeDoc?.name || request.storeName || 'Непосочен магазин';
  const requesterName = requester ? getUserDisplayName(requester) : (request.requestedByName || 'Неизвестен потребител');
  const requestId = request._id?.toString() || '';
  const shortId = requestId.slice(-6) || requestId;
  const items = resolveItemsForEmail(request);
  const itemsRows = items.map((item, index) => ({
    line: `${index + 1}. ${item.productName || 'Непосочен продукт'} — ${item.quantity || 0} ${item.unit || 'бр.'}`
  }));

  const requestLink = clientUrl ? `${clientUrl.replace(/\/$/, '')}/requests` : null;

  const textLines = [
    `Нова заявка за стока (${shortId})`,
    `Магазин: ${storeName}`,
    `Приоритет: ${request.priority}`,
    `Подадена от: ${requesterName}`,
    '',
    'Продукти:'
  ];
  itemsRows.forEach((row) => textLines.push(row.line));
  if (request.notes) {
    textLines.push('', `Бележка: ${request.notes}`);
  }
  if (requestLink) {
    textLines.push('', `Преглед: ${requestLink}`);
  }

  const htmlItems = items
    .map((item, idx) => (
      `<tr>
        <td style="padding:4px 8px;border:1px solid #ddd;">${idx + 1}</td>
        <td style="padding:4px 8px;border:1px solid #ddd;">${item.productName || 'Непосочен продукт'}</td>
        <td style="padding:4px 8px;border:1px solid #ddd;">${item.quantity || 0} ${item.unit || 'бр.'}</td>
      </tr>`
    ))
    .join('');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111;">
      <h2>Нова заявка за стока (${shortId})</h2>
      <p><strong>Магазин:</strong> ${storeName}</p>
      <p><strong>Приоритет:</strong> ${request.priority}</p>
      <p><strong>Подадена от:</strong> ${requesterName}</p>
      <table style="border-collapse:collapse;width:100%;margin-top:16px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:4px 8px;border:1px solid #ddd;">#</th>
            <th style="text-align:left;padding:4px 8px;border:1px solid #ddd;">Продукт</th>
            <th style="text-align:left;padding:4px 8px;border:1px solid #ddd;">Количество</th>
          </tr>
        </thead>
        <tbody>
          ${htmlItems}
        </tbody>
      </table>
      ${request.notes ? `<p><strong>Бележка:</strong> ${request.notes}</p>` : ''}
      ${requestLink ? `<p><a href="${requestLink}" target="_blank" rel="noreferrer">Отвори заявката в системата</a></p>` : ''}
    </div>
  `;

  return {
    subject: `Нова заявка за стока (${storeName})`,
    text: textLines.join('\n'),
    html
  };
};

const escapeHtml = (value = '') => {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

const formatMultilineHtml = (value = '') => {
  return escapeHtml(value).replace(/\r?\n/g, '<br />');
};

const splitFreeformList = (value) => {
  if (typeof value !== 'string') {
    return [];
  }
  return value
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
};

const parseNumericValue = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const normalized = value.replace(',', '.').trim();
    if (!normalized) {
      return null;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const formatCurrencyBg = (value) => {
  const num = parseNumericValue(value);
  const amount = num === null ? 0 : num;
  return `${amount.toFixed(2)} лв`;
};

const TRANSFER_TYPE_LABELS = {
  transfer: 'Трансфер между магазини',
  writeoff: 'Изписване на брак',
  damaged: 'Счупена стока',
  defective: 'Дефектна стока',
  lost: 'Загубена стока'
};

const resolveTransferStoreName = (storeDoc, fallback = 'Централен склад') => {
  if (!storeDoc) {
    return fallback;
  }
  if (typeof storeDoc === 'string') {
    return storeDoc;
  }
  if (typeof storeDoc === 'object') {
    return storeDoc.name || fallback;
  }
  return fallback;
};

const resolveTransferItemPricing = (item = {}) => {
  const asNumber = (value) => {
    if (value === undefined || value === null || value === '') {
      return null;
    }
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };

  const product = typeof item.product === 'object' ? item.product : null;
  const candidateValues = [
    item.unitPrice,
    item.price,
    product?.unitPrice,
    product?.sellPrice,
    product?.price?.retail,
    product?.price?.gross,
    product?.price?.withVAT,
    product?.price?.purchase,
    product?.costPrice
  ];

  let unitNet = null;
  for (const candidate of candidateValues) {
    const numeric = asNumber(candidate);
    if (numeric !== null) {
      unitNet = numeric;
      break;
    }
  }

  if (unitNet === null) {
    unitNet = 0;
  }

  const quantity = Number(item.quantity) || 0;
  const vatRate = VAT_PERCENT / 100;
  const unitGross = Number((unitNet * (1 + vatRate)).toFixed(2));
  const lineNet = Number((unitNet * quantity).toFixed(2));
  const lineGross = Number((unitGross * quantity).toFixed(2));
  const vatAmount = Number((lineGross - lineNet).toFixed(2));

  return { unitNet, unitGross, lineNet, lineGross, vatAmount };
};

const buildTransferEmailContent = ({ transfer, clientUrl = '', customMessage = '' }) => {
  if (!transfer) {
    return { subject: 'Трансфер', text: '', html: '' };
  }

  const transferNumber = transfer.transferNumber
    || (transfer._id ? transfer._id.toString().slice(-6) : 'операция');
  const typeLabel = TRANSFER_TYPE_LABELS[transfer.type] || 'Операция';
  const fromStoreName = resolveTransferStoreName(transfer.fromStore);
  const toStoreName = transfer.type === 'transfer'
    ? resolveTransferStoreName(transfer.toStore)
    : typeLabel;
  const formattedDate = transfer.createdAt
    ? new Date(transfer.createdAt).toLocaleString('bg-BG')
    : '—';
  const transferLink = clientUrl
    ? `${clientUrl.replace(/\/$/, '')}/inventory?tab=1`
    : null;

  const items = Array.isArray(transfer.items)
    ? transfer.items.map((item, index) => {
        const productName = item.product?.name || item.productName || `Артикул ${index + 1}`;
        const sku = item.product?.sku;
        const unit = item.unit || item.product?.unitOfMeasure || 'бр.';
        const quantity = Number(item.quantity) || 0;
        const pricing = resolveTransferItemPricing(item);
        return {
          index: index + 1,
          productName,
          sku,
          unit,
          quantity,
          reason: item.reason,
          ...pricing
        };
      })
    : [];

  const totals = items.reduce((acc, item) => {
    acc.net += item.lineNet;
    acc.vat += item.vatAmount;
    acc.gross += item.lineGross;
    return acc;
  }, { net: 0, vat: 0, gross: 0 });

  const textLines = [
    `Трансфер № ${transferNumber}`,
    `Тип: ${typeLabel}`,
    `Изпращащ магазин: ${fromStoreName}`,
    `Получаващ магазин: ${toStoreName}`,
    `Дата: ${formattedDate}`,
    ''
  ];

  if (items.length > 0) {
    textLines.push('Артикули:');
    items.forEach((item) => {
      textLines.push(`${item.index}. ${item.productName} — ${item.quantity} ${item.unit} × ${formatCurrencyBg(item.unitGross)} = ${formatCurrencyBg(item.lineGross)}`);
    });
  } else {
    textLines.push('Няма артикули за този трансфер.');
  }

  if (transfer.notes) {
    textLines.push('', `Бележка: ${transfer.notes}`);
  }

  if (customMessage) {
    textLines.push('', `Допълнително съобщение: ${customMessage}`);
  }

  textLines.push(
    '',
    'Обобщение:',
    `  - Данъчна основа: ${formatCurrencyBg(totals.net)}`,
    `  - ДДС (${VAT_PERCENT}%): ${formatCurrencyBg(totals.vat)}`,
    `  - Общо: ${formatCurrencyBg(totals.gross)}`
  );

  if (transferLink) {
    textLines.push('', `Преглед в системата: ${transferLink}`);
  }

  const htmlRows = items.length > 0
    ? items.map((item) => (
        `<tr>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;">${item.index}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;">
            <div style="font-weight:600;color:#0f172a;">${escapeHtml(item.productName)}</div>
            ${item.sku ? `<div style="font-size:12px;color:#475569;">SKU: ${escapeHtml(item.sku)}</div>` : ''}
            ${item.reason ? `<div style="font-size:12px;color:#94a3b8;">${escapeHtml(item.reason)}</div>` : ''}
          </td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;">${item.quantity} ${escapeHtml(item.unit)}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:right;">${formatCurrencyBg(item.unitGross)}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${formatCurrencyBg(item.lineGross)}</td>
        </tr>`
      )).join('')
    : '<tr><td colspan="5" style="padding:12px;border:1px solid #e2e8f0;text-align:center;color:#94a3b8;">Няма артикули за показване</td></tr>';

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a;">
      <h2 style="margin:0 0 12px;">Трансфер № ${escapeHtml(transferNumber)}</h2>
      <p style="margin:4px 0;"><strong>Тип:</strong> ${escapeHtml(typeLabel)}</p>
      <p style="margin:4px 0;"><strong>Изпращащ магазин:</strong> ${escapeHtml(fromStoreName)}</p>
      <p style="margin:4px 0;"><strong>Получаващ магазин:</strong> ${escapeHtml(toStoreName)}</p>
      <p style="margin:4px 0 16px;"><strong>Дата:</strong> ${escapeHtml(formattedDate)}</p>
      <table style="border-collapse:collapse;width:100%;margin-bottom:16px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;">#</th>
            <th style="text-align:left;padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;">Продукт</th>
            <th style="text-align:left;padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;">Количество</th>
            <th style="text-align:right;padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;">Ед. цена (с ДДС)</th>
            <th style="text-align:right;padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;">Стойност</th>
          </tr>
        </thead>
        <tbody>
          ${htmlRows}
        </tbody>
      </table>
      <div style="margin-bottom:16px;padding:12px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;">
        <div style="display:flex;justify-content:space-between;">
          <span>Данъчна основа</span>
          <strong>${formatCurrencyBg(totals.net)}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:4px;">
          <span>ДДС (${VAT_PERCENT}%)</span>
          <strong>${formatCurrencyBg(totals.vat)}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:16px;">
          <span>Общо</span>
          <strong>${formatCurrencyBg(totals.gross)}</strong>
        </div>
      </div>
      ${transfer.notes ? `<p style="margin:8px 0;"><strong>Бележка:</strong> ${formatMultilineHtml(transfer.notes)}</p>` : ''}
      ${customMessage ? `<p style="margin:8px 0;"><strong>Допълнително съобщение:</strong> ${formatMultilineHtml(customMessage)}</p>` : ''}
      ${transferLink ? `<p style="margin:12px 0;"><a href="${transferLink}" target="_blank" rel="noreferrer" style="color:#2563eb;">Отвори трансфера в системата</a></p>` : ''}
    </div>
  `;

  return {
    subject: `Трансфер № ${transferNumber} (${fromStoreName} -> ${toStoreName})`,
    text: textLines.join('\n'),
    html
  };
};

const formatProtocolProductLineServer = (product) => {
  if (!product) {
    return '';
  }
  if (typeof product === 'string') {
    return product.trim();
  }
  const name = (product.name || product.productName || '').trim() || 'Продукт';
  const qty = parseNumericValue(product.quantity);
  const unit = parseNumericValue(product.unitPrice);
  const total = parseNumericValue(product.totalWithVAT);
  const segments = [name];
  if (qty !== null) {
    segments.push(`количество: ${qty % 1 === 0 ? qty : qty.toFixed(2)}`);
  }
  if (unit !== null) {
    segments.push(`ед. цена (без ДДС): ${unit.toFixed(2)} лв`);
  }
  if (total !== null) {
    segments.push(`общо (с ДДС): ${total.toFixed(2)} лв`);
  }
  return segments.join(' | ');
};

const computeProtocolTotalsServer = (products = [], vatPercent = 20) => {
  if (!Array.isArray(products) || products.length === 0) {
    return null;
  }
  const netSum = products.reduce((sum, product) => {
    const qty = parseNumericValue(product?.quantity);
    const unit = parseNumericValue(product?.unitPrice);
    if (qty === null || unit === null) {
      return sum;
    }
    return sum + qty * unit;
  }, 0);
  const manualTotal = products.reduce((sum, product) => {
    const total = parseNumericValue(product?.totalWithVAT);
    if (total === null) {
      return sum;
    }
    return sum + total;
  }, 0);
  const net = Number(netSum.toFixed(2));
  const autoVat = Number((net * vatPercent / 100).toFixed(2));
  const autoTotal = Number((net + autoVat).toFixed(2));
  if (manualTotal > 0) {
    const manualRounded = Number(manualTotal.toFixed(2));
    const derivedVat = Number((manualRounded - net).toFixed(2));
    return { net, vat: derivedVat < 0 ? 0 : derivedVat, total: manualRounded };
  }
  return { net, vat: autoVat, total: autoTotal };
};

const parseProtocolNumberInput = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const normalized = value.replace(',', '.').trim();
    if (!normalized) {
      return null;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const formatProtocolProductSummaryLine = (product) => {
  if (!product) {
    return '';
  }
  if (typeof product === 'string') {
    return product.trim();
  }
  const name = (product.name || product.productName || '').trim() || 'Продукт';
  const qty = parseProtocolNumberInput(product.quantity ?? product.qty);
  const unitPrice = parseProtocolNumberInput(product.unitPrice ?? product.price);
  const total = parseProtocolNumberInput(product.totalWithVAT ?? product.total ?? product.totalPrice);
  const segments = [name];
  if (qty !== null) {
    const qtyLabel = Number.isInteger(qty) ? qty.toString() : qty.toFixed(2);
    segments.push(`количество: ${qtyLabel}`);
  }
  if (unitPrice !== null) {
    segments.push(`ед. цена (без ДДС): ${unitPrice.toFixed(2)} лв`);
  }
  if (total !== null) {
    segments.push(`общо (с ДДС): ${total.toFixed(2)} лв`);
  }
  return segments.join(' | ');
};

const buildProtocolEmailSummary = (protocol = {}) => {
  if (!protocol || typeof protocol !== 'object') {
    return '';
  }

  const lines = [];
  const addLine = (label, rawValue) => {
    if (rawValue === undefined || rawValue === null) {
      return;
    }
    const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue;
    if (value && String(value).length) {
      lines.push(`${label}: ${value}`);
    }
  };

  addLine('Протокол №', protocol.protocolNumber || '—');
  addLine('Дата', protocol.protocolDate || new Date().toISOString().split('T')[0]);
  addLine('Фактура', protocol.referenceInvoice);
  addLine('Тема', protocol.subject);
  addLine('Място', protocol.location);

  const participants = Array.isArray(protocol.participantLines) && protocol.participantLines.length
    ? protocol.participantLines
    : splitFreeformList(protocol.participants);
  if (participants.length) {
    lines.push('Участници:');
    participants.forEach((entry, index) => {
      lines.push(`  ${index + 1}. ${entry}`);
    });
  }

  const products = Array.isArray(protocol.products)
    ? protocol.products
        .map((item) => formatProtocolProductLineServer(item))
        .filter((line) => line && line.trim())
    : [];
  if (products.length) {
    lines.push('Продукти:');
    products.forEach((entry, index) => {
      lines.push(`  ${index + 1}. ${entry}`);
    });
  }

  const totals = protocol.totals || computeProtocolTotalsServer(protocol.products);
  if (totals && (totals.net || totals.vat || totals.total)) {
    lines.push('Финансово обобщение:');
    lines.push(`  - Данъчна основа: ${formatCurrencyBg(totals.net)}`);
    lines.push(`  - ДДС (${VAT_PERCENT}%): ${formatCurrencyBg(totals.vat)}`);
    lines.push(`  - Сума за плащане: ${formatCurrencyBg(totals.total)}`);
  }

  const signatories = Array.isArray(protocol.signatoryNames) && protocol.signatoryNames.length
    ? protocol.signatoryNames
    : (Array.isArray(protocol.signatories)
      ? protocol.signatories.map((sig) => (typeof sig === 'string' ? sig : sig?.name)).filter(Boolean)
      : []);
  if (signatories.length) {
    lines.push('Подписващи:');
    signatories.forEach((entry, index) => {
      lines.push(`  ${index + 1}. ${entry}`);
    });
  }

  const addBlock = (label, rawValue) => {
    if (typeof rawValue === 'string' && rawValue.trim()) {
      lines.push(`${label}:`);
      lines.push(rawValue.trim());
    }
  };

  addBlock('Описание / дневен ред', protocol.agenda);
  addBlock('Решения и действия', protocol.decisions);
  addBlock('Бележки', protocol.notes);

  return lines.join('\n');
};

const getParticipantDisplayLabelServer = (participant = {}) => {
  if (!participant || typeof participant !== 'object') {
    return '';
  }
  if (participant.type === 'company') {
    return participant.companyName || participant.clientLabel || participant.fullName || 'Фирма';
  }
  const personName = typeof participant.fullName === 'string' && participant.fullName.trim()
    ? participant.fullName
    : `${participant.firstName || ''} ${participant.lastName || ''}`.trim();
  return personName || participant.clientLabel || participant.companyName || 'Участник';
};

const buildProtocolEmailHtml = (protocol = {}) => {
  if (!protocol || typeof protocol !== 'object') {
    return '';
  }

  const sectionStyle = 'border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px;margin-bottom:16px;background:#fff;';
  const labelStyle = 'font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#94a3b8;margin-bottom:6px;';
  const tagStyle = 'display:inline-flex;align-items:center;font-size:10px;color:#334155;background:#eef2ff;border-radius:999px;padding:2px 8px;text-transform:uppercase;';

  const metaItems = [
    { label: '№ на протокол', value: protocol.protocolNumber || '—' },
    { label: 'Дата', value: protocol.protocolDate || new Date().toISOString().split('T')[0] },
    protocol.referenceInvoice ? { label: 'Фактура', value: protocol.referenceInvoice } : null,
    protocol.subject ? { label: 'Тема / повод', value: protocol.subject } : null,
    protocol.location ? { label: 'Място / адрес', value: protocol.location } : null
  ].filter(Boolean);

  const metaHtml = metaItems.length ? `
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:8px;">
      ${metaItems.map((item) => `
        <div style="flex:1 1 220px;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;background:linear-gradient(135deg,#f8fafc,#fff);">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#94a3b8;margin-bottom:4px;">${escapeHtml(item.label)}</div>
          <div style="font-size:14px;font-weight:600;color:#0f172a;">${escapeHtml(String(item.value))}</div>
        </div>
      `).join('')}
    </div>
  ` : '';

  const participantEntries = Array.isArray(protocol.participantEntries) ? protocol.participantEntries : [];
  let participantsHtml = '';
  if (participantEntries.length) {
    const rowsHtml = participantEntries.map((participant, index) => {
      if (!participant) {
        return '';
      }
      const name = getParticipantDisplayLabelServer(participant) || `Участник ${index + 1}`;
      const typeLabel = participant.type === 'company' ? 'Фирма' : 'Физ. лице';
      const identifierLabel = participant.type === 'company' ? 'ДДС / ЕИК' : 'Документ';
      const identifierValue = participant.type === 'company'
        ? (participant.vatNumber || participant.identifier || '')
        : (participant.identifier || participant.vatNumber || '');
      const detailChips = [];
      if (identifierValue) {
        detailChips.push(`<span style="${tagStyle}"><strong style="font-weight:600;margin-right:4px;color:#0f172a;">${identifierLabel}:</strong> ${escapeHtml(String(identifierValue))}</span>`);
      }
      if (participant.representative) {
        detailChips.push(`<span style="${tagStyle}"><strong style="font-weight:600;margin-right:4px;color:#0f172a;">МОЛ:</strong> ${escapeHtml(participant.representative)}</span>`);
      }
      const roleBlock = participant.role
        ? `<div style="font-weight:600;margin-bottom:4px;color:#0f172a;">${escapeHtml(participant.role)}</div>`
        : '';
      const contactBlock = participant.contact
        ? `<div style="font-size:12px;color:#475569;line-height:1.4;">${formatMultilineHtml(participant.contact)}</div>`
        : '<span style="color:#cbd5f5;">—</span>';
      const addressBlock = participant.address
        ? `<div style="font-size:12px;color:#475569;line-height:1.4;">${formatMultilineHtml(participant.address)}</div>`
        : '<span style="color:#cbd5f5;">—</span>';
      return `
        <tr>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;font-weight:600;width:28px;color:#0f172a;">${index + 1}</td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="font-weight:600;color:#0f172a;">${escapeHtml(name)}</span>
              <span style="${tagStyle}">${escapeHtml(typeLabel)}</span>
            </div>
            ${detailChips.length ? `<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;">${detailChips.join('')}</div>` : ''}
          </td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;width:35%;">
            ${roleBlock}
            ${contactBlock}
          </td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;width:30%;">
            ${addressBlock}
          </td>
        </tr>
      `;
    }).filter(Boolean).join('');

    participantsHtml = rowsHtml ? `
      <div style="${sectionStyle}">
        <div style="${labelStyle}">Участници</div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#f8fafc;color:#64748b;text-transform:uppercase;font-size:10px;">
              <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e8f0;width:28px;">#</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e8f0;">Име и данни</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e8f0;">Роля и контакти</th>
              <th style="padding:8px;text-align:left;border-bottom:1px solid #e2e8f0;">Адрес</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    ` : '';
  }

  if (!participantsHtml) {
    const participantLines = Array.isArray(protocol.participantLines) && protocol.participantLines.length
      ? protocol.participantLines
      : splitFreeformList(protocol.participants);
    if (participantLines.length) {
      participantsHtml = `
        <div style="${sectionStyle}">
          <div style="${labelStyle}">Участници</div>
          <ol style="margin:0;padding-left:18px;color:#0f172a;">
            ${participantLines.map((entry) => `<li style="margin-bottom:4px;">${escapeHtml(entry)}</li>`).join('')}
          </ol>
        </div>
      `;
    }
  }

  const products = Array.isArray(protocol.products) ? protocol.products : [];
  const productRows = products.map((product, index) => {
    if (!product) {
      return '';
    }
    const name = (product.name || product.productName || '').trim() || `Продукт ${index + 1}`;
    const quantity = parseNumericValue(product.quantity);
    const unitPrice = parseNumericValue(product.unitPrice);
    const totalNet = parseNumericValue(product.totalNet);
    return `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;text-align:center;">${index + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(name)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${quantity === null ? '—' : (Number.isInteger(quantity) ? quantity : quantity.toFixed(2))}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${unitPrice === null ? '—' : `${unitPrice.toFixed(2)} лв`}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${totalNet === null ? '—' : `${totalNet.toFixed(2)} лв`}</td>
      </tr>
    `;
  }).filter(Boolean).join('');

  const productsHtml = productRows ? `
    <div style="${sectionStyle}">
      <div style="${labelStyle}">Продукти</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f8fafc;color:#64748b;text-transform:uppercase;font-size:10px;">
            <th style="padding:8px;border-bottom:1px solid #e2e8f0;width:32px;text-align:center;">#</th>
            <th style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:left;">Продукт</th>
            <th style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">Количество</th>
            <th style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">Ед. цена (без ДДС)</th>
            <th style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">Общо (без ДДС)</th>
          </tr>
        </thead>
        <tbody>
          ${productRows}
        </tbody>
      </table>
    </div>
  ` : '';

  const totals = protocol.totals || computeProtocolTotalsServer(protocol.products || []);
  const totalsHtml = totals ? `
    <div style="${sectionStyle}">
      <div style="${labelStyle}">Финансово обобщение</div>
      <div style="display:flex;flex-direction:column;gap:10px;align-items:flex-end;">
        <div style="display:inline-block;border:1px dashed #cbd5f5;border-radius:12px;padding:10px 16px;background:#f8fafc;min-width:180px;">
          <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.4px;">Данъчна основа</div>
          <div style="font-size:16px;font-weight:700;color:#0f172a;">${formatCurrencyBg(totals.net)}</div>
        </div>
        <div style="display:inline-block;border:1px dashed #cbd5f5;border-radius:12px;padding:10px 16px;background:#f8fafc;min-width:180px;">
          <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.4px;">ДДС (${VAT_PERCENT}%)</div>
          <div style="font-size:16px;font-weight:700;color:#0f172a;">${formatCurrencyBg(totals.vat)}</div>
        </div>
        <div style="display:inline-block;border:1px dashed #cbd5f5;border-radius:12px;padding:10px 16px;background:#f8fafc;min-width:180px;">
          <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.4px;">Сума за плащане</div>
          <div style="font-size:16px;font-weight:700;color:#2563eb;">${formatCurrencyBg(totals.total)}</div>
        </div>
      </div>
    </div>
  ` : '';

  const infoBlocks = [
    { label: 'Описание / дневен ред', value: protocol.agenda },
    { label: 'Решения и действия', value: protocol.decisions },
    { label: 'Бележки', value: protocol.notes }
  ].filter((block) => typeof block.value === 'string' && block.value.trim());

  const infoHtml = infoBlocks.length ? `
    <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px;">
      ${infoBlocks.map((block) => `
        <div style="${sectionStyle}">
          <div style="${labelStyle}">${escapeHtml(block.label)}</div>
          <div style="font-size:13px;color:#1f2937;line-height:1.5;">${formatMultilineHtml(block.value.trim())}</div>
        </div>
      `).join('')}
    </div>
  ` : '';

  const signatories = (Array.isArray(protocol.signatoryNames) && protocol.signatoryNames.length
    ? protocol.signatoryNames
    : (Array.isArray(protocol.signatories)
      ? protocol.signatories.map((sig) => (typeof sig === 'string' ? sig : sig?.name)).filter(Boolean)
      : [])
  ) || [];
  const signatoriesHtml = signatories.length ? `
    <div style="${sectionStyle}">
      <div style="${labelStyle}">Подписващи</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          ${signatories.map((sig, index) => `
            <tr>
              <td style="padding:8px 4px;width:40%;font-weight:600;color:#0f172a;">${index + 1}. ${escapeHtml(sig)}</td>
              <td style="padding:8px 4px;width:60%;color:#475569;">Подпис: ______________________________</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  ` : '';

  const bodySections = [
    metaHtml,
    participantsHtml,
    productsHtml,
    totalsHtml,
    infoHtml,
    signatoriesHtml
  ].filter(Boolean);

  if (!bodySections.length) {
    return '';
  }

  return `
    <div style="border:1px solid #e2e8f0;border-radius:18px;padding:20px;background:#ffffff;box-shadow:0 10px 30px rgba(15,23,42,0.08);">
      <div style="text-align:center;margin-bottom:18px;">
        <div style="font-size:24px;font-weight:700;color:#0f172a;letter-spacing:0.8px;">ПРОТОКОЛ</div>
        ${protocol.subject ? `<div style="font-size:14px;color:#475569;margin-top:4px;">${escapeHtml(protocol.subject)}</div>` : ''}
      </div>
      ${bodySections.join('\n')}
    </div>
  `;
};

const buildProtocolEmailContent = ({ protocol = {}, message = '', author }) => {
  const summary = buildProtocolEmailSummary(protocol);
  const structuredHtml = buildProtocolEmailHtml(protocol);
  const textSections = [];
  if (typeof message === 'string' && message.trim()) {
    textSections.push(message.trim());
  }
  if (summary) {
    textSections.push(summary);
  }
  if (author) {
    textSections.push(`Изпратено от: ${author}`);
  }

  const text = textSections.join('\n\n');

  const htmlSections = [];
  if (typeof message === 'string' && message.trim()) {
    htmlSections.push(`<p>${formatMultilineHtml(message.trim())}</p>`);
  }
  if (structuredHtml) {
    htmlSections.push(structuredHtml);
  } else if (summary) {
    htmlSections.push(`
      <pre style="background:#f5f7fb;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-family:'Fira Code',Consolas,monospace;white-space:pre-wrap;line-height:1.5;">
${escapeHtml(summary)}
      </pre>
    `);
  }
  if (author) {
    htmlSections.push(`<p style="margin-top:16px;">Изпратено от: <strong>${escapeHtml(author)}</strong></p>`);
  }

  const html = `
    <div style="font-family:Arial,sans-serif;color:#0f172a;">
      ${htmlSections.join('\n      ')}
    </div>
  `;

  return { text, html };
};

const parseNonNegativePrice = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return Number(num.toFixed(2));
};

const normalizeRequestNumber = (value) => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.toUpperCase();
};

const prepareStockRequestItems = async ({ rawItems, fallbackProductId, fallbackProductName, fallbackQuantity, fallbackUnit }) => {
  const workingItems = Array.isArray(rawItems) ? rawItems.slice() : [];
  if (!workingItems.length) {
    const hasFallback = fallbackProductId || (typeof fallbackProductName === 'string' && fallbackProductName.trim());
    if (hasFallback) {
      workingItems.push({
        productId: fallbackProductId,
        productName: fallbackProductName,
        quantity: fallbackQuantity,
        unit: normalizeUnit(fallbackUnit)
      });
    }
  }

  if (!workingItems.length) {
    const err = new Error('Добавете поне един продукт в заявката');
    err.statusCode = 400;
    throw err;
  }

  const normalizedInputs = workingItems.map((item) => ({
    productId: item.productId || item.product?._id || item.product,
    productName: item.productName || item.name,
    quantity: item.quantity,
    unit: item.unit,
    notes: item.notes,
    unitPriceNet: item.unitPriceNet,
    unitPriceGross: item.unitPriceGross,
    totalNet: item.totalNet,
    totalWithVAT: item.totalWithVAT,
    vatAmount: item.vatAmount
  }));

  const productIdSet = new Set(
    normalizedInputs
      .map((item) => {
        if (!item.productId) {
          return null;
        }
        const candidateId = item.productId.toString();
        return mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : null;
      })
      .filter(Boolean)
  );

  const productDocs = productIdSet.size
    ? await Product.find({ _id: { $in: Array.from(productIdSet) } }).select('name sku barcode')
    : [];
  const productMap = new Map(productDocs.map((doc) => [doc._id.toString(), doc]));

  const normalizedItems = [];

  for (let i = 0; i < normalizedInputs.length; i += 1) {
    const item = normalizedInputs[i];
    const quantityNumber = Number(item.quantity);
    if (!Number.isFinite(quantityNumber) || quantityNumber <= 0) {
      const err = new Error(`Количеството за продукт ${i + 1} трябва да е положително число`);
      err.statusCode = 400;
      throw err;
    }

    let productDoc = null;
    if (item.productId) {
      const productIdString = item.productId.toString();
      if (!mongoose.Types.ObjectId.isValid(productIdString)) {
        const err = new Error(`Невалиден продукт за ред ${i + 1}`);
        err.statusCode = 400;
        throw err;
      }
      productDoc = productMap.get(productIdString);
      if (!productDoc) {
        const err = new Error(`Продуктът за ред ${i + 1} не е намерен`);
        err.statusCode = 404;
        throw err;
      }
    }

    const finalProductName = (productDoc?.name || item.productName || '').trim();
    if (!finalProductName) {
      const err = new Error(`Името на продукт ${i + 1} е задължително`);
      err.statusCode = 400;
      throw err;
    }

    const normalizedUnit = normalizeUnit(item.unit);

    const unitPriceNet = parseNonNegativePrice(item.unitPriceNet);
    const unitPriceGross = parseNonNegativePrice(item.unitPriceGross);
    const totalNet = parseNonNegativePrice(item.totalNet);
    const totalWithVAT = parseNonNegativePrice(item.totalWithVAT);
    const vatAmount = parseNonNegativePrice(item.vatAmount);

    const resolvedTotalNet = totalNet ?? (unitPriceNet !== null ? Number((unitPriceNet * quantityNumber).toFixed(2)) : null);
    const resolvedTotalGross = totalWithVAT ?? (unitPriceGross !== null ? Number((unitPriceGross * quantityNumber).toFixed(2)) : null);
    const resolvedUnitNet = unitPriceNet ?? (resolvedTotalNet !== null ? Number((resolvedTotalNet / quantityNumber).toFixed(2)) : null);
    const resolvedUnitGross = unitPriceGross ?? (resolvedTotalGross !== null ? Number((resolvedTotalGross / quantityNumber).toFixed(2)) : null);
    const resolvedVatAmount = vatAmount ?? (
      resolvedTotalGross !== null && resolvedTotalNet !== null
        ? Number((resolvedTotalGross - resolvedTotalNet).toFixed(2))
        : null
    );

    const normalizedItem = {
      product: productDoc?._id,
      productName: finalProductName,
      quantity: quantityNumber,
      unit: normalizedUnit,
      notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : undefined
    };

    if (resolvedUnitNet !== null) {
      normalizedItem.unitPriceNet = resolvedUnitNet;
    }
    if (resolvedUnitGross !== null) {
      normalizedItem.unitPriceGross = resolvedUnitGross;
    }
    if (resolvedTotalNet !== null) {
      normalizedItem.totalNet = resolvedTotalNet;
    }
    if (resolvedTotalGross !== null) {
      normalizedItem.totalWithVAT = resolvedTotalGross;
    }
    if (resolvedVatAmount !== null) {
      normalizedItem.vatAmount = resolvedVatAmount;
    }

    normalizedItems.push(normalizedItem);
  }

  if (!normalizedItems.length) {
    const err = new Error('Добавете поне един продукт в заявката');
    err.statusCode = 400;
    throw err;
  }

  return {
    normalizedItems,
    primaryItem: normalizedItems[0]
  };
};

// Order Schema for sales/purchases
const OrderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  type: { type: String, enum: ['sale', 'purchase', 'return'], default: 'sale' },
  store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
  customer: {
    name: String,
    email: String,
    phone: String,
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: '' }
    }
  },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true },
    price: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true }
  }],
  subtotal: { type: Number, required: true },
  tax: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  paymentMethod: { 
    type: String, 
    enum: ['cash', 'card', 'bank_transfer', 'other'], 
    default: 'cash' 
  },
  paymentStatus: { 
    type: String, 
    enum: ['pending', 'paid', 'partial', 'refunded'], 
    default: 'paid' 
  },
  status: { 
    type: String, 
    enum: ['draft', 'confirmed', 'shipped', 'delivered', 'cancelled'], 
    default: 'confirmed' 
  },
  notes: String,
  salesperson: String,
  processedAt: { type: Date, default: Date.now }
}, { timestamps: true });

// Customer Schema
const CustomerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    required: false,
    trim: true
  },
  contactPerson: {
    type: String,
    trim: true,
    default: ''
  },
  customerType: {
    type: String,
    enum: ['individual', 'corporate'],
    default: 'individual'
  },
  taxNumber: {
    type: String,
    trim: true,
    default: ''
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  },
  address: {
    street: { type: String, default: '' },
    city: { type: String, default: '' },
    postalCode: { type: String, default: '' },
    country: { type: String, default: '' }
  },
  loyaltyTier: {
    type: String,
    enum: ['bronze', 'silver', 'gold', 'platinum'],
    default: 'bronze'
  },
  totalSpent: {
    type: Number,
    default: 0
  },
  totalOrders: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, default: null }
}, { timestamps: true });

CustomerSchema.index({ email: 1 }, { unique: true, sparse: true });

const Customer = mongoose.model('Customer', CustomerSchema);

// Stores API Routes
// Get all stores
app.get('/api/v1/stores', protect, async (req, res) => {
  try {

    let stores;
    const activeStoreFilter = {
      $or: [
        { isActive: { $exists: false } },
        { isActive: { $ne: false } }
      ]
    };
    const managerStoreId = req.user.store || req.user.storeId;
    const canViewSensitiveData = req.user.role === 'admin';
    
    if (req.user.role === 'admin') {
      // Админът вижда всички магазини
      stores = await Store.find(activeStoreFilter).sort({ name: 1 });

    } else if (req.user.role === 'manager' && managerStoreId) {
      // Мениджърът вижда само своя магазин
      stores = await Store.find({ _id: managerStoreId, ...activeStoreFilter });

    } else {
      // Други роли или мениджър без магазин - няма достъп
      stores = [];

    }

    // Подготвяме структури за Totals и fallback
    const storeTotals = {};
    let inventoryEntries = [];
    if (stores.length > 0) {
      const storeIds = stores.map(store => store._id);
      inventoryEntries = await Inventory.find({ store: { $in: storeIds } })
        .populate('product');
        // Стъпка 1: агрегиране от Inventory
        for (const entry of inventoryEntries) {
          const storeId = entry.store?.toString();
          if (!storeId) continue;

          if (!storeTotals[storeId]) {
            storeTotals[storeId] = {
              totalUnits: 0,
              totalValue: 0,
              productIds: new Set()
            };
          }

          const safeQuantity = typeof entry.quantity === 'number' ? entry.quantity : 0;
          const price = resolveSellPrice(entry.product);

          storeTotals[storeId].totalUnits += safeQuantity;
          storeTotals[storeId].totalValue += safeQuantity * price;
          if (entry.product?._id) {
            storeTotals[storeId].productIds.add(entry.product._id.toString());
          }
        }
    }

      // Стъпка 2: идентифициране на магазини без Inventory данни и събиране на нужните продукти
      const fallbackInventoryByStore = new Map();
      const fallbackProductIds = new Set();

      for (const store of stores) {
        const storeId = store._id.toString();
        const totals = storeTotals[storeId];
        const totalsMissing = !totals || (totals.totalUnits === 0 && totals.totalValue === 0 && totals.productIds.size === 0);

        if (totalsMissing && Array.isArray(store.inventory) && store.inventory.length > 0) {
          fallbackInventoryByStore.set(storeId, store.inventory);
          for (const item of store.inventory) {
            const productId = item?.product?._id || item?.product;
            if (productId) {
              fallbackProductIds.add(productId.toString());
            }
          }
        }
      }

      const fallbackProductsMap = new Map();
      if (fallbackProductIds.size > 0) {
        const fallbackProducts = await Product.find({ _id: { $in: Array.from(fallbackProductIds) } })
          .select('sellPrice price costPrice');
        fallbackProducts.forEach(product => {
          fallbackProductsMap.set(product._id.toString(), product);
        });
      }

      // Стъпка 3: изграждане на отговора
      const storesWithTotals = stores.map(store => {
        const storeId = store._id.toString();
        const totals = storeTotals[storeId];

        let totalUnits = totals ? totals.totalUnits : 0;
        let totalValue = totals ? totals.totalValue : 0;
        let totalProducts = totals ? totals.productIds.size : 0;

        if (fallbackInventoryByStore.has(storeId)) {
          const fallbackProductIdsForStore = new Set();
          for (const item of fallbackInventoryByStore.get(storeId)) {
            const quantity = typeof item.quantity === 'number' ? item.quantity : 0;
            totalUnits += quantity;

            const productIdRaw = item?.product?._id || item?.product;
            const productId = productIdRaw ? productIdRaw.toString() : null;
            if (productId) {
              fallbackProductIdsForStore.add(productId);
              const productDoc = fallbackProductsMap.get(productId);
              const price = resolveSellPrice(productDoc);
              totalValue += quantity * price;
            }
          }
          totalProducts = fallbackProductIdsForStore.size || fallbackInventoryByStore.get(storeId).length;
        }

        return {
          ...store.toObject(),
          totalUnits: canViewSensitiveData ? totalUnits : null,
          totalValue: canViewSensitiveData ? totalValue : null,
          totalProducts: canViewSensitiveData ? totalProducts : null,
          sensitiveDataVisible: canViewSensitiveData
        };
      });

    
    res.json({ success: true, data: { stores: storesWithTotals } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при зареждане на магазини', error: error.message });
  }
});

// Create store
app.post('/api/v1/stores', protect, async (req, res) => {
  try {

    const { name, address, city, phone, manager } = req.body;
    
    if (!name) {
      return res.status(400).json({ success: false, message: 'Името на магазина е задължително' });
    }

    const store = new Store({ name, address, city, phone, manager });
    await store.save();

    
    res.status(201).json({ success: true, data: store });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при създаване на магазин', error: error.message });
  }
});

// Update store
app.put('/api/v1/stores/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, address, city, phone, manager } = req.body;
    
    const store = await Store.findByIdAndUpdate(
      id,
      { name, address, city, phone, manager },
      { new: true, runValidators: true }
    );
    
    if (!store) {
      return res.status(404).json({ success: false, message: 'Магазинът не е намерен' });
    }
    
    res.json({ success: true, data: store });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при обновяване на магазин', error: error.message });
  }
});

// Upload product images from local device
app.post('/api/v1/uploads/products', protect, (req, res) => {
  const userRole = (req.user?.role || '').toLowerCase();
  if (userRole === 'guest') {
    return res.status(403).json({
      success: false,
      message: 'Нямате права да качвате снимки'
    });
  }

  uploadProductImages(req, res, async (uploadError) => {
    if (uploadError) {
      console.error('Upload product image error:', uploadError);
      const message = uploadError.message || 'Грешка при качване на файл';
      return res.status(400).json({ success: false, message });
    }

    try {
      await new Promise((resolve, reject) => {
        processImages(req, res, (processError) => {
          if (processError) {
            return reject(processError);
          }
          return resolve();
        });
      });

      if (!req.files || !req.files.length) {
        return res.status(400).json({
          success: false,
          message: 'Моля, изберете снимка за качване'
        });
      }

      const files = req.files.map((file) => {
        const urls = {
          original: getFileUrl(file.path, req)
        };

        if (file.processed) {
          Object.entries(file.processed).forEach(([variant, variantPath]) => {
            urls[variant] = getFileUrl(variantPath, req);
          });
        }

        return {
          filename: file.filename,
          mimetype: file.mimetype,
          size: file.size,
          urls
        };
      });

      const mainFile = files[0];
      const defaultUrl = mainFile.urls.medium || mainFile.urls.large || mainFile.urls.original;

      return res.status(201).json({
        success: true,
        message: 'Снимката е качена успешно',
        data: {
          files,
          defaultUrl
        }
      });
    } catch (processingError) {
      console.error('Image processing error:', processingError);
      return res.status(500).json({
        success: false,
        message: 'Грешка при обработката на снимката'
      });
    }
  });
});

// Inventory API Routes
// Get all products with inventory across all stores (or a specific one)
app.get('/api/v1/products-inventory', protect, async (req, res) => {
  try {
    let { store } = req.query;

    // Мениджърите виждат само собствения си магазин
    if (req.user.role === 'manager') {
      const managerStoreId = req.user.store || req.user.storeId;
      if (managerStoreId) {
        store = managerStoreId;
      } else {
        return res.json({ success: true, data: [], meta: { totalQuantity: 0, totalValue: 0, totalProducts: 0 } });
      }
    }

    const filter = {};
    if (store && store !== 'all') {
      filter.store = store;
    }

    const inventoryRecords = await Inventory.find(filter)
      .populate('product')
      .populate('store');

    const normalizedInventory = inventoryRecords.map((record) => {
      const inventoryObject = record.toObject({ virtuals: true });
      const productObject = inventoryObject.product && typeof inventoryObject.product.toObject === 'function'
        ? inventoryObject.product.toObject({ virtuals: true })
        : inventoryObject.product;
      const storeObject = inventoryObject.store && typeof inventoryObject.store.toObject === 'function'
        ? inventoryObject.store.toObject({ virtuals: true })
        : inventoryObject.store;
      const effectivePrice = resolveSellPrice(productObject);
      const quantity = clampQuantity(inventoryObject.quantity);

      return {
        ...inventoryObject,
        store: storeObject,
        product: productObject
          ? { ...productObject, sellPrice: productObject.sellPrice ?? effectivePrice }
          : productObject,
        effectiveSellPrice: effectivePrice,
        quantity,
        inventoryValue: quantity * effectivePrice
      };
    });

    const productsById = new Map();
    normalizedInventory.forEach((entry) => {
      const productId = entry.product?._id?.toString?.();
      if (!productId) {
        return;
      }

      if (!productsById.has(productId)) {
        productsById.set(productId, {
          ...entry.product,
          inventory: [],
          totalStock: 0,
          totalInventoryValue: 0
        });
      }

      const productRecord = productsById.get(productId);
      productRecord.inventory.push({
        store: entry.store,
        storeId: entry.store?._id?.toString?.() || entry.storeId,
        storeName: entry.store?.name || 'Неизвестен магазин',
        quantity: entry.quantity,
        minStock: Number.isFinite(entry.minStock) ? entry.minStock : undefined,
        inventoryValue: entry.inventoryValue
      });
      productRecord.totalStock += entry.quantity;
      productRecord.totalInventoryValue += entry.inventoryValue || 0;

      if (!Number.isFinite(productRecord.minStock) && Number.isFinite(entry.minStock)) {
        productRecord.minStock = entry.minStock;
      }
    });

    const aggregatedProducts = Array.from(productsById.values());

    const meta = aggregatedProducts.reduce((acc, product) => {
      acc.totalQuantity += Number(product.totalStock) || 0;
      acc.totalValue += Number(product.totalInventoryValue) || 0;
      return acc;
    }, { totalQuantity: 0, totalValue: 0 });
    meta.totalProducts = aggregatedProducts.length;

    res.json({ success: true, data: aggregatedProducts, meta });
  } catch (error) {
    console.error('Inventory fetch error:', error);
    res.status(500).json({ success: false, message: 'Грешка при зареждане на наличности', error: error.message });
  }
});

// Get inventory for specific store
app.get('/api/v1/inventory/:storeId', protect, checkStoreAccess, async (req, res) => {
  try {
    const { storeId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(storeId)) {
      return res.status(400).json({ success: false, message: 'Невалиден идентификатор на магазин' });
    }

    const storeDoc = await Store.findById(storeId).populate('inventory.product');
    if (!storeDoc) {
      return res.status(404).json({ success: false, message: 'Магазинът не е намерен' });
    }

    const inventoryRecords = await Inventory.find({ store: storeId })
      .populate('product')
      .populate('store');

    let normalizedInventory = inventoryRecords.map((record) => {
      const inventoryObject = record.toObject({ virtuals: true });
      const productObject = inventoryObject.product && typeof inventoryObject.product.toObject === 'function'
        ? inventoryObject.product.toObject({ virtuals: true })
        : inventoryObject.product;
      const storeObject = inventoryObject.store && typeof inventoryObject.store.toObject === 'function'
        ? inventoryObject.store.toObject({ virtuals: true })
        : inventoryObject.store;
      const effectivePrice = resolveSellPrice(productObject);
      const quantity = clampQuantity(inventoryObject.quantity);

      return {
        ...inventoryObject,
        store: storeObject,
        product: productObject
          ? { ...productObject, sellPrice: productObject.sellPrice ?? effectivePrice }
          : productObject,
        effectiveSellPrice: effectivePrice,
        inventoryValue: quantity * effectivePrice,
        source: 'inventoryCollection'
      };
    });

    const meta = normalizedInventory.reduce((acc, item) => {
      acc.totalQuantity += clampQuantity(item.quantity);
      acc.totalValue += item.inventoryValue || 0;
      return acc;
    }, { totalQuantity: 0, totalValue: 0 });
    meta.totalProducts = normalizedInventory.length;

    const seenProductIds = new Set(
      normalizedInventory
        .map((item) => {
          const productId = item.product?._id || item.product;
          return productId ? productId.toString() : null;
        })
        .filter(Boolean)
    );

    if (storeDoc?.inventory?.length) {
      const supplementalItems = [];
      const missingInventoryOps = [];

      storeDoc.inventory.forEach((embeddedItem) => {
        const rawProduct = embeddedItem.product;
        const productId = rawProduct && rawProduct._id
          ? rawProduct._id.toString()
          : (typeof rawProduct === 'string' ? rawProduct : rawProduct?.toString?.());

        if (!productId || seenProductIds.has(productId)) {
          return;
        }

        const productObject = rawProduct && typeof rawProduct.toObject === 'function'
          ? rawProduct.toObject({ virtuals: true })
          : rawProduct;
        const quantity = clampQuantity(embeddedItem.quantity);
        const effectivePrice = resolveSellPrice(productObject);

        supplementalItems.push({
          _id: embeddedItem._id ? embeddedItem._id.toString() : `${storeId}-${productId}`,
          store: {
            _id: storeDoc._id,
            name: storeDoc.name,
            city: storeDoc.address?.city,
            type: storeDoc.type
          },
          product: productObject,
          quantity,
          minStock: embeddedItem.minStock || 0,
          effectiveSellPrice: effectivePrice,
          inventoryValue: quantity * effectivePrice,
          source: 'storeEmbedded'
        });

        missingInventoryOps.push({
          updateOne: {
            filter: { store: storeDoc._id, product: productId },
            update: {
              $setOnInsert: {
                quantity,
                minStock: embeddedItem.minStock || 0,
                lastUpdated: new Date()
              }
            },
            upsert: true
          }
        });

        seenProductIds.add(productId);
      });

      if (supplementalItems.length) {
        normalizedInventory = normalizedInventory.concat(supplementalItems);
        supplementalItems.forEach((item) => {
          meta.totalQuantity += clampQuantity(item.quantity);
          meta.totalValue += item.inventoryValue || 0;
        });
        meta.totalProducts = normalizedInventory.length;
      }

      if (missingInventoryOps.length) {
        try {
          await Inventory.bulkWrite(missingInventoryOps, { ordered: false });
        } catch (bulkError) {
          console.warn('Inventory sync warning for store', storeId, bulkError.message);
        }
      }
    }

    res.json({ success: true, data: normalizedInventory, meta });
  } catch (error) {
    console.error('Store inventory fetch error:', error);
    res.status(500).json({ success: false, message: 'Грешка при зареждане на наличности', error: error.message });
  }
});

// Update inventory
app.put('/api/v1/inventory/:storeId/:productId', protect, async (req, res) => {
  try {
    const { storeId, productId } = req.params;
    const { quantity, minStock, adjustment } = req.body;

    if (minStock !== undefined && Number(minStock) < 0) {
      return res.status(400).json({ success: false, message: 'Минималната наличност не може да е отрицателна' });
    }

    let inventory = await Inventory.findOne({ store: storeId, product: productId });
    const currentQuantity = inventory ? inventory.quantity : 0;
    const hasQuantityValue = quantity !== undefined && quantity !== null;
    const hasAdjustment = adjustment !== undefined && adjustment !== null;

    let nextQuantity = currentQuantity;
    let quantityChanged = false;

    if (hasQuantityValue) {
      const parsedQuantity = Number(quantity);
      if (!Number.isFinite(parsedQuantity) || parsedQuantity < 0) {
        return res.status(400).json({ success: false, message: 'Наличността трябва да е неотрицателно число' });
      }
      nextQuantity = parsedQuantity;
      quantityChanged = true;
    } else if (hasAdjustment) {
      const parsedAdjustment = Number(adjustment);
      if (!Number.isFinite(parsedAdjustment)) {
        return res.status(400).json({ success: false, message: 'Некоректна стойност за добавено количество' });
      }
      nextQuantity = currentQuantity + parsedAdjustment;
      if (nextQuantity < 0) {
        return res.status(400).json({ success: false, message: 'Наличността не може да стане отрицателна' });
      }
      quantityChanged = true;
    }

    if (!inventory) {
      inventory = new Inventory({
        store: storeId,
        product: productId,
        quantity: nextQuantity,
        minStock: Number.isFinite(Number(minStock)) ? Number(minStock) : Math.max(1, Math.floor((nextQuantity || 1) * 0.1))
      });
    } else {
      if (quantityChanged) {
        inventory.quantity = nextQuantity;
        inventory.lastUpdated = new Date();
      }
      if (minStock !== undefined) {
        inventory.minStock = Number(minStock);
      } else if (!inventory.minStock || inventory.minStock <= 0) {
        inventory.minStock = Math.max(1, Math.floor((inventory.quantity || 1) * 0.1));
      }

      if (!quantityChanged && minStock === undefined) {
        return res.status(400).json({ success: false, message: 'Няма промени за записване' });
      }
    }

    await inventory.save();

    if (quantityChanged) {
      const allInventory = await Inventory.find({ product: productId });
      const totalStock = allInventory.reduce((sum, inv) => sum + inv.quantity, 0);
      await Product.findByIdAndUpdate(productId, { stock: totalStock });
    }

    await inventory.populate(['product', 'store']);

    res.json({ success: true, data: inventory });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при обновяване на наличности', error: error.message });
  }
});

// Delete inventory entry
app.delete('/api/v1/inventory/:storeId/:productId', protect, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Достъп отказан' });
    }

    const { storeId, productId } = req.params;

    const deletedEntry = await Inventory.findOneAndDelete({ store: storeId, product: productId });

    if (!deletedEntry) {
      return res.status(404).json({ success: false, message: 'Записът не е намерен' });
    }

    // Remove embedded inventory entry inside the store document to keep data consistent
    await Store.updateOne(
      { _id: storeId },
      { $pull: { inventory: { product: productId } } }
    ).catch(() => {});

    // Recalculate product stock based on remaining inventory entries
    const remainingInventory = await Inventory.find({ product: productId });
    const totalStock = remainingInventory.reduce((sum, inv) => sum + clampQuantity(inv.quantity), 0);
    await Product.findByIdAndUpdate(productId, { stock: totalStock });

    res.json({ success: true, message: 'Наличността е изтрита успешно' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Грешка при изтриване на наличност', error: error.message });
  }
});

// Stock Transfer API Routes
// Get all transfers
app.get('/api/v1/transfers', protect, async (req, res) => {
  try {
    const { status, type, year } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 100); // Increased default limit
    const skip = (page - 1) * limit;
    
    let filter = {};
    if (status) filter.status = status;
    if (type) filter.type = type;
    
    // Filter by year if provided
    if (year) {
      const yearStart = new Date(parseInt(year), 0, 1); // January 1st
      const yearEnd = new Date(parseInt(year), 11, 31, 23, 59, 59); // December 31st
      filter.createdAt = {
        $gte: yearStart,
        $lte: yearEnd
      };
    }
    
    const [transfers, total] = await Promise.all([
      StockTransfer.find(filter)
        .populate('fromStore', 'name')
        .populate('toStore', 'name')
        .populate('items.product', 'name sellPrice costPrice')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      StockTransfer.countDocuments(filter)
    ]);
    
    res.json({
      success: true,
      data: {
        transfers,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit) || 1,
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Error fetching transfers:', error);
    res.status(500).json({ success: false, message: 'Грешка при зареждане на трансфери', error: error.message });
  }
});

// Create stock transfer
app.post('/api/v1/transfers', protect, async (req, res) => {
  try {
    const { fromStore, toStore, items, type, notes } = req.body;
    const normalizedType = typeof type === 'string' ? type.toLowerCase() : 'transfer';
    
    if (!fromStore) {
      return res.status(400).json({
        success: false,
        message: 'Изберете магазин източник (включително централния склад)'
      });
    }

    // Validation based on transfer type
    if (normalizedType === 'transfer' && !toStore) {
      return res.status(400).json({ 
        success: false, 
        message: 'Получаващ магазин е задължителен за трансфер операции' 
      });
    }
    
    if (!items || items.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Артикулите са задължителни' 
      });
    }

    // Log received data for debugging
    console.log('Transfer creation request:', { fromStore, toStore, items, type: normalizedType, notes });
    
    const productDocsById = new Map();

    // Validate product IDs exist
    for (const item of items) {
      console.log('Validating item:', item);

      const resolvedProductId = resolveDocumentId(item.product);
      if (!resolvedProductId) {
        console.log('Missing product ID for item:', item);
        return res.status(400).json({
          success: false,
          message: 'Всички артикули трябва да имат валиден продукт ID',
          error: 'Missing product field',
          receivedItem: item
        });
      }

      const parsedQuantity = Number(item.quantity);
      if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Количеството трябва да е положително число',
          receivedItem: item
        });
      }

      try {
        let productDoc = productDocsById.get(resolvedProductId);
        if (!productDoc) {
          productDoc = await Product.findById(resolvedProductId);
          console.log('Product lookup result:', productDoc ? 'Found' : 'Not found', 'for ID:', resolvedProductId);
          if (productDoc) {
            productDocsById.set(resolvedProductId, productDoc);
          }
        }

        if (!productDoc) {
          return res.status(400).json({
            success: false,
            message: `Продуктът с ID ${resolvedProductId} не е намерен`,
            error: 'Product not found',
            productId: resolvedProductId
          });
        }
      } catch (productError) {
        console.error('Product validation error:', productError);
        return res.status(400).json({
          success: false,
          message: 'Невалиден продукт ID',
          error: productError.message,
          productId: resolvedProductId
        });
      }
    }

    const stockSensitiveTypes = new Set(['transfer', 'writeoff', 'damaged', 'defective', 'lost']);
    if (stockSensitiveTypes.has(normalizedType)) {
      const stockCheck = await ensureStoreHasSufficientStock(fromStore, items, productDocsById);
      if (!stockCheck.ok) {
        const shortageSummary = stockCheck.shortages
          .map((entry) => `${entry.productName}: налични ${entry.available}, нужни ${entry.requested}`)
          .join('; ');
        return res.status(400).json({
          success: false,
          message: `Недостатъчна наличност в магазина източник. ${shortageSummary}`,
          shortages: stockCheck.shortages
        });
      }
    }

    // Check if it's after December 31st (should not happen, but safety check)
    const now = new Date();
    const currentHour = now.getHours();
    const isDecember31 = now.getMonth() === 11 && now.getDate() === 31;
    
    // Optional: Block new transfers very late on December 31st
    if (isDecember31 && currentHour >= 23) {
      return res.status(400).json({
        success: false,
        message: 'Създаването на нови трансфери е блокирано след 23:00 ч. на 31 декември. Моля, опитайте отново утре.'
      });
    }

    // Generate unique transfer number with yearly reset
    const currentYear = now.getFullYear();
    
    // Count transfers for current year only
    const yearStart = new Date(currentYear, 0, 1); // January 1st of current year
    const yearEnd = new Date(currentYear, 11, 31, 23, 59, 59); // December 31st of current year
    
    const yearlyTransferCount = await StockTransfer.countDocuments({
      createdAt: {
        $gte: yearStart,
        $lte: yearEnd
      }
    });
    
    const nextNumber = yearlyTransferCount + 1;
    const transferNumber = `${currentYear}-${nextNumber.toString().padStart(4, '0')}`;

    const normalizedItems = items.map((item) => {
      const inlineProduct = item && typeof item.product === 'object' && item.product !== null && item.product.unitOfMeasure
        ? item.product
        : null;
      const productId = resolveDocumentId(item.product);
      const productDoc = productDocsById.get(productId) || inlineProduct || null;
      const fallbackUnit = (inlineProduct && inlineProduct.unitOfMeasure) || productDoc?.unitOfMeasure;

      return {
        product: productId,
        quantity: Number(item.quantity) || 0,
        reason: item.reason || undefined,
        unit: normalizeUnit(item.unit || fallbackUnit)
      };
    });

    // Create transfer data object
    const transferData = {
      transferNumber,
      year: currentYear, // Add year field
      fromStore: fromStore || null,
      items: normalizedItems,
      type: normalizedType,
      notes,
      createdBy: req.user.username || req.user.email
    };

    // Only set toStore if it's not a writeoff operation
    if (normalizedType !== 'writeoff') {
      transferData.toStore = toStore;
    }

    const transfer = new StockTransfer(transferData);
    await transfer.save();

    await applyTransferInventoryAdjustments(transfer);
    
    // Populate only existing fields
    const populateArray = [
      { path: 'items.product', select: 'name sku sellPrice costPrice' }
    ];
    
    if (transfer.fromStore) {
      populateArray.push({ path: 'fromStore', select: 'name address city' });
    }
    
    if (transfer.toStore) {
      populateArray.push({ path: 'toStore', select: 'name address city' });
    }
    
    await transfer.populate(populateArray);
    
    res.status(201).json({ success: true, data: transfer });
  } catch (error) {
    console.error('Transfer error:', error.message);
    console.error('Stack:', error.stack);
    console.error('Request data:', req.body);
    res.status(500).json({ success: false, message: 'Грешка при създаване на трансфер', error: error.message });
  }
});

// Update existing transfer
app.put('/api/v1/transfers/:id', protect, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Само администратори могат да редактират трансфери'
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалиден ID на трансфер' });
    }

    const transfer = await StockTransfer.findById(id);
    if (!transfer) {
      return res.status(404).json({ success: false, message: 'Трансферът не е намерен' });
    }

    const { fromStore, toStore, items, type, notes } = req.body || {};
    const normalizedType = typeof type === 'string'
      ? type.toLowerCase()
      : (typeof transfer.type === 'string' ? transfer.type.toLowerCase() : 'transfer');
    const resolvedFromStoreId = fromStore || transfer.fromStore;

    if (!resolvedFromStoreId) {
      return res.status(400).json({
        success: false,
        message: 'Изберете магазин източник (включително централния склад)'
      });
    }

    if (normalizedType === 'transfer' && !toStore) {
      return res.status(400).json({
        success: false,
        message: 'Получаващ магазин е задължителен за трансфер операции'
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Артикулите са задължителни'
      });
    }

    const productDocsById = new Map();

    for (const item of items) {
      const resolvedProductId = resolveDocumentId(item.product);
      if (!resolvedProductId) {
        return res.status(400).json({
          success: false,
          message: 'Всички артикули трябва да имат валиден продукт ID'
        });
      }

      const parsedQuantity = Number(item.quantity);
      if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Количеството трябва да е положително число'
        });
      }

      if (!productDocsById.has(resolvedProductId)) {
        const productDoc = await Product.findById(resolvedProductId);
        if (!productDoc) {
          return res.status(400).json({
            success: false,
            message: `Продуктът с ID ${resolvedProductId} не е намерен`
          });
        }
        productDocsById.set(resolvedProductId, productDoc);
      }
    }

    const normalizedItems = items.map((item) => {
      const inlineProduct = item && typeof item.product === 'object' ? item.product : null;
      const productId = resolveDocumentId(item.product);
      const productDoc = productDocsById.get(productId) || inlineProduct || null;
      const fallbackUnit = item.unit || inlineProduct?.unitOfMeasure || productDoc?.unitOfMeasure;

      return {
        product: productId,
        quantity: Number(item.quantity) || 0,
        reason: item.reason || undefined,
        unit: normalizeUnit(fallbackUnit)
      };
    });

    await revertTransferInventoryAdjustments(transfer);
    let previousAdjustmentsReverted = true;

    const stockSensitiveTypes = new Set(['transfer', 'writeoff', 'damaged', 'defective', 'lost']);
    if (stockSensitiveTypes.has(normalizedType) && resolvedFromStoreId) {
      const stockCheck = await ensureStoreHasSufficientStock(resolvedFromStoreId, normalizedItems, productDocsById);
      if (!stockCheck.ok) {
        if (previousAdjustmentsReverted) {
          await applyTransferInventoryAdjustments(transfer);
        }
        const shortageSummary = stockCheck.shortages
          .map((entry) => `${entry.productName}: налични ${entry.available}, нужни ${entry.requested}`)
          .join('; ');
        return res.status(400).json({
          success: false,
          message: `Недостатъчна наличност за актуализация на трансфера. ${shortageSummary}`,
          shortages: stockCheck.shortages
        });
      }
    }

    transfer.fromStore = resolvedFromStoreId;
    transfer.toStore = normalizedType === 'transfer' ? (toStore || null) : null;
    transfer.type = normalizedType;
    transfer.notes = typeof notes === 'string' ? notes : transfer.notes;
    transfer.items = normalizedItems;
    transfer.updatedBy = req.user.username || req.user.email;

    await transfer.save();

    await applyTransferInventoryAdjustments(transfer);

    const populateArray = [
      { path: 'items.product', select: 'name sku sellPrice costPrice' }
    ];

    if (transfer.fromStore) {
      populateArray.push({ path: 'fromStore', select: 'name address city' });
    }

    if (transfer.toStore) {
      populateArray.push({ path: 'toStore', select: 'name address city' });
    }

    await transfer.populate(populateArray);

    res.json({ success: true, data: transfer, message: 'Трансферът е актуализиран успешно' });
  } catch (error) {
    console.error('Transfer update error:', error);
    res.status(500).json({ success: false, message: 'Грешка при редактиране на трансфер', error: error.message });
  }
});

// Update transfer status
app.put('/api/v1/transfers/:id/status', protect, async (req, res) => {
  try {
    console.log('=== Transfer Status Update Request ===');
    console.log('Transfer ID:', req.params.id);
    console.log('New Status:', req.body.status);
    console.log('User:', req.user?.username || req.user?.email);
    
    const { id } = req.params;
    const { status, notes } = req.body;
    
    // Validate ObjectId
    try {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        console.log('Invalid ObjectId:', id);
        return res.status(400).json({ success: false, message: 'Невалиден ID на трансфер' });
      }
    } catch (err) {
      console.log('ObjectId validation error:', err);
      return res.status(400).json({ success: false, message: 'Невалиден ID на трансфер' });
    }
    
    // Validate status
    const validStatuses = ['pending', 'approved', 'shipped', 'received', 'cancelled'];
    if (!validStatuses.includes(status)) {
      console.log('Invalid status:', status);
      return res.status(400).json({ 
        success: false, 
        message: `Невалиден статус: ${status}. Валидни статуси: ${validStatuses.join(', ')}` 
      });
    }
    
    const transfer = await StockTransfer.findById(id);
    if (!transfer) {
      console.log('Transfer not found:', id);
      return res.status(404).json({ success: false, message: 'Трансферът не е намерен' });
    }
    
    console.log('Current transfer status:', transfer.status);
    console.log('Transfer type:', transfer.type);
    
    // Add year field if missing (for backward compatibility)
    if (!transfer.year && transfer.createdAt) {
      transfer.year = transfer.createdAt.getFullYear();
    }
    
    // Simple status update first - let's get it working
    const oldStatus = transfer.status;
    transfer.status = status;
    if (notes) transfer.notes = notes;
    transfer.processedAt = new Date();
    transfer.approvedBy = req.user.username || req.user.email;
    
    console.log(`Status updated from ${oldStatus} to ${status}`);
    
    // TODO: Add inventory management logic later after basic functionality works
    
    console.log('Saving transfer with new status:', status);
    await transfer.save();
    
    console.log('Transfer updated successfully');
    res.json({ success: true, data: transfer, message: `Статусът е обновен на: ${status}` });
  } catch (error) {
    console.error('=== Transfer Update Error ===');
    console.error('Error message:', error.message);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      success: false, 
      message: 'Грешка при обновяване на трансфер', 
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

app.post('/api/v1/transfers/:id/email', protect, async (req, res) => {
  try {
    const { id } = req.params;
    const { emailRecipients, ccRecipients, message } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалиден ID на трансфер' });
    }

    const normalizedRecipients = normalizeEmailRecipients(emailRecipients);
    if (!normalizedRecipients.length) {
      return res.status(400).json({ success: false, message: 'Въведете валидни имейл адреси' });
    }

    const normalizedCc = normalizeEmailRecipients(ccRecipients);

    if (!isEmailConfigured) {
      return res.status(503).json({ success: false, message: 'SMTP не е конфигуриран' });
    }

    const transfer = await StockTransfer.findById(id)
      .populate('fromStore', 'name city address')
      .populate('toStore', 'name city address')
      .populate('items.product', 'name sku sellPrice costPrice unitOfMeasure price barcode model');

    if (!transfer) {
      return res.status(404).json({ success: false, message: 'Трансферът не е намерен' });
    }

    const clientUrl = process.env.CLIENT_URL || process.env.CLIENT_BASE_URL || '';
    const { subject, text, html } = buildTransferEmailContent({
      transfer,
      clientUrl,
      customMessage: message
    });

    await sendMail({
      to: normalizedRecipients,
      cc: normalizedCc.length ? normalizedCc : undefined,
      subject,
      text,
      html
    });

    res.json({ success: true, message: 'Имейлът за трансфер е изпратен успешно' });
  } catch (error) {
    console.error('Error sending transfer email:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изпращане на имейл за трансфер',
      error: error.message
    });
  }
});

// Delete transfer
app.delete('/api/v1/transfers/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалиден ID на трансфер' });
    }

    const transfer = await StockTransfer.findById(id);
    if (!transfer) {
      return res.status(404).json({ success: false, message: 'Трансферът не е намерен' });
    }

    await revertTransferInventoryAdjustments(transfer);
    await transfer.deleteOne();

    res.json({
      success: true,
      message: 'Трансферът е изтрит успешно',
      data: { id }
    });
  } catch (error) {
    console.error('Error deleting transfer:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на трансфер',
      error: error.message
    });
  }
});

// Stock request endpoints
app.get('/api/v1/stock-requests', protect, async (req, res) => {
  try {
    const { status, storeId, mine } = req.query;
    const filter = {};

    if (status && status !== 'all' && STOCK_REQUEST_STATUSES.includes(status)) {
      filter.status = status;
    }

    if (mine === 'true') {
      filter.requestedBy = req.user._id;
    }

    const resolveStoreId = () => {
      if (!storeId || storeId === 'all') {
        return null;
      }
      if (storeId === 'mine') {
        if (req.user.storeId && req.user.storeId._id) {
          return req.user.storeId._id;
        }
        if (req.user.storeId && mongoose.Types.ObjectId.isValid(req.user.storeId)) {
          return req.user.storeId;
        }
        return null;
      }
      if (!mongoose.Types.ObjectId.isValid(storeId)) {
        return null;
      }
      return storeId;
    };

    const resolvedStoreId = resolveStoreId();
    if (resolvedStoreId) {
      filter.store = resolvedStoreId;
    }

    const requestsRaw = await StockRequest.find(filter)
      .populate(STOCK_REQUEST_POPULATE)
      .sort({ createdAt: -1 })
      .lean({ virtuals: true });

    const requests = requestsRaw.map((request) => {
      if (!Array.isArray(request.items) || request.items.length === 0) {
        const fallbackName = request.productName || request.product?.name;
        if (fallbackName) {
          request.items = [{
            product: request.product,
            productName: fallbackName,
            quantity: clampQuantity(request.quantity)
          }];
        } else {
          request.items = [];
        }
      }
      if (!request.requestNumber && request.referenceCode) {
        request.requestNumber = request.referenceCode;
      }
      return request;
    });

    res.json({
      success: true,
      data: {
        requests
      }
    });
  } catch (error) {
    console.error('Error fetching stock requests:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на заявките',
      error: error.message
    });
  }
});

app.post('/api/v1/stock-requests', protect, async (req, res) => {
  try {
    const { productId, productName, storeId, quantity, priority, notes, items, emailRecipients } = req.body;

    const resolvedPriority = STOCK_REQUEST_PRIORITIES.includes(priority) ? priority : 'normal';

    let normalizedStoreId = null;
    if (storeId) {
      if (!mongoose.Types.ObjectId.isValid(storeId)) {
        return res.status(400).json({ success: false, message: 'Невалиден магазин' });
      }
      normalizedStoreId = storeId;
    } else if (req.user.storeId) {
      if (typeof req.user.storeId === 'object' && req.user.storeId._id) {
        normalizedStoreId = req.user.storeId._id;
      } else if (mongoose.Types.ObjectId.isValid(req.user.storeId)) {
        normalizedStoreId = req.user.storeId;
      }
    }

    let storeDoc = null;
    if (normalizedStoreId) {
      storeDoc = await Store.findById(normalizedStoreId).select('name city');
      if (!storeDoc && storeId) {
        return res.status(404).json({ success: false, message: 'Избраният магазин не е намерен' });
      }
    }

    let normalizedItems;
    let primaryItem;
    try {
      const prepared = await prepareStockRequestItems({
        rawItems: items,
        fallbackProductId: productId,
        fallbackProductName: productName,
        fallbackQuantity: quantity,
        fallbackUnit: req.body.unit
      });
      normalizedItems = prepared.normalizedItems;
      primaryItem = prepared.primaryItem;
    } catch (prepError) {
      const statusCode = prepError.statusCode || 500;
      return res.status(statusCode).json({ success: false, message: prepError.message });
    }

    const normalizedRequestNumber = normalizeRequestNumber(req.body.requestNumber);

    const requestPayload = {
      items: normalizedItems,
      product: primaryItem.product || undefined,
      productName: primaryItem.productName,
      store: storeDoc?._id || undefined,
      storeName: storeDoc?.name,
      quantity: primaryItem.quantity,
      unit: primaryItem.unit,
      priority: resolvedPriority,
      notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
      requestedBy: req.user._id,
      requestedByName: getUserDisplayName(req.user),
      requestNumber: normalizedRequestNumber,
      referenceCode: normalizedRequestNumber,
      history: [{
        status: 'pending',
        updatedBy: req.user._id,
        updatedByName: getUserDisplayName(req.user),
        comment: 'Заявката е създадена',
        updatedAt: new Date()
      }]
    };

    const stockRequest = await StockRequest.create(requestPayload);
    await stockRequest.populate(STOCK_REQUEST_POPULATE);

    const normalizedRecipients = normalizeEmailRecipients(emailRecipients);
    const emailResult = { attempted: normalizedRecipients.length > 0, sent: false };

    if (normalizedRecipients.length) {
      if (!isEmailConfigured) {
        console.warn('Email recipients provided but SMTP is not configured.');
      } else {
        try {
          const clientUrl = process.env.CLIENT_URL || process.env.CLIENT_BASE_URL || '';
          const { subject, text, html } = buildStockRequestEmailContent({
            request: stockRequest,
            storeDoc,
            requester: req.user,
            clientUrl
          });
          await sendMail({
            to: normalizedRecipients,
            subject,
            text,
            html
          });
          emailResult.sent = true;
        } catch (emailError) {
          console.error('Error sending stock request email:', emailError);
        }
      }
    }

    res.status(201).json({
      success: true,
      message: 'Заявката е изпратена успешно',
      data: { request: stockRequest, emailSent: emailResult.sent }
    });
  } catch (error) {
    console.error('Error creating stock request:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изпращане на заявка',
      error: error.message
    });
  }
});

app.put('/api/v1/stock-requests/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалидна заявка' });
    }

    const stockRequest = await StockRequest.findById(id);
    if (!stockRequest) {
      return res.status(404).json({ success: false, message: 'Заявката не е намерена' });
    }

    const managePrivileges = ['admin', 'manager'].includes(req.user.role);
    const isOwner = stockRequest.requestedBy?.toString?.() === req.user._id.toString();
    if (!managePrivileges && !isOwner) {
      return res.status(403).json({ success: false, message: 'Нямате права за редакция на тази заявка' });
    }

    if (!managePrivileges && stockRequest.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Можете да редактирате само чакащи заявки' });
    }

    const { storeId, priority, notes, items, productId, productName, quantity } = req.body;

    let normalizedStoreId = null;
    if (storeId) {
      if (storeId === 'null' || storeId === 'undefined') {
        normalizedStoreId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(storeId)) {
          return res.status(400).json({ success: false, message: 'Невалиден магазин' });
        }
        normalizedStoreId = storeId;
      }
    }

    let storeDoc = null;
    if (normalizedStoreId) {
      storeDoc = await Store.findById(normalizedStoreId).select('name city');
      if (!storeDoc) {
        return res.status(404).json({ success: false, message: 'Избраният магазин не е намерен' });
      }
    }

    let normalizedItems;
    let primaryItem;
    try {
      const prepared = await prepareStockRequestItems({
        rawItems: items,
        fallbackProductId: productId,
        fallbackProductName: productName,
        fallbackQuantity: quantity,
        fallbackUnit: req.body.unit
      });
      normalizedItems = prepared.normalizedItems;
      primaryItem = prepared.primaryItem;
    } catch (prepError) {
      const statusCode = prepError.statusCode || 500;
      return res.status(statusCode).json({ success: false, message: prepError.message });
    }

    stockRequest.items = normalizedItems;
    stockRequest.product = primaryItem.product || undefined;
    stockRequest.productName = primaryItem.productName;
    stockRequest.quantity = primaryItem.quantity;
    stockRequest.unit = primaryItem.unit;
    stockRequest.store = storeDoc?._id || undefined;
    stockRequest.storeName = storeDoc?.name;
    const normalizedRequestNumber = normalizeRequestNumber(req.body.requestNumber);
    stockRequest.priority = STOCK_REQUEST_PRIORITIES.includes(priority) ? priority : stockRequest.priority;
    stockRequest.notes = typeof notes === 'string' && notes.trim() ? notes.trim() : undefined;
    stockRequest.requestNumber = normalizedRequestNumber || undefined;
    stockRequest.referenceCode = normalizedRequestNumber || undefined;

    stockRequest.history.push({
      status: stockRequest.status,
      comment: 'Заявката е редактирана',
      updatedBy: req.user._id,
      updatedByName: getUserDisplayName(req.user),
      updatedAt: new Date()
    });

    await stockRequest.save();
    await stockRequest.populate(STOCK_REQUEST_POPULATE);

    res.json({
      success: true,
      message: 'Заявката е обновена успешно',
      data: { request: stockRequest }
    });
  } catch (error) {
    console.error('Error updating stock request:', error);
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Грешка при обновяване на заявка',
      error: error.message
    });
  }
});

app.delete('/api/v1/stock-requests/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалидна заявка' });
    }

    const stockRequest = await StockRequest.findById(id);
    if (!stockRequest) {
      return res.status(404).json({ success: false, message: 'Заявката не е намерена' });
    }

    const managePrivileges = ['admin', 'manager'].includes(req.user.role);
    const isOwner = stockRequest.requestedBy?.toString?.() === req.user._id.toString();
    if (!managePrivileges && !isOwner) {
      return res.status(403).json({ success: false, message: 'Нямате права да изтривате тази заявка' });
    }

    if (!managePrivileges && stockRequest.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Можете да изтривате само чакащи заявки' });
    }

    await stockRequest.deleteOne();

    res.json({ success: true, message: 'Заявката е изтрита успешно' });
  } catch (error) {
    console.error('Error deleting stock request:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на заявка',
      error: error.message
    });
  }
});

app.post('/api/v1/stock-requests/:id/email', protect, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалидна заявка' });
    }

    const { emailRecipients } = req.body;
    const normalizedRecipients = normalizeEmailRecipients(emailRecipients);
    if (!normalizedRecipients.length) {
      return res.status(400).json({ success: false, message: 'Въведете валидни имейл адреси' });
    }

    if (!isEmailConfigured) {
      return res.status(503).json({ success: false, message: 'SMTP не е конфигуриран' });
    }

    const stockRequest = await StockRequest.findById(id);
    if (!stockRequest) {
      return res.status(404).json({ success: false, message: 'Заявката не е намерена' });
    }

    await stockRequest.populate(STOCK_REQUEST_POPULATE);

    const clientUrl = process.env.CLIENT_URL || process.env.CLIENT_BASE_URL || '';
    const { subject, text, html } = buildStockRequestEmailContent({
      request: stockRequest,
      storeDoc: stockRequest.store,
      requester: stockRequest.requestedBy,
      clientUrl
    });

    await sendMail({
      to: normalizedRecipients,
      subject,
      text,
      html
    });

    stockRequest.history.push({
      status: stockRequest.status,
      comment: 'Заявката е изпратена по email',
      updatedBy: req.user._id,
      updatedByName: getUserDisplayName(req.user),
      updatedAt: new Date()
    });
    await stockRequest.save();

    res.json({ success: true, message: 'Имейлът е изпратен успешно' });
  } catch (error) {
    console.error('Error sending stock request email:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изпращане на имейл',
      error: error.message
    });
  }
});

app.patch('/api/v1/stock-requests/:id/status', protect, async (req, res) => {
  try {
    if (!['admin', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Нямате права за промяна на статуса' });
    }

    const { id } = req.params;
    const { status, comment } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Невалидна заявка' });
    }

    if (!STOCK_REQUEST_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Невалиден статус на заявка' });
    }

    const stockRequest = await StockRequest.findById(id);
    if (!stockRequest) {
      return res.status(404).json({ success: false, message: 'Заявката не е намерена' });
    }

    stockRequest.status = status;
    stockRequest.history.push({
      status,
      comment: typeof comment === 'string' && comment.trim() ? comment.trim() : undefined,
      updatedBy: req.user._id,
      updatedByName: getUserDisplayName(req.user),
      updatedAt: new Date()
    });

    await stockRequest.save();
    await stockRequest.populate(STOCK_REQUEST_POPULATE);

    res.json({
      success: true,
      message: 'Статусът е обновен успешно',
      data: { request: stockRequest }
    });
  } catch (error) {
    console.error('Error updating stock request status:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при обновяване на заявка',
      error: error.message
    });
  }
});

app.post('/api/v1/protocols/send-email', protect, async (req, res) => {
  try {
    if (!isEmailConfigured) {
      return res.status(503).json({ success: false, message: 'SMTP не е конфигуриран' });
    }

    const { to, cc, subject, message, protocol } = req.body || {};
    const normalizedTo = normalizeEmailRecipients(to);
    if (!normalizedTo.length) {
      return res.status(400).json({ success: false, message: 'Въведете валиден имейл на получателя' });
    }
    const normalizedCc = normalizeEmailRecipients(cc);

    const resolvedSubject = typeof subject === 'string' && subject.trim().length
      ? subject.trim()
      : 'Протокол';

    const { text, html } = buildProtocolEmailContent({
      protocol: protocol && typeof protocol === 'object' ? protocol : {},
      message: typeof message === 'string' ? message : '',
      author: getUserDisplayName(req.user)
    });

    await sendMail({
      to: normalizedTo,
      cc: normalizedCc,
      subject: resolvedSubject,
      text: text || undefined,
      html
    });

    res.json({ success: true, message: 'Протоколът е изпратен успешно' });
  } catch (error) {
    console.error('Error sending protocol email:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изпращане на протокол',
      error: error.message
    });
  }
});

// Fix inventory synchronization
app.post('/api/v1/inventory/sync', protect, async (req, res) => {
  try {
    const products = await Product.find();
    let updatedCount = 0;
    
    for (let product of products) {
      const inventory = await Inventory.find({ product: product._id });
      const totalStock = inventory.reduce((sum, inv) => sum + inv.quantity, 0);
      
      if (totalStock !== product.stock) {
        await Product.findByIdAndUpdate(product._id, { stock: totalStock });
        updatedCount++;
      }
    }
    
    res.json({ 
      success: true, 
      message: `Синхронизирани ${updatedCount} продукта`,
      updatedCount 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Грешка при синхронизация', 
      error: error.message 
    });
  }
});

// Dashboard statistics
app.get('/api/v1/dashboard/stats', protect, async (req, res) => {
  try {
    // Ограничаване за мениджъри
    let storeFilter = {};
    if (req.user.role === 'manager') {
      const managerStoreId = req.user.store || req.user.storeId;
      if (!managerStoreId) {
        return res.json({
          success: true,
          data: {
            totalProducts: 0,
            lowStock: 0,
            totalValue: 0,
            totalValueEUR: 0,
            categories: [],
            totalStores: 0,
            pendingTransfers: 0
          }
        });
      }
      storeFilter = { store: managerStoreId };
    }

    const totalProducts = await Product.countDocuments({ isActive: true });
    
    // Намиране на продукти с малка наличност чрез Inventory
    const lowStockQuery = { quantity: { $lt: 10 } };
    if (storeFilter.store) {
      lowStockQuery.store = storeFilter.store;
    }
    const lowStockInventory = await Inventory.find(lowStockQuery);
    const lowStock = lowStockInventory.length;
    
    // Изчисляване на стойност чрез инвентара
    const matchStage = storeFilter.store ? { store: storeFilter.store } : {};
    const inventoryValue = await Inventory.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'products',
          localField: 'product',
          foreignField: '_id',
          as: 'productData'
        }
      },
      { $unwind: '$productData' },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $multiply: ['$productData.sellPrice', '$quantity']
            }
          }
        }
      }
    ]);
    
    const categories = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    const totalStores = await Store.countDocuments({ isActive: true });
    const pendingTransfers = await StockTransfer.countDocuments({ status: 'pending' });

    const totalValue = inventoryValue[0]?.total || 0;

    res.json({
      success: true,
      data: {
        totalProducts,
        lowStock,
        totalValue,
        totalValueEUR: Number((totalValue * BGN_TO_EUR_RATE).toFixed(2)), // EUR conversion rate
        categories,
        totalStores,
        pendingTransfers
      }
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ success: false, message: 'Грешка при зареждане на статистики', error: error.message });
  }
});

// Health check endpoints
app.get('/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'OK',
      timestamp: new Date().toISOString(),
      message: 'Business Management System Server Ready!',
      database: {
        status: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
      }
    }
  });
});

// API v1 Health check
app.get('/api/v1/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'OK',
      timestamp: new Date().toISOString(),
      message: 'Business Management System API v1 Ready!',
      database: {
        status: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
      }
    }
  });
});

// Orders API Routes
// Create a new order/sale
app.post('/api/v1/orders', protect, async (req, res) => {
  try {
    const { store, customer, items, paymentMethod, notes, type = 'sale' } = req.body;
    
    if (!store || !items || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Магазин и продукти са задължителни'
      });
    }

    const storeDoc = await Store.findById(store);
    if (!storeDoc) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    const storeInventoryLookup = {};
    if (!Array.isArray(storeDoc.inventory)) {
      storeDoc.inventory = [];
    } else {
      storeDoc.inventory.forEach((entry) => {
        const entryProductId = entry?.product?._id?.toString()
          || (entry?.product && typeof entry.product.toString === 'function'
            ? entry.product.toString()
            : null);
        if (entryProductId) {
          storeInventoryLookup[entryProductId] = entry;
        }
      });
    }

    let storeInventoryChanged = false;

    // Handle customer data without creating new CRM records for walk-ins
    const resolveCustomerName = (entity = {}) => {
      if (typeof entity.name === 'string' && entity.name.trim()) {
        return entity.name.trim();
      }
      const composed = [entity.firstName, entity.lastName]
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => value.trim())
        .join(' ')
        .trim();
      return composed || undefined;
    };

    let customerRefId = null;
    let customerSnapshot = null;

    if (customer && (customer._id || customer.id)) {
      const requestedCustomerId = customer._id || customer.id;
      const existing = await Customer.findById(requestedCustomerId).lean();
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Избраният клиент не е намерен'
        });
      }
      customerRefId = existing._id;
      customerSnapshot = {
        name: resolveCustomerName(existing),
        email: existing.email || '',
        phone: existing.phone || '',
        address: existing.address || {},
        loyaltyTier: existing.loyaltyProgram?.tier,
        isWalkIn: false
      };
    } else if (customer && typeof customer.email === 'string') {
      const normalizedEmail = customer.email.trim().toLowerCase();
      if (normalizedEmail) {
        const existingCustomer = await Customer.findOne({ email: normalizedEmail }).lean();
        if (existingCustomer) {
          customerRefId = existingCustomer._id;
          customerSnapshot = {
            name: resolveCustomerName(existingCustomer),
            email: existingCustomer.email || '',
            phone: existingCustomer.phone || '',
            address: existingCustomer.address || {},
            loyaltyTier: existingCustomer.loyaltyProgram?.tier,
            isWalkIn: false
          };
        }
      }
    }

    if (!customerSnapshot && customer) {
      const walkInName = typeof customer.name === 'string' ? customer.name.trim() : '';
      if (!walkInName) {
        return res.status(400).json({
          success: false,
          message: 'Въведете име на клиента или изберете запис от списъка'
        });
      }
      const walkInEmail = typeof customer.email === 'string' ? customer.email.trim() : '';
      const walkInPhone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
      customerSnapshot = {
        name: walkInName,
        email: walkInEmail || undefined,
        phone: walkInPhone || undefined,
        address: customer.address || {},
        loyaltyTier: customer.loyaltyTier,
        isWalkIn: true
      };
    }

    if (!customerSnapshot) {
      return res.status(400).json({
        success: false,
        message: 'Клиент е задължителен за създаване на поръчка'
      });
    }

    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: 'Неуспешна идентификация на служителя'
      });
    }

    // Generate order number
    const orderCount = await Order.countDocuments() + 1;
    const orderNumber = `ORD-${Date.now()}-${orderCount.toString().padStart(4, '0')}`;

    // Calculate totals
    let subtotal = 0;
    let totalDiscountAmount = 0;
    const processedItems = [];

    for (let item of items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Продукт с ID ${item.product} не е намерен`
        });
      }

      // Support various incoming item shapes: { unitPrice, price, finalPrice }
      const unitPrice = Number(item.unitPrice ?? item.price ?? product.sellPrice) || 0;
      const quantity = Number(item.quantity ?? 1) || 0;
      const discountVal = Math.min(Math.max(Number(item.discount ?? 0) || 0, 0), 100);
      const unit = normalizeUnit(item.unit || product.unitOfMeasure);

      const discountPerUnit = (unitPrice * discountVal) / 100;
      const netUnitPrice = unitPrice - discountPerUnit;
      const itemTotal = Number((netUnitPrice * quantity).toFixed(2));
      subtotal = Number((subtotal + itemTotal).toFixed(2));
      totalDiscountAmount += discountPerUnit * quantity;

      processedItems.push({
        product: item.product,
        quantity,
        unit,
        price: unitPrice,
        unitPrice,
        discount: discountVal,
        total: itemTotal,
        finalPrice: Number(item.finalPrice ?? unitPrice)
      });

      // Update inventory if it's a sale
      if (type === 'sale') {
        let inventory = await Inventory.findOne({ 
          product: item.product, 
          store: store 
        });

        const productIdStr = product?._id?.toString();
        const storeInventoryEntry = productIdStr ? storeInventoryLookup[productIdStr] : null;
        const currentQuantity = storeInventoryEntry
          ? Number(storeInventoryEntry.quantity) || 0
          : inventory
            ? Number(inventory.quantity) || 0
            : 0;
        const updatedQuantity = Math.max(0, currentQuantity - quantity);

        if (storeInventoryEntry) {
          storeInventoryEntry.quantity = updatedQuantity;
        } else if (productIdStr) {
          const newEntry = {
            product: product._id,
            quantity: updatedQuantity,
            minStock: 0
          };
          storeDoc.inventory.push(newEntry);
          storeInventoryLookup[productIdStr] = newEntry;
        }

        if (inventory) {
          inventory.quantity = updatedQuantity;
          await inventory.save();
        } else {
          inventory = new Inventory({
            product: item.product,
            store,
            quantity: updatedQuantity
          });
          await inventory.save();
        }

        // Update product stock
        if (product) {
          const baseStock = Number(product.stock) || 0;
          if (baseStock > 0) {
            product.stock = Math.max(0, baseStock - quantity);
            await product.save();
          }
        }

        storeInventoryChanged = true;
      }
    }

    subtotal = Number(subtotal.toFixed(2));
    const taxRate = 20;
    const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const totalDiscount = Number(totalDiscountAmount.toFixed(2));

    const resolvedPaymentMethod = paymentMethod || 'cash';
    const paymentStatus = resolvedPaymentMethod === 'bank_transfer' ? 'pending' : 'paid';
    const providedTransactionId = resolvedPaymentMethod === 'card' ? req.body.cardTransactionId : undefined;
    const payments = paymentStatus === 'paid'
      ? [{
          method: resolvedPaymentMethod,
          amount: totalAmount,
          ...(providedTransactionId ? { transactionId: providedTransactionId } : {})
        }]
      : [];

    const order = new Order({
      orderNumber,
      type,
      store,
      customer: customerRefId || undefined,
      customerSnapshot,
      customerName: customerSnapshot?.name,
      customerEmail: customerSnapshot?.email,
      customerPhone: customerSnapshot?.phone,
      customerIsWalkIn: customerSnapshot?.isWalkIn || false,
      employee: req.user._id,
      items: processedItems,
      subtotal,
      taxRate,
      taxAmount,
      totalDiscount,
      totalAmount,
      paymentMethod: resolvedPaymentMethod,
      paymentStatus,
      payments,
      status: 'confirmed',
      notes,
      salesperson: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Система'
    });

    await order.save();

    if (type === 'sale' && storeInventoryChanged) {
      await storeDoc.save();
    }
    
    // Populate the response
    const populatedOrder = await Order.findById(order._id)
      .populate('store', 'name city')
      .populate('customer', 'name email phone')
      .populate('employee', 'firstName lastName')
      .populate('items.product', 'name barcode sellPrice');

    res.status(201).json({
      success: true,
      data: populatedOrder
    });
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на поръчка',
      error: error.message
    });
  }
});

const sanitizeCardNumber = (value = '') => value.replace(/[^0-9]/g, '');
const detectCardBrand = (number = '') => {
  if (/^4/.test(number)) return 'VISA';
  if (/^(5[1-5])/.test(number)) return 'Mastercard';
  if (/^3[47]/.test(number)) return 'AMEX';
  if (/^6/.test(number)) return 'Discover';
  return 'Card';
};

const maskCardNumber = (number = '') => {
  const last4 = number.slice(-4) || '****';
  return `**** **** **** ${last4}`;
};

app.post('/api/v1/payments/card', protect, async (req, res) => {
  try {
    const { cardNumber, cardHolder, expiry, cvv, amount, currency = 'BGN' } = req.body;
    const sanitizedCard = sanitizeCardNumber(cardNumber);

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Сумата за плащане трябва да е по-голяма от нула'
      });
    }

    if (!cardHolder || cardHolder.trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Липсва име на картодържател' });
    }

    if (!sanitizedCard || sanitizedCard.length < 12 || sanitizedCard.length > 19) {
      return res.status(400).json({ success: false, message: 'Въведете номер на карта между 12 и 19 цифри' });
    }

    if (!/^[0-9]{3,4}$/.test(String(cvv || ''))) {
      return res.status(400).json({ success: false, message: 'CVV трябва да е 3 или 4 цифри' });
    }

    const expiryMatch = String(expiry || '').match(/^([0-9]{2})\/?([0-9]{2}|[0-9]{4})$/);
    if (!expiryMatch) {
      return res.status(400).json({ success: false, message: 'Невалиден срок на валидност (MM/YY)' });
    }
    const month = Number(expiryMatch[1]);
    let year = Number(expiryMatch[2]);
    if (month < 1 || month > 12) {
      return res.status(400).json({ success: false, message: 'Невалиден месец на валидност' });
    }
    if (year < 100) {
      year += 2000;
    }
    const expiryDate = new Date(year, month, 0);
    if (expiryDate < new Date()) {
      return res.status(400).json({ success: false, message: 'Картата е с изтекла валидност' });
    }

    // Симулиране на комуникация с процесор
    await new Promise(resolve => setTimeout(resolve, 600));
    const transactionId = `CARD-${Date.now()}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;

    res.json({
      success: true,
      data: {
        transactionId,
        status: 'approved',
        maskedCard: maskCardNumber(sanitizedCard),
        brand: detectCardBrand(sanitizedCard),
        processor: 'MockPay',
        amount: Number(amount),
        currency,
        authorizedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Card payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при обработка на плащането'
    });
  }
});

// Get all orders
app.get('/api/v1/orders', protect, async (req, res) => {
  try {
    const { page = 1, limit = 50, type, store, status } = req.query;
    
    const query = {};
    if (type) {
      if (type === 'sale') {
        query.$or = [{ type: 'sale' }, { type: { $exists: false } }];
      } else {
        query.type = type;
      }
    }
    if (store) query.store = store;
    if (status) query.status = status;
    
    // Ограничаване на достъпа за мениджъри
    if (req.user.role === 'manager') {
      const storeAccess = req.user.store || req.user.storeId;
      const storeAccessId =
        storeAccess && typeof storeAccess === 'object'
          ? (storeAccess._id || storeAccess.id || storeAccess)
          : storeAccess;

      if (storeAccessId) {
        query.store = storeAccessId;
      } else {
        return res.json({
          success: true,
          data: [],
          pagination: { current: 1, pages: 0, total: 0 }
        });
      }
    }

    const orders = await Order.find(query)
      .populate('store', 'name city')
      .populate('customer', 'name email phone loyaltyTier')
      .populate('items.product', 'name barcode sellPrice')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Order.countDocuments(query);

    res.json({
      success: true,
      data: orders,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на поръчки',
      error: error.message
    });
  }
});

// Get order by ID
app.get('/api/v1/orders/:id', protect, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('store', 'name city address phone')
      .populate('customer', 'name email phone address loyaltyTier')
      .populate('items.product', 'name barcode sellPrice category');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на поръчка',
      error: error.message
    });
  }
});

// Update order status
app.put('/api/v1/orders/:id/status', protect, async (req, res) => {
  try {
    const { status } = req.body;
    
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status, processedAt: Date.now() },
      { new: true }
    ).populate('store', 'name city')
     .populate('items.product', 'name barcode sellPrice');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при обновяване на статуса',
      error: error.message
    });
  }
});

// Sales stats endpoint
app.get('/api/v1/orders/stats/sales', protect, async (req, res) => {
  try {
    const { startDate, endDate, store } = req.query;
    
    const matchQuery = { type: 'sale' };
    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
    }
    if (store) matchQuery.store = store;

    const stats = await Order.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$total' },
          totalOrders: { $sum: 1 },
          averageOrder: { $avg: '$total' }
        }
      }
    ]);

    const result = stats[0] || { 
      totalSales: 0, 
      totalOrders: 0, 
      averageOrder: 0 
    };

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching sales stats:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на статистики',
      error: error.message
    });
  }
});

// Reports API Routes
// GET /api/v1/reports/sales - Детайлен рапорт за продажби
app.get('/api/v1/reports/sales', async (req, res) => {
  try {
    const { startDate, endDate, store, category } = req.query;
    
    // Построяване на филтър
    const filter = {};
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate + 'T23:59:59.999Z')
      };
    }
    if (store && store !== 'all') {
      filter.store = new mongoose.Types.ObjectId(store);
    }

    // Симулирани данни за рапорт (заменете с реални агрегации)
    const mockSalesData = {
      totalSales: 125000,
      totalOrders: 456,
      totalProfit: 37500,
      averageOrderValue: 274.12,
      growthRate: 0.125,
      dailySales: [
        { date: '2024-11-20', sales: 12500, orders: 45 },
        { date: '2024-11-21', sales: 8900, orders: 32 },
        { date: '2024-11-22', sales: 15600, orders: 58 },
        { date: '2024-11-23', sales: 11200, orders: 41 },
        { date: '2024-11-24', sales: 18900, orders: 67 },
        { date: '2024-11-25', sales: 22100, orders: 78 }
      ],
      salesByCategory: [
        { name: 'LED Лампи', sales: 45000 },
        { name: 'Лустери', sales: 32000 },
        { name: 'Спот осветление', sales: 28000 },
        { name: 'Външно осветление', sales: 20000 }
      ],
      topProducts: [
        { _id: '1', name: 'LED Лампа 15W', category: 'LED Лампи', quantitySold: 156, totalSales: 4680, totalProfit: 1404 },
        { _id: '2', name: 'Лустер Crystal Deluxe', category: 'Лустери', quantitySold: 28, totalSales: 8400, totalProfit: 2520 },
        { _id: '3', name: 'Спот осветление', category: 'Спот осветление', quantitySold: 89, totalSales: 3560, totalProfit: 1068 },
        { _id: '4', name: 'Външна лампа IP65', category: 'Външно осветление', quantitySold: 45, totalSales: 2250, totalProfit: 675 }
      ],
      topStore: { name: 'Главен магазин', sales: 67500 },
      topProduct: { name: 'LED Лампа 15W', quantity: 156 }
    };

    res.json({
      success: true,
      data: mockSalesData
    });

  } catch (error) {
    console.error('Error generating sales report:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на рапорт за продажби',
      error: error.message
    });
  }
});

// GET /api/v1/reports/profit - Рапорт за печалба
app.get('/api/v1/reports/profit', async (req, res) => {
  try {
    const mockProfitData = {
      totalProfit: 37500,
      profitMargin: 0.3,
      roi: 0.42,
      monthlyProfit: [
        { month: '2024-09', profit: 8500, costs: 19500, revenue: 28000 },
        { month: '2024-10', profit: 12000, costs: 28000, revenue: 40000 },
        { month: '2024-11', profit: 17000, costs: 40000, revenue: 57000 }
      ],
      topProfitableCategory: { name: 'LED Лампи', profit: 15000 }
    };

    res.json({
      success: true,
      data: mockProfitData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на рапорт за печалба',
      error: error.message
    });
  }
});

// GET /api/v1/reports/inventory - Рапорт за наличности
app.get('/api/v1/reports/inventory', async (req, res) => {
  try {
    const mockInventoryData = {
      totalValue: 145000,
      lowStockCount: 23,
      slowMovingCount: 15,
      turnoverRate: 4.2,
      items: [
        { _id: '1', product: { name: 'LED Лампа 15W', category: 'LED Лампи' }, quantity: 150, minStock: 20, value: 4500 },
        { _id: '2', product: { name: 'Лустер Crystal', category: 'Лустери' }, quantity: 8, minStock: 10, value: 2400 },
        { _id: '3', product: { name: 'Спот осветление', category: 'Спот' }, quantity: 45, minStock: 15, value: 1800 },
        { _id: '4', product: { name: 'Външна лампа', category: 'Външно' }, quantity: 2, minStock: 1, value: 300 }
      ]
    };

    res.json({
      success: true,
      data: mockInventoryData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на рапорт за наличности',
      error: error.message
    });
  }
});

// GET /api/v1/reports/abc-analysis - ABC анализ
app.get('/api/v1/reports/abc-analysis', async (req, res) => {
  try {
    const mockABCData = {
      categoryA: { count: 15, percentage: 0.2, revenue: 100000 },
      categoryB: { count: 25, percentage: 0.33, revenue: 18750 },
      categoryC: { count: 35, percentage: 0.47, revenue: 6250 },
      products: [
        { _id: '1', name: 'LED Лампа 15W', category: 'LED Лампи', revenue: 25000, revenuePercentage: 0.2, abcClass: 'A' },
        { _id: '2', name: 'Лустер Crystal', category: 'Лустери', revenue: 20000, revenuePercentage: 0.16, abcClass: 'A' },
        { _id: '3', name: 'Спот осветление', category: 'Спот', revenue: 15000, revenuePercentage: 0.12, abcClass: 'B' },
        { _id: '4', name: 'Външна лампа', category: 'Външно', revenue: 5000, revenuePercentage: 0.04, abcClass: 'C' }
      ]
    };

    res.json({
      success: true,
      data: mockABCData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на ABC анализ',
      error: error.message
    });
  }
});
// Notifications API Routes
// GET /api/v1/notifications - Получаване на известия от реалните данни
app.get('/api/v1/notifications', protect, async (req, res) => {
  try {
    const notifications = [];
    const requestedThreshold = parseInt(req.query.threshold, 10);
    const defaultThreshold = Number.isFinite(requestedThreshold) && requestedThreshold > 0
      ? requestedThreshold
      : 3;

    // 1) Ниски наличности
    const inventoryRecords = await Inventory.find({})
      .sort({ quantity: 1, updatedAt: -1 })
      .limit(100)
      .populate('product', 'name category sku barcode sellPrice imageUrl')
      .populate('store', 'name city');

    inventoryRecords.forEach((record) => {
      const minStock = Number.isFinite(record.minStock) && record.minStock > 0
        ? record.minStock
        : defaultThreshold;
      if (record.quantity > minStock) {
        return;
      }

      const criticalCutoff = Math.max(0, Math.floor(minStock * 0.4));
      const type = record.quantity <= criticalCutoff ? 'critical_stock' : 'low_stock';
      const productName = record.product?.name || 'Продукт';
      const storeName = record.store?.name || 'Магазин';

      notifications.push({
        _id: `inventory_${record._id.toString()}`,
        title: type === 'critical_stock' ? 'Критично ниска наличност' : 'Ниска наличност',
        message: `${productName} — ${record.quantity} бр. (${storeName})`,
        type,
        read: false,
        createdAt: record.updatedAt || record.createdAt || new Date(),
        entityType: 'product',
        entityId: record.product?._id,
        link: record.product ? `/products/${record.product._id}` : '/inventory'
      });
    });

    // 2) Заявки за стока
    const pendingRequests = await StockRequest.find({ status: 'pending' })
      .sort({ priority: -1, createdAt: -1 })
      .limit(20)
      .populate('product', 'name')
      .populate('store', 'name city');

    pendingRequests.forEach((request) => {
      notifications.push({
        _id: `stock_request_${request._id.toString()}`,
        title: 'Нова заявка за стока',
        message: `${request.product?.name || request.productName} • ${request.quantity} бр. (${request.store?.name || request.storeName || 'Централен склад'})`,
        type: 'stock_request',
        read: false,
        createdAt: request.createdAt || new Date(),
        entityType: 'stock_request',
        entityId: request._id,
        link: '/requests'
      });
    });

    notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      success: true,
      data: notifications
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на известия',
      error: error.message
    });
  }
});

// PATCH /api/v1/notifications/:id/read - Маркиране като прочетено
app.patch('/api/v1/notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Тук ще актуализирате notification в базата данни
    // await Notification.findByIdAndUpdate(id, { read: true });
    
    res.json({
      success: true,
      message: 'Известието е маркирано като прочетено'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на известие',
      error: error.message
    });
  }
});

// PATCH /api/v1/notifications/read-all - Маркиране на всички като прочетени
app.patch('/api/v1/notifications/read-all', async (req, res) => {
  try {
    // Тук ще актуализирате всички notifications
    // await Notification.updateMany({ read: false }, { read: true });
    
    res.json({
      success: true,
      message: 'Всички известия са маркирани като прочетени'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на известия',
      error: error.message
    });
  }
});

// DELETE /api/v1/notifications/:id - Изтриване на известие
app.delete('/api/v1/notifications/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // await Notification.findByIdAndDelete(id);
    
    res.json({
      success: true,
      message: 'Известието е изтрито успешно'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на известие',
      error: error.message
    });
  }
});

// DELETE /api/v1/notifications/clear-all - Изчистване на всички известия
app.delete('/api/v1/notifications/clear-all', async (req, res) => {
  try {
    // await Notification.deleteMany({});
    
    res.json({
      success: true,
      message: 'Всички известия са изчистени'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при изчистване на известия',
      error: error.message
    });
  }
});

// GET /api/v1/notifications/settings - Настройки за известия
app.get('/api/v1/notifications/settings', async (req, res) => {
  try {
    // Симулирани настройки - заменете с реални данни
    const mockSettings = {
      lowStockEnabled: true,
      lowStockThreshold: 10,
      criticalStockEnabled: true,
      criticalStockThreshold: 5,
      expiringProductsEnabled: true,
      expiringDays: 30,
      emailNotifications: true,
      pushNotifications: true,
      dailyReports: false
    };

    res.json({
      success: true,
      data: mockSettings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на настройки',
      error: error.message
    });
  }
});

// PUT /api/v1/notifications/settings - Запазване на настройки
app.put('/api/v1/notifications/settings', async (req, res) => {
  try {
    const settings = req.body;
    
    // Тук ще запазите настройките в базата данни
    // await NotificationSettings.findOneAndUpdate({}, settings, { upsert: true });
    
    res.json({
      success: true,
      message: 'Настройките са запазени успешно',
      data: settings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при запазване на настройки',
      error: error.message
    });
  }
});

// GET /api/v1/notifications/check-inventory - Проверка на инвентара за известия
app.get('/api/v1/notifications/check-inventory', async (req, res) => {
  try {
    // Симулация на проверка на инвентара за ниски количества
    const lowStockItems = [
      {
        id: 1,
        name: 'LED Лампа 10W',
        currentStock: 5,
        minStock: 10,
        category: 'LED лампи',
        severity: 'warning'
      },
      {
        id: 2,
        name: 'Халогенна лампа 50W',
        currentStock: 2,
        minStock: 15,
        category: 'Халогенни лампи',
        severity: 'critical'
      }
    ];
    
    res.json({
      success: true,
      message: 'Проверката на инвентара е завършена',
      data: {
        lowStockCount: lowStockItems.length,
        items: lowStockItems,
        lastCheck: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при проверка на инвентара',
      error: error.message
    });
  }
});

// POST /api/v1/notifications/check-inventory - Проверка за складови известия
app.post('/api/v1/notifications/check-inventory', async (req, res) => {
  try {
    const notifications = [];
    
    // Намиране на продукти с нисък запас
    const lowStockProducts = await Inventory.aggregate([
      {
        $lookup: {
          from: 'products',
          localField: 'product',
          foreignField: '_id',
          as: 'productInfo'
        }
      },
      { $unwind: '$productInfo' },
      {
        $match: {
          $expr: { $lte: ['$quantity', { $ifNull: ['$minStock', 10] }] }
        }
      }
    ]);

    for (const item of lowStockProducts) {
      const type = item.quantity === 0 ? 'critical_stock' : 
                   item.quantity <= (item.minStock || 1) ? 'critical_stock' : 'low_stock';
      
      notifications.push({
        title: type === 'critical_stock' ? 'Критичен запас' : 'Нисък запас',
        message: `${item.productInfo.name} - ${item.quantity} броя в наличност`,
        type: type,
        productId: item.product,
        storeId: item.store
      });
    }

    // Тук ще запазите notifications в базата данни
    // await Notification.insertMany(notifications);

    res.json({
      success: true,
      message: `Открити са ${notifications.length} нови известия`,
      data: notifications
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при проверка за известия',
      error: error.message
    });
  }
});

const roundCurrency = (value = 0) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const clampPercentage = (value = 0) => {
  const numeric = Number(value) || 0;
  return Math.min(Math.max(numeric, 0), 100);
};

const parseDateOrNow = (value) => {
  if (!value) {
    return new Date();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const parseDateOrNull = (value) => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const normalizeInvoiceItems = (items = []) => {
  return (items || []).map((item = {}) => {
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.price ?? item.unitPrice ?? 0) || 0;
    const taxRate = typeof item.taxRate === 'number' ? item.taxRate : 20;
    const unit = normalizeUnit(item.unit || item.unitOfMeasure);

    return {
      ...item,
      quantity,
      price,
      taxRate,
      unit,
      total: roundCurrency(quantity * price)
    };
  });
};

const calculateInvoiceTotals = (items = [], discount = 0, taxRate = 20) => {
  const subtotal = roundCurrency(items.reduce((sum, item) => sum + (Number(item.total) || 0), 0));
  const discountPct = clampPercentage(discount);
  const discountAmount = roundCurrency(subtotal * (discountPct / 100));
  const taxableAmount = roundCurrency(subtotal - discountAmount);
  const vatPct = clampPercentage(typeof taxRate === 'number' ? taxRate : 20);
  const vatAmount = roundCurrency(taxableAmount * (vatPct / 100));
  const total = roundCurrency(taxableAmount + vatAmount);
  return { subtotal, discountAmount, taxableAmount, vatAmount, total };
};

const getInvoiceOwnerFilter = (user) => {
  if (!user || user.role === 'admin') {
    return {};
  }

  const userId = user._id || user.id;
  if (!userId) {
    return { owner: null };
  }

  return {
    $or: [
      { owner: userId },
      { userId }
    ]
  };
};

const generateInvoiceNumber = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const sequence = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `INV-${year}${month}-${sequence}`;
};

const syncStoreInventorySnapshot = async (storeId) => {
  if (!storeId) {
    return;
  }

  try {
    const inventoryDocs = await Inventory.find({ store: storeId })
      .select('product quantity minStock updatedAt createdAt')
      .lean();

    const normalizedEntries = inventoryDocs.map((doc) => ({
      product: doc.product,
      quantity: clampQuantity(doc.quantity),
      minStock: clampQuantity(doc.minStock)
    }));

    await Store.findByIdAndUpdate(
      storeId,
      { $set: { inventory: normalizedEntries, updatedAt: new Date() } },
      { strict: false }
    );
  } catch (error) {
    console.error('Inventory sync error for store', storeId, error.message);
  }
};

const adjustInventoryQuantity = async (storeId, productId, delta) => {
  if (!storeId || !productId || !delta) {
    return null;
  }

  const existing = await Inventory.findOne({ store: storeId, product: productId });

  if (!existing) {
    if (delta <= 0) {
      return null;
    }
    const newRecord = await Inventory.create({
      store: storeId,
      product: productId,
      quantity: clampQuantity(delta),
      minStock: 1,
      lastUpdated: new Date()
    });
    return newRecord;
  }

  const currentQuantity = Number(existing.quantity) || 0;
  const nextQuantity = clampQuantity(currentQuantity + delta);
  existing.quantity = nextQuantity;
  existing.lastUpdated = new Date();
  await existing.save();
  return existing;
};

const ensureStoreHasSufficientStock = async (storeId, items = [], productDocsById = new Map()) => {
  if (!storeId || !Array.isArray(items) || items.length === 0) {
    return { ok: true };
  }

  const requestedMap = new Map();
  for (const item of items) {
    const productId = resolveDocumentId(item.product);
    const quantity = Number(item.quantity) || 0;
    if (!productId || quantity <= 0) {
      continue;
    }
    requestedMap.set(productId, (requestedMap.get(productId) || 0) + quantity);
  }

  if (requestedMap.size === 0) {
    return { ok: true };
  }

  const productIds = Array.from(requestedMap.keys());
  const inventoryDocs = await Inventory.find({ store: storeId, product: { $in: productIds } }).lean();
  const availableMap = new Map();
  inventoryDocs.forEach((doc) => {
    if (doc?.product) {
      availableMap.set(doc.product.toString(), Number(doc.quantity) || 0);
    }
  });

  const storeDoc = await Store.findById(storeId).select('inventory name').lean();
  const embeddedMap = new Map();
  if (storeDoc?.inventory?.length) {
    storeDoc.inventory.forEach((entry) => {
      if (entry?.product) {
        embeddedMap.set(entry.product.toString(), Number(entry.quantity) || 0);
      }
    });
  }

  const shortages = [];
  requestedMap.forEach((requestedQty, productId) => {
    let available = availableMap.has(productId) ? availableMap.get(productId) : embeddedMap.get(productId) || 0;
    if (requestedQty > available) {
      const productDoc = productDocsById.get(productId);
      const productName = productDoc?.name || productDoc?.model || productId;
      shortages.push({
        productId,
        productName,
        requested: requestedQty,
        available
      });
    }
  });

  if (shortages.length) {
    return { ok: false, shortages };
  }

  return { ok: true };
};

const applyTransferInventoryAdjustments = async (transfer) => {
  if (!transfer || !Array.isArray(transfer.items) || transfer.items.length === 0) {
    return;
  }

  console.log('=== Applying Transfer Inventory Adjustments ===');
  console.log('Transfer ID:', transfer._id);
  console.log('Transfer type:', transfer.type);
  console.log('From store:', transfer.fromStore);
  console.log('To store:', transfer.toStore);
  console.log('Items count:', transfer.items.length);

  for (const item of transfer.items) {
    const quantity = Number(item.quantity) || 0;
    if (!quantity) continue;

    const productId = typeof item.product === 'object' && item.product?._id
      ? item.product._id
      : item.product;
    if (!productId) continue;

    if (transfer.type === 'transfer') {
      if (transfer.fromStore) {
        const fromResult = await adjustInventoryQuantity(transfer.fromStore, productId, -quantity);
        console.log(`  Decreased ${quantity} from store ${transfer.fromStore} for product ${productId}`);
        if (fromResult) {
          console.log(`    New quantity: ${fromResult.quantity}`);
        }
      }

      if (transfer.toStore) {
        const toResult = await adjustInventoryQuantity(transfer.toStore, productId, quantity);
        console.log(`  Increased ${quantity} to store ${transfer.toStore} for product ${productId}`);
        if (toResult) {
          console.log(`    New quantity: ${toResult.quantity}`);
        }
      }
    } else if (['writeoff', 'damaged', 'defective', 'lost'].includes(transfer.type)) {
      if (transfer.fromStore) {
        await adjustInventoryQuantity(transfer.fromStore, productId, -quantity);
      }
    }
  }

  await Promise.all([
    syncStoreInventorySnapshot(transfer.fromStore),
    syncStoreInventorySnapshot(transfer.toStore)
  ]);
};

const revertTransferInventoryAdjustments = async (transfer) => {
  if (!transfer || !Array.isArray(transfer.items) || transfer.items.length === 0) {
    return;
  }

  for (const item of transfer.items) {
    const quantity = Number(item.quantity) || 0;
    if (!quantity) continue;

    const productId = typeof item.product === 'object' && item.product?._id
      ? item.product._id
      : item.product;
    if (!productId) continue;

    if (transfer.type === 'transfer') {
      if (transfer.fromStore) {
        await adjustInventoryQuantity(transfer.fromStore, productId, quantity);
      }

      if (transfer.toStore) {
        await adjustInventoryQuantity(transfer.toStore, productId, -quantity);
      }
    } else if (['writeoff', 'damaged', 'defective', 'lost'].includes(transfer.type)) {
      if (transfer.fromStore) {
        await adjustInventoryQuantity(transfer.fromStore, productId, quantity);
      }
    }
  }

  await Promise.all([
    syncStoreInventorySnapshot(transfer.fromStore),
    syncStoreInventorySnapshot(transfer.toStore)
  ]);
};

// Invoices API Routes
// GET /api/v1/invoices - Получаване на всички фактури
app.get('/api/v1/invoices', protect, async (req, res) => {
  try {
    const filter = getInvoiceOwnerFilter(req.user);
    const invoices = await Invoice.find(filter).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: invoices
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на фактури',
      error: error.message
    });
  }
});

// POST /api/v1/invoices - Създаване на нова фактура
app.post('/api/v1/invoices', protect, async (req, res) => {
  try {
    const invoiceData = req.body || {};

    if (!invoiceData.customer) {
      return res.status(400).json({
        success: false,
        message: 'Моля изберете клиент за фактурата'
      });
    }

    if (!Array.isArray(invoiceData.items) || invoiceData.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Добавете поне един артикул към фактурата'
      });
    }

    const normalizedItems = normalizeInvoiceItems(invoiceData.items);
    const totals = calculateInvoiceTotals(
      normalizedItems,
      invoiceData.discount,
      invoiceData.taxRate
    );

    const userId = req.user?._id || req.user?.id;
    const payload = {
      owner: userId,
      userId,
      number: (invoiceData.number || '').trim() || generateInvoiceNumber(),
      date: parseDateOrNow(invoiceData.date),
      dueDate: parseDateOrNull(invoiceData.dueDate),
      customer: invoiceData.customer,
      items: normalizedItems,
      discount: clampPercentage(invoiceData.discount),
      taxRate: clampPercentage(invoiceData.taxRate ?? 20),
      status: invoiceData.status || 'draft',
      notes: invoiceData.notes || '',
      currency: invoiceData.currency || 'BGN',
      paymentTerms: invoiceData.paymentTerms || 14,
      ...totals
    };

    const newInvoice = await Invoice.create(payload);

    res.status(201).json({
      success: true,
      message: 'Фактурата е създадена успешно',
      data: newInvoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на фактура',
      error: error.message
    });
  }
});

// PUT /api/v1/invoices/:id - Актуализиране на фактура
app.put('/api/v1/invoices/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body || {};
    const filter = { _id: id, ...getInvoiceOwnerFilter(req.user) };
    const existingInvoice = await Invoice.findOne(filter);

    if (!existingInvoice) {
      return res.status(404).json({
        success: false,
        message: 'Фактурата не е намерена'
      });
    }

    const itemsInput = Array.isArray(updateData.items)
      ? updateData.items
      : existingInvoice.items.map((item) => item.toObject());

    if (!itemsInput.length) {
      return res.status(400).json({
        success: false,
        message: 'Фактурата трябва да има поне един артикул'
      });
    }

    const normalizedItems = normalizeInvoiceItems(itemsInput);
    const totals = calculateInvoiceTotals(
      normalizedItems,
      updateData.discount ?? existingInvoice.discount,
      updateData.taxRate ?? existingInvoice.taxRate
    );

    existingInvoice.number = (updateData.number || existingInvoice.number || '').trim() || existingInvoice.number;
    existingInvoice.date = updateData.date ? parseDateOrNow(updateData.date) : existingInvoice.date;
    existingInvoice.dueDate = updateData.dueDate ? parseDateOrNull(updateData.dueDate) : existingInvoice.dueDate;
    existingInvoice.customer = updateData.customer ?? existingInvoice.customer;
    existingInvoice.items = normalizedItems;
    if (!existingInvoice.owner && (existingInvoice.userId || req.user?._id)) {
      existingInvoice.owner = existingInvoice.userId || req.user._id;
    }
    if (!existingInvoice.userId && existingInvoice.owner) {
      existingInvoice.userId = existingInvoice.owner;
    }
    existingInvoice.discount = clampPercentage(updateData.discount ?? existingInvoice.discount);
    existingInvoice.taxRate = clampPercentage(updateData.taxRate ?? existingInvoice.taxRate);
    existingInvoice.status = updateData.status || existingInvoice.status;
    existingInvoice.notes = updateData.notes ?? existingInvoice.notes;
    existingInvoice.currency = updateData.currency || existingInvoice.currency;
    existingInvoice.paymentTerms = updateData.paymentTerms ?? existingInvoice.paymentTerms;
    existingInvoice.subtotal = totals.subtotal;
    existingInvoice.discountAmount = totals.discountAmount;
    existingInvoice.taxableAmount = totals.taxableAmount;
    existingInvoice.vatAmount = totals.vatAmount;
    existingInvoice.total = totals.total;

    const updatedInvoice = await existingInvoice.save();

    res.json({
      success: true,
      message: 'Фактурата е актуализирана успешно',
      data: updatedInvoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на фактура',
      error: error.message
    });
  }
});

// DELETE /api/v1/invoices/:id - Изтриване на фактура
app.delete('/api/v1/invoices/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    const filter = { _id: id, ...getInvoiceOwnerFilter(req.user) };
    const invoice = await Invoice.findOne(filter);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Фактурата не е намерена'
      });
    }

    await invoice.deleteOne();

    res.json({
      success: true,
      message: 'Фактурата е изтрита успешно',
      data: { id }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на фактура',
      error: error.message
    });
  }
});

// GET /api/v1/invoices/:id/pdf - Генериране на PDF
app.get('/api/v1/invoices/:id/pdf', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Тук ще генерирате PDF с библиотека като puppeteer или jsPDF
    // За момента връщаме placeholder response
    
    res.json({
      success: true,
      message: 'PDF генериране - в процес на разработка',
      downloadUrl: `/downloads/invoice_${id}.pdf`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на PDF',
      error: error.message
    });
  }
});

// GET /api/v1/invoices/stats - Статистики за фактури
app.get('/api/v1/invoices/stats', async (req, res) => {
  try {
    // Симулирани статистики
    const stats = {
      totalInvoices: 25,
      paidInvoices: 18,
      pendingInvoices: 6,
      draftInvoices: 1,
      totalRevenue: 45750.50,
      monthlyRevenue: 12300.75,
      averageInvoiceValue: 1830.02,
      topCustomers: [
        { name: 'ООД Електро Плюс', invoices: 8, revenue: 15600 },
        { name: 'ЕООД Осветление Мастър', invoices: 6, revenue: 12400 },
        { name: 'АД Лайт Солушънс', invoices: 4, revenue: 8900 }
      ]
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на статистики',
      error: error.message
    });
  }
});

// GET /api/v1/invoices/vat-report - ДДС отчет
app.get('/api/v1/invoices/vat-report', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    // Симулиран ДДС отчет
    const vatReport = {
      period: `${startDate} - ${endDate}`,
      taxableAmount: 38125.42,
      vatAmount: 7625.08,
      totalAmount: 45750.50,
      vatRate: 0.20,
      invoicesCount: 25,
      breakdown: [
        {
          month: '2024-09',
          taxableAmount: 12000,
          vatAmount: 2400,
          totalAmount: 14400,
          invoicesCount: 8
        },
        {
          month: '2024-10',
          taxableAmount: 15500,
          vatAmount: 3100,
          totalAmount: 18600,
          invoicesCount: 10
        },
        {
          month: '2024-11',
          taxableAmount: 10625.42,
          vatAmount: 2125.08,
          totalAmount: 12750.50,
          invoicesCount: 7
        }
      ]
    };

    res.json({
      success: true,
      data: vatReport
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на ДДС отчет',
      error: error.message
    });
  }
});

// Banking API Routes
// GET /api/v1/banking/transactions - Получаване на банкови транзакции
app.get('/api/v1/banking/transactions', async (req, res) => {
  try {
    const { startDate, endDate, type, status } = req.query;
    
    // Симулирани банкови транзакции
    let mockTransactions = [
      {
        id: '1',
        date: new Date('2024-11-20'),
        amount: 720,
        currency: 'BGN',
        type: 'income',
        description: 'Плащане по фактура INV-202411-001',
        customer: 'ООД Електро Плюс',
        status: 'completed',
        reference: 'INV-202411-001',
        bankReference: 'TXN-20241120-001'
      },
      {
        id: '2',
        date: new Date('2024-11-22'),
        amount: 1140,
        currency: 'BGN',
        type: 'income',
        description: 'Плащане по фактура INV-202411-002',
        customer: 'ЕООД Осветление Мастър',
        status: 'completed',
        reference: 'INV-202411-002',
        bankReference: 'TXN-20241122-001'
      },
      {
        id: '3',
        date: new Date('2024-11-23'),
        amount: -2500,
        currency: 'BGN',
        type: 'expense',
        description: 'Закупуване на стоки - LED осветление',
        supplier: 'ООД ЛЕД Импорт',
        status: 'completed',
        category: 'inventory',
        bankReference: 'TXN-20241123-001'
      },
      {
        id: '4',
        date: new Date('2024-11-24'),
        amount: -480,
        currency: 'BGN',
        type: 'expense',
        description: 'Наем за магазин - ноември 2024',
        supplier: 'ООД Имоти Център',
        status: 'pending',
        category: 'rent',
        bankReference: 'TXN-20241124-001'
      },
      {
        id: '5',
        date: new Date('2024-11-25'),
        amount: -350,
        currency: 'BGN',
        type: 'expense',
        description: 'Заплати - ноември 2024',
        supplier: 'Персонал',
        status: 'completed',
        category: 'salaries',
        bankReference: 'TXN-20241125-001'
      }
    ];

    // Филтриране
    if (startDate) {
      const start = new Date(startDate);
      mockTransactions = mockTransactions.filter(t => new Date(t.date) >= start);
    }

    if (endDate) {
      const end = new Date(endDate);
      mockTransactions = mockTransactions.filter(t => new Date(t.date) <= end);
    }

    if (type) {
      mockTransactions = mockTransactions.filter(t => t.type === type);
    }

    if (status) {
      mockTransactions = mockTransactions.filter(t => t.status === status);
    }

    res.json({
      success: true,
      data: mockTransactions.sort((a, b) => new Date(b.date) - new Date(a.date))
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на транзакции',
      error: error.message
    });
  }
});

// GET /api/v1/banking/balance - Баланс по сметки
app.get('/api/v1/banking/balance', async (req, res) => {
  try {
    const mockBalance = {
      primary: {
        currency: 'BGN',
        balance: 15750.45,
        accountNumber: 'BG80BNBG96611020345678',
        bank: 'Българска пощенска банка',
        iban: 'BG80BNBG96611020345678',
        bic: 'BNBGBGSD'
      },
      secondary: {
        currency: 'EUR',
        balance: 2840.30,
        accountNumber: 'BG52STSA93000000123456',
        bank: 'ДСК Банк',
        iban: 'BG52STSA93000000123456',
        bic: 'STSABGSX'
      },
      total: {
        bgnEquivalent: 21328.53, // 15750.45 + (2840.30 * 1.95583)
        lastUpdate: new Date().toISOString()
      }
    };

    res.json({
      success: true,
      data: mockBalance
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на баланс',
      error: error.message
    });
  }
});

// POST /api/v1/banking/transfer - Създаване на превод
app.post('/api/v1/banking/transfer', async (req, res) => {
  try {
    const { amount, recipient, description, currency = 'BGN' } = req.body;

    if (!amount || !recipient) {
      return res.status(400).json({
        success: false,
        message: 'Моля попълнете сума и получател'
      });
    }

    const transfer = {
      id: Date.now().toString(),
      amount: parseFloat(amount),
      recipient,
      description,
      currency,
      status: 'pending',
      createdAt: new Date(),
      reference: `TRF-${Date.now()}`,
      estimatedProcessing: '1-2 работни дни'
    };

    res.status(201).json({
      success: true,
      message: 'Преводът е създаден успешно',
      data: transfer
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на превод',
      error: error.message
    });
  }
});

// GET /api/v1/banking/analysis - Финансов анализ
app.get('/api/v1/banking/analysis', async (req, res) => {
  try {
    const { period = 'month' } = req.query;
    
    // Симулиран анализ за месец
    const analysis = {
      period: period,
      income: 3450.75,
      expenses: 2330.50,
      netProfit: 1120.25,
      profitMargin: 32.46,
      transactionCount: 15,
      averageTransaction: 230.05,
      expensesByCategory: {
        'inventory': 2500.00,
        'rent': 480.00,
        'salaries': 1200.00,
        'utilities': 150.50,
        'other': 200.00
      },
      monthlyTrend: [
        { month: 'Септември', income: 3200, expenses: 2100, profit: 1100 },
        { month: 'Октомври', income: 3800, expenses: 2500, profit: 1300 },
        { month: 'Ноември', income: 3450.75, expenses: 2330.50, profit: 1120.25 }
      ],
      topExpenseCategories: [
        { category: 'inventory', amount: 2500.00, percentage: 53.9 },
        { category: 'salaries', amount: 1200.00, percentage: 25.9 },
        { category: 'rent', amount: 480.00, percentage: 10.3 }
      ]
    };

    res.json({
      success: true,
      data: analysis
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при финансов анализ',
      error: error.message
    });
  }
});

// GET /api/v1/banking/match-payments - Свързване на плащания с фактури
app.get('/api/v1/banking/match-payments', async (req, res) => {
  try {
    // Симулирани данни за свързани и несвързани плащания
    const matched = [
      {
        transaction: {
          id: '1',
          description: 'Плащане по фактура INV-202411-001',
          amount: 720,
          date: '2024-11-20',
          reference: 'INV-202411-001'
        },
        invoiceNumber: 'INV-202411-001',
        matched: true,
        confidence: 100
      },
      {
        transaction: {
          id: '2',
          description: 'Плащане по фактура INV-202411-002',
          amount: 1140,
          date: '2024-11-22',
          reference: 'INV-202411-002'
        },
        invoiceNumber: 'INV-202411-002',
        matched: true,
        confidence: 100
      }
    ];

    const unmatched = [
      {
        transaction: {
          id: '6',
          description: 'Банков превод от неизвестен клиент',
          amount: 450,
          date: '2024-11-24'
        },
        matched: false,
        possibleMatches: []
      },
      {
        transaction: {
          id: '7',
          description: 'Плащане кеш',
          amount: 230,
          date: '2024-11-25'
        },
        matched: false,
        possibleMatches: ['INV-202411-003']
      }
    ];

    const totalTransactions = matched.length + unmatched.length;
    const matchRate = (matched.length / totalTransactions) * 100;

    res.json({
      success: true,
      data: {
        matched,
        unmatched,
        matchRate,
        statistics: {
          totalTransactions,
          matchedCount: matched.length,
          unmatchedCount: unmatched.length,
          averageConfidence: matched.reduce((sum, m) => sum + m.confidence, 0) / matched.length
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при свързване на плащания',
      error: error.message
    });
  }
});

// GET /api/v1/banking/exchange-rates - Валутни курсове
app.get('/api/v1/banking/exchange-rates', async (req, res) => {
  try {
    // Симулирани курсове (в реалността ще се зареждат от БНБ API)
    const exchangeRates = {
      date: new Date().toISOString().split('T')[0],
      baseCurrency: 'BGN',
      source: 'БНБ',
      rates: {
        'EUR': BGN_TO_EUR_RATE,
        'USD': 0.5512,
        'GBP': 0.4345,
        'CHF': 0.4892,
        'JPY': 82.45,
        'RUB': 53.12,
        'TRY': 18.97,
        'RON': 2.453,
        'HUF': 201.23,
        'CZK': 12.45,
        'PLN': 2.234,
        'SEK': 5.712,
        'NOK': 5.934
      },
      lastUpdate: new Date().toISOString()
    };

    res.json({
      success: true,
      data: exchangeRates
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на валутни курсове',
      error: error.message
    });
  }
});

// POST /api/v1/banking/convert-currency - Конвертиране на валути
app.post('/api/v1/banking/convert-currency', async (req, res) => {
  try {
    const { amount, fromCurrency, toCurrency } = req.body;

    if (!amount || !fromCurrency || !toCurrency) {
      return res.status(400).json({
        success: false,
        message: 'Моля попълнете всички полета'
      });
    }

    // Симулирани курсове
    const rates = {
      'BGN': 1,
      'EUR': BGN_TO_EUR_RATE,
      'USD': 0.5512,
      'GBP': 0.4345
    };

    let convertedAmount;
    let rate;

    if (fromCurrency === 'BGN') {
      rate = rates[toCurrency];
      if (!rate) {
        throw new Error(`Няма курс за валута ${toCurrency}`);
      }
      convertedAmount = amount * rate;
    } else if (toCurrency === 'BGN') {
      const fromRate = rates[fromCurrency];
      if (!fromRate) {
        throw new Error(`Няма курс за валута ${fromCurrency}`);
      }
      rate = fromCurrency === 'EUR' ? EUR_TO_BGN_RATE : (1 / fromRate);
      convertedAmount = amount * rate;
    } else {
      // Преобразуване чрез BGN
      const fromRate = rates[fromCurrency];
      const toRate = rates[toCurrency];
      if (!fromRate || !toRate) {
        throw new Error(`Няма курс за валути ${fromCurrency}/${toCurrency}`);
      }
      const toBgn = amount / fromRate;
      convertedAmount = toBgn * toRate;
      rate = toRate / fromRate;
    }

    res.json({
      success: true,
      data: {
        originalAmount: amount,
        convertedAmount: Math.round(convertedAmount * 100) / 100,
        fromCurrency,
        toCurrency,
        rate: Math.round(rate * 100000) / 100000,
        date: new Date().toISOString().split('T')[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при конвертиране на валута',
      error: error.message
    });
  }
});

// GET /api/v1/banking/tax-report - Данъчен отчет
app.get('/api/v1/banking/tax-report', async (req, res) => {
  try {
    const { startDate, endDate, reportType = 'vat' } = req.query;
    
    let report;
    
    if (reportType === 'vat') {
      report = {
        type: 'ДДС Отчет',
        period: `${startDate} - ${endDate}`,
        taxRate: 20,
        taxableIncome: 28750.42,
        vatAmount: 5750.08,
        totalIncome: 34500.50,
        taxableExpenses: 18500.30,
        vatOnExpenses: 3700.06,
        netVatDue: 2050.02,
        breakdown: [
          {
            category: 'Продажби',
            taxableAmount: 28750.42,
            vatAmount: 5750.08
          },
          {
            category: 'Закупувания',
            taxableAmount: -18500.30,
            vatAmount: -3700.06
          }
        ]
      };
    } else if (reportType === 'income') {
      report = {
        type: 'Данък върху доходите',
        period: `${startDate} - ${endDate}`,
        grossIncome: 34500.50,
        allowableDeductions: 18500.30,
        taxableIncome: 16000.20,
        taxRate: 10,
        taxDue: 1600.02,
        quarterlyPayments: 1200.00,
        balanceDue: 400.02
      };
    }

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на данъчен отчет',
      error: error.message
    });
  }
});

// Security and Performance API Routes
import tokenService from './services/tokenService.js';
//import auditLogger from './services/auditLogger.js';
import automaticBackupService from './services/automaticBackupService.js';

// POST /api/v1/auth/refresh - Refresh токени
app.post('/api/v1/auth/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token required'
      });
    }

    const userAgent = req.get('User-Agent');
    const ipAddress = req.ip || req.connection.remoteAddress;

    const result = tokenService.refreshTokens(refreshToken, userAgent, ipAddress);
    
    if (result.success) {
      // Log successful token refresh
      auditLogger.logAuth(result.tokens.userId || 'unknown', 'TOKEN_REFRESH', {
        userAgent,
        ipAddress,
        success: true
      });

      res.json({
        success: true,
        message: 'Tokens refreshed successfully',
        ...result.tokens
      });
    } else {
      // Log failed token refresh
      auditLogger.logSecurity('TOKEN_REFRESH_FAILED', 'WARNING', {
        userAgent,
        ipAddress,
        error: result.message
      });

      res.status(401).json({
        success: false,
        message: result.message
      });
    }
  } catch (error) {
    auditLogger.logSecurity('TOKEN_REFRESH_ERROR', 'ERROR', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      message: 'Грешка при обновяване на токени',
      error: error.message
    });
  }
});

// POST /api/v1/auth/logout - Logout с отзовавоне на токени
app.post('/api/v1/auth/logout', tokenService.createAuthMiddleware(), async (req, res) => {
  try {
    const userId = req.user.userId;
    const token = req.token;

    // Blacklist current access token
    tokenService.blacklistToken(token);

    // Revoke all refresh tokens for user
    const revokedCount = tokenService.revokeAllUserTokens(userId);

    // Log logout
    auditLogger.logAuth(userId, 'LOGOUT', {
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip || req.connection.remoteAddress,
      tokensRevoked: revokedCount
    });

    res.json({
      success: true,
      message: 'Logged out successfully',
      tokensRevoked: revokedCount
    });
  } catch (error) {
    auditLogger.logSecurity('LOGOUT_ERROR', 'ERROR', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      message: 'Грешка при излизане от системата',
      error: error.message
    });
  }
});

// GET /api/v1/security/sessions - Активни сесии на потребителя
app.get('/api/v1/security/sessions', tokenService.createAuthMiddleware(), async (req, res) => {
  try {
    const userId = req.user.userId;
    const sessions = tokenService.getUserActiveSessions(userId);

    res.json({
      success: true,
      data: sessions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на сесии',
      error: error.message
    });
  }
});

// DELETE /api/v1/security/sessions/:tokenId - Прекратяване на сесия
app.delete('/api/v1/security/sessions/:tokenId', tokenService.createAuthMiddleware(), async (req, res) => {
  try {
    const userId = req.user.userId;
    const { tokenId } = req.params;
    
    const revoked = tokenService.revokeRefreshToken(tokenId);
    
    if (revoked) {
      auditLogger.logSecurity('SESSION_REVOKED', 'INFO', {
        userId,
        tokenId,
        revokedBy: userId
      });

      res.json({
        success: true,
        message: 'Сесията е прекратена успешно'
      });
    } else {
      res.status(404).json({
        success: false,
        message: 'Сесията не е намерена'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при прекратяване на сесия',
      error: error.message
    });
  }
});

// GET /api/v1/security/token-stats - Статистики за токените
app.get('/api/v1/security/token-stats', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const stats = tokenService.getTokenStatistics();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на статистики',
      error: error.message
    });
  }
});

// Audit Logger Routes
// GET /api/v1/audit/activities - Последни дейности
app.get('/api/v1/audit/activities', tokenService.createAuthMiddleware(), async (req, res) => {
  try {
    const { limit = 100, category, userId } = req.query;
    const activities = auditLogger.getRecentActivities(parseInt(limit), category, userId);
    
    res.json({
      success: true,
      data: activities
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на дейности',
      error: error.message
    });
  }
});

// POST /api/v1/audit/search - Търсене в audit логовете
app.post('/api/v1/audit/search', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const criteria = req.body;
    const results = await auditLogger.searchLogs(criteria);
    
    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при търсене в логове',
      error: error.message
    });
  }
});

// GET /api/v1/audit/statistics - Статистики за audit
app.get('/api/v1/audit/statistics', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const stats = auditLogger.getAuditStatistics(parseInt(days));
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на статистики',
      error: error.message
    });
  }
});

// Backup Routes
// GET /api/v1/backup/status - Статус на backup системата
app.get('/api/v1/backup/status', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const status = await automaticBackupService.getBackupStatus();
    
    res.json(status);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на backup статус',
      error: error.message
    });
  }
});

// POST /api/v1/backup/create - Ръчно създаване на backup
app.post('/api/v1/backup/create', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const { name } = req.body;
    const result = await automaticBackupService.createManualBackup(name);
    
    // Log backup creation
    auditLogger.logSystem('MANUAL_BACKUP_CREATED', 'INFO', {
      userId: req.user.userId,
      backupName: result.data?.name,
      success: result.success
    });

    if (result.success) {
      res.json(result);
    } else {
      res.status(500).json(result);
    }
  } catch (error) {
    auditLogger.logSystem('MANUAL_BACKUP_ERROR', 'ERROR', {
      userId: req.user.userId,
      error: error.message
    });

    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на backup',
      error: error.message
    });
  }
});

// Performance Monitoring Route
app.get('/api/v1/system/performance', tokenService.createAuthMiddleware(), tokenService.createRoleMiddleware(['admin']), async (req, res) => {
  try {
    const performance = {
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage(),
      nodeVersion: process.version,
      platform: process.platform,
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString()
    };

    res.json({
      success: true,
      data: performance
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на performance данни',
      error: error.message
    });
  }
});

// CRM API Routes
// GET /api/v1/crm/customers - Получаване на клиенти
app.get('/api/v1/crm/customers', async (req, res) => {
  try {
    console.log('🔍 CRM Customers endpoint called with query:', req.query);
    const { status, type, loyaltyTier, search, page = 1, limit = 50 } = req.query;
    
    // Симулирани клиенти
    let mockCustomers = [
      {
        id: '1',
        type: 'corporate',
        name: 'ООД Електро Плюс',
        contactPerson: 'Иван Петров',
        email: 'office@electroplus.bg',
        phone: '+359 2 123 4567',
        address: {
          street: 'ул. Витоша 15',
          city: 'София',
          postalCode: '1000',
          country: 'България'
        },
        taxNumber: '123456789',
        loyaltyTier: 'gold',
        totalSpent: 15600.50,
        totalOrders: 12,
        lastOrderDate: new Date('2024-11-20'),
        registrationDate: new Date('2023-06-15'),
        status: 'active',
        tags: ['VIP', 'Търговски клиент', 'LED специалист'],
        notes: 'Основен партньор за LED осветление. Винаги плаща в срок.',
        assignedSalesperson: 'Мария Георгиева'
      },
      {
        id: '2',
        type: 'corporate',
        name: 'ЕООД Осветление Мастър',
        contactPerson: 'Петър Димитров',
        email: 'info@osvetlen-master.bg',
        phone: '+359 32 123 456',
        address: {
          street: 'бул. България 45',
          city: 'Пловдив',
          postalCode: '4000',
          country: 'България'
        },
        taxNumber: '987654321',
        loyaltyTier: 'silver',
        totalSpent: 8900.25,
        totalOrders: 8,
        lastOrderDate: new Date('2024-11-22'),
        registrationDate: new Date('2023-09-10'),
        status: 'active',
        tags: ['Редовен клиент', 'Пловдив регион'],
        notes: 'Специализирани в луксозни лустри.',
        assignedSalesperson: 'Георги Стоянов'
      },
      {
        id: '3',
        type: 'individual',
        name: 'Анна Николова',
        email: 'anna.nikolova@gmail.com',
        phone: '+359 88 123 4567',
        address: {
          street: 'ул. Оборище 12, ап. 5',
          city: 'София',
          postalCode: '1504',
          country: 'България'
        },
        loyaltyTier: 'bronze',
        totalSpent: 1200.75,
        totalOrders: 3,
        lastOrderDate: new Date('2024-11-18'),
        registrationDate: new Date('2024-03-20'),
        status: 'active',
        tags: ['Частен клиент', 'Онлайн поръчки'],
        notes: 'Интересува се от модерно LED осветление.',
        assignedSalesperson: 'Мария Георгиева'
      }
    ];

    // Apply filters
    if (status) {
      mockCustomers = mockCustomers.filter(c => c.status === status);
    }

    if (type) {
      mockCustomers = mockCustomers.filter(c => c.type === type);
    }

    if (loyaltyTier) {
      mockCustomers = mockCustomers.filter(c => c.loyaltyTier === loyaltyTier);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      mockCustomers = mockCustomers.filter(c => 
        c.name.toLowerCase().includes(searchLower) ||
        c.email.toLowerCase().includes(searchLower) ||
        c.phone.includes(search)
      );
    }

    // Sort by total spent (descending)
    mockCustomers.sort((a, b) => b.totalSpent - a.totalSpent);

    console.log('✅ Returning customers:', mockCustomers.length, 'items');
    res.json({
      success: true,
      data: mockCustomers,
      total: mockCustomers.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на клиенти',
      error: error.message
    });
  }
});

// GET /api/v1/crm/analytics - CRM анализи
app.get('/api/v1/crm/analytics', async (req, res) => {
  try {
    // Mock analytics data
    const analytics = {
      totalCustomers: 156,
      activeCustomers: 142,
      corporateCustomers: 89,
      individualCustomers: 67,
      
      loyaltyDistribution: {
        bronze: 45,
        silver: 67,
        gold: 32,
        platinum: 12
      },

      totalRevenue: 485670.50,
      averageOrderValue: 1245.80,

      topCustomers: [
        { id: '1', name: 'ООД Електро Плюс', totalSpent: 15600.50, totalOrders: 12 },
        { id: '2', name: 'ЕООД Осветление Мастър', totalSpent: 8900.25, totalOrders: 8 }
      ]
    };

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при зареждане на analytics',
      error: error.message
    });
  }
});

// POST /api/v1/crm/customers - Създаване на нов клиент
app.post('/api/v1/crm/customers', async (req, res) => {
  try {
    const customerData = req.body;
    
    const newCustomer = {
      id: Date.now().toString(),
      ...customerData,
      registrationDate: new Date(),
      totalSpent: 0,
      totalOrders: 0,
      loyaltyTier: 'bronze',
      status: 'active'
    };

    res.status(201).json({
      success: true,
      message: 'Клиентът е създаден успешно',
      data: newCustomer
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на клиент',
      error: error.message
    });
  }
});

// PUT /api/v1/crm/customers/:id - Актуализиране на клиент
app.put('/api/v1/crm/customers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const updatedCustomer = {
      id,
      ...updateData,
      updatedAt: new Date()
    };

    res.json({
      success: true,
      message: 'Клиентът е актуализиран успешно',
      data: updatedCustomer
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на клиент',
      error: error.message
    });
  }
});

// DELETE /api/v1/crm/customers/:id - Изтриване на клиент
app.delete('/api/v1/crm/customers/:id', async (req, res) => {
  try {
    const { id } = req.params;

    res.json({
      success: true,
      message: 'Клиентът е изтрит успешно',
      data: { id }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на клиент',
      error: error.message
    });
  }
});

// BNB Exchange Rates Proxy - заобикаляне на CORS
app.get('/api/v1/exchange-rates', async (req, res) => {
  try {
    // Използваме по-стара дата за тестване (БНБ няма данни за бъдещи дати)
    const testDate = '20240325'; // Използваме работна дата
    const bnbUrl = `https://www.bnb.bg/PublicationsOnline/XML/ExchangeRates/2024/XRates_${testDate}.xml`;
    
    console.log('🌐 Заявка към БНБ:', bnbUrl);
    
    // Използваме node fetch за заявка към БНБ
    const fetch = (await import('node-fetch')).default;
    const response = await fetch(bnbUrl, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    console.log('📡 БНБ отговор статус:', response.status, response.statusText);
    
    if (!response.ok) {
      throw new Error(`БНБ API недостъпно: ${response.status} ${response.statusText}`);
    }
    
    const xmlData = await response.text();
    
    // Парсиране на XML данните
    const rates = {};
    const dateMatch = xmlData.match(/<TARGETDATE>(\d{4}-\d{2}-\d{2})<\/TARGETDATE>/);
    const date = dateMatch ? dateMatch[1] : today.substring(0,4) + '-' + today.substring(4,6) + '-' + today.substring(6,8);
    
    // Логване на XML за debug
    console.log('🔍 XML данни получени от БНБ:', xmlData.substring(0, 500));
    
    // Извличане на курсовете - различни формати на БНБ XML
    const rateMatches = [...xmlData.matchAll(/<ROW>(.*?)<\/ROW>/gs)];
    console.log(`📊 Намерени ${rateMatches.length} реда с курсове`);
    
    for (const match of rateMatches) {
      const rowData = match[1];
      const codeMatch = rowData.match(/<CODE>([^<]+)<\/CODE>/);
      const rateMatch = rowData.match(/<RATE>([^<]+)<\/RATE>/);
      const ratioMatch = rowData.match(/<RATIO>([^<]+)<\/RATIO>/);
      
      if (codeMatch && rateMatch) {
        const currency = codeMatch[1];
        const rate = parseFloat(rateMatch[1]);
        const ratio = ratioMatch ? parseFloat(ratioMatch[1]) : 1;
        
        if (!isNaN(rate) && rate > 0) {
          // БНБ дава колко лева за ratio единици от валутата
          // Искаме колко от валутата за 1 лев
          rates[currency] = ratio / rate;
          console.log(`💱 ${currency}: ${rate} BGN за ${ratio} ${currency} -> 1 BGN = ${rates[currency]} ${currency}`);
        }
      }
    }
    
    res.json({
      success: true,
      data: {
        date: date,
        baseCurrency: 'BGN',
        rates: rates,
        source: 'БНБ'
      }
    });
    
  } catch (error) {
    // Fallback към mock данни
    console.warn('БНБ API грешка, използваме mock данни:', error.message);
    
    const mockRates = {
      date: new Date().toISOString().split('T')[0],
      baseCurrency: 'BGN',
      rates: {
        'EUR': BGN_TO_EUR_RATE,
        'USD': 0.5512,
        'GBP': 0.4345,
        'CHF': 0.4892,
        'JPY': 82.45,
        'RUB': 53.12,
        'TRY': 18.97,
        'RON': 2.453,
        'HUF': 201.23,
        'CZK': 12.45,
        'PLN': 2.234,
        'SEK': 5.712,
        'NOK': 5.934
      },
      source: 'Mock данни (БНБ API недостъпно)'
    };
    
    res.json({
      success: true,
      data: mockRates
    });
  }
});

// Customers API endpoints
app.get('/api/v1/customers', async (req, res) => {
  try {
    // Ако има потребител, филтрира по userId, иначе показва всички
    const query = req.user ? { userId: req.user._id } : {};
    const customers = await Customer.find(query).sort({ createdAt: -1 });
    res.json({
      success: true,
      data: customers
    });
  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Грешка при зареждане на клиенти',
      error: error.message 
    });
  }
});

app.post('/api/v1/customers', async (req, res) => {
  try {
    const customerData = {
      ...req.body
    };

    if (req.user?._id) {
      customerData.userId = req.user._id;
    }

    if (typeof customerData.status === 'string') {
      customerData.status = customerData.status === 'inactive' ? 'inactive' : 'active';
      customerData.isActive = customerData.status === 'active';
    } else if (typeof customerData.isActive === 'boolean') {
      customerData.status = customerData.isActive ? 'active' : 'inactive';
    } else {
      customerData.status = 'active';
      customerData.isActive = true;
    }
    
    const customer = new Customer(customerData);
    await customer.save();
    res.status(201).json({
      success: true,
      data: customer,
      message: 'Клиентът е създаден успешно'
    });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(400).json({ 
      success: false, 
      message: 'Грешка при създаване на клиент',
      error: error.message 
    });
  }
});

app.put('/api/v1/customers/:id', async (req, res) => {
  try {
    const updates = { ...req.body };
    if (typeof updates.status === 'string') {
      updates.status = updates.status === 'inactive' ? 'inactive' : 'active';
      updates.isActive = updates.status === 'active';
    } else if (typeof updates.isActive === 'boolean') {
      updates.status = updates.isActive ? 'active' : 'inactive';
    }

    const customer = await Customer.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    res.json({
      success: true,
      data: customer,
      message: 'Клиентът е актуализиран успешно'
    });
  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(400).json({
      success: false,
      message: 'Грешка при актуализиране на клиент',
      error: error.message
    });
  }
});

app.delete('/api/v1/customers/:id', async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Soft delete to keep history intact
    customer.isActive = false;
    customer.status = 'inactive';
    await customer.save();

    res.json({
      success: true,
      message: 'Клиентът е деактивиран успешно',
      data: { id: customer._id }
    });
  } catch (error) {
    console.error('Error deleting customer:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на клиент',
      error: error.message
    });
  }
});

// Serve React app for all non-API routes (for production)
app.get('*', (req, res) => {
  // Skip API routes
  if (req.originalUrl.startsWith('/api')) {
    return res.status(404).json({
      success: false,
      message: `API route ${req.originalUrl} not found`
    });
  }
  
  // Serve React app for all non-API routes
  res.sendFile(path.join(__dirname, '../client/build/index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log('🚀 Starting Business Management System - Management Server...');
  console.log(`🚀 API listening on http://localhost:${PORT}`);
  console.log(`📚 Test API: http://localhost:${PORT}/api/v1/test`);
  console.log(`🏥 Health: http://localhost:${PORT}/health`);
  console.log('');
  console.log('✅ За production build React файловете се сервират от същия порт.');
  console.log('💡 За development UI стартирайте `npm run dev` в client/ (CRA по подразбиране на http://localhost:3000).');
});
