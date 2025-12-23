const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Store = require('../models/Store');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Get all stores
// @route   GET /api/stores
// @access  Private
const getStores = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      city,
      isActive = 'true'
    } = req.query;

    // Build query
    const query = {};

    if (isActive !== 'all') {
      query.isActive = isActive === 'true';
    }

    if (city) {
      query['address.city'] = new RegExp(city, 'i');
    }

    // For non-admin users, limit to their store
    if (req.user.role !== 'admin' && req.user.storeId) {
      query._id = req.user.storeId._id;
    }

    // Execute query
    const skip = (page - 1) * limit;
    const stores = await Store.find(query)
      .populate('manager', 'firstName lastName email phone')
      .populate('inventory.product', 'name sku price.retail')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await Store.countDocuments(query);
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      count: stores.length,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages
      },
      data: stores
    });

  } catch (error) {
    console.error('Get stores error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на магазините'
    });
  }
};

// @desc    Get single store
// @route   GET /api/stores/:id
// @access  Private
const getStore = async (req, res) => {
  try {
    const store = await Store.findById(req.params.id)
      .populate('manager', 'firstName lastName email phone')
      .populate('inventory.product', 'name sku price.retail images');

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    // Check if user has access to this store
    if (req.user.role !== 'admin' && req.user.storeId._id.toString() !== store._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този магазин'
      });
    }

    res.json({
      success: true,
      data: store
    });

  } catch (error) {
    console.error('Get store error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на магазина'
    });
  }
};

// @desc    Create new store
// @route   POST /api/stores
// @access  Private (Admin only)
const createStore = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    // Check if manager exists and is not already managing another store
    const manager = await User.findById(req.body.manager);
    if (!manager) {
      return res.status(400).json({
        success: false,
        message: 'Мениджърът не е намерен'
      });
    }

    if (manager.role !== 'manager' && manager.role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Потребителят трябва да има роля мениджър или администратор'
      });
    }

    const existingStore = await Store.findOne({ manager: req.body.manager });
    if (existingStore) {
      return res.status(400).json({
        success: false,
        message: 'Този мениджър вече управлява друг магазин'
      });
    }

    const store = await Store.create(req.body);

    // Update manager's storeId
    manager.storeId = store._id;
    await manager.save();

    await store.populate('manager', 'firstName lastName email phone');

    res.status(201).json({
      success: true,
      data: store
    });

  } catch (error) {
    console.error('Create store error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на магазина'
    });
  }
};

// @desc    Update store
// @route   PUT /api/stores/:id
// @access  Private (Admin/Manager of the store)
const updateStore = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    let store = await Store.findById(req.params.id);

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    // Check if user has access to this store
    if (req.user.role !== 'admin' && req.user.storeId._id.toString() !== store._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този магазин'
      });
    }

    // If manager is being changed
    if (req.body.manager && req.body.manager !== store.manager.toString()) {
      const newManager = await User.findById(req.body.manager);
      if (!newManager) {
        return res.status(400).json({
          success: false,
          message: 'Новият мениджър не е намерен'
        });
      }

      if (newManager.role !== 'manager' && newManager.role !== 'admin') {
        return res.status(400).json({
          success: false,
          message: 'Потребителят трябва да има роля мениджър или администратор'
        });
      }

      // Check if new manager is not already managing another store
      const existingStore = await Store.findOne({ manager: req.body.manager, _id: { $ne: store._id } });
      if (existingStore) {
        return res.status(400).json({
          success: false,
          message: 'Този мениджър вече управлява друг магазин'
        });
      }

      // Update old manager's storeId
      const oldManager = await User.findById(store.manager);
      if (oldManager) {
        oldManager.storeId = undefined;
        await oldManager.save();
      }

      // Update new manager's storeId
      newManager.storeId = store._id;
      await newManager.save();
    }

    store = await Store.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).populate('manager', 'firstName lastName email phone');

    res.json({
      success: true,
      data: store
    });

  } catch (error) {
    console.error('Update store error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на магазина'
    });
  }
};

