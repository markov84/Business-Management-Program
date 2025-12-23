import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@mui/material';
import Autocomplete from '@mui/material/Autocomplete';
import {
  AddCircleOutline,
  ContentCopyRounded,
  DeleteOutline,
  DescriptionRounded,
  DoneRounded,
  EditRounded,
  EmailRounded,
  PersonAddAlt1Rounded,
  PrintRounded,
  RestartAltRounded,
  SaveAltRounded
} from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import api, { customersAPI } from '../../services/api';

const VAT_PERCENT = 20;
const VAT_MULTIPLIER = 1 + VAT_PERCENT / 100;
const ACTIVE_PROTOCOL_STORAGE_KEY = 'protocol-active-form';

const quickSubjects = [
  'Протокол за монтаж',
  'Протокол за доставка на стока',
  'Протокол за сервиз и гаранция',
  'Приемо-предавателен протокол',
  'Протокол за извършени услуги',
  'Протокол за предаване на материали',
  'Протокол за въвеждане в експлоатация'
];

const participantTypeOptions = [
  { value: 'person', label: 'Физическо лице' },
  { value: 'company', label: 'Фирма / организация' }
];

const DECIMAL_INPUT_PROPS = {
  inputMode: 'decimal',
  pattern: '[0-9]*[.,]?[0-9]*',
  style: { textAlign: 'right' }
};

const generateUniqueId = (prefix = 'item') => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const safeTrim = (value) => (typeof value === 'string' ? value.trim() : '');

const parseNumberInput = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value
    .replace(/лв/gi, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!normalized || normalized === '.' || normalized === '-' || normalized === '-.') {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeDecimalSeparator = (value) => {
  if (typeof value !== 'string') {
    return value;
  }
  return value.replace(/,/g, '.');
};

const preserveNumericInputValue = (value) => {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toString() : '';
  }
  if (typeof value === 'string') {
    return value;
  }
  return '';
};

const enforceLeadingCapital = (text = '') => {
  if (typeof text !== 'string' || text.length === 0) {
    return text;
  }
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (!char.trim()) {
      continue;
    }
    const upper = char.toLocaleUpperCase('bg-BG');
    if (char === upper) {
      return text;
    }
    return `${text.slice(0, i)}${upper}${text.slice(i + 1)}`;
  }
  return text;
};

