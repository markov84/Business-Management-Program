const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Customer = require('../models/Customer');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Get all customers
// @route   GET /api/customers
// @access  Private
const getCustomers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      city,
      customerType,
      loyaltyTier,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      isActive = 'true'
    } = req.query;

    // Build query
    const query = {};

    if (isActive !== 'all') {
      query.isActive = isActive === 'true';
    }

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } }
      ];
    }

    if (city) {
      query['address.city'] = new RegExp(city, 'i');
    }

    if (customerType) {
      query.customerType = customerType;
    }

    if (loyaltyTier) {
      query['loyaltyProgram.tier'] = loyaltyTier;
    }

    // For non-admin users, limit to their store's customers
    if (req.user.role !== 'admin' && req.user.storeId) {
      query.registrationStore = req.user.storeId._id;
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (page - 1) * limit;
    const customers = await Customer.find(query)
      .populate('registrationStore', 'name address.city')
      .sort(sortOptions)
      .skip(skip)
      .limit(Number(limit));

    const total = await Customer.countDocuments(query);
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      count: customers.length,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages
      },
      data: customers
    });

  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на клиентите'
    });
  }
};

// @desc    Get single customer
// @route   GET /api/customers/:id
// @access  Private
const getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id)
      .populate('registrationStore', 'name address.city');

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Check if user has access to this customer
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== customer.registrationStore._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този клиент'
      });
    }

    res.json({
      success: true,
      data: customer
    });

  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на клиента'
    });
  }
};

// @desc    Create new customer
// @route   POST /api/customers
// @access  Private
const createCustomer = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    // Check if customer already exists
    const existingCustomer = await Customer.findOne({ email: req.body.email });
    if (existingCustomer) {
      return res.status(400).json({
        success: false,
        message: 'Клиент с този email адрес вече съществува'
      });
    }

    // Set registration store to user's store if not admin
    if (req.user.role !== 'admin') {
      req.body.registrationStore = req.user.storeId._id;
    }

    const customer = await Customer.create(req.body);
    await customer.populate('registrationStore', 'name address.city');

    res.status(201).json({
      success: true,
      data: customer
    });

  } catch (error) {
    console.error('Create customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на клиента'
    });
  }
};

// @desc    Update customer
// @route   PUT /api/customers/:id
// @access  Private
const updateCustomer = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    let customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Check if user has access to this customer
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== customer.registrationStore.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този клиент'
      });
    }

    // Check if email is being changed and if it already exists
    if (req.body.email && req.body.email !== customer.email) {
      const existingCustomer = await Customer.findOne({ email: req.body.email });
      if (existingCustomer) {
        return res.status(400).json({
          success: false,
          message: 'Клиент с този email адрес вече съществува'
        });
      }
    }

    customer = await Customer.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).populate('registrationStore', 'name address.city');

    res.json({
      success: true,
      data: customer
    });

  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на клиента'
    });
  }
};

// @desc    Delete customer
// @route   DELETE /api/customers/:id
// @access  Private (Admin/Manager only)
const deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Check if user has access to this customer
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== customer.registrationStore.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този клиент'
      });
    }

    // Instead of deleting, mark as inactive
    customer.isActive = false;
    await customer.save();

    res.json({
      success: true,
      message: 'Клиентът е деактивиран'
    });

  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на клиента'
    });
  }
};

// @desc    Get top customers
// @route   GET /api/customers/top-customers
// @access  Private
const getTopCustomers = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const customers = await Customer.getTopCustomers(Number(limit));

    res.json({
      success: true,
      count: customers.length,
      data: customers
    });

  } catch (error) {
    console.error('Get top customers error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на топ клиентите'
    });
  }
};

