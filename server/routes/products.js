const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const buildCaseInsensitiveFilter = (value) => ({ $regex: new RegExp(`^${escapeRegex(value)}$`, 'i') });
const normalizeText = (value = '') => value.trim().toLowerCase();
const isSameText = (a, b) => normalizeText(a) === normalizeText(b);

const normalizeProductPayload = (body = {}) => {
  const payload = { ...body };

  if (payload.name) {
    payload.name = payload.name.trim();
  }

  if (payload.category) {
    payload.category = payload.category.trim();
  }

  if (payload.model) {
    payload.model = payload.model.trim();
  }

  if (typeof payload.imageUrl === 'string') {
    payload.imageUrl = payload.imageUrl.trim();
  }

  if (payload.stock === undefined || payload.stock === '') {
    payload.stock = 0;
  } else {
    payload.stock = Number(payload.stock);
  }

  if (payload.sellPrice !== undefined && payload.sellPrice !== '') {
    payload.sellPrice = Number(payload.sellPrice);
  }

  if (payload.costPrice !== undefined && payload.costPrice !== '') {
    payload.costPrice = Number(payload.costPrice);
  }

  if (payload.price && typeof payload.price === 'object') {
    const price = { ...payload.price };

    if (price.purchase === undefined || price.purchase === '') {
      price.purchase = 0;
    } else {
      price.purchase = Number(price.purchase);
    }
    if (payload.costPrice === undefined) {
      payload.costPrice = price.purchase;
    }

    if (price.retail === undefined || price.retail === '') {
      price.retail = 0;
    } else {
      price.retail = Number(price.retail);
    }
    if (payload.sellPrice === undefined) {
      payload.sellPrice = price.retail;
    }

    if (price.wholesale === undefined || price.wholesale === '') {
      price.wholesale = 0;
    } else {
      price.wholesale = Number(price.wholesale);
    }

    if (price.vat === undefined || price.vat === '') {
      price.vat = Number(((price.retail || 0) * 0.2).toFixed(2));
    } else {
      price.vat = Number(price.vat);
    }

    payload.price = price;
  }

  ['brand', 'description', 'barcode', 'imageUrl'].forEach((key) => {
    if (payload[key] === '') {
      delete payload[key];
    }
  });

  return payload;
};

// @desc    Get all products
// @route   GET /api/products
// @access  Private
const getProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      brand,
      search,
      minPrice,
      maxPrice,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      isActive = 'true'
    } = req.query;

    // Build query
    const query = {};

    if (isActive !== 'all') {
      query.isActive = isActive === 'true';
    }

    if (category) {
      query.category = category;
    }

    if (brand) {
      query.brand = new RegExp(brand, 'i');
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    if (minPrice || maxPrice) {
      query['price.retail'] = {};
      if (minPrice) query['price.retail'].$gte = Number(minPrice);
      if (maxPrice) query['price.retail'].$lte = Number(maxPrice);
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (page - 1) * limit;
    const products = await Product.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(Number(limit));

    const total = await Product.countDocuments(query);
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      count: products.length,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages
      },
      data: products
    });

  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на продуктите'
    });
  }
};

// @desc    Get single product
// @route   GET /api/products/:id
// @access  Private
const getProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Продуктът не е намерен'
      });
    }

    res.json({
      success: true,
      data: product
    });

  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на продукта'
    });
  }
};

// @desc    Create new product
// @route   POST /api/products
// @access  Private (Manager/Admin only)
const createProduct = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    // SKU check removed

    const normalizedPayload = normalizeProductPayload(req.body);
    const duplicateFilters = [];
    if (normalizedPayload.name) {
      duplicateFilters.push({ name: buildCaseInsensitiveFilter(normalizedPayload.name) });
      if (normalizedPayload.model) {
        duplicateFilters.push({
          name: buildCaseInsensitiveFilter(normalizedPayload.name),
          model: buildCaseInsensitiveFilter(normalizedPayload.model)
        });
      }
    }
    if (normalizedPayload.barcode) {
      duplicateFilters.push({ barcode: buildCaseInsensitiveFilter(normalizedPayload.barcode) });
    }
    if (normalizedPayload.sku) {
      duplicateFilters.push({ sku: buildCaseInsensitiveFilter(normalizedPayload.sku) });
    }

    if (duplicateFilters.length > 0) {
      const existingProduct = await Product.findOne({ $or: duplicateFilters }).lean();
      if (existingProduct) {
        const conflictMessage = (() => {
          if (normalizedPayload.barcode && isSameText(existingProduct.barcode, normalizedPayload.barcode)) {
            return 'Продукт с този баркод вече съществува в базата данни.';
          }
          if (normalizedPayload.sku && isSameText(existingProduct.sku, normalizedPayload.sku)) {
            return 'Продукт с този SKU код вече съществува в базата данни.';
          }
          if (normalizedPayload.model && normalizedPayload.name &&
            isSameText(existingProduct.name, normalizedPayload.name) &&
            isSameText(existingProduct.model, normalizedPayload.model)) {
            return 'Продукт с това име и модел вече съществува в базата данни.';
          }
          if (normalizedPayload.name && isSameText(existingProduct.name, normalizedPayload.name)) {
            return 'Продукт с това име вече е добавен.';
          }
          return 'Този продукт вече съществува в базата данни.';
        })();
        return res.status(409).json({
          success: false,
          message: conflictMessage
        });
      }
    }

    const product = await Product.create(normalizedPayload);

    res.status(201).json({
      success: true,
      data: product
    });

  } catch (error) {
    console.error('Create product error:', error);
    if (error.code === 11000) {
      const duplicatedField = Object.keys(error.keyPattern || {})[0];
      const fieldLabels = {
        barcode: 'баркод',
        sku: 'SKU код'
      };
      const fieldLabel = fieldLabels[duplicatedField] || 'данни';
      return res.status(409).json({
        success: false,
        message: `Продукт с този ${fieldLabel} вече съществува в базата данни.`
      });
    }
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на продукта'
    });
  }
};

