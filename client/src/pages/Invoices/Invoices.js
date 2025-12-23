import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box, Typography, Button, Grid, Card, CardContent, Dialog, DialogTitle, 
  DialogContent, DialogActions, TextField, Table, TableBody, TableCell, 
  TableContainer, TableHead, TableRow, Paper, IconButton, Autocomplete, Divider, Chip,
  FormControl, InputLabel, Select, MenuItem, Pagination
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  Receipt as InvoiceIcon, Add as AddIcon, Print as PrintIcon, 
  Save as SaveIcon, Delete as DeleteIcon, Search as SearchIcon,
  Edit as EditIcon
} from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import api from '../../services/api';
import QuickAddCustomer from '../../components/QuickAddCustomer/QuickAddCustomer';
import PriceCalculator from '../../components/PriceCalculator/PriceCalculator';

const VAT_PERCENT = 20;
const VAT_RATE = VAT_PERCENT / 100;
const VAT_MULTIPLIER = 1 + VAT_RATE;

const createDefaultInvoiceForm = () => ({
  number: '',
  date: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  customerType: 'individual',
  customer: null,
  supplier: null,
  items: [],
  notes: '',
  discount: 0,
  taxRate: 20,
  status: 'draft',
  paymentTerms: 14,
  currency: 'BGN'
});

