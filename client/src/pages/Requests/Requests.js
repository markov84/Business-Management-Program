import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  TextField,
  MenuItem,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  Stack,
  Divider,
  FormControlLabel,
  Switch,
  FormControl,
  InputLabel,
  Select,
  Tooltip,
  IconButton,
  Snackbar
} from '@mui/material';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import DialogContentText from '@mui/material/DialogContentText';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Autocomplete from '@mui/material/Autocomplete';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { stockRequestsAPI, storesAPI, productsAPI } from '../../services/api';
import { MEASURE_UNITS, normalizeUnit } from '../../constants/measureUnits';
import { calculatePriceWithVAT, formatCurrency } from '../../utils/price';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Чакаща', color: 'warning' },
  { value: 'approved', label: 'Одобрена', color: 'info' },
  { value: 'ordered', label: 'Поръчана', color: 'primary' },
  { value: 'fulfilled', label: 'Доставена', color: 'success' },
  { value: 'rejected', label: 'Отказана', color: 'error' }
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Нисък' },
  { value: 'normal', label: 'Нормален' },
  { value: 'high', label: 'Висок' },
  { value: 'urgent', label: 'Спешен' }
];

const PRIORITY_CHIP_COLOR = {
  low: 'default',
  normal: 'info',
  high: 'warning',
  urgent: 'error'
};

const createEmptyRequestItem = () => ({
  id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
  product: null,
  productName: '',
  quantity: 1,
  unit: 'бр.',
  unitPriceNet: '',
  unitPriceGross: ''
});

const DEFAULT_VAT_RATE = 20;

const parsePriceValue = (value) => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

const resolveProductGrossPrice = (product) => {
  if (!product) {
    return null;
  }

  const candidates = [
    product.priceWithVAT,
    product.sellPrice,
    product.retailPrice,
    product.grossPrice,
    product.price?.retail,
    product.price?.gross,
    product.price?.withVAT,
    product.price?.sale,
    product.price?.purchaseWithVAT
  ];

  for (const candidate of candidates) {
    const parsed = parsePriceValue(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }
  return null;
};

const convertNetToGross = (value) => {
  const parsed = parsePriceValue(value);
  if (parsed === null) {
    return null;
  }
  const result = calculatePriceWithVAT(parsed, 1, DEFAULT_VAT_RATE);
  return result.total;
};

const convertGrossToNet = (value) => {
  const parsed = parsePriceValue(value);
  if (parsed === null) {
    return null;
  }
  const multiplier = 1 + (DEFAULT_VAT_RATE / 100);
  return Number((parsed / multiplier).toFixed(2));
};

const formatPriceInputValue = (value) => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '';
  }
  return Number(value).toFixed(2);
};

const getItemPricingSnapshot = (item) => {
  if (!item) {
    return { unitGross: null, lineGross: null };
  }

  const quantity = Number(item.quantity) || 0;
  const parsedUnitGross = parsePriceValue(item.unitPriceGross);
  const parsedTotalWithVAT = parsePriceValue(item.totalWithVAT);
  const derivedUnitFromTotal = quantity > 0 && parsedTotalWithVAT !== null
    ? Number((parsedTotalWithVAT / quantity).toFixed(2))
    : null;

  const unitCandidates = [
    item.pricing?.unitWithVAT,
    parsedUnitGross,
    parsePriceValue(item.unitPrice),
    derivedUnitFromTotal
  ];

  let unitGross = null;
  for (const candidate of unitCandidates) {
    const parsed = parsePriceValue(candidate);
    if (parsed !== null) {
      unitGross = parsed;
      break;
    }
  }

  const lineCandidates = [
    item.pricing?.lineWithVAT,
    parsedTotalWithVAT,
    unitGross !== null ? Number((unitGross * quantity).toFixed(2)) : null
  ];

  let lineGross = null;
  for (const candidate of lineCandidates) {
    const parsed = parsePriceValue(candidate);
    if (parsed !== null) {
      lineGross = parsed;
      break;
    }
  }

  return { unitGross, lineGross };
};

