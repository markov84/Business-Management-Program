import express from 'express';
import { body, validationResult } from 'express-validator';
import User from '../models/User.js';
import Store from '../models/Store.js';
import { protect, authorize } from '../middleware/auth.js';

const sanitizePhoneNumber = (value = '') => {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return trimmed;
  }

  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/[^0-9]/g, '')}`;
  }

  return trimmed.replace(/[^0-9]/g, '');
};

const router = express.Router();

// @desc    Get all employees
// @route   GET /api/employees
// @access  Private (Admin/Manager only)
const getEmployees = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      role,
      storeId,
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
        { username: { $regex: search, $options: 'i' } }
      ];
    }

    if (role) {
      query.role = role;
    }

    if (storeId) {
      query.storeId = storeId;
    }

    // For managers, limit to their store's employees
    if (req.user.role === 'manager') {
      query.storeId = req.user.storeId._id;
      query.role = { $ne: 'admin' }; // Managers can't see admins
    }

    // Execute query
    const skip = (page - 1) * limit;
    const employees = await User.find(query)
      .populate('storeId', 'name address.city')
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await User.countDocuments(query);
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      count: employees.length,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages
      },
      data: employees
    });

  } catch (error) {
    console.error('Get employees error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на служителите'
    });
  }
};

// @desc    Get single employee
// @route   GET /api/employees/:id
// @access  Private (Admin/Manager only)
const getEmployee = async (req, res) => {
  try {
    const employee = await User.findById(req.params.id)
      .populate('storeId', 'name address.city')
      .select('-password');

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Служителят не е намерен'
      });
    }

    // Check access permissions
    if (req.user.role === 'manager') {
      if (employee.role === 'admin' || 
          employee.storeId._id.toString() !== req.user.storeId._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Нямате достъп до този служител'
        });
      }
    }

    res.json({
      success: true,
      data: employee
    });

  } catch (error) {
    console.error('Get employee error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на служителя'
    });
  }
};

// @desc    Create new employee
// @route   POST /api/employees
// @access  Private (Admin/Manager only)
const createEmployee = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    const { username, email, password, firstName, lastName, role, storeId, phone } = req.body;

    // Check permissions
    if (req.user.role === 'manager') {
      if (role === 'admin' || role === 'manager') {
        return res.status(403).json({
          success: false,
          message: 'Мениджърите не могат да създават администратори или мениджъри'
        });
      }
      
      if (storeId && storeId !== req.user.storeId._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Не можете да създавате служители за друг магазин'
        });
      }
      
      // Force storeId to manager's store
      req.body.storeId = req.user.storeId._id;
    }

    // Check if user exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Потребител с този email или потребителско име вече съществува'
      });
    }

    // If creating a manager, check if store already has a manager
    if (role === 'manager' && storeId) {
      const store = await Store.findById(storeId);
      if (store && store.manager) {
        return res.status(400).json({
          success: false,
          message: 'Този магазин вече има мениджър'
        });
      }
    }

    const employee = await User.create(req.body);

    // If creating a manager, update the store
    if (role === 'manager' && storeId) {
      await Store.findByIdAndUpdate(storeId, { manager: employee._id });
    }

    await employee.populate('storeId', 'name address.city');

    res.status(201).json({
      success: true,
      data: employee
    });

  } catch (error) {
    console.error('Create employee error:', error);
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'данни';
      return res.status(400).json({
        success: false,
        message: field === 'email'
          ? 'Потребител с този email вече съществува'
          : 'Потребителското име вече е заето'
      });
    }

    if (error.name === 'ValidationError') {
      const validationMessage = Object.values(error.errors || {})[0]?.message || 'Невалидни данни';
      return res.status(400).json({
        success: false,
        message: validationMessage
      });
    }

    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на служителя'
    });
  }
};

// @desc    Update employee
// @route   PUT /api/employees/:id
// @access  Private (Admin/Manager only)
const updateEmployee = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    let employee = await User.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Служителят не е намерен'
      });
    }

    // Check permissions
    if (req.user.role === 'manager') {
      if (employee.role === 'admin' || 
          employee.storeId._id.toString() !== req.user.storeId._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Нямате достъп до този служител'
        });
      }
      
      if (req.body.role && (req.body.role === 'admin' || req.body.role === 'manager')) {
        return res.status(403).json({
          success: false,
          message: 'Не можете да променяте роли на администратори или мениджъри'
        });
      }
    }

    // Don't allow changing password through this endpoint
    delete req.body.password;

    // Handle role changes
    const oldRole = employee.role;
    const newRole = req.body.role;

    if (oldRole === 'manager' && newRole !== 'manager') {
      // Remove manager from store
      await Store.findOneAndUpdate(
        { manager: employee._id },
        { $unset: { manager: 1 } }
      );
    }

    if (newRole === 'manager' && oldRole !== 'manager') {
      // Check if store already has a manager
      const storeId = req.body.storeId || employee.storeId;
      const store = await Store.findById(storeId);
      if (store && store.manager && store.manager.toString() !== employee._id.toString()) {
        return res.status(400).json({
          success: false,
          message: 'Този магазин вече има мениджър'
        });
      }
      
      // Set as store manager
      await Store.findByIdAndUpdate(storeId, { manager: employee._id });
    }

    employee = await User.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).populate('storeId', 'name address.city').select('-password');

    res.json({
      success: true,
      data: employee
    });

  } catch (error) {
    console.error('Update employee error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на служителя'
    });
  }
};

// @desc    Delete employee
// @route   DELETE /api/employees/:id
// @access  Private (Admin only)
const deleteEmployee = async (req, res) => {
  try {
    const employee = await User.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Служителят не е намерен'
      });
    }

    // Can't delete admins
    if (employee.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Не можете да изтриете администратор'
      });
    }

    // Can't delete yourself
    if (employee._id.toString() === req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Не можете да изтриете себе си'
      });
    }

    // If deleting a manager, remove from store
    if (employee.role === 'manager') {
      await Store.findOneAndUpdate(
        { manager: employee._id },
        { $unset: { manager: 1 } }
      );
    }

    // Instead of deleting, mark as inactive
    employee.isActive = false;
    await employee.save();

    res.json({
      success: true,
      message: 'Служителят е деактивиран'
    });

  } catch (error) {
    console.error('Delete employee error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при изтриване на служителя'
    });
  }
};

// @desc    Reset employee password
// @route   POST /api/employees/:id/reset-password
// @access  Private (Admin only)
const resetPassword = async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Новата парола трябва да е поне 6 символа'
      });
    }

    const employee = await User.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Служителят не е намерен'
      });
    }

    employee.password = newPassword;
    await employee.save();

    res.json({
      success: true,
      message: 'Паролата е променена успешно'
    });

  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при смяна на паролата'
    });
  }
};

// @desc    Get employee statistics
// @route   GET /api/employees/stats
// @access  Private (Admin/Manager only)
const getEmployeeStats = async (req, res) => {
  try {
    const query = { isActive: true };
    
    // For managers, limit to their store
    if (req.user.role === 'manager') {
      query.storeId = req.user.storeId._id;
      query.role = { $ne: 'admin' };
    }

    const stats = await User.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 }
        }
      }
    ]);

    const totalEmployees = await User.countDocuments(query);

    res.json({
      success: true,
      data: {
        totalEmployees,
        roleDistribution: stats
      }
    });

  } catch (error) {
    console.error('Get employee stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на статистики за служителите'
    });
  }
};

// Validation rules
const employeeValidation = [
  body('username')
    .isLength({ min: 3, max: 50 })
    .withMessage('Потребителското име трябва да е между 3 и 50 символа')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Потребителското име може да съдържа само букви, цифри и подчертавка'),
  body('email')
    .isEmail()
    .withMessage('Моля въведете валиден email адрес')
    .normalizeEmail(),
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
  body('role')
    .isIn(['admin', 'manager', 'employee'])
    .withMessage('Невалидна роля'),
  body('phone')
    .optional()
    .customSanitizer(sanitizePhoneNumber)
    .matches(/^\+?[0-9]{6,15}$/)
    .withMessage('Моля въведете валиден телефонен номер')
];

const createEmployeeValidation = [
  ...employeeValidation,
  body('password')
    .isLength({ min: 6 })
    .withMessage('Паролата трябва да е поне 6 символа')
];

const updateEmployeeValidation = employeeValidation;

// Routes
router.get('/stats', protect, authorize('admin', 'manager'), getEmployeeStats);
router.get('/', protect, authorize('admin', 'manager'), getEmployees);
router.get('/:id', protect, authorize('admin', 'manager'), getEmployee);
router.post('/', protect, authorize('admin', 'manager'), createEmployeeValidation, createEmployee);
router.put('/:id', protect, authorize('admin', 'manager'), updateEmployeeValidation, updateEmployee);
router.post('/:id/reset-password', protect, authorize('admin'), resetPassword);
router.delete('/:id', protect, authorize('admin'), deleteEmployee);

export default router;