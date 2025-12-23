import mongoose from 'mongoose';

const Store = mongoose.models.Store || createStoreModel();

function createStoreModel() {
  const storeSchema = new mongoose.Schema({
    name: {
      type: String,
      required: [true, 'Моля въведете име на магазина'],
      trim: true,
      maxlength: [100, 'Името на магазина не може да е повече от 100 символа']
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
    phone: {
      type: String,
      required: [true, 'Моля въведете телефон'],
      trim: true,
      match: [/^\+?[1-9]\d{1,14}$/, 'Моля въведете валиден телефонен номер']
    },
    email: {
      type: String,
      required: [true, 'Моля въведете email адрес'],
      lowercase: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Моля въведете валиден email адрес'
      ]
    },
    manager: {
      type: mongoose.Schema.ObjectId,
      ref: 'User',
      required: [true, 'Моля назначете мениджър на магазина']
    },
    workingHours: {
      monday: { open: String, close: String },
      tuesday: { open: String, close: String },
      wednesday: { open: String, close: String },
      thursday: { open: String, close: String },
      friday: { open: String, close: String },
      saturday: { open: String, close: String },
      sunday: { open: String, close: String }
    },
    isActive: {
      type: Boolean,
      default: true
    },
    settings: {
      currency: {
        type: String,
        default: 'BGN'
      },
      taxRate: {
        type: Number,
        default: 20,
        min: 0,
        max: 100
      },
      allowOnlineOrders: {
        type: Boolean,
        default: true
      }
    },
    inventory: [{
      product: {
        type: mongoose.Schema.ObjectId,
        ref: 'Product',
        required: true
      },
      quantity: {
        type: Number,
        required: true,
        min: 0
      },
      minStock: {
        type: Number,
        default: 5,
        min: 0
      },
      location: {
        type: String,
        trim: true
      }
    }]
  }, {
    timestamps: true
  });

  storeSchema.index({ 'address.city': 1 });
  storeSchema.index({ isActive: 1 });
  storeSchema.index({ manager: 1 });

  storeSchema.virtual('fullAddress').get(function() {
    return `${this.address.street}, ${this.address.city}${this.address.zipCode ? ` ${this.address.zipCode}` : ''}, ${this.address.country}`;
  });

  storeSchema.methods.isOpen = function(day, time) {
    if (!day || !time) return false;

    const dayLower = day.toLowerCase();
    const hours = this.workingHours[dayLower];

    if (!hours || !hours.open || !hours.close) return false;

    return time >= hours.open && time <= hours.close;
  };

  storeSchema.methods.getLowStockItems = function() {
    return this.inventory.filter(item => item.quantity <= item.minStock);
  };

  storeSchema.set('toJSON', {
    virtuals: true
  });

  return mongoose.model('Store', storeSchema);
}

export default Store;
