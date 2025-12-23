import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Alert,
  Tooltip,
  LinearProgress,
  Tab,
  Tabs,
  List,
  ListItem,
  ListItemText,
  ListItemIcon
} from '@mui/material';
import {
  AccountBalance as BankIcon,
  TrendingUp as IncomeIcon,
  TrendingDown as ExpenseIcon,
  Sync as SyncIcon,
  Add as AddIcon,
  GetApp as DownloadIcon,
  Visibility as ViewIcon,
  Assignment as ReportIcon,
  CreditCard as CardIcon,
  AccountBalanceWallet as WalletIcon,
  SwapHoriz as TransferIcon,
  LinkOff as UnlinkIcon,
  Link as LinkIcon
} from '@mui/icons-material';

import bankingService from '../../services/bankingService';
import currencyService from '../../services/currencyService';
import { toast } from 'react-hot-toast';

const getDefaultFilters = () => ({
  startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  endDate: new Date().toISOString().split('T')[0],
  type: '',
  status: ''
});

const BankingDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [accountBalance, setAccountBalance] = useState(null);
  const [financialAnalysis, setFinancialAnalysis] = useState(null);
  const [matchedPayments, setMatchedPayments] = useState(null);
  const [exchangeRates, setExchangeRates] = useState(null);
  const [openTransferDialog, setOpenTransferDialog] = useState(false);
  const [filters, setFilters] = useState(getDefaultFilters);

  const [transferData, setTransferData] = useState({
    amount: '',
    recipient: '',
    description: '',
    currency: 'BGN'
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'vat') {
      navigate('/dds-otcheti-deklaracii', { replace: true });
      return;
    }
    loadInitialData();
  }, [location.search, navigate]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadTransactions(),
        loadAccountBalance(),
        loadFinancialAnalysis(),
        loadMatchedPayments(),
        loadExchangeRates()
      ]);
    } catch (error) {
      console.error('Error loading initial data:', error);
      toast.error('Грешка при зареждане на данни');
    } finally {
      setLoading(false);
    }
  };

  const loadTransactions = async (currentFilters = filters) => {
    try {
      const response = await bankingService.getTransactions(currentFilters);
      if (response.success) {
        setTransactions(response.data);
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      console.error('Error loading transactions:', error);
      toast.error('Грешка при зареждане на транзакции');
    }
  };

  const loadAccountBalance = async () => {
    try {
      const response = await bankingService.getAccountBalance();
      if (response.success) {
        setAccountBalance(response.data);
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      console.error('Error loading account balance:', error);
      toast.error('Грешка при зареждане на баланс');
    }
  };

  const loadFinancialAnalysis = async () => {
    try {
      const response = await bankingService.getFinancialAnalysis('month');
      if (response.success) {
        setFinancialAnalysis(response.data);
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      console.error('Error loading financial analysis:', error);
      toast.error('Грешка при финансов анализ');
    }
  };

  const loadMatchedPayments = async () => {
    try {
      const response = await bankingService.matchPayments();
      if (response.success) {
        setMatchedPayments(response.data);
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      console.error('Error loading matched payments:', error);
      toast.error('Грешка при свързване на плащания');
    }
  };

  const loadExchangeRates = async () => {
    try {
      const response = await currencyService.getExchangeRates();
      if (response.success) {
        setExchangeRates(response.data);
      } else {
        toast.error('Грешка при зареждане на валутни курсове');
      }
    } catch (error) {
      console.error('Error loading exchange rates:', error);
    }
  };

  const handleCreateTransfer = async () => {
    try {
      if (!transferData.amount || !transferData.recipient) {
        toast.error('Моля попълнете всички задължителни полета');
        return;
      }

      setLoading(true);
      const response = await bankingService.createTransfer(transferData);
      
      if (response.success) {
        toast.success('Преводът е създаден успешно');
        setOpenTransferDialog(false);
        setTransferData({
          amount: '',
          recipient: '',
          description: '',
          currency: 'BGN'
        });
        await loadTransactions();
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      console.error('Error creating transfer:', error);
      toast.error('Грешка при създаване на превод');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncTransactions = async () => {
    setLoading(true);
    toast.loading('Синхронизиране с банката...');
    
    try {
      // Симулиране на синхронизация
      await new Promise(resolve => setTimeout(resolve, 2000));
      await loadTransactions();
      toast.dismiss();
      toast.success('Транзакциите са синхронизирани');
    } catch (error) {
      toast.dismiss();
      toast.error('Грешка при синхронизация');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed': return 'success';
      case 'pending': return 'warning';
      case 'failed': return 'error';
      default: return 'default';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'completed': return 'Завършена';
      case 'pending': return 'Чакаща';
      case 'failed': return 'Неуспешна';
      default: return status;
    }
  };

  const formatCurrency = (amount, currency = 'BGN') => {
    return currencyService.formatCurrency(Math.abs(amount), currency);
  };

  const TabPanel = ({ children, value, index }) => (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const handleApplyFilters = async () => {
    setLoading(true);
    await loadTransactions(filters);
    setLoading(false);
  };

  const handleResetFilters = async () => {
    const defaults = getDefaultFilters();
    setFilters(defaults);
    setLoading(true);
    await loadTransactions(defaults);
    setLoading(false);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <BankIcon sx={{ mr: 2, color: 'primary.main' }} />
        Банкови операции
      </Typography>

        {loading && <LinearProgress sx={{ mb: 2 }} />}

        {/* Баланс по сметки */}
        {accountBalance && (
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    <WalletIcon sx={{ mr: 1 }} />
                    Основна сметка (BGN)
                  </Typography>
                  <Typography variant="h4" color="primary">
                    {formatCurrency(accountBalance.primary.balance)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {accountBalance.primary.bank}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {accountBalance.primary.accountNumber}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    <CardIcon sx={{ mr: 1 }} />
                    Валутна сметка (EUR)
                  </Typography>
                  <Typography variant="h4" color="secondary">
                    {formatCurrency(accountBalance.secondary.balance, 'EUR')}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {accountBalance.secondary.bank}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {accountBalance.secondary.accountNumber}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        {/* Финансов анализ */}
        {financialAnalysis && (
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item xs={12} md={3}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <IncomeIcon sx={{ fontSize: 40, color: 'success.main', mb: 1 }} />
                  <Typography variant="h6">Приходи</Typography>
                  <Typography variant="h5" color="success.main">
                    {formatCurrency(financialAnalysis.income)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <ExpenseIcon sx={{ fontSize: 40, color: 'error.main', mb: 1 }} />
                  <Typography variant="h6">Разходи</Typography>
                  <Typography variant="h5" color="error.main">
                    {formatCurrency(financialAnalysis.expenses)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <ReportIcon sx={{ fontSize: 40, color: 'primary.main', mb: 1 }} />
                  <Typography variant="h6">Печалба</Typography>
                  <Typography variant="h5" color={financialAnalysis.netProfit >= 0 ? 'success.main' : 'error.main'}>
                    {formatCurrency(financialAnalysis.netProfit)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h6">Рентабилност</Typography>
                  <Typography variant="h5" color={financialAnalysis.profitMargin >= 0 ? 'success.main' : 'error.main'}>
                    {Number(financialAnalysis.profitMargin || 0).toFixed(1)}%
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {financialAnalysis.transactionCount} транзакции
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        {/* Действия */}
        <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setOpenTransferDialog(true)}
          >
            Нов превод
          </Button>
          <Button
            variant="outlined"
            startIcon={<SyncIcon />}
            onClick={handleSyncTransactions}
            disabled={loading}
          >
            Синхронизация
          </Button>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
          >
            Експорт
          </Button>
        </Box>

        {/* Филтри */}
        <Paper sx={{ mb: 3, p: 2 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                label="От дата"
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
                fullWidth
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                label="До дата"
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                fullWidth
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Тип</InputLabel>
                <Select
                  value={filters.type}
                  label="Тип"
                  onChange={(e) => handleFilterChange('type', e.target.value)}
                >
                  <MenuItem value="">Всички</MenuItem>
                  <MenuItem value="income">Приходи</MenuItem>
                  <MenuItem value="expense">Разходи</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Статус</InputLabel>
                <Select
                  value={filters.status}
                  label="Статус"
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                >
                  <MenuItem value="">Всички</MenuItem>
                  <MenuItem value="completed">Завършени</MenuItem>
                  <MenuItem value="pending">Чакащи</MenuItem>
                  <MenuItem value="failed">Неуспешни</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button variant="contained" onClick={handleApplyFilters} disabled={loading}>
                  Приложи
                </Button>
                <Button variant="text" onClick={handleResetFilters} disabled={loading}>
                  Изчисти
                </Button>
              </Box>
            </Grid>
          </Grid>
        </Paper>

        {/* Табове */}
        <Paper sx={{ mb: 3 }}>
          <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
            <Tab label="Транзакции" />
            <Tab label="Свързани плащания" />
            <Tab label="Валутни курсове" />
          </Tabs>

          {/* Транзакции */}
          <TabPanel value={activeTab} index={0}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Дата</TableCell>
                    <TableCell>Описание</TableCell>
                    <TableCell>Тип</TableCell>
                    <TableCell align="right">Сума</TableCell>
                    <TableCell>Статус</TableCell>
                    <TableCell>Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {transactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell>
                        {new Date(transaction.date).toLocaleDateString('bg-BG')}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {transaction.description}
                        </Typography>
                        {transaction.customer && (
                          <Typography variant="caption" color="textSecondary">
                            {transaction.customer}
                          </Typography>
                        )}
                        {transaction.supplier && (
                          <Typography variant="caption" color="textSecondary">
                            {transaction.supplier}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          icon={transaction.type === 'income' ? <IncomeIcon /> : <ExpenseIcon />}
                          label={transaction.type === 'income' ? 'Приход' : 'Разход'}
                          color={transaction.type === 'income' ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography
                          color={transaction.type === 'income' ? 'success.main' : 'error.main'}
                          fontWeight="bold"
                        >
                          {transaction.type === 'income' ? '+' : '-'}
                          {formatCurrency(Math.abs(transaction.amount), transaction.currency)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={getStatusText(transaction.status)}
                          color={getStatusColor(transaction.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        <Tooltip title="Преглед">
                          <IconButton size="small">
                            <ViewIcon />
                          </IconButton>
                        </Tooltip>
                        {transaction.reference && (
                          <Tooltip title={`Свързана фактура: ${transaction.reference}`}>
                            <IconButton size="small" color="success">
                              <LinkIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Свързани плащания */}
          <TabPanel value={activeTab} index={1}>
            {matchedPayments && (
              <>
                <Alert severity="info" sx={{ mb: 2 }}>
                  Процент на свързване: {Number(matchedPayments.matchRate || 0).toFixed(1)}%
                </Alert>
                
                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <Typography variant="h6" gutterBottom color="success.main">
                      <LinkIcon sx={{ mr: 1 }} />
                      Свързани плащания ({matchedPayments.matched.length})
                    </Typography>
                    <List>
                      {matchedPayments.matched.map((item, index) => (
                        <ListItem key={index}>
                          <ListItemIcon>
                            <LinkIcon color="success" />
                          </ListItemIcon>
                          <ListItemText
                            primary={item.transaction.description}
                            secondary={`${formatCurrency(item.transaction.amount)} → ${item.invoiceNumber}`}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Grid>
                  
                  <Grid item xs={12} md={6}>
                    <Typography variant="h6" gutterBottom color="warning.main">
                      <UnlinkIcon sx={{ mr: 1 }} />
                      Несвързани плащания ({matchedPayments.unmatched.length})
                    </Typography>
                    <List>
                      {matchedPayments.unmatched.map((item, index) => (
                        <ListItem key={index}>
                          <ListItemIcon>
                            <UnlinkIcon color="warning" />
                          </ListItemIcon>
                          <ListItemText
                            primary={item.transaction.description}
                            secondary={formatCurrency(item.transaction.amount)}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Grid>
                </Grid>
              </>
            )}
          </TabPanel>

          {/* Валутни курсове */}
          <TabPanel value={activeTab} index={2}>
            {exchangeRates && (
              <>
                <Typography variant="h6" gutterBottom>
                  Валутни курсове към {exchangeRates.date}
                </Typography>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Източник: {exchangeRates.source || 'БНБ'}
                </Typography>
                
                <Grid container spacing={2}>
                  {Object.entries(exchangeRates.rates).map(([currency, rate]) => (
                    currency !== 'BGN' && (
                      <Grid item xs={12} sm={6} md={4} key={currency}>
                        <Card variant="outlined">
                          <CardContent sx={{ py: 1 }}>
                            <Typography variant="subtitle1">
                              1 BGN = {Number(rate || 0).toFixed(4)} {currency}
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                              1 {currency} = {Number((rate ? (1 / rate) : 0)).toFixed(4)} BGN
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    )
                  ))}
                </Grid>
              </>
            )}
          </TabPanel>
        </Paper>

        {/* Диалог за превод */}
        <Dialog open={openTransferDialog} onClose={() => setOpenTransferDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>
            <TransferIcon sx={{ mr: 1 }} />
            Създаване на банков превод
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Сума"
                  type="number"
                  value={transferData.amount}
                  onChange={(e) => setTransferData({ ...transferData, amount: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Валута</InputLabel>
                  <Select
                    value={transferData.currency}
                    onChange={(e) => setTransferData({ ...transferData, currency: e.target.value })}
                  >
                    <MenuItem value="BGN">BGN</MenuItem>
                    <MenuItem value="EUR">EUR</MenuItem>
                    <MenuItem value="USD">USD</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Получател"
                  value={transferData.recipient}
                  onChange={(e) => setTransferData({ ...transferData, recipient: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Описание"
                  multiline
                  rows={3}
                  value={transferData.description}
                  onChange={(e) => setTransferData({ ...transferData, description: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenTransferDialog(false)}>Отказ</Button>
            <Button onClick={handleCreateTransfer} variant="contained" disabled={loading}>
              Създай превод
            </Button>
          </DialogActions>
        </Dialog>
    </Box>
  );
};

export default BankingDashboard;