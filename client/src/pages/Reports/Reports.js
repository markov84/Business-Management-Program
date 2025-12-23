import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Card,
  CardContent,
  Grid,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Chip,
  LinearProgress,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  Assessment as ReportsIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AttachMoney as MoneyIcon,
  Store as StoreIcon,
  Category as CategoryIcon,
  Person as PersonIcon,
  ShoppingCart as SalesIcon,
  Inventory as InventoryIcon,
  Print as PrintIcon,
  FileDownload as DownloadIcon,
  Insights as InsightsIcon,
  Timeline as TimelineIcon
} from '@mui/icons-material';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const DEFAULT_LOW_STOCK_THRESHOLD = 5;
const DEFAULT_ROWS_PER_PAGE = 50;

const Reports = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(0);
  const [dateRange, setDateRange] = useState('thisMonth');
  const [selectedStore, setSelectedStore] = useState('all');
  const [loading, setLoading] = useState(false);

  // Data states
  const [salesData, setSalesData] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [storeMetrics, setStoreMetrics] = useState([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storesError, setStoresError] = useState(null);
  const [inventoryData, setInventoryData] = useState([]);
  const [customerData, setCustomerData] = useState([]);
  const [inventoryProducts, setInventoryProducts] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState(null);
  const [inventoryPage, setInventoryPage] = useState(0);
  const [inventoryRowsPerPage, setInventoryRowsPerPage] = useState(DEFAULT_ROWS_PER_PAGE);
  
  // Summary stats
  const [totalSales, setTotalSales] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [totalOrders, setTotalOrders] = useState(0);
  const [averageOrderValue, setAverageOrderValue] = useState(0);

  const EUR_RATE = 1 / 1.95583;
  const inventoryTotals = inventoryData.reduce((acc, item) => {
    acc.inStock += item.inStock || 0;
    acc.lowStock += item.lowStock || 0;
    acc.outOfStock += item.outOfStock || 0;
    return acc;
  }, { inStock: 0, lowStock: 0, outOfStock: 0 });
  const displayedInventoryProducts = inventoryProducts.slice(
    inventoryPage * inventoryRowsPerPage,
    inventoryPage * inventoryRowsPerPage + inventoryRowsPerPage
  );
  const storeTotals = storeMetrics.reduce((acc, store) => {
    acc.stores += 1;
    acc.totalQuantity += store.totalQuantity;
    acc.low += store.lowStock;
    acc.critical += store.criticalStock;
    acc.products += store.totalProducts;
    if (store.status === 'inactive') {
      acc.inactive += 1;
    }
    return acc;
  }, { stores: 0, totalQuantity: 0, low: 0, critical: 0, products: 0, inactive: 0 });

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D'];

  useEffect(() => {
    fetchReportsData();
    fetchStores();
  }, [dateRange, selectedStore]);

  useEffect(() => {
    if (!user || user.role === 'admin' || selectedStore !== 'all') {
      return;
    }
    const userStoreId = user?.storeId?._id || user?.storeId || user?.store?._id || user?.store;
    if (userStoreId) {
      setSelectedStore(userStoreId);
    }
  }, [user, selectedStore]);

  useEffect(() => {
    if (!user) {
      return;
    }
    fetchInventoryData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore, user]);

  useEffect(() => {
    const aggregated = aggregateInventoryByStore(inventoryProducts);
    setStoreMetrics(buildStoreMetrics(stores, aggregated));
  }, [stores, inventoryProducts]);

  const fetchStores = async () => {
    try {
      setStoresLoading(true);
      setStoresError(null);
      const response = await api.get('/api/v1/stores');
      if (response.data.success) {
        const storesArray = response.data.data.stores || [];
        setStores(storesArray);
        setStoreMetrics(buildStoreMetrics(storesArray));
      } else {
        setStores([]);
        setStoreMetrics([]);
      }
    } catch (error) {
      console.error('Error fetching stores:', error);
      setStoresError(error.response?.data?.message || 'Грешка при зареждане на магазини');
      setStores([]);
      setStoreMetrics([]);
    }
    finally {
      setStoresLoading(false);
    }
  };

  const resolveInventoryStoreFilter = () => {
    if (user?.role === 'admin') {
      return selectedStore === 'all' ? undefined : selectedStore;
    }

    if (selectedStore && selectedStore !== 'all') {
      return selectedStore;
    }

    return user?.storeId?._id || user?.storeId || user?.store?._id || user?.store || undefined;
  };

  const getProductTotalStock = (product) => {
    if (Array.isArray(product?.inventory) && product.inventory.length) {
      return product.inventory.reduce((sum, entry) => sum + (entry.quantity || 0), 0);
    }
    if (typeof product?.totalStock === 'number') {
      return product.totalStock;
    }
    if (typeof product?.stock === 'number') {
      return product.stock;
    }
    return 0;
  };

  const getProductMinStock = (product) => {
    if (Array.isArray(product?.inventory) && product.inventory.length) {
      const minThreshold = product.inventory.reduce((acc, entry) => {
        const entryThreshold = Number.isFinite(entry?.minStock) ? entry.minStock : DEFAULT_LOW_STOCK_THRESHOLD;
        return Math.min(acc, entryThreshold);
      }, Infinity);
      if (Number.isFinite(minThreshold)) {
        return Math.max(minThreshold, DEFAULT_LOW_STOCK_THRESHOLD);
      }
    }

    if (Number.isFinite(product?.minStock)) {
      return Math.max(product.minStock, DEFAULT_LOW_STOCK_THRESHOLD);
    }

    return DEFAULT_LOW_STOCK_THRESHOLD;
  };

  const normalizeInventoryProducts = (rawProducts = []) => (
    rawProducts.map((product) => {
      const totalStock = getProductTotalStock(product);
      const minStock = getProductMinStock(product);
      const status = totalStock <= 0 ? 'out' : totalStock <= minStock ? 'low' : 'ok';
      const storesBreakdown = Array.isArray(product?.inventory)
        ? product.inventory.map((entry) => ({
          storeId: entry?.store?._id || entry?.storeId || (typeof entry?.store === 'string' ? entry.store : entry?.store?._id),
          storeName: entry?.store?.name || entry?.storeName || 'Неизвестен магазин',
          quantity: entry?.quantity || 0,
          minStock: Number.isFinite(entry?.minStock) ? entry.minStock : null
        }))
        : [];

      return {
        _id: product._id,
        name: product.name,
        sku: product.sku,
        category: product.category || 'Без категория',
        brand: product.brand,
        totalStock,
        minStock,
        status,
        stores: storesBreakdown,
        raw: product
      };
    })
  );

  const aggregateInventoryByStore = (normalizedProducts = []) => {
    const storeMap = new Map();
    normalizedProducts.forEach((product) => {
      product.stores.forEach((entry) => {
        const storeKey = entry.storeId || entry.storeName;
        if (!storeKey) {
          return;
        }
        if (!storeMap.has(storeKey)) {
          storeMap.set(storeKey, {
            storeId: entry.storeId,
            storeName: entry.storeName,
            products: 0,
            totalQuantity: 0,
            low: 0,
            critical: 0,
            ok: 0,
            productIds: new Set()
          });
        }
        const storeRecord = storeMap.get(storeKey);
        const quantity = entry.quantity || 0;
        const threshold = Number.isFinite(entry.minStock) ? entry.minStock : product.minStock || DEFAULT_LOW_STOCK_THRESHOLD;
        if (!storeRecord.productIds.has(product._id)) {
          storeRecord.productIds.add(product._id);
          storeRecord.products += 1;
        }
        storeRecord.totalQuantity += quantity;
        if (quantity <= 0) {
          storeRecord.critical += 1;
        } else if (quantity <= threshold) {
          storeRecord.low += 1;
        } else {
          storeRecord.ok += 1;
        }
      });
    });

    return storeMap;
  };

  const buildInventorySummary = (normalizedProducts = []) => {
    const summaryMap = normalizedProducts.reduce((acc, product) => {
      const category = product.category || 'Без категория';
      if (!acc[category]) {
        acc[category] = { category, inStock: 0, lowStock: 0, outOfStock: 0 };
      }

      if (product.status === 'out') {
        acc[category].outOfStock += 1;
      } else if (product.status === 'low') {
        acc[category].lowStock += 1;
      } else {
        acc[category].inStock += 1;
      }

      return acc;
    }, {});

    return Object.values(summaryMap).sort((a, b) => a.category.localeCompare(b.category));
  };

  const buildStoreMetrics = (storesArray = [], aggregatedInventory) => {
    return storesArray.map((storeDoc) => {
      const inventoryEntries = Array.isArray(storeDoc?.inventory) ? storeDoc.inventory : [];
      const fallbackTotals = inventoryEntries.reduce((acc, entry) => {
        const quantity = Number(entry?.quantity) || 0;
        const threshold = Number.isFinite(entry?.minStock) ? entry.minStock : DEFAULT_LOW_STOCK_THRESHOLD;
        acc.totalQuantity += quantity;
        acc.products += 1;
        if (quantity <= 0) {
          acc.critical += 1;
        } else if (quantity <= threshold) {
          acc.low += 1;
        } else {
          acc.ok += 1;
        }
        return acc;
      }, { ok: 0, low: 0, critical: 0, totalQuantity: 0, products: 0 });

      const aggregated = aggregatedInventory?.get(storeDoc._id?.toString())
        || (storeDoc.name ? aggregatedInventory?.get(storeDoc.name) : null);

      const totals = aggregated
        ? {
            ok: aggregated.ok,
            low: aggregated.low,
            critical: aggregated.critical,
            totalQuantity: aggregated.totalQuantity,
            products: aggregated.products
          }
        : fallbackTotals;

      const managerName = storeDoc?.manager
        ? [storeDoc.manager.firstName, storeDoc.manager.lastName].filter(Boolean).join(' ') || storeDoc.manager.email
        : 'Няма мениджър';

      return {
        _id: storeDoc._id,
        name: storeDoc.name || 'Без име',
        city: storeDoc.address?.city || storeDoc.city || '—',
        status: storeDoc.isActive === false ? 'inactive' : 'active',
        managerName,
        totalProducts: totals.products,
        totalQuantity: totals.totalQuantity,
        lowStock: totals.low,
        criticalStock: totals.critical,
        healthyStock: totals.ok,
        address: storeDoc.address?.street || storeDoc.address?.fullAddress,
        workingHours: storeDoc.workingHours,
        raw: storeDoc
      };
    });
  };

  const fetchInventoryData = async () => {
    try {
      setInventoryLoading(true);
      setInventoryError(null);
      const storeFilter = resolveInventoryStoreFilter();
      const params = storeFilter ? { store: storeFilter } : {};
      const response = await api.get('/api/v1/products-inventory', { params });

      if (response.data?.success) {
        const normalized = normalizeInventoryProducts(response.data.data || []);
        setInventoryProducts(normalized);
        setInventoryData(buildInventorySummary(normalized));
        setInventoryPage(0);
      } else {
        setInventoryProducts([]);
        setInventoryData([]);
      }
    } catch (error) {
      console.error('Error fetching inventory data:', error);
      setInventoryProducts([]);
      setInventoryData([]);
      setInventoryError(error.response?.data?.message || 'Грешка при зареждане на наличностите');
      setInventoryPage(0);
    } finally {
      setInventoryLoading(false);
    }
  };

  const handleInventoryPageChange = (_, newPage) => {
    setInventoryPage(newPage);
  };

  const handleInventoryRowsPerPageChange = (event) => {
    setInventoryRowsPerPage(parseInt(event.target.value, 10));
    setInventoryPage(0);
  };

  const fetchReportsData = async () => {
    try {
      setLoading(true);
      
      // Mock data for comprehensive reports - replace with actual API calls
      const mockSalesData = [
        { date: '2024-01-01', sales: 12500, orders: 45, profit: 3750 },
        { date: '2024-01-02', sales: 8900, orders: 32, profit: 2670 },
        { date: '2024-01-03', sales: 15600, orders: 58, profit: 4680 },
        { date: '2024-01-04', sales: 11200, orders: 41, profit: 3360 },
        { date: '2024-01-05', sales: 18900, orders: 67, profit: 5670 },
        { date: '2024-01-06', sales: 22100, orders: 78, profit: 6630 },
        { date: '2024-01-07', sales: 16800, orders: 62, profit: 5040 }
      ];

      const mockTopProducts = [
        { id: 1, name: 'LED Лампа 15W', sales: 156, revenue: 4680, profit: 1404, growth: 23.5 },
        { id: 2, name: 'Лустер Crystal Deluxe', sales: 28, revenue: 8400, profit: 2520, growth: 18.2 },
        { id: 3, name: 'Спот осветление', sales: 89, revenue: 3560, profit: 1068, growth: 15.7 },
        { id: 4, name: 'Външна лампа IP65', sales: 45, revenue: 2250, profit: 675, growth: 12.3 },
        { id: 5, name: 'Умна LED лента', sales: 67, revenue: 2010, profit: 603, growth: -5.2 }
      ];

      const mockCustomerData = [
        { segment: 'VIP Клиенти', count: 45, revenue: 67500, avgOrder: 1500 },
        { segment: 'Редовни', count: 234, revenue: 84600, avgOrder: 362 },
        { segment: 'Нови', count: 156, revenue: 23400, avgOrder: 150 },
        { segment: 'Неактивни', count: 89, revenue: 0, avgOrder: 0 }
      ];

      setSalesData(mockSalesData);
      setTopProducts(mockTopProducts);
      setCustomerData(mockCustomerData);

      // Calculate totals
      const totalSalesAmount = mockSalesData.reduce((sum, item) => sum + item.sales, 0);
      const totalOrdersCount = mockSalesData.reduce((sum, item) => sum + item.orders, 0);
      const totalProfitAmount = mockSalesData.reduce((sum, item) => sum + item.profit, 0);

      setTotalSales(totalSalesAmount);
      setTotalOrders(totalOrdersCount);
      setTotalProfit(totalProfitAmount);
      setAverageOrderValue(totalOrdersCount > 0 ? totalSalesAmount / totalOrdersCount : 0);

    } catch (error) {
      console.error('Error fetching reports data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount, currency = 'BGN') => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: currency === 'EUR' ? 'EUR' : 'BGN'
    }).format(amount);
  };

  const formatPercent = (value) => {
    const num = Number(value || 0);
    return `${num > 0 ? '+' : ''}${num.toFixed(1)}%`;
  };

  const printReport = () => {
    if (user?.role === 'guest') {
      alert('Наблюдателите нямат достъп до печат на отчети.');
      return;
    }
    const printWindow = window.open('', '_blank');
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Отчет - ${dateRange}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
          .stats { display: flex; justify-content: space-between; margin: 20px 0; }
          .stat-card { border: 1px solid #ccc; padding: 15px; text-align: center; flex: 1; margin: 0 10px; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
          th { background-color: #f5f5f5; }
          .footer { margin-top: 30px; text-align: center; color: #666; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>ДЕТАЙЛЕН ОТЧЕТ</h1>
          <p>Период: ${dateRange} | Дата: ${new Date().toLocaleString('bg-BG')}</p>
          <p>Магазин: ${selectedStore === 'all' ? 'Всички магазини' : stores.find(s => s._id === selectedStore)?.name || 'N/A'}</p>
        </div>
        
        <div class="stats">
          <div class="stat-card">
            <h3>Общи продажби</h3>
            <p><strong>${formatCurrency(totalSales)}</strong></p>
            // Real API call to fetch customers
            const response = await fetch('/api/v1/customers');
            const data = await response.json();
            if (data.success && Array.isArray(data.data)) {
              setCustomerData(data.data);
            } else {
              setCustomerData([]);
            }
            <h3>Обща печалба</h3>
            <p><strong>${formatCurrency(totalProfit)}</strong></p>
            <p><small>${formatCurrency(totalProfit * EUR_RATE, 'EUR')}</small></p>
          </div>
          <div class="stat-card">
            <h3>Средна поръчка</h3>
            <p><strong>${formatCurrency(averageOrderValue)}</strong></p>
          </div>
        </div>
        
        <h2>Топ продукти</h2>
        <table>
          <tr>
            <th>Продукт</th>
            <th>Продажби</th>
            <th>Приходи</th>
            <th>Печалба</th>
            <th>Растеж</th>
          </tr>
          ${topProducts.map(product => `
            <tr>
              <td>${product.name}</td>
              <td>${product.sales}</td>
              <td>${formatCurrency(product.revenue)}</td>
              <td>${formatCurrency(product.profit)}</td>
              <td>${formatPercent(product.growth)}</td>
            </tr>
          `).join('')}
        </table>
        
        <div class="footer">
          <p>Автоматично генериран отчет от Система за управление на осветителни магазини</p>
        </div>
      </body>
      </html>
    `);
    
    printWindow.document.close();
    printWindow.print();
  };

  const TabPanel = ({ children, value, index }) => (
    <div hidden={value !== index}>
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <ReportsIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Отчети и Анализи
      </Typography>

      {/* Controls */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth>
              <InputLabel>Период</InputLabel>
              <Select
                value={dateRange}
                label="Период"
                onChange={(e) => setDateRange(e.target.value)}
              >
                <MenuItem value="today">Днес</MenuItem>
                <MenuItem value="thisWeek">Тази седмица</MenuItem>
                <MenuItem value="thisMonth">Този месец</MenuItem>
                <MenuItem value="lastMonth">Миналия месец</MenuItem>
                <MenuItem value="thisQuarter">Това тримесечие</MenuItem>
                <MenuItem value="thisYear">Тази година</MenuItem>
                <MenuItem value="custom">Персонализиран период</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={4}>
            <FormControl fullWidth>
              <InputLabel>Магазин</InputLabel>
              <Select
                value={selectedStore}
                label="Магазин"
                onChange={(e) => setSelectedStore(e.target.value)}
              >
                <MenuItem value="all">Всички магазини</MenuItem>
                {Array.isArray(stores) ? stores.map((store) => (
                  <MenuItem key={store._id} value={store._id}>
                    {store.name}
                  </MenuItem>
                )) : null}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={4}>
            {user?.role !== 'guest' && (
              <Box sx={{ display: 'flex', gap: 2 }}>
                <Button
                  variant="outlined"
                  startIcon={<PrintIcon />}
                  onClick={printReport}
                  fullWidth
                >
                  Печат
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  fullWidth
                >
                  Експорт
                </Button>
              </Box>
            )}
          </Grid>
        </Grid>
      </Paper>

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="primary">
                    {user?.role === 'guest' ? '***' : formatCurrency(totalSales)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общи продажби
                  </Typography>
                  {user?.role !== 'guest' && (
                    <Typography variant="caption" color="textSecondary">
                      ({formatCurrency(totalSales * EUR_RATE, 'EUR')})
                    </Typography>
                  )}
                </Box>
                <MoneyIcon sx={{ fontSize: 40, color: 'primary.main' }} />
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
                    {user?.role === 'guest' ? '***' : formatCurrency(totalProfit)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Обща печалба
                  </Typography>
                      {user?.role !== 'guest' && (
                    <Typography variant="caption" color="textSecondary">
                      ({(() => {
                        const margin = Number(totalSales) > 0 ? Number(((Number(totalProfit) || 0) / Number(totalSales) * 100).toFixed(1)) : 0;
                        return `${margin.toFixed(1)}% марж`;
                      })()})
                    </Typography>
                  )}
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
                    {totalOrders}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общо поръчки
                  </Typography>
                  <Typography variant="caption" color="success.main">
                    +12.5% спрямо миналия период
                  </Typography>
                </Box>
                <SalesIcon sx={{ fontSize: 40, color: 'info.main' }} />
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
                    {user?.role === 'guest' ? '***' : formatCurrency(averageOrderValue)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Средна поръчка
                  </Typography>
                  <Typography variant="caption" color="error.main">
                    -2.1% спрямо миналия период
                  </Typography>
                </Box>
                <PersonIcon sx={{ fontSize: 40, color: 'warning.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Paper>
        <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
          <Tab icon={<TimelineIcon />} label="Продажби" />
          <Tab icon={<CategoryIcon />} label="Топ продукти" />
          <Tab icon={<StoreIcon />} label="По магазини" />
          <Tab icon={<InventoryIcon />} label="Наличности" />
          <Tab icon={<PersonIcon />} label="Клиенти" />
          <Tab icon={<InsightsIcon />} label="Анализи" />
        </Tabs>

        {/* Sales Tab */}
        <TabPanel value={activeTab} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12} lg={8}>
              <Typography variant="h6" gutterBottom>
                Продажби по дни
              </Typography>
              {user?.role === 'guest' ? (
                <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'grey.100', borderRadius: 2 }}>
                <Typography variant="h6" color="text.secondary">
                  Графиката е скрита за наблюдатели
                </Typography>
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <AreaChart data={salesData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="date" 
                    tickFormatter={(value) => new Date(value).toLocaleDateString('bg-BG')}
                  />
                  <YAxis />
                  <Tooltip 
                    labelFormatter={(value) => new Date(value).toLocaleDateString('bg-BG')}
                    formatter={(value, name) => [
                      name === 'sales' ? formatCurrency(value) : value,
                      name === 'sales' ? 'Продажби' : name === 'orders' ? 'Поръчки' : 'Печалба'
                    ]}
                  />
                  <Legend />
                  <Area 
                    type="monotone" 
                    dataKey="sales" 
                    stackId="1" 
                    stroke="#8884d8" 
                    fill="#8884d8" 
                    name="sales"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="profit" 
                    stackId="1" 
                    stroke="#82ca9d" 
                    fill="#82ca9d"
                    name="profit"
                  />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </Grid>

            <Grid item xs={12} lg={4}>
              <Typography variant="h6" gutterBottom>
                Поръчки по дни
              </Typography>
              {user?.role === 'guest' ? (
                <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'grey.100', borderRadius: 2 }}>
                <Typography variant="h6" color="text.secondary">
                  Графиката е скрита за наблюдатели
                </Typography>
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={salesData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="date"
                    tickFormatter={(value) => new Date(value).toLocaleDateString('bg-BG').split('.')[0]}
                  />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="orders" fill="#ffc658" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Grid>
          </Grid>
        </TabPanel>

        {/* Top Products Tab */}
        <TabPanel value={activeTab} index={1}>
          <Typography variant="h6" gutterBottom>
            Най-продавани продукти
          </Typography>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Позиция</TableCell>
                  <TableCell>Продукт</TableCell>
                  <TableCell align="right">Продажби (бр)</TableCell>
                  <TableCell align="right">Приходи</TableCell>
                  <TableCell align="right">Печалба</TableCell>
                  <TableCell align="right">Растеж</TableCell>
                  <TableCell>Статус</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {topProducts.map((product, index) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <Chip 
                        label={`#${index + 1}`} 
                        color={index === 0 ? 'success' : index === 1 ? 'info' : 'default'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell fontWeight="medium">{product.name}</TableCell>
                    <TableCell align="right">{product.sales}</TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {user?.role === 'guest' ? '***' : formatCurrency(product.revenue)}
                      </Typography>
                      {user?.role !== 'guest' && (
                        <Typography variant="caption" color="textSecondary">
                          ({formatCurrency(product.revenue * EUR_RATE, 'EUR')})
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">{user?.role === 'guest' ? '***' : formatCurrency(product.profit)}</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={formatPercent(product.growth)}
                        color={product.growth > 0 ? 'success' : 'error'}
                        size="small"
                        icon={product.growth > 0 ? <TrendingUpIcon /> : <TrendingDownIcon />}
                      />
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={product.growth > 15 ? 'Хит' : product.growth > 0 ? 'Добър' : 'Слаб'}
                        color={product.growth > 15 ? 'success' : product.growth > 0 ? 'info' : 'warning'}
                        size="small"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* Stores Tab */}
        <TabPanel value={activeTab} index={2}>
          <Typography variant="h6" gutterBottom>
            Ефективност по магазини
          </Typography>
          {storesError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {storesError}
            </Alert>
          )}
          {storesLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : storeMetrics.length ? (
            <>
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={6} md={3}>
                  <Card>
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">Общо магазини</Typography>
                      <Typography variant="h4" fontWeight="bold">{storeTotals.stores}</Typography>
                      {storeTotals.inactive > 0 && (
                        <Typography variant="caption" color="error.main">
                          {storeTotals.inactive} временно неактивни
                        </Typography>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Card>
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">Общо артикули</Typography>
                      <Typography variant="h4" fontWeight="bold">{storeTotals.products}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {storeTotals.totalQuantity} бр. количества
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Card>
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">Ниска наличност</Typography>
                      <Typography variant="h4" fontWeight="bold" color="warning.main">
                        {storeTotals.low}
                      </Typography>
                      <Typography variant="caption" color="warning.main">
                        нужда от пренасочване
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Card>
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">Критично изчерпани</Typography>
                      <Typography variant="h4" fontWeight="bold" color="error.main">
                        {storeTotals.critical}
                      </Typography>
                      <Typography variant="caption" color="error.main">
                        нужда от спешно зареждане
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell width="60px">#</TableCell>
                      <TableCell>Магазин</TableCell>
                      <TableCell>Град</TableCell>
                      <TableCell>Статус</TableCell>
                      <TableCell align="right">Продукти</TableCell>
                      <TableCell align="right">Общо количества</TableCell>
                      <TableCell align="right">Ниска наличност</TableCell>
                      <TableCell align="right">Критични</TableCell>
                      <TableCell>Мениджър</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {storeMetrics.map((store, index) => (
                      <TableRow key={store._id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{store.name}</Typography>
                          {store.address && (
                            <Typography variant="caption" color="text.secondary">{store.address}</Typography>
                          )}
                        </TableCell>
                        <TableCell>{store.city}</TableCell>
                        <TableCell>
                          {store.status === 'inactive' ? (
                            <Chip label="Неактивен" color="default" size="small" />
                          ) : (
                            <Chip label="Активен" color="success" size="small" />
                          )}
                        </TableCell>
                        <TableCell align="right">{store.totalProducts}</TableCell>
                        <TableCell align="right">{store.totalQuantity}</TableCell>
                        <TableCell align="right">
                          <Chip label={store.lowStock} color="warning" size="small" />
                        </TableCell>
                        <TableCell align="right">
                          <Chip label={store.criticalStock} color="error" size="small" />
                        </TableCell>
                        <TableCell>{store.managerName}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          ) : (
            <Alert severity="info">
              Няма достъпни магазини или инвентар за показване.
            </Alert>
          )}
        </TabPanel>

        {/* Inventory Tab */}
        <TabPanel value={activeTab} index={3}>
          <Typography variant="h6" gutterBottom>
            Състояние на наличностите
          </Typography>
          {inventoryError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {inventoryError}
            </Alert>
          )}
          <Grid container spacing={3}>
            <Grid item xs={12} md={8}>
              {inventoryLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                  <CircularProgress />
                </Box>
              ) : inventoryData.length ? (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Категория</TableCell>
                        <TableCell align="right">В наличност</TableCell>
                        <TableCell align="right">Малко количество</TableCell>
                        <TableCell align="right">Изчерпани</TableCell>
                        <TableCell>Статус</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {inventoryData.map((item) => (
                        <TableRow key={item.category}>
                          <TableCell>{item.category}</TableCell>
                          <TableCell align="right">{item.inStock}</TableCell>
                          <TableCell align="right">
                            <Chip 
                              label={item.lowStock} 
                              color="warning" 
                              size="small"
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Chip 
                              label={item.outOfStock} 
                              color="error" 
                              size="small"
                            />
                          </TableCell>
                          <TableCell>
                            {item.outOfStock > 0 ? (
                              <Chip label="Критично" color="error" size="small" />
                            ) : item.lowStock > 0 ? (
                              <Chip label="Внимание" color="warning" size="small" />
                            ) : (
                              <Chip label="Добро" color="success" size="small" />
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Alert severity="info">
                  Няма налични данни за избрания магазин/период.
                </Alert>
              )}
            </Grid>

            <Grid item xs={12} md={4}>
              <Typography variant="subtitle1" gutterBottom>
                Разпределение по статус
              </Typography>
              {inventoryLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
                  <CircularProgress size={32} />
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'В наличност', value: inventoryTotals.inStock },
                        { name: 'Малко количество', value: inventoryTotals.lowStock },
                        { name: 'Изчерпани', value: inventoryTotals.outOfStock }
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${Number((percent * 100) || 0).toFixed(0)}%`}
                    >
                      {['inStock', 'lowStock', 'outOfStock'].map((statusKey, index) => (
                        <Cell key={`inventory-pie-${statusKey}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Grid>
          </Grid>

          {inventoryProducts.length > 0 && (
            <Box sx={{ mt: 4 }}>
              <Typography variant="subtitle1" gutterBottom>
                Реални продукти ({inventoryProducts.length})
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell width="60px">#</TableCell>
                      <TableCell>Продукт</TableCell>
                      <TableCell>SKU</TableCell>
                      <TableCell>Категория</TableCell>
                      <TableCell align="right">Общо количество</TableCell>
                      <TableCell align="right">Минимален праг</TableCell>
                      <TableCell>Статус</TableCell>
                      <TableCell>Разпределение по магазини</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {displayedInventoryProducts.map((product, idx) => {
                      const rowNumber = inventoryPage * inventoryRowsPerPage + idx + 1;
                      return (
                      <TableRow key={product._id}>
                        <TableCell>{rowNumber}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{product.name}</Typography>
                          {product.brand && (
                            <Typography variant="caption" color="text.secondary">{product.brand}</Typography>
                          )}
                        </TableCell>
                        <TableCell>{product.sku || '—'}</TableCell>
                        <TableCell>{product.category}</TableCell>
                        <TableCell align="right">{product.totalStock}</TableCell>
                        <TableCell align="right">{product.minStock}</TableCell>
                        <TableCell>
                          {product.status === 'out' ? (
                            <Chip label="Изчерпан" color="error" size="small" />
                          ) : product.status === 'low' ? (
                            <Chip label="Ниска наличност" color="warning" size="small" />
                          ) : (
                            <Chip label="ОК" color="success" size="small" />
                          )}
                        </TableCell>
                        <TableCell>
                          {product.stores.length ? (
                            <Typography variant="body2" color="text.secondary">
                              {product.stores.map((entry) => `${entry.storeName}: ${entry.quantity}`).join(' | ')}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">Няма данни</Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={inventoryProducts.length}
                page={inventoryPage}
                onPageChange={handleInventoryPageChange}
                rowsPerPage={inventoryRowsPerPage}
                onRowsPerPageChange={handleInventoryRowsPerPageChange}
                rowsPerPageOptions={[25, 50, 100]}
                labelRowsPerPage="Редове на страница"
              />
            </Box>
          )}
        </TabPanel>

        {/* Customers Tab */}
        <TabPanel value={activeTab} index={4}>
          <Typography variant="h6" gutterBottom>
            Анализ на клиентите
          </Typography>
          <Grid container spacing={3}>
            {customerData.map((segment) => (
              <Grid item xs={12} sm={6} md={3} key={segment.segment}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {segment.segment}
                    </Typography>
                    <Typography variant="h4" fontWeight="bold" color="primary">
                      {segment.count}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      Общо клиенти
                    </Typography>
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="body2">
                        Приходи: {formatCurrency(segment.revenue)}
                      </Typography>
                      <Typography variant="body2">
                        Средна поръчка: {formatCurrency(segment.avgOrder)}
                      </Typography>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>

        {/* Analytics Tab */}
        <TabPanel value={activeTab} index={5}>
          <Alert severity="success" sx={{ mb: 3 }}>
            <Typography variant="h6">Ключови инсайти за този период:</Typography>
            <ul>
              <li>Продажбите са нараснали с 12.5% спрямо миналия период</li>
              <li>LED лампите са най-печелившата категория с 30% марж</li>
              <li>5 продукта са с критично ниски наличности</li>
              <li>VIP клиентите генерират 38% от общите приходи</li>
              <li>Най-добра седмица: 6-12 януари с 22,100 лв продажби</li>
            </ul>
          </Alert>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Тенденции в продажбите
                </Typography>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={salesData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(value) => new Date(value).toLocaleDateString('bg-BG')}
                    />
                    <YAxis />
                    <Tooltip />
                    <Line 
                      type="monotone" 
                      dataKey="sales" 
                      stroke="#8884d8" 
                      strokeWidth={3}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>

            <Grid item xs={12} md={6}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Препоръки за подобрение
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    📈 Увеличете рекламите за LED лампи - висока печалбност
                  </Alert>
                  <Alert severity="info" sx={{ mb: 2 }}>
                    📦 Възстановете наличностите на 5 критични продукта
                  </Alert>
                  <Alert severity="success">
                    💎 Фокусирайте се върху VIP клиентите - най-висока стойност
                  </Alert>
                </Box>
              </Paper>
            </Grid>
          </Grid>
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default Reports;