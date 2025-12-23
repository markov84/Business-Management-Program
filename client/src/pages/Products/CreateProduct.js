
import React, { useState } from 'react';
import { Box, Typography, Paper, TextField, Button, MenuItem, Grid, Alert } from '@mui/material';
import { productsAPI } from '../../services/api';

const categories = [
  'Полилеи',
  'Плафониери',
  'Настолни лампи',
  'Аплици',
  'Лампиони',
  'LED осветление',
  'Външно осветление',
  'LED Крушки',
  'LED Пури',
  'LED Ленти'
];

const CreateProduct = () => {
  const [form, setForm] = useState({
    name: '',
    category: '',
    model: '',
    sellPrice: '',
    stock: '',
    barcode: '',
    brand: '',
    costPrice: '',
    description: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    // Проверка на задължителните полета
    if (!form.name || !form.category || !form.sellPrice || !form.model || form.stock === '') {
      setError('Моля попълнете всички задължителни полета: Име, Категория, Цена (дребно), Модел, Наличност!');
      setLoading(false);
      return;
    }

    const numericSellPrice = Number(form.sellPrice);
    const numericStock = Number(form.stock);
    const numericCostPrice = form.costPrice === '' ? undefined : Number(form.costPrice);

    if (!Number.isFinite(numericSellPrice) || numericSellPrice <= 0) {
      setError('Продажната цена трябва да е положително число.');
      setLoading(false);
      return;
    }

    if (!Number.isInteger(numericStock) || numericStock < 0) {
      setError('Наличността трябва да е цяло, неотрицателно число.');
      setLoading(false);
      return;
    }

    if (numericCostPrice !== undefined && (!Number.isFinite(numericCostPrice) || numericCostPrice < 0)) {
      setError('Себестойността трябва да е неотрицателно число.');
      setLoading(false);
      return;
    }

    try {
      await productsAPI.create({
        name: form.name.trim(),
        category: form.category,
        model: form.model.trim(),
        sellPrice: numericSellPrice,
        stock: numericStock,
        barcode: form.barcode?.trim() || undefined,
        brand: form.brand?.trim() || undefined,
        costPrice: numericCostPrice,
        description: form.description?.trim() || undefined
      });
      setSuccess('Продуктът е създаден успешно!');
      setForm({
        name: '',
        category: '',
        model: '',
        sellPrice: '',
        stock: '',
        barcode: '',
        brand: '',
        costPrice: '',
        description: ''
      });
    } catch (err) {
      if (err.response && err.response.data) {
        let msg = '';
        if (err.response.data.message) msg += err.response.data.message;
        if (err.response.data.error) msg += ' ' + err.response.data.error;
        if (err.response.data.errors) msg += ' ' + err.response.data.errors.map(e => e.msg).join(', ');
        setError('Грешка: ' + (msg.trim() || 'при създаване!'));
      } else {
        setError('Грешка при създаване!');
      }
    }
    setLoading(false);
  };

  return (
    <Box maxWidth={600} mx="auto">
      <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
        Добавяне на продукт
      </Typography>
      <Paper sx={{ p: 4 }}>
        <form onSubmit={handleSubmit} autoComplete="off">
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                label="Име *"
                name="name"
                value={form.name}
                onChange={handleChange}
                fullWidth
                required
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                select
                label="Категория *"
                name="category"
                value={form.category}
                onChange={handleChange}
                fullWidth
                required
              >
                <MenuItem value="">--Избери--</MenuItem>
                {categories.map(cat => (
                  <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Баркод"
                name="barcode"
                value={form.barcode}
                onChange={handleChange}
                fullWidth
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Марка"
                name="brand"
                value={form.brand}
                onChange={handleChange}
                fullWidth
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Модел *"
                name="model"
                value={form.model}
                onChange={handleChange}
                fullWidth
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Цена (дребно) *"
                name="sellPrice"
                type="number"
                value={form.sellPrice}
                onChange={handleChange}
                fullWidth
                required
                inputProps={{ min: 0, step: 0.01 }}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Наличност *"
                name="stock"
                type="number"
                value={form.stock}
                onChange={handleChange}
                fullWidth
                required
                inputProps={{ min: 0, step: 1 }}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Цена (едро)"
                name="costPrice"
                type="number"
                value={form.costPrice}
                onChange={handleChange}
                fullWidth
                inputProps={{ min: 0, step: 0.01 }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Описание"
                name="description"
                value={form.description}
                onChange={handleChange}
                fullWidth
                multiline
                rows={3}
              />
            </Grid>
            <Grid item xs={12}>
              <Button type="submit" variant="contained" color="primary" fullWidth disabled={loading}>
                {loading ? 'Запазване...' : 'Запази'}
              </Button>
            </Grid>
            {error && (
              <Grid item xs={12}>
                <Alert severity="error">{error}</Alert>
              </Grid>
            )}
            {success && (
              <Grid item xs={12}>
                <Alert severity="success">{success}</Alert>
              </Grid>
            )}
          </Grid>
        </form>
      </Paper>
    </Box>
  );
};

export default CreateProduct;