const resolveProductUnitPrice = (product = {}) => {
  const candidates = [
    product.unitPrice,
    product.price,
    product.salePrice,
    product.netPrice,
    product.defaultPrice
  ];
  for (const candidate of candidates) {
    const parsed = parseNumberInput(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }
  const netTotal = parseNumberInput(product.totalNet ?? product.totalWithoutVAT ?? product.netTotal);
  const qty = parseNumberInput(product.quantity ?? product.qty ?? 1);
  if (netTotal !== null && qty) {
    return netTotal / qty;
  }
  const grossTotal = parseNumberInput(product.totalWithVAT ?? product.total ?? product.totalPrice);
  if (grossTotal !== null && qty) {
    return grossTotal / (qty * VAT_MULTIPLIER);
  }
  return null;
};

const calculateProductTotals = (quantity, unitPrice) => {
  const qty = parseNumberInput(quantity);
  const price = parseNumberInput(unitPrice);
  if (qty === null || price === null) {
    return { net: '', gross: '' };
  }
  const net = qty * price;
  const gross = net * VAT_MULTIPLIER;
  return {
    net: net.toFixed(2),
    gross: gross.toFixed(2)
  };
};

const calculateGrossFromNet = (netValue) => {
  const net = parseNumberInput(netValue);
  if (net === null || !Number.isFinite(net)) {
    return '';
  }
  const gross = net * VAT_MULTIPLIER;
  return Number.isFinite(gross) ? gross.toFixed(2) : '';
};

const createProtocolProductEntry = (name = '') => ({
  id: generateUniqueId('product'),
  productId: null,
  name: enforceLeadingCapital(name),
  quantity: '',
  unitPrice: '',
  totalNet: '',
  totalWithVAT: '',
  manualTotal: false
});

const normalizeProtocolProduct = (product) => {
  if (!product) {
    return null;
  }
  if (typeof product === 'string') {
    return createProtocolProductEntry(product);
  }
  if (typeof product !== 'object') {
    return null;
  }

  const rawName = product.name || product.productName || product.title || '';
  const resolvedUnitPrice = resolveProductUnitPrice(product);
  const rawNet = product.totalNet ?? product.totalWithoutVAT ?? product.netTotal;
  const rawGross = product.totalWithVAT ?? product.total ?? product.totalPrice;
  const parsedNet = parseNumberInput(rawNet);
  const parsedGross = parseNumberInput(rawGross);
  const resolvedNet = parsedNet !== null
    ? parsedNet
    : parsedGross !== null
      ? parsedGross / VAT_MULTIPLIER
      : null;
  const resolvedGross = parsedGross !== null
    ? parsedGross
    : parsedNet !== null
      ? parsedNet * VAT_MULTIPLIER
      : null;

  const hasExplicitUnitPrice = Object.prototype.hasOwnProperty.call(product, 'unitPrice');
  const hasExplicitNet = Object.prototype.hasOwnProperty.call(product, 'totalNet');
  const hasExplicitGross = Object.prototype.hasOwnProperty.call(product, 'totalWithVAT');
  const quantityValue = Object.prototype.hasOwnProperty.call(product, 'quantity')
    ? product.quantity
    : (product.quantity ?? product.qty ?? '');

  return {
    id: product.id || product._id || generateUniqueId('product'),
    productId: product.productId || product._id || product.id || null,
    name: enforceLeadingCapital(rawName.trim()),
    quantity: preserveNumericInputValue(quantityValue),
    unitPrice: hasExplicitUnitPrice
      ? preserveNumericInputValue(product.unitPrice)
      : resolvedUnitPrice !== null
        ? resolvedUnitPrice.toFixed(2)
        : preserveNumericInputValue(product.price),
    totalNet: hasExplicitNet
      ? preserveNumericInputValue(product.totalNet)
      : resolvedNet !== null
        ? resolvedNet.toFixed(2)
        : '',
    totalWithVAT: hasExplicitGross
      ? preserveNumericInputValue(product.totalWithVAT)
      : resolvedGross !== null
        ? resolvedGross.toFixed(2)
        : '',
    manualTotal: Boolean(product.manualTotal)
  };
};

const normalizeProtocolProducts = (items) => {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((item) => normalizeProtocolProduct(item))
    .filter(Boolean);
};

const formatQuantityDisplay = (value) => {
  const num = parseNumberInput(value);
  if (num === null) {
    return '';
  }
  return Number.isInteger(num) ? `${num}` : num.toFixed(2);
};

const formatCurrencyDisplay = (value) => {
  const num = parseNumberInput(value);
  if (num === null) {
    return '';
  }
  return `${num.toFixed(2)} лв`;
};

const formatProtocolProductLine = (product) => {
  if (!product) {
    return '';
  }
  if (typeof product === 'string') {
    return product.trim();
  }
  const name = product.name?.trim?.() || 'Продукт';
  const qtyText = formatQuantityDisplay(product.quantity);
  const unitText = formatCurrencyDisplay(product.unitPrice);
  const totalText = formatCurrencyDisplay(product.totalWithVAT);
  const segments = [name];
  if (qtyText) {
    segments.push(`количество: ${qtyText}`);
  }
  if (unitText) {
    segments.push(`ед. цена (без ДДС): ${unitText}`);
  }
  if (totalText) {
    segments.push(`общо (с ДДС): ${totalText}`);
  }
  return segments.join(' | ');
};

const computeProtocolTotals = (products = []) => {
  if (!Array.isArray(products) || products.length === 0) {
    return { net: 0, vat: 0, total: 0, mode: 'auto' };
  }
  const netSum = products.reduce((sum, product) => {
    if (product?.manualTotal) {
      const manualNet = parseNumberInput(product?.totalNet);
      return manualNet === null ? sum : sum + manualNet;
    }
    const qty = parseNumberInput(product?.quantity);
    const unitPrice = parseNumberInput(product?.unitPrice);
    if (qty === null || unitPrice === null) {
      const fallbackNet = parseNumberInput(product?.totalNet);
      return fallbackNet === null ? sum : sum + fallbackNet;
    }
    return sum + qty * unitPrice;
  }, 0);
  const manualTotal = products.reduce((sum, product) => {
    const total = parseNumberInput(product?.totalWithVAT);
    if (total === null) {
      return sum;
    }
    return sum + total;
  }, 0);
  const net = Number(netSum.toFixed(2));
  const autoVat = Number((net * VAT_PERCENT / 100).toFixed(2));
  const autoTotal = Number((net + autoVat).toFixed(2));
  if (manualTotal > 0) {
    const manualRounded = Number(manualTotal.toFixed(2));
    const derivedVat = Number((manualRounded - net).toFixed(2));
    return {
      net,
      vat: derivedVat < 0 ? 0 : derivedVat,
      total: manualRounded,
      mode: 'manual'
    };
  }
  return { net, vat: autoVat, total: autoTotal, mode: 'auto' };
};

const formatCustomerAddress = (address) => {
  if (!address || typeof address !== 'object') {
    return '';
  }
  const { street, city, zipCode, country } = address;
  return [street, city, zipCode, country].filter(Boolean).join(', ');
};

const formatParticipantLine = (participant) => {
  if (!participant) {
    return '';
  }

  if (participant.type === 'company') {
    const segments = [participant.companyName || participant.clientLabel || 'Юридическо лице'];
    if (participant.vatNumber) {
      segments.push(`Булстат: ${participant.vatNumber}`);
    }
    if (participant.representative) {
      segments.push(`Представител: ${participant.representative}`);
    }
    if (participant.role) {
      segments.push(`Роля: ${participant.role}`);
    }
    if (participant.contact) {
      segments.push(`Контакт: ${participant.contact}`);
    }
    if (participant.address) {
      segments.push(`Адрес: ${participant.address}`);
    }
    if (participant.notes) {
      segments.push(`Бележки: ${participant.notes}`);
    }
    return segments.join(' | ');
  }

  const segments = [participant.fullName || participant.clientLabel || 'Физическо лице'];
  if (participant.identifier) {
    segments.push(`Документ/ЕГН: ${participant.identifier}`);
  }
  if (participant.role) {
    segments.push(`Роля: ${participant.role}`);
  }
  if (participant.contact) {
    segments.push(`Контакт: ${participant.contact}`);
  }
  if (participant.address) {
    segments.push(`Адрес: ${participant.address}`);
  }
  if (participant.notes) {
    segments.push(`Бележки: ${participant.notes}`);
  }
  return segments.join(' | ');
};

const getParticipantDisplayLabel = (participant) => {
  if (!participant) {
    return '';
  }
  if (participant.type === 'company') {
    return participant.companyName || participant.clientLabel || participant.fullName || 'Фирма';
  }
  const personName = participant.fullName && participant.fullName.trim().length
    ? participant.fullName
    : `${participant.firstName || ''} ${participant.lastName || ''}`.trim();
  return personName || participant.clientLabel || participant.companyName || 'Участник';
};

const getParticipantSignatureName = (participant) => {
  if (!participant) {
    return '';
  }
  if (participant.type === 'company') {
    return participant.representative || participant.companyName || participant.clientLabel || participant.fullName;
  }
  return participant.fullName || participant.clientLabel || participant.companyName || 'Участник';
};

const mapCustomerToAutocompleteOption = (customer) => {
  if (!customer) {
    return null;
  }
  const id = customer._id || customer.id;
  if (!id) {
    return null;
  }
  const rawType = (customer.customerType || customer.type || '').toLowerCase();
  const isBusiness = ['business', 'corporate', 'company'].includes(rawType);
  const baseName = [
    customer.businessInfo?.companyName,
    customer.companyName,
    customer.name,
    `${customer.firstName || ''} ${customer.lastName || ''}`.trim(),
    customer.contactPerson
  ].find((value) => typeof value === 'string' && value.trim().length > 0);
  return {
    id,
    label: safeTrim(baseName) || 'Клиент',
    type: isBusiness ? 'business' : 'individual',
    raw: customer
  };
};

const mapProductToAutocompleteOption = (product) => {
  if (!product) {
    return null;
  }
  const id = product._id || product.id || product.productId;
  const label = [product.name, product.productName, product.title, product.sku]
    .filter((value) => typeof value === 'string' && value.trim().length > 0)[0];
  if (!label) {
    return null;
  }
  return {
    id,
    label: enforceLeadingCapital(label.trim()),
    unitPrice: resolveProductUnitPrice(product),
    sku: product.sku || product.code || ''
  };
};

const parseContactDetails = (contact = '') => {
  if (!contact || typeof contact !== 'string') {
    return { email: '', phone: '' };
  }
  const entries = contact
    .split(/[,;/\n]/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  let email = '';
  let phone = '';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  entries.forEach((entry) => {
    if (!email && emailRegex.test(entry)) {
      email = entry;
      return;
    }
    if (!phone) {
      const digits = entry.replace(/[^+\d]/g, '');
      if (digits.length >= 6) {
        phone = entry;
      }
    }
  });
  return { email, phone };
};

const buildAddressPayload = (rawAddress = '') => {
  const trimmed = safeTrim(rawAddress);
  if (!trimmed) {
    return {
      street: '',
      city: '',
      postalCode: '',
      country: 'България'
    };
  }
  const parts = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const [street, city, postalCode] = parts;
  return {
    street: street || trimmed,
    city: city || '',
    postalCode: postalCode || '',
    zipCode: postalCode || '',
    country: 'България'
  };
};

const buildParticipantNotes = (participant = {}) => {
  const sections = [];
  if (participant.role) {
    sections.push(`Роля: ${participant.role}`);
  }
  if (participant.identifier) {
    sections.push(`Идентификатор: ${participant.identifier}`);
  }
  if (participant.notes) {
    sections.push(participant.notes);
  }
  return sections.join(' | ');
};

const buildParticipantCustomerPayload = (participant) => {
  if (!participant) {
    return null;
  }
  const isCompany = participant.type === 'company';
  const nameSource = isCompany
    ? safeTrim(participant.companyName) || safeTrim(participant.clientLabel) || safeTrim(participant.fullName)
    : safeTrim(participant.fullName) || safeTrim(participant.clientLabel) || safeTrim(participant.companyName);
  if (!nameSource) {
    return null;
  }
  const { email, phone } = parseContactDetails(participant.contact);
  const payload = {
    name: nameSource,
    customerType: isCompany ? 'corporate' : 'individual',
    contactPerson: isCompany
      ? safeTrim(participant.representative) || safeTrim(participant.fullName) || nameSource
      : nameSource,
    taxNumber: isCompany ? safeTrim(participant.vatNumber) : '',
    notes: buildParticipantNotes(participant),
    address: buildAddressPayload(participant.address),
    status: 'active',
    isActive: true
  };
  if (email) {
    payload.email = email;
  }
  if (phone) {
    payload.phone = phone;
  }
  return payload;
};

const buildParticipantSummaryList = (participant = {}) => {
  const rows = [];
  if (participant.type === 'company') {
    if (participant.companyName) {
      rows.push({ label: 'Фирма', value: participant.companyName });
    }
    if (participant.vatNumber) {
      rows.push({ label: 'ДДС/ЕИК', value: participant.vatNumber });
    }
    if (participant.representative) {
      rows.push({ label: 'МОЛ / Представител', value: participant.representative });
    }
  } else {
    if (participant.fullName) {
      rows.push({ label: 'Име', value: participant.fullName });
    }
    if (participant.identifier) {
      rows.push({ label: 'Документ', value: participant.identifier });
    }
  }
  if (participant.contact) {
    rows.push({ label: 'Контакт', value: participant.contact });
  }
  if (participant.address) {
    rows.push({ label: 'Адрес', value: participant.address });
  }
  if (participant.notes) {
    rows.push({ label: 'Бележки', value: participant.notes });
  }
  return rows;
};

const createEmptyParticipant = (type = 'person') => ({
  id: generateUniqueId('participant'),
  type,
  fullName: '',
  identifier: '',
  companyName: '',
  vatNumber: '',
  representative: '',
  role: '',
  contact: '',
  address: '',
  notes: '',
  clientId: null,
  clientLabel: ''
});

const createDefaultProtocol = () => ({
  id: null,
  protocolNumber: '',
  protocolDate: new Date().toISOString().split('T')[0],
  referenceInvoice: '',
  subject: '',
  location: '',
  participants: '',
  participantEntries: [],
  products: [],
  signatories: [],
  agenda: '',
  decisions: '',
  notes: ''
});

const Protocols = () => {
  const [protocolForm, setProtocolForm] = useState(createDefaultProtocol());
  const [savedProtocols, setSavedProtocols] = useState([]);
  const [productInput, setProductInput] = useState('');
  const [availableProducts, setAvailableProducts] = useState([]);
  const [fetchedCustomers, setFetchedCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailForm, setEmailForm] = useState({
    to: '',
    cc: '',
    subject: '',
    message: ''
  });
  const [participantSaveState, setParticipantSaveState] = useState({});
  const [collapsedParticipants, setCollapsedParticipants] = useState({});
  const [participantsViewCollapsed, setParticipantsViewCollapsed] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [formHydrated, setFormHydrated] = useState(false);

  const participantEntries = protocolForm.participantEntries || [];

  const customerOptions = useMemo(() => fetchedCustomers, [fetchedCustomers]);

  const productOptions = useMemo(() => {
    const seenIds = new Set();
    return (availableProducts || [])
      .map((product) => mapProductToAutocompleteOption(product))
      .filter((option) => {
        if (!option) {
          return false;
        }
        if (option.id) {
          if (seenIds.has(option.id)) {
            return false;
          }
          seenIds.add(option.id);
        }
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label, 'bg'));
  }, [availableProducts]);

  const participantLines = useMemo(() => {
    return participantEntries
      .map((participant) => formatParticipantLine(participant))
      .filter((line) => typeof line === 'string' && line.trim().length > 3);
  }, [participantEntries]);

  const participantSignatureNames = useMemo(() => {
    return participantEntries
      .map((participant) => getParticipantSignatureName(participant))
      .filter((name) => typeof name === 'string' && name.trim().length > 0);
  }, [participantEntries]);

  const participantDisplayNames = useMemo(() => {
    return participantEntries
      .map((participant) => getParticipantDisplayLabel(participant))
      .filter((name) => typeof name === 'string' && name.trim().length > 0);
  }, [participantEntries]);

  const protocolProducts = useMemo(() => normalizeProtocolProducts(protocolForm.products), [protocolForm.products]);
  const protocolTotals = useMemo(() => computeProtocolTotals(protocolProducts), [protocolProducts]);

  useEffect(() => {
    try {
      const storedForm = window.localStorage.getItem(ACTIVE_PROTOCOL_STORAGE_KEY);
      if (storedForm) {
        const parsed = JSON.parse(storedForm);
        setProtocolForm((prev) => {
          const base = createDefaultProtocol();
          return {
            ...base,
            ...parsed,
            participantEntries: Array.isArray(parsed?.participantEntries)
              ? parsed.participantEntries
              : base.participantEntries,
            products: normalizeProtocolProducts(parsed?.products || base.products),
            signatories: Array.isArray(parsed?.signatories)
              ? parsed.signatories
              : base.signatories
          };
        });
      }
    } catch (error) {
      console.warn('Неуспешно зареждане на незаписана форма:', error);
    } finally {
      setFormHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!editingProductId) {
      return;
    }
    const stillExists = protocolProducts.some((product) => product.id === editingProductId);
    if (!stillExists) {
      setEditingProductId(null);
    }
  }, [protocolProducts, editingProductId]);

  useEffect(() => {
    setCollapsedParticipants((prev) => {
      const next = {};
      let changed = false;
      participantEntries.forEach((participant) => {
        if (!participant?.id) {
          return;
        }
        if (Object.prototype.hasOwnProperty.call(prev, participant.id)) {
          next[participant.id] = prev[participant.id];
        } else {
          next[participant.id] = participantEntries.length ? true : false;
          changed = true;
        }
      });
      const prevKeys = Object.keys(prev);
      if (prevKeys.length !== Object.keys(next).length) {
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [participantEntries]);

  useEffect(() => {
    let isMounted = true;

    const fetchProducts = async () => {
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

        if (isMounted) {
          setAvailableProducts(aggregated);
        }
      } catch (error) {
        console.error('Грешка при зареждане на продукти за протоколи:', error);
      }
    };

    fetchProducts();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchCustomers = async () => {
      setCustomersLoading(true);
      try {
        const response = await customersAPI.getAll({
          limit: 200,
          sortBy: 'firstName',
          sortOrder: 'asc',
          isActive: 'true'
        });
        const dataPayload = Array.isArray(response.data?.data)
          ? response.data.data
          : Array.isArray(response.data?.customers)
            ? response.data.customers
            : Array.isArray(response.data)
              ? response.data
              : [];
        if (isMounted) {
          const normalized = dataPayload
            .filter(Boolean)
            .map((customer) => mapCustomerToAutocompleteOption(customer))
            .filter(Boolean);
          setFetchedCustomers(normalized);
        }
      } catch (error) {
        console.error('Грешка при зареждане на клиенти за участници:', error);
      } finally {
        if (isMounted) {
          setCustomersLoading(false);
        }
      }
    };

    fetchCustomers();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem('protocolDrafts');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const normalized = parsed.map((draft) => ({
            ...draft,
            products: normalizeProtocolProducts(draft.products)
          }));
          setSavedProtocols(normalized);
        }
      }
    } catch (error) {
      console.warn('Неуспешно зареждане на локални чернови:', error);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('protocolDrafts', JSON.stringify(savedProtocols));
    } catch (error) {
      console.warn('Неуспешно запазване на локални чернови:', error);
    }
  }, [savedProtocols]);

  useEffect(() => {
    if (!formHydrated) {
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_PROTOCOL_STORAGE_KEY, JSON.stringify(protocolForm));
    } catch (error) {
      console.warn('Неуспешно запазване на незаписана форма:', error);
    }
  }, [protocolForm, formHydrated]);

  useEffect(() => {
    try {
      window.localStorage.removeItem('protocolCustomParticipants');
    } catch (error) {
      console.warn('Неуспешно изтриване на временни участници:', error);
    }
  }, []);

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setProtocolForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleReset = () => {
    try {
      window.localStorage.removeItem(ACTIVE_PROTOCOL_STORAGE_KEY);
    } catch (error) {
      console.warn('Неуспешно изчистване на незаписана форма:', error);
    }
    setProtocolForm(createDefaultProtocol());
    setProductInput('');
    setEditingProductId(null);
    toast.success('Формата е изчистена');
  };

  const handleApplySubject = (value) => {
    setProtocolForm((prev) => ({ ...prev, subject: value }));
  };

  const handleAddProduct = (directValue) => {
    const optionPayload = directValue && typeof directValue === 'object' && !Array.isArray(directValue)
      ? directValue
      : null;
    const rawValue = optionPayload?.label
      || (typeof directValue === 'string' ? directValue : productInput);
    const value = (rawValue || '').trim();
    if (!value) {
      return;
    }

    const normalizedProducts = normalizeProtocolProducts(protocolForm.products);
    const matchedOption = optionPayload || productOptions.find((option) => (
      option?.label?.toLowerCase() === value.toLowerCase()
    ));
    const duplicateExists = normalizedProducts.some((existing) => {
      const sameName = existing.name?.trim().toLowerCase() === value.toLowerCase();
      const sameId = matchedOption?.id && existing.productId && matchedOption.id === existing.productId;
      return sameName || sameId;
    });
    if (duplicateExists) {
      toast.error('Този продукт вече е добавен');
      setProductInput('');
      return;
    }

    const normalizedName = enforceLeadingCapital(value);
    const newEntry = createProtocolProductEntry(normalizedName);
    if (matchedOption?.id) {
      newEntry.productId = matchedOption.id;
    }
    if (matchedOption?.unitPrice !== null && matchedOption?.unitPrice !== undefined) {
      const defaultQty = 1;
      newEntry.quantity = defaultQty.toString();
      newEntry.unitPrice = matchedOption.unitPrice.toFixed(2);
      const { net, gross } = calculateProductTotals(newEntry.quantity, newEntry.unitPrice);
      newEntry.totalNet = net;
      newEntry.totalWithVAT = gross;
    }

    setProtocolForm((prev) => ({
      ...prev,
      products: [...normalizeProtocolProducts(prev.products), newEntry]
    }));
    setProductInput('');
    setEditingProductId(newEntry.id);
  };

  const handleProductKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleAddProduct();
    }
  };

  const handleProductFieldKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      setEditingProductId(null);
    }
  };

  const handleRemoveProduct = (index) => {
    const target = protocolProducts[index];
    setProtocolForm((prev) => ({
      ...prev,
      products: normalizeProtocolProducts(prev.products).filter((_, idx) => idx !== index)
    }));
    if (target?.id && target.id === editingProductId) {
      setEditingProductId(null);
    }
  };

  const handleUpdateProductEntry = (index, field, rawValue) => {
    setProtocolForm((prev) => {
      const products = normalizeProtocolProducts(prev.products);
      if (!products[index]) {
        return prev;
      }
      const updated = { ...products[index] };
      const value = typeof rawValue === 'string' ? rawValue : rawValue ?? '';
      const sanitizedValue = ['quantity', 'unitPrice', 'totalNet', 'totalWithVAT'].includes(field)
        ? normalizeDecimalSeparator(value)
        : value;
      if (field === 'quantity' || field === 'unitPrice') {
        updated[field] = sanitizedValue;
        if (!updated.manualTotal) {
          const { net, gross } = calculateProductTotals(
            field === 'quantity' ? sanitizedValue : updated.quantity,
            field === 'unitPrice' ? sanitizedValue : updated.unitPrice
          );
          updated.totalNet = net;
          updated.totalWithVAT = gross;
        }
      } else if (field === 'totalNet') {
        updated.totalNet = sanitizedValue;
        const hasValue = Boolean(sanitizedValue && sanitizedValue.toString().trim().length);
        updated.manualTotal = hasValue;
        updated.totalWithVAT = hasValue ? calculateGrossFromNet(sanitizedValue) : '';
      } else if (field === 'totalWithVAT') {
        updated.totalWithVAT = sanitizedValue;
        updated.manualTotal = Boolean(sanitizedValue && sanitizedValue.toString().trim().length);
      } else if (field === 'name') {
        updated.name = enforceLeadingCapital(value);
      }
      products[index] = updated;
      return { ...prev, products };
    });
  };

  const setParticipantCollapsedState = (id, collapsed) => {
    if (!id) {
      return;
    }
    setCollapsedParticipants((prev) => ({
      ...prev,
      [id]: collapsed
    }));
  };

  const handleAddParticipant = (type = 'person') => {
    const newParticipant = createEmptyParticipant(type);
    setProtocolForm((prev) => ({
      ...prev,
      participantEntries: [...(prev.participantEntries || []), newParticipant]
    }));
    setParticipantCollapsedState(newParticipant.id, false);
  };

  const handleRemoveParticipantEntry = (index) => {
    const target = participantEntries[index];
    setProtocolForm((prev) => ({
      ...prev,
      participantEntries: (prev.participantEntries || []).filter((_, idx) => idx !== index)
    }));
    if (target?.id) {
      setCollapsedParticipants((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
    }
  };


  const handleUpdateParticipantField = (index, field, value) => {
    setProtocolForm((prev) => {
      const entries = [...(prev.participantEntries || [])];
      const current = entries[index];
      if (!current) {
        return prev;
      }
      let updated = { ...current, [field]: value };
      if (field === 'type') {
        updated = {
          ...current,
          type: value,
          ...(value === 'person'
            ? { companyName: '', vatNumber: '', representative: '' }
            : { fullName: '', identifier: '' })
        };
      }
      entries[index] = updated;
      return { ...prev, participantEntries: entries };
    });
  };

  const handleApplyCustomerToParticipant = (index, option) => {
    setProtocolForm((prev) => {
      const entries = [...(prev.participantEntries || [])];
      const current = entries[index];
      if (!current) {
        return prev;
      }
      if (!option) {
        entries[index] = { ...current, clientId: null, clientLabel: '' };
        return { ...prev, participantEntries: entries };
      }
      const customer = option.raw || {};
      const personName = `${customer.firstName || ''} ${customer.lastName || ''}`.trim();
      const rawType = (customer.customerType || customer.type || option?.type || '').toLowerCase();
      const isBusiness = ['business', 'corporate', 'company'].includes(rawType);
      const companyName = customer.businessInfo?.companyName
        || customer.companyName
        || customer.name
        || option.label
        || current.companyName;
      const taxNumber = customer.businessInfo?.vatNumber
        || customer.vatNumber
        || customer.taxNumber
        || current.vatNumber;
      const representative = customer.contactPerson
        || customer.businessInfo?.representative
        || personName
        || current.representative;
      const contactDetails = [customer.phone, customer.email]
        .filter(Boolean)
        .join(' / ') || current.contact;
      const formattedAddress = formatCustomerAddress(customer.address) || current.address;
      entries[index] = {
        ...current,
        clientId: option.id,
        clientLabel: option.label,
        type: isBusiness ? 'company' : 'person',
        fullName: isBusiness
          ? (current.fullName || customer.contactPerson || personName || customer.name)
          : (personName || customer.name || current.fullName),
        companyName: isBusiness ? companyName : current.companyName,
        vatNumber: isBusiness ? taxNumber : current.vatNumber,
        representative: isBusiness ? representative : current.representative,
        contact: contactDetails,
        address: formattedAddress,
        notes: current.notes
      };
      return { ...prev, participantEntries: entries };
    });
    const participantId = participantEntries[index]?.id;
    if (participantId) {
      if (option) {
        setParticipantCollapsedState(participantId, true);
      } else {
        setParticipantCollapsedState(participantId, false);
      }
    }
  };

  const handleSaveParticipantAsCustomer = async (index) => {
    const entry = participantEntries[index];
    if (!entry) {
      toast.error('Невалиден участник');
      return;
    }
    if (entry.clientId) {
      toast.success('Участникът вече е свързан с клиент');
      return;
    }
    const payload = buildParticipantCustomerPayload(entry);
    if (!payload) {
      toast.error('Попълни името преди да запазиш участника като клиент');
      return;
    }

    setParticipantSaveState((prev) => ({ ...prev, [entry.id]: true }));
    try {
      const response = await customersAPI.create(payload);
      const createdCustomer = response.data?.data || response.data;
      const option = mapCustomerToAutocompleteOption(createdCustomer);
      if (!option) {
        throw new Error('Липсва информация за създадения клиент');
      }

      setFetchedCustomers((prev) => {
        const existingIndex = prev.findIndex((customer) => customer.id === option.id);
        if (existingIndex >= 0) {
          const clone = [...prev];
          clone[existingIndex] = option;
          return clone;
        }
        return [option, ...prev];
      });

      setProtocolForm((prev) => {
        const entries = [...(prev.participantEntries || [])];
        if (!entries[index]) {
          return prev;
        }
        const updatedContact = entries[index].contact
          || createdCustomer?.phone
          || createdCustomer?.email
          || payload.phone
          || payload.email
          || '';
        const updatedParticipant = {
          ...entries[index],
          clientId: option.id,
          clientLabel: option.label,
          contact: updatedContact
        };
        if (entries[index].type === 'company') {
          updatedParticipant.companyName = entries[index].companyName || option.label;
          updatedParticipant.representative = entries[index].representative
            || payload.contactPerson
            || createdCustomer?.contactPerson
            || '';
        } else {
          updatedParticipant.fullName = entries[index].fullName || payload.name;
        }
        entries[index] = updatedParticipant;
        return { ...prev, participantEntries: entries };
      });

      setParticipantCollapsedState(entry.id, true);

      toast.success('Участникът е добавен към клиентите');
    } catch (error) {
      console.error('Грешка при запазване на участник като клиент:', error);
      const message = error.response?.data?.message || 'Неуспешно запазване на клиент';
      toast.error(message);
    } finally {
      setParticipantSaveState((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
    }
  };

  const handleAddSignatory = (name = '') => {
    setProtocolForm((prev) => ({
      ...prev,
      signatories: [...(prev.signatories || []), { name }]
    }));
  };

  const handleRemoveSignatory = (index) => {
    setProtocolForm((prev) => ({
      ...prev,
      signatories: (prev.signatories || []).filter((_, idx) => idx !== index)
    }));
  };

  const handleUpdateSignatory = (index, value) => {
    setProtocolForm((prev) => {
      const updated = [...(prev.signatories || [])];
      updated[index] = { name: value };
      return { ...prev, signatories: updated };
    });
  };

  const handleGenerateSignatories = () => {
    const fallback = (protocolForm.participants || '')
      .split(/[\n,;]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    const base = participantSignatureNames.length ? participantSignatureNames : fallback;
    if (base.length === 0) {
      toast.error('Няма попълнени участници, за да генерирам подписи');
      return;
    }
    setProtocolForm((prev) => ({
      ...prev,
      signatories: base.map((name) => ({ name }))
    }));
    toast.success('Подписите са генерирани от списъка с участници');
  };

  const handleSaveDraft = () => {
    const draft = {
      ...protocolForm,
      products: protocolProducts.map((product) => ({ ...product })),
      signatories: [...(protocolForm.signatories || [])],
      participantEntries: participantEntries.map((entry) => ({ ...entry })),
      id: protocolForm.id || Date.now()
    };
    setSavedProtocols((prev) => {
      const updated = [draft, ...prev.filter((item) => item.id !== draft.id)]
        .slice(0, 8);
      return updated;
    });
    toast.success('Протоколът е запазен като чернова');
  };

  const buildProtocolSummaryText = () => {
    const participantLinesToUse = participantLines.length
      ? participantLines.map((line, index) => `${index + 1}. ${line}`)
      : (protocolForm.participants?.trim()
        ? [protocolForm.participants.trim()]
        : []);
    const participantsText = participantLinesToUse.length
      ? `Участници:\n${participantLinesToUse.join('\n')}\n\n`
      : '';
    const productLines = protocolProducts
      .map((product, index) => `${index + 1}. ${formatProtocolProductLine(product)}`)
      .filter((line) => line && line.length > 3);
    const productsText = productLines.length
      ? `Продукти:\n${productLines.join('\n')}\n\n`
      : '';
    const totalsText = protocolTotals.total > 0
      ? `Финансово обобщение:\n` +
      [`- Данъчна основа: ${formatCurrencyDisplay(protocolTotals.net) || '0.00 лв'}`,
      `- ДДС (${VAT_PERCENT}%): ${formatCurrencyDisplay(protocolTotals.vat) || '0.00 лв'}`,
      `- Сума за плащане: ${formatCurrencyDisplay(protocolTotals.total) || '0.00 лв'}`
      ].join('\n') + '\n\n'
      : '';
    const signatoriesText = (protocolForm.signatories?.length)
      ? `Подписващи:\n${protocolForm.signatories.map((sig, index) => `${index + 1}. ${sig.name || '________________'}`).join('\n')}\n\n`
      : '';
    return `Протокол № ${protocolForm.protocolNumber || '---'}\n` +
      `Дата: ${protocolForm.protocolDate}\n` +
      `${protocolForm.subject}\n\n` +
      `Място: ${protocolForm.location}\n` +
      participantsText +
      productsText +
      totalsText +
      signatoriesText +
      `Описание / дневен ред:\n${protocolForm.agenda}\n\n` +
      `Решения и действия:\n${protocolForm.decisions}\n\n` +
      `Бележки:\n${protocolForm.notes}`;
  };

  const isValidEmail = (value) => {
    if (!value) {
      return false;
    }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  };

  const parseEmailList = (value) => {
    if (!value?.trim()) {
      return [];
    }
    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  };

  const getDefaultEmailSubject = () => {
    return protocolForm.protocolNumber
      ? `Протокол ${protocolForm.protocolNumber}`
      : `Протокол ${protocolForm.protocolDate}`;
  };

  const handleEmailFieldChange = (field) => (event) => {
    const value = event.target.value;
    setEmailForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCopyToClipboard = async () => {
    const text = buildProtocolSummaryText();
    try {
      if (!navigator?.clipboard) {
        throw new Error('Clipboard API не е наличен');
      }
      await navigator.clipboard.writeText(text);
      toast.success('Текстът е копиран');
    } catch (error) {
      toast.error('Неуспешно копиране');
    }
  };

  const handleOpenEmailDialog = () => {
    setEmailForm({
      to: '',
      cc: '',
      subject: getDefaultEmailSubject(),
      message: 'Здравейте,\n\nИзпращам Ви протокола.'
    });
    setEmailDialogOpen(true);
  };

  const handleCloseEmailDialog = () => {
    if (sendingEmail) {
      return;
    }
    setEmailDialogOpen(false);
  };

  const handleSendProtocolEmail = async () => {
    if (!isValidEmail(emailForm.to)) {
      toast.error('Въведи валиден имейл на получателя');
      return;
    }
    const ccList = parseEmailList(emailForm.cc);
    const hasInvalidCc = ccList.some((email) => !isValidEmail(email));
    if (hasInvalidCc) {
      toast.error('Провери списъка с копия – има невалиден имейл');
      return;
    }

    setSendingEmail(true);
    try {
      await api.post('/api/v1/protocols/send-email', {
        to: emailForm.to.trim(),
        cc: ccList,
        subject: emailForm.subject?.trim() || getDefaultEmailSubject(),
        message: emailForm.message?.trim() || buildProtocolSummaryText(),
        protocol: {
          ...protocolForm,
          participantLines,
          signatoryNames: participantSignatureNames,
          products: protocolProducts,
          totals: protocolTotals
        }
      });
      toast.success('Протоколът беше изпратен по имейл');
      setEmailDialogOpen(false);
    } catch (error) {
      console.error('Грешка при изпращане на протокол:', error);
      toast.error('Неуспешно изпращане на имейл');
    } finally {
      setSendingEmail(false);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Разрешете изскачащи прозорци за печат');
      return;
    }

    const productTableRows = protocolProducts.map((product, index) => ({
      index: index + 1,
      name: product.name?.trim() || `Продукт ${index + 1}`,
      quantity: formatQuantityDisplay(product.quantity) || '—',
      unitPrice: formatCurrencyDisplay(product.unitPrice) || '—',
      totalNet: formatCurrencyDisplay(product.totalNet) || '—'
    }));
    const fallbackParticipants = (protocolForm.participants || '')
      .split(/[\n,;]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    const signatoryList = (protocolForm.signatories && protocolForm.signatories.length > 0)
      ? protocolForm.signatories.map((sig) => sig.name).filter(Boolean)
      : (participantSignatureNames.length ? participantSignatureNames : fallbackParticipants);

    const escapeHtml = (value = '') => {
      if (value === null || value === undefined) {
        return '';
      }
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };

    const formatMultiline = (text = '') => {
      if (!text || typeof text !== 'string') {
        return '';
      }
      const trimmed = text.trim();
      return trimmed ? escapeHtml(trimmed).replace(/\n/g, '<br />') : '';
    };

    const infoTableRows = [];
    const pushInfoRow = (label, rawValue) => {
      if (!rawValue) {
        return;
      }
      const plain = rawValue
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .trim();
      if (!plain || plain === '—') {
        return;
      }
      infoTableRows.push({ label, value: rawValue });
    };

    pushInfoRow('Описание / дневен ред', formatMultiline(protocolForm.agenda));
    pushInfoRow('Решения и действия', formatMultiline(protocolForm.decisions));
    pushInfoRow('Допълнителни бележки', formatMultiline(protocolForm.notes));

    const signatureRows = (signatoryList.length ? signatoryList : ['____________________']).map((name, idx) => ({
      index: idx + 1,
      name: escapeHtml(name || '____________________')
    }));

    const metaTableRows = [
      { label: '№ на протокол', value: escapeHtml(protocolForm.protocolNumber || '---') },
      { label: 'Дата', value: escapeHtml(protocolForm.protocolDate || '—') },
      protocolForm.referenceInvoice?.trim()
        ? { label: 'Свързана фактура', value: escapeHtml(protocolForm.referenceInvoice.trim()) }
        : null,
      protocolForm.subject?.trim()
        ? { label: 'Тема / повод', value: escapeHtml(protocolForm.subject.trim()) }
        : null,
      protocolForm.location?.trim()
        ? { label: 'Място / адрес', value: formatMultiline(protocolForm.location) }
        : null
    ].filter(Boolean);

    const metaTableHtml = metaTableRows.length ? `
    <div class="section meta-grid">
      ${metaTableRows.map((row) => `
        <div class="kv-card">
          <div class="kv-label">${row.label}</div>
          <div class="kv-value">${row.value || '—'}</div>
        </div>
      `).join('')}
    </div>` : '';

    const infoTableHtml = infoTableRows.length ? `
    <div class="section info-grid">
      ${infoTableRows.map((row) => `
        <div class="info-card">
          <div class="info-label">${row.label}</div>
          <div class="info-value">${row.value || '—'}</div>
        </div>
      `).join('')}
    </div>` : '';

    const participantDetailRows = (participantEntries || [])
      .map((participant, index) => {
        if (!participant) {
          return null;
        }
        const displayName = getParticipantDisplayLabel(participant) || `Участник ${index + 1}`;
        const typeLabel = participant.type === 'company' ? 'Фирма' : 'Физ. лице';
        const identifier = participant.type === 'company'
          ? participant.vatNumber || participant.identifier || ''
          : participant.identifier || participant.vatNumber || '';
        const role = participant.role || '';
        const contact = participant.contact || '';
        const address = participant.address || '';
        const representative = participant.representative || '';
        if (
          !displayName &&
          !identifier &&
          !role &&
          !contact &&
          !address
        ) {
          return null;
        }
        return {
          index: index + 1,
          name: escapeHtml(displayName),
          type: typeLabel,
          identifier: escapeHtml(identifier),
          identifierLabel: participant.type === 'company' ? 'ДДС / ЕИК' : 'Документ',
          role: escapeHtml(role),
          contact: formatMultiline(contact) || escapeHtml(contact),
          address: formatMultiline(address) || escapeHtml(address),
          representative: escapeHtml(representative)
        };
      })
      .filter(Boolean);

    const participantsTableHtml = participantDetailRows.length ? `
    <div class="section table-section">
      <div class="label">Участници (детайли)</div>
      <table class="participants-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Участник</th>
            <th>Контакти и адрес</th>
          </tr>
        </thead>
        <tbody>
          ${participantDetailRows.map((row) => `
            <tr>
              <td class="index-cell">${row.index}</td>
              <td class="participant-cell">
                <div class="name-cell">
                  <span class="name-line">${row.name}</span>
                  <span class="type-chip">${row.type}</span>
                </div>
                ${(row.identifier || row.representative) ? `
                  <div class="meta-line">
                    ${row.identifier ? `<span class="meta-item"><span class="dim-label">${row.identifierLabel}</span> ${row.identifier}</span>` : ''}
                    ${row.representative ? `<span class="meta-item"><span class="dim-label">МОЛ</span> ${row.representative}</span>` : ''}
                  </div>
                ` : ''}
                ${row.role ? `<div class="role-chip">${row.role}</div>` : ''}
              </td>
              <td class="contact-cell">
                <div class="contact-text">${row.contact || '—'}</div>
                ${row.address ? `<div class="address-text">${row.address}</div>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : '';

    const productsTableHtml = productTableRows.length ? `
    <div class="section">
      <div class="label">Продукти</div>
      <table class="products-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Продукт</th>
            <th>Количество</th>
            <th>Ед. цена (без ДДС)</th>
            <th>Общо (без ДДС)</th>
          </tr>
        </thead>
        <tbody>
          ${productTableRows.map((row) => `
          <tr>
            <td class="index-cell">${row.index}</td>
            <td>${row.name}</td>
            <td class="text-right">${row.quantity}</td>
            <td class="text-right">${row.unitPrice || '—'}</td>
            <td class="text-right">${row.totalNet || '—'}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : '';

    const signaturesHtml = `
    <div class="section signatures">
      <div class="label">Подписващи</div>
      <table class="signatures-table">
        <tbody>
          ${signatureRows.map((row) => `
            <tr>
              <td class="sig-name">${row.index}. ${row.name}</td>
              <td class="sig-line">Подпис: ..............................................</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;

    const html = `<!DOCTYPE html>
<html lang="bg">
<head>
  <meta charset="utf-8" />
  <title>Протокол ${protocolForm.protocolNumber || ''}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 16px 20px; color: #0f172a; background: #f5f7fb; font-size: 11.5px; }
    .sheet { background: #fff; border-radius: 16px; padding: 26px 28px; max-width: 940px; margin: 0 auto; box-shadow: 0 18px 45px rgba(15,23,42,0.08); }
    h1 { text-align: center; letter-spacing: 1px; margin-bottom: 12px; font-size: 22px; }
    .section { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; background: #fff; }
    .table-section { padding: 0; }
    .label { font-size: 9.5px; letter-spacing: 0.5px; text-transform: uppercase; color: #94a3b8; margin-bottom: 3px; }
    p { margin: 2px 0 0; white-space: pre-line; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
    .kv-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: linear-gradient(135deg, rgba(248,250,252,0.9), rgba(255,255,255,0.9)); }
    .kv-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #94a3b8; margin-bottom: 4px; }
    .kv-value { font-size: 12.5px; font-weight: 600; color: #0f172a; }
    .info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
    .info-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #fff; min-height: 90px; }
    .info-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; color: #94a3b8; margin-bottom: 4px; }
    .info-value { font-size: 12px; line-height: 1.5; color: #1f2937; }
    .participants-table th,
    .participants-table td { border: 1px solid #e2e8f0; padding: 4px 6px; text-align: left; font-size: 10.5px; }
    .participants-table th { background: #f8fafc; text-transform: uppercase; letter-spacing: 0.4px; color: #64748b; font-size: 9px; }
    .participants-table .index-cell { width: 26px; text-align: center; font-weight: 600; }
    .participants-table td { vertical-align: top; line-height: 1.35; }
    .participant-cell { min-width: 260px; }
    .name-cell { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .name-line { font-weight: 600; font-size: 11.5px; }
    .type-chip { font-size: 9px; text-transform: uppercase; color: #334155; background: #e2e8f0; border-radius: 999px; padding: 1px 6px; }
    .meta-line { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
    .meta-item { font-size: 9.5px; color: #475569; background: #f8fafc; border-radius: 999px; padding: 1px 6px; }
    .dim-label { font-size: 8px; text-transform: uppercase; letter-spacing: 0.4px; color: #94a3b8; margin-right: 4px; }
    .role-chip { display: inline-block; margin-top: 2px; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.4px; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 6px; padding: 2px 6px; }
    .contact-cell { white-space: pre-line; font-size: 10.5px; color: #475569; }
    .contact-text { margin-bottom: 2px; }
    .address-text { font-size: 10px; color: #334155; }
    .products-table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 11px; }
    .products-table th { text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.4px; color: #64748b; background: #f8fafc; }
    .products-table th,
    .products-table td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    .products-table .index-cell { width: 32px; text-align: center; font-weight: 600; }
    .products-table .text-right { text-align: right; }
    .totals-grid { display: flex; flex-direction: column; gap: 6px; align-items: flex-end; max-width: 260px; margin-left: auto; }
    .total-card { border: 1px dashed #cbd5f5; border-radius: 10px; padding: 8px 12px; background: #f8fafc; width: 100%; }
    .total-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; }
    .total-value { font-size: 14px; font-weight: 600; color: #0f172a; }
    .signatures-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .signatures-table td { padding: 6px 4px; font-size: 11.5px; }
    .sig-name { width: 45%; font-weight: 600; }
    .sig-line { width: 55%; color: #475569; font-size: 11px; }
    @media print {
      body { padding: 0; background: #fff; }
      .sheet { box-shadow: none; border-radius: 0; margin: 0; padding: 16mm 14mm; }
      .info-grid { grid-template-columns: repeat(2, 1fr); }
      .meta-grid { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>ПРОТОКОЛ</h1>
    ${metaTableHtml}

    ${infoTableHtml}

    ${participantsTableHtml}

    ${productsTableHtml}

    ${protocolTotals.total > 0 ? `
    <div class="section">
      <div class="label">Финансово обобщение</div>
      <div class="totals-grid">
        <div class="total-card">
          <div class="total-label">Данъчна основа</div>
          <div class="total-value">${formatCurrencyDisplay(protocolTotals.net) || '0.00 лв'}</div>
        </div>
        <div class="total-card">
          <div class="total-label">ДДС (${VAT_PERCENT}%)</div>
          <div class="total-value">${formatCurrencyDisplay(protocolTotals.vat) || '0.00 лв'}</div>
        </div>
        <div class="total-card">
          <div class="total-label">Сума за плащане</div>
          <div class="total-value">${formatCurrencyDisplay(protocolTotals.total) || '0.00 лв'}</div>
        </div>
      </div>
    </div>` : ''}

    ${signaturesHtml}
  </div>
  <script>
    window.onload = () => window.print();
  </script>
</body>
</html>`;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <>
      <Box sx={{ p: { xs: 2, md: 4 }, maxWidth: 1400, mx: 'auto' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
          <DescriptionRounded color="primary" sx={{ fontSize: 38 }} />
          <Box>
            <Typography variant="h4" fontWeight="bold">Протоколи</Typography>
            <Typography color="text.secondary">Създавай, организирай и разпечатвай служебни протоколи</Typography>
          </Box>
        </Box>

        <Grid container spacing={3}>
          <Grid item xs={12} md={8} lg={9}>
            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, boxShadow: '0 18px 40px rgba(15,23,42,0.08)' }}>
              <Stack direction="row" spacing={1} flexWrap="wrap" mb={3}>
                {quickSubjects.map((label) => (
                  <Chip
                    key={label}
                    label={label}
                    variant="outlined"
                    onClick={() => handleApplySubject(label)}
                  />
                ))}
              </Stack>

              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <TextField
                    label="№ на протокол"
                    fullWidth
                    value={protocolForm.protocolNumber}
                    onChange={handleChange('protocolNumber')}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    label="Дата"
                    type="date"
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    value={protocolForm.protocolDate}
                    onChange={handleChange('protocolDate')}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    label="Свързана фактура (по желание)"
                    fullWidth
                    value={protocolForm.referenceInvoice}
                    onChange={handleChange('referenceInvoice')}
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <TextField
                    label="Тема / повод"
                    fullWidth
                    value={protocolForm.subject}
                    onChange={handleChange('subject')}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="Свободен списък с участници (по желание)"
                    fullWidth
                    value={protocolForm.participants}
                    onChange={handleChange('participants')}
                    helperText="Поле за бързо копиране – подробностите са в секцията по-долу"
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <TextField
                    label="Място / адрес"
                    fullWidth
                    value={protocolForm.location}
                    onChange={handleChange('location')}
                  />
                </Grid>

                <Grid item xs={12}>
                  <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} mb={2}>
                      <Box>
                        <Typography variant="subtitle1" fontWeight={600}>Детайли за участниците</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Събери информация за физически и юридически лица или прикачи вече съществуващи клиенти.
                        </Typography>
                      </Box>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} width={{ xs: '100%', sm: 'auto' }}>
                        {!participantsViewCollapsed && (
                          <>
                            <Button variant="outlined" startIcon={<AddCircleOutline />} onClick={() => handleAddParticipant('person')}>
                              Добави физическо лице
                            </Button>
                            <Button variant="outlined" startIcon={<AddCircleOutline />} onClick={() => handleAddParticipant('company')}>
                              Добави фирма
                            </Button>
                          </>
                        )}
                        <Button
                          variant={participantsViewCollapsed ? 'contained' : 'text'}
                          color={participantsViewCollapsed ? 'primary' : 'inherit'}
                          size="small"
                          onClick={() => setParticipantsViewCollapsed((prev) => !prev)}
                        >
                          {participantsViewCollapsed ? 'Покажи формата' : 'Скрий формата'}
                        </Button>
                      </Stack>
                    </Stack>

                    {participantsViewCollapsed ? (
                      participantEntries.length > 0 ? (
                        <Stack spacing={0.75}>
                          {participantEntries.map((participant, index) => (
                            <Typography key={participant.id || `participant-${index}`} variant="body2" fontWeight={600}>
                              {index + 1}. {getParticipantDisplayLabel(participant) || `Участник ${index + 1}`}
                            </Typography>
                          ))}
                        </Stack>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          Все още няма добавени участници. Покажи формата, за да добавиш нови.
                        </Typography>
                      )
                    ) : (
                      <>
                        {participantEntries.length === 0 && (
                          <Typography variant="body2" color="text.secondary">
                            Все още няма добавени участници. Натисни един от бутоните горе или прикачи клиент.
                          </Typography>
                        )}

                        {participantEntries.map((participant, index) => {
                          const selectedCustomer = participant.clientId
                            ? customerOptions.find((option) => option.id === participant.clientId) || null
                            : null;
                          const isSavingParticipant = Boolean(participantSaveState[participant.id]);
                          const participantTitle = getParticipantDisplayLabel(participant) || `Участник ${index + 1}`;
                          const isCollapsed = Object.prototype.hasOwnProperty.call(collapsedParticipants, participant.id)
                            ? Boolean(collapsedParticipants[participant.id])
                            : Boolean(participant.clientId);
                          const summaryItems = buildParticipantSummaryList(participant);
                          return (
                            <Paper key={participant.id} variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2, borderColor: 'divider' }}>
                              <Stack
                                direction={{ xs: 'column', sm: 'row' }}
                                justifyContent="space-between"
                                alignItems={{ xs: 'flex-start', sm: 'center' }}
                                spacing={1}
                                mb={2}
                              >
                                <Stack direction="row" spacing={1} alignItems="center">
                                  <Typography fontWeight={600}>{participantTitle}</Typography>
                                  {participant.clientId && (
                                    <Chip label="Свързан клиент" color="success" size="small" />
                                  )}
                                </Stack>
                                <Stack direction="row" spacing={1} alignItems="center">
                                  <Button
                                    size="small"
                                    variant="text"
                                    onClick={() => setParticipantCollapsedState(participant.id, !isCollapsed)}
                                  >
                                    {isCollapsed ? 'Редактирай' : 'Скрий формата'}
                                  </Button>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<PersonAddAlt1Rounded />}
                                    onClick={() => handleSaveParticipantAsCustomer(index)}
                                    disabled={Boolean(participant.clientId) || isSavingParticipant}
                                  >
                                    {participant.clientId
                                      ? 'Вече е клиент'
                                      : (isSavingParticipant ? 'Записване…' : 'Запази като клиент')}
                                  </Button>
                                  <IconButton size="small" onClick={() => handleRemoveParticipantEntry(index)}>
                                    <DeleteOutline fontSize="small" />
                                  </IconButton>
                                </Stack>
                              </Stack>
                              {isCollapsed && participant.clientId && summaryItems.length > 0 && (
                                <Stack spacing={0.5} sx={{ mb: 1 }}>
                                  {summaryItems.map((item, idx) => (
                                    <Typography key={`${participant.id}-summary-${idx}`} variant="body2">
                                      <Typography component="span" variant="body2" fontWeight={600} sx={{ mr: 0.5 }}>
                                        {item.label}:
                                      </Typography>
                                      <Typography component="span" variant="body2" color="text.secondary">
                                        {item.value}
                                      </Typography>
                                    </Typography>
                                  ))}
                                </Stack>
                              )}
                              {!isCollapsed && (
                                <Grid container spacing={1.5}>
                                  <Grid item xs={12} md={4}>
                                    <TextField
                                      select
                                      label="Тип участник"
                                      fullWidth
                                      value={participant.type}
                                      onChange={(event) => handleUpdateParticipantField(index, 'type', event.target.value)}
                                    >
                                      {participantTypeOptions.map((option) => (
                                        <MenuItem key={option.value} value={option.value}>
                                          {option.label}
                                        </MenuItem>
                                      ))}
                                    </TextField>
                                  </Grid>
                                  <Grid item xs={12} md={8}>
                                    <Autocomplete
                                      options={customerOptions}
                                      value={selectedCustomer}
                                      onChange={(_, value) => handleApplyCustomerToParticipant(index, value)}
                                      loading={customersLoading}
                                      getOptionLabel={(option) => option?.label || ''}
                                      isOptionEqualToValue={(option, value) => option?.id === value?.id}
                                      renderInput={(params) => (
                                        <TextField
                                          {...params}
                                          label="Избери съществуващ клиент (по желание)"
                                          placeholder="Започни да пишеш име или фирма"
                                        />
                                      )}
                                      onKeyDown={handleProductFieldKeyDown}
                                    />
                                  </Grid>

                                  {participant.type === 'person' ? (
                                    <>
                                      <Grid item xs={12} md={6}>
                                        <TextField
                                          label="Име и фамилия"
                                          fullWidth
                                          value={participant.fullName}
                                          onChange={(event) => handleUpdateParticipantField(index, 'fullName', event.target.value)}
                                        />
                                      </Grid>
                                      <Grid item xs={12} md={6}>
                                        <TextField
                                          label="Документ / ЕГН"
                                          fullWidth
                                          value={participant.identifier}
                                          onChange={(event) => handleUpdateParticipantField(index, 'identifier', event.target.value)}
                                        />
                                      </Grid>
                                    </>
                                  ) : (
                                    <>
                                      <Grid item xs={12} md={6}>
                                        <TextField
                                          label="Име на фирма"
                                          fullWidth
                                          value={participant.companyName}
                                          onChange={(event) => handleUpdateParticipantField(index, 'companyName', event.target.value)}
                                        />
                                      </Grid>
                                      <Grid item xs={12} md={6}>
                                        <TextField
                                          label="Булстат / ЕИК"
                                          fullWidth
                                          value={participant.vatNumber}
                                          onChange={(event) => handleUpdateParticipantField(index, 'vatNumber', event.target.value)}
                                        />
                                      </Grid>
                                      <Grid item xs={12}>
                                        <TextField
                                          label="Представител"
                                          fullWidth
                                          value={participant.representative}
                                          onChange={(event) => handleUpdateParticipantField(index, 'representative', event.target.value)}
                                        />
                                      </Grid>
                                    </>
                                  )}

                                  <Grid item xs={12} md={4}>
                                    <TextField
                                      label="Роля"
                                      fullWidth
                                      value={participant.role}
                                      onChange={(event) => handleUpdateParticipantField(index, 'role', event.target.value)}
                                      onKeyDown={handleProductFieldKeyDown}
                                    />
                                  </Grid>
                                  <Grid item xs={12} md={4}>
                                    <TextField
                                      label="Телефон / Email"
                                      fullWidth
                                      value={participant.contact}
                                      onChange={(event) => handleUpdateParticipantField(index, 'contact', event.target.value)}
                                      onKeyDown={handleProductFieldKeyDown}
                                    />
                                  </Grid>
                                  <Grid item xs={12} md={4}>
                                    <TextField
                                      label="Адрес"
                                      fullWidth
                                      value={participant.address}
                                      onChange={(event) => handleUpdateParticipantField(index, 'address', event.target.value)}
                                      onKeyDown={handleProductFieldKeyDown}
                                    />
                                  </Grid>
                                  <Grid item xs={12}>
                                    <TextField
                                      label="Бележки"
                                      fullWidth
                                      multiline
                                      minRows={2}
                                      value={participant.notes}
                                      onChange={(event) => handleUpdateParticipantField(index, 'notes', event.target.value)}
                                    />
                                  </Grid>
                                </Grid>
                              )}
                            </Paper>
                          );
                        })}
                      </>
                    )}
                  </Paper>
                </Grid>

                <Grid item xs={12}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
                      <Box>
                        <Typography variant="subtitle1" fontWeight={600}>Подписващи</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Добави хората, които трябва да подпишат протокола. Можеш да ги генерираш автоматично от участниците.
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1}>
                        <Button variant="outlined" size="small" onClick={handleGenerateSignatories}>
                          Използвай участници
                        </Button>
                        <Button variant="contained" size="small" onClick={() => handleAddSignatory('')}>
                          Нов подписващ
                        </Button>
                      </Stack>
                    </Box>
                    {(protocolForm.signatories && protocolForm.signatories.length > 0) ? (
                      <Grid container spacing={1.5}>
                        {protocolForm.signatories.map((signatory, index) => (
                          <Grid item xs={12} md={6} key={`signatory-${index}`}>
                            <TextField
                              label={`Подписващ ${index + 1}`}
                              fullWidth
                              value={signatory?.name || ''}
                              onChange={(event) => handleUpdateSignatory(index, event.target.value)}
                              InputProps={{
                                endAdornment: (
                                  <IconButton size="small" onClick={() => handleRemoveSignatory(index)}>
                                    <DeleteOutline fontSize="small" />
                                  </IconButton>
                                )
                              }}
                            />
                          </Grid>
                        ))}
                      </Grid>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Няма добавени подписващи. Използвай бутоните горе, за да ги добавиш.
                      </Typography>
                    )}
                  </Paper>
                </Grid>

                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle1" fontWeight={600}>Продукти (по желание)</Typography>
                    <Typography variant="caption" color="text.secondary">Добави всеки продукт отделно</Typography>
                  </Box>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'flex-end' }}>
                    <Autocomplete
                      freeSolo
                      options={productOptions}
                      filterOptions={(options, { inputValue }) => {
                        const search = (inputValue || '').trim().toLowerCase();
                        let filtered = options;
                        if (search) {
                          filtered = options.filter((option) => option.label?.toLowerCase().includes(search));
                        }
                        const normalized = enforceLeadingCapital((inputValue || '').trim());
                        if (normalized) {
                          const exists = filtered.some((option) => option.label?.toLowerCase() === normalized.toLowerCase());
                          if (!exists) {
                            filtered = [{ id: null, label: normalized, unitPrice: null, sku: null }, ...filtered];
                          }
                        }
                        return filtered;
                      }}
                      inputValue={productInput}
                      ListboxProps={{
                        sx: {
                          textAlign: 'left',
                          '& .MuiAutocomplete-option': {
                            justifyContent: 'flex-start',
                            alignItems: 'flex-start'
                          }
                        }
                      }}
                      getOptionLabel={(option) => {
                        if (typeof option === 'string') {
                          return option;
                        }
                        return option?.label || '';
                      }}
                      isOptionEqualToValue={(option, value) => (
                        option?.id && value?.id
                          ? option.id === value.id
                          : option?.label === value?.label
                      )}
                      onInputChange={(_, newValue, reason) => {
                        if (reason === 'reset') {
                          return;
                        }
                        setProductInput(newValue || '');
                      }}
                      onChange={(_, newValue) => {
                        if (typeof newValue === 'string') {
                          setProductInput(newValue);
                        } else if (newValue && typeof newValue === 'object') {
                          handleAddProduct(newValue);
                        } else {
                          setProductInput('');
                        }
                      }}
                      renderOption={(props, option) => {
                        if (typeof option === 'string') {
                          return (
                            <li {...props}>{option}</li>
                          );
                        }
                        return (
                          <Box
                            component="li"
                            {...props}
                            sx={{
                              display: 'flex',
                              flexDirection: 'column',
                              width: '100%',
                              textAlign: 'left',
                              alignItems: 'flex-start',
                              justifyContent: 'flex-start'
                            }}
                          >
                            <Typography variant="body2" fontWeight={600}>{option.label}</Typography>
                            {(option.unitPrice !== null && option.unitPrice !== undefined) && (
                              <Typography variant="caption" color="text.secondary">
                                Ед. цена: {formatCurrencyDisplay(option.unitPrice)}
                              </Typography>
                            )}
                            {option.sku && (
                              <Typography variant="caption" color="text.secondary">
                                SKU: {option.sku}
                              </Typography>
                            )}
                          </Box>
                        );
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Име на продукт"
                          placeholder="Напр. LED панел 60x60"
                          onKeyDown={handleProductKeyDown}
                        />
                      )}
                      fullWidth
                    />
                    <Button
                      variant="contained"
                      startIcon={<AddCircleOutline />}
                      onClick={handleAddProduct}
                      disabled={!productInput.trim()}
                      sx={{ minWidth: { xs: '100%', sm: 180 }, height: { sm: 56 } }}
                    >
                      Добави продукт
                    </Button>
                  </Stack>
                  {protocolProducts.length > 0 ? (
                    <TableContainer
                      component={Paper}
                      variant="outlined"
                      sx={{ mt: 2, borderRadius: 2, maxHeight: 360, overflowY: 'auto' }}
                    >
                      <Table
                        size="small"
                        stickyHeader
                        sx={{ '& .MuiTableCell-root': { py: 0.6, px: 1 } }}
                      >
                        <TableHead>
                          <TableRow>
                            <TableCell width="5%">#</TableCell>
                            <TableCell width="40%">Име на продукт</TableCell>
                            <TableCell width="15%">Количество</TableCell>
                            <TableCell width="20%">Ед. цена (без ДДС)</TableCell>
                            <TableCell width="20%">Общо (без ДДС)</TableCell>
                            <TableCell width="5%" align="center">Действия</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {protocolProducts.map((product, index) => {
                            const isEditing = editingProductId === product.id;
                            const quantityDisplay = formatQuantityDisplay(product.quantity) || '—';
                            const unitDisplay = formatCurrencyDisplay(product.unitPrice) || '—';
                            const totalDisplay = formatCurrencyDisplay(product.totalNet) || '—';
                            return (
                              <TableRow key={product.id}>
                                <TableCell sx={{ fontWeight: 600 }}>{index + 1}</TableCell>
                                <TableCell>
                                  {isEditing ? (
                                    <TextField
                                      label="Име на продукт"
                                      size="small"
                                      fullWidth
                                      autoFocus
                                      value={product.name || ''}
                                      onChange={(event) => handleUpdateProductEntry(index, 'name', event.target.value)}
                                      placeholder="Напр. LED панел 60x60"
                                    />
                                  ) : (
                                    <Typography variant="body2" fontWeight={600}>
                                      {product.name || '—'}
                                    </Typography>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {isEditing ? (
                                    <TextField
                                      label="Количество"
                                      type="text"
                                      size="small"
                                      fullWidth
                                      value={product.quantity === '' ? '' : product.quantity}
                                      onChange={(event) => handleUpdateProductEntry(index, 'quantity', event.target.value)}
                                      inputProps={DECIMAL_INPUT_PROPS}
                                    />
                                  ) : (
                                    <Typography variant="body2">{quantityDisplay}</Typography>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {isEditing ? (
                                    <TextField
                                      label="Ед. цена (без ДДС)"
                                      type="text"
                                      size="small"
                                      fullWidth
                                      value={product.unitPrice === '' ? '' : product.unitPrice}
                                      onChange={(event) => handleUpdateProductEntry(index, 'unitPrice', event.target.value)}
                                      inputProps={DECIMAL_INPUT_PROPS}
                                      placeholder="0.00"
                                    />
                                  ) : (
                                    <Typography variant="body2">{unitDisplay}</Typography>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {isEditing ? (
                                    <TextField
                                      label="Общо (без ДДС)"
                                      type="text"
                                      size="small"
                                      fullWidth
                                      value={product.totalNet === '' ? '' : product.totalNet}
                                      onChange={(event) => handleUpdateProductEntry(index, 'totalNet', event.target.value)}
                                      inputProps={DECIMAL_INPUT_PROPS}
                                      placeholder="0.00"
                                    />
                                  ) : (
                                    <Typography variant="body2">{totalDisplay}</Typography>
                                  )}
                                </TableCell>
                                <TableCell align="center">
                                  <Stack direction="row" spacing={0.5} justifyContent="center">
                                    {isEditing ? (
                                      <>
                                        <IconButton size="small" color="success" onClick={() => setEditingProductId(null)}>
                                          <DoneRounded fontSize="small" />
                                        </IconButton>
                                        <IconButton size="small" onClick={() => handleRemoveProduct(index)}>
                                          <DeleteOutline fontSize="small" />
                                        </IconButton>
                                      </>
                                    ) : (
                                      <>
                                        <IconButton size="small" onClick={() => setEditingProductId(product.id)}>
                                          <EditRounded fontSize="small" />
                                        </IconButton>
                                        <IconButton size="small" onClick={() => handleRemoveProduct(index)}>
                                          <DeleteOutline fontSize="small" />
                                        </IconButton>
                                      </>
                                    )}
                                  </Stack>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      Все още няма добавени продукти.
                    </Typography>
                  )}
                  {protocolProducts.length > 0 && (
                    <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', sm: 'flex-end' } }}>
                      <Paper
                        variant="outlined"
                        sx={{
                          mt: 2,
                          p: 2,
                          borderRadius: 2,
                          width: { xs: '100%', sm: 'auto' },
                          minWidth: { sm: 320 },
                          maxWidth: 360
                        }}
                      >
                        <Typography variant="subtitle2" gutterBottom align="right">Финансово обобщение</Typography>
                        <TableContainer sx={{ mt: 1 }}>
                          <Table size="small" sx={{ minWidth: 280, '& td, & th': { borderColor: 'divider', py: 0.5 } }}>
                            <TableBody>
                              <TableRow>
                                <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>Данъчна основа</TableCell>
                                <TableCell align="right" sx={{ fontSize: '1.05rem', fontWeight: 600 }}>
                                  {formatCurrencyDisplay(protocolTotals.net) || '0.00 лв'}
                                </TableCell>
                              </TableRow>
                              <TableRow>
                                <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>ДДС ({VAT_PERCENT}%)</TableCell>
                                <TableCell align="right" sx={{ fontSize: '1.05rem', fontWeight: 600 }}>
                                  {formatCurrencyDisplay(protocolTotals.vat) || '0.00 лв'}
                                </TableCell>
                              </TableRow>
                              <TableRow
                                sx={{
                                  bgcolor: (theme) => theme.palette.mode === 'dark'
                                    ? theme.palette.primary[900]
                                    : theme.palette.primary[50]
                                }}
                              >
                                <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>Сума за плащане</TableCell>
                                <TableCell align="right" sx={{ fontSize: '1.15rem', fontWeight: 700, color: 'primary.main' }}>
                                  {formatCurrencyDisplay(protocolTotals.total) || '0.00 лв'}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </Paper>
                    </Box>
                  )}
                </Grid>

                <Grid item xs={12}>
                  <TextField
                    label="Описание / дневен ред"
                    fullWidth
                    multiline
                    minRows={3}
                    value={protocolForm.agenda}
                    onChange={handleChange('agenda')}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField
                    label="Решения и действия"
                    fullWidth
                    multiline
                    minRows={3}
                    value={protocolForm.decisions}
                    onChange={handleChange('decisions')}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField
                    label="Допълнителни бележки"
                    fullWidth
                    multiline
                    minRows={2}
                    value={protocolForm.notes}
                    onChange={handleChange('notes')}
                  />
                </Grid>
              </Grid>

              <Divider sx={{ my: 3 }} />

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Button
                  variant="contained"
                  startIcon={<PrintRounded />}
                  onClick={handlePrint}
                >
                  Печат / PDF
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<EmailRounded />}
                  onClick={handleOpenEmailDialog}
                >
                  Изпрати по Email
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<SaveAltRounded />}
                  onClick={handleSaveDraft}
                >
                  Запази чернова
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<ContentCopyRounded />}
                  onClick={handleCopyToClipboard}
                >
                  Копирай текст
                </Button>
                <Button
                  color="error"
                  startIcon={<RestartAltRounded />}
                  onClick={handleReset}
                >
                  Изчисти
                </Button>
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4} lg={3}>
            <Paper sx={{ p: { xs: 2, md: 3 }, mb: 3, borderRadius: 3, boxShadow: '0 14px 32px rgba(15,23,42,0.06)' }}>
              <Typography variant="h6" gutterBottom>Последни чернови</Typography>
              {savedProtocols.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                  Няма запазени протоколи. Използвай бутона "Запази чернова".
                </Typography>
              )}
              <Stack spacing={2}>
                {savedProtocols.map((protocol) => (
                  <Paper key={protocol.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                    <Typography fontWeight="bold">
                      {protocol.protocolNumber || 'Без номер'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {protocol.protocolDate}
                    </Typography>
                    <Typography variant="body2">{protocol.subject || 'Без тема'}</Typography>
                    <Stack direction="row" spacing={1} mt={1}>
                      <Button size="small" onClick={() => {
                        const { id, ...rest } = protocol;
                        setProtocolForm({
                          ...createDefaultProtocol(),
                          ...rest,
                          products: normalizeProtocolProducts(rest.products)
                        });
                        setProductInput('');
                        setEditingProductId(null);
                      }}>
                        Зареди
                      </Button>
                      <IconButton size="small" onClick={() => setSavedProtocols((prev) => prev.filter((p) => p.id !== protocol.id))}>
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Paper>

            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, border: '1px dashed rgba(99,102,241,0.4)' }}>
              <Typography variant="h6" gutterBottom>Съвети</Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                - Използвай шаблоните отгоре за бързо попълване на темата.
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                - Попълни номера на фактурата, за да можеш лесно да проследяваш документа.
              </Typography>
              <Typography variant="body2" color="text.secondary">
                - След като финализираш, използвай Печат/PDF за официален документ.
              </Typography>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      <Dialog
        open={emailDialogOpen}
        onClose={handleCloseEmailDialog}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Изпрати протокол по имейл</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label="Имейл на получателя"
              type="email"
              required
              value={emailForm.to}
              onChange={handleEmailFieldChange('to')}
              error={Boolean(emailForm.to) && !isValidEmail(emailForm.to)}
              helperText={emailForm.to
                ? (!isValidEmail(emailForm.to) ? 'Въведи валиден имейл адрес' : ' ')
                : 'Въведи имейл на получателя'}
            />
            <TextField
              label="Копие до (по желание)"
              value={emailForm.cc}
              onChange={handleEmailFieldChange('cc')}
              helperText="Използвай запетая за повече от един адрес"
            />
            <TextField
              label="Тема"
              value={emailForm.subject}
              onChange={handleEmailFieldChange('subject')}
            />
            <TextField
              label="Съобщение"
              value={emailForm.message}
              onChange={handleEmailFieldChange('message')}
              multiline
              minRows={5}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleCloseEmailDialog} disabled={sendingEmail}>
            Затвори
          </Button>
          <Button
            variant="contained"
            startIcon={<EmailRounded />}
            onClick={handleSendProtocolEmail}
            disabled={sendingEmail}
          >
            {sendingEmail ? 'Изпращане…' : 'Изпрати'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default Protocols;