// @desc    Manage loyalty points
// @route   POST /api/customers/:id/loyalty
// @access  Private
const manageLoyaltyPoints = async (req, res) => {
  try {
    const { action, points } = req.body;

    if (!['add', 'redeem'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Невалидно действие. Използвайте "add" или "redeem"'
      });
    }

    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Check if user has access to this customer
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== customer.registrationStore.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до този клиент'
      });
    }

    try {
      if (action === 'add') {
        await customer.addLoyaltyPoints(points);
      } else {
        await customer.redeemLoyaltyPoints(points);
      }

      res.json({
        success: true,
        data: {
          points: customer.loyaltyProgram.points,
          tier: customer.loyaltyProgram.tier
        }
      });

    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

  } catch (error) {
    console.error('Manage loyalty points error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при управление на лоялни точки'
    });
  }
};

// @desc    Get customer statistics
// @route   GET /api/customers/stats
// @access  Private (Manager/Admin only)
const getCustomerStats = async (req, res) => {
  try {
    const query = {};
    
    // For non-admin users, limit to their store
    if (req.user.role !== 'admin' && req.user.storeId) {
      query.registrationStore = req.user.storeId._id;
    }

    const stats = await Customer.aggregate([
      { $match: { ...query, isActive: true } },
      {
        $group: {
          _id: null,
          totalCustomers: { $sum: 1 },
          averageSpent: { $avg: '$totalSpent' },
          totalRevenue: { $sum: '$totalSpent' },
          loyaltyMembers: {
            $sum: { $cond: ['$loyaltyProgram.isEnrolled', 1, 0] }
          },
          businessCustomers: {
            $sum: { $cond: [{ $eq: ['$customerType', 'business'] }, 1, 0] }
          }
        }
      }
    ]);

    const tierDistribution = await Customer.aggregate([
      { $match: { ...query, isActive: true, 'loyaltyProgram.isEnrolled': true } },
      {
        $group: {
          _id: '$loyaltyProgram.tier',
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        overview: stats[0] || {
          totalCustomers: 0,
          averageSpent: 0,
          totalRevenue: 0,
          loyaltyMembers: 0,
          businessCustomers: 0
        },
        tierDistribution
      }
    });

  } catch (error) {
    console.error('Get customer stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на статистики за клиентите'
    });
  }
};

// Validation rules
const customerValidation = [
  body('firstName')
    .notEmpty()
    .withMessage('Името е задължително')
    .isLength({ max: 50 })
    .withMessage('Името не може да е повече от 50 символа'),
  body('lastName')
    .notEmpty()
    .withMessage('Фамилията е задължителна')
    .isLength({ max: 50 })
    .withMessage('Фамилията не може да е повече от 50 символа'),
  body('email')
    .isEmail()
    .withMessage('Моля въведете валиден email адрес')
    .normalizeEmail(),
  body('phone')
    .isMobilePhone()
    .withMessage('Моля въведете валиден телефонен номер'),
  body('address.street')
    .notEmpty()
    .withMessage('Адресът е задължителен'),
  body('address.city')
    .notEmpty()
    .withMessage('Градът е задължителен'),
  body('customerType')
    .optional()
    .isIn(['individual', 'business'])
    .withMessage('Невалиден тип клиент')
];

const loyaltyValidation = [
  body('action')
    .isIn(['add', 'redeem'])
    .withMessage('Невалидно действие'),
  body('points')
    .isInt({ min: 1 })
    .withMessage('Точките трябва да са положително число')
];

// Routes
router.get('/top-customers', protect, authorize('admin', 'manager'), getTopCustomers);
router.get('/stats', protect, authorize('admin', 'manager'), getCustomerStats);
router.get('/', protect, getCustomers);
router.get('/:id', protect, getCustomer);
router.post('/', protect, customerValidation, createCustomer);
router.put('/:id', protect, customerValidation, updateCustomer);
router.post('/:id/loyalty', protect, loyaltyValidation, manageLoyaltyPoints);
router.delete('/:id', protect, authorize('admin', 'manager'), deleteCustomer);

module.exports = router;