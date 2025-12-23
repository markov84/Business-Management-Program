const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Get all orders
// @route   GET /api/orders
// @access  Private
const getOrders = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      paymentStatus,
      orderType,
      startDate,
      endDate,
      customerId,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = {};

    if (status) {
      query.status = status;
    }

    if (paymentStatus) {
      query.paymentStatus = paymentStatus;
    }

    if (orderType) {
      query.orderType = orderType;
    }

    if (customerId) {
      query.customer = customerId;
    }

    if (startDate && endDate) {
      query.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // For non-admin users, limit to their store
    if (req.user.role !== 'admin' && req.user.storeId) {
      query.store = req.user.storeId._id;
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (page - 1) * limit;
    const orders = await Order.find(query)
      .populate('customer', 'firstName lastName email phone')
      .populate('store', 'name address.city')
      .populate('employee', 'firstName lastName')
      .populate('items.product', 'name sku images')
      .sort(sortOptions)
      .skip(skip)
      .limit(Number(limit));

    const total = await Order.countDocuments(query);
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      count: orders.length,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages
      },
      data: orders
    });

  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на поръчките'
    });
  }
};

// @desc    Get single order
// @route   GET /api/orders/:id
// @access  Private
const getOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customer', 'firstName lastName email phone address')
      .populate('store', 'name address phone email')
      .populate('employee', 'firstName lastName email')
      .populate('items.product', 'name sku images category brand');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    // Check if user has access to this order
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== order.store._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до тази поръчка'
      });
    }

    res.json({
      success: true,
      data: order
    });

  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на поръчката'
    });
  }
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    // Set employee and store from current user
    req.body.employee = req.user.id;
    if (req.user.role !== 'admin') {
      req.body.store = req.user.storeId._id;
    }

    // Verify customer exists
    const customer = await Customer.findById(req.body.customer);
    if (!customer) {
      return res.status(400).json({
        success: false,
        message: 'Клиентът не е намерен'
      });
    }

    // Verify all products exist and calculate totals
    const store = await Store.findById(req.body.store).populate('inventory.product');
    if (!store) {
      return res.status(400).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    for (let item of req.body.items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(400).json({
          success: false,
          message: `Продуктът с ID ${item.product} не е намерен`
        });
      }

      // Check inventory
      const inventoryItem = store.inventory.find(
        inv => inv.product._id.toString() === item.product.toString()
      );

      if (!inventoryItem || inventoryItem.quantity < item.quantity) {
        return res.status(400).json({
          success: false,
          message: `Недостатъчно количество от продукт ${product.name}`
        });
      }

      // Set unit price from product if not provided
      if (!item.unitPrice) {
        item.unitPrice = product.price.retail;
      }
    }

    const order = new Order(req.body);
    order.calculateTotals();
    await order.save();

    // Update inventory
    for (let item of order.items) {
      const inventoryItemIndex = store.inventory.findIndex(
        inv => inv.product._id.toString() === item.product.toString()
      );
      
      if (inventoryItemIndex > -1) {
        store.inventory[inventoryItemIndex].quantity -= item.quantity;
      }
    }
    await store.save();

    // Update product sales count
    for (let item of order.items) {
      await Product.findByIdAndUpdate(
        item.product,
        { $inc: { totalSold: item.quantity } }
      );
    }

    await order.populate([
      { path: 'customer', select: 'firstName lastName email phone' },
      { path: 'store', select: 'name address.city' },
      { path: 'employee', select: 'firstName lastName' },
      { path: 'items.product', select: 'name sku images' }
    ]);

    res.status(201).json({
      success: true,
      data: order
    });

  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при създаване на поръчката'
    });
  }
};

// @desc    Update order
// @route   PUT /api/orders/:id
// @access  Private
const updateOrder = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Валидационни грешки',
        errors: errors.array()
      });
    }

    let order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    // Check if user has access to this order
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== order.store.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до тази поръчка'
      });
    }

    // Don't allow updating delivered or cancelled orders
    if (['delivered', 'cancelled'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: 'Не можете да променяте доставени или отменени поръчки'
      });
    }

    // If updating items, recalculate totals
    if (req.body.items) {
      order.items = req.body.items;
      order.calculateTotals();
    }

    // Update other fields
    Object.assign(order, req.body);
    await order.save();

    await order.populate([
      { path: 'customer', select: 'firstName lastName email phone' },
      { path: 'store', select: 'name address.city' },
      { path: 'employee', select: 'firstName lastName' },
      { path: 'items.product', select: 'name sku images' }
    ]);

    res.json({
      success: true,
      data: order
    });

  } catch (error) {
    console.error('Update order error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при актуализиране на поръчката'
    });
  }
};

