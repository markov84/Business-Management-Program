const express = require('express');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Store = require('../models/Store');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Get dashboard overview
// @route   GET /api/dashboard/overview
// @access  Private
const getDashboardOverview = async (req, res) => {
  try {
    const { period = 'month', storeId } = req.query;
    
    // Build base query for user's access level
    const baseQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.store = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.store = storeId;
    }

    // Date range calculation
    const now = new Date();
    let startDate, previousStartDate;
    
    switch (period) {
      case 'day':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        previousStartDate = new Date(startDate.getTime() - 24 * 60 * 60 * 1000);
        break;
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        previousStartDate = new Date(startDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        previousStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        break;
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1);
        previousStartDate = new Date(now.getFullYear() - 1, 0, 1);
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        previousStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    }

    // Current period stats
    const currentOrderStats = await Order.aggregate([
      {
        $match: {
          ...baseQuery,
          createdAt: { $gte: startDate },
          status: { $in: ['delivered', 'ready', 'processing'] }
        }
      },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$totalAmount' },
          averageOrderValue: { $avg: '$totalAmount' },
          totalItems: { $sum: { $sum: '$items.quantity' } }
        }
      }
    ]);

    // Previous period stats for comparison
    const previousOrderStats = await Order.aggregate([
      {
        $match: {
          ...baseQuery,
          createdAt: { 
            $gte: previousStartDate,
            $lt: startDate
          },
          status: { $in: ['delivered', 'ready', 'processing'] }
        }
      },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$totalAmount' },
          averageOrderValue: { $avg: '$totalAmount' },
          totalItems: { $sum: { $sum: '$items.quantity' } }
        }
      }
    ]);

    const current = currentOrderStats[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      averageOrderValue: 0,
      totalItems: 0
    };

    const previous = previousOrderStats[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      averageOrderValue: 0,
      totalItems: 0
    };

    // Calculate growth percentages
    const calculateGrowth = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous * 100).toFixed(1);
    };

    // Additional statistics
    const customerQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      customerQuery.registrationStore = req.user.storeId._id;
    }

    const [
      totalCustomers,
      newCustomers,
      totalProducts,
      lowStockProducts
    ] = await Promise.all([
      Customer.countDocuments({ ...customerQuery, isActive: true }),
      Customer.countDocuments({ 
        ...customerQuery, 
        isActive: true, 
        createdAt: { $gte: startDate } 
      }),
      Product.countDocuments({ isActive: true }),
      req.user.storeId ? 
        Store.findById(req.user.storeId._id).then(store => 
          store ? store.getLowStockItems().length : 0
        ) : 0
    ]);

    res.json({
      success: true,
      data: {
        overview: {
          revenue: {
            current: current.totalRevenue,
            growth: calculateGrowth(current.totalRevenue, previous.totalRevenue)
          },
          orders: {
            current: current.totalOrders,
            growth: calculateGrowth(current.totalOrders, previous.totalOrders)
          },
          averageOrderValue: {
            current: current.averageOrderValue,
            growth: calculateGrowth(current.averageOrderValue, previous.averageOrderValue)
          },
          customers: {
            total: totalCustomers,
            new: newCustomers
          },
          products: {
            total: totalProducts,
            lowStock: lowStockProducts
          }
        },
        period,
        startDate,
        endDate: now
      }
    });

  } catch (error) {
    console.error('Get dashboard overview error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на статистиките'
    });
  }
};

