import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Card,
  CardContent,
  Grid,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControl,
  FormControlLabel,
  InputLabel,
  Select,
  Autocomplete,
  Alert,
  InputAdornment,
  Switch
} from '@mui/material';
import {
  PointOfSale as SalesIcon,
  Add as AddIcon,
  QrCodeScanner as ScannerIcon,
  ShoppingCart as CartIcon,
  Receipt as ReceiptIcon,
  Payment as PaymentIcon,
  Person as PersonIcon,
  AttachMoney as MoneyIcon,
  EuroSymbol as EuroIcon,
  Print as PrintIcon,
  Delete as DeleteIcon,
  Search as SearchIcon
} from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { useTheme as useAppTheme } from '../../context/ThemeContext';
import api from '../../services/api';
import BarcodeScanner from '../../components/BarcodeScanner/BarcodeScanner';
import crmService from '../../services/crmService';
import { MEASURE_UNITS, normalizeUnit as normalizeMeasureUnit } from '../../constants/measureUnits';

const DEFAULT_MEASURE_UNIT = MEASURE_UNITS[0];

const Sales = () => {
  const { user } = useAuth();
  const { darkMode } = useAppTheme();
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [storeInventoryMap, setStoreInventoryMap] = useState({});
  const [storeInventoryProducts, setStoreInventoryProducts] = useState({});
  const [customers, setCustomers] = useState([]);
  const [saleDialogOpen, setSaleDialogOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  
  // Sale form
  const [saleForm, setSaleForm] = useState({
    customer: null,
    store: '',
    items: [],
    paymentMethod: 'cash',
    notes: ''
  });
  const [useWalkInCustomer, setUseWalkInCustomer] = useState(false);
  const [walkInCustomer, setWalkInCustomer] = useState({
    name: '',
    phone: '',
    email: ''
  });
  const [highlightedCustomer, setHighlightedCustomer] = useState(null);
  const [highlightedProduct, setHighlightedProduct] = useState(null);
  const [cardDetails, setCardDetails] = useState({
    number: '',
    holder: '',
    expiry: '',
    cvv: ''
  });
  const [isSubmittingSale, setIsSubmittingSale] = useState(false);
  
  const [cartItem, setCartItem] = useState({
    product: null,
    quantity: 1,
    discount: 0,
    unitOfMeasure: DEFAULT_MEASURE_UNIT,
    unitPrice: 0
  });
  
  const [newCustomer, setNewCustomer] = useState({
    type: 'individual',
    name: '',
    email: '',
    phone: '',
    address: {
      street: '',
      city: '',
      postalCode: '',
      country: 'България'
    },
    taxNumber: '',
    contactPerson: ''
  });
  const [selectedSale, setSelectedSale] = useState(null);
  const [saleDetailsOpen, setSaleDetailsOpen] = useState(false);
  const [salesSearchTerm, setSalesSearchTerm] = useState('');
  const userRole = (user?.role || '').toLowerCase();
  const allowedSalesRoles = new Set(['admin', 'manager', 'employee']);
  const canManageSales = !!user && allowedSalesRoles.has(userRole);
  const canDeleteSales = userRole === 'admin' || userRole === 'manager';
  const isGuest = userRole === 'guest';

  const palette = useMemo(() => ({
    surface: darkMode ? '#101418' : '#f5f5f5',
    paper: darkMode ? '#1e1e1e' : '#ffffff',
    border: darkMode ? 'rgba(255,255,255,0.12)' : '#e0e0e0',
    text: darkMode ? '#f5f5f5' : '#212121',
    textMuted: darkMode ? '#b0bec5' : '#616161',
    accent: darkMode ? '#90caf9' : '#1976d2'
  }), [darkMode]);

  const searchFieldStyle = useMemo(() => ({
    padding: '12px 18px',
    borderRadius: 14,
    border: `2px solid ${palette.accent}`,
    background: darkMode ? 'rgba(144,202,249,0.12)' : 'rgba(25,118,210,0.08)',
    color: palette.text,
    fontSize: '1rem',
    fontWeight: 500,
    minWidth: 320,
    outline: 'none',
    transition: 'border 0.2s ease, box-shadow 0.2s ease',
    '&:focus': {
      borderColor: palette.accent,
      boxShadow: `0 0 0 3px ${darkMode ? 'rgba(144,202,249,0.25)' : 'rgba(25,118,210,0.25)'}`
    },
    '&::placeholder': {
      color: palette.textMuted
    }
  }), [palette, darkMode]);

  const EUR_TO_BGN_RATE = 1.95583;
  const EUR_RATE = 1 / EUR_TO_BGN_RATE; // BGN to EUR (1 BGN = 0.51129 EUR)
  const VAT_PERCENT = 20;
  const VAT_RATE = VAT_PERCENT / 100;

  const normalizeId = (value) => {
    if (value === undefined || value === null) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'object') {
      if (typeof value._id === 'string') {
        return value._id;
      }
      if (value._id && typeof value._id.toString === 'function') {
        return value._id.toString();
      }
      if (typeof value.id === 'string') {
        return value.id;
      }
      if (value.id && typeof value.id.toString === 'function') {
        return value.id.toString();
      }
    }
    if (typeof value.toString === 'function') {
      const normalized = value.toString();
      return normalized === '[object Object]' ? '' : normalized;
    }
    return '';
  };

  const sanitizeQuantity = (value) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return 0;
    }
    return numeric;
  };

  const getStoreStock = useCallback((product, storeId) => {
    if (!product) {
      return 0;
    }
    const normalizedStoreId = normalizeId(storeId);
    const normalizedProductId = normalizeId(product._id || product.productId || product.id);
    const entries = Array.isArray(product.inventoryByStore) ? product.inventoryByStore : [];

    if (normalizedStoreId) {
      if (entries.length) {
        const match = entries.find((entry) => normalizeId(entry.storeId || entry.store?._id || entry.store) === normalizedStoreId);
        if (match) {
          return sanitizeQuantity(match.quantity);
        }
      }
      if (normalizedProductId && storeInventoryMap[normalizedStoreId]) {
        const fallbackQuantity = storeInventoryMap[normalizedStoreId][normalizedProductId];
        if (fallbackQuantity !== undefined) {
          return sanitizeQuantity(fallbackQuantity);
        }
      }

      return 0;
    }

    if (entries.length) {
      const total = entries.reduce((sum, entry) => sum + sanitizeQuantity(entry.quantity), 0);
      if (total) {
        return total;
      }
    }

    return sanitizeQuantity(product.stock ?? product.quantity);
  }, [storeInventoryMap]);

  const getStoreInventoryEntry = useCallback((product, storeId) => {
    const normalizedStoreId = normalizeId(storeId);
    if (!product || !normalizedStoreId) {
      return null;
    }

    if (Array.isArray(product.inventoryByStore) && product.inventoryByStore.length) {
      const match = product.inventoryByStore.find((entry) => normalizeId(entry.storeId || entry.store?._id || entry.store) === normalizedStoreId);
      if (match) {
        return match;
      }
    }

    const normalizedProductId = normalizeId(product._id || product.productId || product.id);
    if (normalizedProductId && storeInventoryMap[normalizedStoreId]) {
      const quantity = storeInventoryMap[normalizedStoreId][normalizedProductId];
      if (quantity !== undefined) {
        return {
          storeId: normalizedStoreId,
          quantity,
          minStock: 0
        };
      }
    }

    const fallbackStoreId = normalizeId(product.storeId || product.store?._id || product.store);
    if (fallbackStoreId && fallbackStoreId === normalizedStoreId) {
      return {
        storeId: fallbackStoreId,
        quantity: product.stock ?? product.quantity ?? product.totalStock ?? 0,
        minStock: product.minStock ?? 0
      };
    }

    return null;
  }, [storeInventoryMap]);

  const productBelongsToStore = useCallback((product, storeId) => {
    return !!getStoreInventoryEntry(product, storeId);
  }, [getStoreInventoryEntry]);

  const roundCurrency = (value) => Number((Number(value) || 0).toFixed(2));

  const calculatePriceBreakdown = (priceWithVat, quantity = 1, discountPct = 0) => {
    const safePrice = Number(priceWithVat) || 0;
    const qty = Number(quantity) || 1;
    const discountMultiplier = 1 - (Number(discountPct) || 0) / 100;
    const unitGross = safePrice * discountMultiplier;
    const lineGross = unitGross * qty;
    const netLine = lineGross / (1 + VAT_RATE);
    const vatLine = lineGross - netLine;

    return {
      unitGross: roundCurrency(unitGross),
      lineGross: roundCurrency(lineGross),
      net: roundCurrency(netLine),
      vat: roundCurrency(vatLine)
    };
  };

  const buildCartItem = ({ product, quantity, price, discount = 0, loyaltyDiscount = false, unitOfMeasure }) => {
    const breakdown = calculatePriceBreakdown(price, quantity, discount);
    return {
      product,
      quantity,
      baseUnitPrice: roundCurrency(price),
      unitPrice: breakdown.unitGross,
      discount,
      finalPrice: breakdown.unitGross,
      net: breakdown.net,
      vat: breakdown.vat,
      totalPrice: breakdown.lineGross,
      loyaltyDiscount,
      unitOfMeasure: normalizeMeasureUnit(unitOfMeasure || product?.unitOfMeasure || DEFAULT_MEASURE_UNIT)
    };
  };

  const cartPreviewBreakdown = cartItem.product
    ? calculatePriceBreakdown(
        cartItem.unitPrice ?? cartItem.product.sellPrice ?? 0,
        cartItem.quantity,
        cartItem.discount
      )
    : null;
  const cartPreviewQuantity = Math.max(Number(cartItem.quantity) || 1, 1);
  const cartPreviewNetUnit = cartPreviewBreakdown
    ? roundCurrency(cartPreviewBreakdown.net / cartPreviewQuantity)
    : 0;
  const cartItemAvailableStock = cartItem.product ? getStoreStock(cartItem.product, saleForm.store) : 0;
  const cartItemUnitLabel = normalizeMeasureUnit(cartItem.unitOfMeasure || cartItem.product?.unitOfMeasure || DEFAULT_MEASURE_UNIT);

  const productsForSelectedStore = useMemo(() => {
    if (!saleForm.store) {
      return products;
    }

    const normalizedStoreId = normalizeId(saleForm.store);
    if (!normalizedStoreId) {
      return products;
    }

    const filtered = products.filter((product) => productBelongsToStore(product, normalizedStoreId));
    if (filtered.length > 0) {
      return filtered;
    }
    const cachedInventoryProducts = storeInventoryProducts[normalizedStoreId] || [];
    if (cachedInventoryProducts.length > 0) {
      return cachedInventoryProducts;
    }

    const inventoryLoaded = Object.prototype.hasOwnProperty.call(storeInventoryMap, normalizedStoreId) ||
      Object.prototype.hasOwnProperty.call(storeInventoryProducts, normalizedStoreId);
    if (!inventoryLoaded) {
      return products;
    }

    return [];
  }, [products, saleForm.store, productBelongsToStore, storeInventoryMap, storeInventoryProducts]);

  const currentCartProductId = cartItem.product ? normalizeId(cartItem.product._id) : null;

  useEffect(() => {
    if (!cartItem.product) {
      return;
    }
    if (getStoreStock(cartItem.product, saleForm.store) > 0) {
      return;
    }
    setCartItem({ product: null, quantity: 1, discount: 0, unitPrice: 0, unitOfMeasure: DEFAULT_MEASURE_UNIT });
  }, [saleForm.store, currentCartProductId, productsForSelectedStore, getStoreStock]);

  const getInventoryAwareProduct = useCallback((incomingProduct) => {
    if (!incomingProduct) {
      return incomingProduct;
    }
    if (Array.isArray(incomingProduct.inventoryByStore) && incomingProduct.inventoryByStore.length) {
      return incomingProduct;
    }
    const normalizedIncomingId = normalizeId(incomingProduct._id);
    const cachedMatch = products.find((product) => {
      const matchesId = normalizedIncomingId && normalizeId(product._id) === normalizedIncomingId;
      const matchesBarcode = incomingProduct.barcode && product.barcode && product.barcode === incomingProduct.barcode;
      return matchesId || matchesBarcode;
    });
    if (!cachedMatch) {
      return incomingProduct;
    }
    return {
      ...cachedMatch,
      ...incomingProduct,
      inventoryByStore: cachedMatch.inventoryByStore || incomingProduct.inventoryByStore || []
    };
  }, [products]);

  useEffect(() => {
    fetchSales();
    fetchProducts();
    fetchStores();
    fetchCustomers();
  }, []);

  useEffect(() => {
    const selectedStoreId = saleForm.store;
    if (!selectedStoreId) {
      return;
    }

    let isCancelled = false;

    const loadInventory = async () => {
      try {
        const response = await api.get(`/api/v1/inventory/${selectedStoreId}`);
        if (response.data?.success) {
          const entries = Array.isArray(response.data.data) ? response.data.data : [];
          const mappedInventory = entries.reduce((acc, entry) => {
            const productId = normalizeId(entry?.product?._id || entry?.product);
            if (!productId) {
              return acc;
            }
            acc[productId] = sanitizeQuantity(entry?.quantity);
            return acc;
          }, {});

          const inventoryProducts = entries
            .map((entry) => getInventoryAwareProduct(entry?.product))
            .filter(Boolean);

          if (!isCancelled) {
            setStoreInventoryMap((prev) => ({
              ...prev,
              [selectedStoreId]: mappedInventory
            }));

            setStoreInventoryProducts((prev) => ({
              ...prev,
              [selectedStoreId]: inventoryProducts
            }));
          }
        }
      } catch (error) {
        if (!isCancelled) {
          console.error(`Error fetching inventory for store ${selectedStoreId}:`, error);
        }
      }
    };

    loadInventory();

    return () => {
      isCancelled = true;
    };
  }, [saleForm.store, getInventoryAwareProduct]);

  useEffect(() => {
    if (useWalkInCustomer) {
      setHighlightedCustomer(null);
    }
  }, [useWalkInCustomer]);

  const fetchSales = async () => {
    try {
      const response = await api.get('/api/v1/orders?type=sale');
      if (response.data.success) {
        setSales(Array.isArray(response.data.data) ? response.data.data : []);
      }
    } catch (error) {
      console.error('Error fetching sales:', error);
      setSales([]); // Fallback to empty array
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await api.get('/api/v1/products', {
        params: {
          page: 1,
          limit: 50000,
          isActive: 'all'
        }
      });
      if (response.data.success) {
        setProducts(response.data.data.products);
      }
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const fetchStores = async () => {
    try {
      const response = await api.get('/api/v1/stores');
      if (response.data.success) {
        const storesArray = response.data.data.stores || [];
        setStores(storesArray);

        const inventoryMap = storesArray.reduce((acc, store) => {
          const storeId = normalizeId(store?._id);
          if (!storeId) {
            return acc;
          }
          const entries = Array.isArray(store.inventory) ? store.inventory : [];
          if (!entries.length) {
            return acc;
          }

          const storeProducts = entries.reduce((storeAcc, item) => {
            const productId = normalizeId(item?.product?._id || item?.product);
            if (!productId) {
              return storeAcc;
            }
            const qty = sanitizeQuantity(item?.quantity);
            storeAcc[productId] = qty;
            return storeAcc;
          }, {});

          if (Object.keys(storeProducts).length > 0) {
            acc[storeId] = storeProducts;
          }
          return acc;
        }, {});
        const inventoryProductsMap = storesArray.reduce((acc, store) => {
          const storeId = normalizeId(store?._id);
          if (!storeId) {
            return acc;
          }
          const entries = Array.isArray(store.inventory) ? store.inventory : [];
          const productList = entries
            .map((entry) => getInventoryAwareProduct(entry?.product))
            .filter(Boolean);
          if (productList.length > 0) {
            acc[storeId] = productList;
          }
          return acc;
        }, {});

        setStoreInventoryMap(inventoryMap);
        setStoreInventoryProducts((prev) => ({
          ...inventoryProductsMap,
          ...prev
        }));
      }
    } catch (error) {
      console.error('Error fetching stores:', error);
    }
  };

  const fetchCustomers = async () => {
    try {
      const response = await fetch('/api/v1/customers');
      const data = await response.json();
      if (data.success && Array.isArray(data.data)) {
        setCustomers(data.data);
      } else {
        setCustomers([]);
      }
    } catch (error) {
      console.error('Error fetching customers:', error);
      setCustomers([]);
    }
  };

  const filteredSales = useMemo(() => {
    if (!Array.isArray(sales)) {
      return [];
    }
    const term = salesSearchTerm.trim().toLowerCase();
    if (!term) {
      return sales;
    }
    return sales.filter((sale) => {
      if (!sale) {
        return false;
      }
      const resolvedCustomer = sale.customer && typeof sale.customer === 'object'
        ? sale.customer
        : (sale.customerSnapshot && typeof sale.customerSnapshot === 'object'
            ? sale.customerSnapshot
            : null);
      const productFields = Array.isArray(sale.items)
        ? sale.items.flatMap((item) => [
            item?.product?.name,
            item?.product?.model,
            item?.product?.barcode
          ])
        : [];

      const fields = [
        sale.orderNumber,
        sale.store?.name,
        sale.salesperson,
        sale.paymentMethod,
        sale.paymentStatus,
        resolvedCustomer?.name,
        resolvedCustomer?.phone,
        resolvedCustomer?.email,
        sale.customerName,
        sale.customerPhone,
        sale.customerEmail,
        sale.notes,
        ...productFields
      ];

      return fields
        .filter((value) => value !== undefined && value !== null)
        .some((value) => value.toString().toLowerCase().includes(term));
    });
  }, [sales, salesSearchTerm]);

  React.useEffect(() => {
    if (!canManageSales) {
      setSaleDialogOpen(false);
      setSaleDetailsOpen(false);
      setSelectedSale(null);
    }
  }, [canManageSales]);

  const handleOpenSaleDetails = (sale) => {
    if (!canManageSales) {
      alert('Нямате такива права.');
      return;
    }
    if (!sale) {
      return;
    }
    setSelectedSale(sale);
    setSaleDetailsOpen(true);
  };

  const handleCloseSaleDetails = () => {
    setSaleDetailsOpen(false);
    setSelectedSale(null);
  };

  const handleStoreSelection = (storeId) => {
    const normalizedStoreId = storeId || '';
    const isChangingStore = saleForm.store !== normalizedStoreId;
    const hasItems = saleForm.items.length > 0;
    const shouldResetItems = isChangingStore && hasItems;

    if (shouldResetItems) {
      alert('При смяна на магазина избраните продукти се изчистват.');
    }

    setSaleForm((prev) => ({
      ...prev,
      store: normalizedStoreId,
      items: shouldResetItems ? [] : prev.items
    }));

    setCartItem((prev) => {
      if (!prev.product) {
        return { ...prev, product: null, unitOfMeasure: DEFAULT_MEASURE_UNIT };
      }
      const availableStock = getStoreStock(prev.product, normalizedStoreId);
      if (availableStock <= 0) {
        return { product: null, quantity: 1, discount: 0, unitPrice: 0, unitOfMeasure: DEFAULT_MEASURE_UNIT };
      }
      return prev;
    });
  };

  const handleCreateCustomer = async () => {
    try {
      if (!newCustomer.name) {
        alert('Въведете име на клиента');
        return;
      }

      const response = await crmService.createCustomer(newCustomer);
      if (response.success) {
        // Refresh customers list
        await fetchCustomers();
        
        // Set the new customer as selected
        setSaleForm(prev => ({ ...prev, customer: response.data }));
        
        // Close dialog and reset form
        setCustomerDialogOpen(false);
        setNewCustomer({
          type: 'individual',
          name: '',
          email: '',
          phone: '',
          address: {
            street: '',
            city: '',
            postalCode: '',
            country: 'България'
          },
          taxNumber: '',
          contactPerson: ''
        });
        
        alert('Клиентът е добавен успешно!');
      }
    } catch (error) {
      console.error('Error creating customer:', error);
      alert('Грешка при създаване на клиент');
    }
  };

  

  const handleBarcodeScanned = async (barcode) => {
    try {
      // Search for product by barcode
      const response = await api.get(`/api/v1/products/barcode/${barcode}`);
      if (response.data.success && response.data.data) {
        const resolvedProduct = getInventoryAwareProduct(response.data.data);
        const availableStock = getStoreStock(resolvedProduct, saleForm.store);
        const productUnitLabel = normalizeMeasureUnit(resolvedProduct.unitOfMeasure || DEFAULT_MEASURE_UNIT);

        if (availableStock <= 0) {
          alert('Няма наличност за избрания магазин.');
          return;
        }

        // Check if product is already in cart
        const existingItemIndex = saleForm.items.findIndex(item => item.product?._id === resolvedProduct._id);

        if (existingItemIndex >= 0) {
          // Increase quantity of existing item and recompute totals
          let stockExceeded = false;
          setSaleForm(prev => ({
            ...prev,
            items: prev.items.map((item, index) => {
              if (index !== existingItemIndex) {
                return item;
              }

              const newQuantity = item.quantity + 1;
              if (newQuantity > availableStock) {
                stockExceeded = true;
                return item;
              }

              const breakdown = calculatePriceBreakdown(
                item.baseUnitPrice ?? resolvedProduct.sellPrice,
                newQuantity,
                item.discount || 0
              );

              return {
                ...item,
                quantity: newQuantity,
                unitPrice: breakdown.unitGross,
                finalPrice: breakdown.unitGross,
                net: breakdown.net,
                vat: breakdown.vat,
                totalPrice: breakdown.lineGross,
                baseUnitPrice: item.baseUnitPrice ?? resolvedProduct.sellPrice,
                unitOfMeasure: normalizeMeasureUnit(item.unitOfMeasure || resolvedProduct.unitOfMeasure || DEFAULT_MEASURE_UNIT)
              };
            })
          }));

          if (stockExceeded) {
            alert(`Недостатъчна наличност. Налично: ${availableStock} ${productUnitLabel}`);
            return;
          }

          alert(`Увеличено количество на "${resolvedProduct.name}" в кошницата`);
        } else {
          // Add new item to cart
          const newItem = buildCartItem({
            product: resolvedProduct,
            quantity: 1,
            price: resolvedProduct.sellPrice,
            discount: 0,
            unitOfMeasure: resolvedProduct.unitOfMeasure
          });

          setSaleForm(prev => ({
            ...prev,
            items: [...prev.items, newItem]
          }));
          alert(`Добавен продукт "${resolvedProduct.name}" в кошницата`);
        }

        // Close scanner after successful scan
        setScannerOpen(false);
      } else {
        alert(`Продукт с баркод "${barcode}" не е намерен в системата`);
      }
    } catch (error) {
      console.error('Error searching product by barcode:', error);
      alert(`Грешка при търсене на продукт с баркод "${barcode}"`);
    }
  };

  const addItemToCart = () => {
    if (!cartItem.product || cartItem.quantity <= 0) {
      alert('Изберете продукт и количество');
      return;
    }

    // Check if product exists
    if (!cartItem.product) {
      alert('Продуктът не е зареден правилно');
      return;
    }

    const availableStock = getStoreStock(cartItem.product, saleForm.store);

    // Check stock availability
    if (cartItem.quantity > availableStock) {
      alert(`Недостатъчна наличност. Налично: ${availableStock} ${cartItemUnitLabel}`);
      return;
    }

    const price = Number(cartItem.unitPrice ?? cartItem.product.sellPrice ?? 0);
    if (!Number.isFinite(price) || price <= 0) {
      alert('Въведете валидна продажна цена');
      return;
    }
    
    // Use manual discount only (no automatic loyalty discount)
    const finalDiscount = Number(cartItem.discount || 0);
    const newItem = buildCartItem({
      product: cartItem.product,
      quantity: cartItem.quantity,
      price,
      discount: finalDiscount,
      loyaltyDiscount: false,
      unitOfMeasure: cartItem.unitOfMeasure
    });

    setSaleForm(prev => ({
      ...prev,
      items: [...prev.items, newItem]
    }));

    setCartItem({ product: null, quantity: 1, discount: 0, unitPrice: 0, unitOfMeasure: DEFAULT_MEASURE_UNIT });
  };

  const removeItemFromCart = (index) => {
    setSaleForm(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const calculateTotal = () => {
    return roundCurrency(saleForm.items.reduce((sum, item) => sum + (item.totalPrice || 0), 0));
  };

  const calculateNetTotal = () => {
    return roundCurrency(saleForm.items.reduce((sum, item) => sum + (item.net || 0), 0));
  };

  const calculateVatTotal = () => {
    return roundCurrency(saleForm.items.reduce((sum, item) => sum + (item.vat || 0), 0));
  };

  const getSaleProductSummary = (sale = {}) => {
    const items = Array.isArray(sale.items) ? sale.items : [];
    if (!items.length) {
      return 'Няма продукти';
    }

    return items
      .map((item) => {
        const product = item?.product;
        const baseName = typeof product === 'object' && product !== null
          ? (product.name || product.title || product.code || product.sku)
          : null;
        const fallbackName = item?.productName || item?.name || item?.title || (typeof product === 'string' ? product : null);
        const displayName = baseName || fallbackName || 'Продукт';
        const quantity = Number(item?.quantity) || 1;
        const unitLabel = normalizeMeasureUnit(item?.unitOfMeasure || product?.unitOfMeasure || DEFAULT_MEASURE_UNIT);
        return `${quantity} ${unitLabel} × ${displayName}`;
      })
      .join(', ');
  };

  const resolveProductName = (item = {}) => {
    const product = item.product;
    if (product && typeof product === 'object') {
      return product.name || product.title || product.model || product.code || product.sku || 'Продукт';
    }
    if (typeof product === 'string') {
      return product;
    }
    return item.productName || item.name || item.title || 'Продукт';
  };

  const getSaleCustomerInfo = (sale = {}) => {
    const rawCustomer = sale?.customer && typeof sale.customer === 'object'
      ? sale.customer
      : (sale?.customerSnapshot && typeof sale.customerSnapshot === 'object'
          ? sale.customerSnapshot
          : null);
    if (rawCustomer) {
      const composedName = [rawCustomer.firstName, rawCustomer.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();
      return {
        name: rawCustomer.name || composedName || rawCustomer.company || '',
        email: rawCustomer.email || sale.customerEmail || '',
        phone: rawCustomer.phone || sale.customerPhone || ''
      };
    }
    return {
      name: typeof sale.customerSnapshot?.name === 'string'
        ? sale.customerSnapshot.name
        : (typeof sale.customerName === 'string' ? sale.customerName : ''),
      email: typeof sale.customerSnapshot?.email === 'string'
        ? sale.customerSnapshot.email
        : (typeof sale.customerEmail === 'string' ? sale.customerEmail : ''),
      phone: typeof sale.customerSnapshot?.phone === 'string'
        ? sale.customerSnapshot.phone
        : (typeof sale.customerPhone === 'string' ? sale.customerPhone : '')
    };
  };

  const getSaleCustomerLabel = (sale = {}) => {
    const info = getSaleCustomerInfo(sale);
    return info.name || info.email || info.phone || '';
  };

  const handleCustomerAutocompleteKeyDown = (event) => {
    if (event.key === 'Tab' && highlightedCustomer && !useWalkInCustomer) {
      setSaleForm(prev => ({ ...prev, customer: highlightedCustomer }));
    }
  };

  const handleProductAutocompleteKeyDown = (event) => {
    if (event.key === 'Tab' && highlightedProduct) {
      setCartItem(prev => ({
        ...prev,
        product: highlightedProduct,
        quantity: 1,
        discount: 0,
        unitPrice: Number(highlightedProduct?.sellPrice || highlightedProduct?.price || 0),
        unitOfMeasure: normalizeMeasureUnit(highlightedProduct?.unitOfMeasure || DEFAULT_MEASURE_UNIT)
      }));
    }
  };

  const handleMenuItemTabSelection = (event, value, setter) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      setter(value);
    }
  };

  const formatPrice = (price, currency = 'BGN') => {
    const safePrice = isNaN(price) || price === null || price === undefined ? 0 : Number(price);
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: currency === 'EUR' ? 'EUR' : 'BGN'
    }).format(safePrice);
  };

  const normalizeAmount = (value) => {
    const num = Number(value);
    return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
  };

  const getSaleTotals = (sale = {}) => {
    const itemsSubtotal = Array.isArray(sale.items)
      ? sale.items.reduce((sum, item) => {
          const raw = item.total ?? item.totalPrice ?? ((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0));
          const normalized = Number(raw);
          return sum + (Number.isFinite(normalized) ? normalized : 0);
        }, 0)
      : 0;

    const subtotalCandidate = sale.subtotal ?? sale.subTotal ?? itemsSubtotal;
    const subtotal = normalizeAmount(subtotalCandidate);
    const taxCandidate = sale.taxAmount ?? sale.tax ?? (subtotal * 0.20);
    const tax = normalizeAmount(taxCandidate);
    const totalCandidate = sale.totalAmount ?? sale.total ?? (subtotal + tax);
    const total = normalizeAmount(totalCandidate);

    return { subtotal, tax, total };
  };

  const sanitizeCardNumber = (value = '') => value.replace(/[^0-9]/g, '');

  const validateCardDetails = () => {
    if (saleForm.paymentMethod !== 'card') {
      return null;
    }

    const cardNumber = sanitizeCardNumber(cardDetails.number);
    if (cardNumber.length < 12 || cardNumber.length > 19) {
      throw new Error('Въведете номер на карта между 12 и 19 цифри');
    }

    const holder = (cardDetails.holder || '').trim();
    if (holder.length < 3) {
      throw new Error('Въведете име на картодържателя');
    }

    const cvv = (cardDetails.cvv || '').trim();
    if (!/^[0-9]{3,4}$/.test(cvv)) {
      throw new Error('CVV трябва да е 3 или 4 цифри');
    }

    const expiryRaw = (cardDetails.expiry || '').trim();
    const expiryMatch = expiryRaw.match(/^([0-9]{2})\/?([0-9]{2}|[0-9]{4})$/);
    if (!expiryMatch) {
      throw new Error('Срокът трябва да е във формат MM/YY');
    }
    const month = Number(expiryMatch[1]);
    let year = Number(expiryMatch[2]);
    if (month < 1 || month > 12) {
      throw new Error('Невалиден месец на изтичане');
    }
    if (year < 100) {
      year += 2000;
    }
    const expiryDate = new Date(year, month, 0); // последният ден на месеца
    if (expiryDate < new Date()) {
      throw new Error('Картата е изтекла');
    }

    const normalizedExpiry = `${expiryMatch[1]}/${String(year).slice(-2)}`;

    return {
      cardNumber,
      cardHolder: holder,
      expiry: normalizedExpiry,
      cvv
    };
  };

  const processCardPayment = async (amount) => {
    if (saleForm.paymentMethod !== 'card') {
      return null;
    }

    const validatedCard = validateCardDetails();
    const payload = {
      ...validatedCard,
      amount,
      currency: 'BGN'
    };

    const response = await api.post('/api/v1/payments/card', payload);
    if (!response.data?.success) {
      throw new Error(response.data?.message || 'Плащането с карта беше отказано');
    }

    const paymentResult = response.data.data;
    if (!paymentResult || paymentResult.status !== 'approved') {
      throw new Error('Плащането с карта не беше одобрено');
    }

    return paymentResult;
  };

  const handleCreateSale = async () => {
    if (!canManageSales) {
      alert('Нямате такива права.');
      return;
    }
    if (isSubmittingSale) return;
    try {
      if (saleForm.items.length === 0) {
        alert('Добавете поне един продукт');
        return;
      }

      if (!saleForm.customer && !useWalkInCustomer) {
        alert('Изберете клиент или въведете име за бърза продажба');
        return;
      }

      const trimmedWalkInName = walkInCustomer.name.trim();
      if (useWalkInCustomer && !trimmedWalkInName) {
        alert('Въведете име на клиента за касовата бележка');
        return;
      }

      setIsSubmittingSale(true);
      const customerPayload = useWalkInCustomer
        ? {
            name: trimmedWalkInName,
            phone: walkInCustomer.phone.trim() || undefined,
            email: walkInCustomer.email.trim() || undefined,
            address: {},
            isWalkIn: true
          }
        : saleForm.customer
          ? {
              _id: saleForm.customer._id || saleForm.customer.id,
              name: saleForm.customer.name,
              email: saleForm.customer.email,
              phone: saleForm.customer.phone,
              address: saleForm.customer.address,
              loyaltyTier: saleForm.customer.loyaltyTier
            }
          : null;

      if (!customerPayload) {
        alert('Клиентът е задължителен за създаване на продажба');
        setIsSubmittingSale(false);
        return;
      }

      let paymentRecord = null;
      if (saleForm.paymentMethod === 'card') {
        paymentRecord = await processCardPayment(calculateTotal());
      }

      const orderData = {
        type: 'sale',
        store: saleForm.store,
        customer: customerPayload,
        items: saleForm.items.map(item => {
          const quantity = Number(item.quantity) || 1;
          const baseUnitGross = item.baseUnitPrice ?? item.unitPrice ?? 0;
          const unitPriceNet = roundCurrency(baseUnitGross / (1 + VAT_RATE));
          return {
            product: item.product?._id,
            quantity,
            unitOfMeasure: normalizeMeasureUnit(item.unitOfMeasure || item.product?.unitOfMeasure || DEFAULT_MEASURE_UNIT),
            unitPrice: unitPriceNet,
            price: unitPriceNet,
            discount: item.discount || 0,
            loyaltyDiscount: item.loyaltyDiscount || false,
            finalPrice: item.totalPrice,
            unitPriceGross: item.unitPrice,
            lineNetTotal: item.net,
            lineVatTotal: item.vat,
            lineGrossTotal: item.totalPrice
          };
        }),
        paymentMethod: saleForm.paymentMethod,
        notes: saleForm.notes,
        total: calculateTotal(),
        subtotal: calculateNetTotal(),
        taxAmount: calculateVatTotal(),
        salesperson: user?.firstName && user?.lastName 
          ? `${user.firstName} ${user.lastName}` 
          : user?.email || 'Неизвестен'
      };

      if (paymentRecord?.transactionId) {
        orderData.cardTransactionId = paymentRecord.transactionId;
      }

      const response = await api.post('/api/v1/orders', orderData);
      
      if (response.data.success) {
        // Update customer total spent if customer exists
        if (!useWalkInCustomer && saleForm.customer && (saleForm.customer.id || saleForm.customer._id)) {
          try {
            const updatedCustomer = {
              ...saleForm.customer,
              totalSpent: (saleForm.customer.totalSpent || 0) + calculateTotal(),
              totalOrders: (saleForm.customer.totalOrders || 0) + 1,
              lastOrderDate: new Date()
            };
            
            // Update loyalty tier based on new spending
            const newTotalSpent = updatedCustomer.totalSpent;
            if (newTotalSpent >= 25000) updatedCustomer.loyaltyTier = 'platinum';
            else if (newTotalSpent >= 10000) updatedCustomer.loyaltyTier = 'gold';
            else if (newTotalSpent >= 5000) updatedCustomer.loyaltyTier = 'silver';
            else updatedCustomer.loyaltyTier = 'bronze';
            
            await crmService.updateCustomer(saleForm.customer.id || saleForm.customer._id, updatedCustomer);
            await fetchCustomers(); // Refresh customer data
          } catch (error) {
            console.error('Error updating customer:', error);
          }
        }
        
        // Refresh sales list
        await fetchSales();
        
        // Reset form
        setSaleDialogOpen(false);
        setSaleForm({
          customer: null,
          store: '',
          items: [],
          paymentMethod: 'cash',
          notes: ''
        });
        setUseWalkInCustomer(false);
        setWalkInCustomer({ name: '', phone: '', email: '' });
        setCardDetails({ number: '', holder: '', expiry: '', cvv: '' });

        alert('Продажбата е записана успешно!');
      }
    } catch (error) {
      console.error('Error creating sale:', error);
      const message = error.response?.data?.message || error.message || 'Грешка при записване на продажбата';
      alert(message);
    } finally {
      setIsSubmittingSale(false);
    }
  };

  const printReceipt = (sale) => {
    if (!canManageSales) {
      alert('Наблюдателите нямат достъп до печат на касови бележки.');
      return;
    }
    const receiptCustomerInfo = getSaleCustomerInfo(sale);
    const receiptCustomerLabel = receiptCustomerInfo.name || receiptCustomerInfo.email || receiptCustomerInfo.phone || '';
    const printWindow = window.open('', '_blank');
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Касова бележка</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; font-size: 12px; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 1px dashed #000; padding-bottom: 10px; }
          .item { display: flex; justify-content: space-between; margin: 5px 0; }
          .total { border-top: 1px dashed #000; margin-top: 10px; padding-top: 10px; font-weight: bold; }
          .footer { text-align: center; margin-top: 20px; border-top: 1px dashed #000; padding-top: 10px; }
          .items-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; table-layout: fixed; }
          .items-table th, .items-table td { border-bottom: 1px dashed #ccc; padding: 4px 6px; text-align: left; }
          .items-table th:nth-child(1), .items-table td:nth-child(1) { width: 28px; text-align: center; }
          .items-table th:nth-child(3), .items-table td:nth-child(3) { width: 60px; text-align: right; }
          .items-table th:nth-child(4), .items-table td:nth-child(4) { width: 70px; text-align: right; white-space: nowrap; }
          .items-table th:nth-child(5), .items-table td:nth-child(5) { width: 80px; text-align: right; white-space: nowrap; }
          .items-table td:nth-child(2) { word-break: break-word; }
          .items-table th:last-child, .items-table td:last-child { text-align: right; }
          .items-table td.qty, .items-table td.price { text-align: right; white-space: nowrap; }
          .discount-note { font-size: 10px; color: #666; }
        </style>
      </head>
      <body>
        <div class="header">
          <h3>КАСОВА БЕЛЕЖКА</h3>
          <p>Магазин: ${sale.store?.name || 'Основен склад'}</p>
          <p>Дата: ${new Date(sale.createdAt || sale.date || Date.now()).toLocaleString('bg-BG', { 
            year: 'numeric', month: '2-digit', day: '2-digit', 
            hour: '2-digit', minute: '2-digit' 
          })}</p>
          <p>Продавач: ${sale.salesperson}</p>
        </div>
        
        <div class="items">
          ${(() => {
            const itemsArray = Array.isArray(sale.items) ? sale.items : [];
            if (!itemsArray.length) {
              return '<p>Няма добавени артикули</p>';
            }

            const formatPriceLocal = (price) => new Intl.NumberFormat('bg-BG', { style: 'currency', currency: 'BGN' }).format(price || 0);
            const vatRateLocal = Number(sale.taxRate ?? VAT_PERCENT);
            const vatMultiplier = 1 + (vatRateLocal / 100);

            const rows = itemsArray.map((item, index) => {
              const quantity = Math.max(Number(item.quantity) || 1, 1);
              const unitLabel = normalizeMeasureUnit(item.unitOfMeasure || item.product?.unitOfMeasure || DEFAULT_MEASURE_UNIT);
              const baseNetUnit = Number(
                item.baseUnitPrice ??
                item.unitNet ??
                item.unitPrice ??
                item.price ??
                (item.total && quantity ? item.total / quantity : 0)
              ) || 0;
              const netLine = Number(item.lineNetTotal ?? item.net ?? item.total ?? (baseNetUnit * quantity)) || 0;
              const presetGrossLine = item.lineGrossTotal ?? item.totalPrice;
              let resolvedGrossLine;
              if (Number.isFinite(Number(presetGrossLine))) {
                resolvedGrossLine = Number(presetGrossLine);
              } else if (item.unitPriceGross && quantity) {
                resolvedGrossLine = roundCurrency(item.unitPriceGross * quantity);
              } else {
                resolvedGrossLine = roundCurrency(netLine * vatMultiplier);
              }
              const grossUnit = Number(
                item.unitPriceGross ??
                (quantity ? resolvedGrossLine / quantity : resolvedGrossLine)
              );
              const vatLine = Number.isFinite(Number(item.lineVatTotal ?? item.vat))
                ? Number(item.lineVatTotal ?? item.vat)
                : roundCurrency(resolvedGrossLine - netLine);
              const discount = Number(item.discount) || 0;
              const productName = item.product?.name || item.productName || 'Неизвестен продукт';

              return `
                <tr>
                  <td>${index + 1}</td>
                  <td>
                    ${productName}
                    ${discount > 0 ? `<div class="discount-note">Отстъпка: ${discount}%</div>` : ''}
                  </td>
                  <td class="qty">${quantity} ${unitLabel}</td>
                  <td class="price">
                    ${formatPriceLocal(grossUnit)}
                    <div class="discount-note">(${formatPriceLocal(baseNetUnit)} без ДДС)</div>
                  </td>
                  <td class="price">
                    ${formatPriceLocal(resolvedGrossLine)}
                    <div class="discount-note">ДДС: ${formatPriceLocal(vatLine)}</div>
                  </td>
                </tr>
              `;
            }).join('');

            return `
              <table class="items-table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>Продукт</th>
                    <th>Кол-во</th>
                    <th>Цена (с ДДС)</th>
                    <th>Сума (с ДДС)</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows}
                </tbody>
              </table>
            `;
          })()}
        </div>
        
        <div class="total">
          ${(() => {
            const formatPriceLocal = (price, currency = 'BGN') => 
              new Intl.NumberFormat('bg-BG', { 
                style: 'currency', 
                currency: currency 
              }).format(price || 0);
            const eurRate = EUR_TO_BGN_RATE; // EUR to BGN rate (1 EUR = 1.95583 BGN)
            
            const vatRateLocal = Number(sale.taxRate ?? VAT_PERCENT);
            const totals = getSaleTotals(sale);
            return `
              <div class="item">
                <span>Междинна сума:</span>
                <span>${formatPriceLocal(totals.subtotal)}</span>
              </div>
              <div class="item">
                <span>ДДС (${Number.isFinite(vatRateLocal) ? vatRateLocal : VAT_PERCENT}%):</span>
                <span>${formatPriceLocal(totals.tax)}</span>
              </div>
              <div class="item">
                <span>ОБЩО BGN:</span>
                <span>${formatPriceLocal(totals.total)}</span>
              </div>
              <div class="item">
                <span>ОБЩО EUR:</span>
                <span>${formatPriceLocal(totals.total / eurRate, 'EUR')}</span>
              </div>
            `;
          })()}
          <div class="item">
            <span>Начин на плащане:</span>
            <span>${sale.paymentMethod === 'cash' ? 'В брой' : sale.paymentMethod === 'card' ? 'Карта' : 'Банка'}</span>
          </div>
        </div>
        
        ${receiptCustomerLabel ? `
          <div style="margin-top: 10px;">
            <strong>Клиент:</strong> ${receiptCustomerLabel}
            ${receiptCustomerInfo.phone ? `<div>Телефон: ${receiptCustomerInfo.phone}</div>` : ''}
            ${receiptCustomerInfo.email ? `<div>Email: ${receiptCustomerInfo.email}</div>` : ''}
          </div>
        ` : ''}
        
        ${sale.notes ? `
          <div style="margin-top: 10px;">
            <strong>Бележки:</strong> ${sale.notes}
          </div>
        ` : ''}
        
        <div class="footer">
          <p>Благодарим за покупката!</p>
          <p>Запазете бележката за гаранция</p>
        </div>
      </body>
      </html>
    `);
    
    printWindow.document.close();
    printWindow.print();
  };

  // Admin-only: Delete sale
  const deleteSale = async (saleId) => {
    if (!window.confirm('Сигурни ли сте, че искате да изтриете тази продажба?')) return;
    try {
      await api.delete(`/api/sales/${saleId}`);
      setSales((prev) => prev.filter((s) => s._id !== saleId));
      if (selectedSale?._id === saleId) {
        handleCloseSaleDetails();
      }
    } catch (err) {
      alert('Грешка при изтриване на продажбата!');
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <SalesIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Продажби
      </Typography>

      {!canManageSales && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Като наблюдател можете да разглеждате продажбите, но финансовите данни са скрити. Нямате права за управление на продажбите.
        </Alert>
      )}

      {canManageSales && (
        <Box sx={{ mb: 3 }}>
          <Button
            variant="contained"
            size="large"
            startIcon={<AddIcon />}
            onClick={() => setSaleDialogOpen(true)}
          sx={{
            background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
            fontSize: '1.1rem',
            py: 1.5,
            px: 3
          }}
          >
            Нова продажба
          </Button>
        </Box>
      )}

      {/* Sales Stats */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <CartIcon sx={{ fontSize: 40, color: 'primary.main', mr: 2 }} />
                <Box>
                  <Typography variant="h4" fontWeight="bold">
                    {sales.length}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Продажби днес
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <MoneyIcon sx={{ fontSize: 40, color: 'success.main', mr: 2 }} />
                <Box>
                  <Typography variant="h4" fontWeight="bold">
                    {canManageSales ? formatPrice(sales.reduce((sum, sale) => sum + getSaleTotals(sale).total, 0)) : '***'}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Оборот BGN
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <EuroIcon sx={{ fontSize: 40, color: 'secondary.main', mr: 2 }} />
                <Box>
                  <Typography variant="h4" fontWeight="bold">
                    {canManageSales ? formatPrice(sales.reduce((sum, sale) => sum + getSaleTotals(sale).total, 0) * EUR_RATE, 'EUR') : '***'}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Оборот EUR
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <ReceiptIcon sx={{ fontSize: 40, color: 'warning.main', mr: 2 }} />
                <Box>
                    <Typography variant="h4" fontWeight="bold">
                    {canManageSales ? formatPrice(sales.length > 0 ? (sales.reduce((sum, sale) => sum + getSaleTotals(sale).total, 0) / sales.length) : 0) : '***'}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Средна стойност
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Sales Filters */}
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Box sx={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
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
            placeholder="Търси по номер, клиент, магазин или продукт..."
            aria-label="Филтър за продажби"
            value={salesSearchTerm}
            onChange={(e) => setSalesSearchTerm(e.target.value)}
            sx={{
              ...searchFieldStyle,
              paddingLeft: '48px'
            }}
          />
        </Box>
      </Box>

      {/* Sales Table */}
      <Paper sx={{ width: '100%', overflow: 'hidden' }}>
        <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
          <Table sx={{ minWidth: 1300 }}>
            <TableHead>
              <TableRow>
                <TableCell>Номер</TableCell>
                <TableCell>Продукти</TableCell>
                <TableCell>Дата</TableCell>
                <TableCell>Магазин</TableCell>
                <TableCell>Клиент</TableCell>
                <TableCell align="right">Без ДДС</TableCell>
                <TableCell align="right">ДДС</TableCell>
                <TableCell align="right">Общо (BGN)</TableCell>
                <TableCell align="right">Общо (EUR)</TableCell>
                <TableCell>Плащане</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell>Продавач</TableCell>
                <TableCell align="center">Печат</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!filteredSales?.length ? (
                <TableRow>
                  <TableCell colSpan={13} align="center">
                    <Typography variant="body2" color="textSecondary" sx={{ py: 4 }}>
                      {salesSearchTerm
                        ? 'Няма намерени продажби по зададения филтър.'
                        : 'Няма записани продажби. Натиснете "Нова продажба" за да започнете.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                Array.isArray(filteredSales) ? filteredSales.map((sale) => {
                  const totals = getSaleTotals(sale);
                  const formattedSubtotal = canManageSales ? formatPrice(totals.subtotal) : '***';
                  const formattedTax = canManageSales ? formatPrice(totals.tax) : '***';
                  const formattedTotal = canManageSales ? formatPrice(totals.total) : '***';
                  const formattedTotalEur = canManageSales ? formatPrice(totals.total * EUR_RATE, 'EUR') : '***';
                  const customerLabel = getSaleCustomerLabel(sale);
                  const paymentStatusLabel = sale.paymentStatus === 'paid'
                    ? 'Получено'
                    : sale.paymentStatus === 'pending'
                      ? 'Очаква се'
                      : sale.paymentStatus || '—';
                  const paymentStatusColor = sale.paymentStatus === 'paid'
                    ? 'success'
                    : sale.paymentStatus === 'pending'
                      ? 'warning'
                      : 'default';
                  return (
                  <TableRow
                    key={sale._id}
                    hover={canManageSales}
                    sx={{ cursor: canManageSales ? 'pointer' : 'not-allowed' }}
                    onClick={canManageSales ? () => handleOpenSaleDetails(sale) : undefined}
                  >
                    <TableCell>#{sale.orderNumber || sale._id?.slice(-8)}</TableCell>
                    <TableCell sx={{ maxWidth: 220 }}>
                      <Typography
                        variant="body2"
                        noWrap
                        title={getSaleProductSummary(sale)}
                      >
                        {getSaleProductSummary(sale)}
                      </Typography>
                    </TableCell>
                    <TableCell>{new Date(sale.createdAt || sale.processedAt).toLocaleString('bg-BG')}</TableCell>
                    <TableCell>{sale.store?.name || 'Основен склад'}</TableCell>
                    <TableCell>
                      <Typography variant="body2" noWrap title={customerLabel || 'Анонимен клиент'}>
                        {customerLabel || 'Анонимен клиент'}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{formattedSubtotal}</TableCell>
                    <TableCell align="right">{formattedTax}</TableCell>
                    <TableCell align="right">{formattedTotal}</TableCell>
                    <TableCell align="right">{formattedTotalEur}</TableCell>
                    <TableCell>
                      <Chip 
                        label={
                          sale.paymentMethod === 'cash' ? 'В брой' :
                          sale.paymentMethod === 'card' ? 'Карта' : 
                          sale.paymentMethod === 'bank_transfer' ? 'Банка' : sale.paymentMethod || '—'
                        }
                        color={
                          sale.paymentMethod === 'cash' ? 'success' :
                          sale.paymentMethod === 'card' ? 'primary' : 'info'
                        }
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Chip
                          label={paymentStatusLabel}
                          size="small"
                          color={paymentStatusColor}
                          variant={sale.paymentStatus ? 'filled' : 'outlined'}
                        />
                        {canDeleteSales && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={(event) => {
                              event.stopPropagation();
                              deleteSale(sale._id);
                            }}
                          >
                            <DeleteIcon style={{ color: 'red' }} />
                          </IconButton>
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" noWrap>
                        {sale.salesperson || 'Неизвестен'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      {canManageSales ? (
                        <IconButton
                          size="small"
                          onClick={(event) => {
                            event.stopPropagation();
                            printReceipt(sale);
                          }}
                        >
                          <PrintIcon />
                        </IconButton>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          Няма достъп
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
                }) : null
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* New Sale Dialog */}
      <Dialog open={canManageSales && saleDialogOpen} onClose={() => setSaleDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <CartIcon sx={{ mr: 2 }} />
            Нова продажба
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            {/* Customer Selection */}
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box sx={{ flex: 1 }}>
                  <Autocomplete
                    options={customers}
                    getOptionLabel={(option) => {
                      if (typeof option === 'string') return option;
                      return `${option.name}${option.phone ? ` • ${option.phone}` : ''}${option.email ? ` • ${option.email}` : ''}`;
                    }}
                    value={saleForm.customer}
                    onChange={(e, newValue) => setSaleForm(prev => ({ ...prev, customer: newValue }))}
                    disabled={useWalkInCustomer}
                    onHighlightChange={(event, option) => setHighlightedCustomer(option)}
                    renderInput={(params) => (
                      <TextField 
                        {...params} 
                        label="Клиент (търсене по име или телефон)" 
                        fullWidth
                        placeholder="Търсете клиент или оставете празно за анонимен клиент"
                        onKeyDown={handleCustomerAutocompleteKeyDown}
                      />
                    )}
                    renderOption={(props, option) => {
                      const { key, ...optionProps } = props;
                      return (
                        <Box component="li" key={key} {...optionProps}>
                          <Box>
                          <Typography variant="body1" fontWeight="medium">
                            {option.name}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {option.phone} {option.email && `• ${option.email}`}
                          </Typography>
                          {option.loyaltyTier && (
                            <Chip 
                              label={option.loyaltyTier} 
                              size="small" 
                              sx={{ ml: 1, fontSize: '0.7rem', height: '16px' }}
                              color={
                                option.loyaltyTier === 'gold' ? 'warning' :
                                option.loyaltyTier === 'silver' ? 'default' : 'primary'
                              }
                            />
                          )}
                            </Box>
                          </Box>
                        );
                      }}
                    freeSolo={false}
                    clearOnBlur={false}
                    selectOnFocus
                    handleHomeEndKeys
                  />
                </Box>
                <Button
                  variant="outlined"
                  startIcon={<PersonIcon />}
                  onClick={() => setCustomerDialogOpen(true)}
                  disabled={useWalkInCustomer}
                >
                  Нов клиент
                </Button>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={useWalkInCustomer}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        setUseWalkInCustomer(enabled);
                        if (enabled) {
                          setSaleForm(prev => ({ ...prev, customer: null }));
                        } else {
                          setWalkInCustomer({ name: '', phone: '', email: '' });
                        }
                      }}
                      color="primary"
                    />
                  }
                  label="Продажба без клиент в базата"
                />
              </Box>

              {useWalkInCustomer && (
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Име за касовата бележка"
                      required
                      fullWidth
                      value={walkInCustomer.name}
                      onChange={(e) => setWalkInCustomer(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Пример: Иван Иванов"
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Телефон (по избор)"
                      fullWidth
                      value={walkInCustomer.phone}
                      onChange={(e) => setWalkInCustomer(prev => ({ ...prev, phone: e.target.value }))}
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Имейл (по избор)"
                      fullWidth
                      type="email"
                      value={walkInCustomer.email}
                      onChange={(e) => setWalkInCustomer(prev => ({ ...prev, email: e.target.value }))}
                    />
                  </Grid>
                </Grid>
              )}

              {!useWalkInCustomer && saleForm.customer && saleForm.customer.loyaltyTier && (
                <Alert severity="info" sx={{ mt: 1 }}>
                  <strong>{saleForm.customer.name}</strong> има {saleForm.customer.loyaltyTier} статус
                  {saleForm.customer.loyaltyTier === 'gold' && ' - 10% отстъпка'}
                  {saleForm.customer.loyaltyTier === 'silver' && ' - 5% отстъпка'}
                  {saleForm.customer.loyaltyTier === 'platinum' && ' - 15% отстъпка'}
                </Alert>
              )}
              {useWalkInCustomer && walkInCustomer.name && (
                <Alert severity="info" sx={{ mt: 1 }}>
                  Продажбата ще бъде записана на името <strong>{walkInCustomer.name}</strong> без да създава клиентски профил.
                </Alert>
              )}
            </Grid>

            {/* Store Selection */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Магазин</InputLabel>
                <Select
                  value={saleForm.store}
                  label="Магазин"
                  onChange={(e) => handleStoreSelection(e.target.value)}
                >
                  <MenuItem
                    value=""
                    onKeyDown={(event) => handleMenuItemTabSelection(event, '', (val) => handleStoreSelection(val))}
                  >
                    <em>Основен склад</em>
                  </MenuItem>
                  {Array.isArray(stores) ? stores.map((store) => (
                    <MenuItem
                      key={store._id}
                      value={store._id}
                      onKeyDown={(event) => handleMenuItemTabSelection(event, store._id, (val) => handleStoreSelection(val))}
                    >
                      {store.name}
                    </MenuItem>
                  )) : null}
                </Select>
              </FormControl>
            </Grid>

            {/* Payment Method */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Начин на плащане</InputLabel>
                <Select
                  value={saleForm.paymentMethod}
                  label="Начин на плащане"
                  onChange={(e) => setSaleForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                >
                  <MenuItem
                    value="cash"
                    onKeyDown={(event) => handleMenuItemTabSelection(event, 'cash', (val) => setSaleForm(prev => ({ ...prev, paymentMethod: val })))}
                  >
                    В брой
                  </MenuItem>
                  <MenuItem
                    value="card"
                    onKeyDown={(event) => handleMenuItemTabSelection(event, 'card', (val) => setSaleForm(prev => ({ ...prev, paymentMethod: val })))}
                  >
                    Банкова карта
                  </MenuItem>
                  <MenuItem
                    value="bank_transfer"
                    onKeyDown={(event) => handleMenuItemTabSelection(event, 'bank_transfer', (val) => setSaleForm(prev => ({ ...prev, paymentMethod: val })))}
                  >
                    Банков превод
                  </MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {saleForm.paymentMethod === 'card' && (
              <Grid item xs={12}>
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="subtitle1" gutterBottom>
                    Данни за картово плащане
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <TextField
                        label="Номер на карта"
                        fullWidth
                        value={cardDetails.number}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 19);
                          const formatted = raw.replace(/(.{4})/g, '$1 ').trim();
                          setCardDetails((prev) => ({ ...prev, number: formatted }));
                        }}
                        placeholder="1234 5678 9012 3456"
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <PaymentIcon />
                            </InputAdornment>
                          )
                        }}
                      />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <TextField
                        label="Име на картодържателя"
                        fullWidth
                        value={cardDetails.holder}
                        onChange={(e) => setCardDetails((prev) => ({ ...prev, holder: e.target.value.toUpperCase() }))}
                        placeholder="IVAN IVANOV"
                      />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <TextField
                        label="MM/YY"
                        fullWidth
                        value={cardDetails.expiry}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                          const formatted = raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw;
                          setCardDetails((prev) => ({ ...prev, expiry: formatted }));
                        }}
                        placeholder="12/27"
                      />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <TextField
                        label="CVV"
                        fullWidth
                        type="password"
                        value={cardDetails.cvv}
                        onChange={(e) => setCardDetails((prev) => ({ ...prev, cvv: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) }))}
                        placeholder="123"
                      />
                    </Grid>
                  </Grid>
                </Paper>
              </Grid>
            )}

            {/* Add Products */}
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography variant="h6">
                  Добави продукти
                </Typography>
                <Button
                  variant="outlined"
                  startIcon={<ScannerIcon />}
                  onClick={() => setScannerOpen(true)}
                  size="small"
                >
                  Скенирай баркод
                </Button>
              </Box>
              
              <Grid container spacing={2} alignItems="center" sx={{ mb: 2 }}>
                <Grid item xs={12} sm={3}>
                  <Autocomplete
                    options={productsForSelectedStore}
                    getOptionLabel={(option) => {
                      if (!option || typeof option !== 'object') {
                        return typeof option === 'string' ? option : '';
                      }
                      const stockForStore = getStoreStock(option, saleForm.store);
                      const unitLabel = normalizeMeasureUnit(option.unitOfMeasure || DEFAULT_MEASURE_UNIT);
                      return `${option.name} - ${formatPrice(option.sellPrice || 0)} (${stockForStore} ${unitLabel})`;
                    }}
                    value={cartItem.product}
                    onChange={(e, newValue) => setCartItem(prev => ({ 
                      ...prev, 
                      product: newValue,
                      quantity: 1,
                      discount: 0,
                      unitPrice: Number(newValue?.sellPrice || newValue?.price || 0),
                      unitOfMeasure: newValue ? normalizeMeasureUnit(newValue.unitOfMeasure || DEFAULT_MEASURE_UNIT) : DEFAULT_MEASURE_UNIT
                    }))}
                    onHighlightChange={(event, option) => setHighlightedProduct(option)}
                    renderInput={(params) => (
                      <TextField 
                        {...params} 
                        label="Продукт" 
                        fullWidth 
                        onKeyDown={handleProductAutocompleteKeyDown}
                      />
                    )}
                  />
                </Grid>
                
                <Grid item xs={12} sm={2}>
                  <FormControl fullWidth>
                    <InputLabel>Мярка</InputLabel>
                    <Select
                      label="Мярка"
                      value={cartItem.unitOfMeasure}
                      onChange={(e) => setCartItem(prev => ({
                        ...prev,
                        unitOfMeasure: normalizeMeasureUnit(e.target.value)
                      }))}
                    >
                      {MEASURE_UNITS.map((unit) => (
                        <MenuItem key={unit} value={unit}>
                          {unit}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                
                <Grid item xs={12} sm={2}>
                  <TextField
                    label="Количество"
                    type="number"
                    fullWidth
                    value={cartItem.quantity}
                    onChange={(e) => setCartItem(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
                    inputProps={{ min: 1, max: cartItem.product ? Math.max(cartItemAvailableStock, 0) : 999 }}
                    error={cartItem.product && cartItem.quantity > cartItemAvailableStock}
                    helperText={cartItem.product && cartItem.quantity > cartItemAvailableStock ? 
                      `Наличност: ${cartItemAvailableStock} ${cartItemUnitLabel}` : 
                      cartItem.product ? `Налично: ${cartItemAvailableStock} ${cartItemUnitLabel}` : ''
                    }
                  />
                </Grid>

                <Grid item xs={12} sm={2}>
                  <TextField
                    label="Ед. цена (BGN)"
                    type="number"
                    fullWidth
                    value={cartItem.unitPrice ?? Number(cartItem.product?.sellPrice || 0)}
                    onChange={(e) => setCartItem(prev => ({ ...prev, unitPrice: Number(e.target.value) }))}
                    InputProps={{ startAdornment: <InputAdornment position="start">лв.</InputAdornment> }}
                    disabled={!cartItem.product}
                  />
                </Grid>

                <Grid item xs={12} sm={2}>
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<AddIcon />}
                    onClick={addItemToCart}
                    disabled={!cartItem.product || cartItem.quantity <= 0}
                    fullWidth
                    sx={{ minHeight: 56 }}
                  >
                    Добави
                  </Button>
                </Grid>
                
              </Grid>
            </Grid>

            {/* Cart Items */}
            {saleForm.items.length > 0 && (
              <Grid item xs={12}>
                <Typography variant="subtitle1" gutterBottom>
                  Избрани продукти:
                </Typography>
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ width: '100%', overflowX: 'auto' }}
                >
                  <Table size="small" sx={{ minWidth: 900 }}>
                    <TableHead>
                          <TableRow>
                            <TableCell>Продукт</TableCell>
                            <TableCell align="right">Кол.</TableCell>
                            <TableCell align="right">Мярка</TableCell>
                            <TableCell align="right">Ед. цена</TableCell>
                            <TableCell align="right">Отст.</TableCell>
                            <TableCell align="right">Общо без ДДС</TableCell>
                            <TableCell align="right">ДДС (20%)</TableCell>
                            <TableCell align="right">Общо (с ДДС)</TableCell>
                            <TableCell align="center">Действие</TableCell>
                          </TableRow>
                        </TableHead>
                    <TableBody>
                      {saleForm.items.map((item, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <Box>
                              <Typography variant="body2">{item.product?.name || 'Неизвестен продукт'}</Typography>
                              {item.loyaltyDiscount && (
                                <Typography variant="caption" color="success.main">
                                  ✨ Лоялна отстъпка приложена
                                </Typography>
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">{item.quantity}</TableCell>
                          <TableCell align="right">{normalizeMeasureUnit(item.unitOfMeasure || item.product?.unitOfMeasure || DEFAULT_MEASURE_UNIT)}</TableCell>
                          <TableCell align="right">{formatPrice(item.unitPrice)}</TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                              {item.discount}%
                              {item.loyaltyDiscount && (
                                <Chip 
                                  label="Лоялност" 
                                  size="small" 
                                  color="success" 
                                  sx={{ ml: 0.5, height: '16px', fontSize: '0.7rem' }}
                                />
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">{formatPrice(item.net)}</TableCell>
                          <TableCell align="right" sx={{ color: '#d32f2f' }}>+{formatPrice(item.vat)}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                            {formatPrice(item.totalPrice)}
                          </TableCell>
                          <TableCell align="center">
                            <IconButton size="small" color="error" onClick={() => removeItemFromCart(index)}>
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableCell colSpan={5} align="right">
                          <strong>ОБЩО:</strong>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body1" fontWeight="bold">
                            {formatPrice(calculateNetTotal())}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ color: '#d32f2f' }}>
                          +{formatPrice(calculateVatTotal())}
                        </TableCell>
                        <TableCell align="right">
                          <Box>
                            <Typography variant="h6" color="primary" fontWeight="bold">
                              {formatPrice(calculateTotal())}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              ({formatPrice(calculateTotal() * EUR_RATE, 'EUR')})
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>
            )}

            {/* Notes */}
            <Grid item xs={12}>
              <TextField
                label="Бележки"
                fullWidth
                multiline
                rows={2}
                value={saleForm.notes}
                onChange={(e) => setSaleForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </Grid>

            {/* Price preview & add button */}
            <Grid item xs={12}>
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: { xs: 'center', md: 'flex-end' },
                  mt: 1
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                    alignItems: { xs: 'stretch', sm: 'flex-end' },
                    width: { xs: '100%', sm: 'auto' }
                  }}
                >
                  {cartPreviewBreakdown ? (
                    <Box
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        p: 1.5,
                        minWidth: 260,
                        textAlign: 'right'
                      }}
                    >
                      {[
                        { label: 'Без ДДС', value: formatPrice(cartPreviewBreakdown.net) },
                        { label: 'ДДС', value: formatPrice(cartPreviewBreakdown.vat) },
                        { label: 'Общо (BGN)', value: formatPrice(cartPreviewBreakdown.lineGross) },
                        { label: 'Общо (EUR)', value: formatPrice(cartPreviewBreakdown.lineGross * EUR_RATE, 'EUR') }
                      ].map(({ label, value }) => (
                        <Box key={label}>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {label}
                          </Typography>
                          <Typography variant="body2" fontWeight="600">
                            {value}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  ) : (
                    <Box
                      sx={{
                        border: '1px dashed',
                        borderColor: 'divider',
                        borderRadius: 1,
                        p: 1.5,
                        minWidth: 260,
                        textAlign: 'center'
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        Няма изчислена стойност
                      </Typography>
                    </Box>
                  )}

                </Box>
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setSaleDialogOpen(false)}>Отказ</Button>
          <Button 
            variant="contained" 
            onClick={handleCreateSale}
            disabled={saleForm.items.length === 0 || isSubmittingSale}
            size="large"
            sx={{ px: 4 }}
          >
            <PaymentIcon sx={{ mr: 1 }} />
            {isSubmittingSale ? 'Обработване...' : `Завърши продажба (${formatPrice(calculateTotal())})`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Sale Details Dialog */}
      <Dialog open={canManageSales && saleDetailsOpen} onClose={handleCloseSaleDetails} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ReceiptIcon />
            Продажба #{selectedSale?.orderNumber || selectedSale?._id?.slice(-8) || '—'}
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {selectedSale ? (
            <>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Дата
                  </Typography>
                  <Typography variant="body1">
                    {new Date(selectedSale.createdAt || selectedSale.processedAt).toLocaleString('bg-BG')}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Магазин
                  </Typography>
                  <Typography variant="body1">
                    {selectedSale.store?.name || 'Основен склад'}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Клиент
                  </Typography>
                  <Typography variant="body1">
                    {getSaleCustomerLabel(selectedSale) || 'Анонимен клиент'}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Плащане
                  </Typography>
                  <Typography variant="body1">
                    {selectedSale.paymentMethod === 'cash' ? 'В брой' : selectedSale.paymentMethod === 'card' ? 'Карта' : selectedSale.paymentMethod === 'bank_transfer' ? 'Банков превод' : selectedSale.paymentMethod || 'Не е посочено'}
                    {selectedSale.paymentStatus && (
                      <Typography component="span" variant="body2" sx={{ ml: 1 }} color={selectedSale.paymentStatus === 'paid' ? 'success.main' : selectedSale.paymentStatus === 'pending' ? 'warning.main' : 'text.secondary'}>
                        ({selectedSale.paymentStatus === 'paid' ? 'Получено' : selectedSale.paymentStatus === 'pending' ? 'Очаква се' : selectedSale.paymentStatus})
                      </Typography>
                    )}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Продавач
                  </Typography>
                  <Typography variant="body1">
                    {selectedSale.salesperson || 'Неизвестен'}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Бележка
                  </Typography>
                  <Typography variant="body1">
                    {selectedSale.notes || 'Няма допълнителна информация'}
                  </Typography>
                </Grid>
              </Grid>

              <Box sx={{ mt: 3 }}>
                <Typography variant="h6" gutterBottom>
                  Артикули ({selectedSale.items?.length || 0})
                </Typography>
                {Array.isArray(selectedSale.items) && selectedSale.items.length > 0 ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {selectedSale.items.map((item, index) => {
                      const unitPrice = Number(item.unitPrice ?? item.price ?? item.product?.sellPrice ?? 0);
                      const quantity = Number(item.quantity) || 1;
                      const lineTotal = Number(item.totalPrice ?? item.total ?? quantity * unitPrice);
                      const unitLabel = normalizeMeasureUnit(item.unitOfMeasure || item.product?.unitOfMeasure || DEFAULT_MEASURE_UNIT);
                      return (
                        <Box key={`${selectedSale._id || 'sale'}-detail-${index}`} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                          <Box>
                            <Typography variant="body1" fontWeight="500">
                              {resolveProductName(item)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {quantity} {unitLabel} × {formatPrice(unitPrice)}
                            </Typography>
                          </Box>
                          <Typography variant="body1" fontWeight="600">
                            {formatPrice(lineTotal)}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Няма добавени артикули
                  </Typography>
                )}
              </Box>

              <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                {(() => {
                  const totals = getSaleTotals(selectedSale);
                  return (
                    <>
                      <Typography variant="subtitle1">
                        Междинна сума: {formatPrice(totals.subtotal)}
                      </Typography>
                      <Typography variant="subtitle1">
                        ДДС: {formatPrice(totals.tax)}
                      </Typography>
                      <Typography variant="h6">
                        Общо: {formatPrice(totals.total)} ({formatPrice(totals.total * EUR_RATE, 'EUR')})
                      </Typography>
                    </>
                  );
                })()}
              </Box>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Няма избрана продажба
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          {selectedSale && canManageSales && (
            <Button
              startIcon={<PrintIcon />}
              onClick={() => {
                if (selectedSale) {
                  printReceipt(selectedSale);
                }
              }}
            >
              Разпечатай
            </Button>
          )}
          <Button onClick={handleCloseSaleDetails}>Затвори</Button>
        </DialogActions>
      </Dialog>

      {/* Barcode Scanner Dialog */}
      <Dialog 
        open={scannerOpen} 
        onClose={() => setScannerOpen(false)} 
        maxWidth="sm" 
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ScannerIcon sx={{ mr: 2 }} />
            Скенирай баркод на продукт
          </Box>
        </DialogTitle>
        <DialogContent>
          <BarcodeScanner
            onScan={handleBarcodeScanned}
            onClose={() => setScannerOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* New Customer Dialog */}
      <Dialog 
        open={customerDialogOpen} 
        onClose={() => setCustomerDialogOpen(false)} 
        maxWidth="sm" 
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <PersonIcon sx={{ mr: 2 }} />
            Добави нов клиент
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            {/* Customer Type */}
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Тип клиент</InputLabel>
                <Select
                  value={newCustomer.type}
                  label="Тип клиент"
                  onChange={(e) => setNewCustomer(prev => ({ ...prev, type: e.target.value }))}
                >
                  <MenuItem value="individual">Физическо лице</MenuItem>
                  <MenuItem value="corporate">Юридическо лице</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {/* Name */}
            <Grid item xs={12}>
              <TextField
                label={newCustomer.type === 'corporate' ? 'Име на фирмата' : 'Име на клиента'}
                fullWidth
                required
                value={newCustomer.name}
                onChange={(e) => setNewCustomer(prev => ({ ...prev, name: e.target.value }))}
              />
            </Grid>

            {/* Contact Person (only for corporate) */}
            {newCustomer.type === 'corporate' && (
              <Grid item xs={12}>
                <TextField
                  label="Лице за контакт"
                  fullWidth
                  value={newCustomer.contactPerson}
                  onChange={(e) => setNewCustomer(prev => ({ ...prev, contactPerson: e.target.value }))}
                />
              </Grid>
            )}

            {/* Phone */}
            <Grid item xs={12} sm={6}>
              <TextField
                label="Телефон"
                fullWidth
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="+359 88 123 4567"
              />
            </Grid>

            {/* Email */}
            <Grid item xs={12} sm={6}>
              <TextField
                label="Имейл"
                fullWidth
                type="email"
                value={newCustomer.email}
                onChange={(e) => setNewCustomer(prev => ({ ...prev, email: e.target.value }))}
              />
            </Grid>

            {/* Tax Number (only for corporate) */}
            {newCustomer.type === 'corporate' && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="БУЛСТАТ/ЕИК"
                  fullWidth
                  value={newCustomer.taxNumber}
                  onChange={(e) => setNewCustomer(prev => ({ ...prev, taxNumber: e.target.value }))}
                />
              </Grid>
            )}

            {/* Address */}
            <Grid item xs={12}>
              <TextField
                label="Адрес"
                fullWidth
                value={newCustomer.address.street}
                onChange={(e) => setNewCustomer(prev => ({ 
                  ...prev, 
                  address: { ...prev.address, street: e.target.value }
                }))}
                placeholder="ул. Витоша 15"
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Град"
                fullWidth
                value={newCustomer.address.city}
                onChange={(e) => setNewCustomer(prev => ({ 
                  ...prev, 
                  address: { ...prev.address, city: e.target.value }
                }))}
                placeholder="София"
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Пощенски код"
                fullWidth
                value={newCustomer.address.postalCode}
                onChange={(e) => setNewCustomer(prev => ({ 
                  ...prev, 
                  address: { ...prev.address, postalCode: e.target.value }
                }))}
                placeholder="1000"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setCustomerDialogOpen(false)}>
            Отказ
          </Button>
          <Button 
            variant="contained" 
            onClick={handleCreateCustomer}
            disabled={!newCustomer.name}
          >
            Създай клиент
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Sales;