// @desc    Update order status
// @route   PATCH /api/orders/:id/status
// @access  Private
const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    // Check if user has access to this order
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== order.store.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до тази поръчка'
      });
    }

    try {
      await order.updateStatus(status);
      
      // If order is delivered, update customer stats
      if (status === 'delivered') {
        const customer = await Customer.findById(order.customer);
        if (customer) {
          await customer.updateOrderStats(order.totalAmount);
        }
      }

      res.json({
        success: true,
        data: { status: order.status }
      });

    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

  } catch (error) {
    console.error('Update order status error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при промяна на статуса на поръчката'
    });
  }
};

// @desc    Add payment to order
// @route   POST /api/orders/:id/payments
// @access  Private
const addPayment = async (req, res) => {
  try {
    const { method, amount, transactionId } = req.body;

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    // Check if user has access to this order
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== order.store.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до тази поръчка'
      });
    }

    if (amount <= 0 || (order.totalPaid + amount) > order.totalAmount) {
      return res.status(400).json({
        success: false,
        message: 'Невалидна сума за плащане'
      });
    }

    await order.addPayment(method, amount, transactionId);

    res.json({
      success: true,
      data: {
        payments: order.payments,
        paymentStatus: order.paymentStatus,
        totalPaid: order.totalPaid,
        remainingAmount: order.remainingAmount
      }
    });

  } catch (error) {
    console.error('Add payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при добавяне на плащане'
    });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private (Admin/Manager only)
const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Поръчката не е намерена'
      });
    }

    // Check if user has access to this order
    if (req.user.role !== 'admin' && 
        req.user.storeId._id.toString() !== order.store.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Нямате достъп до тази поръчка'
      });
    }

    // Only allow cancelling pending or confirmed orders
    if (!['pending', 'confirmed'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: 'Можете да отменяте само чакащи или потвърдени поръчки'
      });
    }

    // Update status to cancelled instead of deleting
    order.status = 'cancelled';
    await order.save();

    // Restore inventory
    const store = await Store.findById(order.store);
    for (let item of order.items) {
      const inventoryItemIndex = store.inventory.findIndex(
        inv => inv.product.toString() === item.product.toString()
      );
      
      if (inventoryItemIndex > -1) {
        store.inventory[inventoryItemIndex].quantity += item.quantity;
      }
    }
    await store.save();

    res.json({
      success: true,
      message: 'Поръчката е отменена'
    });

  } catch (error) {
    console.error('Delete order error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при отменяне на поръчката'
    });
  }
};

// @desc    Get order statistics
// @route   GET /api/orders/stats
// @access  Private
const getOrderStats = async (req, res) => {
  try {
    const { period = 'month', storeId } = req.query;
    
    const query = {};
    
    // For non-admin users, limit to their store
    if (req.user.role !== 'admin' && req.user.storeId) {
      query.store = req.user.storeId._id;
    } else if (storeId) {
      query.store = storeId;
    }

    const stats = await Order.getSalesStats(query.store, period);

    res.json({
      success: true,
      data: stats[0] || {
        totalOrders: 0,
        totalRevenue: 0,
        averageOrderValue: 0,
        totalItems: 0
      }
    });

  } catch (error) {
    console.error('Get order stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на статистики за поръчките'
    });
  }
};

// Validation rules
const orderValidation = [
  body('customer')
    .notEmpty()
    .withMessage('Клиентът е задължителен')
    .isMongoId()
    .withMessage('Невалидно ID на клиент'),
  body('items')
    .isArray({ min: 1 })
    .withMessage('Поръчката трябва да има поне един продукт'),
  body('items.*.product')
    .isMongoId()
    .withMessage('Невалидно ID на продукт'),
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Количеството трябва да е поне 1'),
  body('items.*.unitPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Цената трябва да е положителна'),
  body('paymentMethod')
    .isIn(['cash', 'card', 'bank_transfer', 'installments', 'mixed'])
    .withMessage('Невалиден начин на плащане')
];

const statusValidation = [
  body('status')
    .isIn(['pending', 'confirmed', 'processing', 'ready', 'delivered', 'cancelled'])
    .withMessage('Невалиден статус')
];

const paymentValidation = [
  body('method')
    .isIn(['cash', 'card', 'bank_transfer'])
    .withMessage('Невалиден начин на плащане'),
  body('amount')
    .isFloat({ min: 0.01 })
    .withMessage('Сумата трябва да е положителна')
];

// Routes
router.get('/stats', protect, getOrderStats);
router.get('/', protect, getOrders);
router.get('/:id', protect, getOrder);
router.post('/', protect, orderValidation, createOrder);
router.put('/:id', protect, orderValidation, updateOrder);
router.patch('/:id/status', protect, statusValidation, updateOrderStatus);
router.post('/:id/payments', protect, paymentValidation, addPayment);
router.delete('/:id', protect, authorize('admin', 'manager'), deleteOrder);

module.exports = router;