const resolveItemBasePrice = (item, fallbackProduct) => {
  if (!item) {
    return null;
  }

  const manualNetFromGross = convertGrossToNet(item.unitPriceGross);

  const directCandidates = [
    item.unitPriceNet,
    manualNetFromGross,
    item.unitPrice,
    item.price,
    item.baseUnitPrice,
    item.estimatedPrice,
    item.suggestedPrice
  ];

  const itemProduct = item.product || null;
  const candidateProducts = [itemProduct, fallbackProduct].filter(Boolean);

  const productCandidates = candidateProducts.flatMap((product) => ([
    product?.sellPrice,
    product?.price?.retail,
    product?.price?.wholesale,
    product?.price?.purchase,
    product?.costPrice
  ]));

  const candidates = [...directCandidates, ...productCandidates];
  for (const candidate of candidates) {
    const parsed = parsePriceValue(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }
  return null;
};

const enhanceRequestItemWithPricing = (item, fallbackProduct) => {
  const manualNet = parsePriceValue(item?.unitPriceNet);
  const manualGross = convertGrossToNet(item?.unitPriceGross);
  const basePrice = manualNet ?? manualGross ?? resolveItemBasePrice(item, fallbackProduct);
  if (basePrice === null) {
    return { ...item, pricing: null };
  }

  const quantity = Number(item?.quantity) || 0;
  const unitTotals = calculatePriceWithVAT(basePrice, 1, DEFAULT_VAT_RATE);
  const lineTotals = calculatePriceWithVAT(basePrice, quantity || 0, DEFAULT_VAT_RATE);

  return {
    ...item,
    pricing: {
      baseNet: unitTotals.basePrice,
      unitWithVAT: unitTotals.total,
      lineNet: lineTotals.subtotal,
      lineVAT: lineTotals.vat,
      lineWithVAT: lineTotals.total
    }
  };
};

const resolveEntityId = (entity) => {
  if (!entity) {
    return null;
  }
  if (typeof entity === 'string') {
    return entity;
  }
  if (typeof entity === 'object') {
    if (entity._id) {
      return entity._id;
    }
    if (entity.id) {
      return entity.id;
    }
  }
  return null;
};

const getRequestDisplayNumber = (request) => {
  if (!request) {
    return '—';
  }
  const candidates = [
    request.requestNumber,
    request.referenceCode,
    request.number,
    request.reference,
    request.code,
    request.ticketNumber,
    request.sequence,
    request.shortId
  ].filter(Boolean);

  if (candidates.length > 0) {
    return String(candidates[0]).toUpperCase();
  }
  const storeName = request.store?.name || request.storeName || '';
  const storeCode = storeName
    ? storeName
        .split(/\s+/)
        .map((word) => word[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 4) || storeName.slice(0, 4).toUpperCase()
    : 'REQ';
  const fallbackSequence = request.sequenceNumber || request.sequence || request.order || null;
  if (fallbackSequence) {
    return `${storeCode}-${fallbackSequence}`;
  }
  const fallback = request._id ? request._id.slice(-6).toUpperCase() : 'N/A';
  return `${storeCode}-${fallback}`;
};

const Requests = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [requestItems, setRequestItems] = useState([createEmptyRequestItem()]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [editingRequestId, setEditingRequestId] = useState(null);
  const [filters, setFilters] = useState({
    status: 'all',
    storeId: 'all',
    mine: false
  });
  const [formValues, setFormValues] = useState({
    priority: 'normal',
    storeId: '',
    notes: '',
    emailRecipients: '',
    sendEmail: false,
    requestNumber: ''
  });
  const [detailsRequest, setDetailsRequest] = useState(null);
  const [emailDialog, setEmailDialog] = useState({ open: false, request: null, recipients: '', submitting: false });
  const [emailNotification, setEmailNotification] = useState({ open: false, severity: 'success', message: '' });
  const [deleteDialog, setDeleteDialog] = useState({ open: false, request: null, submitting: false });
  const formRef = useRef(null);

  const requestItemsWithPricing = useMemo(() => (
    requestItems.map((item) => enhanceRequestItemWithPricing(item, item.product))
  ), [requestItems]);

  const requestFormTotals = useMemo(() => (
    requestItemsWithPricing.reduce((acc, item) => {
      if (!item.pricing) {
        return acc;
      }
      acc.hasPricing = true;
      acc.net += item.pricing.lineNet || 0;
      acc.vat += item.pricing.lineVAT || 0;
      acc.gross += item.pricing.lineWithVAT || 0;
      return acc;
    }, { net: 0, vat: 0, gross: 0, hasPricing: false })
  ), [requestItemsWithPricing]);

  const requestFormHasPricing = requestFormTotals.hasPricing;

  const canSubmitRequest = !!user && user.role !== 'guest';
  const canManageStatuses = !!user && ['admin', 'manager'].includes(user.role);
  const canModifyRequest = useCallback((request) => {
    if (!user) {
      return false;
    }
    if (canManageStatuses) {
      return true;
    }
    const ownerId = resolveEntityId(request.requestedBy);
    return request.status === 'pending' && ownerId && user._id && ownerId === user._id;
  }, [user, canManageStatuses]);

  const requestStats = useMemo(() => {
    const base = {
      pending: 0,
      approved: 0,
      ordered: 0,
      fulfilled: 0,
      rejected: 0
    };
    requests.forEach((request) => {
      if (request.status && base.hasOwnProperty(request.status)) {
        base[request.status] += 1;
      }
    });
    return base;
  }, [requests]);

  const resolveRequestItems = useCallback((request) => {
    if (!request) {
      return [];
    }
    const withUnit = (item = {}) => ({
      ...item,
      unit: item.unit || item.product?.unitOfMeasure || request.unit || 'бр.'
    });

    if (Array.isArray(request.items) && request.items.length > 0) {
      return request.items.map(withUnit);
    }
    if (request.productName) {
      return [withUnit({
        productName: request.productName,
        quantity: request.quantity,
        product: request.product
      })];
    }
    return [];
  }, []);

  const getRequestTotalQuantity = useCallback((request) => (
    resolveRequestItems(request).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  ), [resolveRequestItems]);

  const detailItems = useMemo(() => {
    if (!detailsRequest) {
      return [];
    }
    return resolveRequestItems(detailsRequest).map((item) => enhanceRequestItemWithPricing(item, detailsRequest.product));
  }, [detailsRequest, resolveRequestItems]);

  const detailPricingSummary = useMemo(() => (
    detailItems.reduce((acc, item) => {
      const snapshot = getItemPricingSnapshot(item);
      if (snapshot.lineGross !== null) {
        acc.hasPricing = true;
        acc.total += snapshot.lineGross;
      }
      return acc;
    }, { total: 0, hasPricing: false })
  ), [detailItems]);

  const detailHasPricing = detailPricingSummary.hasPricing;
  const detailTotalAmount = detailHasPricing ? detailPricingSummary.total : null;

  const fetchStoresAndProducts = useCallback(async () => {
    try {
      const [storesRes, productsRes] = await Promise.all([
        storesAPI.getAll(),
        productsAPI.getAll({ limit: 200 })
      ]);
      const incomingStores = storesRes.data?.data?.stores || storesRes.data?.data || [];
      setStores(incomingStores);

      const incomingProducts = productsRes.data?.data?.products || productsRes.data?.data || [];
      setProducts(incomingProducts);

      if (!formValues.storeId) {
        const defaultStoreId = user?.storeId?._id || user?.storeId?.id || user?.storeId;
        if (defaultStoreId) {
          setFormValues((prev) => ({ ...prev, storeId: defaultStoreId }));
          setFilters((prev) => ({ ...prev, storeId: 'mine' }));
        } else if (incomingStores.length > 0) {
          setFormValues((prev) => ({ ...prev, storeId: incomingStores[0]._id }));
        }
      }
    } catch (error) {
      console.error('Error loading stores/products:', error);
      toast.error('Грешка при зареждане на магазини или продукти');
    }
  }, [formValues.storeId, user]);

  const fetchRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const params = {};
      if (filters.status && filters.status !== 'all') {
        params.status = filters.status;
      }
      if (filters.storeId && filters.storeId !== 'all') {
        params.storeId = filters.storeId;
      }
      if (filters.mine) {
        params.mine = 'true';
      }
      const response = await stockRequestsAPI.getAll(params);
      setRequests(response.data?.data?.requests || []);
    } catch (error) {
      console.error('Error fetching stock requests:', error);
      toast.error('Грешка при зареждане на заявките');
    } finally {
      setLoadingRequests(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchStoresAndProducts();
  }, [fetchStoresAndProducts]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleFormChange = (field) => (event) => {
    let value = event.target.value;
    if (field === 'requestNumber' && typeof value === 'string') {
      value = value.toUpperCase();
    }
    setFormValues((prev) => ({ ...prev, [field]: value }));
  };

  const handleItemFieldChange = (index, field, value) => {
    setRequestItems((prev) => prev.map((item, idx) => {
      if (idx !== index) {
        return item;
      }

      if (field === 'unitPriceNet') {
        if (value === '') {
          return { ...item, unitPriceNet: '', unitPriceGross: '' };
        }
        const gross = convertNetToGross(value);
        return {
          ...item,
          unitPriceNet: value,
          unitPriceGross: gross !== null ? formatPriceInputValue(gross) : item.unitPriceGross
        };
      }

      if (field === 'unitPriceGross') {
        if (value === '') {
          return { ...item, unitPriceNet: '', unitPriceGross: '' };
        }
        const net = convertGrossToNet(value);
        return {
          ...item,
          unitPriceGross: value,
          unitPriceNet: net !== null ? formatPriceInputValue(net) : item.unitPriceNet
        };
      }

      return { ...item, [field]: value };
    }));
  };

  const handleItemProductChange = (index, product) => {
    setRequestItems((prev) => prev.map((item, idx) => {
      if (idx !== index) {
        return item;
      }

      const productGrossPrice = resolveProductGrossPrice(product);
      const baseNetFallback = resolveItemBasePrice({ ...item, product }, product);
      const derivedNetFromGross = productGrossPrice !== null ? convertGrossToNet(productGrossPrice) : null;

      const nextUnitPriceGross = productGrossPrice !== null
        ? formatPriceInputValue(productGrossPrice)
        : baseNetFallback !== null
          ? formatPriceInputValue(convertNetToGross(baseNetFallback))
          : item.unitPriceGross;

      const nextUnitPriceNet = derivedNetFromGross !== null
        ? formatPriceInputValue(derivedNetFromGross)
        : baseNetFallback !== null
          ? formatPriceInputValue(baseNetFallback)
          : item.unitPriceNet;

      return {
        ...item,
        product,
        productName: product?.name || item.productName,
        unit: product ? normalizeUnit(product.unitOfMeasure || item.unit) : item.unit,
        unitPriceNet: nextUnitPriceNet,
        unitPriceGross: nextUnitPriceGross
      };
    }));
  };

  const addRequestItem = () => {
    setRequestItems((prev) => [...prev, createEmptyRequestItem()]);
  };

  const removeRequestItem = (index) => {
    if (requestItems.length === 1) {
      return;
    }
    setRequestItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const resetFormState = useCallback(() => {
    setRequestItems([createEmptyRequestItem()]);
    setFormValues((prev) => ({
      ...prev,
      priority: 'normal',
      notes: '',
      emailRecipients: '',
      sendEmail: false,
      requestNumber: ''
    }));
    setEditingRequestId(null);
  }, []);

  const handleStartEdit = (request) => {
    if (!canModifyRequest(request)) {
      toast.error('Нямате права за редакция на тази заявка');
      return;
    }
    const requestItemsList = resolveRequestItems(request);
    const normalizedItems = requestItemsList.length ? requestItemsList : [
      {
        product: request.product,
        productName: request.productName,
        quantity: request.quantity
      }
    ];

    setRequestItems(normalizedItems.map((item, idx) => {
      const productIdValue = resolveEntityId(item.product);
      const matchedProduct = productIdValue
        ? products.find((prod) => prod._id === productIdValue) || item.product
        : item.product;
      const storedGross = parsePriceValue(item.unitPriceGross);
      const basePrice = parsePriceValue(item.unitPriceNet) ?? (storedGross !== null ? convertGrossToNet(storedGross) : resolveItemBasePrice(item, matchedProduct || request.product));
      const grossPrice = storedGross !== null
        ? storedGross
        : basePrice !== null
          ? convertNetToGross(basePrice)
          : null;
      return {
        id: `${request._id}-${idx}`,
        product: matchedProduct || null,
        productName: item.productName,
        quantity: item.quantity,
        unit: normalizeUnit(item.unit || matchedProduct?.unitOfMeasure || request.unit),
        unitPriceNet: basePrice !== null ? formatPriceInputValue(basePrice) : '',
        unitPriceGross: grossPrice !== null ? formatPriceInputValue(grossPrice) : ''
      };
    }));

    const resolvedStoreId = (request.store && (request.store._id || request.store.id)) || request.storeId || request.store || '';

    const existingEmailRecipients = request.emailRecipients || '';
    setFormValues((prev) => ({
      ...prev,
      priority: request.priority || 'normal',
      storeId: resolvedStoreId || '',
      notes: request.notes || '',
      emailRecipients: existingEmailRecipients,
      sendEmail: Boolean(existingEmailRecipients),
      requestNumber: request.requestNumber || request.referenceCode || request.reference || ''
    }));

    setEditingRequestId(request._id);
    toast('Заредена е заявка за редакция', { icon: '✏️' });
    if (formRef.current) {
      setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleOpenDetails = (request) => {
    setDetailsRequest(request);
  };

  const handleCloseDetails = () => {
    setDetailsRequest(null);
  };

  const handleOpenEmailDialog = (request) => {
    setEmailDialog({ open: true, request, recipients: '', submitting: false });
  };

  const handleCloseEmailDialog = () => {
    setEmailDialog({ open: false, request: null, recipients: '', submitting: false });
  };

  const handleCloseEmailNotification = (_, reason) => {
    if (reason === 'clickaway') {
      return;
    }
    setEmailNotification((prev) => ({ ...prev, open: false }));
  };

  const showEmailStatus = (severity, message) => {
    setEmailNotification({ open: true, severity, message });
  };

  const handleSendEmail = async () => {
    if (!emailDialog.request) {
      return;
    }
    if (!emailDialog.recipients.trim()) {
      toast.error('Въведете поне един имейл адрес');
      return;
    }

    setEmailDialog((prev) => ({ ...prev, submitting: true }));
    try {
      await stockRequestsAPI.sendEmail(emailDialog.request._id, { emailRecipients: emailDialog.recipients });
      console.info(`[Requests] Имейл изпратен успешно за заявка ${emailDialog.request._id}`);
      toast.success('Имейлът е изпратен успешно', { duration: 3000 });
      showEmailStatus('success', 'Имейлът е изпратен успешно');
      setEmailDialog({ open: false, request: null, recipients: '', submitting: false });
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изпращане на имейл';
      console.error(`[Requests] Неуспешно изпращане на имейл за заявка ${emailDialog.request?._id}`, error);
      toast.error(message, { duration: 3000 });
      showEmailStatus('error', message);
      setEmailDialog((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleOpenDeleteDialog = (request) => {
    if (!canModifyRequest(request)) {
      toast.error('Нямате права да изтривате тази заявка');
      return;
    }
    setDeleteDialog({ open: true, request, submitting: false });
  };

  const handleCloseDeleteDialog = () => {
    if (deleteDialog.submitting) {
      return;
    }
    setDeleteDialog({ open: false, request: null, submitting: false });
  };

  const handleConfirmDelete = async () => {
    if (!deleteDialog.request) {
      return;
    }
    setDeleteDialog((prev) => ({ ...prev, submitting: true }));
    try {
      await stockRequestsAPI.delete(deleteDialog.request._id);
      setRequests((prev) => prev.filter((req) => req._id !== deleteDialog.request._id));
      toast.success('Заявката е изтрита');
      if (editingRequestId === deleteDialog.request._id) {
        resetFormState();
      }
      setDeleteDialog({ open: false, request: null, submitting: false });
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изтриване на заявка';
      toast.error(message);
      setDeleteDialog((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmitRequest) {
      toast.error('Нямате права да изпращате заявки');
      return;
    }

    const preparedItems = [];
    for (let i = 0; i < requestItems.length; i += 1) {
      const item = requestItems[i];
      const quantityNumber = Number(item.quantity);
      const productId = item.product?._id;
      const productName = (item.product?.name || item.productName || '').trim();

      if (!productId && !productName) {
        toast.error(`Изберете продукт за позиция ${i + 1}`);
        return;
      }

      if (!Number.isFinite(quantityNumber) || quantityNumber <= 0) {
        toast.error(`Количеството за продукт ${i + 1} трябва да е положително`);
        return;
      }

      const unitPriceNet = parsePriceValue(item.unitPriceNet);
      const unitPriceGross = parsePriceValue(item.unitPriceGross);
      const pricingInfo = requestItemsWithPricing[i]?.pricing;

      preparedItems.push({
        productId,
        productName,
        quantity: quantityNumber,
        unit: normalizeUnit(item.unit || item.product?.unitOfMeasure),
        unitPriceNet,
        unitPriceGross,
        totalNet: pricingInfo?.lineNet,
        totalWithVAT: pricingInfo?.lineWithVAT,
        vatAmount: pricingInfo?.lineVAT
      });
    }

    if (!preparedItems.length) {
      toast.error('Добавете поне един продукт в заявката');
      return;
    }

    if (formValues.sendEmail && !formValues.emailRecipients.trim()) {
      toast.error('Въведете имейл адрес за изпращане');
      return;
    }

    try {
      setSubmitting(true);
      const primaryItem = preparedItems[0];
      const normalizedRequestNumber = formValues.requestNumber?.trim();
      const requestNumberValue = normalizedRequestNumber ? normalizedRequestNumber.toUpperCase() : undefined;
      const payload = {
        storeId: formValues.storeId,
        priority: formValues.priority,
        notes: formValues.notes,
        items: preparedItems.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unit: item.unit,
          unitPriceNet: item.unitPriceNet,
          unitPriceGross: item.unitPriceGross,
          totalNet: item.totalNet,
          totalWithVAT: item.totalWithVAT,
          vatAmount: item.vatAmount
        })),
        productId: primaryItem.productId,
        productName: primaryItem.productName,
        quantity: primaryItem.quantity,
        unit: primaryItem.unit,
        emailRecipients: formValues.sendEmail ? formValues.emailRecipients : '',
        sendEmail: formValues.sendEmail,
        requestNumber: requestNumberValue
      };
      let response;
      let updatedRequest;
      if (editingRequestId) {
        const { emailRecipients, ...updatePayload } = payload;
        response = await stockRequestsAPI.update(editingRequestId, updatePayload);
        updatedRequest = response.data?.data?.request;
      } else {
        response = await stockRequestsAPI.create(payload);
        updatedRequest = response.data?.data?.request;
      }

      if (updatedRequest && requestNumberValue) {
        updatedRequest.requestNumber = updatedRequest.requestNumber || requestNumberValue;
        updatedRequest.referenceCode = updatedRequest.referenceCode || requestNumberValue;
      }

      if (updatedRequest) {
        if (editingRequestId) {
          setRequests((prev) => prev.map((req) => (req._id === updatedRequest._id ? updatedRequest : req)));
          toast.success('Заявката е обновена');
        } else {
          setRequests((prev) => [updatedRequest, ...prev]);
          const emailSent = Boolean(response.data?.data?.emailSent);
          if (emailSent) {
            toast.success('Заявката е изпратена и изпратена по email');
          } else {
            toast.success('Заявката е изпратена');
            if (formValues.sendEmail && formValues.emailRecipients.trim()) {
              toast('Имейлът не беше изпратен автоматично. Проверете SMTP настройките.', { icon: 'ℹ️' });
            }
          }
        }
        if (detailsRequest?._id === updatedRequest._id) {
          setDetailsRequest(updatedRequest);
        }
        resetFormState();
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при изпращане на заявка';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (requestId, newStatus) => {
    if (!canManageStatuses) {
      return;
    }
    try {
      setUpdatingId(requestId);
      const response = await stockRequestsAPI.updateStatus(requestId, { status: newStatus });
      const updated = response.data?.data?.request;
      if (updated) {
        setRequests((prev) => prev.map((req) => {
          if (req._id !== updated._id) {
            return req;
          }
          const merged = { ...req, ...updated };
          if (!updated.requestNumber && req.requestNumber) {
            merged.requestNumber = req.requestNumber;
          }
          if (!updated.referenceCode && req.referenceCode) {
            merged.referenceCode = req.referenceCode;
          }
          return merged;
        }));
        if (detailsRequest?._id === updated._id) {
          setDetailsRequest((prev) => {
            const merged = { ...(prev || {}), ...updated };
            if (!updated.requestNumber && prev?.requestNumber) {
              merged.requestNumber = prev.requestNumber;
            }
            if (!updated.referenceCode && prev?.referenceCode) {
              merged.referenceCode = prev.referenceCode;
            }
            return merged;
          });
        }
        toast.success('Статусът е обновен');
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при обновяване на статуса';
      toast.error(message);
    } finally {
      setUpdatingId(null);
    }
  };

  const resolveStatusChip = (status) => {
    const option = STATUS_OPTIONS.find((opt) => opt.value === status);
    if (!option) {
      return <Chip label={status || 'Непознат'} size="small" />;
    }
    return <Chip label={option.label} color={option.color} size="small" />;
  };

  return (
    <>
      <Box sx={{ p: { xs: 2, md: 4 } }}>
      <Typography variant="h4" sx={{ fontWeight: 600, mb: 1 }}>
        Заявки за стока
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Проследявайте нуждите на магазините и изпращайте заявки за наличности в реално време.
      </Typography>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        {STATUS_OPTIONS.map((status) => (
          <Grid item xs={12} sm={6} md={4} lg={2} key={status.value}>
            <Paper sx={{ p: 2, borderRadius: 3, height: '100%' }}>
              <Typography variant="subtitle2" color="text.secondary">
                {status.label}
              </Typography>
              <Typography variant="h5" sx={{ mt: 1 }}>
                {requestStats[status.value] || 0}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      <Paper sx={{ p: 3, borderRadius: 3, mb: 4 }}>
        <Box component="form" onSubmit={handleSubmit} ref={formRef}>
          <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
            {editingRequestId ? 'Редакция на заявка' : 'Нова заявка'}
          </Typography>
          {editingRequestId && (
            <Typography variant="body2" color="warning.main" sx={{ mb: 2 }}>
              Редактирате съществуваща заявка. Запазете или отменете промените.
            </Typography>
          )}
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <TextField
                label="Номер на заявка"
                value={formValues.requestNumber}
                onChange={handleFormChange('requestNumber')}
                placeholder="Напр. DOM-1-015"
                fullWidth
                helperText="По избор. Ако го оставите празно, номерът се генерира автоматично."
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                select
                label="Магазин"
                value={formValues.storeId || ''}
                onChange={handleFormChange('storeId')}
                fullWidth
                helperText="Оставете празно, ако заявката е за централен склад"
              >
                <MenuItem value="">
                  Централен склад / обща
                </MenuItem>
                {stores.map((store) => (
                  <MenuItem key={store._id} value={store._id}>
                    {store.name}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                select
                label="Приоритет"
                value={formValues.priority}
                onChange={handleFormChange('priority')}
                fullWidth
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TableContainer
                component={Box}
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 2,
                  maxHeight: 320,
                  overflow: 'auto'
                }}
              >
                <Table stickyHeader size="small">
                  <TableHead>
                    <TableRow sx={{ '& .MuiTableCell-root': { py: 1 } }}>
                      <TableCell sx={{ minWidth: 220 }}>Продукт</TableCell>
                      <TableCell sx={{ minWidth: 110 }}>Мярка</TableCell>
                      <TableCell sx={{ minWidth: 110 }}>Количество</TableCell>
                      <TableCell sx={{ minWidth: 150 }}>Ед. цена (с ДДС)</TableCell>
                      <TableCell sx={{ minWidth: 150 }}>Ед. цена без ДДС</TableCell>
                      <TableCell sx={{ minWidth: 130 }}>Общо (с ДДС)</TableCell>
                      <TableCell align="center" sx={{ width: 80 }}>Действия</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {requestItemsWithPricing.map((item, index) => (
                      <TableRow hover key={item.id} sx={{ '& .MuiTableCell-root': { py: 0.5 } }}>
                        <TableCell>
                          <Autocomplete
                            value={item.product}
                            onChange={(event, newValue) => handleItemProductChange(index, newValue)}
                            options={products}
                            getOptionLabel={(option) => option?.name || ''}
                            isOptionEqualToValue={(option, value) => option._id === value?._id}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label="Продукт"
                                placeholder="Търсене..."
                                required
                                fullWidth
                                size="small"
                                margin="dense"
                              />
                            )}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            select
                            label="Мярка"
                            value={item.unit}
                            onChange={(e) => handleItemFieldChange(index, 'unit', e.target.value)}
                            fullWidth
                            size="small"
                            margin="dense"
                          >
                            {MEASURE_UNITS.map((unit) => (
                              <MenuItem key={unit} value={unit}>
                                {unit.toUpperCase()}
                              </MenuItem>
                            ))}
                          </TextField>
                        </TableCell>
                        <TableCell>
                          <TextField
                            label="Количество"
                            type="number"
                            inputProps={{ min: 1, step: 1 }}
                            value={item.quantity}
                            onChange={(e) => handleItemFieldChange(index, 'quantity', e.target.value)}
                            required
                            fullWidth
                            size="small"
                            margin="dense"
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            label="Ед. цена (с ДДС)"
                            type="number"
                            inputProps={{ min: 0, step: 0.01 }}
                            value={item.unitPriceGross || ''}
                            onChange={(e) => handleItemFieldChange(index, 'unitPriceGross', e.target.value)}
                            fullWidth
                            size="small"
                            margin="dense"
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            label="Ед. цена без ДДС"
                            type="number"
                            inputProps={{ min: 0, step: 0.01 }}
                            value={item.unitPriceNet || ''}
                            onChange={(e) => handleItemFieldChange(index, 'unitPriceNet', e.target.value)}
                            fullWidth
                            size="small"
                            margin="dense"
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            label="Общо (с ДДС)"
                            value={item.pricing ? formatPriceInputValue(item.pricing.lineWithVAT) : ''}
                            fullWidth
                            size="small"
                            margin="dense"
                            InputProps={{ readOnly: true }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          {requestItems.length > 1 && (
                            <IconButton
                              color="error"
                              onClick={() => removeRequestItem(index)}
                              aria-label="Премахни продукт"
                              size="small"
                            >
                              <DeleteOutlineIcon />
                            </IconButton>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5 }}>
                <Button
                  type="button"
                  variant="contained"
                  color="success"
                  startIcon={<AddCircleOutlineIcon />}
                  onClick={addRequestItem}
                >
                  Добави продукт
                </Button>
              </Box>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Бележка"
                value={formValues.notes}
                onChange={handleFormChange('notes')}
                multiline
                minRows={2}
                fullWidth
                placeholder="Допълнителна информация към склада"
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={(
                  <Switch
                    checked={formValues.sendEmail}
                    onChange={(event) => setFormValues((prev) => ({
                      ...prev,
                      sendEmail: event.target.checked
                    }))}
                    color="primary"
                  />
                )}
                label="Изпрати заявката по Email"
              />
              {formValues.sendEmail && (
                <TextField
                  label="Email получатели"
                  value={formValues.emailRecipients}
                  onChange={handleFormChange('emailRecipients')}
                  placeholder="supply@company.com, warehouse@example.com"
                  fullWidth
                  sx={{ mt: 1 }}
                  helperText="Разделяйте адресите със запетая или точка и запетая"
                />
              )}
            </Grid>
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Paper
                  elevation={0}
                  sx={{
                    border: '1px dashed',
                    borderColor: 'divider',
                    borderRadius: 2,
                    p: 2,
                    bgcolor: 'background.paper',
                    minWidth: { xs: '100%', sm: '70%', md: '50%', lg: '40%' }
                  }}
                >
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                    Финансова разбивка
                  </Typography>
                  {requestFormHasPricing ? (
                    <Stack spacing={1.5}>
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Данъчна основа
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(requestFormTotals.net)}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          ДДС (20%)
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(requestFormTotals.vat)}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Сума за плащане
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(requestFormTotals.gross)}
                        </Typography>
                      </Box>
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Добавете продукти с цени за да видите автоматична разбивка.
                    </Typography>
                  )}
                </Paper>
              </Box>
            </Grid>
          </Grid>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 3 }}>
            <Button type="submit" variant="contained" disabled={submitting || !canSubmitRequest}>
              {submitting ? 'Изпращане...' : editingRequestId ? 'Запази промените' : 'Изпрати заявка'}
            </Button>
            <Button
              type="button"
              variant="outlined"
              onClick={resetFormState}
            >
              {editingRequestId ? 'Откажи редакцията' : 'Изчисти формата'}
            </Button>
          </Stack>
        </Box>
      </Paper>

      <Paper sx={{ p: 3, borderRadius: 3 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          alignItems={{ xs: 'flex-start', md: 'center' }}
          justifyContent="space-between"
          sx={{ mb: 3 }}
        >
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }}>
            <TextField
              select
              label="Статус"
              size="small"
              value={filters.status}
              onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="all">Всички</MenuItem>
              {STATUS_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel id="requests-store-filter-label">Магазин</InputLabel>
              <Select
                labelId="requests-store-filter-label"
                label="Магазин"
                value={filters.storeId}
                onChange={(event) => setFilters((prev) => ({ ...prev, storeId: event.target.value }))}
              >
                <MenuItem value="all">Всички магазини</MenuItem>
                <MenuItem value="mine" disabled={!user?.storeId}>
                  Моят магазин
                </MenuItem>
                {stores.map((store) => (
                  <MenuItem key={store._id} value={store._id}>
                    {store.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
          <FormControlLabel
            control={
              <Switch
                checked={filters.mine}
                onChange={(event) => setFilters((prev) => ({ ...prev, mine: event.target.checked }))}
                color="primary"
              />
            }
            label="Само моите заявки"
          />
        </Stack>

        <Divider sx={{ mb: 3 }} />

        {loadingRequests ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        ) : requests.length === 0 ? (
          <Box sx={{ py: 4, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              Няма намерени заявки по избраните критерии.
            </Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Заявка</TableCell>
                  <TableCell>Магазин</TableCell>
                  <TableCell align="center">Позиции</TableCell>
                  <TableCell align="right">Общо количество</TableCell>
                  <TableCell align="right">Стойност (с ДДС)</TableCell>
                  <TableCell>Приоритет</TableCell>
                  <TableCell>Статус</TableCell>
                  <TableCell>Подадена от</TableCell>
                  <TableCell>Дата</TableCell>
                  <TableCell align="right">Действия</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {requests.map((request) => {
                  const requestItemsList = resolveRequestItems(request);
                  const enrichedItems = requestItemsList.map((item) => enhanceRequestItemWithPricing(item, request.product));
                  const totalQuantity = getRequestTotalQuantity(request);
                  const requestHasPricing = enrichedItems.some((item) => item.pricing);
                  const requestTotalAmount = requestHasPricing
                    ? enrichedItems.reduce((sum, item) => sum + (item.pricing?.lineWithVAT || 0), 0)
                    : null;
                  const requestNumber = getRequestDisplayNumber(request);
                  const shouldShowReference = Boolean(request.referenceCode && request.referenceCode !== requestNumber);
                  const itemCount = requestItemsList.length;
                  const priorityChip = (
                    <Chip
                      label={PRIORITY_OPTIONS.find((opt) => opt.value === request.priority)?.label || 'Няма'}
                      color={PRIORITY_CHIP_COLOR[request.priority] || 'default'}
                      size="small"
                    />
                  );
                  return (
                    <TableRow key={request._id} hover>
                      <TableCell>
                        <Stack spacing={0.5}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{requestNumber}</Typography>
                          {request.notes && (
                            <Tooltip title={request.notes} placement="top-start">
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {request.notes}
                              </Typography>
                            </Tooltip>
                          )}
                          {shouldShowReference && (
                            <Typography variant="caption" color="text.secondary">
                              Референция: {request.referenceCode}
                            </Typography>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {request.store?.name || request.storeName || '—'}
                      </TableCell>
                      <TableCell align="center">
                        <Chip label={itemCount || 0} size="small" variant="outlined" />
                      </TableCell>
                      <TableCell align="right">{totalQuantity}</TableCell>
                      <TableCell align="right">
                        {requestHasPricing ? formatCurrency(requestTotalAmount) : '—'}
                      </TableCell>
                      <TableCell>{priorityChip}</TableCell>
                      <TableCell>
                        {canManageStatuses ? (
                          <Tooltip title="Промени статус" arrow>
                            <TextField
                              select
                              size="small"
                              value={request.status}
                              onChange={(event) => handleStatusChange(request._id, event.target.value)}
                              disabled={updatingId === request._id}
                              sx={{ minWidth: 160 }}
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <MenuItem key={option.value} value={option.value}>
                                  {option.label}
                                </MenuItem>
                              ))}
                            </TextField>
                          </Tooltip>
                        ) : (
                          resolveStatusChip(request.status)
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {request.requestedByName || `${request.requestedBy?.firstName || ''} ${request.requestedBy?.lastName || ''}`.trim() || request.requestedBy?.email || '—'}
                        </Typography>
                        {request.requestedBy?.role && (
                          <Typography variant="caption" color="text.secondary">
                            {request.requestedBy.role}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {request.createdAt ? new Date(request.createdAt).toLocaleString('bg-BG') : '—'}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Tooltip title="Изпрати по email" arrow>
                            <span>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleOpenEmailDialog(request)}
                              >
                                <SendOutlinedIcon fontSize="inherit" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Редактирай заявката" arrow>
                            <span>
                              <IconButton
                                size="small"
                                color="info"
                                onClick={() => handleStartEdit(request)}
                                disabled={!canModifyRequest(request)}
                              >
                                <EditOutlinedIcon fontSize="inherit" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Детайли" arrow>
                            <span>
                              <IconButton
                                size="small"
                                color="default"
                                onClick={() => handleOpenDetails(request)}
                              >
                                <InfoOutlinedIcon fontSize="inherit" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Изтрий" arrow>
                            <span>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleOpenDeleteDialog(request)}
                                disabled={!canModifyRequest(request)}
                              >
                                <DeleteForeverIcon fontSize="inherit" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>

      <Dialog open={Boolean(detailsRequest)} onClose={handleCloseDetails} fullWidth maxWidth="md">
        <DialogTitle>Детайли за заявка</DialogTitle>
        <DialogContent dividers>
          {detailsRequest && (
            <Stack spacing={2}>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">Номер на заявка</Typography>
                <Typography variant="body1" sx={{ fontWeight: 600 }}>{getRequestDisplayNumber(detailsRequest)}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">Магазин</Typography>
                <Typography variant="body1">{detailsRequest.store?.name || detailsRequest.storeName || '—'}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">Приоритет</Typography>
                <Typography variant="body1">
                  {PRIORITY_OPTIONS.find((opt) => opt.value === detailsRequest.priority)?.label || 'Няма'}
                </Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">Статус</Typography>
                {resolveStatusChip(detailsRequest.status)}
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">Бележка</Typography>
                <Typography variant="body1">{detailsRequest.notes || '—'}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>Продукти</Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Продукт</TableCell>
                        <TableCell align="right">Количество</TableCell>
                        <TableCell align="right">Ед. цена (с ДДС)</TableCell>
                        <TableCell align="right">Общо (с ДДС)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {detailItems.map((item, idx) => {
                        const snapshot = getItemPricingSnapshot(item);
                        return (
                          <TableRow key={`${detailsRequest._id}-detail-item-${idx}`}>
                            <TableCell>
                              <Stack spacing={0.25}>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.productName || '—'}</Typography>
                                {(item.product?.sku || item.sku) && (
                                  <Typography variant="caption" color="text.secondary">
                                    SKU: {item.product?.sku || item.sku}
                                  </Typography>
                                )}
                              </Stack>
                            </TableCell>
                            <TableCell align="right">
                              {item.quantity} {item.unit || 'бр.'}
                            </TableCell>
                            <TableCell align="right">
                              {snapshot.unitGross !== null ? formatCurrency(snapshot.unitGross) : '—'}
                            </TableCell>
                            <TableCell align="right">
                              {snapshot.lineGross !== null ? formatCurrency(snapshot.lineGross) : '—'}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
              <Box sx={{ textAlign: { xs: 'left', md: 'right' } }}>
                <Typography variant="subtitle2" color="text.secondary">Обща стойност (с ДДС)</Typography>
                <Typography variant="body1" sx={{ fontWeight: 600 }}>
                  {detailHasPricing ? formatCurrency(detailTotalAmount) : '—'}
                </Typography>
                {!detailHasPricing && (
                  <Typography variant="caption" color="text.secondary">
                    Няма въведени цени за продуктите.
                  </Typography>
                )}
              </Box>
              {Array.isArray(detailsRequest.history) && detailsRequest.history.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>История</Typography>
                  <List dense>
                    {detailsRequest.history.map((entry, idx) => {
                      const statusLabel = STATUS_OPTIONS.find((opt) => opt.value === entry.status)?.label || entry.status || '—';
                      const updatedAt = entry.updatedAt ? new Date(entry.updatedAt).toLocaleString('bg-BG') : '';
                      const subtitleParts = [statusLabel, updatedAt].filter(Boolean);
                      return (
                        <ListItem key={`${detailsRequest._id}-history-${idx}`} disableGutters>
                          <ListItemText
                            primary={subtitleParts.join(' · ')}
                            secondary={entry.comment || entry.updatedByName || '—'}
                          />
                        </ListItem>
                      );
                    })}
                  </List>
                </Box>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDetails}>Затвори</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={emailDialog.open} onClose={handleCloseEmailDialog} fullWidth maxWidth="sm">
        <DialogTitle>Изпрати заявка по email</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Имейл получатели"
            fullWidth
            value={emailDialog.recipients}
            onChange={(event) => setEmailDialog((prev) => ({ ...prev, recipients: event.target.value }))}
            helperText="Разделяйте адресите със запетая или точка и запетая"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseEmailDialog} disabled={emailDialog.submitting}>
            Откажи
          </Button>
          <Button onClick={handleSendEmail} variant="contained" disabled={emailDialog.submitting}>
            {emailDialog.submitting ? 'Изпращане...' : 'Изпрати'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deleteDialog.open} onClose={handleCloseDeleteDialog}>
        <DialogTitle>Изтриване на заявка</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Сигурни ли сте, че искате да изтриете тази заявка? Действието е необратимо.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDeleteDialog} disabled={deleteDialog.submitting}>
            Откажи
          </Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteDialog.submitting}
          >
            {deleteDialog.submitting ? 'Изтриване...' : 'Изтрий'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={emailNotification.open}
        autoHideDuration={3000}
        onClose={handleCloseEmailNotification}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseEmailNotification}
          severity={emailNotification.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {emailNotification.message}
        </Alert>
      </Snackbar>
    </>
  );
};

export default Requests;
