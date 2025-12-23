import React, { useState, useEffect } from 'react';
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
  Grid,
  Card,
  CardContent,
  Chip,
  IconButton,
  Avatar,
  Alert,
  Snackbar,
  InputAdornment,
  MenuItem,
  Tooltip,
  CircularProgress
} from '@mui/material';
import {
  Store as StoreIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  LocationOn as LocationIcon,
  Phone as PhoneIcon,
  Person as PersonIcon,
  Inventory as InventoryIcon,
  TrendingUp as TrendingUpIcon,
  Business as BusinessIcon,
  Search as SearchIcon
} from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const VAT_PERCENT = 20;
const VAT_RATE = VAT_PERCENT / 100;

const normalizeId = (value) => {
  if (!value) {
    return '';
  }

  if (typeof value === 'object') {
    if (value._id) {
      return value._id.toString();
    }
    if (value.id) {
      return value.id.toString();
    }
  }

  return value.toString();
};

const Stores = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const userStoreId = normalizeId(user?.storeId);
  const canViewAssignedStoreData = ['manager', 'employee'].includes(user?.role) && Boolean(userStoreId);
  const canViewSensitiveData = isAdmin || canViewAssignedStoreData;
  const canAccessStoreData = (store) => {
    if (isAdmin) {
      return true;
    }
    if (!canViewAssignedStoreData) {
      return false;
    }
    const targetId = normalizeId(store?._id || store?.id || store);
    return Boolean(targetId) && targetId === userStoreId;
  };
  const [stores, setStores] = useState([]);
  const [filteredStores, setFilteredStores] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [storeDialogOpen, setStoreDialogOpen] = useState(false);
  const [editingStore, setEditingStore] = useState(null);
  const [inventoryDialogOpen, setInventoryDialogOpen] = useState(false);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [inventoryMeta, setInventoryMeta] = useState(null);
  const [inventoryStore, setInventoryStore] = useState(null);

  const [alert, setAlert] = useState({ open: false, message: '', severity: 'success' });

  const [storeForm, setStoreForm] = useState({
    name: '',
    address: '',
    city: '',
    phone: '',
    email: '',
    manager: '',
    type: 'retail',
    status: 'active'
  });

  useEffect(() => {
    if (user) {
      fetchStores();
    }
  }, [user]);

  useEffect(() => {
    filterStores();
  // eslint-disable-next-line
  }, [stores, searchTerm]);

  const fetchStores = async () => {
    try {

      const response = await api.get('/api/v1/stores');

      if (response.data.success) {
        const storesData = response.data.data.stores || [];

        const normalizedStores = await Promise.all((storesData || []).map(async (store) => {
          const baseStore = {
            ...store,
            totalUnits: store.totalUnits ?? 0,
            totalProducts: store.totalProducts ?? 0,
            totalValue: store.totalValue ?? 0
          };

          if (!canAccessStoreData(store)) {
            return {
              ...baseStore,
              totalUnits: null,
              totalProducts: null,
              totalValue: null,
              inventoryItems: []
            };
          }

          if (!store?._id) {
            return {
              ...baseStore,
              inventoryItems: baseStore.inventoryItems || []
            };
          }

          try {
            const inventoryResponse = await api.get(`/api/v1/inventory/${store._id}`);
            if (inventoryResponse.data.success) {
              const inventory = inventoryResponse.data.data || [];
              const meta = inventoryResponse.data.meta || {};

              const totalUnits = meta.totalQuantity ?? inventory.reduce((sum, item) => sum + (item.quantity || 0), 0);
              const totalProducts = meta.totalProducts ?? inventory.length;
              const totalValue = meta.totalValue ?? inventory.reduce((sum, item) => {
                const price = item.effectiveSellPrice ?? item.product?.sellPrice ?? item.product?.price?.retail ?? item.product?.price?.purchase ?? item.product?.costPrice ?? 0;
                return sum + (item.quantity || 0) * price;
              }, 0);

              return {
                ...baseStore,
                totalUnits,
                totalProducts,
                totalValue,
                inventoryItems: inventory
              };
            }
          } catch (invError) {
            console.error(`Error loading inventory for store ${store._id}:`, invError);
          }

          return {
            ...baseStore,
            inventoryItems: baseStore.inventoryItems || []
          };
        }));

        const orderedStores = normalizedStores.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setStores(orderedStores);
      } else {
        showAlert('Грешка при зареждане на магазини', 'error');
      }
    } catch (error) {
      console.error('Error fetching stores:', error);
      showAlert('Грешка при връзка със сървъра', 'error');
      setStores([]);
    }
  };

  const filterStores = () => {
    let filtered = Array.isArray(stores) ? stores : [];

    if (searchTerm) {
      filtered = filtered.filter(store =>
        store.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (store.city && store.city.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (store.manager && store.manager.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    setFilteredStores(filtered);
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ open: true, message, severity });
    setTimeout(() => setAlert(prev => ({ ...prev, open: false })), 4000);
  };

  const openInventoryDialog = async (store) => {
    if (!store?._id) {
      showAlert('Магазинът няма валиден идентификатор', 'error');
      return;
    }

    if (!canAccessStoreData(store)) {
      showAlert('Нямате достъп до наличностите на този магазин', 'error');
      return;
    }

    setInventoryStore(store);
    setInventoryDialogOpen(true);
    setInventoryLoading(true);
    try {
      const response = await api.get(`/api/v1/inventory/${store._id}`);
      if (response.data.success) {
        setInventoryItems(response.data.data || []);
        setInventoryMeta(response.data.meta || null);
      } else {
        setInventoryItems([]);
        setInventoryMeta(null);
        showAlert(response.data.message || 'Грешка при зареждане на наличности', 'error');
      }
    } catch (error) {
      console.error('Error fetching store inventory:', error);
      setInventoryItems([]);
      setInventoryMeta(null);
      showAlert('Грешка при зареждане на наличности', 'error');
    } finally {
      setInventoryLoading(false);
    }
  };

  const closeInventoryDialog = () => {
    setInventoryDialogOpen(false);
    setInventoryLoading(false);
    setInventoryItems([]);
    setInventoryMeta(null);
    setInventoryStore(null);
  };

  const handleCreateStore = async () => {
    try {

      const response = await api.post('/api/v1/stores', storeForm);

      if (response.data.success) {
        await fetchStores(); // Reload stores from server
        setStoreDialogOpen(false);
        resetForm();
        showAlert('Магазинът е създаден успешно');
      } else {
        showAlert('Грешка при създаване на магазин', 'error');
      }
    } catch (error) {
      console.error('Error creating store:', error);
      showAlert('Грешка при създаване на магазин', 'error');
    }
  };

  const handleEditStore = async () => {
    try {
      const response = await api.put(`/api/v1/stores/${editingStore._id}`, storeForm);
      if (response.data.success) {
        await fetchStores(); // Reload stores from server
        setStoreDialogOpen(false);
        setEditingStore(null);
        resetForm();
        showAlert('Магазинът е обновен успешно');
      } else {
        showAlert('Грешка при обновяване на магазин', 'error');
      }
    } catch (error) {
      console.error('Error updating store:', error);
      showAlert('Грешка при обновяване на магазин', 'error');
    }
  };

  const handleDeleteStore = async (storeId) => {
    if (window.confirm('Сигурни ли сте, че искате да изтриете този магазин?')) {
      try {
        setStores(prev => prev.filter(store => store._id !== storeId));
        showAlert('Магазинът е изтрит успешно');
      } catch (error) {
        console.error('Error deleting store:', error);
        showAlert('Грешка при изтриване на магазин', 'error');
      }
    }
  };

  const openEditDialog = (store) => {
    setEditingStore(store);
    setStoreForm({
      name: store.name,
      address: store.address,
      city: store.city,
      phone: store.phone,
      email: store.email,
      manager: store.manager,
      type: store.type,
      status: store.status
    });
    setStoreDialogOpen(true);
  };

  const resetForm = () => {
    setStoreForm({
      name: '',
      address: '',
      city: '',
      phone: '',
      email: '',
      manager: '',
      type: 'retail',
      status: 'active'
    });
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: 'BGN'
    }).format(amount);
  };

  const getStoreStats = () => {
    const storesArray = Array.isArray(stores) ? stores : [];
    const total = storesArray.length;
    const active = storesArray.filter(s => s.isActive !== false).length;
    
    if (!canViewSensitiveData) {
      return { total, active, totalValue: null, totalProducts: null, totalUnits: null };
    }

    const totalValue = storesArray.reduce((sum, s) => sum + (typeof s.totalValue === 'number' ? s.totalValue : 0), 0);
    const totalProducts = storesArray.reduce((sum, s) => sum + (typeof s.totalProducts === 'number' ? s.totalProducts : 0), 0);
    const totalUnits = storesArray.reduce((sum, s) => sum + (typeof s.totalUnits === 'number' ? s.totalUnits : 0), 0);
    
    return { total, active, totalValue, totalProducts, totalUnits };
  };

  const stats = getStoreStats();

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <StoreIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Магазини и складове
      </Typography>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="primary">
                    {stats.total}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общо локации
                  </Typography>
                </Box>
                <BusinessIcon sx={{ fontSize: 40, color: 'primary.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="success.main">
                    {stats.active}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Активни магазини
                  </Typography>
                </Box>
                <TrendingUpIcon sx={{ fontSize: 40, color: 'success.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="info.main">
                    {canViewSensitiveData && typeof stats.totalValue === 'number'
                      ? formatCurrency(stats.totalValue)
                      : '***'}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Обща стойност
                  </Typography>
                </Box>
                <InventoryIcon sx={{ fontSize: 40, color: 'info.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="warning.main">
                    {canViewSensitiveData && typeof stats.totalUnits === 'number'
                      ? stats.totalUnits.toLocaleString('bg-BG')
                      : '***'}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общо налични единици
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    Уникални артикули: {canViewSensitiveData && typeof stats.totalProducts === 'number' ? stats.totalProducts : '***'}
                  </Typography>
                </Box>
                <StoreIcon sx={{ fontSize: 40, color: 'warning.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Controls */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Търсене на магазини"
              variant="outlined"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <Button
              variant="contained"
              size="large"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingStore(null);
                resetForm();
                setStoreDialogOpen(true);
              }}
              sx={{
                background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                fontSize: '1rem',
                py: 1.2,
                px: 3
              }}
            >
              Нов магазин
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Stores Table */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Магазин</TableCell>
                <TableCell>Локация</TableCell>
                <TableCell>Мениджър</TableCell>
                <TableCell>Тип</TableCell>
                <TableCell align="right">Продукти</TableCell>
                <TableCell align="right">Стойност</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell>Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredStores.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <Typography variant="body2" color="textSecondary" sx={{ py: 4 }}>
                      {stores.length === 0 
                        ? 'Няма създадени магазини. Натиснете "Нов магазин" за да започнете.'
                        : 'Няма магазини, отговарящи на критериите за търсене.'
                      }
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                Array.isArray(filteredStores) ? filteredStores.map((store) => (
                  <TableRow key={store._id} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Avatar sx={{ 
                          mr: 2, 
                          bgcolor: store.type === 'warehouse' ? 'orange' : 'primary.main' 
                        }}>
                          {store.type === 'warehouse' ? '📦' : '🏪'}
                        </Avatar>
                        <Box>
                          <Typography variant="subtitle2" fontWeight="medium">
                            {store.name}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            Създаден: {new Date(store.createdAt || Date.now()).toLocaleDateString('bg-BG')}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    
                    <TableCell>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <LocationIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                          <Typography variant="body2">{store.city}</Typography>
                        </Box>
                        <Typography variant="caption" color="textSecondary">
                          {store.address}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <PhoneIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                          <Typography variant="caption">{store.phone}</Typography>
                        </Box>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <PersonIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                        <Box>
                          <Typography variant="body2">{store.manager}</Typography>
                          <Typography variant="caption" color="textSecondary">
                            {store.employees || 0} служители
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Chip
                        label={store.type === 'warehouse' ? 'Склад' : 'Магазин'}
                        color={store.type === 'warehouse' ? 'warning' : 'primary'}
                        size="small"
                      />
                    </TableCell>

                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {canAccessStoreData(store) && typeof store.totalUnits === 'number'
                          ? store.totalUnits.toLocaleString('bg-BG')
                          : '***'}
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        {canAccessStoreData(store) && typeof store.totalProducts === 'number'
                          ? `${store.totalProducts} артикула`
                          : '***'}
                      </Typography>
                    </TableCell>

                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {canAccessStoreData(store) && typeof store.totalValue === 'number'
                          ? `${store.totalValue.toLocaleString('bg-BG')} лв.`
                          : '***'}
                      </Typography>
                    </TableCell>

                    <TableCell>
                      <Chip
                        label={store.isActive ? 'Активен' : 'Неактивен'}
                        color={store.isActive ? 'success' : 'default'}
                        size="small"
                      />
                    </TableCell>

                    <TableCell>
                      {user?.role !== 'guest' ? (
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          <Tooltip title={canAccessStoreData(store) ? 'Виж наличности' : 'Нямате достъп'}>
                            <span>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => openInventoryDialog(store)}
                                disabled={!canAccessStoreData(store)}
                              >
                                <InventoryIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <IconButton
                            size="small"
                            color="info"
                            onClick={() => openEditDialog(store)}
                            title="Редактиране"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteStore(store._id)}
                            title="Изтриване"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          Няма достъп
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                )) : null
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Store Form Dialog */}
      <Dialog open={storeDialogOpen} onClose={() => setStoreDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <StoreIcon sx={{ mr: 2 }} />
            {editingStore ? 'Редактиране на магазин' : 'Нов магазин'}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Име на магазина"
                fullWidth
                required
                value={storeForm.name}
                onChange={(e) => setStoreForm(prev => ({ ...prev, name: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Тип"
                fullWidth
                select
                value={storeForm.type}
                onChange={(e) => setStoreForm(prev => ({ ...prev, type: e.target.value }))}
              >
                <MenuItem value="retail">Магазин</MenuItem>
                <MenuItem value="warehouse">Склад</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={8}>
              <TextField
                label="Адрес"
                fullWidth
                required
                value={storeForm.address}
                onChange={(e) => setStoreForm(prev => ({ ...prev, address: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Град"
                fullWidth
                required
                value={storeForm.city}
                onChange={(e) => setStoreForm(prev => ({ ...prev, city: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Телефон"
                fullWidth
                required
                value={storeForm.phone}
                onChange={(e) => setStoreForm(prev => ({ ...prev, phone: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Email"
                type="email"
                fullWidth
                value={storeForm.email}
                onChange={(e) => setStoreForm(prev => ({ ...prev, email: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Мениджър"
                fullWidth
                required
                value={storeForm.manager}
                onChange={(e) => setStoreForm(prev => ({ ...prev, manager: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Статус"
                fullWidth
                select
                value={storeForm.status}
                onChange={(e) => setStoreForm(prev => ({ ...prev, status: e.target.value }))}
              >
                <MenuItem value="active">Активен</MenuItem>
                <MenuItem value="maintenance">Поддръжка</MenuItem>
                <MenuItem value="inactive">Неактивен</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setStoreDialogOpen(false)}>Отказ</Button>
          <Button 
            variant="contained" 
            onClick={editingStore ? handleEditStore : handleCreateStore}
            disabled={!storeForm.name || !storeForm.address || !storeForm.city || !storeForm.manager}
            size="large"
            sx={{ px: 4 }}
          >
            {editingStore ? 'Обнови' : 'Създай'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Inventory dialog */}
      <Dialog open={inventoryDialogOpen} onClose={closeInventoryDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          Наличности за {inventoryStore?.name || 'магазин'}
        </DialogTitle>
        <DialogContent dividers>
          {inventoryLoading ? (
            <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={32} />
            </Box>
          ) : Array.isArray(inventoryItems) && inventoryItems.length > 0 ? (
            <>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Продукт</TableCell>
                      <TableCell align="right">Кол-во</TableCell>
                      <TableCell align="right">Ед. цена с ДДС</TableCell>
                      <TableCell align="right">Стойност</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {inventoryItems.map((item) => {
                      const effectivePrice = item.effectiveSellPrice ?? item.product?.sellPrice ?? item.product?.price?.retail ?? 0;
                      const priceWithVat = effectivePrice > 0 ? effectivePrice * (1 + VAT_RATE) : 0;
                      const valueWithVat = (item.quantity || 0) * priceWithVat;
                      return (
                        <TableRow key={item._id || `${item.product?._id}-${item.store?._id || 'store'}`}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="600">
                              {item.product?.name || 'Без име'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {item.product?.sku || item.product?.model || ''}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">{item.quantity ?? 0}</TableCell>
                          <TableCell align="right">
                            {priceWithVat > 0 ? `${priceWithVat.toFixed(2)} лв.` : '—'}
                          </TableCell>
                          <TableCell align="right">
                            {valueWithVat > 0 ? formatCurrency(valueWithVat) : '—'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>

              {inventoryMeta && (
                <Box sx={{ mt: 2, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                  <Typography variant="body2">
                    Общо артикули: <strong>{inventoryMeta.totalProducts ?? inventoryItems.length}</strong>
                  </Typography>
                  <Typography variant="body2">
                    Общо количество: <strong>{inventoryMeta.totalQuantity ?? '-'}</strong>
                  </Typography>
                  <Typography variant="body2">
                    Стойност: <strong>{inventoryMeta.totalValue !== undefined ? formatCurrency(inventoryMeta.totalValue) : '-'}</strong>
                  </Typography>
                </Box>
              )}
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Няма наличности за този магазин
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeInventoryDialog}>Затвори</Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar for alerts */}
      <Snackbar
        open={alert.open}
        autoHideDuration={4000}
        onClose={() => setAlert(prev => ({ ...prev, open: false }))}
      >
        <Alert 
          onClose={() => setAlert(prev => ({ ...prev, open: false }))} 
          severity={alert.severity}
          sx={{ width: '100%' }}
        >
          {alert.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Stores;