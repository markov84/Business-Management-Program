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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Divider,
  Badge
} from '@mui/material';
import {
  Person as PersonIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Phone as PhoneIcon,
  Email as EmailIcon,
  Work as WorkIcon,
  Schedule as ScheduleIcon,
  AttachMoney as AttachMoneyIcon,
  Store as StoreIcon,
  Search as SearchIcon,
  Group as GroupIcon,
  Star as StarIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon
} from '@mui/icons-material';
import { employeesAPI, storesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const Employees = () => {
  const { user } = useAuth();
  const userRole = user?.role || 'guest';
  const canManageEmployees = ['admin', 'manager'].includes(userRole);
  const canDeleteEmployees = userRole === 'admin';

  const [employees, setEmployees] = useState([]);
  const [filteredEmployees, setFilteredEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [employeeDialogOpen, setEmployeeDialogOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: '', severity: 'success' });
  const [tabValue, setTabValue] = useState(0);
  const [stores, setStores] = useState([]);
  const [storesLoading, setStoresLoading] = useState(false);

  const createDefaultEmployeeForm = () => ({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: 'employee',
    username: '',
    password: '',
    department: '',
    storeId: '',
    salary: 0,
    status: 'active',
    hireDate: new Date().toISOString().split('T')[0],
    address: '',
    emergencyContact: '',
    notes: ''
  });

  const [employeeForm, setEmployeeForm] = useState(() => createDefaultEmployeeForm());

  const employeeRoles = {
    admin: { label: 'Администратор', color: 'error' },
    manager: { label: 'Мениджър', color: 'warning' },
    employee: { label: 'Служител', color: 'primary' }
  };

  const employeeStatuses = {
    active: { label: 'Активен', color: 'success' },
    vacation: { label: 'В отпуск', color: 'warning' },
    sick: { label: 'Болничен', color: 'error' },
    inactive: { label: 'Неактивен', color: 'default' }
  };

  const weekDays = ['Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота', 'Неделя'];

  useEffect(() => {
    fetchEmployees();
    fetchStores();
  }, []);

  useEffect(() => {
    filterEmployees();
  }, [employees, searchTerm, storeFilter, roleFilter]);

  const normalizeEmployee = (employee) => {
    const storeObj = typeof employee.storeId === 'object' && employee.storeId !== null ? employee.storeId : null;
    const normalizedStoreId = storeObj?._id || storeObj?.id || employee.storeId || '';
    const storeName = storeObj?.name || employee.store || employee.storeName || '—';

    return {
      ...employee,
      storeId: normalizedStoreId || '',
      store: storeName,
      storeName,
      role: employee.role || 'employee',
      position: employee.role || 'employee',
      status: employee.isActive === false ? 'inactive' : (employee.status || 'active'),
      hireDate: employee.hireDate || employee.createdAt || new Date().toISOString(),
      avatar: employee.avatar || getRandomAvatar(),
      salary: employee.salary ?? 0,
      performance: employee.performance ?? 0,
      schedule: employee.schedule || getDefaultSchedule()
    };
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const response = await employeesAPI.getAll();
      const payload = response?.data?.data;
      const list = Array.isArray(payload)
        ? payload
        : (payload?.data || payload?.employees || []);
      const normalized = list.map(normalizeEmployee);
      setEmployees(normalized);
    } catch (error) {
      console.error('Error fetching employees:', error);
      showAlert('Грешка при зареждане на служители', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchStores = async () => {
    try {
      setStoresLoading(true);
      const response = await storesAPI.getAll();
      const payload = response?.data?.data;
      const list = Array.isArray(payload)
        ? payload
        : (payload?.stores || payload?.data || []);
      setStores(list);
    } catch (error) {
      console.error('Error fetching stores:', error);
      showAlert('Грешка при зареждане на магазини', 'error');
    } finally {
      setStoresLoading(false);
    }
  };

  const filterEmployees = () => {
    let filtered = employees;

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(emp =>
        emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.phone.includes(searchTerm)
      );
    }

    // Filter by store
    if (storeFilter !== 'all') {
      filtered = filtered.filter(emp => (emp.storeId || '').toString() === storeFilter);
    }

    // Filter by role
    if (roleFilter !== 'all') {
      filtered = filtered.filter(emp => (emp.role || emp.position) === roleFilter);
    }

    setFilteredEmployees(filtered);
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ open: true, message, severity });
    setTimeout(() => setAlert(prev => ({ ...prev, open: false })), 4000);
  };

  const handleCreateEmployee = async () => {
    if (!employeeForm.username.trim()) {
      showAlert('Потребителското име е задължително', 'error');
      return;
    }

    if (!editingEmployee && !employeeForm.password.trim()) {
      showAlert('Паролата е задължителна при създаване', 'error');
      return;
    }

    if (employeeForm.role !== 'admin' && !employeeForm.storeId) {
      showAlert('Моля изберете магазин за този служител', 'error');
      return;
    }

    try {
      const payload = {
        username: employeeForm.username.trim(),
        email: employeeForm.email.trim(),
        password: employeeForm.password,
        firstName: employeeForm.firstName.trim(),
        lastName: employeeForm.lastName.trim(),
        role: employeeForm.role,
        phone: employeeForm.phone?.trim() || undefined,
        storeId: employeeForm.role === 'admin' ? undefined : employeeForm.storeId
      };

      await employeesAPI.create(payload);
      showAlert('Служителят е създаден успешно');
      setEmployeeDialogOpen(false);
      resetForm();
      fetchEmployees();
    } catch (error) {
      console.error('Error creating employee:', error);
      const serverMessage = error.response?.data?.message;
      const validationErrors = error.response?.data?.errors;
      const detailedMessage = Array.isArray(validationErrors) && validationErrors.length > 0
        ? validationErrors.map(err => err.msg).join(', ')
        : serverMessage;
      const message = detailedMessage || 'Грешка при създаване на служител';
      showAlert(message, 'error');
    }
  };

  const handleEditEmployee = async () => {
    if (!editingEmployee) return;

    if (employeeForm.role !== 'admin' && !employeeForm.storeId) {
      showAlert('Моля изберете магазин за този служител', 'error');
      return;
    }

    try {
      const payload = {
        firstName: employeeForm.firstName.trim(),
        lastName: employeeForm.lastName.trim(),
        email: employeeForm.email.trim(),
        username: employeeForm.username.trim(),
        phone: employeeForm.phone?.trim() || undefined,
        role: employeeForm.role,
        storeId: employeeForm.role === 'admin' ? undefined : employeeForm.storeId,
        isActive: employeeForm.status !== 'inactive'
      };

      await employeesAPI.update(editingEmployee._id, payload);
      showAlert('Служителят е обновен успешно');
      setEmployeeDialogOpen(false);
      setEditingEmployee(null);
      resetForm();
      fetchEmployees();
    } catch (error) {
      console.error('Error updating employee:', error);
      const serverMessage = error.response?.data?.message;
      const validationErrors = error.response?.data?.errors;
      const detailedMessage = Array.isArray(validationErrors) && validationErrors.length > 0
        ? validationErrors.map(err => err.msg).join(', ')
        : serverMessage;
      const message = detailedMessage || 'Грешка при обновяване на служител';
      showAlert(message, 'error');
    }
  };

  const handleDeleteEmployee = async (empId) => {
    if (!canDeleteEmployees) {
      showAlert('Само администратор може да изтрива служители', 'error');
      return;
    }

    if (window.confirm('Сигурни ли сте, че искате да изтриете този служител?')) {
      try {
        await employeesAPI.delete(empId);
        showAlert('Служителят е деактивиран');
        fetchEmployees();
      } catch (error) {
        console.error('Error deleting employee:', error);
        const message = error.response?.data?.message || 'Грешка при изтриване на служител';
        showAlert(message, 'error');
      }
    }
  };

  const openEditDialog = (employee) => {
    setEditingEmployee(employee);
    setEmployeeForm({
      firstName: employee.firstName || '',
      lastName: employee.lastName || '',
      email: employee.email || '',
      phone: employee.phone || '',
      role: employee.role || 'employee',
      username: employee.username || '',
      password: '',
      department: employee.department || '',
      storeId: employee.storeId || '',
      salary: employee.salary || 0,
      status: employee.status || (employee.isActive === false ? 'inactive' : 'active'),
      hireDate: employee.hireDate ? employee.hireDate.split('T')[0] : new Date().toISOString().split('T')[0],
      address: employee.address || '',
      emergencyContact: employee.emergencyContact || '',
      notes: employee.notes || ''
    });
    setEmployeeDialogOpen(true);
  };

  const resetForm = () => {
    setEmployeeForm(createDefaultEmployeeForm());
  };

  const getRandomAvatar = () => {
    const avatars = ['👨‍💼', '👩‍💼', '👷‍♂️', '👷‍♀️', '👩‍💻', '👨‍💻', '🔧', '📋'];
    return avatars[Math.floor(Math.random() * avatars.length)];
  };

  const getDefaultSchedule = () => {
    return {
      monday: { start: '09:00', end: '18:00', break: '12:00-13:00' },
      tuesday: { start: '09:00', end: '18:00', break: '12:00-13:00' },
      wednesday: { start: '09:00', end: '18:00', break: '12:00-13:00' },
      thursday: { start: '09:00', end: '18:00', break: '12:00-13:00' },
      friday: { start: '09:00', end: '18:00', break: '12:00-13:00' },
      saturday: { start: 'off', end: 'off', break: '' },
      sunday: { start: 'off', end: 'off', break: '' }
    };
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: 'BGN'
    }).format(amount);
  };

  const formatDate = (dateString) => {
    if (!dateString) {
      return '—';
    }
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) {
      return '—';
    }
    return date.toLocaleDateString('bg-BG');
  };

  const getEmployeeStats = () => {
    const total = employees.length;
    const active = employees.filter(e => e.status === 'active').length;
    const totalSalaries = employees.reduce((sum, e) => sum + e.salary, 0);
    const avgPerformance = employees.reduce((sum, e) => sum + e.performance, 0) / total || 0;
    
    return { total, active, totalSalaries, avgPerformance };
  };

  const stats = getEmployeeStats();

  const getEmployeesByStatus = () => {
    return {
      all: employees,
      active: employees.filter(e => e.status === 'active'),
      vacation: employees.filter(e => e.status === 'vacation'),
      sick: employees.filter(e => e.status === 'sick'),
      inactive: employees.filter(e => e.status === 'inactive')
    };
  };

  const employeesByStatus = getEmployeesByStatus();
  const tabEmployees = tabValue === 0 ? filteredEmployees : employeesByStatus[Object.keys(employeesByStatus)[tabValue]];

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <PersonIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Управление на служители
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
                    Общо служители
                  </Typography>
                </Box>
                <GroupIcon sx={{ fontSize: 40, color: 'primary.main' }} />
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
                    Активни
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
                    {formatCurrency(stats.totalSalaries)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общи заплати
                  </Typography>
                </Box>
                <AttachMoneyIcon sx={{ fontSize: 40, color: 'info.main' }} />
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
                    {stats.avgPerformance.toFixed(0)}%
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Средна ефективност
                  </Typography>
                </Box>
                <StarIcon sx={{ fontSize: 40, color: 'warning.main' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Controls */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} sm={3}>
            <TextField
              fullWidth
              label="Търсене на служители"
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

          <Grid item xs={12} sm={3}>
            <FormControl fullWidth disabled={storesLoading && stores.length === 0}>
              <InputLabel>Филтър по магазин</InputLabel>
              <Select
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                label="Филтър по магазин"
              >
                <MenuItem value="all">Всички магазини</MenuItem>
                {storesLoading && stores.length === 0 && (
                  <MenuItem disabled>Зареждане на магазини...</MenuItem>
                )}
                {!storesLoading && stores.length === 0 && (
                  <MenuItem disabled>Няма налични магазини</MenuItem>
                )}
                {stores.map((store) => (
                  <MenuItem key={store._id || store.id} value={(store._id || store.id || '').toString()}>
                    {store.name || store.title || 'Без име'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={3}>
            <FormControl fullWidth>
              <InputLabel>Филтър по роля</InputLabel>
              <Select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                label="Филтър по роля"
              >
                <MenuItem value="all">Всички роли</MenuItem>
                {Object.entries(employeeRoles).map(([key, role]) => (
                  <MenuItem key={key} value={key}>{role.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={3}>
            <Button
              variant="contained"
              size="large"
              fullWidth
              startIcon={<AddIcon />}
              disabled={!canManageEmployees}
              title={!canManageEmployees ? 'Само администратор или мениджър може да добавя служители' : ''}
              onClick={() => {
                if (!canManageEmployees) {
                  showAlert('Само администратор или мениджър може да добавя служители', 'error');
                  return;
                }
                setEditingEmployee(null);
                resetForm();
                setEmployeeDialogOpen(true);
              }}
              sx={{
                background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                fontSize: '1rem',
                py: 1.2
              }}
            >
              Нов служител
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Status Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)} variant="scrollable">
          <Tab label={`Всички (${employeesByStatus.all.length})`} />
          <Tab label={`Активни (${employeesByStatus.active.length})`} />
          <Tab label={`В отпуск (${employeesByStatus.vacation.length})`} />
          <Tab label={`Болничен (${employeesByStatus.sick.length})`} />
          <Tab label={`Неактивни (${employeesByStatus.inactive.length})`} />
        </Tabs>
      </Paper>

      {/* Employees Table */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Служител</TableCell>
                <TableCell>Контакти</TableCell>
                <TableCell>Позиция</TableCell>
                <TableCell>Магазин</TableCell>
                <TableCell align="right">Заплата</TableCell>
                <TableCell align="center">Ефективност</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell>Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tabEmployees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <Typography variant="body2" color="textSecondary" sx={{ py: 4 }}>
                      {employees.length === 0 
                        ? 'Няма създадени служители. Натиснете "Нов служител" за да започнете.'
                        : 'Няма служители, отговарящи на критериите за търсене.'
                      }
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                tabEmployees.map((employee) => (
                  <TableRow key={employee._id} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Badge
                          overlap="circular"
                          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                          badgeContent={
                            employee.status === 'active' ? 
                            <CheckCircleIcon sx={{ color: 'success.main', fontSize: 16 }} /> :
                            employee.status === 'vacation' ?
                            <ScheduleIcon sx={{ color: 'warning.main', fontSize: 16 }} /> :
                            <WarningIcon sx={{ color: 'error.main', fontSize: 16 }} />
                          }
                        >
                          <Avatar sx={{ mr: 2, bgcolor: 'primary.main' }}>
                            {employee.avatar}
                          </Avatar>
                        </Badge>
                        <Box>
                          <Typography variant="subtitle2" fontWeight="medium">
                            {employee.firstName} {employee.lastName}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            Назначен: {formatDate(employee.hireDate)}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                          <PhoneIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                          <Typography variant="body2">{employee.phone}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <EmailIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                          <Typography variant="caption" color="textSecondary">
                            {employee.email}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box>
                        <Chip
                          label={employeeRoles[employee.position]?.label || employee.position}
                          color={employeeRoles[employee.position]?.color || 'default'}
                          size="small"
                          sx={{ mb: 0.5 }}
                        />
                        <Typography variant="caption" color="textSecondary" display="block">
                          {employee.department}
                        </Typography>
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <StoreIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                        <Typography variant="body2">
                          {employee.store}
                        </Typography>
                      </Box>
                    </TableCell>

                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {formatCurrency(employee.salary)}
                      </Typography>
                    </TableCell>

                    <TableCell align="center">
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Typography 
                          variant="body2" 
                          fontWeight="medium"
                          color={employee.performance >= 90 ? 'success.main' : employee.performance >= 70 ? 'warning.main' : 'error.main'}
                        >
                          {employee.performance}%
                        </Typography>
                        <StarIcon 
                          sx={{ 
                            ml: 0.5, 
                            fontSize: 16,
                            color: employee.performance >= 90 ? 'success.main' : employee.performance >= 70 ? 'warning.main' : 'error.main'
                          }} 
                        />
                      </Box>
                    </TableCell>

                    <TableCell>
                      <Chip
                        label={employeeStatuses[employee.status].label}
                        color={employeeStatuses[employee.status].color}
                        size="small"
                      />
                    </TableCell>

                    <TableCell>
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <IconButton
                          size="small"
                          color="info"
                          onClick={() => {
                            setSelectedEmployee(employee);
                            setScheduleDialogOpen(true);
                          }}
                          title="График"
                        >
                          <ScheduleIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          color="primary"
                          disabled={!canManageEmployees}
                          onClick={() => {
                            if (!canManageEmployees) {
                              showAlert('Само администратор или мениджър може да редактира служители', 'error');
                              return;
                            }
                            openEditDialog(employee);
                          }}
                          title="Редактиране"
                        >
                          <EditIcon />
                        </IconButton>
                        {canDeleteEmployees && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteEmployee(employee._id)}
                            title="Изтриване"
                          >
                            <DeleteIcon />
                          </IconButton>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Employee Form Dialog */}
      <Dialog open={employeeDialogOpen} onClose={() => setEmployeeDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <PersonIcon sx={{ mr: 2 }} />
            {editingEmployee ? 'Редактиране на служител' : 'Нов служител'}
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Име"
                fullWidth
                required
                value={employeeForm.firstName}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, firstName: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Фамилия"
                fullWidth
                required
                value={employeeForm.lastName}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, lastName: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Потребителско име"
                fullWidth
                required
                value={employeeForm.username}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, username: e.target.value }))}
              />
            </Grid>
            {!editingEmployee && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Парола"
                  type="password"
                  fullWidth
                  required
                  value={employeeForm.password}
                  onChange={(e) => setEmployeeForm(prev => ({ ...prev, password: e.target.value }))}
                  helperText="Паролата е задължителна само при създаване на нов служител"
                />
              </Grid>
            )}
            <Grid item xs={12} sm={6}>
              <TextField
                label="Email"
                type="email"
                fullWidth
                required
                value={employeeForm.email}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, email: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Телефон"
                fullWidth
                required
                value={employeeForm.phone}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, phone: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth required>
                <InputLabel>Позиция</InputLabel>
                <Select
                  value={employeeForm.role}
                  onChange={(e) => setEmployeeForm(prev => ({ ...prev, role: e.target.value }))}
                  label="Позиция"
                >
                  {Object.entries(employeeRoles).map(([key, role]) => (
                    <MenuItem key={key} value={key}>{role.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Отдел"
                fullWidth
                value={employeeForm.department}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, department: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl
                fullWidth
                required={employeeForm.role !== 'admin'}
                disabled={storesLoading && stores.length === 0}
              >
                <InputLabel>Магазин</InputLabel>
                <Select
                  value={employeeForm.role === 'admin' ? '' : (employeeForm.storeId || '')}
                  onChange={(e) => setEmployeeForm(prev => ({ ...prev, storeId: e.target.value }))}
                  label="Магазин"
                  displayEmpty
                >
                  <MenuItem value="">
                    {employeeForm.role === 'admin'
                      ? 'Администраторите не са обвързани с магазин'
                      : 'Изберете магазин'}
                  </MenuItem>
                  {storesLoading && stores.length === 0 && (
                    <MenuItem disabled>Зареждане на магазини...</MenuItem>
                  )}
                  {!storesLoading && stores.length === 0 && (
                    <MenuItem disabled>Няма налични магазини</MenuItem>
                  )}
                  {stores.map((store) => (
                    <MenuItem key={store._id || store.id} value={(store._id || store.id || '').toString()}>
                      {store.name || store.title || 'Без име'}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Заплата (лв.)"
                type="number"
                fullWidth
                required
                value={employeeForm.salary}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, salary: parseFloat(e.target.value) || 0 }))}
                InputProps={{
                  startAdornment: <InputAdornment position="start">лв.</InputAdornment>,
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Статус</InputLabel>
                <Select
                  value={employeeForm.status}
                  onChange={(e) => setEmployeeForm(prev => ({ ...prev, status: e.target.value }))}
                  label="Статус"
                >
                  {Object.entries(employeeStatuses).map(([key, status]) => (
                    <MenuItem key={key} value={key}>{status.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Дата на назначаване"
                type="date"
                fullWidth
                required
                value={employeeForm.hireDate}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, hireDate: e.target.value }))}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Адрес"
                fullWidth
                multiline
                rows={2}
                value={employeeForm.address}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, address: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Аварийни контакти"
                fullWidth
                value={employeeForm.emergencyContact}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, emergencyContact: e.target.value }))}
                placeholder="Телефон - Име (връзка)"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Бележки"
                fullWidth
                multiline
                rows={3}
                value={employeeForm.notes}
                onChange={(e) => setEmployeeForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setEmployeeDialogOpen(false)}>Отказ</Button>
          <Button 
            variant="contained" 
            onClick={editingEmployee ? handleEditEmployee : handleCreateEmployee}
            disabled={!canManageEmployees || !employeeForm.firstName || !employeeForm.lastName || !employeeForm.email || !employeeForm.phone}
            size="large"
            sx={{ px: 4 }}
          >
            {editingEmployee ? 'Обнови' : 'Създай'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Schedule Dialog */}
      <Dialog open={scheduleDialogOpen} onClose={() => setScheduleDialogOpen(false)} maxWidth="sm" fullWidth>
        {selectedEmployee && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <ScheduleIcon sx={{ mr: 2 }} />
                График на {selectedEmployee.firstName} {selectedEmployee.lastName}
              </Box>
            </DialogTitle>
            <DialogContent>
              <List>
                {weekDays.map((day, index) => {
                  const scheduleKey = Object.keys(selectedEmployee.schedule)[index];
                  const schedule = selectedEmployee.schedule[scheduleKey];
                  return (
                    <ListItem key={day} divider>
                      <ListItemText
                        primary={day}
                        secondary={
                          schedule.start === 'off' ? 
                            'Почивен ден' : 
                            `${schedule.start} - ${schedule.end}${schedule.break ? ` (почивка: ${schedule.break})` : ''}`
                        }
                      />
                      <Chip
                        label={schedule.start === 'off' ? 'Почивка' : 'Работен'}
                        color={schedule.start === 'off' ? 'default' : 'primary'}
                        size="small"
                      />
                    </ListItem>
                  );
                })}
              </List>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setScheduleDialogOpen(false)}>Затвори</Button>
            </DialogActions>
          </>
        )}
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

export default Employees;