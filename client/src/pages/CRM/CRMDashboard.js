import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  TextField,
  MenuItem,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  Avatar,
  Tooltip,
  LinearProgress
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Email as EmailIcon,
  Phone as PhoneIcon,
  Business as BusinessIcon,
  Person as PersonIcon,
  TrendingUp as TrendingUpIcon,
  Group as GroupIcon,
  AttachMoney as MoneyIcon,
  Star as StarIcon,
  Search as SearchIcon,
  PowerSettingsNew as PowerIcon
} from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import crmService from '../../services/crmService';

const CRMDashboard = () => {
  const [customers, setCustomers] = useState([]);
  const [analytics, setAnalytics] = useState({});
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [statusLoading, setStatusLoading] = useState({});
  const [customerForm, setCustomerForm] = useState({
    type: 'individual',
    name: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: {
      street: '',
      city: '',
      postalCode: '',
      country: 'България'
    },
    taxNumber: '',
    notes: '',
    status: 'active'
  });
    const handleCloseDialog = () => {
      setOpenDialog(false);
      setSelectedCustomer(null);
      setCustomerForm((prev) => ({
        ...prev,
        status: 'active'
      }));
    };

    const handleSaveCustomer = async () => {
      try {
        setSavingCustomer(true);
        const payload = {
          name: customerForm.name,
          email: customerForm.email,
          phone: customerForm.phone,
          address: customerForm.address,
          contactPerson: customerForm.contactPerson,
          customerType: customerForm.type,
          taxNumber: customerForm.taxNumber,
          notes: customerForm.notes,
          status: customerForm.status
        };

        const response = selectedCustomer
          ? await crmService.updateCustomer(selectedCustomer.id, payload)
          : await crmService.createCustomer(payload);

        if (response.success) {
          toast.success(response.message || 'Клиентът е записан успешно');
          handleCloseDialog();
          loadCustomers();
          loadAnalytics();
        } else {
          toast.error(response.message || 'Грешка при запис на клиент');
        }
      } catch (error) {
        console.error('Save customer error:', error);
        toast.error('Грешка при запис на клиент');
      } finally {
        setSavingCustomer(false);
      }
    };
  const [filters, setFilters] = useState({
    search: '',
    type: '',
    status: 'active',
    loyaltyTier: ''
  });

  const loadCustomers = useCallback(async () => {
    console.log('🔄 Loading customers with filters:', filters);
    try {
      const response = await crmService.getCustomers(filters);
      console.log('📊 CRM Service Response:', response);
      if (response.success) {
        setCustomers(response.data);
        console.log('✅ Customers loaded successfully:', response.data.length);
      } else {
        console.error('❌ CRM Service Error:', response.message);
        toast.error(response.message);
      }
    } catch (error) {
      console.error('❌ CRM Loading Error:', error);
      toast.error('Грешка при зареждане на клиенти');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadAnalytics = useCallback(async () => {
    try {
      const response = await crmService.getCustomerAnalytics();
      if (response.success) {
        setAnalytics(response.data);
      }
    } catch (error) {
      console.error('Грешка при зареждане на анализи:', error);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
    loadAnalytics();
  }, [filters, loadCustomers, loadAnalytics]);

  const handleOpenDialog = (customer = null) => {
    console.log('📝 Opening dialog for customer:', customer);
    
    if (customer) {
      setSelectedCustomer(customer);
      setCustomerForm({
        type: customer.type,
        name: customer.name,
        contactPerson: customer.contactPerson || '',
        email: customer.email,
        phone: customer.phone,
        address: customer.address || {
          street: '',
          city: '',
          postalCode: '',
          country: 'България'
        },
        taxNumber: customer.taxNumber || '',
        notes: customer.notes || ''
        ,
        status: customer.status || 'active'
      });
      console.log('⚙️ Customer form populated:', customerForm);
    } else {
      setSelectedCustomer(null);
      setCustomerForm({
        type: 'individual',
        name: '',
        contactPerson: '',
        email: '',
        phone: '',
        address: {
          street: '',
          city: '',
          postalCode: '',
          country: 'България'
        },
        taxNumber: '',
        notes: '',
        status: 'active'
      });
      console.log('➕ New customer form initialized');
    }
    setOpenDialog(true);
  };

  const handleDeleteCustomer = async (customerId) => {
    if (window.confirm('Сигурни ли сте, че искате да изтриете този клиент?')) {
      try {
        const response = await crmService.deleteCustomer(customerId);
        if (response.success) {
          toast.success(response.message);
          setCustomers((prev) => {
            if (filters.status === 'inactive') {
              return prev.map((customer) =>
                customer.id === customerId ? { ...customer, status: 'inactive' } : customer
              );
            }
            return prev.filter((customer) => customer.id !== customerId);
          });
          loadCustomers();
          loadAnalytics();
        } else {
          toast.error(response.message);
        }
      } catch (error) {
        toast.error('Грешка при изтриване на клиент');
      }
    }
  };

  const handleToggleCustomerStatus = async (customer) => {
    const newStatus = customer.status === 'active' ? 'inactive' : 'active';
    setStatusLoading((prev) => ({ ...prev, [customer.id]: true }));
    try {
      const response = await crmService.updateCustomerStatus(customer.id, newStatus);
      if (response.success) {
        toast.success(`Статусът е променен на ${newStatus === 'active' ? 'активен' : 'неактивен'}`);
        setCustomers((prev) =>
          prev.map((item) =>
            item.id === customer.id ? { ...item, status: newStatus, isActive: newStatus === 'active' } : item
          )
        );
        loadAnalytics();
      } else {
        toast.error(response.message || 'Грешка при промяна на статус');
      }
    } catch (error) {
      console.error('Toggle status error:', error);
      toast.error('Грешка при промяна на статус');
    } finally {
      setStatusLoading((prev) => ({ ...prev, [customer.id]: false }));
    }
  };

  const getLoyaltyColor = (tier) => {
    const colors = {
      bronze: '#CD7F32',
      silver: '#C0C0C0',
      gold: '#FFD700',
      platinum: '#E5E4E2'
    };
    return colors[tier] || '#666';
  };

  const getLoyaltyIcon = (tier) => {
    const levels = { bronze: 1, silver: 2, gold: 3, platinum: 4 };
    return levels[tier] || 1;
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: 'BGN'
    }).format(amount);
  };

  const getStatusStyling = (status) =>
    status === 'inactive'
      ? {
          chipColor: 'error',
          rowBg: 'rgba(244, 67, 54, 0.05)',
          rowHoverBg: 'rgba(244, 67, 54, 0.12)'
        }
      : {
          chipColor: 'success',
          rowBg: 'rgba(76, 175, 80, 0.05)',
          rowHoverBg: 'rgba(76, 175, 80, 0.12)'
        };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4" component="h1">
          CRM Система
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={(e) => {
            e.preventDefault();
            console.log('➕ Add new customer button clicked');
            handleOpenDialog();
          }}
          sx={{ borderRadius: 2 }}
        >
          Нов клиент
        </Button>
      </Box>

      {/* Analytics Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ bgcolor: 'primary.light', color: 'primary.contrastText' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h6">Общо клиенти</Typography>
                  <Typography variant="h4">{analytics.totalCustomers || 0}</Typography>
                </Box>
                <GroupIcon sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ bgcolor: 'success.light', color: 'success.contrastText' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h6">Активни</Typography>
                  <Typography variant="h4">{analytics.activeCustomers || 0}</Typography>
                </Box>
                <TrendingUpIcon sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ bgcolor: 'warning.light', color: 'warning.contrastText' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h6">Общ оборот</Typography>
                  <Typography variant="h4">
                    {analytics.totalRevenue ? formatCurrency(analytics.totalRevenue) : '0 лв.'}
                  </Typography>
                </Box>
                <MoneyIcon sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ bgcolor: 'info.light', color: 'info.contrastText' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h6">Средна поръчка</Typography>
                  <Typography variant="h4">
                    {analytics.averageOrderValue ? formatCurrency(analytics.averageOrderValue) : '0 лв.'}
                  </Typography>
                </Box>
                <StarIcon sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                label="Търсене"
                variant="outlined"
                size="small"
                value={filters.search}
                onChange={(e) => setFilters({...filters, search: e.target.value})}
                InputProps={{
                  startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                }}
              />
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Тип</InputLabel>
                <Select
                  value={filters.type}
                  label="Тип"
                  onChange={(e) => setFilters({...filters, type: e.target.value})}
                >
                  <MenuItem value="">Всички</MenuItem>
                  <MenuItem value="individual">Физически</MenuItem>
                  <MenuItem value="corporate">Юридически</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Статус</InputLabel>
                <Select
                  value={filters.status}
                  label="Статус"
                  onChange={(e) => setFilters({...filters, status: e.target.value})}
                >
                  <MenuItem value="">Всички</MenuItem>
                  <MenuItem value="active">Активни</MenuItem>
                  <MenuItem value="inactive">Неактивни</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Лоялност</InputLabel>
                <Select
                  value={filters.loyaltyTier}
                  label="Лоялност"
                  onChange={(e) => setFilters({...filters, loyaltyTier: e.target.value})}
                >
                  <MenuItem value="">Всички</MenuItem>
                  <MenuItem value="bronze">Бронзов</MenuItem>
                  <MenuItem value="silver">Сребърен</MenuItem>
                  <MenuItem value="gold">Златен</MenuItem>
                  <MenuItem value="platinum">Платинен</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Customers Table */}
      <Card>
        <CardContent>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Клиент</TableCell>
                  <TableCell>Тип</TableCell>
                  <TableCell>Контакт</TableCell>
                  <TableCell>Лоялност</TableCell>
                  <TableCell>Оборот</TableCell>
                  <TableCell>Статус</TableCell>
                  <TableCell align="right">Действия</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <LinearProgress />
                    </TableCell>
                  </TableRow>
                ) : customers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <Typography variant="body2" color="text.secondary">
                        Няма намерени клиенти
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  customers.map((customer) => {
                    const statusUi = getStatusStyling(customer.status);
                    return (
                      <TableRow
                      key={customer.id}
                      hover
                      sx={{
                        backgroundColor: statusUi.rowBg,
                        borderLeft: `4px solid ${customer.status === 'inactive' ? '#f44336' : '#4caf50'}`,
                        '&:hover': {
                          backgroundColor: statusUi.rowHoverBg
                        }
                      }}
                    >
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Avatar sx={{ mr: 2, bgcolor: customer.type === 'corporate' ? 'primary.main' : 'secondary.main' }}>
                            {customer.type === 'corporate' ? <BusinessIcon /> : <PersonIcon />}
                          </Avatar>
                          <Box>
                            <Typography variant="subtitle2">{customer.name}</Typography>
                            {customer.contactPerson && (
                              <Typography variant="caption" color="text.secondary">
                                {customer.contactPerson}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={customer.type === 'corporate' ? 'Юридическо' : 'Физическо'}
                          size="small"
                          color={customer.type === 'corporate' ? 'primary' : 'secondary'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                            <EmailIcon sx={{ fontSize: 16, mr: 0.5 }} />
                            {customer.email}
                          </Typography>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center' }}>
                            <PhoneIcon sx={{ fontSize: 16, mr: 0.5 }} />
                            {customer.phone}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Box sx={{ mr: 1 }}>
                            {[...Array(4)].map((_, i) => (
                              <StarIcon
                                key={i}
                                sx={{
                                  fontSize: 16,
                                  color: i < getLoyaltyIcon(customer.loyaltyTier) 
                                    ? getLoyaltyColor(customer.loyaltyTier) 
                                    : 'grey.300'
                                }}
                              />
                            ))}
                          </Box>
                          <Typography variant="caption" sx={{ textTransform: 'capitalize' }}>
                            {customer.loyaltyTier}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="subtitle2">
                          {formatCurrency(customer.totalSpent)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {customer.totalOrders} поръчки
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={customer.status === 'active' ? 'Активен' : 'Неактивен'}
                          size="small"
                          color={statusUi.chipColor}
                          sx={{
                            fontWeight: 600,
                            bgcolor: customer.status === 'inactive' ? 'rgba(244,67,54,0.15)' : 'rgba(76,175,80,0.15)',
                            color: customer.status === 'inactive' ? '#c62828' : '#2e7d32'
                          }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title={customer.status === 'active' ? 'Деактивирай клиент' : 'Активирай клиент'}>
                          <span>
                            <IconButton
                              size="small"
                              color={customer.status === 'active' ? 'warning' : 'success'}
                              disabled={Boolean(statusLoading[customer.id])}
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
                        <Tooltip title="Редактирай">
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('🖊️ Edit button clicked for customer:', customer.id);
                              handleOpenDialog(customer);
                            }}
                          >
                            <EditIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Изтрий">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('🗑️ Delete button clicked for customer:', customer.id);
                              handleDeleteCustomer(customer.id);
                            }}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Customer Form Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {selectedCustomer ? 'Редактиране на клиент' : 'Нов клиент'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Тип клиент</InputLabel>
                <Select
                  value={customerForm.type}
                  label="Тип клиент"
                  onChange={(e) => setCustomerForm({...customerForm, type: e.target.value})}
                >
                  <MenuItem value="individual">Физическо лице</MenuItem>
                  <MenuItem value="corporate">Юридическо лице</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Име"
                value={customerForm.name}
                onChange={(e) => setCustomerForm({...customerForm, name: e.target.value})}
                required
              />
            </Grid>
            {customerForm.type === 'corporate' && (
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Лице за контакт"
                  value={customerForm.contactPerson}
                  onChange={(e) => setCustomerForm({...customerForm, contactPerson: e.target.value})}
                />
              </Grid>
            )}
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Email"
                type="email"
                value={customerForm.email}
                onChange={(e) => setCustomerForm({...customerForm, email: e.target.value})}
                required
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Телефон"
                value={customerForm.phone}
                onChange={(e) => setCustomerForm({...customerForm, phone: e.target.value})}
                required
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Статус</InputLabel>
                <Select
                  value={customerForm.status}
                  label="Статус"
                  onChange={(e) => setCustomerForm({...customerForm, status: e.target.value})}
                >
                  <MenuItem value="active">Активен</MenuItem>
                  <MenuItem value="inactive">Неактивен</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            {customerForm.type === 'corporate' && (
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="ЕИК/БУЛСТАТ"
                  value={customerForm.taxNumber}
                  onChange={(e) => setCustomerForm({...customerForm, taxNumber: e.target.value})}
                />
              </Grid>
            )}
            <Grid item xs={12}>
              <Typography variant="subtitle2" gutterBottom>Адрес</Typography>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Улица"
                value={customerForm.address.street}
                onChange={(e) => setCustomerForm({
                  ...customerForm, 
                  address: {...customerForm.address, street: e.target.value}
                })}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                label="Град"
                value={customerForm.address.city}
                onChange={(e) => setCustomerForm({
                  ...customerForm, 
                  address: {...customerForm.address, city: e.target.value}
                })}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                label="Пощенски код"
                value={customerForm.address.postalCode}
                onChange={(e) => setCustomerForm({
                  ...customerForm, 
                  address: {...customerForm.address, postalCode: e.target.value}
                })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Бележки"
                multiline
                rows={3}
                value={customerForm.notes}
                onChange={(e) => setCustomerForm({...customerForm, notes: e.target.value})}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Отказ</Button>
          <Button 
            onClick={(e) => {
              e.preventDefault();
              console.log('💾 Save button clicked');
              handleSaveCustomer();
            }}
            variant="contained"
            disabled={savingCustomer || !customerForm.name || !customerForm.email || !customerForm.phone}
          >
            {savingCustomer ? 'Записване...' : 'Запази'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CRMDashboard;