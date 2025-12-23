import mongoose from 'mongoose';
import Counter from './Counter.js';

const MEASURE_UNITS = ['бр.', 'м', 'опаковка'];

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['sale', 'purchase', 'return'],
    default: 'sale',
    index: true
  },
  customer: {
    type: mongoose.Schema.ObjectId,
    ref: 'Customer'
  },
  customerSnapshot: {
    name: {
      type: String,
      trim: true
    },
    email: {
      type: String,
      trim: true
    },
    phone: {
      type: String,
      trim: true
    },
    address: {
      street: String,
      city: String,
      zipCode: String,
      country: {
        type: String,
        default: 'България'
      }
    },
    loyaltyTier: {
      type: String,
      trim: true
    },
    isWalkIn: {
      type: Boolean,
      default: false
    }
  },
  customerName: {
    type: String,
    trim: true
  },
  customerEmail: {
    type: String,
    trim: true
  },
  customerPhone: {
    type: String,
    trim: true
  },
  customerIsWalkIn: {
    type: Boolean,
    default: false
  },
  store: {
    type: mongoose.Schema.ObjectId,
    ref: 'Store',
    required: [true, 'Поръчката трябва да има магазин']
  },
  employee: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'Поръчката трябва да има служител']
  },
  items: [{
    product: {
      type: mongoose.Schema.ObjectId,
      ref: 'Product',
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Количеството трябва да е поне 1']
    },
    unit: {
      type: String,
      enum: MEASURE_UNITS,
      default: 'бр.'
    },
    unitPrice: {
      type: Number,
      required: true,
      min: [0, 'Цената не може да е отрицателна']
    },
    discount: {
      type: Number,
      default: 0,
      min: [0, 'Отстъпката не може да е отрицателна'],
      max: [100, 'Отстъпката не може да е повече от 100%']
    },
    total: {
      type: Number,
      required: true,
      min: [0, 'Общата сума не може да е отрицателна']
    }
  }],
  subtotal: {
    type: Number,
    required: true,
    min: [0, 'Междинната сума не може да е отрицателна']
  },
  taxRate: {
    type: Number,
    required: true,
    default: 20,
    min: [0, 'Данъчната ставка не може да е отрицателна'],
    max: [100, 'Данъчната ставка не може да е повече от 100%']
  },
  taxAmount: {
    type: Number,
    required: true,
    min: [0, 'Данъкът не може да е отрицателен']
  },
  totalDiscount: {
    type: Number,
    default: 0,
    min: [0, 'Общата отстъпка не може да е отрицателна']
  },
  totalAmount: {
    type: Number,
    required: true,
    min: [0, 'Общата сума не може да е отрицателна']
  },
  paymentMethod: {
    type: String,
    required: [true, 'Моля изберете начин на плащане'],
    enum: ['cash', 'card', 'bank_transfer', 'installments', 'mixed']
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'partial', 'paid', 'refunded'],
    default: 'pending'
  },
  payments: [{
    method: {
      type: String,
      enum: ['cash', 'card', 'bank_transfer'],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Сумата не може да е отрицателна']
    },
    transactionId: {
      type: String,
      trim: true
    },
    date: {
      type: Date,
      default: Date.now
    }
  }],
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'processing', 'ready', 'delivered', 'cancelled'],
    default: 'pending'
  },
  orderType: {
    type: String,
    enum: ['in_store', 'online', 'phone'],
    default: 'in_store'
  },
  deliveryInfo: {
    type: {
      type: String,
      enum: ['pickup', 'delivery', 'shipping'],
      default: 'pickup'
    },
    address: {
      street: String,
      city: String,
      zipCode: String,
      country: { type: String, default: 'България' }
    },
    scheduledDate: Date,
    actualDate: Date,
    cost: {
      type: Number,
      default: 0,
      min: [0, 'Цената на доставката не може да е отрицателна']
    },
    trackingNumber: {
      type: String,
      trim: true
    },
    notes: {
      type: String,
      maxlength: [500, 'Бележките не могат да са повече от 500 символа']
    }
  },
  installments: {
    isInstallment: {
      type: Boolean,
      default: false
    },
    totalInstallments: {
      type: Number,
      min: 1
    },
    paidInstallments: {
      type: Number,
      default: 0,
      min: 0
    },
    installmentAmount: {
      type: Number,
      min: 0
    },
    nextDueDate: Date
  },
  loyalty: {
    pointsEarned: {
      type: Number,
      default: 0,
      min: 0
    },
    pointsRedeemed: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  notes: {
    type: String,
    maxlength: [1000, 'Бележките не могат да са повече от 1000 символа']
  },
  internalNotes: {
    type: String,
    maxlength: [1000, 'Вътрешните бележки не могат да са повече от 1000 символа']
  },
  salesperson: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: true
});

