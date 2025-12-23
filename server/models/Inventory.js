import mongoose from 'mongoose';

const clampQuantity = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
  return numeric;
};

const InventorySchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
  quantity: {
    type: Number,
    default: 0,
    min: 0,
    set: clampQuantity
  },
  minStock: { type: Number, default: 1, min: 0 },
  lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

const Inventory = mongoose.models.Inventory || mongoose.model('Inventory', InventorySchema);

export default Inventory;
