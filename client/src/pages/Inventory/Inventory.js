import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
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
  TableFooter,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Grid,
  Card,
  CardContent,
  Chip,
  IconButton,
  Alert,
  Snackbar,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  Avatar,
  Autocomplete,
  Tooltip,
  CircularProgress,
  Divider
} from '@mui/material';
import { toast, Toaster } from 'react-hot-toast';
import {
  Inventory as InventoryIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  SwapHoriz as TransferIcon,
  Store as StoreIcon,
  Warning as WarningIcon,
  Print as PrintIcon,
  CheckCircle,
  Cancel,
  Pending,
  LocalShipping,
  Assignment,
  Search as SearchIcon,
  Info as InfoIcon,
  Edit as EditIcon,
  Email as EmailIcon,
  Send as SendIcon
} from '@mui/icons-material';
import api, { transfersAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { MEASURE_UNITS, normalizeUnit } from '../../constants/measureUnits';
import { useTheme as useAppTheme } from '../../context/ThemeContext';

const BGN_TO_EUR_RATE = 1 / 1.95583;
const VAT_PERCENT = 20;
const VAT_RATE = VAT_PERCENT / 100;
const formatBGNCurrency = (value = 0) => new Intl.NumberFormat('bg-BG', {
  style: 'currency',
  currency: 'BGN',
  minimumFractionDigits: 2
}).format(Number(value) || 0);

const formatTwoDecimals = (value = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(2) : '0.00';
};

const PRODUCT_IMAGE_PLACEHOLDER = 'https://via.placeholder.com/64x64?text=No+Img';

const safeTimestamp = (value) => {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString('bg-BG');
};

const createEmptyInventoryItem = () => ({
  product: null,
  quantity: 0,
  minStock: 1,
  currentQuantity: 0,
  unit: 'бр.',
  unitPrice: 0,
  reason: ''
});

const createEmptyTransferItem = () => ({
  id: `transfer-item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  product: '',
  productId: '',
  productName: '',
  quantity: 1,
  unit: 'бр.',
  unitPrice: 0,
  reason: '',
  productDetails: null
});

const createEmptyTransferForm = () => ({
  fromStore: '',
  toStore: '',
  type: 'transfer',
  items: [createEmptyTransferItem()],
  notes: ''
});

const createTransferEmailDialogState = () => ({
  open: false,
  transfer: null,
  recipients: '',
  message: '',
  sending: false
});

const orderInventoryByNewest = (list = []) => (
  [...list].sort((a, b) => (
    new Date(b?.updatedAt || b?.createdAt || 0) - new Date(a?.updatedAt || a?.createdAt || 0)
  ))
);

const orderTransfersByNewest = (list = []) => (
  [...list].sort((a, b) => new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0))
);

const getProductLabel = (product) => {
  if (!product) {
    return 'Продукт';
  }
  if (typeof product === 'string') {
    return product;
  }
  return product.name || product.model || product.sku || 'Продукт';
};

const getProductImageSrc = (product) => {
  if (!product || typeof product !== 'object') {
    return PRODUCT_IMAGE_PLACEHOLDER;
  }
  return product.imageUrl || product.image || product.photo || PRODUCT_IMAGE_PLACEHOLDER;
};

const resolveInventoryEntryPrice = (entry) => {
  if (!entry) {
    return 0;
  }
  const candidates = [
    entry.unitPrice,
    entry.price,
    entry.price?.wholesale,
    entry.price?.retail,
    entry.price?.purchase,
    entry.product?.unitPrice,
    entry.product?.sellPrice,
    entry.product?.price?.wholesale,
    entry.product?.price?.retail,
    entry.product?.price?.purchase
  ];
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null) {
      continue;
    }
    const numeric = Number(candidate);
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }
  return 0;
};

const headingOptions = [
  { text: 'Наличности', icon: InventoryIcon },
  { text: 'Трансфери', icon: TransferIcon },
  { text: 'Магазини', icon: StoreIcon }
];

const Inventory = ({ initialTab = 0 }) => {
  const { isAdmin, loading: authLoading } = useAuth();
  const { theme, darkMode } = useAppTheme();
  const palette = useMemo(() => {
    const muiPalette = theme?.palette || {};
    const borderFallback = muiPalette.divider || (darkMode ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)');
    const paperFallback = muiPalette.background?.paper || (darkMode ? '#1e1e1e' : '#ffffff');
    const textPrimaryFallback = muiPalette.text?.primary || (darkMode ? '#ffffff' : '#212121');
    const textSecondaryFallback = muiPalette.text?.secondary || (darkMode ? '#b3b3b3' : '#757575');
    const accentFallback = muiPalette.primary?.main || '#1976d2';
    return {
      border: borderFallback,
      paper: paperFallback,
      text: textPrimaryFallback,
      textMuted: textSecondaryFallback,
      accent: accentFallback
    };
  }, [theme, darkMode]);
  const currentYear = new Date().getFullYear();

  const [tabValue, setTabValue] = useState(() => (
    typeof initialTab === 'number' ? initialTab : 0
  ));
  const [stores, setStores] = useState([]);
  const [selectedStore, setSelectedStore] = useState('');
  const [products, setProducts] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [inventorySearchTerm, setInventorySearchTerm] = useState('');
  const [transferSearchTerm, setTransferSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [availableYears, setAvailableYears] = useState([currentYear]);
  const [transfers, setTransfers] = useState([]);
  const [transferForm, setTransferForm] = useState(() => createEmptyTransferForm());
  const [editingTransferId, setEditingTransferId] = useState(null);
  const [editingTransferMeta, setEditingTransferMeta] = useState(null);
  const [transferSourceInventory, setTransferSourceInventory] = useState([]);
  const [transferSourceInventoryLoading, setTransferSourceInventoryLoading] = useState(false);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [storeDialogOpen, setStoreDialogOpen] = useState(false);
  const [inventoryDialogOpen, setInventoryDialogOpen] = useState(false);
  const [loadingTransferId, setLoadingTransferId] = useState(null);
  const [transferDetailsDialogOpen, setTransferDetailsDialogOpen] = useState(false);
  const [selectedTransferDetails, setSelectedTransferDetails] = useState(null);
  const [transferEmailDialog, setTransferEmailDialog] = useState(() => createTransferEmailDialogState());
  const transferItemsContainerRef = useRef(null);
  const transferProductInputRefs = useRef(new Map());
  const pendingTransferProductFocusRef = useRef(null);
  const registerTransferProductInput = useCallback((itemId, node) => {
    if (!itemId) {
      return;
    }
    if (node) {
      transferProductInputRefs.current.set(itemId, node);
      if (pendingTransferProductFocusRef.current === itemId) {
        node.focus();
        pendingTransferProductFocusRef.current = null;
      }
    } else {
      transferProductInputRefs.current.delete(itemId);
    }
  }, []);
  const focusTransferProductInput = useCallback((itemId) => {
    if (!itemId) {
      return;
    }
    const node = transferProductInputRefs.current.get(itemId);
    if (node && typeof node.focus === 'function') {
      node.focus();
    } else {
      pendingTransferProductFocusRef.current = itemId;
    }
  }, []);
  const releaseTransferProductInput = useCallback((itemId) => {
    if (!itemId) {
      return;
    }
    transferProductInputRefs.current.delete(itemId);
    if (pendingTransferProductFocusRef.current === itemId) {
      pendingTransferProductFocusRef.current = null;
    }
  }, []);
  const currentTransferItems = Array.isArray(transferForm.items) ? transferForm.items : [];
  const transferItemsCount = currentTransferItems.length;
  const isEditingTransfer = Boolean(editingTransferId);

  const defaultWarehouseStoreId = useMemo(() => {
    if (!Array.isArray(stores)) {
      return '';
    }
    const warehouseStore = stores.find((store) => store?.type === 'warehouse' && store?._id);
    if (warehouseStore) {
      return warehouseStore._id;
    }
    const nameMatch = stores.find((store) => typeof store?.name === 'string' && /склад/i.test(store.name));
    return nameMatch?._id || '';
  }, [stores]);

  const autoFromStoreId = useMemo(() => {
    if (selectedStore) {
      return selectedStore;
    }
    return defaultWarehouseStoreId || '';
  }, [selectedStore, defaultWarehouseStoreId]);

  const resetTransferDraft = useCallback(() => {
    setTransferForm(() => {
      const baseForm = createEmptyTransferForm();
      return autoFromStoreId ? { ...baseForm, fromStore: autoFromStoreId } : baseForm;
    });
    setInventoryItem(createEmptyInventoryItem());
    setEditingTransferId(null);
    setEditingTransferMeta(null);
  }, [autoFromStoreId]);

  const [storeForm, setStoreForm] = useState({
    name: '',
    address: '',
    city: '',
    phone: '',
    manager: ''
  });

  const [inventoryItem, setInventoryItem] = useState(() => createEmptyInventoryItem());
  const [storeInventoryDialogOpen, setStoreInventoryDialogOpen] = useState(false);
  const [storeInventoryLoading, setStoreInventoryLoading] = useState(false);
  const [storeInventoryItems, setStoreInventoryItems] = useState([]);
  const [storeInventoryMeta, setStoreInventoryMeta] = useState(null);
  const [storeInventoryStore, setStoreInventoryStore] = useState(null);
  const [selectedInventoryEntry, setSelectedInventoryEntry] = useState(null);
  const [inventoryDeleteId, setInventoryDeleteId] = useState(null);
  const [inventoryDetailProduct, setInventoryDetailProduct] = useState(null);
  const [inventoryDetailLoading, setInventoryDetailLoading] = useState(false);

  const [alert, setAlert] = useState({ open: false, message: '', severity: 'success' });
  const prevInitialTabRef = useRef(initialTab);

  const searchFieldStyle = useMemo(() => ({
    width: '320px',
    padding: '12px 16px',
    borderRadius: 999,
    border: `1px solid ${palette.border}`,
    backgroundColor: palette.paper,
    color: palette.text,
    fontSize: '0.95rem',
    transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
    '&:focus': {
      outline: 'none',
      borderColor: palette.accent,
      boxShadow: `0 0 0 3px ${darkMode ? 'rgba(144,202,249,0.16)' : 'rgba(25,118,210,0.15)'}`
    },
    '&::placeholder': {
      color: palette.textMuted,
      opacity: 1
    }
  }), [palette, darkMode]);

  useEffect(() => {
    if (typeof initialTab === 'number' && initialTab !== prevInitialTabRef.current) {
      setTabValue(initialTab);
      prevInitialTabRef.current = initialTab;
    }
  }, [initialTab]);

  const renderStoreValue = useCallback((selectedValue) => {
    if (!selectedValue) {
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <StoreIcon fontSize="small" sx={{ color: palette.textMuted }} />
          <Typography variant="body2" sx={{ color: palette.textMuted }}>
            Избери магазин
          </Typography>
        </Box>
      );
    }

    const store = Array.isArray(stores)
      ? stores.find((entry) => entry && (entry._id === selectedValue || entry.id === selectedValue))
      : null;

    if (!store) {
      return 'Избери магазин';
    }

    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <StoreIcon fontSize="small" sx={{ color: palette.accent }} />
        <Box>
          <Typography variant="body2" sx={{ color: palette.text }}>
            {store.name}
          </Typography>
          {store.city ? (
            <Typography variant="caption" sx={{ color: palette.textMuted }}>
              {store.city}
            </Typography>
          ) : null}
        </Box>
      </Box>
    );
  }, [stores, palette]);

  const headingConfig = headingOptions[tabValue] || headingOptions[0];
  const ActiveHeadingIcon = headingConfig?.icon || InventoryIcon;
  const headingText = headingConfig?.text || 'Наличности';

  const getProductDetails = useCallback((candidate) => {
    if (!candidate) {
      return null;
    }

    if (typeof candidate === 'object') {
      return candidate;
    }

    const matchById = (collection) => {
      if (!Array.isArray(collection)) {
        return null;
      }
      return collection.find((entry) => {
        if (!entry) {
          return false;
        }
        const entryProduct = entry.product || entry.productId || entry;
        const entryId = entryProduct?._id || entryProduct?.id || entryProduct;
        return entryId === candidate;
      }) || null;
    };

    const productMatch = Array.isArray(products)
      ? products.find((product) => product && (product._id === candidate || product.id === candidate))
      : null;
    if (productMatch) {
      return productMatch;
    }

    const inventoryMatch = matchById(inventory);
    if (inventoryMatch?.product) {
      return inventoryMatch.product;
    }

    const transferMatch = matchById(transferSourceInventory);
    if (transferMatch?.product) {
      return transferMatch.product;
    }

    return null;
  }, [inventory, products, transferSourceInventory]);

  const getSourceProductEntry = useCallback((productCandidate) => {
    if (!productCandidate || !Array.isArray(transferSourceInventory)) {
      return null;
    }

    const candidateId = typeof productCandidate === 'object'
      ? (productCandidate._id || productCandidate.id)
      : productCandidate;

    if (!candidateId) {
      return null;
    }

    return transferSourceInventory.find((entry) => {
      const entryProduct = entry?.product || entry?.productId || entry;
      const entryId = entryProduct?._id || entryProduct?.id || entryProduct;
      return entryId === candidateId;
    }) || null;
  }, [transferSourceInventory]);

  const getSourceProductQuantity = useCallback((productCandidate) => {
    const entry = getSourceProductEntry(productCandidate);
    return Number(entry?.quantity ?? 0);
  }, [getSourceProductEntry]);

  const resolveUnitPrice = useCallback((product, entry) => {
    const asNumber = (value) => {
      if (value === undefined || value === null || value === '') {
        return null;
      }
      const numeric = Number(value);
      return Number.isFinite(numeric) ? numeric : null;
    };

    const normalizedProduct = typeof product === 'object' && product ? product : null;
    const entryProduct = entry && typeof entry.product === 'object' ? entry.product : null;

    const candidateValues = [
      entry?.unitPrice,
      entry?.price,
      entry?.price?.wholesale,
      entry?.price?.retail,
      entry?.price?.purchase,
      entry?.sellPrice,
      entry?.costPrice,
      entryProduct?.unitPrice,
      entryProduct?.sellPrice,
      entryProduct?.costPrice,
      typeof entryProduct?.price === 'number' ? entryProduct.price : null,
      entryProduct?.price?.wholesale,
      entryProduct?.price?.retail,
      entryProduct?.price?.purchase,
      normalizedProduct?.unitPrice,
      normalizedProduct?.sellPrice,
      normalizedProduct?.costPrice,
      typeof normalizedProduct?.price === 'number' ? normalizedProduct.price : null,
      normalizedProduct?.price?.wholesale,
      normalizedProduct?.price?.retail,
      normalizedProduct?.price?.purchase,
      typeof product === 'number' ? product : null
    ];

    for (const value of candidateValues) {
      const numeric = asNumber(value);
      if (numeric !== null) {
        return numeric;
      }
    }

    return 0;
  }, []);

  const resolveTransferItemUnitPrice = useCallback((item) => {
    if (!item) {
      return 0;
    }
    if (typeof item.unitPrice === 'number' && !Number.isNaN(item.unitPrice)) {
      return item.unitPrice;
    }
    const productCandidate = item.product || item.productId || null;
    const resolvedProduct = getProductDetails(productCandidate);
    const sourceEntry = getSourceProductEntry(productCandidate);
    if (sourceEntry && !resolvedProduct) {
      const entryPrice = resolveInventoryEntryPrice(sourceEntry);
      if (entryPrice) {
        return entryPrice;
      }
    }
    return resolveUnitPrice(resolvedProduct || productCandidate, sourceEntry);
  }, [getProductDetails, getSourceProductEntry, resolveUnitPrice]);

  const transferProductOptions = useMemo(() => {
    if (!transferForm.fromStore || !Array.isArray(transferSourceInventory)) {
      return [];
    }

    const seenIds = new Set();

    return transferSourceInventory.reduce((acc, entry) => {
      if (!entry) {
        return acc;
      }

      const productObject = (typeof entry.product === 'object' && entry.product)
        || (typeof entry.productDetails === 'object' && entry.productDetails)
        || null;

      const fallbackId = productObject?._id
        || productObject?.id
        || (typeof entry.product === 'string' ? entry.product : null)
        || entry.productId
        || entry._id
        || null;

      const fallbackName = entry.productName
        || entry.name
        || getProductLabel(entry.product)
        || 'Продукт';

      const option = productObject || {
        _id: fallbackId,
        id: fallbackId,
        name: fallbackName,
        sku: entry.productSku || entry.sku,
        unitPrice: entry.unitPrice || entry.price || 0,
        unit: entry.unit || entry.measureUnit || 'бр.'
      };

      const optionId = option?._id || option?.id;
      if (optionId) {
        if (seenIds.has(optionId)) {
          return acc;
        }
        seenIds.add(optionId);
      }

      acc.push(option);
      return acc;
    }, []);
  }, [transferForm.fromStore, transferSourceInventory]);

  const transferTotals = useMemo(() => {
    const items = Array.isArray(transferForm.items) ? transferForm.items : [];
    const rows = items.length;
    const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    const grossTotal = items.reduce((sum, item) => {
      const unitPrice = resolveTransferItemUnitPrice(item);
      return sum + unitPrice * (Number(item.quantity) || 0);
    }, 0);
    const subtotal = VAT_RATE > 0 ? grossTotal / (1 + VAT_RATE) : grossTotal;
    const vat = grossTotal - subtotal;
    const totalWithVat = grossTotal;
    return {
      rows,
      totalQuantity,
      grossTotal,
      subtotal,
      vat,
      totalWithVat
    };
  }, [resolveTransferItemUnitPrice, transferForm.items]);

  const transferEmailSummary = useMemo(() => {
    const transfer = transferEmailDialog.transfer;
    if (!transfer || !Array.isArray(transfer.items)) {
      return { totalValue: 0, itemsCount: 0 };
    }
    const totalValue = transfer.items.reduce((sum, item) => {
      const price = resolveTransferItemUnitPrice(item);
      return sum + price * (Number(item.quantity) || 0);
    }, 0);
    return {
      totalValue,
      itemsCount: transfer.items.length
    };
  }, [resolveTransferItemUnitPrice, transferEmailDialog.transfer]);

  const showAlert = useCallback((message, severity = 'success') => {
    if (severity === 'error') {
      toast.error(message);
    } else {
      toast.success(message);
    }
    setAlert({ open: true, message, severity });
    setTimeout(() => setAlert(prev => ({ ...prev, open: false })), 3000);
  }, [setAlert]);

  const fetchStores = useCallback(async () => {
    try {
      const response = await api.get('/api/v1/stores');
      if (response.data.success) {
        const storesArray = response.data.data.stores || [];
        setStores(storesArray);
        // Null check for storesArray[0]
        if (storesArray.length > 0 && !selectedStore && storesArray[0] && storesArray[0]._id) {
          setSelectedStore(storesArray[0]._id);
        }
      }
    } catch (error) {
      showAlert('Грешка при зареждане на магазини', 'error');
    }
  }, [selectedStore]);

  const fetchProducts = useCallback(async () => {
    const normalizeProductsPayload = (payload) => {
      if (!payload) {
        return [];
      }
      if (Array.isArray(payload.data?.products)) {
        return payload.data.products;
      }
      if (Array.isArray(payload.data)) {
        return payload.data;
      }
      if (Array.isArray(payload.products)) {
        return payload.products;
      }
      if (Array.isArray(payload)) {
        return payload;
      }
      return [];
    };

    try {
      const perPage = 200;
      let currentPage = 1;
      let totalPages = 1;
      const aggregated = [];

      while (currentPage <= totalPages) {
        const response = await api.get('/api/v1/products', {
          params: {
            page: currentPage,
            limit: perPage,
            isActive: 'all'
          }
        });

        if (response.data?.success) {
          const pageData = normalizeProductsPayload(response.data);
          aggregated.push(...pageData);
          totalPages = response.data?.pagination?.totalPages || 1;
          currentPage += 1;
          if (pageData.length < perPage) {
            break;
          }
        } else {
          break;
        }
      }

      setProducts(aggregated);
    } catch (error) {
      console.error('Fetch products error:', error);
      showAlert('Грешка при зареждане на продукти', 'error');
    }
  }, []);

  const fetchInventory = useCallback(async (storeId) => {
    try {
      const response = await api.get(`/api/v1/inventory/${storeId || selectedStore}`);
      if (response.data.success) {
        const inventoryData = response.data.data || [];
        setInventory(orderInventoryByNewest(inventoryData));
      }
    } catch (error) {
      showAlert('Грешка при зареждане на наличности', 'error');
    }
  }, [orderInventoryByNewest, selectedStore]);

  const fetchTransferSourceInventory = useCallback(async (storeId) => {
    if (!storeId) {
      setTransferSourceInventory([]);
      return;
    }

    setTransferSourceInventoryLoading(true);
    try {
      const response = await api.get(`/api/v1/inventory/${storeId}`);
      if (response.data.success) {
        const storeInventoryData = response.data.data || [];
        setTransferSourceInventory(orderInventoryByNewest(storeInventoryData));
      } else {
        setTransferSourceInventory([]);
      }
    } catch (error) {
      showAlert('Грешка при зареждане на наличностите на магазина източник', 'error');
      setTransferSourceInventory([]);
    } finally {
      setTransferSourceInventoryLoading(false);
    }
  }, [orderInventoryByNewest]);

  const fetchTransfers = useCallback(async (year = null) => {
    try {
      const url = year ? `/api/v1/transfers?year=${year}` : '/api/v1/transfers';
      const response = await api.get(url);
      if (response.data.success) {
        const transfersData = response.data.data.transfers || [];
        setTransfers(orderTransfersByNewest(transfersData));
        
        // Извличане на наличните години
        const years = [...new Set(transfersData.map(t => new Date(t.createdAt).getFullYear()))];
        years.sort((a, b) => b - a); // Сортиране в низходящ ред
        setAvailableYears(years);
      }
    } catch (error) {
      showAlert('Грешка при зареждане на трансфери', 'error');
    }
  }, [orderTransfersByNewest]);

  const handleViewStoreInventory = async (store) => {
    if (!store || !store._id) {
      return;
    }

    setStoreInventoryStore(store);
    setStoreInventoryDialogOpen(true);
    setStoreInventoryLoading(true);

    try {
      const response = await api.get(`/api/v1/inventory/${store._id}`);
      if (response.data.success) {
        const storeInventoryData = response.data.data || [];
        setStoreInventoryItems(orderInventoryByNewest(storeInventoryData));
        setStoreInventoryMeta(response.data.meta || null);
      } else {
        setStoreInventoryItems([]);
        setStoreInventoryMeta(null);
        showAlert(response.data.message || 'Грешка при зареждане на наличности за магазина', 'error');
      }
    } catch (error) {
      console.error('Store inventory fetch error:', error);
      setStoreInventoryItems([]);
      setStoreInventoryMeta(null);
      showAlert('Грешка при зареждане на наличности за магазина', 'error');
    } finally {
      setStoreInventoryLoading(false);
    }
  };

  const filteredInventory = useMemo(() => {
    if (!Array.isArray(inventory)) return [];
    const term = inventorySearchTerm.trim().toLowerCase();
    if (!term) return inventory;
    return inventory.filter((item) => {
      if (!item) return false;
      const fields = [
        item.product?.name,
        item.product?.sku,
        item.product?.model,
        item.product?.category,
        item.product?.barcode,
        item.quantity,
        item.minStock
      ];
      return fields
        .filter((field) => field !== null && field !== undefined)
        .some((field) => field.toString().toLowerCase().includes(term));
    });
  }, [inventory, inventorySearchTerm]);

  const filteredTransfers = useMemo(() => {
    if (!Array.isArray(transfers)) return [];
    const term = transferSearchTerm.trim().toLowerCase();
    if (!term) return transfers;
    return transfers.filter((transfer) => {
      if (!transfer) return false;
      const itemNames = transfer.items?.map((item) => item.product?.name || '').join(' ');
      const fields = [
        transfer.transferNumber,
        transfer.type,
        transfer.status,
        transfer.notes,
        transfer.fromStore?.name,
        transfer.toStore?.name,
        transfer.createdAt,
        itemNames
      ];
      return fields
        .filter((field) => field)
        .some((field) => field.toString().toLowerCase().includes(term));
    });
  }, [transfers, transferSearchTerm]);

  const handleCloseStoreInventoryDialog = () => {
    setStoreInventoryDialogOpen(false);
    setStoreInventoryLoading(false);
    setStoreInventoryItems([]);
    setStoreInventoryMeta(null);
    setStoreInventoryStore(null);
  };

  // Load initial data
  React.useEffect(() => {
    fetchStores();
    fetchProducts();
  }, [fetchStores, fetchProducts]);
  
  // Separate effect for transfers with year dependency
  React.useEffect(() => {
    fetchTransfers(selectedYear);
  }, [fetchTransfers, selectedYear]);

  // Load inventory when store changes
  React.useEffect(() => {
    if (selectedStore) {
      fetchInventory(selectedStore);
      setSelectedInventoryEntry(null);
    }
  }, [selectedStore, fetchInventory]);

  React.useEffect(() => {
    fetchTransferSourceInventory(transferForm.fromStore);
  }, [transferForm.fromStore, fetchTransferSourceInventory]);

  useEffect(() => {
    if (!transferDialogOpen) {
      return;
    }

    if (transferItemsCount === 0) {
      setTransferForm((prev) => ({
        ...prev,
        items: [createEmptyTransferItem()]
      }));
    }
  }, [transferDialogOpen, transferItemsCount]);

    useEffect(() => {
      if (!autoFromStoreId) {
        return;
      }
      setTransferForm((prev) => {
        if (prev.fromStore) {
          return prev;
        }
        return { ...prev, fromStore: autoFromStoreId };
      });
    }, [autoFromStoreId]);

  useEffect(() => {
    if (!transferItemsContainerRef.current) {
      return;
    }

    if (transferItemsCount === 0) {
      transferItemsContainerRef.current.scrollTop = 0;
      return;
    }

    transferItemsContainerRef.current.scrollTop = transferItemsContainerRef.current.scrollHeight;
  }, [transferItemsCount]);

  useEffect(() => {
    if (!transferDialogOpen) {
      resetTransferDraft();
    }
  }, [transferDialogOpen, resetTransferDraft]);

  useEffect(() => {
    if (!transferDialogOpen) {
      transferProductInputRefs.current.clear();
      pendingTransferProductFocusRef.current = null;
    }
  }, [transferDialogOpen]);

  const handleCreateStore = async () => {
    try {
      const response = await api.post('/api/v1/stores', storeForm);
      if (response.data.success) {
        showAlert('Магазинът е създаден успешно');
        setStoreDialogOpen(false);
        setStoreForm({ name: '', address: '', city: '', phone: '', manager: '' });
        fetchStores();
      }
    } catch (error) {
      showAlert('Грешка при създаване на магазин', 'error');
    }
  };

  const handleSaveTransfer = async () => {
    let transferData = null;
    const normalizedFromStoreId = transferForm.fromStore || autoFromStoreId || null;
    const isStoreToStoreTransfer = transferForm.type === 'transfer';
    const destinationStoreId = isStoreToStoreTransfer ? transferForm.toStore || null : null;
    const currentViewStoreId = selectedStore || null;
    const previousMeta = editingTransferMeta;
    
    try {
      if (isEditingTransfer && !isAdmin) {
        showAlert('Само администратор може да редактира трансфери', 'error');
        return;
      }

      if (!normalizedFromStoreId) {
        showAlert('Изберете магазин източник за операцията', 'error');
        return;
      }

      if (currentTransferItems.length === 0) {
        showAlert('Добавете поне един артикул', 'error');
        return;
      }

      // Validation за transfer тип
      if (transferForm.type === 'transfer' && !transferForm.toStore) {
        showAlert('Изберете магазин получател за трансфер', 'error');
        return;
      }

      // Validation за количества
      for (const item of currentTransferItems) {
        if (item.quantity <= 0) {
          showAlert('Всички количества трябва да са по-големи от 0', 'error');
          return;
        }
      }

      // Подготвяне на данните за изпращане
      transferData = {
        fromStore: normalizedFromStoreId,
        toStore: ['writeoff', 'damaged', 'defective', 'lost'].includes(transferForm.type) ? undefined : transferForm.toStore,
        type: transferForm.type,
        items: currentTransferItems.map(item => ({
          product: item.product,
          productName: item.productName,
          quantity: parseInt(item.quantity),
          reason: item.reason || '',
          unitPrice: typeof item.unitPrice === 'number' && !Number.isNaN(item.unitPrice) ? item.unitPrice : 0,
          unit: normalizeUnit(item.unit || (typeof item.product === 'object' ? item.product.unitOfMeasure : undefined))
        })),
        notes: transferForm.notes
      };

      const response = isEditingTransfer
        ? await transfersAPI.update(editingTransferId, transferData)
        : await transfersAPI.create(transferData);
      if (response.data.success) {
        showAlert(isEditingTransfer ? 'Трансферът е обновен успешно' : 'Трансферът е създаден успешно');
        setTransferDialogOpen(false);
        resetTransferDraft();
        setEditingTransferId(null);
        setEditingTransferMeta(null);
        fetchTransfers(selectedYear);
        const refreshedStoreIds = new Set();

        if (normalizedFromStoreId) {
          await fetchTransferSourceInventory(normalizedFromStoreId);
          if (currentViewStoreId === normalizedFromStoreId) {
            await fetchInventory(normalizedFromStoreId);
            refreshedStoreIds.add(normalizedFromStoreId);
          }
        }

        if (isStoreToStoreTransfer && destinationStoreId && currentViewStoreId === destinationStoreId && !refreshedStoreIds.has(destinationStoreId)) {
          await fetchInventory(destinationStoreId);
          refreshedStoreIds.add(destinationStoreId);
        }

        const previousStoreIds = [
          previousMeta?.previousFromStore,
          previousMeta?.previousToStore
        ].filter(Boolean);

        for (const prevStoreId of previousStoreIds) {
          if (currentViewStoreId === prevStoreId && !refreshedStoreIds.has(prevStoreId)) {
            await fetchInventory(prevStoreId);
            refreshedStoreIds.add(prevStoreId);
          }
        }

        if (currentViewStoreId && !refreshedStoreIds.has(currentViewStoreId)) {
          await fetchInventory(currentViewStoreId);
        }
      }
    } catch (error) {
      console.error('Transfer creation error:', error);
      if (transferData) {
        console.error('Transfer data sent:', transferData);
      }
      const errorMessage = error.response?.data?.message || error.message || 'Грешка при създаване на трансфер';
      showAlert(errorMessage, 'error');
      
      // Показване на детайлната грешка ако е налична
      if (error.response?.data?.error) {
        console.error('Detailed error:', error.response.data.error);
      }
    }
  };

  const handleUpdateTransferStatus = async (transferId, status) => {
    try {
      console.log('Updating transfer status:', { transferId, status });
      
      // Validate inputs
      if (!transferId || !status) {
        showAlert('Невалидни данни за обновяване', 'error');
        return;
      }
      
      const response = await api.put(`/api/v1/transfers/${transferId}/status`, { status });
      console.log('Response:', response.data);
      
      if (response.data.success) {
        showAlert(`Трансферът е ${getStatusText(status)}`);
        // Refresh transfers list
        await fetchTransfers(selectedYear);
        // Refresh inventory if needed
        if (selectedStore) {
          fetchInventory(selectedStore);
        }
      } else {
        showAlert(response.data.message || 'Грешка при обновяване', 'error');
      }
    } catch (error) {
      console.error('Transfer status update error:', error);
      console.error('Error details:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      
      let errorMessage = 'Грешка при обновяване на трансфер';
      if (error.response?.status === 500) {
        errorMessage = 'Вътрешна грешка на сървъра. Моля, опитайте отново.';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      showAlert(errorMessage, 'error');
    }
  };

  const handleUpdateInventory = async () => {
    try {
      if (!inventoryItem.product) {
        showAlert('Изберете продукт', 'error');
        return;
      }

      const currentQuantity = Number(inventoryItem.currentQuantity ?? 0);
      const quantityToAdd = Number(inventoryItem.quantity ?? 0);
      const minStockValue = Number(inventoryItem.minStock ?? 1);

      if (!Number.isInteger(quantityToAdd) || quantityToAdd < 0) {
        showAlert('Добавените бройки трябва да са цяло, неотрицателно число', 'error');
        return;
      }

      if (!Number.isInteger(minStockValue) || minStockValue < 1) {
        showAlert('Минималното количество трябва да е поне 1', 'error');
        return;
      }

      const finalQuantity = currentQuantity + quantityToAdd;

      const response = await api.put(
        `/api/v1/inventory/${selectedStore}/${inventoryItem.product._id}`,
        {
          quantity: finalQuantity,
          minStock: minStockValue
        }
      );

      if (response.data.success) {
        showAlert('Наличността е обновена успешно');
        setInventoryDialogOpen(false);
        setInventoryItem(createEmptyInventoryItem());
        fetchInventory(selectedStore);
      }
    } catch (error) {
      showAlert('Грешка при обновяване на наличност', 'error');
    }
  };

  const handleInventoryProductSelect = useCallback((product) => {
    if (!product) {
      setInventoryItem(createEmptyInventoryItem());
      return;
    }

    const selectedId = product._id || product.id;
    const existingEntry = Array.isArray(inventory)
      ? inventory.find((item) => {
          if (!item) {
            return false;
          }
          const itemProductId = item.product?._id || item.product;
          return itemProductId && selectedId && itemProductId === selectedId;
        })
      : null;

    setInventoryItem((prev) => ({
      ...prev,
      product,
      currentQuantity: existingEntry?.quantity ?? 0,
      minStock: existingEntry?.minStock ?? (prev.minStock || 1),
      quantity: 0,
      unit: normalizeUnit(product.unitOfMeasure || prev.unit)
    }));
  }, [inventory]);

  const handleDeleteTransfer = async (transferId) => {
    if (!window.confirm('Сигурни ли сте, че искате да изтриете този трансфер?')) {
      return;
    }

    try {
      setLoadingTransferId(transferId);
      const response = await transfersAPI.delete(transferId);
      if (response.data?.success) {
        showAlert('Трансферът е изтрит успешно');
        await fetchTransfers(selectedYear);
      } else {
        const message = response.data?.message || 'Неуспешно изтриване на трансфер';
        showAlert(message, 'error');
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изтриване на трансфер';
      showAlert(message, 'error');
    } finally {
      setLoadingTransferId(null);
    }
  };

  const handleOpenTransferEmailDialog = useCallback((transfer) => {
    if (!transfer) {
      showAlert('Невалиден трансфер', 'error');
      return;
    }
    setTransferEmailDialog({
      open: true,
      transfer,
      recipients: '',
      message: '',
      sending: false
    });
  }, [showAlert]);

  const handleCloseTransferEmailDialog = useCallback(() => {
    setTransferEmailDialog(createTransferEmailDialogState());
  }, []);

  const handleSendTransferEmail = useCallback(async () => {
    if (!transferEmailDialog.transfer?._id) {
      showAlert('Невалиден трансфер', 'error');
      return;
    }

    const recipients = transferEmailDialog.recipients.trim();
    if (!recipients) {
      showAlert('Въведете поне един имейл адрес', 'error');
      return;
    }

    setTransferEmailDialog((prev) => ({ ...prev, sending: true }));
    try {
      await transfersAPI.sendEmail(transferEmailDialog.transfer._id, {
        emailRecipients: recipients,
        message: transferEmailDialog.message?.trim() || undefined
      });
      showAlert('Имейлът е изпратен успешно');
      setTransferEmailDialog(createTransferEmailDialogState());
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изпращане на имейл за трансфер';
      showAlert(message, 'error');
      setTransferEmailDialog((prev) => ({ ...prev, sending: false }));
    }
  }, [showAlert, transferEmailDialog]);

  const resolveStoreIdentifier = useCallback((storeCandidate) => {
    if (!storeCandidate) {
      return '';
    }
    if (typeof storeCandidate === 'string') {
      return storeCandidate;
    }
    if (typeof storeCandidate === 'object') {
      return storeCandidate._id || storeCandidate.id || '';
    }
    return '';
  }, []);

  const buildTransferItemsDraft = useCallback((items = []) => {
    if (!Array.isArray(items) || items.length === 0) {
      return [createEmptyTransferItem()];
    }

    return items.map((item, index) => {
      const productId = item?.product?._id
        || item?.productId
        || (typeof item?.product === 'string' ? item.product : '')
        || '';
      const productDetails = (typeof item?.product === 'object' && item.product)
        || getProductDetails(productId)
        || null;
      const fallbackName = item?.productName
        || productDetails?.name
        || getProductLabel(productDetails || productId)
        || 'Продукт';

      return {
        id: item?._id || item?.id || `transfer-item-edit-${productId || index}-${Date.now()}`,
        product: productId,
        productId,
        productName: fallbackName,
        quantity: Number(item?.quantity) || 0,
        unit: normalizeUnit(item?.unit || productDetails?.unitOfMeasure || 'бр.'),
        unitPrice: typeof item?.unitPrice === 'number'
          ? item.unitPrice
          : resolveUnitPrice(productDetails || productId, null),
        reason: item?.reason || '',
        productDetails: productDetails || (productId ? { _id: productId, name: fallbackName } : null)
      };
    });
  }, [getProductDetails, resolveUnitPrice]);

  const handleStartTransferEdit = useCallback((transfer) => {
    if (!transfer) {
      return;
    }

    const fromStoreId = resolveStoreIdentifier(transfer.fromStore);
    const toStoreId = resolveStoreIdentifier(transfer.toStore);
    const nextItems = buildTransferItemsDraft(transfer.items);
    const normalizedFromStoreId = fromStoreId || autoFromStoreId || '';

    setTransferForm({
      fromStore: normalizedFromStoreId,
      toStore: transfer.type === 'transfer' ? (toStoreId || '') : '',
      type: transfer.type || 'transfer',
      items: nextItems.length > 0 ? nextItems : [createEmptyTransferItem()],
      notes: transfer.notes || ''
    });
    setEditingTransferId(transfer._id || null);
    setEditingTransferMeta({
      transferNumber: transfer.transferNumber,
      previousFromStore: fromStoreId || null,
      previousToStore: toStoreId || null
    });
    setTransferDialogOpen(true);
  }, [autoFromStoreId, buildTransferItemsDraft, resolveStoreIdentifier]);

  const openTransferDetails = (transfer) => {
    if (!transfer) {
      return;
    }
    setSelectedTransferDetails(transfer);
    setTransferDetailsDialogOpen(true);
  };

  const closeTransferDetails = () => {
    setTransferDetailsDialogOpen(false);
    setSelectedTransferDetails(null);
  };

  const resolveProductFromEntry = useCallback((entry) => {
    if (!entry) {
      return null;
    }
    const candidate = entry.product || entry.productId || entry;
    const detailed = getProductDetails(candidate);
    if (detailed) {
      return detailed;
    }
    if (typeof candidate === 'object' && candidate !== null) {
      return candidate;
    }
    if (!candidate) {
      return null;
    }
    const fallback = Array.isArray(products)
      ? products.find((product) => product && (product._id === candidate || product.id === candidate))
      : null;
    if (fallback) {
      return fallback;
    }
    return { _id: candidate };
  }, [getProductDetails, products]);

  const handleViewInventoryDetails = (entry) => {
    if (!entry) {
      return;
    }
    setSelectedInventoryEntry(entry);
  };

  const handleEditInventoryEntry = (entry) => {
    if (!entry) {
      return;
    }
    const resolvedProduct = resolveProductFromEntry(entry);
    if (!resolvedProduct || !resolvedProduct._id) {
      showAlert('Неуспешно зареждане на продукта', 'error');
      return;
    }
    setInventoryItem({
      ...createEmptyInventoryItem(),
      product: resolvedProduct,
      currentQuantity: entry.quantity ?? 0,
      minStock: entry.minStock ?? 1,
      quantity: 0,
      unitPrice: resolveUnitPrice(resolvedProduct, entry),
      unit: normalizeUnit(resolvedProduct.unitOfMeasure)
    });
    setInventoryDialogOpen(true);
  };

  const handleQuickTransferFromInventory = (entry) => {
    if (!entry) {
      return;
    }
    const resolvedProduct = resolveProductFromEntry(entry);
    const productId = resolvedProduct?._id || entry.product?._id || entry.product || entry.productId;
    if (!productId) {
      showAlert('Продуктът няма валиден идентификатор', 'error');
      return;
    }
    const productName = resolvedProduct?.name || getProductLabel(resolvedProduct || entry.product || entry);
    const resolvedPrice = resolveUnitPrice(resolvedProduct, entry);

    setTransferForm((prev) => {
      const prevItems = Array.isArray(prev.items) ? prev.items : [];
      const existingIndex = prevItems.findIndex((item) => {
        const itemId = item.product || item.productId;
        return itemId && itemId.toString() === productId.toString();
      });
      let nextItems;
      if (existingIndex > -1) {
        nextItems = prevItems.map((item, idx) => (
          idx === existingIndex
            ? { ...item, quantity: (item.quantity || 0) + 1 }
            : item
        ));
      } else {
        nextItems = [
          ...prevItems,
          {
            product: productId,
            productId,
            productName,
            quantity: 1,
            reason: '',
            unitPrice: resolvedPrice,
            unit: normalizeUnit(resolvedProduct?.unitOfMeasure),
            productDetails: resolvedProduct || null
          }
        ];
      }

      return {
        ...prev,
        fromStore: prev.fromStore || autoFromStoreId || '',
        items: nextItems
      };
    });

    setTransferDialogOpen(true);
    showAlert('Продуктът е добавен към черновата за трансфер');
  };

  const handleDeleteInventoryEntry = async (entry) => {
    if (!entry || !selectedStore) {
      return;
    }

    const productId = entry.product?._id || entry.product || entry.productId;
    if (!productId) {
      showAlert('Продуктът няма валиден идентификатор', 'error');
      return;
    }

    if (!window.confirm('Сигурни ли сте, че искате да изтриете тази наличност?')) {
      return;
    }

    try {
      setInventoryDeleteId(entry._id);
      await api.delete(`/api/v1/inventory/${selectedStore}/${productId}`);
      showAlert('Наличността е изтрита успешно');
      if (selectedInventoryEntry?._id === entry._id) {
        setSelectedInventoryEntry(null);
      }
      await fetchInventory(selectedStore);
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изтриване на наличност';
      showAlert(message, 'error');
    } finally {
      setInventoryDeleteId(null);
    }
  };

  useEffect(() => {
    if (!selectedInventoryEntry) {
      setInventoryDetailProduct(null);
      setInventoryDetailLoading(false);
      return;
    }

    let isActive = true;
    const resolvedProduct = resolveProductFromEntry(selectedInventoryEntry);
    setInventoryDetailProduct(resolvedProduct || null);

    const hasInventoryMatrix = Array.isArray(resolvedProduct?.inventoryByStore) && resolvedProduct.inventoryByStore.length > 0;
    if (hasInventoryMatrix) {
      setInventoryDetailLoading(false);
      return () => {
        isActive = false;
      };
    }

    const productId = resolvedProduct?._id
      || resolvedProduct?.id
      || selectedInventoryEntry.product?._id
      || selectedInventoryEntry.product
      || selectedInventoryEntry.productId;

    if (!productId) {
      setInventoryDetailLoading(false);
      return () => {
        isActive = false;
      };
    }

    const fetchDetailedProduct = async () => {
      try {
        setInventoryDetailLoading(true);
        const response = await api.get(`/api/v1/products/${productId}`);
        if (!isActive) {
          return;
        }
        if (response.data?.success) {
          const productData = response.data.data?.product || response.data.data || response.data;
          if (productData) {
            setInventoryDetailProduct(productData);
          }
        }
      } catch (error) {
        console.error('Грешка при зареждане на детайли за продукта от склада:', error);
      } finally {
        if (isActive) {
          setInventoryDetailLoading(false);
        }
      }
    };

    fetchDetailedProduct();

    return () => {
      isActive = false;
    };
  }, [selectedInventoryEntry, resolveProductFromEntry]);

  const handleCloseInventoryDetails = () => {
    setSelectedInventoryEntry(null);
    setInventoryDetailProduct(null);
    setInventoryDetailLoading(false);
  };

  const handleTransferItemFieldChange = useCallback((index, field, value) => {
    setTransferForm((prev) => {
      const items = Array.isArray(prev.items) ? [...prev.items] : [];
      if (!items[index]) {
        return prev;
      }

      const nextItem = { ...items[index] };
      if (field === 'quantity') {
        const parsed = Number(value);
        nextItem.quantity = Number.isNaN(parsed) ? 0 : Math.max(0, Math.floor(parsed));
      } else if (field === 'unitPrice') {
        const normalized = typeof value === 'string' ? value.replace(',', '.') : value;
        const parsed = Number(normalized);
        nextItem.unitPrice = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
      } else if (field === 'unit') {
        nextItem.unit = value;
      } else if (field === 'reason') {
        nextItem.reason = value;
      }

      items[index] = nextItem;
      return {
        ...prev,
        items
      };
    });
  }, []);

  const addTransferRow = useCallback((options = {}) => {
    const { focusNew = false, silent = false } = options;

    if (!transferForm.fromStore) {
      if (!silent) {
        showAlert('Изберете магазин източник', 'error');
      }
      return null;
    }

    const newItem = createEmptyTransferItem();

    setTransferForm((prev) => {
      const items = Array.isArray(prev.items) ? prev.items : [];
      return {
        ...prev,
        items: [...items, newItem]
      };
    });

    if (focusNew) {
      const focusNewRow = () => focusTransferProductInput(newItem.id);
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(focusNewRow);
      } else {
        setTimeout(focusNewRow, 0);
      }
    }

    return newItem.id;
  }, [transferForm.fromStore, focusTransferProductInput, showAlert]);

  const handleQuickAddProductRow = useCallback(() => {
    addTransferRow({ focusNew: true });
  }, [addTransferRow]);

  const handleTransferItemProductChange = useCallback((index, productOption) => {
    setTransferForm((prev) => {
      const items = Array.isArray(prev.items) ? [...prev.items] : [];
      if (!items[index]) {
        return prev;
      }

      const nextItem = { ...items[index] };
      if (!productOption) {
        nextItem.product = '';
        nextItem.productId = '';
        nextItem.productName = '';
        nextItem.productDetails = null;
        nextItem.unitPrice = 0;
        nextItem.quantity = 1;
        nextItem.unit = 'бр.';
      } else {
        const productId = productOption._id || productOption.id;
        const entry = productId ? getSourceProductEntry(productId) : null;
        nextItem.product = productId;
        nextItem.productId = productId;
        nextItem.productName = getProductLabel(productOption);
        nextItem.productDetails = productOption;
        nextItem.unit = normalizeUnit(productOption.unitOfMeasure || entry?.product?.unitOfMeasure || nextItem.unit);
        nextItem.unitPrice = resolveUnitPrice(productOption, entry);
        if (!Number.isFinite(Number(nextItem.quantity)) || Number(nextItem.quantity) <= 0) {
          const available = productId ? getSourceProductQuantity(productId) : 0;
          nextItem.quantity = available > 0 ? 1 : 0;
        }
      }

      items[index] = nextItem;
      return {
        ...prev,
        items
      };
    });
  }, [getSourceProductEntry, getSourceProductQuantity, resolveUnitPrice]);

  const handleTransferQuantityKeyDown = useCallback((index, event) => {
    if (event.key !== 'Enter') {
      return;
    }

    const items = Array.isArray(currentTransferItems) ? currentTransferItems : [];
    const currentItem = items[index];

    if (!currentItem || !currentItem.product) {
      return;
    }

    event.preventDefault();
    addTransferRow({ focusNew: true });
  }, [addTransferRow, currentTransferItems]);


  const removeItemFromTransfer = (index) => {
    let removedItemId = null;
    setTransferForm(prev => {
      const currentItems = Array.isArray(prev.items) ? prev.items : [];
      removedItemId = currentItems[index]?.id || null;
      return {
        ...prev,
        items: currentItems.filter((_, i) => i !== index)
      };
    });
    if (removedItemId) {
      releaseTransferProductInput(removedItemId);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending': return <Pending color="warning" />;
      case 'approved': return <CheckCircle color="success" />;
      case 'shipped': return <LocalShipping color="info" />;
      case 'received': return <Assignment color="primary" />;
      case 'cancelled': return <Cancel color="error" />;
      default: return <Pending />;
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'pending': return 'В очакване';
      case 'approved': return 'Одобрен';
      case 'shipped': return 'Изпратен';
      case 'received': return 'Получен';
      case 'cancelled': return 'Отменен';
      default: return status;
    }
  };



  const printTransfer = (transfer) => {
    const printWindow = window.open('', '_blank');
    const storesArray = Array.isArray(stores) ? stores : [];
    
    // Debug logging
    console.log('=== Print Transfer Debug ===');
    console.log('Transfer object:', transfer);
    console.log('Available stores:', storesArray);
    console.log('FromStore value:', transfer.fromStore);
    console.log('ToStore value:', transfer.toStore);
    
    // Правилно намиране на магазините
    let fromStoreName = 'Централен склад';
    let toStoreName = 'N/A';
    
    // От магазин логика
    if (transfer.fromStore) {
      if (typeof transfer.fromStore === 'object' && transfer.fromStore.name) {
        fromStoreName = transfer.fromStore.name;
        console.log('From store (object):', fromStoreName);
      } else if (typeof transfer.fromStore === 'string') {
        const fromStore = storesArray.find(s => s._id === transfer.fromStore);
        fromStoreName = fromStore ? fromStore.name : 'Неизвестен магазин';
        console.log('From store (ID lookup):', fromStoreName, 'Found:', fromStore);
      }
    }
    
    // До магазин логика  
    if (transfer.toStore) {
      if (typeof transfer.toStore === 'object' && transfer.toStore.name) {
        toStoreName = transfer.toStore.name;
        console.log('To store (object):', toStoreName);
      } else if (typeof transfer.toStore === 'string') {
        const toStore = storesArray.find(s => s._id === transfer.toStore);
        toStoreName = toStore ? toStore.name : 'Неизвестен магазин';
        console.log('To store (ID lookup):', toStoreName, 'Found:', toStore);
      }
    } else {
      // За операции като writeoff, damaged, etc.
      if (['writeoff', 'damaged', 'defective', 'lost'].includes(transfer.type)) {
        toStoreName = 'Брак/Отпадък';
      }
    }
    
    console.log('Final names - From:', fromStoreName, 'To:', toStoreName);
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Протокол за трансфер на стока</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .info { display: flex; justify-content: space-between; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
          th { background-color: #f5f5f5; }
          .footer { margin-top: 30px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>ПРОТОКОЛ ЗА ТРАНСФЕР НА СТОКА</h2>
          <p>№ по ред: ${transfer.transferNumber}</p>
        </div>
        
        <div class="info">
          <div>
            <strong>От магазин:</strong> ${fromStoreName}<br>
            <strong>До магазин:</strong> ${toStoreName}<br>
          </div>
          <div>
            <strong>Тип:</strong> ${
              transfer.type === 'transfer' ? 'Трансфер' : 
              transfer.type === 'damaged' ? 'Счупена стока' : 'Брак'
            }<br>
            <strong>Статус:</strong> ${getStatusText(transfer.status)}<br>
          </div>
        </div>
        
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Продукт</th>
              <th>Количество (мярка)</th>
              <th>Ед. цена</th>
              <th>Обща стойност</th>
              <th>Забележка</th>
            </tr>
          </thead>
          <tbody>
            ${(() => {
              let totalTransferValue = 0;
              const rows = transfer.items.map((item, index) => {
                let product = null;
                
                if (item.product && typeof item.product === 'object' && item.product.name) {
                  product = item.product;
                } else {
                  const productsArray = Array.isArray(products) ? products : [];
                  product = productsArray.find(p => p && p._id && item.productId && p._id === item.productId);
                }
                
                const unitPrice = resolveTransferItemUnitPrice(item);
                const totalPrice = unitPrice * item.quantity;
                totalTransferValue += totalPrice;
                const productName = product?.name || item.productName || 'Неизвестен продукт';
                
                return `
                <tr>
                  <td>${index + 1}</td>
                  <td>${productName}</td>
                  <td>${item.quantity} ${item.unit || 'бр.'}</td>
                  <td>${Number(unitPrice || 0).toFixed(2)} лв.</td>
                  <td>${Number(totalPrice || 0).toFixed(2)} лв.</td>
                  <td>${item.reason || '-'}</td>
                </tr>`;
              }).join('');
              
              const totalRow = `
                <tr style="border-top: 2px solid #333; font-weight: bold;">
                  <td colspan="4">ОБЩА СТОЙНОСТ:</td>
                  <td>${Number(totalTransferValue || 0).toFixed(2)} лв.</td>
                  <td></td>
                </tr>`;
              
              return rows + totalRow;
            })()}
          </tbody>
        </table>
        
        ${transfer.notes ? `<p><strong>Бележки:</strong> ${transfer.notes}</p>` : ''}
        
        <div class="footer">
          <p>Дата на трансфера: ${new Date(transfer.createdAt).toLocaleDateString('bg-BG')}</p>
          <p>Създаден от: ${transfer.createdBy}</p>
          
          <div style="margin-top: 40px; display: flex; justify-content: space-between;">
            <div style="width: 45%;">
              <p><strong>Изпраща:</strong></p>
              <p>Име: _________________________</p>
              <p>Подпис: ______________________</p>
              <p>Дата: ${new Date().toLocaleDateString('bg-BG')}</p>
            </div>
            <div style="width: 45%;">
              <p><strong>Получава:</strong></p>
              <p>Име: _________________________</p>
              <p>Подпис: ______________________</p>
              <p>Дата: _______________________</p>
            </div>
          </div>
          
          <p style="margin-top: 20px; text-align: center; font-size: 12px;">Дата на печат: ${new Date().toLocaleDateString('bg-BG')}</p>
        </div>
      </body>
      </html>
    `);
    
    printWindow.document.close();
    printWindow.print();
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <ActiveHeadingIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        {headingText}
      </Typography>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)}>
          <Tab label="Наличности" />
          <Tab label="Трансфери" />
          <Tab label="Магазини" />
        </Tabs>
      </Box>

      {/* Inventory Tab */}
      {tabValue === 0 && (
        <>
          <Box sx={{ mb: 3, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <FormControl
              variant="outlined"
              sx={{
                minWidth: 220,
                '& .MuiOutlinedInput-root': {
                  backgroundColor: palette.paper,
                  color: palette.text,
                  '& fieldset': { borderColor: palette.border },
                  '&:hover fieldset': { borderColor: palette.accent },
                  '&.Mui-focused fieldset': { borderColor: palette.accent }
                },
                '& .MuiSvgIcon-root': { color: palette.textMuted }
              }}
            >
              <InputLabel sx={{ color: palette.textMuted, '&.Mui-focused': { color: palette.accent } }}>
                Избери магазин
              </InputLabel>
              <Select
                value={selectedStore}
                label="Избери магазин"
                onChange={(e) => setSelectedStore(e.target.value)}
                renderValue={renderStoreValue}
                MenuProps={{
                  PaperProps: {
                    sx: {
                      backgroundColor: palette.paper,
                      color: palette.text,
                      '& .MuiMenuItem-root.Mui-selected': {
                        backgroundColor: darkMode ? 'rgba(144,202,249,0.24)' : 'rgba(25,118,210,0.12)'
                      },
                      '& .MuiMenuItem-root.Mui-selected:hover': {
                        backgroundColor: darkMode ? 'rgba(144,202,249,0.3)' : 'rgba(25,118,210,0.18)'
                      }
                    }
                  }
                }}
              >
                {Array.isArray(stores)
                  ? stores
                      .filter((store) => store && store._id)
                      .map((store) => (
                        <MenuItem
                          key={store._id}
                          value={store._id}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            color: palette.text,
                            '&:hover': {
                              backgroundColor: darkMode ? 'rgba(144,202,249,0.16)' : 'rgba(25,118,210,0.08)'
                            }
                          }}
                        >
                          <StoreIcon fontSize="small" sx={{ color: palette.accent }} />
                          <Box>
                            <Typography variant="body2" sx={{ color: palette.text }}>
                              {store.name}
                            </Typography>
                            {store.city ? (
                              <Typography variant="caption" sx={{ color: palette.textMuted }}>
                                {store.city}
                              </Typography>
                            ) : null}
                          </Box>
                        </MenuItem>
                      ))
                  : null}
              </Select>
            </FormControl>
            
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setInventoryDialogOpen(true)}
              disabled={!selectedStore}
            >
              Обнови наличност
            </Button>
            
            <Button
              variant="contained"
              color="secondary"
              sx={{ 
                backgroundColor: '#ff9800', 
                '&:hover': { backgroundColor: '#f57c00' },
                minWidth: 200
              }}
              onClick={async () => {
                try {
                  const response = await api.post('/api/v1/inventory/sync');
                  if (response.data.success) {
                    showAlert(response.data.message);
                    window.location.reload();
                  }
                } catch (error) {
                  showAlert('Грешка при синхронизация', 'error');
                }
              }}
            >
              🔄 Синхронизирай количества
            </Button>

            <Box sx={{ ml: 'auto', position: 'relative', display: 'flex', alignItems: 'center' }}>
              <SearchIcon
                sx={{
                  position: 'absolute',
                  left: 18,
                  color: palette.accent
                }}
              />
              <Box
                component="input"
                type="text"
                value={inventorySearchTerm}
                onChange={(e) => setInventorySearchTerm(e.target.value)}
                placeholder="Търси по продукт, модел, баркод..."
                aria-label="Филтър за наличности"
                sx={{
                  ...searchFieldStyle,
                  paddingLeft: '48px'
                }}
              />
            </Box>
          </Box>

          <Paper>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Продукт</TableCell>
                    <TableCell>Наличност</TableCell>
                    <TableCell>Минимум</TableCell>
                    <TableCell>Статус</TableCell>
                    <TableCell>Последно обновяване</TableCell>
                    <TableCell align="center">Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredInventory.length > 0 ? (
                    filteredInventory.map((item) => {
                      if (!item || !item._id) {
                        return null;
                      }

                      const productCandidate = item.product || item.productId || item;
                      const productDetails = getProductDetails(productCandidate);
                      const productLabel = productDetails?.name || getProductLabel(productCandidate);
                      const productCategory = productDetails?.category;
                      const productImageSrc = getProductImageSrc(productCandidate);

                      const isSelected = selectedInventoryEntry?._id === item._id;

                      return (
                        <TableRow key={item._id} selected={isSelected}>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                              <Box
                                component="img"
                                src={productImageSrc}
                                alt={productLabel}
                                loading="lazy"
                                sx={{
                                  width: 56,
                                  height: 56,
                                  borderRadius: 2,
                                  objectFit: 'cover',
                                  boxShadow: '0 0 0 1px rgba(0,0,0,0.08)'
                                }}
                              />
                              <Box>
                                <Typography variant="subtitle2">{productLabel}</Typography>
                                {productCategory ? (
                                  <Typography variant="caption" color="textSecondary">
                                    {productCategory}
                                  </Typography>
                                ) : null}
                              </Box>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Typography variant="h6" color={item.quantity <= item.minStock ? 'error' : 'primary'}>
                              {item.quantity}
                            </Typography>
                          </TableCell>
                          <TableCell>{item.minStock}</TableCell>
                          <TableCell>
                            {item.quantity <= item.minStock ? (
                              <Chip
                                icon={<WarningIcon />}
                                label="Малка наличност"
                                color="error"
                                size="small"
                              />
                            ) : (
                              <Chip label="В норма" color="success" size="small" />
                            )}
                          </TableCell>
                          <TableCell>
                            {new Date(item.lastUpdated).toLocaleDateString('bg-BG')}
                          </TableCell>
                          <TableCell align="center">
                            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                              <Tooltip title="Печат">
                                <IconButton color="primary" size="small" onClick={() => window.print()} aria-label="Печат">
                                  <PrintIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Детайли">
                                <IconButton color="info" size="small" onClick={() => handleViewInventoryDetails(item)} aria-label="Детайли">
                                  <InfoIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Редакция">
                                <IconButton color="success" size="small" onClick={() => handleEditInventoryEntry(item)} aria-label="Редакция">
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Трансфер">
                                <IconButton color="warning" size="small" onClick={() => handleQuickTransferFromInventory(item)} aria-label="Трансфер">
                                  <TransferIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Изтрий">
                                <span>
                                  <IconButton
                                    color="error"
                                    size="small"
                                    onClick={() => handleDeleteInventoryEntry(item)}
                                    aria-label="Изтрий"
                                    disabled={inventoryDeleteId === item._id}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                        <Typography variant="body2" color="textSecondary">
                          {inventorySearchTerm ? 'Няма резултати по зададения филтър.' : 'Няма наличности за показване.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
          <Dialog
            open={Boolean(selectedInventoryEntry)}
            onClose={handleCloseInventoryDetails}
            fullWidth
            maxWidth="md"
            aria-labelledby="inventory-details-title"
          >
            {selectedInventoryEntry ? (() => {
              const entry = selectedInventoryEntry;
              const fallbackDetails = resolveProductFromEntry(entry);
              const productDetails = inventoryDetailProduct || fallbackDetails;
              const productImage = getProductImageSrc(productDetails || entry.product || entry);
              const activeStore = Array.isArray(stores) ? stores.find((store) => store && store._id === selectedStore) : null;
              const isLowStock = (entry.quantity ?? 0) <= (entry.minStock ?? 0);
              const resolveStoreId = (raw) => {
                if (!raw) {
                  return null;
                }
                if (typeof raw === 'string') {
                  return raw;
                }
                if (typeof raw === 'object') {
                  if (typeof raw._id === 'string') {
                    return raw._id;
                  }
                  if (typeof raw.id === 'string') {
                    return raw.id;
                  }
                }
                if (typeof raw.toString === 'function') {
                  const serialized = raw.toString();
                  return serialized === '[object Object]' ? null : serialized;
                }
                return null;
              };
              const selectedStoreId = resolveStoreId(selectedStore);
              const resolveCurrency = (value) => {
                if (value === undefined || value === null || value === '' || Number.isNaN(Number(value))) {
                  return '—';
                }
                return `${Number(value).toFixed(2)} лв.`;
              };
              const sellPrice = productDetails?.price?.retail ?? productDetails?.sellPrice;
              const wholesalePrice = productDetails?.price?.wholesale ?? productDetails?.price?.purchase ?? productDetails?.costPrice;
              const vatAmount = productDetails?.price?.vat;
              const euroPrice = sellPrice ? `${(Number(sellPrice) * BGN_TO_EUR_RATE).toFixed(2)} €` : '—';
              const inventoryByStoreEntries = Array.isArray(productDetails?.inventoryByStore)
                ? productDetails.inventoryByStore
                : [];
              const normalizedInventoryByStore = inventoryByStoreEntries.map((storeEntry, idx) => {
                const rawStoreId = resolveStoreId(storeEntry.storeId || storeEntry.store?._id || storeEntry.store || storeEntry.id);
                const storeMeta = Array.isArray(stores)
                  ? stores.find((store) => store && (store._id === rawStoreId || store.id === rawStoreId))
                  : null;
                const name = storeEntry.storeName || storeMeta?.name || storeEntry.store?.name || '—';
                const city = storeEntry.city || storeMeta?.city || storeEntry.store?.city || storeMeta?.address?.city || '—';
                const quantity = Number.isFinite(storeEntry.quantity) ? storeEntry.quantity : (storeEntry.stock ?? 0) || 0;
                const minStock = Number.isFinite(storeEntry.minStock) ? storeEntry.minStock : (storeEntry.minimum ?? 0) || 0;
                return {
                  id: rawStoreId || `store-${idx}`,
                  name,
                  city,
                  quantity,
                  minStock,
                  isCurrent: rawStoreId && selectedStoreId ? rawStoreId === selectedStoreId : false
                };
              }).filter((storeEntry) => storeEntry && storeEntry.name);
              const activeStoreName = activeStore?.name || entry.storeName || entry.store?.name || '—';
              const activeStoreCity = activeStore?.city || entry.storeCity || entry.store?.city || '—';
              const brand = productDetails?.brand || '—';
              const model = productDetails?.model || '—';
              const barcode = productDetails?.barcode || entry.product?.barcode || '—';

              return (
                <>
                  <DialogTitle id="inventory-details-title">
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box
                        component="img"
                        src={productImage}
                        alt={productDetails?.name || getProductLabel(entry.product || entry)}
                        loading="lazy"
                        sx={{ width: 64, height: 64, borderRadius: 2, objectFit: 'cover', boxShadow: '0 0 0 1px rgba(0,0,0,0.08)' }}
                      />
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="h6" component="div">
                          {productDetails?.name || getProductLabel(entry.product || entry)}
                        </Typography>
                        <Typography variant="body2" color="textSecondary">
                          {productDetails?.category || 'Без категория'}
                        </Typography>
                      </Box>
                      <Chip
                        icon={isLowStock ? <WarningIcon /> : undefined}
                        label={isLowStock ? 'Малка наличност' : 'В норма'}
                        color={isLowStock ? 'error' : 'success'}
                        size="small"
                      />
                    </Box>
                  </DialogTitle>
                  <DialogContent dividers>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Магазин</Typography>
                        <Typography variant="subtitle2">{activeStoreName}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Град / Локация</Typography>
                        <Typography variant="subtitle2">{activeStoreCity || '—'}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Наличност</Typography>
                        <Typography variant="subtitle2">{entry.quantity ?? 0} бр.</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Минимум</Typography>
                        <Typography variant="subtitle2">{entry.minStock ?? 0} бр.</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Последно обновяване</Typography>
                        <Typography variant="subtitle2">{entry.lastUpdated ? new Date(entry.lastUpdated).toLocaleString('bg-BG') : '—'}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Марка</Typography>
                        <Typography variant="subtitle2">{brand}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Модел</Typography>
                        <Typography variant="subtitle2">{model}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Баркод</Typography>
                        <Typography variant="subtitle2">{barcode}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Категория</Typography>
                        <Typography variant="subtitle2">{productDetails?.category || '—'}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Продажна цена</Typography>
                        <Typography variant="subtitle2">{resolveCurrency(sellPrice)}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Цена на едро</Typography>
                        <Typography variant="subtitle2">{resolveCurrency(wholesalePrice)}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">ДДС</Typography>
                        <Typography variant="subtitle2">{resolveCurrency(vatAmount)}</Typography>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Typography variant="caption" color="textSecondary">Цена (EUR)</Typography>
                        <Typography variant="subtitle2">{euroPrice}</Typography>
                      </Grid>
                      <Grid item xs={12}>
                        <Typography variant="caption" color="textSecondary">Описание</Typography>
                        <Typography variant="body2">
                          {productDetails?.description || 'Няма допълнително описание за този продукт.'}
                        </Typography>
                      </Grid>
                    </Grid>
                    {inventoryDetailLoading && (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2 }}>
                        <CircularProgress size={20} />
                        <Typography variant="body2" color="textSecondary">
                          Зареждам наличности от други магазини...
                        </Typography>
                      </Box>
                    )}
                    {normalizedInventoryByStore.length > 0 && (
                      <Box sx={{ mt: 3 }}>
                        <Typography variant="subtitle1" sx={{ mb: 1 }}>Наличности по магазини</Typography>
                        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 280 }}>
                          <Table size="small" stickyHeader aria-label="inventory-by-store-table">
                            <TableHead>
                              <TableRow>
                                <TableCell>Магазин</TableCell>
                                <TableCell>Град</TableCell>
                                <TableCell align="right">Количество</TableCell>
                                <TableCell align="right">Минимум</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {normalizedInventoryByStore.map((storeEntry) => (
                                <TableRow key={storeEntry.id} selected={storeEntry.isCurrent}>
                                  <TableCell>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                      <Typography variant="body2" fontWeight={storeEntry.isCurrent ? 600 : 500}>
                                        {storeEntry.name}
                                      </Typography>
                                      {storeEntry.isCurrent && (
                                        <Chip size="small" color="primary" label="Текущ" />
                                      )}
                                    </Box>
                                  </TableCell>
                                  <TableCell>{storeEntry.city}</TableCell>
                                  <TableCell align="right">{storeEntry.quantity}</TableCell>
                                  <TableCell align="right">{storeEntry.minStock}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </Box>
                    )}
                  </DialogContent>
                  <DialogActions sx={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        variant="outlined"
                        color="success"
                        onClick={() => {
                          handleEditInventoryEntry(entry);
                          handleCloseInventoryDetails();
                        }}
                        startIcon={<EditIcon />}
                      >
                        Редакция
                      </Button>
                      <Button
                        variant="outlined"
                        color="warning"
                        onClick={() => {
                          handleQuickTransferFromInventory(entry);
                          handleCloseInventoryDetails();
                        }}
                        startIcon={<TransferIcon />}
                      >
                        Бърз трансфер
                      </Button>
                      <Button
                        variant="outlined"
                        color="error"
                        onClick={() => handleDeleteInventoryEntry(entry)}
                        startIcon={<DeleteIcon />}
                        disabled={inventoryDeleteId === entry._id}
                      >
                        Изтрий
                      </Button>
                    </Box>
                    <Button variant="contained" onClick={handleCloseInventoryDetails}>
                      Затвори
                    </Button>
                  </DialogActions>
                </>
              );
            })() : null}
          </Dialog>
        </>
      )}

      {/* Transfers Tab */}
      {tabValue === 1 && (
        <>
          <Box sx={{ mb: 3, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              startIcon={<TransferIcon />}
              onClick={() => setTransferDialogOpen(true)}
              sx={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
            >
              Нов трансфер
            </Button>
            
            {/* Year Filter, Statistics, Search */}
            <Box sx={{ ml: 'auto', display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <SearchIcon
                  sx={{
                    position: 'absolute',
                    left: 18,
                    color: palette.accent
                  }}
                />
                <Box
                  component="input"
                  type="text"
                  value={transferSearchTerm}
                  onChange={(e) => setTransferSearchTerm(e.target.value)}
                  placeholder="Търси по номер, магазин, статус или бележки..."
                  aria-label="Филтър за трансфери"
                  sx={{
                    ...searchFieldStyle,
                    paddingLeft: '48px'
                  }}
                />
              </Box>
              <FormControl sx={{ minWidth: 120 }}>
                <InputLabel size="small">Година</InputLabel>
                <Select
                  size="small"
                  value={selectedYear}
                  label="Година"
                  onChange={(e) => {
                    const year = e.target.value;
                    setSelectedYear(year);
                    fetchTransfers(year);
                  }}
                >
                  {availableYears.length > 0 ? availableYears.map((year) => (
                    <MenuItem key={year} value={year}>{year}</MenuItem>
                  )) : (
                    <MenuItem value={new Date().getFullYear()}>{new Date().getFullYear()}</MenuItem>
                  )}
                </Select>
              </FormControl>
              
              <Chip 
                label={`Трансфери за ${selectedYear}: ${transfers ? transfers.length : 0}`}
                color="secondary" 
                variant="outlined" 
              />
              
              {selectedYear === new Date().getFullYear() && (
                <Chip 
                  label={
                    new Date().getMonth() === 11 && new Date().getDate() === 31
                      ? "🎆 Последен ден - нулиране утре!" 
                      : `Дни до нулиране: ${(() => {
                          const now = new Date();
                          const endOfYear = new Date(now.getFullYear(), 11, 31);
                          const diffTime = endOfYear - now;
                          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                          return diffDays;
                        })()}`
                  }
                  color="warning" 
                  variant="outlined" 
                />
              )}
            </Box>
          </Box>

          <Paper>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Номер</TableCell>
                    <TableCell>Тип</TableCell>
                    <TableCell>От/До</TableCell>
                    <TableCell>Артикули</TableCell>
                    <TableCell>Обща стойност</TableCell>
                    <TableCell>Статус</TableCell>
                    <TableCell>Дата</TableCell>
                    <TableCell>Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredTransfers.length > 0 ? (
                    filteredTransfers.map((transfer) => {
                      if (!transfer || !transfer._id) {
                        return null;
                      }

                      const transferItems = Array.isArray(transfer.items) ? transfer.items : [];

                      return (
                        <TableRow key={transfer._id}>
                          <TableCell>
                            <Typography variant="subtitle2" fontWeight="medium">
                              {transfer.transferNumber}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={
                                transfer.type === 'transfer' ? 'Трансфер' :
                                transfer.type === 'damaged' ? 'Счупена стока' : 'Брак'
                              }
                              color={
                                transfer.type === 'transfer' ? 'primary' :
                                transfer.type === 'damaged' ? 'warning' : 'error'
                              }
                              size="small"
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              <strong>От:</strong> {transfer.fromStore?.name || 'Централен склад'}<br />
                              <strong>До:</strong> {
                                transfer.toStore?.name ||
                                (['writeoff', 'damaged', 'defective', 'lost'].includes(transfer.type) ? 'Брак/Отпадък' : 'Централен склад')
                              }
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              {transferItems.length} артикула
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight="medium">
                              {(() => {
                                if (!transfer.items || transfer.items.length === 0) {
                                  return '0,00 лв.';
                                }

                                const totalValue = transfer.items.reduce((total, item) => {
                                  const price = resolveTransferItemUnitPrice(item);
                                  const quantity = item.quantity || 0;
                                  return total + (price * quantity);
                                }, 0);

                                return totalValue.toLocaleString('bg-BG', {
                                  style: 'currency',
                                  currency: 'BGN',
                                  minimumFractionDigits: 2
                                });
                              })()}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {getStatusIcon(transfer.status)}
                              <Typography variant="body2">
                                {getStatusText(transfer.status)}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell>
                            {new Date(transfer.createdAt).toLocaleDateString('bg-BG')}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', gap: 1 }}>
                              <Tooltip title="Детайли">
                                <IconButton size="small" color="info" onClick={() => openTransferDetails(transfer)}>
                                  <InfoIcon />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Печат">
                                <IconButton size="small" onClick={() => printTransfer(transfer)}>
                                  <PrintIcon />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Изпрати по имейл">
                                <IconButton size="small" color="secondary" onClick={() => handleOpenTransferEmailDialog(transfer)}>
                                  <EmailIcon />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={isAdmin ? 'Редактирай' : 'Само администратор може да редактира'}>
                                <span>
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => handleStartTransferEdit(transfer)}
                                    disabled={!isAdmin}
                                  >
                                    <EditIcon />
                                  </IconButton>
                                </span>
                              </Tooltip>

                              {transfer.status === 'pending' && (
                                <>
                                  <Tooltip title="Одобри">
                                    <IconButton
                                      size="small"
                                      color="success"
                                      onClick={() => handleUpdateTransferStatus(transfer._id, 'approved')}
                                      disabled={loadingTransferId === transfer._id}
                                    >
                                      <CheckCircle />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title="Отмени">
                                    <IconButton
                                      size="small"
                                      color="error"
                                      onClick={() => handleUpdateTransferStatus(transfer._id, 'cancelled')}
                                      disabled={loadingTransferId === transfer._id}
                                    >
                                      <Cancel />
                                    </IconButton>
                                  </Tooltip>
                                </>
                              )}

                              <Tooltip title="Изтрий">
                                <span>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => handleDeleteTransfer(transfer._id)}
                                    disabled={loadingTransferId === transfer._id}
                                  >
                                    <DeleteIcon />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                        <Typography variant="body2" color="textSecondary">
                          {transferSearchTerm ? 'Няма намерени трансфери по зададения филтър.' : 'Няма трансфери за показване.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}

      <Dialog
        open={transferDetailsDialogOpen}
        onClose={closeTransferDetails}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography variant="h6">
                Детайли за трансфер № {selectedTransferDetails?.transferNumber || '—'}
              </Typography>
              {selectedTransferDetails?.createdAt && (
                <Typography variant="body2" color="text.secondary">
                  Създаден на {new Date(selectedTransferDetails.createdAt).toLocaleString('bg-BG')}
                </Typography>
              )}
            </Box>
            {selectedTransferDetails && (
              <Chip
                label={getStatusText(selectedTransferDetails.status)}
                color={selectedTransferDetails.status === 'approved' ? 'success' : selectedTransferDetails.status === 'cancelled' ? 'error' : 'warning'}
                icon={getStatusIcon(selectedTransferDetails.status)}
              />
            )}
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {selectedTransferDetails ? (
            <>
              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Източник
                    </Typography>
                    <Typography variant="body2">
                      {selectedTransferDetails.fromStore?.name || 'Централен склад'}
                    </Typography>
                    {selectedTransferDetails.fromStore?.city && (
                      <Typography variant="body2" color="text.secondary">
                        {selectedTransferDetails.fromStore.city}
                      </Typography>
                    )}
                  </Paper>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Дестинация
                    </Typography>
                    <Typography variant="body2">
                      {selectedTransferDetails.toStore?.name || (
                        ['writeoff', 'damaged', 'defective', 'lost'].includes(selectedTransferDetails.type)
                          ? 'Брак/Отпадък'
                          : 'Централен склад'
                      )}
                    </Typography>
                    {selectedTransferDetails.toStore?.city && (
                      <Typography variant="body2" color="text.secondary">
                        {selectedTransferDetails.toStore.city}
                      </Typography>
                    )}
                  </Paper>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Тип
                    </Typography>
                    <Chip
                      label={
                        selectedTransferDetails.type === 'transfer' ? 'Трансфер' :
                        selectedTransferDetails.type === 'damaged' ? 'Счупена стока' :
                        selectedTransferDetails.type === 'writeoff' ? 'Брак' : 'Операция'
                      }
                      color="primary"
                      size="small"
                    />
                  </Paper>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Обща стойност
                    </Typography>
                    <Typography variant="h6">
                      {(() => {
                        const totalValue = (selectedTransferDetails.items || []).reduce((sum, item) => {
                          const price = resolveTransferItemUnitPrice(item);
                          return sum + price * (item.quantity || 0);
                        }, 0);
                        return totalValue.toLocaleString('bg-BG', {
                          style: 'currency',
                          currency: 'BGN',
                          minimumFractionDigits: 2
                        });
                      })()}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Създаден от
                    </Typography>
                    <Typography variant="body2">
                      {selectedTransferDetails.createdBy?.fullName || selectedTransferDetails.createdBy?.username || 'Няма данни'}
                    </Typography>
                  </Paper>
                </Grid>
                {selectedTransferDetails.notes && (
                  <Grid item xs={12}>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Typography variant="subtitle2" gutterBottom>
                        Бележки
                      </Typography>
                      <Typography variant="body2">{selectedTransferDetails.notes}</Typography>
                    </Paper>
                  </Grid>
                )}
              </Grid>

              <Typography variant="subtitle1" sx={{ mb: 1 }}>
                Артикули ({selectedTransferDetails.items?.length || 0})
              </Typography>
              {selectedTransferDetails.items && selectedTransferDetails.items.length > 0 ? (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Продукт</TableCell>
                        <TableCell align="right">Количество (мярка)</TableCell>
                        <TableCell align="right">Ед. цена</TableCell>
                        <TableCell align="right">Стойност</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedTransferDetails.items.map((item, index) => {
                        const unitPrice = resolveTransferItemUnitPrice(item);
                        const lineTotal = unitPrice * (item.quantity || 0);
                        return (
                          <TableRow key={item._id || `${selectedTransferDetails._id}-item-${index}`}>
                            <TableCell>
                              <Typography variant="body2" fontWeight="500">
                                {item.product?.name || item.productName || 'Непознат продукт'}
                              </Typography>
                              {item.product?.sku && (
                                <Typography variant="caption" color="text.secondary">
                                  SKU: {item.product.sku}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">{item.quantity || 0} {item.unit || 'бр.'}</TableCell>
                            <TableCell align="right">
                              {unitPrice.toLocaleString('bg-BG', {
                                style: 'currency',
                                currency: 'BGN',
                                minimumFractionDigits: 2
                              })}
                            </TableCell>
                            <TableCell align="right">
                              {lineTotal.toLocaleString('bg-BG', {
                                style: 'currency',
                                currency: 'BGN',
                                minimumFractionDigits: 2
                              })}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Няма артикули за показване.
                </Typography>
              )}
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Няма данни за избрания трансфер.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeTransferDetails}>Затвори</Button>
          <Button
            variant="contained"
            startIcon={<PrintIcon />}
            onClick={() => {
              if (selectedTransferDetails) {
                printTransfer(selectedTransferDetails);
              }
            }}
            disabled={!selectedTransferDetails}
          >
            Печат
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={transferEmailDialog.open}
        onClose={(event, reason) => {
          if (transferEmailDialog.sending) {
            return;
          }
          handleCloseTransferEmailDialog();
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Изпрати трансфер по имейл</DialogTitle>
        <DialogContent dividers>
          {transferEmailDialog.transfer ? (
            <Box
              sx={{
                mb: 2,
                p: 2,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'action.hover'
              }}
            >
              <Typography variant="subtitle2" gutterBottom>
                Трансфер № {transferEmailDialog.transfer.transferNumber || transferEmailDialog.transfer._id}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                От: {transferEmailDialog.transfer.fromStore?.name || 'Централен склад'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                До: {
                  transferEmailDialog.transfer.toStore?.name
                  || (['writeoff', 'damaged', 'defective', 'lost'].includes(transferEmailDialog.transfer.type)
                    ? 'Брак/Отпадък'
                    : 'Централен склад')
                }
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                Артикули: {transferEmailSummary.itemsCount} • Стойност: {formatBGNCurrency(transferEmailSummary.totalValue)}
              </Typography>
            </Box>
          ) : null}
          <TextField
            label="Получатели"
            multiline
            minRows={3}
            fullWidth
            autoFocus
            value={transferEmailDialog.recipients}
            onChange={(e) => setTransferEmailDialog((prev) => ({ ...prev, recipients: e.target.value }))}
            placeholder="email@example.com, second@example.com"
            helperText="Разделете адресите със запетая, точка и запетая или нов ред"
            sx={{ mb: 2 }}
          />
          <TextField
            label="Допълнително съобщение (по избор)"
            multiline
            minRows={3}
            fullWidth
            value={transferEmailDialog.message}
            onChange={(e) => setTransferEmailDialog((prev) => ({ ...prev, message: e.target.value }))}
            placeholder="Добавете инструкции или бележка до получателите"
          />
          <Alert severity="info" sx={{ mt: 2 }}>
            Ще изпратите детайли за избрания трансфер, включително артикули и стойности с ДДС.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseTransferEmailDialog} disabled={transferEmailDialog.sending}>
            Отказ
          </Button>
          <Button
            variant="contained"
            startIcon={<SendIcon />}
            onClick={handleSendTransferEmail}
            disabled={transferEmailDialog.sending}
          >
            {transferEmailDialog.sending ? 'Изпращане...' : 'Изпрати'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Transfer Dialog */}
      {tabValue === 2 && (
        <>
          <Box sx={{ mb: 3 }}>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setStoreDialogOpen(true)}
            >
              Добави магазин
            </Button>
          </Box>

          <Grid container spacing={3}>
            {Array.isArray(stores) ? stores.map((store) => (
              <Grid item xs={12} sm={6} md={4} key={store._id}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                        <StoreIcon />
                      </Avatar>
                      <Typography variant="h6">{store.name}</Typography>
                    </Box>
                    
                    {store.address && (
                      <Typography variant="body2" gutterBottom>
                        📍 {store.address}
                      </Typography>
                    )}
                    
                    {store.city && (
                      <Typography variant="body2" gutterBottom>
                        🏙️ {store.city}
                      </Typography>
                    )}
                    
                    {store.phone && (
                      <Typography variant="body2" gutterBottom>
                        📞 {store.phone}
                      </Typography>
                    )}
                    
                    {store.manager && (
                      <Typography variant="body2" gutterBottom>
                        👤 Мениджър: {store.manager}
                      </Typography>
                    )}

                    <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => handleViewStoreInventory(store)}
                        disabled={!store._id}
                      >
                        Виж наличности
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            )) : null}
          </Grid>
        </>
      )}

      {/* Transfer Dialog */}
      <Dialog
        open={transferDialogOpen}
        onClose={() => setTransferDialogOpen(false)}
        maxWidth="lg"
        fullWidth
        scroll="paper"
        PaperProps={{
          sx: {
            width: '100%',
            maxHeight: { xs: '100%', md: '90vh' }
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6" component="span">
              {isEditingTransfer ? 'Редактирай трансфер' : 'Създай нов трансфер'}
            </Typography>
            {isEditingTransfer && editingTransferMeta?.transferNumber ? (
              <Chip 
                label={`№ ${editingTransferMeta.transferNumber}`}
                color="primary"
                size="small"
              />
            ) : null}
            {!isEditingTransfer && new Date().getMonth() === 11 && new Date().getDate() === 31 && (
              <Chip 
                label="🎆 Последен ден от годината!" 
                color="warning" 
                size="small" 
              />
            )}
          </Box>
        </DialogTitle>
        <DialogContent
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            maxHeight: { xs: 'calc(100vh - 120px)', md: 'calc(100vh - 180px)' },
            overflowY: 'auto',
            pr: { xs: 0, md: 1 }
          }}
        >
          {/* Warning for December 31st */}
          {new Date().getMonth() === 11 && new Date().getDate() === 31 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              <strong>Внимание!</strong> Това е последният ден от годината. 
              Номерацията на трансферите ще се нулира утре (01.01.{new Date().getFullYear() + 1}) 
              и ще започне отново от TR-{new Date().getFullYear() + 1}-0001.
              {new Date().getHours() >= 22 && (
                <><br /><strong>След 23:00 ч. създаването на нови трансфери ще бъде блокирано!</strong></>
              )}
            </Alert>
          )}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, flexShrink: 0 }}>
            <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6">Основни данни</Typography>
                <Chip label={`Артикули: ${transferTotals.rows}`} color="primary" variant="outlined" />
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel>От магазин</InputLabel>
                    <Select
                      value={transferForm.fromStore}
                      label="От магазин"
                      onChange={(e) => {
                        const nextStore = e.target.value;
                        setTransferForm(prev => ({
                          ...prev,
                          fromStore: nextStore,
                          items: prev.fromStore === nextStore
                            ? prev.items
                            : [createEmptyTransferItem()]
                        }));
                        setInventoryItem(createEmptyInventoryItem());
                      }}
                      renderValue={(value) => (value ? renderStoreValue(value) : renderStoreValue(''))}
                    >
                      <MenuItem value="">
                        <em>Склад</em>
                      </MenuItem>
                      {Array.isArray(stores) ? stores.map((store) => (
                        <MenuItem key={store._id} value={store._id}>
                          {store.name}
                        </MenuItem>
                      )) : null}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth required>
                    <InputLabel>Тип операция *</InputLabel>
                    <Select
                      value={transferForm.type}
                      label="Тип операция *"
                      onChange={(e) => setTransferForm(prev => ({
                        ...prev,
                        type: e.target.value,
                        toStore: ['writeoff', 'damaged', 'defective', 'lost'].includes(e.target.value) ? '' : prev.toStore
                      }))}
                    >
                      <MenuItem value="transfer">📦 Трансфер между магазини</MenuItem>
                      <MenuItem value="writeoff">🗑️ Изписване на брак</MenuItem>
                      <MenuItem value="damaged">💥 Счупена стока</MenuItem>
                      <MenuItem value="defective">🔧 Повредена стока</MenuItem>
                      <MenuItem value="lost">❓ Загубена стока</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                {transferForm.type === 'transfer' ? (
                  <>
                    <Grid item xs={12} md={6}>
                      <FormControl fullWidth required>
                        <InputLabel>До магазин</InputLabel>
                        <Select
                          value={transferForm.toStore}
                          label="До магазин"
                          onChange={(e) => setTransferForm(prev => ({ ...prev, toStore: e.target.value }))}
                          renderValue={(value) => (value ? renderStoreValue(value) : renderStoreValue(''))}
                        >
                          {Array.isArray(stores) ? stores
                            .filter(store => store && store._id && store._id !== transferForm.fromStore)
                            .map((store) => (
                              <MenuItem key={store._id} value={store._id}>
                                {store.name}
                              </MenuItem>
                            )) : null}
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <TextField
                        label="Бележки"
                        fullWidth
                        multiline
                        rows={3}
                        value={transferForm.notes}
                        onChange={(e) => setTransferForm(prev => ({ ...prev, notes: e.target.value }))}
                      />
                    </Grid>
                  </>
                ) : (
                  <Grid item xs={12}>
                    <TextField
                      label="Бележки"
                      fullWidth
                      multiline
                      rows={3}
                      value={transferForm.notes}
                      onChange={(e) => setTransferForm(prev => ({ ...prev, notes: e.target.value }))}
                    />
                  </Grid>
                )}
              </Grid>
            </Paper>

          </Box>

          <Box sx={{ flex: '1 1 auto', minHeight: 320, display: 'flex' }}>
            <Paper
              variant="outlined"
              sx={{
                p: 3,
                borderRadius: 3,
                flex: 1,
                minHeight: 320,
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6">Артикули в трансфера</Typography>
                <Chip label={`Редове: ${transferTotals.rows}`} />
              </Box>
              <TableContainer
                component={Box}
                ref={transferItemsContainerRef}
                sx={{
                  flexGrow: 1,
                  minHeight: { xs: 220, md: 280 },
                  maxHeight: { xs: 420, md: 560 },
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  overflowY: 'auto',
                  backgroundColor: 'background.paper'
                }}
              >
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Продукт</TableCell>
                      <TableCell>Наличност (източник)</TableCell>
                      <TableCell>Количество</TableCell>
                      <TableCell>Мярка</TableCell>
                      <TableCell align="right" sx={{ minWidth: 140 }}>Ед. цена (лв.)</TableCell>
                      <TableCell align="right">Стойност (лв.)</TableCell>
                      <TableCell>Забележка</TableCell>
                      <TableCell align="center">Действия</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {currentTransferItems.map((item, index) => {
                      const unitPrice = typeof item.unitPrice === 'number' && !Number.isNaN(item.unitPrice)
                        ? item.unitPrice
                        : resolveTransferItemUnitPrice(item);
                      const lineTotal = unitPrice * (Number(item.quantity) || 0);
                      const productCandidate = item.product?._id || item.productId || item.product;
                      const productDetails = item.productDetails
                        || (typeof item.product === 'object' ? item.product : getProductDetails(productCandidate));
                      const fallbackProductValue = (!productDetails && (item.productName || productCandidate))
                        ? {
                            _id: productCandidate,
                            id: productCandidate,
                            name: item.productName || getProductLabel(productCandidate)
                          }
                        : null;
                      const autocompleteValue = productDetails || fallbackProductValue || null;
                      const availableQuantity = getSourceProductQuantity(productCandidate);
                      const quantityValue = Number(item.quantity) || 0;
                      const hasInventoryInfo = typeof availableQuantity === 'number' && !Number.isNaN(availableQuantity);
                      const quantityError = hasInventoryInfo && quantityValue > availableQuantity;

                      return (
                        <TableRow hover key={`transfer-item-${item.id || index}`}>
                          <TableCell sx={{ minWidth: 220 }}>
                            <Autocomplete
                              options={transferProductOptions}
                              getOptionLabel={(option) => option?.name || 'Продукт'}
                              value={autocompleteValue}
                              loading={transferSourceInventoryLoading}
                              onChange={(e, newValue) => handleTransferItemProductChange(index, newValue)}
                              disabled={!transferForm.fromStore || transferSourceInventoryLoading}
                              isOptionEqualToValue={(option, value) => {
                                const optionId = option?._id || option?.id;
                                const valueId = value?._id || value?.id;
                                return optionId && valueId ? optionId === valueId : option === value;
                              }}
                              renderOption={(props, option) => {
                                const optionId = option?._id || option?.id;
                                const quantity = getSourceProductQuantity(optionId);
                                return (
                                  <Box component="li" {...props} sx={{ display: 'flex', flexDirection: 'column' }}>
                                    <Typography variant="body2">{option?.name || 'Продукт'}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                      Наличност: {quantity}
                                    </Typography>
                                  </Box>
                                );
                              }}
                              noOptionsText={transferForm.fromStore ? 'Няма налични артикули в този магазин' : 'Изберете магазин източник'}
                              renderInput={(params) => (
                                <TextField
                                  {...params}
                                  label="Продукт"
                                  size="small"
                                  margin="dense"
                                  inputRef={(node) => {
                                    const inputRef = params.InputProps?.ref;
                                    if (typeof inputRef === 'function') {
                                      inputRef(node);
                                    } else if (inputRef) {
                                      inputRef.current = node;
                                    }
                                    registerTransferProductInput(item.id, node);
                                  }}
                                  helperText={!transferForm.fromStore ? 'Първо изберете магазин източник' : undefined}
                                />
                              )}
                            />
                            {productDetails?.sku && (
                              <Typography variant="caption" color="text.secondary">
                                SKU: {productDetails.sku}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={hasInventoryInfo ? `${availableQuantity} ${item.unit || 'бр.'}` : '—'}
                              color={hasInventoryInfo && availableQuantity > 0 ? 'success' : 'default'}
                              size="small"
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              type="number"
                              size="small"
                              margin="dense"
                              value={quantityValue}
                              onChange={(e) => handleTransferItemFieldChange(index, 'quantity', e.target.value)}
                              onKeyDown={(event) => handleTransferQuantityKeyDown(index, event)}
                              inputProps={{ min: 0, step: 1 }}
                              error={quantityError}
                              helperText={hasInventoryInfo ? `Налични: ${availableQuantity}` : '—'}
                              fullWidth
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              margin="dense"
                              value={item.unit || 'бр.'}
                              onChange={(e) => handleTransferItemFieldChange(index, 'unit', e.target.value)}
                              fullWidth
                            >
                              {MEASURE_UNITS.map((unit) => (
                                <MenuItem key={`${unit}-${index}`} value={unit}>
                                  {unit.toUpperCase()}
                                </MenuItem>
                              ))}
                            </TextField>
                          </TableCell>
                          <TableCell align="right" sx={{ minWidth: 140 }}>
                            <TextField
                              type="text"
                              size="small"
                              margin="dense"
                              value={item.product ? formatTwoDecimals(unitPrice) : (item.unitPrice || '')}
                              onChange={(e) => handleTransferItemFieldChange(index, 'unitPrice', e.target.value)}
                              inputProps={{
                                inputMode: 'decimal',
                                pattern: '[0-9]*([.,][0-9]{0,2})?'
                              }}
                              fullWidth
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" fontWeight={600}>
                              {formatBGNCurrency(lineTotal)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              margin="dense"
                              value={item.reason || ''}
                              onChange={(e) => handleTransferItemFieldChange(index, 'reason', e.target.value)}
                              placeholder="Забележка (по избор)"
                              fullWidth
                            />
                          </TableCell>
                          <TableCell align="center">
                            <IconButton
                              color="error"
                              onClick={() => removeItemFromTransfer(index)}
                              disabled={currentTransferItems.length === 1}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      );
                    })}

                    {currentTransferItems.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8}>
                          <Alert severity="info" sx={{ my: 1 }}>
                            Няма добавени артикули за този трансфер. Попълнете първия ред и натиснете „Добави“.
                          </Alert>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  {currentTransferItems.length > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={5} sx={{ fontWeight: 600 }}>
                          Общо количество
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {transferTotals.totalQuantity}
                        </TableCell>
                        <TableCell colSpan={2} />
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={5} sx={{ fontWeight: 600 }}>
                          Артикули
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {currentTransferItems.length}
                        </TableCell>
                        <TableCell colSpan={2} />
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </TableContainer>
              <Box
                sx={{
                  mt: 2,
                  mb: 2,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  position: 'sticky',
                  bottom: 0,
                  backgroundColor: (theme) => theme.palette.background.paper,
                  py: 1,
                  borderTop: '1px solid',
                  borderColor: 'divider'
                }}
              >
                <Button
                  variant="contained"
                  size="medium"
                  startIcon={<AddIcon />}
                  onClick={handleQuickAddProductRow}
                  disabled={!transferForm.fromStore}
                >
                  Добави продукт
                </Button>
              </Box>
              <Divider sx={{ my: 2 }} />
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                <Typography variant="h6">
                  Финансово обобщение
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Данъчна основа
                  </Typography>
                  <Typography variant="body1" fontWeight={600}>
                    {formatTwoDecimals(transferTotals.subtotal)} лв.
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    ДДС ({VAT_PERCENT}%)
                  </Typography>
                  <Typography variant="body1" fontWeight={600}>
                    {formatTwoDecimals(transferTotals.vat)} лв.
                  </Typography>
                </Box>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body1" fontWeight={600}>
                    Сума за плащане
                  </Typography>
                  <Typography variant="h5" color="primary">
                    {formatTwoDecimals(transferTotals.totalWithVat)} лв.
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Стойностите се изчисляват автоматично за всички добавени артикули.
                </Typography>
              </Box>
            </Paper>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTransferDialogOpen(false)}>Отказ</Button>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: { xs: 'stretch', sm: 'flex-end' } }}>
            <Button
              variant="contained"
              onClick={handleSaveTransfer}
              disabled={isEditingTransfer && !isAdmin && !authLoading}
            >
              {isEditingTransfer ? 'Запази промените' : 'Създай трансфер'}
            </Button>
            {isEditingTransfer && !authLoading && !isAdmin ? (
              <Typography variant="caption" color="error">
                Само администратор може да запазва промените по трансфер.
              </Typography>
            ) : null}
          </Box>
        </DialogActions>
      </Dialog>

      {/* Store Dialog */}
      <Dialog open={storeDialogOpen} onClose={() => setStoreDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Добави нов магазин</DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                label="Име на магазин"
                fullWidth
                required
                value={storeForm.name}
                onChange={(e) => setStoreForm(prev => ({ ...prev, name: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Адрес"
                fullWidth
                value={storeForm.address}
                onChange={(e) => setStoreForm(prev => ({ ...prev, address: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Град"
                fullWidth
                value={storeForm.city}
                onChange={(e) => setStoreForm(prev => ({ ...prev, city: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Телефон"
                fullWidth
                value={storeForm.phone}
                onChange={(e) => setStoreForm(prev => ({ ...prev, phone: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Мениджър"
                fullWidth
                value={storeForm.manager}
                onChange={(e) => setStoreForm(prev => ({ ...prev, manager: e.target.value }))}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStoreDialogOpen(false)}>Отказ</Button>
          <Button variant="contained" onClick={handleCreateStore}>
            Създай магазин
          </Button>
        </DialogActions>
      </Dialog>

      {/* Inventory Update Dialog */}
      <Dialog open={inventoryDialogOpen} onClose={() => setInventoryDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Обнови наличност</DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <Autocomplete
                options={Array.isArray(products) ? products : []}
                getOptionLabel={(option) => option.name}
                value={inventoryItem.product}
                onChange={(e, newValue) => handleInventoryProductSelect(newValue)}
                renderInput={(params) => (
                  <TextField {...params} label="Продукт" fullWidth required />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Текуща наличност"
                type="number"
                fullWidth
                value={inventoryItem.currentQuantity ?? 0}
                InputProps={{ readOnly: true }}
                helperText="Обновява се автоматично за избрания магазин"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Добави бройки"
                type="number"
                fullWidth
                value={inventoryItem.quantity}
                onChange={(e) => setInventoryItem(prev => ({ ...prev, quantity: parseInt(e.target.value, 10) || 0 }))}
                inputProps={{ min: 0 }}
                helperText="Въведи броя артикули, които да се прибавят"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Минимум за поръчка"
                type="number"
                fullWidth
                value={inventoryItem.minStock}
                onChange={(e) => setInventoryItem(prev => ({ ...prev, minStock: parseInt(e.target.value, 10) || 1 }))}
                inputProps={{ min: 1 }}
                helperText="Използва се за аларми при ниска наличност"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInventoryDialogOpen(false)}>Отказ</Button>
          <Button variant="contained" onClick={handleUpdateInventory}>
            Обнови
          </Button>
        </DialogActions>
      </Dialog>

      {/* Store inventory details */}
      <Dialog open={storeInventoryDialogOpen} onClose={handleCloseStoreInventoryDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          Наличности за {storeInventoryStore?.name || 'магазин'}
        </DialogTitle>
        <DialogContent dividers>
          {storeInventoryLoading ? (
            <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={32} />
            </Box>
          ) : Array.isArray(storeInventoryItems) && storeInventoryItems.length > 0 ? (
            <>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Продукт</TableCell>
                        <TableCell align="right">Наличност</TableCell>
                        <TableCell align="right">Ед. цена с ДДС</TableCell>
                        <TableCell align="right">Стойност</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {storeInventoryItems.map((item) => {
                        const basePrice = Number(item.effectiveSellPrice ?? item.product?.sellPrice ?? 0);
                        const priceWithVat = basePrice > 0 ? basePrice * (1 + VAT_RATE) : 0;

                        return (
                          <TableRow key={item._id || `${item.product?._id}-${item.store?._id || 'store'}`}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>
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
                              {item.inventoryValue !== undefined ? `${Number(item.inventoryValue).toFixed(2)} лв.` : '—'}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                </Table>
              </TableContainer>

              {storeInventoryMeta && (
                <Box sx={{ mt: 2, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                  <Typography variant="body2">
                    Общо артикули: <strong>{storeInventoryMeta.totalProducts || storeInventoryItems.length}</strong>
                  </Typography>
                  <Typography variant="body2">
                    Общо количество: <strong>{storeInventoryMeta.totalQuantity ?? '-'}</strong>
                  </Typography>
                  <Typography variant="body2">
                    Стойност: <strong>{storeInventoryMeta.totalValue !== undefined ? `${Number(storeInventoryMeta.totalValue).toFixed(2)} лв.` : '-'}</strong>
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
          <Button onClick={handleCloseStoreInventoryDialog}>Затвори</Button>
        </DialogActions>
      </Dialog>

      {/* Alert Snackbar */}
      <Snackbar
        open={alert.open}
        autoHideDuration={3000}
        onClose={() => setAlert(prev => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={() => setAlert(prev => ({ ...prev, open: false }))} severity={alert.severity}>
          {alert.message}
        </Alert>
      </Snackbar>
      
      <Toaster 
        position="top-right"
        reverseOrder={false}
        gutter={8}
        toastOptions={{
          duration: 3000,
          style: {
            background: '#363636',
            color: '#fff',
          },
          success: {
            duration: 3000,
          },
        }}
      />
    </Box>
  );
};

export default Inventory