// @desc    Update product
// @route   PUT /api/products/:id
// @access  Private (Manager/Admin only)
const updateProduct = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    let product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Продуктът не е намерен'
      });
    }

    // SKU update check removed

    const updates = normalizeProductPayload(req.body);

    product = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });

    res.json({
      success: true,
      data: product
    });

  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на продукта'
    });
  }
};

// @desc    Delete product
// @route   DELETE /api/products/:id
// @access  Private (Admin only)
const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Продуктът не е намерен'
      });
    }

    const { mode, permanent } = req.query;
    const hardDelete =
      (typeof permanent === 'string' && permanent.toLowerCase() === 'true') ||
      (typeof mode === 'string' && ['hard', 'permanent'].includes(mode.toLowerCase()));

    if (hardDelete) {
      await product.deleteOne();
      return res.json({
        success: true,
        message: 'Продуктът е изтрит окончателно'
      });
    }

    if (!product.isActive && product.isDiscontinued) {
      return res.json({
        success: true,
        message: 'Продуктът вече е маркиран като спрян'
      });
    }

    // Default to soft delete to preserve history unless explicitly removed
    product.isActive = false;
    product.isDiscontinued = true;
    await product.save();

    res.json({
      success: true,
      message: 'Продуктът е маркиран като спрян'
    });

  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на продукта'
    });
  }
};

// @desc    Get product categories
// @route   GET /api/products/categories
// @access  Private
const getCategories = async (req, res) => {
  try {
    const categories = [
      'Осветителни тела',
      'Крушки',
      'Ел.Материали',
      'Аксесуари',
      'Кабели и други'
    ];

    // Get count for each category
    const categoriesWithCount = await Promise.all(
      categories.map(async (category) => {
        const count = await Product.countDocuments({ category, isActive: true });
        return { name: category, count };
      })
    );

    res.json({
      success: true,
      data: categoriesWithCount
    });

  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на категориите'
    });
  }
};

// @desc    Get top selling products
// @route   GET /api/products/top-selling
// @access  Private
const getTopSelling = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const products = await Product.getTopSelling(Number(limit));

    res.json({
      success: true,
      count: products.length,
      data: products
    });

  } catch (error) {
    console.error('Get top selling error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на най-продаваните продукти'
    });
  }
};

// @desc    Get low stock products
// @route   GET /api/products/low-stock/:storeId
// @access  Private
const getLowStock = async (req, res) => {
  try {
    const { storeId } = req.params;

    const store = await Store.findById(storeId).populate('inventory.product');
    
    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    const lowStockItems = store.getLowStockItems();

    res.json({
      success: true,
      count: lowStockItems.length,
      data: lowStockItems
    });

  } catch (error) {
    console.error('Get low stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на продуктите с нисък запас'
    });
  }
};

// Validation rules
const productValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Името на продукта е задължително')
    .isLength({ max: 200 })
    .withMessage('Името не може да е повече от 200 символа'),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Категорията е задължителна'),
  body('model')
    .trim()
    .notEmpty()
    .withMessage('Моделът е задължителен'),
  body('price.retail')
    .custom((value) => {
      if (value === undefined || value === null || value === '') {
        throw new Error('Продажната цена е задължителна');
      }
      const numericValue = Number(value);
      if (Number.isNaN(numericValue) || numericValue < 0) {
        throw new Error('Продажната цена трябва да е положително число');
      }
      return true;
    }),
  body('stock')
    .optional({ checkFalsy: true })
    .custom((value) => {
      if (value === undefined || value === null || value === '') {
        return true;
      }
      const numericValue = Number(value);
      if (!Number.isInteger(numericValue) || numericValue < 0) {
        throw new Error('Наличността трябва да е цяло число ≥ 0');
      }
      return true;
    }),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Описанието не може да е повече от 2000 символа'),
  body('brand')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Марката не може да е повече от 200 символа'),
  body('price.purchase')
    .optional({ checkFalsy: true })
    .custom((value) => {
      if (value === undefined || value === null || value === '') {
        return true;
      }
      const numericValue = Number(value);
      if (Number.isNaN(numericValue) || numericValue < 0) {
        throw new Error('Покупната цена трябва да е положително число');
      }
      return true;
    }),
  body('price.wholesale')
    .optional({ checkFalsy: true })
    .custom((value) => {
      if (value === undefined || value === null || value === '') {
        return true;
      }
      const numericValue = Number(value);
      if (Number.isNaN(numericValue) || numericValue < 0) {
        throw new Error('Цената на едро трябва да е положително число');
      }
      return true;
    })
];

const queryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Страницата трябва да е положително число'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Лимитът трябва да е между 1 и 100'),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Минималната цена трябва да е положително число'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Максималната цена трябва да е положително число')
];

// Routes
router.get('/categories', protect, getCategories);
router.get('/top-selling', protect, getTopSelling);
router.get('/low-stock/:storeId', protect, getLowStock);
router.get('/', protect, queryValidation, getProducts);
router.get('/:id', protect, getProduct);
router.post('/', protect, authorize('admin', 'manager'), productValidation, createProduct);
router.put('/:id', protect, authorize('admin', 'manager'), productValidation, updateProduct);
router.delete('/:id', protect, authorize('admin'), deleteProduct);

module.exports = router;