// @desc    Delete store
// @route   DELETE /api/stores/:id
// @access  Private (Admin only)
const deleteStore = async (req, res) => {
  try {
    const store = await Store.findById(req.params.id);

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    // Instead of deleting, mark as inactive
    store.isActive = false;
    await store.save();

    // Update manager's storeId
    const manager = await User.findById(store.manager);
    if (manager) {
      manager.storeId = undefined;
      await manager.save();
    }

    res.json({
      success: true,
      message: 'Магазинът е деактивиран'
    });

  } catch (error) {
    console.error('Delete store error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на магазина'
    });
  }
};

// @desc    Update store inventory
// @route   PUT /api/stores/:id/inventory
// @access  Private (Admin/Manager of the store)
const updateInventory = async (req, res) => {
  try {
    const { productId, quantity, minStock, location } = req.body;

    const store = await Store.findById(req.params.id);

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    // Check if user has access to this store
    if (req.user.role !== 'admin' && req.user.storeId._id.toString() !== store._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този магазин'
      });
    }

    // Find existing inventory item
    const inventoryItemIndex = store.inventory.findIndex(
      item => item.product.toString() === productId
    );

    if (inventoryItemIndex > -1) {
      // Update existing item
      store.inventory[inventoryItemIndex].quantity = quantity;
      store.inventory[inventoryItemIndex].minStock = minStock || store.inventory[inventoryItemIndex].minStock;
      store.inventory[inventoryItemIndex].location = location || store.inventory[inventoryItemIndex].location;
    } else {
      // Add new item
      store.inventory.push({
        product: productId,
        quantity,
        minStock: minStock || 1,
        location: location || ''
      });
    }

    await store.save();
    await store.populate('inventory.product', 'name sku price.retail');

    res.json({
      success: true,
      data: store.inventory
    });

  } catch (error) {
    console.error('Update inventory error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на инвентара'
    });
  }
};

// @desc    Get store inventory
// @route   GET /api/stores/:id/inventory
// @access  Private
const getInventory = async (req, res) => {
  try {
    const store = await Store.findById(req.params.id)
      .populate('inventory.product', 'name sku price.retail images category brand');

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    // Check if user has access to this store
    if (req.user.role !== 'admin' && req.user.storeId._id.toString() !== store._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този магазин'
      });
    }

    const { lowStock } = req.query;

    let inventory = store.inventory;

    if (lowStock === 'true') {
      inventory = store.getLowStockItems();
    }

    res.json({
      success: true,
      count: inventory.length,
      data: inventory
    });

  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на инвентара'
    });
  }
};

// Validation rules
const storeValidation = [
  body('name')
    .notEmpty()
    .withMessage('Името на магазина е задължително')
    .isLength({ max: 100 })
    .withMessage('Името не може да е повече от 100 символа'),
  body('address.street')
    .notEmpty()
    .withMessage('Адресът е задължителен'),
  body('address.city')
    .notEmpty()
    .withMessage('Градът е задължителен'),
  body('phone')
    .notEmpty()
    .withMessage('Телефонът е задължителен')
    .isMobilePhone()
    .withMessage('Моля въведете валиден телефонен номер'),
  body('email')
    .isEmail()
    .withMessage('Моля въведете валиден email адрес')
    .normalizeEmail(),
  body('manager')
    .notEmpty()
    .withMessage('Мениджърът е задължителен')
    .isMongoId()
    .withMessage('Невалидно ID на мениджър')
];

const inventoryValidation = [
  body('productId')
    .notEmpty()
    .withMessage('ID на продукт е задължително')
    .isMongoId()
    .withMessage('Невалидно ID на продукт'),
  body('quantity')
    .isInt({ min: 0 })
    .withMessage('Количеството трябва да е неотрицателно число')
];

// Routes
router.get('/', protect, getStores);
router.get('/:id', protect, getStore);
router.get('/:id/inventory', protect, getInventory);
router.post('/', protect, authorize('admin'), storeValidation, createStore);
router.put('/:id', protect, authorize('admin', 'manager'), storeValidation, updateStore);
router.put('/:id/inventory', protect, authorize('admin', 'manager'), inventoryValidation, updateInventory);
router.delete('/:id', protect, authorize('admin'), deleteStore);

module.exports = router;