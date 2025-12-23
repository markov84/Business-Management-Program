import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  seq: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  }
}, {
  timestamps: true
});

counterSchema.statics.getNextSequence = async function(name, options = {}) {
  const { minValue = 0 } = options;
  const counter = await this.findOneAndUpdate(
    { name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  if (counter.seq <= minValue) {
    counter.seq = minValue + 1;
    await counter.save();
  }

  return counter.seq;
};

const Counter = mongoose.model('Counter', counterSchema);
export default Counter;
