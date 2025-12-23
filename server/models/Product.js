const mongoose = require('mongoose');

const MEASURE_UNITS = ['бр.', 'м', 'опаковка'];

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Моля въведете име на продукта'],
    trim: true,
    maxlength: [200, 'Името на продукта не може да е повече от 200 символа']
  },
  description: {
    type: String,
    maxlength: [2000, 'Описанието не може да е повече от 2000 символа']
  },
  category: {
    type: String,
    required: [true, 'Моля изберете категория'],
    enum: [
      'Осветителни тела',
      'Крушки',
      'Аксесуари',
      'Кабели и други',
      'Ключове и Контакти'
    ]
  },
  brand: {
    type: String,
    trim: true,
    maxlength: [100, 'Марката не може да с повече от 100 символа']
  },
  model: {
    type: String,
    trim: true,
    maxlength: [100, 'Моделът не може да с повече от 100 символа']
  },
  sku: {
    type: String,
    unique: true,
    trim: true,
    uppercase: true,
    maxlength: [50, 'SKU кодът не може да с повече от 50 символа']
    // SKU вече не е задължителен
    // required: false
  },
  barcode: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
    // barcode вече не е задължителен
    // required: false
  },
  stock: {
    type: Number,
    default: 0,
    min: [0, 'Наличността не може да с отрицателна']
  },
  unitOfMeasure: {
    type: String,
    enum: MEASURE_UNITS,
    default: 'бр.'
  },
  // Legacy price structure
  price: {
    purchase: {
      type: Number,
      min: [0, 'Покупната цена не може да е отрицателна']
    },
    retail: {
      type: Number,
      min: [0, 'Продажната цена не може да с отрицателна']
    },
    wholesale: {
      type: Number,
      min: [0, 'Търговската цена не може да с отрицателна']
    }
  },
  // New price structure for compatibility
  sellPrice: {
    type: Number,
    required: [true, 'Моля въведете продажна цена'],
    min: [0, 'Продажната цена не може да с отрицателна']
  },
  costPrice: {
    type: Number,
    default: 0,
    min: [0, 'Доставната цена не може да с отрицателна']
  },
  specifications: {
    power: {
      type: String,
      trim: true
    },
    voltage: {
      type: String,
      trim: true
    },
    lumens: {
      type: Number,
      min: 0
    },
    colorTemperature: {
      type: String,
      trim: true
    },
    beamAngle: {
      type: String,
      trim: true
    },
    dimensions: {
      length: Number,
      width: Number,
      height: Number,
      unit: {
        type: String,
        default: 'cm',
        enum: ['mm', 'cm', 'm']
      }
    },
    weight: {
      value: Number,
      unit: {
        type: String,
        default: 'kg',
        enum: ['g', 'kg']
      }
    },
    material: {
      type: String,
      trim: true
    },
    color: {
      type: String,
      trim: true
    },
    ipRating: {
      type: String,
      trim: true
    }
  },
  images: [{
    url: {
      type: String,
      required: true
    },
    alt: {
      type: String,
      trim: true
    },
    isPrimary: {
      type: Boolean,
      default: false
    }
  }],
  warranty: {
    period: {
      type: Number,
      default: 12,
      min: 0
    },
    unit: {
      type: String,
      default: 'months',
      enum: ['days', 'months', 'years']
    },
    description: {
      type: String,
      trim: true
    }
  },
  supplier: {
    name: {
      type: String,
      trim: true
    },
    contactPerson: {
      type: String,
      trim: true
    },
    phone: {
      type: String,
      trim: true
    },
    email: {
      type: String,
      lowercase: true,
      trim: true
    }
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  isDiscontinued: {
    type: Boolean,
    default: false
  },
  totalSold: {
    type: Number,
    default: 0,
    min: 0
  },
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewCount: {
    type: Number,
    default: 0,
    min: 0
  }
}, {
  timestamps: true
});

// Indexes for better performance
productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ category: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ sku: 1 });
productSchema.index({ 'price.retail': 1 });
productSchema.index({ isActive: 1 });
productSchema.index({ totalSold: -1 });
productSchema.index({ averageRating: -1 });

// Virtual for profit margin
productSchema.virtual('profitMargin').get(function() {
  if (this.price.purchase && this.price.retail) {
    return ((this.price.retail - this.price.purchase) / this.price.purchase * 100).toFixed(2);
  }
  return 0;
});

// Virtual for primary image
productSchema.virtual('primaryImage').get(function() {
  const primary = this.images.find(img => img.isPrimary);
  return primary ? primary.url : (this.images.length > 0 ? this.images[0].url : null);
});

// Method to add review
productSchema.methods.addReview = function(rating) {
  const totalRating = this.averageRating * this.reviewCount;
  this.reviewCount += 1;
  this.averageRating = (totalRating + rating) / this.reviewCount;
  return this.save();
};

// Static method to get top selling products
productSchema.statics.getTopSelling = function(limit = 10) {
  return this.find({ isActive: true })
    .sort({ totalSold: -1 })
    .limit(limit)
    .select('name brand model price.retail totalSold primaryImage');
};

// Static method to get products by category
productSchema.statics.getByCategory = function(category) {
  return this.find({ category, isActive: true })
    .sort({ name: 1 });
};

// Pre-save middleware to ensure only one primary image
productSchema.pre('save', function(next) {
  if (this.isModified('images')) {
    const primaryImages = this.images.filter(img => img.isPrimary);
    if (primaryImages.length > 1) {
      // Keep only the first primary image
      this.images.forEach((img, index) => {
        if (img.isPrimary && index > 0) {
          img.isPrimary = false;
        }
      });
    } else if (primaryImages.length === 0 && this.images.length > 0) {
      // Set first image as primary if none is set
      this.images[0].isPrimary = true;
    }
  }
  next();
});

// Ensure virtual fields are serialised
productSchema.set('toJSON', {
  virtuals: true
});

module.exports = mongoose.model('Product', productSchema);