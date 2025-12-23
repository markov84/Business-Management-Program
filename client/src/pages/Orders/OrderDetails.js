import React, { useState } from 'react';
import { Box, Typography, Paper, TextField, Button, Grid, Alert } from '@mui/material';
import api from '../../services/api';
import PriceCalculator from '../../components/PriceCalculator/PriceCalculator';

// Default export for OrderDetails
const OrderDetails = () => (
  <Box>
    <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
      Детайли за поръчка
    </Typography>
    <Paper sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" color="text.secondary">
        Страницата е в разработка...
      </Typography>
    </Paper>
  </Box>
);

// Named export for CreateOrder
export const CreateOrder = () => {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [productName, setProductName] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleCreate = async () => {
    try {
      setError('');
      setSuccess('');
      setSubmitting(true);

      // Coerce price and quantity to ensure they're numeric
      const unitPriceNum = Number(unitPrice || 0);
      const quantityNum = Number(quantity || 1);

      if (unitPriceNum <= 0) {
        setError('Ед. цена трябва да е по-голяма от 0');
        setSubmitting(false);
        return;
      }

      if (quantityNum <= 0) {
        setError('Количество трябва да е по-голямо от 0');
        setSubmitting(false);
        return;
      }

      const items = [
        {
          product: null,
          description: productName,
          quantity: quantityNum,
          unitPrice: unitPriceNum,
          price: unitPriceNum,
          finalPrice: unitPriceNum,
          discount: 0
        }
      ];

      // Calculate totals with VAT (20%)
      const subtotal = unitPriceNum * quantityNum;
      const vat = Number((subtotal * 0.2).toFixed(2));
      const total = Number((subtotal + vat).toFixed(2));

      const orderData = {
        type: 'sale',
        store: null,
        customer: {
          name: customerName,
          email: customerEmail || '',
          phone: '',
          address: ''
        },
        items,
        paymentMethod: 'cash',
        notes: '',
        subtotal: subtotal,
        taxRate: 20,
        tax: vat,
        total: total
      };

      const res = await api.post('/api/v1/orders', orderData);
      if (res.data?.success) {
        setSuccess(`Поръчката #${res.data?.data?.orderNumber || res.data?.data?._id?.slice(-8)} е създадена успешно`);
        setCustomerName('');
        setCustomerEmail('');
        setProductName('');
        setUnitPrice('');
        setQuantity(1);
      } else {
        setError(res.data?.message || 'Грешка при създаване на поръчка');
      }
    } catch (err) {
      console.error('Create order error', err);
      setError(err.response?.data?.message || err.message || 'Грешка при създаване на поръчка');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
        Създаване на поръчка
      </Typography>
      <Paper sx={{ p: 4 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Име на клиент"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Email на клиент"
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Име на продукт / описание"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField
              fullWidth
              label="Ед. цена (BGN)"
              type="number"
              step="0.01"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField
              fullWidth
              label="Количество"
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              required
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Box sx={{ mt: 1 }}>
              <PriceCalculator
                unitPrice={Number(unitPrice) || 0}
                quantity={Number(quantity) || 1}
                taxRate={20}
                compact={false}
                label="Разбивка на цена"
                showWhenZero={true}
              />
            </Box>
          </Grid>
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <Button
                variant="contained"
                onClick={handleCreate}
                disabled={submitting || !customerName || !productName || !unitPrice}
              >
                {submitting ? 'Създава...' : 'Създай'}
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setCustomerName('');
                  setCustomerEmail('');
                  setProductName('');
                  setUnitPrice('');
                  setQuantity(1);
                  setError('');
                  setSuccess('');
                }}
              >
                Отмени
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Paper>
    </Box>
  );
};

export default OrderDetails;