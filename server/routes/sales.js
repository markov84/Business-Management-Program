import express from 'express';
import { protect, authorize } from '../middleware/auth.js';
import Sale from '../models/Order.js';

const router = express.Router();

// @desc    Delete sale by ID (admin/manager)
// @route   DELETE /api/sales/:id
// @access  Private (Admin/Manager)
router.delete('/:id', protect, authorize('admin', 'manager'), async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ success: false, message: 'Продажбата не е намерена.' });
    }

    await sale.deleteOne();

    res.status(200).json({ success: true, message: 'Продажбата е изтрита успешно.' });
  } catch (err) {
    console.error('Sale delete error:', err);
    res.status(500).json({ success: false, message: 'Грешка при изтриване на продажбата.' });
  }
});

export default router;