// Indexes for better performance
orderSchema.index({ orderNumber: 1 });
orderSchema.index({ customer: 1 });
orderSchema.index({ store: 1 });
orderSchema.index({ status: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ 'deliveryInfo.scheduledDate': 1 });

// Generate order number before saving
orderSchema.pre('save', async function(next) {
  if (!this.isNew || this.orderNumber) {
    return next();
  }

  try {
    const counterName = 'orderNumber';
    let minValue = 0;

    const counterExists = await Counter.exists({ name: counterName });
    if (!counterExists) {
      const latestOrder = await this.constructor
        .findOne({}, { orderNumber: 1 })
        .sort({ createdAt: -1 })
        .lean();

      if (latestOrder?.orderNumber) {
        const numeric = parseInt(latestOrder.orderNumber.replace(/\D/g, ''), 10);
        if (!Number.isNaN(numeric)) {
          minValue = numeric;
        }
      }
    }

    const nextSequence = await Counter.getNextSequence(counterName, { minValue });
    this.orderNumber = `ORD${String(nextSequence).padStart(6, '0')}`;
    next();
  } catch (error) {
    next(error);
  }
});

// Virtual for total paid amount
orderSchema.virtual('totalPaid').get(function() {
  return this.payments.reduce((sum, payment) => sum + payment.amount, 0);
});

// Virtual for remaining amount
orderSchema.virtual('remainingAmount').get(function() {
  return this.totalAmount - this.totalPaid;
});

// Virtual for items count
orderSchema.virtual('itemsCount').get(function() {
  return this.items.reduce((count, item) => count + item.quantity, 0);
});

// Method to calculate totals
orderSchema.methods.calculateTotals = function() {
  // Calculate subtotal
  this.subtotal = this.items.reduce((sum, item) => {
    const itemTotal = item.quantity * item.unitPrice;
    const discountAmount = (itemTotal * item.discount) / 100;
    item.total = itemTotal - discountAmount;
    return sum + item.total;
  }, 0);

  // Calculate total discount
  this.totalDiscount = this.items.reduce((sum, item) => {
    const itemTotal = item.quantity * item.unitPrice;
    const discountAmount = (itemTotal * item.discount) / 100;
    return sum + discountAmount;
  }, 0);

  // Calculate tax
  this.taxAmount = (this.subtotal * this.taxRate) / 100;

  // Calculate total
  this.totalAmount = this.subtotal + this.taxAmount + (this.deliveryInfo.cost || 0);

  return this;
};

// Method to add payment
orderSchema.methods.addPayment = function(method, amount, transactionId) {
  this.payments.push({
    method,
    amount,
    transactionId,
    date: new Date()
  });

  // Update payment status
  const totalPaid = this.totalPaid + amount;
  if (totalPaid >= this.totalAmount) {
    this.paymentStatus = 'paid';
  } else if (totalPaid > 0) {
    this.paymentStatus = 'partial';
  }

  return this.save();
};

// Method to update status
orderSchema.methods.updateStatus = function(newStatus) {
  const validTransitions = {
    'pending': ['confirmed', 'cancelled'],
    'confirmed': ['processing', 'cancelled'],
    'processing': ['ready', 'cancelled'],
    'ready': ['delivered', 'cancelled'],
    'delivered': [],
    'cancelled': []
  };

  if (validTransitions[this.status].includes(newStatus)) {
    this.status = newStatus;
    
    if (newStatus === 'delivered') {
      this.deliveryInfo.actualDate = new Date();
    }
    
    return this.save();
  } else {
    throw new Error(`Invalid status transition from ${this.status} to ${newStatus}`);
  }
};

// Static method to get orders by date range
orderSchema.statics.getOrdersByDateRange = function(startDate, endDate, storeId) {
  const query = {
    createdAt: {
      $gte: startDate,
      $lte: endDate
    }
  };
  
  if (storeId) {
    query.store = storeId;
  }
  
  return this.find(query).populate('customer', 'firstName lastName email phone');
};

// Static method to get sales statistics
orderSchema.statics.getSalesStats = function(storeId, period = 'month') {
  const now = new Date();
  let startDate;
  
  switch (period) {
    case 'day':
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'week':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    default:
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }
  
  const matchStage = {
    createdAt: { $gte: startDate },
    status: { $in: ['delivered', 'ready'] }
  };
  
  if (storeId) {
    matchStage.store = mongoose.Types.ObjectId(storeId);
  }
  
  return this.aggregate([
    { $match: matchStage },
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
};

// Ensure virtual fields are serialised
orderSchema.set('toJSON', {
  virtuals: true
});

const Order = mongoose.model('Order', orderSchema);
export default Order;