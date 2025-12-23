import express from 'express';
import { body, validationResult } from 'express-validator';
import User from '../models/User.js';
import { generateToken, protect } from '../middleware/auth.js';
import bcrypt from 'bcryptjs';

const router = express.Router();

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public (but should be restricted in production)
const register = async (req, res) => {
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

    // Create user
    const user = await User.create({
      username,
      email,
      password,
      firstName,
      lastName,
      role,
      storeId: role !== 'admin' ? storeId : undefined,
      phone
    });

    // Create token
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      data: {
        id: user._id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        storeId: user.storeId
      }
    });

  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при регистрация на потребител'
    });
  }
};

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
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

    // Check for user (by email or username, case-insensitive)
    const user = await User.findOne({
      $or: [
        { email: normalizedLogin.toLowerCase() },
        { username: normalizedLogin },
        { username: { $regex: new RegExp(`^${escapeRegex(normalizedLogin)}$`, 'i') } }
      ]
    }).select('+password').populate('storeId', 'name address');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Невалидни данни за вход'
      });
    }

    // Check if user is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Профилът е деактивиран'
      });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Невалидни данни за вход'
      });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Create token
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
        fullName: user.fullName,
        role: user.role,
        storeId: user.storeId,
        lastLogin: user.lastLogin
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при вход в системата'
    });
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('storeId', 'name address');

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на потребителски данни'
    });
  }
};

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
const updateDetails = async (req, res) => {
  try {
    const fieldsToUpdate = {
      firstName: req.body.firstName,
      lastName: req.body.lastName,
      phone: req.body.phone
    };

    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true
    });

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Update details error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на потребителските данни'
    });
  }
};

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
const updatePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    if (!(await user.matchPassword(req.body.currentPassword))) {
      return res.status(401).json({
        success: false,
        message: 'Неправилна текуща парола'
      });
    }

    user.password = req.body.newPassword;
    await user.save();

    const token = generateToken(user._id);

    res.json({
      success: true,
      token
    });
  } catch (error) {
    console.error('Update password error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при смяна на паролата'
    });
  }
};

// Validation rules
const registerValidation = [
  body('username')
    .isLength({ min: 3, max: 50 })
    .withMessage('Потребителското име трябва да е между 3 и 50 символа')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Потребителското име може да съдържа само букви, цифри и подчертавка'),
  body('email')
    .isEmail()
    .withMessage('Моля въведете валиден email адрес')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Паролата трябва да е поне 6 символа'),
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
    .isIn(['admin', 'manager', 'employee', 'guest'])
    .withMessage('Невалидна роля'),
  body('phone')
    .optional()
    .isMobilePhone()
    .withMessage('Моля въведете валиден телефонен номер')
];

const loginValidation = [
  body('login')
    .notEmpty()
    .withMessage('Email или потребителско име е задължително'),
  body('password')
    .notEmpty()
    .withMessage('Паролата е задължителна')
];

const updatePasswordValidation = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Текущата парола е задължителна'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('Новата парола трябва да е поне 6 символа')
];

// @desc    Logout user (clear token from frontend)
// @route   POST /api/auth/logout
// @access  Private
const logout = async (req, res) => {
  res.json({
    success: true,
    message: 'Успешно излизане от системата'
  });
};

// Routes
router.post('/register', registerValidation, register);
router.post('/login', loginValidation, login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.put('/updatedetails', protect, updateDetails);
router.put('/updatepassword', protect, updatePasswordValidation, updatePassword);

export default router;