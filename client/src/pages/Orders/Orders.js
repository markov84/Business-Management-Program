import React, { useState, useEffect, useMemo } from 'react';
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
  Alert,
  Snackbar,
  InputAdornment,
  List,
  ListItem,
  ListItemText,
  Divider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tabs,
  Tab,
  Box as MuiBox,
  Autocomplete,
  CircularProgress
} from '@mui/material';
import {
  ShoppingCart as ShoppingCartIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  LocalShipping as LocalShippingIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Search as SearchIcon,
  Person as PersonIcon,
  Store as StoreIcon,
  Schedule as ScheduleIcon,
  Print as PrintIcon,
  Visibility as VisibilityIcon,
  Receipt as ReceiptIcon
} from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import PriceCalculator from '../../components/PriceCalculator/PriceCalculator';
import { ordersAPI, storesAPI, productsAPI } from '../../services/api';

const VAT_PERCENT = 20;
const VAT_RATE = VAT_PERCENT / 100;

const Orders = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [viewOrderDialogOpen, setViewOrderDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: '', severity: 'success' });
  const [tabValue, setTabValue] = useState(0);
  const [stores, setStores] = useState([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [itemDraft, setItemDraft] = useState({
    productId: '',
    productName: '',
    quantity: '1',
    price: ''
  });

  const [orderForm, setOrderForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    store: '',
    status: 'pending',
    priority: 'normal',
    notes: '',
    items: [],
    totalAmount: 0,
    shippingAddress: '',
    expectedDelivery: ''
  });

  const selectedProduct = useMemo(
    () => products.find(product => product?._id === itemDraft.productId) || null,
    [products, itemDraft.productId]
  );

  const grossTotal = useMemo(
    () => orderForm.items.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    ),
    [orderForm.items]
  );

  const netTotal = useMemo(
    () => orderForm.items.reduce((sum, item) => {
      const priceWithVat = Number(item.price || 0);
      const qty = Number(item.quantity || 0);
      const netUnit = priceWithVat / (1 + VAT_RATE);
      return sum + netUnit * qty;
    }, 0),
    [orderForm.items]
  );

  const totalQuantity = useMemo(
    () => orderForm.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [orderForm.items]
  );

  const vatAmount = useMemo(() => Math.max(grossTotal - netTotal, 0), [grossTotal, netTotal]);
  const totalWithVat = useMemo(() => grossTotal, [grossTotal]);
  const averageNetUnit = useMemo(
    () => (totalQuantity ? netTotal / totalQuantity : 0),
    [netTotal, totalQuantity]
  );
  const draftPriceValue = useMemo(() => {
    if (itemDraft.price !== '' && Number.isFinite(Number(itemDraft.price))) {
      return Number(itemDraft.price);
    }
    return Number(
      selectedProduct?.price?.retail ??
      selectedProduct?.sellPrice ??
      selectedProduct?.price ??
      0
    );
  }, [itemDraft.price, selectedProduct]);
  const canAddItem = useMemo(() => {
    const hasName = Boolean((itemDraft.productName || selectedProduct?.name || '').trim());
    const quantity = Number(itemDraft.quantity);
    return hasName && Number.isFinite(quantity) && quantity > 0 && draftPriceValue > 0;
  }, [itemDraft.productName, itemDraft.quantity, selectedProduct, draftPriceValue]);

  const viewingOrderTotals = useMemo(() => {
    if (!viewingOrder) {
      return { qty: 0, gross: 0, net: 0, unitGross: 0 };
    }

    const items = Array.isArray(viewingOrder.items) ? viewingOrder.items : [];
    const aggregated = items.reduce((acc, item) => {
      const qty = Number(item.quantity || 0);
      if (!qty) return acc;

      const priceValue = Number(item.price || 0);
      const priceIncludesVat = item.priceIncludesVat !== false;
      const grossLine = priceIncludesVat
        ? priceValue * qty
        : priceValue * (1 + VAT_RATE) * qty;
      const netLine = priceIncludesVat
        ? grossLine / (1 + VAT_RATE)
        : priceValue * qty;

      return {
        qty: acc.qty + qty,
        gross: acc.gross + grossLine,
        net: acc.net + netLine
      };
    }, { qty: 0, gross: 0, net: 0 });

    const fallbackGross = Number(viewingOrder.totalAmount) || 0;
    const gross = aggregated.gross || fallbackGross;
    const net = aggregated.net || (gross / (1 + VAT_RATE));
    const qty = aggregated.qty;
    const unitGross = qty > 0 ? gross / qty : gross;

    return {
      qty,
      gross,
      net,
      unitGross
    };
  }, [viewingOrder]);

  const orderStatuses = {
    draft: { label: 'Чернова', color: 'default' },
    pending: { label: 'В очакване', color: 'warning' },
    confirmed: { label: 'Потвърдена', color: 'info' },
    preparing: { label: 'Подготвя се', color: 'primary' },
    ready: { label: 'Готова', color: 'success' },
    shipped: { label: 'Изпратена', color: 'secondary' },
    delivered: { label: 'Доставена', color: 'success' },
    cancelled: { label: 'Отменена', color: 'error' }
  };

  const normalizeOrder = (rawOrder = {}) => {
    const storeData = rawOrder.store && typeof rawOrder.store === 'object'
      ? { id: rawOrder.store._id || rawOrder.store.id || '', name: rawOrder.store.name || rawOrder.store.storeName || '' }
      : { id: rawOrder.store || rawOrder.storeId || '', name: rawOrder.storeName || '' };

    const baseCustomerObj = rawOrder.customer && typeof rawOrder.customer === 'object' ? rawOrder.customer : null;
    const snapshotCustomerObj = rawOrder.customerSnapshot && typeof rawOrder.customerSnapshot === 'object'
      ? rawOrder.customerSnapshot
      : null;
    const customerObj = baseCustomerObj || snapshotCustomerObj;
    const customerName = customerObj?.name
      || [customerObj?.firstName, customerObj?.lastName].filter(Boolean).join(' ').trim()
      || rawOrder.customerName
      || '—';

    const resolveAddress = () => {
      if (typeof rawOrder.shippingAddress === 'string') {
        return rawOrder.shippingAddress;
      }
      if (rawOrder.shippingAddress && typeof rawOrder.shippingAddress === 'object') {
        const { street, city, postalCode, country } = rawOrder.shippingAddress;
        return [street, city, postalCode, country].filter(Boolean).join(', ');
      }
      const effectiveAddress = customerObj?.address || rawOrder.customerSnapshot?.address;
      if (effectiveAddress) {
        const { street, city, postalCode, country } = effectiveAddress;
        return [street, city, postalCode, country].filter(Boolean).join(', ');
      }
      return '';
    };

    return {
      _id: rawOrder._id,
      orderNumber: rawOrder.orderNumber || (rawOrder._id ? `ORD-${String(rawOrder._id).slice(-6).toUpperCase()}` : 'ORD-XXXXXX'),
      customerName,
      customerPhone: customerObj?.phone || rawOrder.customerPhone || '',
      customerEmail: customerObj?.email || rawOrder.customerEmail || '',
      store: storeData.name || rawOrder.store || '—',
      storeId: storeData.id,
      status: rawOrder.status || 'pending',
      priority: rawOrder.priority || 'normal',
      notes: rawOrder.notes || '',
      createdAt: rawOrder.createdAt || rawOrder.created_at || new Date().toISOString(),
      expectedDelivery: rawOrder.expectedDelivery || rawOrder.deliveryDate || '',
      shippingAddress: resolveAddress(),
      items: Array.isArray(rawOrder.items)
        ? rawOrder.items.map((item) => ({
            name: item.product?.name || item.name || 'Артикул',
            quantity: item.quantity || 0,
            price: item.price || item.unitPrice || item.product?.sellPrice || 0
          }))
        : [],
      totalAmount: typeof rawOrder.total === 'number'
        ? rawOrder.total
        : rawOrder.totalAmount || rawOrder.subtotal || 0,
      paymentStatus: rawOrder.paymentStatus || 'pending',
      paymentMethod: rawOrder.paymentMethod || 'cash',
      tracking: rawOrder.tracking || rawOrder.shipping?.trackingNumber || ''
    };
  };

  useEffect(() => {
    fetchStores();
    fetchProducts();
    fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    filterOrders();
  }, [orders, searchTerm, statusFilter]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const response = await ordersAPI.getAll({ limit: 200 });
      const apiOrders = response.data?.data || [];
      const normalized = apiOrders.map(normalizeOrder);
      setOrders(normalized);
    } catch (error) {
      console.error('Error fetching orders:', error);
      showAlert('Грешка при зареждане на поръчки', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchStores = async () => {
    try {
      setStoresLoading(true);
      const response = await storesAPI.getAll();
      const storesData = response.data?.data?.stores || response.data?.data || [];
      setStores(storesData.map((store) => ({
        ...store,
        _id: store._id || store.id,
        name: store.name || 'Без име'
      })));
    } catch (error) {
      console.error('Error fetching stores:', error);
      showAlert('Грешка при зареждане на магазини', 'error');
      setStores([]);
    } finally {
      setStoresLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      setProductsLoading(true);
      const response = await productsAPI.getAll({ limit: 50000 });
      const productsData = response.data?.data?.products || response.data?.data || [];
      setProducts(productsData);
    } catch (error) {
      console.error('Error fetching products:', error);
      showAlert('Грешка при зареждане на продукти', 'error');
      setProducts([]);
    } finally {
      setProductsLoading(false);
    }
  };

  const resetItemDraft = () => {
    setItemDraft({
      productId: '',
      productName: '',
      quantity: '1',
      price: ''
    });
  };

  const handleAddItem = () => {
    const nameSource = itemDraft.productName || selectedProduct?.name || '';
    const trimmedName = nameSource.trim();
    if (!trimmedName) {
      showAlert('Въведете име на продукт или изберете такъв от списъка', 'error');
      return;
    }

    const quantity = Number(itemDraft.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      showAlert('Количество трябва да е по-голямо от 0', 'error');
      return;
    }

    const priceValue = draftPriceValue;

    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      showAlert('Въведете валидна единична цена', 'error');
      return;
    }

    const newItem = {
      name: trimmedName,
      quantity,
      price: Number(priceValue.toFixed(2)),
      productId: itemDraft.productId || null
    };

    setOrderForm(prev => ({
      ...prev,
      items: [...prev.items, newItem]
    }));
    resetItemDraft();
  };

  const handleRemoveItem = (index) => {
    setOrderForm(prev => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index)
    }));
  };

  const handleItemQuantityChange = (index, value) => {
    const normalized = Number.isFinite(value) ? Math.max(value, 0) : 0;
    setOrderForm(prev => ({
      ...prev,
      items: prev.items.map((item, idx) => idx === index ? { ...item, quantity: normalized } : item)
    }));
  };

  const handleItemPriceChange = (index, value) => {
    const normalized = Number.isFinite(value) ? Math.max(value, 0) : 0;
    setOrderForm(prev => ({
      ...prev,
      items: prev.items.map((item, idx) => idx === index ? { ...item, price: normalized } : item)
    }));
  };

  const filterOrders = () => {
    let filtered = Array.isArray(orders) ? [...orders] : [];

    // Filter by search term
    const needle = searchTerm.trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter(order => {
        const orderNumber = (order.orderNumber || '').toLowerCase();
        const customerName = (order.customerName || '').toLowerCase();
        const customerEmail = (order.customerEmail || '').toLowerCase();
        return (
          orderNumber.includes(needle) ||
          customerName.includes(needle) ||
          customerEmail.includes(needle)
        );
      });
    }

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(order => order.status === statusFilter);
    }

    // Sort by creation date (newest first)
    filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    setFilteredOrders(filtered);
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ open: true, message, severity });
    setTimeout(() => setAlert(prev => ({ ...prev, open: false })), 4000);
  };

  const handleCreateOrder = async () => {
    try {
      if (!orderForm.items.length) {
        showAlert('Добавете поне един артикул към поръчката', 'error');
        return;
      }
      const selectedStore = stores.find(s => (s._id || s.id) === orderForm.store);
      const subtotal = netTotal;
      const vat = vatAmount;
      const total = totalWithVat;
      const newOrder = {
        _id: Date.now().toString(),
        orderNumber: `ORD-2024-${String(Date.now()).slice(-6)}`,
        ...orderForm,
        store: selectedStore?.name || '',
        storeId: selectedStore?._id || selectedStore?.id || orderForm.store,
        createdAt: new Date().toISOString(),
        tracking: orderForm.status !== 'cancelled' ? `TRK-2024-${String(Date.now()).slice(-6)}` : null,
        items: orderForm.items,
        subtotal,
        tax: vat,
        totalAmount: total,
        total
      };

      setOrders(prev => [newOrder, ...prev]);
      setOrderDialogOpen(false);
      resetForm();
      showAlert('Поръчката е създадена успешно');
    } catch (error) {
      console.error('Error creating order:', error);
      showAlert('Грешка при създаване на поръчка', 'error');
    }
  };

  const handleEditOrder = async () => {
    try {
      if (!orderForm.items.length) {
        showAlert('Поръчката трябва да има поне един артикул', 'error');
        return;
      }
      const selectedStore = stores.find(s => (s._id || s.id) === orderForm.store);
      const updatedOrders = orders.map(order =>
        order._id === editingOrder._id
          ? { 
            ...order, 
            ...orderForm,
            store: selectedStore?.name || order.store,
            storeId: selectedStore?._id || selectedStore?.id || order.storeId,
            items: orderForm.items,
            subtotal: netTotal,
            tax: vatAmount,
            totalAmount: totalWithVat,
            total: totalWithVat
          }
          : order
      );
      
      setOrders(updatedOrders);
      setOrderDialogOpen(false);
      setEditingOrder(null);
      resetForm();
      showAlert('Поръчката е обновена успешно');
    } catch (error) {
      console.error('Error updating order:', error);
      showAlert('Грешка при обновяване на поръчка', 'error');
    }
  };

  const handleDeleteOrder = async (orderId) => {
    if (window.confirm('Сигурни ли сте, че искате да изтриете тази поръчка?')) {
      try {
        setOrders(prev => prev.filter(order => order._id !== orderId));
        showAlert('Поръчката е изтрита успешно');
      } catch (error) {
        console.error('Error deleting order:', error);
        showAlert('Грешка при изтриване на поръчка', 'error');
      }
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      const updatedOrders = orders.map(order =>
        order._id === orderId
          ? { ...order, status: newStatus }
          : order
      );
      
      setOrders(updatedOrders);
      showAlert(`Статусът на поръчката е променен на "${orderStatuses[newStatus].label}"`);
    } catch (error) {
      console.error('Error updating order status:', error);
      showAlert('Грешка при промяна на статус', 'error');
    }
  };

  const openEditDialog = (order) => {
    setEditingOrder(order);
    setOrderForm({
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerEmail: order.customerEmail,
      store: order.storeId || order.store?._id || '',
      status: order.status,
      priority: order.priority,
      notes: order.notes,
      shippingAddress: order.shippingAddress,
      expectedDelivery: order.expectedDelivery ? order.expectedDelivery.split('T')[0] : '',
      items: Array.isArray(order.items)
        ? order.items.map((item) => ({
            name: item.name || item.product?.name || 'Артикул',
            quantity: Number(item.quantity) || 1,
            price: Number(item.price || item.unitPrice || 0),
            productId: item.productId || item.product?._id || null
          }))
        : [],
      totalAmount: order.totalAmount || order.total || 0
    });
    setOrderDialogOpen(true);
  };

  const resetForm = () => {
    setOrderForm({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      store: '',
      status: 'pending',
      priority: 'normal',
      notes: '',
      items: [],
      totalAmount: 0,
      shippingAddress: '',
      expectedDelivery: ''
    });
    resetItemDraft();
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: 'BGN'
    }).format(amount);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('bg-BG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getOrderStats = () => {
    const total = orders.length;
    const pending = orders.filter(o => ['pending', 'confirmed', 'preparing'].includes(o.status)).length;
    const completed = orders.filter(o => o.status === 'delivered').length;
    const totalValue = user?.role === 'guest' ? 0 : orders.filter(o => o.status !== 'cancelled').reduce((sum, o) => sum + o.totalAmount, 0);
    
    return { total, pending, completed, totalValue };
  };

  const stats = getOrderStats();

  const getOrdersByStatus = () => {
    return {
      all: orders,
      pending: orders.filter(o => o.status === 'pending'),
      confirmed: orders.filter(o => o.status === 'confirmed'),
      preparing: orders.filter(o => o.status === 'preparing'),
      ready: orders.filter(o => o.status === 'ready'),
      shipped: orders.filter(o => o.status === 'shipped'),
      delivered: orders.filter(o => o.status === 'delivered'),
      cancelled: orders.filter(o => o.status === 'cancelled')
    };
  };

  const ordersByStatus = getOrdersByStatus();
  const tabOrders = tabValue === 0 ? filteredOrders : ordersByStatus[Object.keys(ordersByStatus)[tabValue]];

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <ShoppingCartIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Поръчки и доставки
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
                    Общо поръчки
                  </Typography>
                </Box>
                <ReceiptIcon sx={{ fontSize: 40, color: 'primary.main' }} />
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
                    {stats.pending}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    В обработка
                  </Typography>
                </Box>
                <ScheduleIcon sx={{ fontSize: 40, color: 'warning.main' }} />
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
                    {stats.completed}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Завършени
                  </Typography>
                </Box>
                <CheckCircleIcon sx={{ fontSize: 40, color: 'success.main' }} />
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
                    {formatCurrency(stats.totalValue)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Обща стойност
                  </Typography>
                </Box>
                <LocalShippingIcon sx={{ fontSize: 40, color: 'info.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Controls */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              label="Търсене на поръчки"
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

          <Grid item xs={12} sm={4}>
            <FormControl fullWidth>
              <InputLabel>Филтър по статус</InputLabel>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                label="Филтър по статус"
              >
                <MenuItem value="all">Всички поръчки</MenuItem>
                {Object.entries(orderStatuses).map(([key, status]) => (
                  <MenuItem key={key} value={key}>{status.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={4}>
            <Button
              variant="contained"
              size="large"
              fullWidth
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingOrder(null);
                resetForm();
                setOrderDialogOpen(true);
              }}
              sx={{
                background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                fontSize: '1rem',
                py: 1.2
              }}
            >
              Нова поръчка
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Status Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)} variant="scrollable">
          <Tab label={`Всички (${ordersByStatus.all.length})`} />
          <Tab label={`В очакване (${ordersByStatus.pending.length})`} />
          <Tab label={`Потвърдени (${ordersByStatus.confirmed.length})`} />
          <Tab label={`Подготвят се (${ordersByStatus.preparing.length})`} />
          <Tab label={`Готови (${ordersByStatus.ready.length})`} />
          <Tab label={`Изпратени (${ordersByStatus.shipped.length})`} />
          <Tab label={`Доставени (${ordersByStatus.delivered.length})`} />
          <Tab label={`Отменени (${ordersByStatus.cancelled.length})`} />
        </Tabs>
      </Paper>

      {/* Orders Table */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Номер</TableCell>
                <TableCell>Клиент</TableCell>
                <TableCell>Магазин</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell>Приоритет</TableCell>
                <TableCell align="right">Крайна цена</TableCell>
                <TableCell>Създадена</TableCell>
                <TableCell>Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tabOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body2" color="textSecondary" sx={{ py: 4 }}>
                      {orders.length === 0 
                        ? 'Няма създадени поръчки. Натиснете "Нова поръчка" за да започнете.'
                        : 'Няма поръчки, отговарящи на критериите за търсене.'
                      }
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                tabOrders.map((order) => (
                  <TableRow key={order._id} hover>
                    <TableCell>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          {order.orderNumber}
                        </Typography>
                        {order.tracking && (
                          <Typography variant="caption" color="textSecondary">
                            Tracking: {order.tracking}
                          </Typography>
                        )}
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box>
                        <Typography variant="body2" fontWeight="medium">
                          {order.customerName}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          {order.customerPhone}
                        </Typography>
                        <br />
                        <Typography variant="caption" color="textSecondary">
                          {order.customerEmail}
                        </Typography>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <StoreIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                        <Typography variant="body2">
                          {order.store}
                        </Typography>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <FormControl size="small" sx={{ minWidth: 120 }}>
                        <Select
                          value={order.status}
                          onChange={(e) => handleStatusChange(order._id, e.target.value)}
                          variant="outlined"
                        >
                          {Object.entries(orderStatuses).map(([key, status]) => (
                            <MenuItem key={key} value={key}>
                              <Chip
                                label={status.label}
                                color={status.color}
                                size="small"
                              />
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>

                    <TableCell>
                      <Chip
                        label={
                          order.priority === 'high' ? 'Висок' :
                          order.priority === 'low' ? 'Нисък' : 'Нормален'
                        }
                        color={
                          order.priority === 'high' ? 'error' :
                          order.priority === 'low' ? 'default' : 'primary'
                        }
                        size="small"
                      />
                    </TableCell>

                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {user?.role === 'guest' ? '***' : formatCurrency(order.totalAmount)}
                      </Typography>
                      {user?.role !== 'guest' && (
                        <Box sx={{ mt: 0.5 }}>
                          {(() => {
                            const subtotalValue = Number(order.subtotal);
                            const hasNetSubtotal = order.subtotal != null && order.subtotal !== '' && !Number.isNaN(subtotalValue);
                            const calcValue = hasNetSubtotal
                              ? subtotalValue
                              : Number(order.totalAmount ?? 0);
                            return (
                              <PriceCalculator 
                                unitPrice={calcValue}
                                quantity={1}
                                taxRate={Number(order.taxRate ?? order.tax ?? 20)}
                                compact={true}
                                showWhenZero={true}
                                priceIncludesVat={!hasNetSubtotal}
                              />
                            );
                          })()}
                        </Box>
                      )}
                    </TableCell>

                    <TableCell>
                      <Typography variant="body2">
                        {formatDate(order.createdAt)}
                      </Typography>
                      {order.expectedDelivery && (
                        <Typography variant="caption" color="textSecondary">
                          Доставка: {formatDate(order.expectedDelivery)}
                        </Typography>
                      )}
                    </TableCell>

                    <TableCell>
                      {user?.role !== 'guest' ? (
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => {
                              setViewingOrder(order);
                              setViewOrderDialogOpen(true);
                            }}
                            title="Преглед"
                          >
                            <VisibilityIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="info"
                            onClick={() => openEditDialog(order)}
                            title="Редактиране"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="secondary"
                            onClick={() => window.print()}
                            title="Печат"
                          >
                            <PrintIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteOrder(order._id)}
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
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Order Details Dialog */}
      <Dialog open={viewOrderDialogOpen} onClose={() => setViewOrderDialogOpen(false)} maxWidth="md" fullWidth>
        {viewingOrder && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <ReceiptIcon sx={{ mr: 2 }} />
                  Поръчка {viewingOrder.orderNumber}
                </Box>
                <Chip
                  label={orderStatuses[viewingOrder.status].label}
                  color={orderStatuses[viewingOrder.status].color}
                />
              </Box>
            </DialogTitle>
            <DialogContent>
              <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>Информация за клиента</Typography>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2"><strong>Име:</strong> {viewingOrder.customerName}</Typography>
                    <Typography variant="body2"><strong>Телефон:</strong> {viewingOrder.customerPhone}</Typography>
                    <Typography variant="body2"><strong>Email:</strong> {viewingOrder.customerEmail}</Typography>
                    <Typography variant="body2"><strong>Адрес за доставка:</strong></Typography>
                    <Typography variant="body2" sx={{ pl: 2 }}>{viewingOrder.shippingAddress}</Typography>
                  </Box>
                </Grid>
                
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>Детайли за поръчката</Typography>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2"><strong>Магазин:</strong> {viewingOrder.store}</Typography>
                    <Typography variant="body2"><strong>Създадена:</strong> {formatDate(viewingOrder.createdAt)}</Typography>
                    <Typography variant="body2"><strong>Очаквана доставка:</strong> {viewingOrder.expectedDelivery ? formatDate(viewingOrder.expectedDelivery) : 'Не е указана'}</Typography>
                    <Typography variant="body2"><strong>Приоритет:</strong> {viewingOrder.priority === 'high' ? 'Висок' : viewingOrder.priority === 'low' ? 'Нисък' : 'Нормален'}</Typography>
                    {viewingOrder.tracking && (
                      <Typography variant="body2"><strong>Tracking:</strong> {viewingOrder.tracking}</Typography>
                    )}
                  </Box>
                </Grid>

                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>Поръчани продукти</Typography>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Продукт</TableCell>
                          <TableCell align="right">Количество</TableCell>
                          <TableCell align="right">Ед. цена (с ДДС)</TableCell>
                          <TableCell align="right">Общо без ДДС</TableCell>
                          <TableCell align="right">ДДС ({VAT_PERCENT}%)</TableCell>
                          <TableCell align="right">Крайна цена</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {viewingOrder.items.map((item, idx) => {
                          const priceWithVat = Number(item.price) || 0;
                          const qty = Number(item.quantity) || 0;
                          const gross = priceWithVat * qty;
                          const net = gross / (1 + VAT_RATE);
                          const vat = gross - net;
                          return (
                            <TableRow key={idx}>
                              <TableCell>{item.name}</TableCell>
                              <TableCell align="right">{item.quantity}</TableCell>
                              <TableCell align="right">{formatCurrency(priceWithVat)}</TableCell>
                              <TableCell align="right">{formatCurrency(net)}</TableCell>
                              <TableCell align="right">{formatCurrency(vat)}</TableCell>
                              <TableCell align="right">{formatCurrency(gross)}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <Divider sx={{ my: 2 }} />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 3 }}>
                    <PriceCalculator
                      unitPrice={viewingOrderTotals.unitGross || 0}
                      quantity={Math.max(viewingOrderTotals.qty, 1)}
                      taxRate={VAT_PERCENT}
                      compact={false}
                      showWhenZero={true}
                      priceIncludesVat={true}
                    />
                    <Typography variant="h6" fontWeight="bold" color="primary">
                      {formatCurrency(viewingOrderTotals.gross || viewingOrder.totalAmount || 0)}
                    </Typography>
                  </Box>
                </Grid>

                {viewingOrder.notes && (
                  <Grid item xs={12}>
                    <Typography variant="h6" gutterBottom>Бележки</Typography>
                    <Typography variant="body2">{viewingOrder.notes}</Typography>
                  </Grid>
                )}
              </Grid>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setViewOrderDialogOpen(false)}>Затвори</Button>
              <Button variant="contained" onClick={() => window.print()}>Печат</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Order Form Dialog */}
      <Dialog open={orderDialogOpen} onClose={() => setOrderDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ShoppingCartIcon sx={{ mr: 2 }} />
            {editingOrder ? 'Редактиране на поръчка' : 'Нова поръчка'}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Име на клиента"
                fullWidth
                required
                value={orderForm.customerName}
                onChange={(e) => setOrderForm(prev => ({ ...prev, customerName: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Телефон"
                fullWidth
                required
                value={orderForm.customerPhone}
                onChange={(e) => setOrderForm(prev => ({ ...prev, customerPhone: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Email"
                type="email"
                fullWidth
                value={orderForm.customerEmail}
                onChange={(e) => setOrderForm(prev => ({ ...prev, customerEmail: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth required>
                <InputLabel>Магазин</InputLabel>
                <Select
                  value={orderForm.store}
                  onChange={(e) => setOrderForm(prev => ({ ...prev, store: e.target.value }))}
                  label="Магазин"
                  disabled={storesLoading || stores.length === 0}
                >
                  {stores.map((store) => (
                    <MenuItem key={store._id || store.id} value={store._id || store.id}>{store.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Статус</InputLabel>
                <Select
                  value={orderForm.status}
                  onChange={(e) => setOrderForm(prev => ({ ...prev, status: e.target.value }))}
                  label="Статус"
                >
                  {Object.entries(orderStatuses).map(([key, status]) => (
                    <MenuItem key={key} value={key}>{status.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Приоритет</InputLabel>
                <Select
                  value={orderForm.priority}
                  onChange={(e) => setOrderForm(prev => ({ ...prev, priority: e.target.value }))}
                  label="Приоритет"
                >
                  <MenuItem value="low">Нисък</MenuItem>
                  <MenuItem value="normal">Нормален</MenuItem>
                  <MenuItem value="high">Висок</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Адрес за доставка"
                fullWidth
                multiline
                rows={2}
                value={orderForm.shippingAddress}
                onChange={(e) => setOrderForm(prev => ({ ...prev, shippingAddress: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Очаквана доставка"
                type="date"
                fullWidth
                value={orderForm.expectedDelivery}
                onChange={(e) => setOrderForm(prev => ({ ...prev, expectedDelivery: e.target.value }))}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle1" sx={{ mb: 1 }}>Артикули</Typography>
              <Grid container spacing={2} alignItems="center" sx={{ mb: 2 }}>
                <Grid item xs={12} md={4}>
                  <Autocomplete
                    options={products}
                    loading={productsLoading}
                    value={selectedProduct}
                    onChange={(_, newValue) => {
                      setItemDraft(prev => ({
                        ...prev,
                        productId: newValue?._id || '',
                        productName: newValue?.name || prev.productName,
                        price: newValue ? (Number(newValue.price?.retail ?? newValue.sellPrice ?? newValue.price ?? 0).toFixed(2)) : prev.price
                      }));
                    }}
                    getOptionLabel={(option) => option?.name ? [option.name, option.model].filter(Boolean).join(' • ') : ''}
                    isOptionEqualToValue={(option, value) => option?._id === value?._id}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Избери продукт"
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <>
                              {productsLoading ? <CircularProgress color="inherit" size={16} sx={{ mr: 1 }} /> : null}
                              {params.InputProps.endAdornment}
                            </>
                          )
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    label="Име на продукт / описание"
                    fullWidth
                    value={itemDraft.productName}
                    onChange={(e) => setItemDraft(prev => ({ ...prev, productName: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={6} md={2}>
                  <TextField
                    label="Количество"
                    type="number"
                    fullWidth
                    value={itemDraft.quantity}
                    onChange={(e) => setItemDraft(prev => ({ ...prev, quantity: e.target.value }))}
                    inputProps={{ min: 0, step: 1 }}
                  />
                </Grid>
                <Grid item xs={6} md={2}>
                  <TextField
                    label="Ед. цена (лв.)"
                    type="number"
                    fullWidth
                    value={itemDraft.price}
                    onChange={(e) => setItemDraft(prev => ({ ...prev, price: e.target.value }))}
                    inputProps={{ min: 0, step: 0.01 }}
                  />
                </Grid>
                <Grid item xs={12} md={1}>
                  <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={handleAddItem}
                    disabled={!canAddItem}
                    fullWidth
                  >
                    Добави
                  </Button>
                </Grid>
              </Grid>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Продукт</TableCell>
                      <TableCell align="right">Количество</TableCell>
                      <TableCell align="right">Ед. цена</TableCell>
                      <TableCell align="right">Общо без ДДС</TableCell>
                      <TableCell align="right">ДДС (20%)</TableCell>
                      <TableCell align="right">Крайна цена</TableCell>
                      <TableCell align="center">Действия</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {orderForm.items.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                          Няма добавени артикули. Използвайте формата по-горе, за да добавите продукт към поръчката.
                        </TableCell>
                      </TableRow>
                    )}
                    {orderForm.items.map((item, idx) => {
                      const priceWithVat = Number(item.price) || 0;
                      const qty = Number(item.quantity) || 0;
                      const gross = priceWithVat * qty;
                      const net = gross / (1 + VAT_RATE);
                      const vat = gross - net;
                      return (
                        <TableRow key={idx}>
                          <TableCell>{item.name}</TableCell>
                          <TableCell align="right">
                            <TextField
                              type="number"
                              size="small"
                              value={item.quantity}
                              onChange={e => handleItemQuantityChange(idx, Number(e.target.value))}
                              inputProps={{ min: 0, step: 1 }}
                              sx={{ width: 90 }}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <TextField
                              type="number"
                              value={item.price}
                              size="small"
                              onChange={e => {
                                const val = Number(e.target.value);
                                handleItemPriceChange(idx, Number.isNaN(val) ? 0 : val);
                              }}
                              InputProps={{
                                startAdornment: <InputAdornment position="start">лв.</InputAdornment>,
                              }}
                              sx={{ width: 120 }}
                            />
                          </TableCell>
                          <TableCell align="right">{formatCurrency(net)}</TableCell>
                          <TableCell align="right">{formatCurrency(vat)}</TableCell>
                          <TableCell align="right">{formatCurrency(gross)}</TableCell>
                          <TableCell align="center">
                            <IconButton color="error" onClick={() => handleRemoveItem(idx)}>
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 3, mt: 2 }}>
                <PriceCalculator
                  unitPrice={averageNetUnit}
                  quantity={totalQuantity || 1}
                  taxRate={VAT_PERCENT}
                  compact={false}
                  priceIncludesVat={false}
                />
                <Typography variant="h6" fontWeight="bold" color="primary">
                  {formatCurrency(totalWithVat)}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Бележки"
                fullWidth
                multiline
                rows={3}
                value={orderForm.notes}
                onChange={(e) => setOrderForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOrderDialogOpen(false)}>Отказ</Button>
          <Button 
            variant="contained" 
            onClick={editingOrder ? handleEditOrder : handleCreateOrder}
            disabled={!orderForm.customerName || !orderForm.customerPhone || !orderForm.store || !orderForm.items.length}
            size="large"
            sx={{ px: 4 }}
          >
            {editingOrder ? 'Обнови' : 'Създай'}
          </Button>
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

export default Orders;