// @desc    Get sales chart data
// @route   GET /api/dashboard/sales-chart
// @access  Private
const getSalesChart = async (req, res) => {
  try {
    const { period = 'month', storeId } = req.query;
    
    const baseQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.store = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.store = storeId;
    }

    // Determine the grouping format based on period
    let groupFormat, startDate;
    const now = new Date();

    switch (period) {
      case 'week':
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        groupFormat = { $dateToString: { format: "%Y-%m", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const salesData = await Order.aggregate([
      {
        $match: {
          ...baseQuery,
          createdAt: { $gte: startDate },
          status: { $in: ['delivered', 'ready', 'processing'] }
        }
      },
      {
        $group: {
          _id: groupFormat,
          revenue: { $sum: '$totalAmount' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({
      success: true,
      data: salesData
    });

  } catch (error) {
    console.error('Get sales chart error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на данните за графиката'
    });
  }
};

// @desc    Get top products
// @route   GET /api/dashboard/top-products
// @access  Private
const getTopProducts = async (req, res) => {
  try {
    const { limit = 10, storeId } = req.query;
    
    const baseQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.store = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.store = storeId;
    }

    const topProducts = await Order.aggregate([
      {
        $match: {
          ...baseQuery,
          status: { $in: ['delivered', 'ready'] },
          createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) }
        }
      },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.total' }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: Number(limit) },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $project: {
          _id: 1,
          name: '$product.name',
          sku: '$product.sku',
          category: '$product.category',
          brand: '$product.brand',
          image: '$product.primaryImage',
          totalQuantity: 1,
          totalRevenue: 1
        }
      }
    ]);

    res.json({
      success: true,
      data: topProducts
    });

  } catch (error) {
    console.error('Get top products error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на топ продуктите'
    });
  }
};

// @desc    Get recent orders
// @route   GET /api/dashboard/recent-orders
// @access  Private
const getRecentOrders = async (req, res) => {
  try {
    const { limit = 10, storeId } = req.query;
    
    const baseQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.store = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.store = storeId;
    }

    const recentOrders = await Order.find(baseQuery)
      .populate('customer', 'firstName lastName')
      .populate('store', 'name')
      .select('orderNumber totalAmount status paymentStatus createdAt customer store')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    res.json({
      success: true,
      data: recentOrders
    });

  } catch (error) {
    console.error('Get recent orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на последните поръчки'
    });
  }
};

// @desc    Get low stock alerts
// @route   GET /api/dashboard/low-stock
// @access  Private
const getLowStockAlerts = async (req, res) => {
  try {
    const { storeId } = req.query;
    
    let targetStoreId = storeId;
    if (req.user.role !== 'admin' && req.user.storeId) {
      targetStoreId = req.user.storeId._id;
    }

    if (!targetStoreId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID е задължително'
      });
    }

    const store = await Store.findById(targetStoreId)
      .populate('inventory.product', 'name sku category brand images');

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Магазинът не е намерен'
      });
    }

    const lowStockItems = store.getLowStockItems();

    res.json({
      success: true,
      data: lowStockItems
    });

  } catch (error) {
    console.error('Get low stock alerts error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на продуктите с нисък запас'
    });
  }
};

// @desc    Get order status distribution
// @route   GET /api/dashboard/order-status
// @access  Private
const getOrderStatusDistribution = async (req, res) => {
  try {
    const { storeId } = req.query;
    
    const baseQuery = {};
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.store = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.store = storeId;
    }

    const statusDistribution = await Order.aggregate([
      { $match: baseQuery },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    res.json({
      success: true,
      data: statusDistribution
    });

  } catch (error) {
    console.error('Get order status distribution error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на разпределението на статусите'
    });
  }
};

// @desc    Get customer growth
// @route   GET /api/dashboard/customer-growth
// @access  Private
const getCustomerGrowth = async (req, res) => {
  try {
    const { period = 'month', storeId } = req.query;
    
    const baseQuery = { isActive: true };
    if (req.user.role !== 'admin' && req.user.storeId) {
      baseQuery.registrationStore = req.user.storeId._id;
    } else if (storeId) {
      baseQuery.registrationStore = storeId;
    }

    // Determine the grouping format based on period
    let groupFormat, startDate;
    const now = new Date();

    switch (period) {
      case 'week':
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        groupFormat = { $dateToString: { format: "%Y-%m", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        groupFormat = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } };
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const customerGrowth = await Customer.aggregate([
      {
        $match: {
          ...baseQuery,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: groupFormat,
          newCustomers: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({
      success: true,
      data: customerGrowth
    });

  } catch (error) {
    console.error('Get customer growth error:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при извличане на растежа на клиентите'
    });
  }
};

// Routes
router.get('/overview', protect, getDashboardOverview);
router.get('/sales-chart', protect, getSalesChart);
router.get('/top-products', protect, getTopProducts);
router.get('/recent-orders', protect, getRecentOrders);
router.get('/low-stock', protect, getLowStockAlerts);
router.get('/order-status', protect, getOrderStatusDistribution);
router.get('/customer-growth', protect, getCustomerGrowth);

module.exports = router;