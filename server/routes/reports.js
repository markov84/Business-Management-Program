const express = require('express');
const router = express.Router();
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Store = require('../models/Store');
const { auth } = require('../middleware/auth');
const mongoose = require('mongoose');

// GET /api/v1/reports/sales - Детайлен рапорт за продажби
router.get('/sales', auth, async (req, res) => {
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
      filter.store = mongoose.Types.ObjectId(store);
    }

    // Агрегация за продажби
    const salesAggregation = [
      { $match: filter },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'productDetails'
        }
      },
      { $unwind: '$items' },
      { $unwind: '$productDetails' },
      {
        $match: category && category !== 'all' ? 
          { 'productDetails.category': category } : {}
      },
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$total' },
          totalOrders: { $sum: 1 },
          totalProfit: { 
            $sum: { 
              $multiply: [
                '$items.quantity',
                { $subtract: ['$items.price', '$productDetails.costPrice'] }
              ]
            }
          }
        }
      }
    ];

    const salesResults = await Sale.aggregate(salesAggregation);
    const salesData = salesResults[0] || {
      totalSales: 0,
      totalOrders: 0,
      totalProfit: 0
    };

    // Продажби по дни
    const dailySalesAggregation = [
      { $match: filter },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          sales: { $sum: '$total' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          date: '$_id',
          sales: 1,
          orders: 1,
          _id: 0
        }
      }
    ];

    const dailySales = await Sale.aggregate(dailySalesAggregation);

    // Продажби по категории
    const categoryAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: '$product.category',
          sales: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
        }
      },
      {
        $project: {
          name: '$_id',
          sales: 1,
          _id: 0
        }
      }
    ];

    const salesByCategory = await Sale.aggregate(categoryAggregation);

    // Топ продукти
    const topProductsAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$product.name' },
          category: { $first: '$product.category' },
          quantitySold: { $sum: '$items.quantity' },
          totalSales: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          totalProfit: { 
            $sum: { 
              $multiply: [
                '$items.quantity',
                { $subtract: ['$items.price', '$product.costPrice'] }
              ]
            }
          }
        }
      },
      { $sort: { totalSales: -1 } },
      { $limit: 10 }
    ];

    const topProducts = await Sale.aggregate(topProductsAggregation);

    // Топ магазин и продукт
    const topStoreAggregation = [
      { $match: filter },
      {
        $lookup: {
          from: 'stores',
          localField: 'store',
          foreignField: '_id',
          as: 'storeInfo'
        }
      },
      { $unwind: '$storeInfo' },
      {
        $group: {
          _id: '$store',
          name: { $first: '$storeInfo.name' },
          sales: { $sum: '$total' }
        }
      },
      { $sort: { sales: -1 } },
      { $limit: 1 }
    ];

    const topStoreResult = await Sale.aggregate(topStoreAggregation);
    const topStore = topStoreResult[0] || { name: 'N/A', sales: 0 };

    const topProduct = topProducts[0] || { name: 'N/A', quantity: 0 };

    // Изчисляване на растеж (симулиран)
    const growthRate = 0.125; // 12.5%

    res.json({
      success: true,
      data: {
        ...salesData,
        averageOrderValue: salesData.totalOrders > 0 ? 
          salesData.totalSales / salesData.totalOrders : 0,
        growthRate,
        dailySales,
        salesByCategory,
        topProducts,
        topStore,
        topProduct
      }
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
router.get('/profit', auth, async (req, res) => {
  try {
    const { startDate, endDate, store, category } = req.query;
    
    const filter = {};
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate + 'T23:59:59.999Z')
      };
    }
    if (store && store !== 'all') {
      filter.store = mongoose.Types.ObjectId(store);
    }

    // Печалба по месеци
    const monthlyProfitAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: { 
            $dateToString: { format: "%Y-%m", date: "$createdAt" }
          },
          profit: { 
            $sum: { 
              $multiply: [
                '$items.quantity',
                { $subtract: ['$items.price', '$product.costPrice'] }
              ]
            }
          },
          costs: { $sum: { $multiply: ['$items.quantity', '$product.costPrice'] } },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          month: '$_id',
          profit: 1,
          costs: 1,
          revenue: 1,
          _id: 0
        }
      }
    ];

    const monthlyProfit = await Sale.aggregate(monthlyProfitAggregation);

    // Обща печалба и марж
    const totalProfitAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: null,
          totalProfit: { 
            $sum: { 
              $multiply: [
                '$items.quantity',
                { $subtract: ['$items.price', '$product.costPrice'] }
              ]
            }
          },
          totalRevenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          totalCosts: { $sum: { $multiply: ['$items.quantity', '$product.costPrice'] } }
        }
      }
    ];

    const profitResults = await Sale.aggregate(totalProfitAggregation);
    const profitData = profitResults[0] || {
      totalProfit: 0,
      totalRevenue: 0,
      totalCosts: 0
    };

    const profitMargin = profitData.totalRevenue > 0 ? 
      profitData.totalProfit / profitData.totalRevenue : 0;
    
    const roi = profitData.totalCosts > 0 ? 
      profitData.totalProfit / profitData.totalCosts : 0;

    // Най-печелившa категория
    const categoryProfitAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: '$product.category',
          profit: { 
            $sum: { 
              $multiply: [
                '$items.quantity',
                { $subtract: ['$items.price', '$product.costPrice'] }
              ]
            }
          }
        }
      },
      { $sort: { profit: -1 } },
      { $limit: 1 },
      {
        $project: {
          name: '$_id',
          profit: 1,
          _id: 0
        }
      }
    ];

    const topProfitableCategoryResult = await Sale.aggregate(categoryProfitAggregation);
    const topProfitableCategory = topProfitableCategoryResult[0] || 
      { name: 'N/A', profit: 0 };

    res.json({
      success: true,
      data: {
        totalProfit: profitData.totalProfit,
        profitMargin,
        roi,
        monthlyProfit,
        topProfitableCategory
      }
    });

  } catch (error) {
    console.error('Error generating profit report:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на рапорт за печалба',
      error: error.message
    });
  }
});

