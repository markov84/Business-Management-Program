import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: [true, 'Моля въведете потребителско име'],
    unique: true,
    trim: true,
    minlength: [3, 'Потребителското име трябва да е поне 3 символа'],
    maxlength: [50, 'Потребителското име не може да е повече от 50 символа']
  },
  email: {
    type: String,
    required: [true, 'Моля въведете email адрес'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Моля въведете валиден email адрес'
    ]
  },
  password: {
    type: String,
    required: [true, 'Моля въведете парола'],
    minlength: [6, 'Паролата трябва да е поне 6 символа']
  },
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
  role: {
    type: String,
    enum: ['admin', 'manager', 'employee', 'guest'],
    default: 'employee'
  },
  storeId: {
    type: mongoose.Schema.ObjectId,
    ref: 'Store',
    required: function() {
      return this.role !== 'admin' && this.role !== 'guest';
    }
  },
  phone: {
    type: String,
    trim: true,
    match: [/^\+?[0-9]{6,15}$/, 'Моля въведете валиден телефонен номер']
  },
  avatar: {
    type: String,
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Encrypt password using bcryptjs
userSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return next();

  // Hash password with cost of 12
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Get full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Ensure virtual fields are serialised
userSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret.password;
    return ret;
  }
});

export default mongoose.model('User', userSchema);