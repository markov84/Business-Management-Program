import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Grid, 
  Paper, 
  Typography, 
  Card,
  CardContent,
  CircularProgress,
  Alert,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Button
} from '@mui/material';
import { 
  Dashboard as DashboardIcon, 
  Inventory,
  AttachMoney,
  Warning,
  EuroSymbol,
  Category,
  Add as AddIcon,
  PointOfSale as SaleIcon,
  SwapHoriz as TransferIcon,
  Error as ErrorIcon,
  Schedule as ScheduleIcon,
  CheckCircle as SuccessIcon,
  Notifications as NotificationsIcon,
  Receipt as TaxIcon,
  AccountBalance as BankIcon,
  Assignment as AssignmentIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalProducts: 0,
    lowStock: 0,
    totalValue: 0,
    totalValueEUR: 0,
    categories: []
  });
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDashboardStats();
    fetchRecentNotifications();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const response = await api.get('/api/v1/dashboard/stats');
      if (response.data.success) {
        setStats(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      setError('Грешка при зареждане на статистики');
    } finally {
      setLoading(false);
    }
  };

  const fetchRecentNotifications = async () => {
    try {
      const response = await api.get('/api/v1/notifications?limit=5');
      if (response.data.success) {
        setRecentNotifications(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching recent notifications:', error);
    }
  };

  const formatPrice = (price, currency = 'BGN') => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: currency === 'EUR' ? 'EUR' : 'BGN'
    }).format(price);
  };

  const handleQuickAction = (action) => {
    switch (action) {
      case 'add-product':
        navigate('/products', { state: { openCreateProduct: true } });
        break;
      case 'check-inventory':
        navigate('/inventory');
        break;
      case 'new-sale':
        navigate('/sales', { state: { openNewSale: true } });
        break;
      case 'new-transfer':
        navigate('/transfers', { state: { openTransferDialog: true } });
        break;
      case 'new-request':
        navigate('/requests', { state: { focusNewRequest: true } });
        break;
      case 'generate-report':
        navigate('/reports');
        break;
      case 'vat-report':
        navigate('/dds-otcheti-deklaracii'); // Отваря страницата „ДДС отчети и декларации“
        break;
      case 'banking-operations':
        navigate('/banking'); // Отваря банкови операции
        break;
      default:
        console.log('Unknown action:', action);
    }
  };

  // Filter stats based on user role
  const canViewSensitiveData = user?.role === 'admin';

  const getAllStats = () => {
    const baseStats = [
      {
        title: 'Общо продукти',
        value: stats.totalProducts,
        icon: <Inventory sx={{ fontSize: 40, color: '#2196f3' }} />,
        description: 'Активни продукти в системата',
        color: '#2196f3'
      },
      {
        title: 'Малка наличност',
        value: stats.lowStock,
        icon: <Warning sx={{ fontSize: 40, color: '#ff9800' }} />,
        description: 'Продукти под 10 бр.',
        alert: stats.lowStock > 0,
        color: '#ff9800'
      }
    ];

    if (canViewSensitiveData) {
      baseStats.push(
        {
          title: 'Стойност BGN',
          value: formatPrice(stats.totalValue),
          icon: <AttachMoney sx={{ fontSize: 40, color: '#4caf50' }} />,
          description: 'Обща стойност на склада',
          color: '#4caf50'
        },
        {
          title: 'Стойност EUR',
          value: formatPrice(stats.totalValueEUR, 'EUR'),
          icon: <EuroSymbol sx={{ fontSize: 40, color: '#9c27b0' }} />,
          description: 'Обща стойност в евро',
          color: '#9c27b0'
        }
      );
    }

    return baseStats;
  };

  const getGuestStats = () => [
    {
      title: 'Общо продукти',
      value: stats.totalProducts,
      icon: <Inventory sx={{ fontSize: 40, color: '#2196f3' }} />,
      description: 'Активни продукти в системата',
      color: '#2196f3'
    },
    {
      title: 'Категории',
      value: stats.categories?.length || 0,
      icon: <Category sx={{ fontSize: 40, color: '#ff9800' }} />,
      description: 'Различни категории продукти',
      color: '#ff9800'
    }
  ];

  const dashboardStats = user?.role === 'guest' ? getGuestStats() : getAllStats();

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress size={60} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Welcome Section */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
          <DashboardIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
          Табло за управление
        </Typography>
        <Typography variant="h6" color="textSecondary">
          Добре дошли, {user?.firstName || user?.username}! Това е общият преглед на вашата система.
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Recent Notifications */}
      {recentNotifications.length > 0 && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center' }}>
              <NotificationsIcon sx={{ mr: 1 }} />
              Последни известия
            </Typography>
            <Button 
              size="small" 
              onClick={() => navigate('/reports')}
              sx={{ textTransform: 'none' }}
            >
              Виж всички
            </Button>
          </Box>
          <List>
            {recentNotifications.slice(0, 3).map((notification, index) => (
              <ListItem key={notification._id} divider={index < 2}>
                <ListItemIcon>
                  {notification.type === 'low_stock' && <Warning color="warning" />}
                  {notification.type === 'critical_stock' && <ErrorIcon color="error" />}
                  {notification.type === 'expiring' && <ScheduleIcon color="info" />}
                  {notification.type === 'success' && <SuccessIcon color="success" />}
                  {notification.type === 'system' && <NotificationsIcon color="info" />}
                </ListItemIcon>
                <ListItemText
                  primary={notification.title}
                  secondary={notification.message}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', ml: 2 }}>
                  <Chip 
                    label={notification.type.replace('_', ' ').toUpperCase()} 
                    size="small" 
                    color={
                      notification.type === 'critical_stock' ? 'error' :
                      notification.type === 'low_stock' ? 'warning' :
                      notification.type === 'success' ? 'success' : 'info'
                    }
                    variant="outlined"
                  />
                </Box>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}

      {/* Statistics Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        {dashboardStats.map((stat, index) => (
          <Grid item xs={12} sm={6} md={3} key={index}>
            <Card 
              sx={{ 
                height: '100%',
                background: stat.alert 
                  ? 'linear-gradient(135deg, #ff9800 0%, #f57c00 100%)'
                  : 'linear-gradient(135deg, #ffffff 0%, #f5f5f5 100%)',
                border: stat.alert ? '2px solid #ff5722' : '1px solid #e0e0e0',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: '0 8px 25px rgba(0,0,0,0.15)'
                }
              }}
            >
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography 
                      variant="h4" 
                      component="div" 
                      fontWeight="bold"
                      color={stat.alert ? 'white' : 'primary'}
                      sx={{ mb: 1 }}
                    >
                      {stat.value}
                    </Typography>
                    <Typography 
                      variant="subtitle1" 
                      color={stat.alert ? 'rgba(255,255,255,0.9)' : 'textSecondary'}
                      fontWeight="medium"
                    >
                      {stat.title}
                    </Typography>
                    <Typography 
                      variant="body2" 
                      color={stat.alert ? 'rgba(255,255,255,0.7)' : 'textSecondary'}
                      sx={{ mt: 0.5 }}
                    >
                      {stat.description}
                    </Typography>
                  </Box>
                  <Avatar 
                    sx={{ 
                      bgcolor: stat.alert ? 'rgba(255,255,255,0.2)' : `${stat.color}15`,
                      width: 60, 
                      height: 60 
                    }}
                  >
                    {stat.icon}
                  </Avatar>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Categories Overview */}
      {stats.categories && stats.categories.length > 0 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Category sx={{ mr: 1 }} />
                Разпределение по категории
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Категория</strong></TableCell>
                      <TableCell align="right"><strong>Брой продукти</strong></TableCell>
                      <TableCell align="right"><strong>Процент</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stats.categories.map((category, index) => {
                      const percentage = stats.totalProducts
                        ? Number(((Number(category.count) || 0) / Number(stats.totalProducts) * 100).toFixed(1))
                        : 0;
                      return (
                        <TableRow key={category._id || index}>
                          <TableCell>
                            <Chip 
                              label={category._id || 'Неопределена'} 
                              size="small" 
                              color="primary" 
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" fontWeight="medium">
                              {category.count}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                              <Typography variant="body2" sx={{ mr: 1 }}>
                                {percentage}%
                              </Typography>
                              <Box
                                sx={{
                                  width: 60,
                                  height: 8,
                                  bgcolor: 'grey.200',
                                  borderRadius: 1,
                                  overflow: 'hidden'
                                }}
                              >
                                <Box
                                  sx={{
                                    width: `${percentage}%`,
                                    height: '100%',
                                    bgcolor: 'primary.main',
                                    borderRadius: 1
                                  }}
                                />
                              </Box>
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom>
                Бързи действия
              </Typography>
              <Box sx={{ mt: 3 }}>
                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('add-product')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'primary.main', mr: 2, width: 40, height: 40 }}>
                        <AddIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Добави нов продукт
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Създай нов продукт в системата
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('new-sale')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'success.main', mr: 2, width: 40, height: 40 }}>
                        <SaleIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Нова продажба
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Започни нова продажба веднага
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('new-request')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'secondary.dark', mr: 2, width: 40, height: 40 }}>
                        <AssignmentIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Нова заявка
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Изпрати заявка към склада
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('check-inventory')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'warning.main', mr: 2, width: 40, height: 40 }}>
                        <Warning />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Провери наличности
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Продукти с малка наличност
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('new-transfer')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'info.main', mr: 2, width: 40, height: 40 }}>
                        <TransferIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Трансфер между магазини
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Прехвърли стока между магазини
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('vat-report')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'secondary.main', mr: 2, width: 40, height: 40 }}>
                        <TaxIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          ДДС отчети и декларации
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Генерирай ДДС декларации и отчети
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>

                <Card 
                  sx={{ 
                    mb: 2, 
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': { 
                      transform: 'translateX(8px)',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }
                  }}
                  onClick={() => handleQuickAction('banking-operations')}
                >
                  <CardContent sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ bgcolor: 'primary.dark', mr: 2, width: 40, height: 40 }}>
                        <BankIcon />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="medium">
                          Банкови операции
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          Управление на банкови сметки
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Box>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* Empty State */}
      {stats.totalProducts === 0 && (
        <Paper sx={{ p: 6, textAlign: 'center', mt: 4 }}>
          <Inventory sx={{ fontSize: 60, color: 'grey.400', mb: 2 }} />
          <Typography variant="h6" color="textSecondary" gutterBottom>
            Няма добавени продукти
          </Typography>
          <Typography variant="body2" color="textSecondary">
            Започнете като добавите първия си продукт в системата
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Dashboard;