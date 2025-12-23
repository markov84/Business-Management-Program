import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Grid,
  Alert,
  Box,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material';
import {
  Person as PersonIcon,
  Business as BusinessIcon,
  Save as SaveIcon,
  Close as CloseIcon
} from '@mui/icons-material';
import api from '../../services/api';

const QuickAddCustomer = ({
  open = false,
  onClose = () => {},
  onCustomerAdded,
  defaultType = 'individual',
  title = 'Бързо добавяне на клиент'
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const buildInitialFormState = (typeValue = defaultType || 'individual') => ({
    name: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    country: 'България',
    taxNumber: '',
    type: typeValue
  });

  const [formData, setFormData] = useState(buildInitialFormState());

  useEffect(() => {
    if (open) {
      setFormData(buildInitialFormState(defaultType || 'individual'));
    }
  }, [defaultType, open]);

  const handleChange = (field) => (event) => {
    setFormData(prev => ({
      ...prev,
      [field]: event.target.value
    }));
    if (error) setError(null);
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      setError('Името е задължително поле');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const normalizedType = formData.type === 'corporate' ? 'corporate' : 'individual';
      const addressPayload = {
        street: formData.address,
        city: formData.city,
        zipCode: formData.postalCode,
        postalCode: formData.postalCode,
        country: formData.country || 'България'
      };

      const payload = {
        name: formData.name.trim(),
        contactPerson: formData.contactPerson,
        email: formData.email,
        phone: formData.phone,
        address: addressPayload,
        city: formData.city,
        postalCode: formData.postalCode,
        taxNumber: normalizedType === 'corporate' ? formData.taxNumber : '',
        vatNumber: normalizedType === 'corporate' ? formData.taxNumber : '',
        status: 'active',
        loyaltyTier: 'standard',
        registrationDate: new Date().toISOString(),
        type: normalizedType,
        customerType: normalizedType
      };

      if (normalizedType === 'corporate') {
        payload.businessInfo = {
          companyName: formData.name.trim(),
          vatNumber: formData.taxNumber,
          registrationNumber: formData.taxNumber
        };
      }

      const response = await api.post('/api/v1/crm/customers', payload);

      if (response.data.success) {
        const newCustomer = response.data.data;
        onCustomerAdded?.(newCustomer);
        
        // Изчистване на формата
        setFormData(buildInitialFormState(defaultType || 'individual'));
        
        onClose();
      } else {
        setError(response.data.message || 'Грешка при създаване на клиент');
      }
    } catch (error) {
      console.error('Error creating customer:', error);
      setError('Грешка при създаване на клиент: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setError(null);
      onClose();
    }
  };

  return (
    <Dialog 
      open={open} 
      onClose={handleClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <PersonIcon sx={{ mr: 1, color: 'primary.main' }} />
          {title}
        </Box>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <Grid container spacing={3} sx={{ mt: 1 }}>
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel>Тип клиент</InputLabel>
              <Select
                label="Тип клиент"
                value={formData.type}
                onChange={handleChange('type')}
              >
                <MenuItem value="individual">Физическо лице</MenuItem>
                <MenuItem value="corporate">Фирма</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              required
              fullWidth
              label={formData.type === 'corporate' ? 'Име на фирмата' : 'Име на клиента'}
              value={formData.name}
              onChange={handleChange('name')}
              placeholder={formData.type === 'corporate' ? 'Компания ООД' : 'Иван Иванов'}
              InputProps={{
                startAdornment: <BusinessIcon sx={{ mr: 1, color: 'action.disabled' }} />
              }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label={formData.type === 'corporate' ? 'МОЛ / лице за контакт' : 'Лице за контакт'}
              value={formData.contactPerson}
              onChange={handleChange('contactPerson')}
              placeholder="Име на контактното лице"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Email"
              type="email"
              value={formData.email}
              onChange={handleChange('email')}
              placeholder="email@example.com"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Телефон"
              value={formData.phone}
              onChange={handleChange('phone')}
              placeholder="+359 ..."
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Град"
              value={formData.city}
              onChange={handleChange('city')}
              placeholder="София"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Пощенски код"
              value={formData.postalCode}
              onChange={handleChange('postalCode')}
              placeholder="1000"
            />
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Адрес"
              multiline
              rows={2}
              value={formData.address}
              onChange={handleChange('address')}
              placeholder="Бул. Витоша 15"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="ЕИК / Булстат"
              value={formData.taxNumber}
              onChange={handleChange('taxNumber')}
              placeholder="Само за фирми"
              disabled={formData.type !== 'corporate'}
            />
          </Grid>
        </Grid>

        <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
          <Typography variant="body2" color="text.secondary">
            💡 <strong>Съвет:</strong> След създаване, клиентът ще бъде автоматически добавен в списъка и ще можете да го изберете веднага.
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 3 }}>
        <Button 
          onClick={handleClose}
          disabled={loading}
          startIcon={<CloseIcon />}
        >
          Отказ
        </Button>
        <Button 
          onClick={handleSubmit}
          variant="contained"
          disabled={loading}
          startIcon={<SaveIcon />}
        >
          {loading ? 'Записване...' : 'Запази клиент'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default QuickAddCustomer;