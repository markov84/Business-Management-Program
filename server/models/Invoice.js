import mongoose from 'mongoose';

const MEASURE_UNITS = ['бр.', 'м', 'опаковка'];

const invoiceItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.Mixed, default: null },
  description: { type: String, trim: true },
  quantity: { type: Number, default: 1, min: 0 },
  unit: { type: String, enum: MEASURE_UNITS, default: 'бр.' },
  price: { type: Number, default: 0, min: 0 },
  taxRate: { type: Number, default: 20, min: 0, max: 100 },
  total: { type: Number, default: 0 }
}, { _id: false });

const invoiceSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  number: { type: String, required: true, trim: true },
  date: { type: Date, default: Date.now },
  dueDate: { type: Date, default: null },
  customer: { type: mongoose.Schema.Types.Mixed, default: null },
  status: {
    type: String,
    enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled'],
    default: 'draft',
    index: true
  },
  items: { type: [invoiceItemSchema], default: [] },
  discount: { type: Number, default: 0, min: 0, max: 100 },
  subtotal: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  taxableAmount: { type: Number, default: 0 },
  vatAmount: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  currency: { type: String, default: 'BGN' },
  taxRate: { type: Number, default: 20 },
  notes: { type: String, maxlength: 1000 },
  paymentTerms: { type: Number, default: 14 }
}, { timestamps: true });

const Invoice = mongoose.model('Invoice', invoiceSchema);
export default Invoice;
