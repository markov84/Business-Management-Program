import React, { useState, useEffect, useCallback, useMemo } from 'react';
import LoyaltyIcon from '@mui/icons-material/Loyalty';
import ShoppingIcon from '@mui/icons-material/ShoppingCart';
import GiftIcon from '@mui/icons-material/CardGiftcard';
import VisibilityIcon from '@mui/icons-material/Visibility';
import RefreshIcon from '@mui/icons-material/Refresh';
import PowerIcon from '@mui/icons-material/PowerSettingsNew';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import { formatCurrency } from '../../utils/price';
import crmService from '../../services/crmService';
import QuickAddCustomer from '../../components/QuickAddCustomer/QuickAddCustomer';
import {
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Card,
  CardContent,
  Chip,
  IconButton,
  Avatar,
  Rating,
  Alert,
  Snackbar,
  LinearProgress,
  Tooltip
} from '@mui/material';

const loyaltyTiers = {
  bronze: { name: 'Бронз', color: '#cd7f32', discount: 5 },
  silver: { name: 'Сребро', color: '#c0c0c0', discount: 8 },
  gold: { name: 'Злато', color: '#ffd700', discount: 12 },
  platinum: { name: 'Платина', color: '#e5e4e2', discount: 18 }
};

const getStatusStyling = (status) =>
  status === 'inactive'
    ? {
        chipColor: 'error',
        rowBg: 'rgba(244, 67, 54, 0.04)',
        rowHoverBg: 'rgba(244, 67, 54, 0.1)',
        textColor: '#c62828'
      }
    : {
        chipColor: 'success',
        rowBg: 'rgba(76, 175, 80, 0.04)',
        rowHoverBg: 'rgba(76, 175, 80, 0.1)',
        textColor: '#2e7d32'
      };

