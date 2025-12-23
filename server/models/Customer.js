const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: [true, 'Моля въведете име'],
    trim: true,
    maxlength: [50, 'Името не може да е повече от 50 символа']
  },
  lastName: {
    type: String,
    required: [true, 'Моля въведете фамилия'],
    trim: true,
    maxlength: [50, 'Фамилията не може да е повече от 50 символа']
  },
  email: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    set: value => {
      if (typeof value !== 'string') {
        return undefined;
      }
      const normalized = value.trim();
      return normalized.length ? normalized : undefined;
    },
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Моля въведете валиден email адрес'
    ]
  },
  phone: {
    type: String,
    required: [true, 'Моля въведете телефон'],
    trim: true,
    match: [/^\+?[1-9]\d{1,14}$/, 'Моля въведете валиден телефонен номер']
  },
  address: {
    street: {
      type: String,
      required: [true, 'Моля въведете адрес'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'Моля въведете град'],
      trim: true
    },
    zipCode: {
      type: String,
      trim: true,
      match: [/^\d{4}$/, 'Пощенският код трябва да е 4 цифри']
    },
    country: {
      type: String,
      default: 'България',
      trim: true
    }
  },
  dateOfBirth: {
    type: Date,
    validate: {
      validator: function(value) {
        return !value || value < new Date();
      },
      message: 'Датата на раждане не може да е в бъдещето'
    }
  },
  customerType: {
    type: String,
    enum: ['individual', 'business'],
    default: 'individual'
  },
  businessInfo: {
    companyName: {
      type: String,
      trim: true,
      required: function() {
        return this.customerType === 'business';
      }
    },
    vatNumber: {
      type: String,
      trim: true,
      required: function() {
        return this.customerType === 'business';
      }
    },
    registrationNumber: {
      type: String,
      trim: true
    }
  },
  loyaltyProgram: {
    isEnrolled: {
      type: Boolean,
      default: false
    },
    points: {
      type: Number,
      default: 0,
      min: 0
    },
    tier: {
      type: String,
      enum: ['bronze', 'silver', 'gold', 'platinum'],
      default: 'bronze'
    },
    enrolledDate: Date
  },
  preferences: {
    newsletter: {
      type: Boolean,
      default: true
    },
    sms: {
      type: Boolean,
      default: false
    },
    preferredCategories: [{
      type: String
    }],
    preferredBrands: [{
      type: String
    }]
  },
  notes: {
    type: String,
    maxlength: [1000, 'Бележките не могат да са повече от 1000 символа']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  totalOrders: {
    type: Number,
    default: 0,
    min: 0
  },
  totalSpent: {
    type: Number,
    default: 0,
    min: 0
  },
  averageOrderValue: {
    type: Number,
    default: 0,
    min: 0
  },
  lastOrderDate: {
    type: Date
  },
  registrationStore: {
    type: mongoose.Schema.ObjectId,
    ref: 'Store',
    required: [true, 'Моля изберете магазин на регистрация']
  }
}, {
  timestamps: true
});

// Indexes for better performance
customerSchema.index({ email: 1 }, { unique: true, sparse: true });
customerSchema.index({ phone: 1 });
customerSchema.index({ 'address.city': 1 });
customerSchema.index({ customerType: 1 });
customerSchema.index({ 'loyaltyProgram.tier': 1 });
customerSchema.index({ totalSpent: -1 });
customerSchema.index({ lastOrderDate: -1 });

// Virtual for full name
customerSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for full address
customerSchema.virtual('fullAddress').get(function() {
  return `${this.address.street}, ${this.address.city}${this.address.zipCode ? ` ${this.address.zipCode}` : ''}, ${this.address.country}`;
});

// Virtual for age
customerSchema.virtual('age').get(function() {
  if (!this.dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(this.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
});

// Method to add loyalty points
customerSchema.methods.addLoyaltyPoints = function(points) {
  if (this.loyaltyProgram.isEnrolled) {
    this.loyaltyProgram.points += points;
    
    // Update tier based on points
    if (this.loyaltyProgram.points >= 10000) {
      this.loyaltyProgram.tier = 'platinum';
    } else if (this.loyaltyProgram.points >= 5000) {
      this.loyaltyProgram.tier = 'gold';
    } else if (this.loyaltyProgram.points >= 2000) {
      this.loyaltyProgram.tier = 'silver';
    } else {
      this.loyaltyProgram.tier = 'bronze';
    }
    
    return this.save();
  }
  return Promise.resolve(this);
};

// Method to redeem loyalty points
customerSchema.methods.redeemLoyaltyPoints = function(points) {
  if (this.loyaltyProgram.isEnrolled && this.loyaltyProgram.points >= points) {
    this.loyaltyProgram.points -= points;
    return this.save();
  }
  return Promise.reject(new Error('Insufficient loyalty points'));
};

// Method to update order statistics
customerSchema.methods.updateOrderStats = function(orderValue) {
  this.totalOrders += 1;
  this.totalSpent += orderValue;
  this.averageOrderValue = this.totalSpent / this.totalOrders;
  this.lastOrderDate = new Date();
  
  // Add loyalty points (1 point per 10 BGN)
  const loyaltyPoints = Math.floor(orderValue / 10);
  if (loyaltyPoints > 0) {
    return this.addLoyaltyPoints(loyaltyPoints);
  }
  
  return this.save();
};

// Static method to get top customers
customerSchema.statics.getTopCustomers = function(limit = 10) {
  return this.find({ isActive: true })
    .sort({ totalSpent: -1 })
    .limit(limit)
    .select('firstName lastName email totalSpent totalOrders averageOrderValue');
};

// Static method to get customers by city
customerSchema.statics.getByCity = function(city) {
  return this.find({ 'address.city': city, isActive: true })
    .sort({ lastName: 1, firstName: 1 });
};

// Pre-save middleware to enroll in loyalty program if spending threshold is met
customerSchema.pre('save', function(next) {
  if (this.isModified('totalSpent') && !this.loyaltyProgram.isEnrolled && this.totalSpent >= 100) {
    this.loyaltyProgram.isEnrolled = true;
    this.loyaltyProgram.enrolledDate = new Date();
  }
  next();
});

// Ensure virtual fields are serialised
customerSchema.set('toJSON', {
  virtuals: true
});

module.exports = mongoose.model('Customer', customerSchema);