// GET /api/v1/reports/inventory - Рапорт за наличности
router.get('/inventory', auth, async (req, res) => {
  try {
    const { store, category } = req.query;
    
    const filter = {};
    if (store && store !== 'all') {
      filter.store = mongoose.Types.ObjectId(store);
    }

    // Получаване на всички inventory записи
    const inventoryAggregation = [
      { $match: filter },
      {
        $lookup: {
          from: 'products',
          localField: 'product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $match: category && category !== 'all' ? 
          { 'product.category': category } : {}
      },
      {
        $project: {
          quantity: 1,
          minStock: { $ifNull: ['$minStock', 10] },
          product: {
            _id: 1,
            name: 1,
            category: 1,
            sellPrice: 1
          },
          value: { $multiply: ['$quantity', '$product.sellPrice'] }
        }
      }
    ];

    const inventoryItems = await Inventory.aggregate(inventoryAggregation);

    // Изчисляване на обща стойност
    const totalValue = inventoryItems.reduce((sum, item) => sum + (item.value || 0), 0);

    // Продукти с нисък запас
    const lowStockCount = inventoryItems.filter(item => 
      item.quantity <= item.minStock && item.quantity > 0
    ).length;

    // Неподвижни стоки (симулирано)
    const slowMovingCount = Math.floor(inventoryItems.length * 0.15);

    // Оборачиваемост (симулирана)
    const turnoverRate = 4.2;

    res.json({
      success: true,
      data: {
        totalValue,
        lowStockCount,
        slowMovingCount,
        turnoverRate,
        items: inventoryItems.map(item => ({
          ...item,
          minStock: item.minStock || 10
        }))
      }
    });

  } catch (error) {
    console.error('Error generating inventory report:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на рапорт за наличности',
      error: error.message
    });
  }
});

// GET /api/v1/reports/abc-analysis - ABC анализ
router.get('/abc-analysis', auth, async (req, res) => {
  try {
    const { startDate, endDate, store } = req.query;
    
    const filter = {};
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate + 'T23:59:59.999Z')
      };
    }
    if (store && store !== 'all') {
      filter.store = mongoose.Types.ObjectId(store);
    }

    // Продукти по приходи
    const productRevenueAggregation = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$product.name' },
          category: { $first: '$product.category' },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
        }
      },
      { $sort: { revenue: -1 } }
    ];

    const productRevenues = await Sale.aggregate(productRevenueAggregation);

    // Изчисляване на общи приходи
    const totalRevenue = productRevenues.reduce((sum, product) => sum + product.revenue, 0);

    // Добавяне на процент от общите приходи
    const productsWithPercentage = productRevenues.map(product => ({
      ...product,
      revenuePercentage: totalRevenue > 0 ? product.revenue / totalRevenue : 0
    }));

    // ABC класификация
    let cumulativePercentage = 0;
    const productsWithABC = productsWithPercentage.map(product => {
      cumulativePercentage += product.revenuePercentage;
      
      let abcClass = 'C';
      if (cumulativePercentage <= 0.8) {
        abcClass = 'A';
      } else if (cumulativePercentage <= 0.95) {
        abcClass = 'B';
      }
      
      return {
        ...product,
        abcClass
      };
    });

    // Статистики по категории
    const categoryA = productsWithABC.filter(p => p.abcClass === 'A');
    const categoryB = productsWithABC.filter(p => p.abcClass === 'B');
    const categoryC = productsWithABC.filter(p => p.abcClass === 'C');

    const categoryStats = {
      categoryA: {
        count: categoryA.length,
        percentage: categoryA.length / productsWithABC.length,
        revenue: categoryA.reduce((sum, p) => sum + p.revenue, 0)
      },
      categoryB: {
        count: categoryB.length,
        percentage: categoryB.length / productsWithABC.length,
        revenue: categoryB.reduce((sum, p) => sum + p.revenue, 0)
      },
      categoryC: {
        count: categoryC.length,
        percentage: categoryC.length / productsWithABC.length,
        revenue: categoryC.reduce((sum, p) => sum + p.revenue, 0)
      }
    };

    res.json({
      success: true,
      data: {
        ...categoryStats,
        products: productsWithABC
      }
    });

  } catch (error) {
    console.error('Error generating ABC analysis:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при генериране на ABC анализ',
      error: error.message
    });
  }
});

// GET /api/v1/reports/export/:type - Експорт на рапорти
router.get('/export/:type', auth, async (req, res) => {
  try {
    const { type } = req.params;
    const { startDate, endDate, store, category, format = 'excel' } = req.query;

    // Тук ще добавим логика за експорт в Excel/PDF
    // За момента връщаме placeholder response
    
    res.json({
      success: true,
      message: `Експорт на ${type} рапорт в ${format} формат`,
      data: {
        filename: `${type}_report_${new Date().toISOString().split('T')[0]}.${format === 'excel' ? 'xlsx' : 'pdf'}`,
        downloadUrl: `/downloads/${type}_report.${format === 'excel' ? 'xlsx' : 'pdf'}`
      }
    });

  } catch (error) {
    console.error('Error exporting report:', error);
    res.status(500).json({
      success: false,
      message: 'Грешка при експортиране на рапорт',
      error: error.message
    });
  }
});

module.exports = router;