const Invoices = () => {
  const theme = useTheme();
  const summaryPaperStyles = useMemo(() => ({
    p: 2,
    bgcolor: theme.palette.mode === 'dark' ? theme.palette.background.paper : 'grey.50',
    color: theme.palette.text.primary,
    borderColor: theme.palette.mode === 'dark'
      ? 'rgba(255,255,255,0.2)'
      : 'rgba(0,0,0,0.12)'
  }), [theme.palette.mode, theme.palette.background.paper, theme.palette.text.primary]);

  const invoiceItemsHeaderStyles = useMemo(() => ({
    backgroundColor: theme.palette.mode === 'dark'
      ? 'rgba(255,255,255,0.08)'
      : '#f5f5f5',
    '& .MuiTableCell-root': {
      color: theme.palette.text.primary
    }
  }), [theme.palette.mode, theme.palette.text.primary]);

  const invoiceItemsRowStyles = useMemo(() => ({
    '&:hover': {
      backgroundColor: theme.palette.mode === 'dark'
        ? 'rgba(255,255,255,0.05)'
        : '#fafafa'
    },
    '& .MuiTableCell-root': {
      color: theme.palette.text.primary
    }
  }), [theme.palette.mode, theme.palette.text.primary]);

  // Main data states
  // Main data states
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);

  // UI states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  
  // Pagination and filtering
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Alert system
  const [alert, setAlert] = useState({ open: false, message: '', severity: 'success' });

  // Form data
  const [invoiceForm, setInvoiceForm] = useState(() => createDefaultInvoiceForm());

  // New item form
  const [newItem, setNewItem] = useState({
    product: null,
    quantity: 1,
    price: 0,
    description: '',
    taxRate: 20
  });

  // Utility functions
  const calculatePriceWithVAT = (basePrice, quantity = 1, taxRate = 20) => {
    const subtotal = Number(basePrice || 0) * Number(quantity || 1);
    const vat = subtotal * (Number(taxRate || 0) / 100);
    const total = subtotal + vat;
    return {
      basePrice: Number(basePrice || 0),
      quantity: Number(quantity || 1),
      subtotal: subtotal,
      vat: vat,
      vatRate: Number(taxRate || 0),
      total: total
    };
  };

  // Using shared PriceCalculator component (imported above)

  const showAlert = useCallback((message, severity = 'success') => {
    if (severity === 'error') {
      toast.error(message);
    } else {
      toast.success(message);
    }
    setAlert({ open: true, message, severity });
    setTimeout(() => setAlert(prev => ({ ...prev, open: false })), 4000);
  }, []);

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get('/api/v1/invoices');
      const invoicesData = Array.isArray(response.data?.data)
        ? response.data.data
        : Array.isArray(response.data)
          ? response.data
          : [];

      setInvoices(invoicesData);
    } catch (error) {
      console.error('Error fetching invoices:', error);
      toast.error('Грешка при зареждане на фактури');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCustomers = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/customers');
      const data = await response.json();
      if (data.success && Array.isArray(data.data)) {
        setCustomers(data.data);
      } else {
        setCustomers([]);
      }
    } catch (error) {
      console.error('❌ Грешка при зареждане на клиенти:', error);
      setCustomers([]);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      console.log('🔄 Зареждане на продукти от база данни...');
      const response = await api.get('/api/v1/products');
      
      let productsData = [];
      if (response.data?.data?.products && Array.isArray(response.data.data.products)) {
        productsData = response.data.data.products;
      } else if (response.data?.products && Array.isArray(response.data.products)) {
        productsData = response.data.products;
      } else if (response.data && Array.isArray(response.data)) {
        productsData = response.data;
      }
      
      setProducts(productsData);
      console.log('✅ Заредени продукти от база:', productsData.length);
    } catch (error) {
      console.error('❌ Грешка при зареждане на продукти:', error);
      setProducts([]);
    }
  }, []);

  // Load data on mount
  useEffect(() => {
    fetchInvoices();
    fetchCustomers();
    fetchProducts();
  }, []);

  // Генериране на фактурен номер
  const generateInvoiceNumber = () => {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `INV-${year}${month}-${random}`;
  };

  // Добавяне на артикул
  const addItemToInvoice = () => {
    if (!newItem.product && !newItem.description) return;

    const item = {
      ...newItem,
      id: Date.now(),
    };

    setInvoiceForm(prev => ({
      ...prev,
      items: [...prev.items, item]
    }));

    setNewItem({
      product: null,
      quantity: 1,
      price: 0,
      description: ''
    });
  };

  // Премахване на артикул
  const removeItem = (itemIdentifier) => {
    let removedItem;
    setInvoiceForm(prev => ({
      ...prev,
      items: prev.items.filter((item, index) => {
        const key = item?.id ?? item?._id;
        const matches = key != null ? key === itemIdentifier : index === itemIdentifier;
        if (!matches) {
          return true;
        }
        removedItem = item;
        return false;
      })
    }));

    if (removedItem) {
      showAlert(`Артикул "${removedItem.product?.name || removedItem.description}" е премахнат`, 'info');
    }
  };

  // Изчисляване на сумите
  const calculateTotals = (form = invoiceForm) => {
    let grossSubtotal = 0;
    
    if (form.items && form.items.length > 0) {
      grossSubtotal = form.items.reduce((sum, item) => {
        const price = Number(item.price) || 0;
        const quantity = Number(item.quantity) || 0;
        return sum + (price * quantity);
      }, 0);
    }
    
    const discountPercent = Number(form.discount) || 0;
    const discountAmount = grossSubtotal * discountPercent / 100;
    const grossAfterDiscount = Math.max(grossSubtotal - discountAmount, 0);
    const netAmount = grossAfterDiscount / VAT_MULTIPLIER;
    const vatAmount = grossAfterDiscount - netAmount;

    return {
      subtotal: Number(netAmount.toFixed(2)),
      discountAmount: Number(discountAmount.toFixed(2)),
      taxableAmount: Number(netAmount.toFixed(2)),
      vatAmount: Number(vatAmount.toFixed(2)),
      total: Number(grossAfterDiscount.toFixed(2)),
      grossSubtotal: Number(grossSubtotal.toFixed(2))
    };
  };

  // Запазване на фактура
  const saveInvoice = async () => {
    try {
      setLoading(true);
      const totals = calculateTotals();
      
      const invoiceData = {
        ...invoiceForm,
        number: invoiceForm.number || generateInvoiceNumber(),
        ...totals
      };

      const response = await api.post('/api/v1/invoices', invoiceData);
      
      if (response.data && response.data.success) {
        setInvoices(prev => [...prev, response.data.data]);
        setCreateDialogOpen(false);
        resetForm();
        toast.success('Фактурата е запазена успешно!');
      }
    } catch (error) {
      console.error('Error saving invoice:', error);
      toast.error('Грешка при запазване на фактурата');
    } finally {
      setLoading(false);
    }
  };

  // Печат на фактура
  const printInvoice = (invoiceDataOverride) => {
    const baseInvoice = invoiceDataOverride || invoiceForm;
    const currentInvoice = {
      ...createDefaultInvoiceForm(),
      ...baseInvoice,
      number: baseInvoice?.number || generateInvoiceNumber()
    };
    const totals = calculateTotals(currentInvoice);
    const currencyLabel = currentInvoice.currency || 'BGN';
    const issueDate = new Date(currentInvoice.date).toLocaleDateString('bg-BG');
    const dueDate = new Date(currentInvoice.dueDate).toLocaleDateString('bg-BG');
    const customerSection = `
        <div class="card">
            <h3>КЛИЕНТ</h3>
            <p class="title">${currentInvoice.customer?.name || 'Неуказан клиент'}</p>
            ${currentInvoice.customer?.address ? `<p>${currentInvoice.customer.address}</p>` : ''}
            ${currentInvoice.customer?.phone ? `<p>Тел: ${currentInvoice.customer.phone}</p>` : ''}
            ${currentInvoice.customer?.email ? `<p>Email: ${currentInvoice.customer.email}</p>` : ''}
        </div>`;
    const supplierInfo = currentInvoice.supplier;
    const supplierSection = supplierInfo
      ? `
        <div class="card">
            <h3>ДОСТАВЧИК</h3>
            <p class="title">${supplierInfo.name}</p>
            ${supplierInfo.address ? `<p>Адрес: ${supplierInfo.address}</p>` : ''}
            ${supplierInfo.taxNumber ? `<p>ЕИК: ${supplierInfo.taxNumber}</p>` : ''}
            ${supplierInfo.phone ? `<p>Тел: ${supplierInfo.phone}</p>` : ''}
            ${supplierInfo.email ? `<p>Email: ${supplierInfo.email}</p>` : ''}
        </div>`
      : `
        <div class="card">
            <h3>ЛАЙТНИНГ МЕНАДЖМЪНТ ООД</h3>
            <p class="title">Основен доставчик</p>
            <p>ул. Българска 123, София 1000</p>
            <p>ЕИК: 123456789</p>
            <p>ДДС номер: BG123456789</p>
            <p>Тел: +359 2 987 6543</p>
            <p>Email: office@lighting-bg.com</p>
        </div>`;
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Моля разрешете изскачащи прозорци!');
      return;
    }

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>Фактура ${currentInvoice.number}</title>
    <meta charset="utf-8">
    <style>
      body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 24px 32px; color: #1d1d1f; font-size: 12px; }
      h1, h2, h3 { margin: 0; }
      p { margin: 2px 0; }
      .header { text-align: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #d0d0d0; }
      .header h1 { font-size: 20px; letter-spacing: 2px; }
      .header h2 { font-size: 13px; color: #555; margin-top: 4px; }
      .info-section { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; align-items: stretch; }
      .card { border: 1px solid #dedede; border-radius: 6px; padding: 10px 12px; background: #fff; }
      .card h3 { font-size: 11px; letter-spacing: 0.6px; color: #666; margin-bottom: 6px; text-transform: uppercase; }
      .card .title { font-weight: 600; margin-bottom: 4px; }
      @media screen and (max-width: 640px) { .info-section { grid-template-columns: 1fr; } }
      .meta { display: flex; flex-wrap: wrap; gap: 8px 24px; font-size: 11px; margin-bottom: 10px; }
      .meta span { min-width: 160px; }
      table { width: 100%; border-collapse: collapse; margin: 8px 0 16px; font-size: 11.5px; }
      th, td { border: 1px solid #d9d9d9; padding: 6px 8px; }
      th { background: #f7f7f7; text-transform: uppercase; letter-spacing: 0.4px; font-size: 10.8px; }
      .totals { max-width: 320px; margin-left: auto; font-size: 11px; }
      .totals table { width: 100%; border: none; }
      .totals td { border: none; padding: 4px 0; }
      .totals tr:not(:last-child) td { border-bottom: 1px solid #ececec; }
      .total-row td { font-weight: 600; font-size: 12px; }
      .notes { margin-top: 10px; font-size: 11px; padding: 8px 10px; border: 1px dashed #ccc; border-radius: 4px; }
      .footer { text-align: center; margin-top: 16px; font-size: 10px; color: #8a8a8a; }
      @media print {
        body { padding: 10mm 12mm; }
        .totals { max-width: 260px; }
      }
    </style>
</head>
<body>
    <div class="header">
        <h1>ФАКТУРА</h1>
        <h2>${currentInvoice.number}</h2>
    </div>

    <div class="info-section">
      ${customerSection}
      ${supplierSection}
    </div>

    <div class="meta">
      <span><strong>Дата на издаване:</strong> ${issueDate}</span>
      <span><strong>Дата на падеж:</strong> ${dueDate}</span>
      <span><strong>Валута:</strong> ${currencyLabel}</span>
    </div>

    <table>
        <thead>
            <tr>
                <th>№</th>
                <th>Описание</th>
                <th>Кол-во</th>
                <th>Ед. цена</th>
                <th>Общо</th>
            </tr>
        </thead>
        <tbody>
            ${currentInvoice.items.map((item, index) => {
              const price = Number(item.price) || 0;
              const quantity = Number(item.quantity) || 0;
              const itemTotal = price * quantity;
              
              return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${item.product?.name || item.description || ''}</td>
                    <td>${quantity}</td>
                    <td>${Number(price || 0).toFixed(2)} ${currencyLabel}</td>
                    <td>${Number(itemTotal || 0).toFixed(2)} ${currencyLabel}</td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>

    <div class="totals">
      <table>
        <tr>
          <td>Междинна сума:</td>
          <td style="text-align: right;">${Number(totals.subtotal || 0).toFixed(2)} ${currencyLabel}</td>
        </tr>
        ${currentInvoice.discount > 0 ? `
        <tr>
          <td>Отстъпка (${currentInvoice.discount}%):</td>
          <td style="text-align: right;">-${Number(totals.discountAmount || 0).toFixed(2)} ${currencyLabel}</td>
        </tr>
        ` : ''}
        <tr>
          <td>Данъчна основа:</td>
          <td style="text-align: right;">${Number(totals.taxableAmount || 0).toFixed(2)} ${currencyLabel}</td>
        </tr>
        <tr>
          <td>ДДС (${VAT_PERCENT}%):</td>
          <td style="text-align: right;">${Number(totals.vatAmount || 0).toFixed(2)} ${currencyLabel}</td>
        </tr>
        <tr class="total-row">
          <td>Общо за плащане:</td>
          <td style="text-align: right;">${Number(totals.total || 0).toFixed(2)} ${currencyLabel}</td>
        </tr>
      </table>
    </div>

    ${currentInvoice.notes ? `
    <div class="notes">
      <strong>Забележки:</strong>
      <p>${currentInvoice.notes}</p>
    </div>
    ` : ''}

    <div class="footer">
      Фактурата е генерирана автоматично на ${new Date().toLocaleString('bg-BG')}
    </div>

    <script>
        window.onload = function() {
            window.print();
        }
    </script>
</body>
</html>`;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleEditInvoice = (invoice) => {
    if (!invoice) {
      return;
    }
    const inferredCustomerType = invoice.customerType || (invoice.customer?.type === 'corporate' ? 'corporate' : 'individual');
    setInvoiceForm({
      ...createDefaultInvoiceForm(),
      ...invoice,
      customerType: inferredCustomerType
    });
    setCreateDialogOpen(true);
  };

  // Нулиране на формата
  const resetForm = () => {
    setInvoiceForm(createDefaultInvoiceForm());
    setNewItem({
      product: null,
      quantity: 1,
      price: 0,
      description: ''
    });
  };

  // Обработчик за добавяне на нов клиент
  const handleCustomerAdded = (newCustomer) => {
    setCustomers(prev => [newCustomer, ...prev]);
    setInvoiceForm(prev => ({
      ...prev,
      customer: newCustomer,
      customerType: newCustomer?.type === 'corporate' ? 'corporate' : 'individual'
    }));
    setCustomerDialogOpen(false);
  };

  const handleSupplierAdded = (newCustomer) => {
    setCustomers(prev => [newCustomer, ...prev]);
    setInvoiceForm(prev => ({
      ...prev,
      supplier: newCustomer
    }));
    setSupplierDialogOpen(false);
  };

  // Филтриране и пагинация
  const filteredInvoices = useMemo(() => {
    return invoices.filter(invoice => {
      const matchesSearch = invoice.number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        invoice.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        invoice.customer?.company?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesStatus = statusFilter === 'all' || invoice.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });
  }, [invoices, searchTerm, statusFilter]);

  const paginatedInvoices = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredInvoices.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredInvoices, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage);

  const invoiceStats = useMemo(() => {
    const stats = {
      total: invoices.length,
      paid: invoices.filter(inv => inv.status === 'paid').length,
      pending: invoices.filter(inv => inv.status === 'pending').length,
      draft: invoices.filter(inv => inv.status === 'draft').length,
      totalAmount: invoices.reduce((sum, inv) => sum + (inv.total || 0), 0)
    };
    return stats;
  }, [invoices]);

  const totals = calculateTotals();

  const corporateCustomers = useMemo(() => customers.filter((customer) => (customer?.type || 'individual') === 'corporate'), [customers]);
  const individualCustomers = useMemo(() => customers.filter((customer) => (customer?.type || 'individual') !== 'corporate'), [customers]);
  const customerOptions = useMemo(
    () => (invoiceForm.customerType === 'corporate' ? corporateCustomers : individualCustomers),
    [invoiceForm.customerType, corporateCustomers, individualCustomers]
  );

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <InvoiceIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Система за фактуриране
      </Typography>

      {/* Статистики */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography variant="h4" color="primary" fontWeight="bold">
                {invoiceStats.total}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Общо фактури
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography variant="h4" color="success.main" fontWeight="bold">
                {invoiceStats.paid}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Платени
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography variant="h4" color="warning.main" fontWeight="bold">
                {invoiceStats.pending}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Изчакващи
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
                <Typography variant="h4" color="info.main" fontWeight="bold">
                {Number(invoiceStats.totalAmount || 0).toFixed(2)} лв.
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Общо сума
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Контроли */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setCreateDialogOpen(true)}
          size="large"
        >
          Нова фактура
        </Button>

        <TextField
          placeholder="Търсене по номер, клиент..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          size="small"
          sx={{ minWidth: 250 }}
          InputProps={{
            startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
          }}
        />

        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Статус</InputLabel>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            label="Статус"
          >
            <MenuItem value="all">Всички</MenuItem>
            <MenuItem value="draft">Чернова</MenuItem>
            <MenuItem value="sent">Изпратена</MenuItem>
            <MenuItem value="paid">Платена</MenuItem>
            <MenuItem value="overdue">Просрочена</MenuItem>
          </Select>
        </FormControl>

        <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
          Показване {paginatedInvoices.length} от {filteredInvoices.length} фактури
        </Typography>
      </Box>

      {/* Таблица с фактури */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Номер</TableCell>
                <TableCell>Дата</TableCell>
                <TableCell>Клиент</TableCell>
                <TableCell>Сума</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell>Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedInvoices.map((invoice) => (
                <TableRow key={invoice._id}>
                  <TableCell>{invoice.number}</TableCell>
                  <TableCell>{new Date(invoice.date).toLocaleDateString('bg-BG')}</TableCell>
                  <TableCell>{invoice.customer?.name || 'N/A'}</TableCell>
                  <TableCell>{Number(invoice.total || 0).toFixed(2)} {invoice.currency}</TableCell>
                  <TableCell>
                    <Chip 
                      label={
                        invoice.status === 'paid' ? 'Платена' :
                        invoice.status === 'sent' ? 'Изпратена' :
                        invoice.status === 'draft' ? 'Чернова' :
                        invoice.status === 'overdue' ? 'Просрочена' : 'Неизвестен'
                      }
                      color={
                        invoice.status === 'paid' ? 'success' :
                        invoice.status === 'sent' ? 'primary' :
                        invoice.status === 'draft' ? 'default' :
                        invoice.status === 'overdue' ? 'error' : 'default'
                      }
                      size="small" 
                    />
                  </TableCell>
                  <TableCell>
                    <IconButton 
                      size="small" 
                      onClick={() => printInvoice(invoice)}
                      title="Печат"
                    >
                      <PrintIcon />
                    </IconButton>
                    <IconButton 
                      size="small" 
                      onClick={() => handleEditInvoice(invoice)}
                      title="Редактиране"
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton 
                      size="small" 
                      color="error"
                      onClick={async () => {
                        if (window.confirm('Сигурни ли сте, че искате да изтриете тази фактура?')) {
                          try {
                            await api.delete(`/api/v1/invoices/${invoice._id}`);
                            setInvoices(prev => prev.filter(inv => inv._id !== invoice._id));
                            toast.success('Фактурата е изтрита успешно!');
                          } catch (err) {
                            toast.error('Грешка при изтриване!');
                          }
                        }
                      }}
                      title="Изтриване"
                    >
                      <DeleteIcon style={{ color: 'red' }} />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
              {paginatedInvoices.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body1" color="text.secondary" sx={{ py: 4 }}>
                      {searchTerm || statusFilter !== 'all' 
                        ? 'Няма фактури, отговарящи на критериите'
                        : 'Няма издадени фактури'
                      }
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Pagination */}
        {totalPages > 1 && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
            <Pagination
              count={totalPages}
              page={currentPage}
              onChange={(e, page) => setCurrentPage(page)}
              color="primary"
              size="large"
            />
          </Box>
        )}
      </Paper>

      {/* Dialog за създаване на фактура */}
      <Dialog
        open={createDialogOpen}
        onClose={() => {
          setCreateDialogOpen(false);
          resetForm();
        }}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Нова фактура</DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            {/* Основна информация */}
            <Grid item xs={12}>
              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Фактурен номер"
                    value={invoiceForm.number}
                    onChange={(e) => setInvoiceForm(prev => ({ ...prev, number: e.target.value }))}
                    placeholder="Автоматично генериране"
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    type="date"
                    label="Дата"
                    value={invoiceForm.date}
                    onChange={(e) => setInvoiceForm(prev => ({ ...prev, date: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    type="date"
                    label="Дата на падеж"
                    value={invoiceForm.dueDate}
                    onChange={(e) => setInvoiceForm(prev => ({ ...prev, dueDate: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
              </Grid>
            </Grid>

            {/* Клиент */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Тип клиент</InputLabel>
                <Select
                  label="Тип клиент"
                  value={invoiceForm.customerType}
                  onChange={(event) => setInvoiceForm(prev => ({
                    ...prev,
                    customerType: event.target.value,
                    customer: null
                  }))}
                >
                  <MenuItem value="individual">Физическо лице</MenuItem>
                  <MenuItem value="corporate">Фирма</MenuItem>
                </Select>
              </FormControl>
              <Autocomplete
                options={customerOptions}
                getOptionLabel={(option) => option?.name || ''}
                value={invoiceForm.customer}
                onChange={(event, newValue) => {
                  setInvoiceForm(prev => ({ ...prev, customer: newValue }));
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Клиент" fullWidth />
                )}
                noOptionsText={invoiceForm.customerType === 'corporate' ? 'Няма налични фирми' : 'Няма налични клиенти'}
                sx={{ mb: 2 }}
              />
              <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                <Button
                  variant="outlined"
                  onClick={() => setCustomerDialogOpen(true)}
                >
                  Нов {invoiceForm.customerType === 'corporate' ? 'фирмен' : 'индивидуален'} клиент
                </Button>
              </Box>
              <TextField
                fullWidth
                type="number"
                label="Отстъпка (%)"
                value={invoiceForm.discount}
                onChange={(e) => setInvoiceForm(prev => ({ ...prev, discount: Number(e.target.value) }))}
                sx={{ mt: 2 }}
              />
            </Grid>

            {/* Доставчик */}
            <Grid item xs={12} md={6}>
              <Autocomplete
                options={corporateCustomers}
                getOptionLabel={(option) => option?.name || ''}
                value={invoiceForm.supplier}
                onChange={(event, newValue) => {
                  setInvoiceForm(prev => ({ ...prev, supplier: newValue }));
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Доставчик (фирма)" fullWidth />
                )}
                noOptionsText="Няма налични фирми доставчици"
                sx={{ mb: 2 }}
              />
              <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                <Button variant="outlined" onClick={() => setSupplierDialogOpen(true)}>
                  Нов доставчик
                </Button>
              </Box>
              {invoiceForm.supplier && (
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="subtitle2">Избран доставчик:</Typography>
                  <Typography variant="body2">{invoiceForm.supplier.name}</Typography>
                  {invoiceForm.supplier.taxNumber && (
                    <Typography variant="body2" color="text.secondary">
                      ЕИК/Булстат: {invoiceForm.supplier.taxNumber}
                    </Typography>
                  )}
                  {invoiceForm.supplier.address && (
                    <Typography variant="body2" color="text.secondary">
                      Адрес: {invoiceForm.supplier.address}
                    </Typography>
                  )}
                </Paper>
              )}
            </Grid>

            {/* Добавяне на артикули */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                Артикули
              </Typography>
              
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={12} md={4}>
                  <Autocomplete
                    options={products}
                    getOptionLabel={(option) => option.name || ''}
                    value={newItem.product}
                    onChange={(event, newValue) => {
                      setNewItem(prev => ({ 
                        ...prev, 
                        product: newValue,
                        price: newValue?.sellPrice || newValue?.price || 0
                      }));
                    }}
                    renderInput={(params) => (
                      <TextField {...params} label="Продукт" fullWidth />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Количество"
                    value={newItem.quantity}
                    onChange={(e) => setNewItem(prev => ({ ...prev, quantity: Number(e.target.value) }))}
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Ед. цена"
                    value={newItem.price}
                    onChange={(e) => setNewItem(prev => ({ ...prev, price: Number(e.target.value) }))}
                    InputProps={{
                      endAdornment: 'лв'
                    }}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    label="Описание"
                    value={newItem.description}
                    onChange={(e) => setNewItem(prev => ({ ...prev, description: e.target.value }))}
                  />
                </Grid>
                <Grid item xs={12} md={1}>
                  <Button
                    variant="contained"
                    onClick={addItemToInvoice}
                    fullWidth
                    sx={{ height: '56px' }}
                  >
                    <AddIcon />
                  </Button>
                </Grid>
              </Grid>

              {/* Преглед на цени за текущия артикул */}
              {(newItem.price > 0 || newItem.quantity > 0) && (
                <PriceCalculator
                  unitPrice={(Number(newItem.price) || 0) / VAT_MULTIPLIER}
                  quantity={newItem.quantity}
                  taxRate={VAT_PERCENT}
                  label="Преглед на цена за текущия артикул"
                />
              )}

              {/* Списък с артикули */}
              {invoiceForm.items.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={invoiceItemsHeaderStyles}>
                        <TableCell><strong>Описание</strong></TableCell>
                        <TableCell align="center"><strong>Кол-во</strong></TableCell>
                        <TableCell align="right"><strong>Ед. цена</strong></TableCell>
                        <TableCell align="right"><strong>Общо без ДДС</strong></TableCell>
                        <TableCell align="right"><strong>ДДС ({VAT_PERCENT}%)</strong></TableCell>
                        <TableCell align="right"><strong>Крайна цена</strong></TableCell>
                        <TableCell align="center"><strong>Действия</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {invoiceForm.items.map((item, index) => {
                        const itemKey = item.id ?? item._id ?? index;
                        const grossUnitPrice = Number(item.price) || 0;
                        const quantity = Number(item.quantity) || 0;
                        const grossLine = grossUnitPrice * quantity;
                        const netLine = grossLine / VAT_MULTIPLIER;
                        const vat = grossLine - netLine;
                        return (
                          <TableRow key={itemKey} hover sx={invoiceItemsRowStyles}>
                            <TableCell>{item.product?.name || item.description}</TableCell>
                            <TableCell align="center">{item.quantity} бр.</TableCell>
                            <TableCell align="right">
                              <TextField
                                type="number"
                                value={item.price}
                                size="small"
                                onChange={e => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setInvoiceForm(prev => {
                                    const items = [...prev.items];
                                    items[index].price = val;
                                    return { ...prev, items };
                                  });
                                }}
                                InputProps={{
                                  startAdornment: <span>лв.</span>,
                                }}
                              />
                            </TableCell>
                            <TableCell align="right">{netLine.toFixed(2)} лв</TableCell>
                            <TableCell align="right" sx={{ color: theme.palette.error.main }}>+{vat.toFixed(2)} лв</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                              {grossLine.toFixed(2)} лв
                              <PriceCalculator
                                unitPrice={grossUnitPrice / VAT_MULTIPLIER}
                                quantity={quantity}
                                taxRate={VAT_PERCENT}
                                compact
                              />
                            </TableCell>
                            <TableCell align="center">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => removeItem(itemKey)}
                                title="Триене на артикул"
                              >
                                <DeleteIcon />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Grid>

            {/* Забележки */}
            <Grid item xs={12} md={8}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Забележки"
                value={invoiceForm.notes}
                onChange={(e) => setInvoiceForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </Grid>

            {/* Обобщение */}
            <Grid item xs={12} md={4}>
              <Paper variant="outlined" sx={summaryPaperStyles}>
                <Typography variant="h6" gutterBottom color="inherit">
                  Обобщение
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography color="inherit">Стойност без ДДС:</Typography>
                  <Typography fontWeight="medium" color="inherit">{Number(totals.subtotal || 0).toFixed(2)} лв</Typography>
                </Box>
                {invoiceForm.discount > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography color="inherit">Отстъпка:</Typography>
                    <Typography color="inherit">-{Number(totals.discountAmount || 0).toFixed(2)} лв</Typography>
                  </Box>
                )}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography color="inherit">ДДС ({VAT_PERCENT}%):</Typography>
                  <Typography fontWeight="medium" color="inherit">{Number(totals.vatAmount || 0).toFixed(2)} лв</Typography>
                </Box>
                <Divider sx={{ my: 2 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="h6" color="inherit">Общо за плащане:</Typography>
                  <Typography variant="h6" fontWeight="bold" color="inherit">
                    {Number(totals.total || 0).toFixed(2)} лв
                  </Typography>
                </Box>
              </Paper>
            </Grid>

          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setCreateDialogOpen(false);
            resetForm();
          }}>
            Отказ
          </Button>
          <Button onClick={() => printInvoice()} startIcon={<PrintIcon />}>
            Преглед
          </Button>
          <Button
            onClick={saveInvoice}
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={loading || invoiceForm.items.length === 0}
          >
            {loading ? 'Запазва...' : 'Запази'}
          </Button>
        </DialogActions>
      </Dialog>

      <QuickAddCustomer
        open={customerDialogOpen}
        onClose={() => setCustomerDialogOpen(false)}
        onCustomerAdded={handleCustomerAdded}
        defaultType={invoiceForm.customerType}
        title="Добавяне на клиент"
      />

      <QuickAddCustomer
        open={supplierDialogOpen}
        onClose={() => setSupplierDialogOpen(false)}
        onCustomerAdded={handleSupplierAdded}
        defaultType="corporate"
        title="Добавяне на доставчик"
      />
    </Box>
  );
};

export default Invoices;