const Customers = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerDetailsOpen, setCustomerDetailsOpen] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: '', severity: 'info' });
  const [filters, setFilters] = useState({ search: '', status: 'active', loyaltyTier: '', type: '' });
  const [statusUpdating, setStatusUpdating] = useState({});
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const defaultAddress = useMemo(() => ({ street: '', city: '', postalCode: '', country: 'България' }), []);
  const [editForm, setEditForm] = useState({
    id: '',
    type: 'individual',
    name: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: { street: '', city: '', postalCode: '', country: 'България' },
    taxNumber: '',
    notes: '',
    loyaltyTier: 'bronze',
    status: 'active'
  });

  const showAlert = (message, severity = 'info') => {
    setAlert({ open: true, message, severity });
  };

  const handleCustomerAdded = () => {
    setQuickAddOpen(false);
    showAlert('Клиентът е добавен успешно', 'success');
    fetchCustomers();
  };

  const buildAddressFromCustomer = (address = {}) => ({
    street: address.street || '',
    city: address.city || '',
    postalCode: address.postalCode || address.zipCode || '',
    country: address.country || 'България'
  });

  const resetEditForm = () => {
    setEditForm({
      id: '',
      type: 'individual',
      name: '',
      contactPerson: '',
      email: '',
      phone: '',
      address: { ...defaultAddress },
      taxNumber: '',
      notes: '',
      loyaltyTier: 'bronze',
      status: 'active'
    });
  };

  const openEditDialog = (customer) => {
    if (!customer) {
      resetEditForm();
      return;
    }
    setEditForm({
      id: customer.id,
      type: customer.type || 'individual',
      name: customer.name || '',
      contactPerson: customer.contactPerson || '',
      email: customer.email || '',
      phone: customer.phone || '',
      address: buildAddressFromCustomer(customer.address || defaultAddress),
      taxNumber: customer.taxNumber || customer.vatNumber || customer.businessInfo?.vatNumber || '',
      notes: customer.notes || '',
      loyaltyTier: customer.loyaltyTier || 'bronze',
      status: customer.status || 'active'
    });
    setEditDialogOpen(true);
  };

  const closeEditDialog = () => {
    setEditDialogOpen(false);
    resetEditForm();
  };

  const handleEditFieldChange = (field) => (event) => {
    const value = event?.target?.value ?? event;
    setEditForm((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const handleEditAddressChange = (field) => (event) => {
    const value = event?.target?.value ?? event;
    setEditForm((prev) => ({
      ...prev,
      address: {
        ...prev.address,
        [field]: value
      }
    }));
  };

  const handleSubmitEditedCustomer = async () => {
    if (!editForm.name.trim()) {
      showAlert('Попълни името на клиента', 'warning');
      return;
    }
    if (!editForm.id) {
      showAlert('Избери клиент за редакция', 'warning');
      return;
    }
    setEditLoading(true);
    try {
      const addressPayload = {
        street: editForm.address.street || '',
        city: editForm.address.city || '',
        zipCode: editForm.address.postalCode || '',
        postalCode: editForm.address.postalCode || '',
        country: editForm.address.country || 'България'
      };
      const payload = {
        name: editForm.name.trim(),
        contactPerson: editForm.contactPerson,
        email: editForm.email,
        phone: editForm.phone,
        address: addressPayload,
        taxNumber: editForm.taxNumber,
        vatNumber: editForm.taxNumber,
        notes: editForm.notes,
        loyaltyTier: editForm.loyaltyTier,
        status: editForm.status,
        customerType: editForm.type,
        type: editForm.type
      };
      if (editForm.type === 'corporate') {
        payload.businessInfo = {
          companyName: editForm.name.trim(),
          vatNumber: editForm.taxNumber,
          registrationNumber: editForm.taxNumber
        };
      }

      const response = await crmService.updateCustomer(editForm.id, payload);
      if (response.success) {
        showAlert(response.message || 'Клиентът е обновен успешно', 'success');
        closeEditDialog();
        fetchCustomers();
      } else {
        showAlert(response.message || 'Грешка при обновяване на клиент', 'error');
      }
    } catch (error) {
      console.error('Edit customer error:', error);
      showAlert('Грешка при обновяване на клиент', 'error');
    } finally {
      setEditLoading(false);
    }
  };

  const formatAddressLine = (address) => {
    if (!address) {
      return 'Няма въведен адрес';
    }
    const postal = address.postalCode || address.zipCode;
    const parts = [address.street, address.city, postal, address.country]
      .filter(Boolean)
      .join(', ');
    return parts || 'Няма въведен адрес';
  };

  const getLoyaltyTierInfo = (tier = 'bronze') => loyaltyTiers[tier] || loyaltyTiers.bronze;

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await crmService.getCustomers(filters);
      setCustomers(response.data || []);
    } catch (error) {
      console.error('Customers page error:', error);
      showAlert('Грешка при зареждане на клиенти', 'error');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const stats = useMemo(() => {
    const totalCustomers = customers.length;
    const activeCustomers = customers.filter((c) => c.status !== 'inactive').length;
    const totalRevenue = customers.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    const totalOrders = customers.reduce((sum, c) => sum + (c.totalOrders || 0), 0);
    const averageOrderValue = totalOrders ? totalRevenue / totalOrders : 0;
    return { totalCustomers, activeCustomers, totalRevenue, averageOrderValue };
  }, [customers]);

  const handleFilterChange = (field) => (event) => {
    setFilters((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const openDetails = (customer) => {
    setSelectedCustomer(customer);
    setCustomerDetailsOpen(true);
  };

  const handleToggleCustomerStatus = async (customer) => {
    const newStatus = customer.status === 'inactive' ? 'active' : 'inactive';
    setStatusUpdating((prev) => ({ ...prev, [customer.id]: true }));
    try {
      const response = await crmService.updateCustomerStatus(customer.id, newStatus);
      if (response.success) {
        setCustomers((prev) =>
          prev.map((item) =>
            item.id === customer.id ? { ...item, status: newStatus, isActive: newStatus === 'active' } : item
          )
        );
        showAlert(`Статусът е променен на ${newStatus === 'active' ? 'активен' : 'неактивен'}`, 'success');
      } else {
        showAlert(response.message || 'Грешка при промяна на статус', 'error');
      }
    } catch (error) {
      console.error('Toggle customer status error:', error);
      showAlert('Грешка при промяна на статус', 'error');
    } finally {
      setStatusUpdating((prev) => ({ ...prev, [customer.id]: false }));
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, gap: 2 }}>
        <Typography variant="h4">Клиенти</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setQuickAddOpen(true)}
          >
            Нов клиент
          </Button>
          <Button startIcon={<RefreshIcon />} onClick={fetchCustomers} disabled={loading}>
            Обнови
          </Button>
        </Box>
      </Box>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary">Общо клиенти</Typography>
              <Typography variant="h4">{stats.totalCustomers}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary">Активни</Typography>
              <Typography variant="h4">{stats.activeCustomers}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary">Общ оборот</Typography>
              <Typography variant="h5">{formatCurrency(stats.totalRevenue)}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary">Средна поръчка</Typography>
              <Typography variant="h5">{formatCurrency(stats.averageOrderValue)}</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              label="Търсене"
              value={filters.search}
              onChange={handleFilterChange('search')}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <FormControl fullWidth>
              <InputLabel>Статус</InputLabel>
              <Select value={filters.status} label="Статус" onChange={handleFilterChange('status')}>
                <MenuItem value="">
                  <em>Всички</em>
                </MenuItem>
                <MenuItem value="active">Активни</MenuItem>
                <MenuItem value="inactive">Неактивни</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={3}>
            <FormControl fullWidth>
              <InputLabel>Лоялност</InputLabel>
              <Select
                value={filters.loyaltyTier}
                label="Лоялност"
                onChange={handleFilterChange('loyaltyTier')}
              >
                <MenuItem value="">
                  <em>Всички</em>
                </MenuItem>
                <MenuItem value="bronze">Бронз</MenuItem>
                <MenuItem value="silver">Сребро</MenuItem>
                <MenuItem value="gold">Злато</MenuItem>
                <MenuItem value="platinum">Платина</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={3}>
            <FormControl fullWidth>
              <InputLabel>Тип</InputLabel>
              <Select value={filters.type} label="Тип" onChange={handleFilterChange('type')}>
                <MenuItem value="">
                  <em>Всички</em>
                </MenuItem>
                <MenuItem value="individual">Физически</MenuItem>
                <MenuItem value="corporate">Юридически</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      <Paper>
        {loading && <LinearProgress />}
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Клиент</TableCell>
                <TableCell>Тип</TableCell>
                <TableCell>Контакти</TableCell>
                <TableCell>Лоялност</TableCell>
                <TableCell>Оборот</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell align="right">Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    <Typography color="textSecondary">Няма намерени клиенти</Typography>
                  </TableCell>
                </TableRow>
              )}
              {customers.map((customer) => {
                const derivedStatus = customer.status === 'inactive' ? 'inactive' : 'active';
                const statusUi = getStatusStyling(derivedStatus);
                return (
                  <TableRow
                    key={customer.id}
                    hover
                    sx={{
                      backgroundColor: statusUi.rowBg,
                      borderLeft: `4px solid ${derivedStatus === 'inactive' ? '#f44336' : '#4caf50'}`,
                      '&:hover': { backgroundColor: statusUi.rowHoverBg }
                    }}
                  >
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ mr: 2, bgcolor: getLoyaltyTierInfo(customer.loyaltyTier).color }}>
                        {customer.name?.charAt(0)?.toUpperCase() || '?'}
                      </Avatar>
                      <Box>
                        <Typography fontWeight={600}>{customer.name}</Typography>
                        {customer.contactPerson && (
                          <Typography variant="caption" color="textSecondary">
                            Контакт: {customer.contactPerson}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>{customer.type === 'corporate' ? 'Корпоративен' : 'Физически'}</TableCell>
                  <TableCell>
                    <Typography variant="body2">{customer.email}</Typography>
                    <Typography variant="caption" color="textSecondary">
                      {customer.phone}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={getLoyaltyTierInfo(customer.loyaltyTier).name}
                      size="small"
                      sx={{ bgcolor: getLoyaltyTierInfo(customer.loyaltyTier).color, color: '#fff' }}
                    />
                  </TableCell>
                  <TableCell>{formatCurrency(customer.totalSpent || 0)}</TableCell>
                  <TableCell>
                    <Chip
                      label={derivedStatus === 'inactive' ? 'Неактивен' : 'Активен'}
                      color={statusUi.chipColor}
                      size="small"
                      sx={{
                        fontWeight: 600,
                        bgcolor: derivedStatus === 'inactive' ? 'rgba(244,67,54,0.15)' : 'rgba(76,175,80,0.15)',
                        color: statusUi.textColor
                      }}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title={derivedStatus === 'inactive' ? 'Активирай клиент' : 'Деактивирай клиент'}>
                      <span>
                        <IconButton
                          size="small"
                          color={derivedStatus === 'inactive' ? 'success' : 'warning'}
                          disabled={Boolean(statusUpdating[customer.id])}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleToggleCustomerStatus(customer);
                          }}
                        >
                          <PowerIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="Бърз преглед">
                      <IconButton size="small" onClick={() => openDetails(customer)}>
                        <VisibilityIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Редактирай клиент">
                      <span>
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => openEditDialog(customer)}
                          disabled={Boolean(statusUpdating[customer.id])}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Dialog open={customerDetailsOpen} onClose={() => setCustomerDetailsOpen(false)} maxWidth="lg" fullWidth>
        {selectedCustomer && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Avatar sx={{ mr: 2, bgcolor: getLoyaltyTierInfo(selectedCustomer.loyaltyTier).color }}>
                  {selectedCustomer.name?.charAt(0)?.toUpperCase() || '?'}
                </Avatar>
                <Typography variant="h6">{selectedCustomer.name}</Typography>
              </Box>
            </DialogTitle>
            <DialogContent>
              <Grid container spacing={3}>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <LoyaltyIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">Лоялност</Typography>
                      </Box>
                      <Chip
                        label={getLoyaltyTierInfo(selectedCustomer.loyaltyTier).name}
                        sx={{
                          bgcolor: getLoyaltyTierInfo(selectedCustomer.loyaltyTier).color,
                          color: '#fff',
                          fontWeight: 'bold',
                          mb: 2
                        }}
                      />
                      <Typography>Точки: {selectedCustomer.loyaltyPoints}</Typography>
                      <Typography>Отстъпка: {getLoyaltyTierInfo(selectedCustomer.loyaltyTier).discount}%</Typography>
                      <Typography>Спестени: {formatCurrency(selectedCustomer.discountEarned)}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        <ShoppingIcon sx={{ mr: 1 }} /> Статистики
                      </Typography>
                      <Typography variant="body2" color="textSecondary">
                        Общо поръчки
                      </Typography>
                      <Typography variant="h4" color="primary">
                        {selectedCustomer.totalOrders}
                      </Typography>
                      <Typography variant="body2" color="textSecondary" sx={{ mt: 2 }}>
                        Общо похарчено
                      </Typography>
                      <Typography variant="h5" color="success.main">
                        {formatCurrency(selectedCustomer.totalSpent)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        <GiftIcon sx={{ mr: 1 }} /> Предпочитания
                      </Typography>
                      {(selectedCustomer.favoriteCategories || []).map((category) => (
                        <Chip key={category} label={category} size="small" sx={{ mr: 1, mb: 1 }} />
                      ))}
                      <Box sx={{ mt: 2 }}>
                        <Typography variant="body2">Рейтинг:</Typography>
                        <Rating value={selectedCustomer.rating || 0} precision={0.5} readOnly />
                      </Box>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>Основни данни</Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Тип клиент</Typography>
                          <Typography fontWeight={600}>{selectedCustomer.type === 'corporate' ? 'Корпоративен' : 'Физически'}</Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Статус</Typography>
                          <Typography fontWeight={600}>{selectedCustomer.status === 'inactive' ? 'Неактивен' : 'Активен'}</Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Имейл</Typography>
                          <Typography>{selectedCustomer.email || 'Няма'}</Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Телефон</Typography>
                          <Typography>{selectedCustomer.phone || 'Няма'}</Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Лице за контакт</Typography>
                          <Typography>{selectedCustomer.contactPerson || 'Няма'}</Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Typography variant="caption" color="text.secondary">Данъчен №</Typography>
                          <Typography>{selectedCustomer.taxNumber || selectedCustomer.vatNumber || 'Няма'}</Typography>
                        </Grid>
                        <Grid item xs={12}>
                          <Typography variant="caption" color="text.secondary">Адрес</Typography>
                          <Typography>{formatAddressLine(selectedCustomer.address)}</Typography>
                        </Grid>
                        {selectedCustomer.notes && (
                          <Grid item xs={12}>
                            <Typography variant="caption" color="text.secondary">Бележки</Typography>
                            <Typography>{selectedCustomer.notes}</Typography>
                          </Grid>
                        )}
                      </Grid>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCustomerDetailsOpen(false)}>Затвори</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={editDialogOpen} onClose={closeEditDialog} maxWidth="md" fullWidth>
        <DialogTitle>Редакция на клиент</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Тип клиент</InputLabel>
                <Select
                  label="Тип клиент"
                  value={editForm.type}
                  onChange={handleEditFieldChange('type')}
                >
                  <MenuItem value="individual">Физически</MenuItem>
                  <MenuItem value="corporate">Корпоративен</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label={editForm.type === 'corporate' ? 'Име на фирма' : 'Име на клиент'}
                value={editForm.name}
                onChange={handleEditFieldChange('name')}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Лице за контакт"
                value={editForm.contactPerson}
                onChange={handleEditFieldChange('contactPerson')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="email"
                label="Имейл"
                value={editForm.email}
                onChange={handleEditFieldChange('email')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Телефон"
                value={editForm.phone}
                onChange={handleEditFieldChange('phone')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Лоялност</InputLabel>
                <Select
                  label="Лоялност"
                  value={editForm.loyaltyTier}
                  onChange={handleEditFieldChange('loyaltyTier')}
                >
                  {Object.entries(loyaltyTiers).map(([key, tier]) => (
                    <MenuItem key={key} value={key}>{tier.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Статус</InputLabel>
                <Select label="Статус" value={editForm.status} onChange={handleEditFieldChange('status')}>
                  <MenuItem value="active">Активен</MenuItem>
                  <MenuItem value="inactive">Неактивен</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            {editForm.type === 'corporate' && (
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="ЕИК / ДДС №"
                  value={editForm.taxNumber}
                  onChange={handleEditFieldChange('taxNumber')}
                />
              </Grid>
            )}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>Адрес</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Град"
                value={editForm.address.city}
                onChange={handleEditAddressChange('city')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Улица / номер"
                value={editForm.address.street}
                onChange={handleEditAddressChange('street')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Пощенски код"
                value={editForm.address.postalCode}
                onChange={handleEditAddressChange('postalCode')}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Държава"
                value={editForm.address.country}
                onChange={handleEditAddressChange('country')}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                minRows={3}
                label="Бележки"
                value={editForm.notes}
                onChange={handleEditFieldChange('notes')}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEditDialog} disabled={editLoading}>Отказ</Button>
          <Button
            variant="contained"
            onClick={handleSubmitEditedCustomer}
            disabled={editLoading}
          >
            {editLoading ? 'Записване…' : 'Запази промените'}
          </Button>
        </DialogActions>
      </Dialog>

      <QuickAddCustomer
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onCustomerAdded={handleCustomerAdded}
      />

      <Snackbar
        open={alert.open}
        autoHideDuration={5000}
        onClose={() => setAlert((prev) => ({ ...prev, open: false }))}
      >
        <Alert
          onClose={() => setAlert((prev) => ({ ...prev, open: false }))}
          severity={alert.severity}
          sx={{ width: '100%' }}
        >
          {alert.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Customers;