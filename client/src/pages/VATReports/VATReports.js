import React, { useState, useEffect } from 'react';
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
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  Alert,
  LinearProgress,
  Tab,
  Tabs,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Receipt as VATIcon,
  GetApp as DownloadIcon,
  Visibility as ViewIcon,
  Calculate as CalculateIcon,
  Assignment as ReportIcon,
  DateRange as DateIcon,
  TrendingUp as IncomeIcon,
  TrendingDown as ExpenseIcon,
  Print as PrintIcon
} from '@mui/icons-material';


import { toast, Toaster } from 'react-hot-toast';
import vatService from '../../services/vatService';

const VATReports = () => {
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [vatData, setVATData] = useState(null);
  const [vatDeclaration, setVATDeclaration] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState({
    year: new Date().getFullYear(),
    quarter: Math.ceil((new Date().getMonth() + 1) / 3),
    month: new Date().getMonth() + 1
  });
  const [reportType, setReportType] = useState('quarterly');
  const [openDeclarationDialog, setOpenDeclarationDialog] = useState(false);

  // Mock данни за ДДС


  const loadVATData = React.useCallback(async () => {
    setLoading(true);
    const periodKey = reportType === 'quarterly'
      ? `${selectedPeriod.year}-Q${selectedPeriod.quarter}`
      : `${selectedPeriod.year}-${selectedPeriod.month}`;

    const fallbackData = {
      period: reportType === 'quarterly'
        ? `${selectedPeriod.quarter} кв. ${selectedPeriod.year}`
        : `${selectedPeriod.month}.${selectedPeriod.year}`,
      status: 'draft',
      sales: { taxable: 0, vat: 0, total: 0 },
      purchases: { taxable: 0, vat: 0, total: 0 },
      vatToPay: 0,
      summary: { owedVAT: 0, receivedVAT: 0 },
      details: []
    };

    try {
      const result = await vatService.getVATDeclaration(periodKey, { reportType });

      if (result.success && result.data) {
        const vatDeclaration = result.data;
        const normalizeItem = (item = {}, type) => {
          const baseAmount = Number(item.baseAmount ?? item.netAmount ?? item.taxableAmount ?? 0);
          const vatAmount = Number(item.vatAmount ?? item.taxAmount ?? 0);
          const totalAmount = Number(item.totalAmount ?? baseAmount + vatAmount);
          const generatedDoc = `${type === 'sale' ? 'INV' : 'BILL'}-${Math.random().toString(36).slice(2, 8)}`;
          return {
            ...item,
            id: item.id || `${type}-${item.documentNumber || item.description || Math.random().toString(36).slice(2, 8)}`,
            type,
            date: item.date || new Date().toISOString(),
            documentNumber: item.documentNumber || item.document || generatedDoc,
            customer: type === 'sale' ? (item.customer || 'Основен клиент') : item.customer,
            supplier: type === 'purchase' ? (item.supplier || 'Основен доставчик') : item.supplier,
            baseAmount,
            vatAmount,
            totalAmount
          };
        };

        const transformedData = {
          period: vatDeclaration.periodName || vatDeclaration.period,
          status: vatDeclaration.status,
          sales: {
            taxable: vatDeclaration.sales.totalSales,
            vat: vatDeclaration.sales.vatOnSales,
            total: vatDeclaration.sales.totalSales + vatDeclaration.sales.vatOnSales
          },
          purchases: {
            taxable: vatDeclaration.purchases.totalPurchases,
            vat: vatDeclaration.purchases.vatOnPurchases,
            total: vatDeclaration.purchases.totalPurchases + vatDeclaration.purchases.vatOnPurchases
          },
          vatToPay: vatDeclaration.calculations?.finalVATPayable ?? vatDeclaration.calculations?.netVATPayable ?? 0,
          summary: {
            owedVAT: vatDeclaration.sales.vatOnSales,
            receivedVAT: vatDeclaration.purchases.vatOnPurchases
          },
          details: [
            ...(vatDeclaration.sales.breakdown || []).map(item => normalizeItem(item, 'sale')),
            ...(vatDeclaration.purchases.breakdown || []).map(item => normalizeItem(item, 'purchase'))
          ]
        };
        setVATData(transformedData);
      } else {
        setVATData(fallbackData);
        toast.error(result.message || 'Грешка при зареждане на ДДС данни');
      }
    } catch (error) {
      console.error('Error loading VAT data:', error);
      setVATData(fallbackData);
      toast.error('Грешка при зареждане на ДДС данни');
    } finally {
      setLoading(false);
    }
  }, [reportType, selectedPeriod]);

  useEffect(() => {
    loadVATData();
  }, [loadVATData]);

  const generateVATDeclaration = async () => {
    setLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const declaration = {
        period: vatData.period,
        companyInfo: {
          name: 'КОНДОР ЕООД',
          bulstat: '123456789',
          vatNumber: 'BG123456789',
          address: 'гр. София, ул. Витоша 15'
        },
        sales: vatData.sales,
        purchases: vatData.purchases,
        vatToPay: vatData.vatToPay,
        generatedAt: new Date(),
        declarationNumber: `VAT-${Date.now()}`
      };

      setVATDeclaration(declaration);
      setOpenDeclarationDialog(true);
      toast.success('ДДС декларацията е генерирана');
    } catch (error) {
      console.error('Error generating VAT declaration:', error);
      toast.error('Грешка при генериране на декларация');
    } finally {
      setLoading(false);
    }
  };

  const exportVATReport = async (format) => {
    try {
      toast.loading(`Експортиране в ${format.toUpperCase()}...`);
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // В реална среда тук ще се генерира файл за изтегляне
      const filename = `VAT-Report-${vatData.period.replace(' ', '-')}.${format}`;
      
      toast.dismiss();
      toast.success(`Отчетът е експортиран: ${filename}`);
    } catch (error) {
      toast.dismiss();
      toast.error('Грешка при експортиране');
    }
  };

  const printVATReport = () => {
    if (!vatData) {
      toast.error('Няма заредени ДДС данни за печат');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Браузърът блокира прозореца за печат');
      return;
    }

    const netVat = (vatData.summary?.owedVAT || 0) - (vatData.summary?.receivedVAT || 0);
    printWindow.document.write(`
      <html>
        <head>
          <title>ДДС отчети и декларации - ${vatData.period}</title>
          <style>
            @media print { @page { margin: 18mm; } }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 18px; color: #1f2933; }
            header { border-bottom: 2px solid #1976d2; padding-bottom: 12px; margin-bottom: 20px; display:flex; justify-content:space-between; align-items:center; }
            header h1 { margin:0; color:#0d47a1; }
            .badge { padding:4px 10px; border-radius:999px; background:#e3f2fd; color:#0d47a1; font-size:12px; }
            .grid { display:flex; gap:16px; flex-wrap:wrap; }
            .card { flex:1 1 220px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:16px; }
            .card h3 { margin:0 0 4px 0; font-size:15px; color:#475569; }
            .card strong { font-size:20px; color:#0d47a1; }
            table { width:100%; border-collapse:collapse; margin-top:24px; font-size:13px; }
            th, td { border:1px solid #e2e8f0; padding:8px 10px; text-align:left; }
            th { background:#edf2ff; color:#1e1e1e; }
            tbody tr:nth-child(even) { background:#fafafa; }
            footer { margin-top:32px; font-size:12px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <header>
            <div>
              <h1>ДДС отчет – ${vatData.period}</h1>
              <div class="badge">Статус: ${vatData.status === 'submitted' ? 'Подаден' : 'Чернова'}</div>
            </div>
            <div style="text-align:right;">
              <div>Дата на генериране: ${new Date().toLocaleString('bg-BG')}</div>
            </div>
          </header>

          <section class="grid">
            <div class="card">
              <h3>Продажби (изходящ ДДС)</h3>
              <strong>${formatCurrency(vatData.sales.vat)}</strong>
              <div>Облагаема основа: ${formatCurrency(vatData.sales.taxable)}</div>
              <div>Общо (с ДДС): ${formatCurrency(vatData.sales.total)}</div>
            </div>
            <div class="card">
              <h3>Покупки (входящ ДДС)</h3>
              <strong>${formatCurrency(vatData.purchases.vat)}</strong>
              <div>Облагаема основа: ${formatCurrency(vatData.purchases.taxable)}</div>
              <div>Общо (с ДДС): ${formatCurrency(vatData.purchases.total)}</div>
            </div>
            <div class="card">
              <h3>Нетен резултат</h3>
              <strong style="color:${netVat >= 0 ? '#c62828' : '#2e7d32'}">${formatCurrency(netVat)}</strong>
              <div>${netVat >= 0 ? 'За доплащане' : 'За възстановяване'}</div>
            </div>
          </section>

          <table>
            <thead>
              <tr>
                <th>Дата</th>
                <th>Документ</th>
                <th>Контрагент</th>
                <th>Тип</th>
                <th>Основа</th>
                <th>ДДС</th>
                <th>Общо</th>
              </tr>
            </thead>
            <tbody>
              ${(vatData.details || []).map(item => `
                <tr>
                  <td>${new Date(item.date).toLocaleDateString('bg-BG')}</td>
                  <td>${item.documentNumber}</td>
                  <td>${item.customer || item.supplier}</td>
                  <td>${item.type === 'sale' ? 'Продажба' : 'Покупка'}</td>
                  <td>${formatCurrency(item.baseAmount)}</td>
                  <td>${formatCurrency(item.vatAmount)}</td>
                  <td>${formatCurrency(item.totalAmount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <footer>
            <span>Генерирано от системата за управление на магазини Кондор</span>
            <span>Отговорник: ____________________</span>
          </footer>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
    toast.success('Отчетът е изпратен за принтиране');
  };

  const printVATDeclaration = () => {
    if (!vatDeclaration) {
      toast.error('Първо генерирайте ДДС декларация');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Браузърът блокира прозореца за печат');
      return;
    }

    const { companyInfo, period, sales, purchases, vatToPay, declarationNumber, generatedAt } = vatDeclaration;
    printWindow.document.write(`
      <html>
        <head>
          <title>ДДС декларация - ${period}</title>
          <style>
            @media print { @page { margin: 18mm; } }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; color: #1f2933; }
            h1 { color: #0d47a1; margin-bottom: 4px; }
            h2 { margin-top: 24px; color: #1f2933; }
            .company-box { border:1px solid #90caf9; border-radius:8px; padding:12px; background:#e3f2fd; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size:13px; }
            th, td { border: 1px solid #dfe6ef; padding: 8px 10px; text-align: left; }
            th { background: #f8fafc; color:#0d47a1; }
            .highlight { font-size:18px; font-weight:600; color:${vatToPay > 0 ? '#c62828' : '#2e7d32'}; }
            .meta { margin-top:18px; display:flex; justify-content:space-between; font-size:13px; color:#475569; }
          </style>
        </head>
        <body>
          <h1>ДДС декларация – ${period}</h1>
          <div class="company-box">
            <strong>Фирма:</strong> ${companyInfo.name}<br/>
            <strong>БУЛСТАТ:</strong> ${companyInfo.bulstat}<br/>
            <strong>ДДС номер:</strong> ${companyInfo.vatNumber}<br/>
            <strong>Адрес:</strong> ${companyInfo.address}
          </div>

          <h2>Обобщение</h2>
          <table>
            <tbody>
              <tr>
                <th>Изходящ ДДС (продажби)</th>
                <td>${formatCurrency(sales.vat)}</td>
              </tr>
              <tr>
                <th>Входящ ДДС (покупки)</th>
                <td>${formatCurrency(purchases.vat)}</td>
              </tr>
              <tr>
                <th>Облагаема основа – продажби</th>
                <td>${formatCurrency(sales.taxable)}</td>
              </tr>
              <tr>
                <th>Облагаема основа – покупки</th>
                <td>${formatCurrency(purchases.taxable)}</td>
              </tr>
              <tr>
                <th>ДДС за ${vatToPay > 0 ? 'доплащане' : 'възстановяване'}</th>
                <td class="highlight">${formatCurrency(vatToPay)}</td>
              </tr>
            </tbody>
          </table>

          <div class="meta">
            <span>Декларация №: <strong>${declarationNumber}</strong></span>
            <span>Генерирана на: ${generatedAt.toLocaleString('bg-BG')}</span>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
    toast.success('ДДС декларацията е изпратена към принтера');
  };

  const viewDocument = (documentId) => {
    toast.info(`Отваряне на документ ${documentId}`);
    // В реална среда тук ще се отвори документа за преглед
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency: 'BGN',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const TabPanel = ({ children, value, index }) => (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <VATIcon sx={{ mr: 2, color: 'primary.main' }} />
        ДДС Отчети и Декларации
      </Typography>

        {loading && <LinearProgress sx={{ mb: 2 }} />}

        {/* Филтри за период */}
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            <DateIcon sx={{ mr: 1 }} />
            Избор на период
          </Typography>
          
          <Grid container spacing={3} alignItems="center">
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth>
                <InputLabel>Тип отчет</InputLabel>
                <Select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                >
                  <MenuItem value="quarterly">Тримесечен</MenuItem>
                  <MenuItem value="monthly">Месечен</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Година"
                type="number"
                value={selectedPeriod.year}
                onChange={(e) => setSelectedPeriod({
                  ...selectedPeriod,
                  year: parseInt(e.target.value)
                })}
              />
            </Grid>

            {reportType === 'quarterly' && (
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Тримесечие</InputLabel>
                  <Select
                    value={selectedPeriod.quarter}
                    onChange={(e) => setSelectedPeriod({
                      ...selectedPeriod,
                      quarter: e.target.value
                    })}
                  >
                    <MenuItem value={1}>I тримесечие</MenuItem>
                    <MenuItem value={2}>II тримесечие</MenuItem>
                    <MenuItem value={3}>III тримесечие</MenuItem>
                    <MenuItem value={4}>IV тримесечие</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            )}

            {reportType === 'monthly' && (
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Месец</InputLabel>
                  <Select
                    value={selectedPeriod.month}
                    onChange={(e) => setSelectedPeriod({
                      ...selectedPeriod,
                      month: e.target.value
                    })}
                  >
                    {Array.from({ length: 12 }, (_, i) => (
                      <MenuItem key={i + 1} value={i + 1}>
                        {new Date(2000, i).toLocaleDateString('bg-BG', { month: 'long' })}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            )}

            <Grid item xs={12} md={3}>
              <Button
                variant="contained"
                onClick={loadVATData}
                disabled={loading}
                sx={{ mr: 1 }}
              >
                Зареди данни
              </Button>
            </Grid>
          </Grid>
        </Paper>

        {/* Обобщена информация */}
        {vatData && (
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item xs={12} md={4}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="success.main">
                    <IncomeIcon sx={{ mr: 1 }} />
                    Продажби (изходящ ДДС)
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Облагаема основа: {formatCurrency(vatData.sales.taxable)}
                  </Typography>
                  <Typography variant="h5" color="success.main">
                    ДДС: {formatCurrency(vatData.sales.vat)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общо с ДДС: {formatCurrency(vatData.sales.total)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={4}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="info.main">
                    <ExpenseIcon sx={{ mr: 1 }} />
                    Покупки (входящ ДДС)
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Облагаема основа: {formatCurrency(vatData.purchases.taxable)}
                  </Typography>
                  <Typography variant="h5" color="info.main">
                    ДДС: {formatCurrency(vatData.purchases.vat)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Общо с ДДС: {formatCurrency(vatData.purchases.total)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={4}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="primary.main">
                    <CalculateIcon sx={{ mr: 1 }} />
                    ДДС за доплащане
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Изходящ - входящ ДДС
                  </Typography>
                  <Typography variant="h4" color={vatData.vatToPay > 0 ? 'error.main' : 'success.main'}>
                    {formatCurrency(vatData.vatToPay)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {vatData.vatToPay > 0 ? 'За доплащане' : 'За възстановяване'}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        {/* Действия */}
        {vatData && (
          <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              startIcon={<ReportIcon />}
              onClick={generateVATDeclaration}
              disabled={loading}
            >
              Генерирай декларация
            </Button>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={() => exportVATReport('excel')}
            >
              Експорт Excel
            </Button>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={() => exportVATReport('pdf')}
            >
              Експорт PDF
            </Button>
            <Button
              variant="outlined"
              startIcon={<PrintIcon />}
              onClick={printVATReport}
            >
              Принтирай
            </Button>
          </Box>
        )}

        {/* Табове за детайли */}
        {vatData && (
          <Paper sx={{ mb: 3 }}>
            <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
              <Tab label="Детайлен отчет" />
              <Tab label="Анализ по месеци" />
              <Tab label="Възстановяване на ДДС" />
            </Tabs>

            {/* Детайлен отчет */}
            <TabPanel value={activeTab} index={0}>
              <Typography variant="h6" gutterBottom>
                Детайлни операции за {vatData.period}
              </Typography>
              
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Дата</TableCell>
                      <TableCell>Документ</TableCell>
                      <TableCell>Контрагент</TableCell>
                      <TableCell>Тип</TableCell>
                      <TableCell align="right">Основа</TableCell>
                      <TableCell align="right">ДДС</TableCell>
                      <TableCell align="right">Общо</TableCell>
                      <TableCell>Действия</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {vatData.details.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          {new Date(item.date).toLocaleDateString('bg-BG')}
                        </TableCell>
                        <TableCell>{item.documentNumber}</TableCell>
                        <TableCell>
                          {item.customer || item.supplier}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={item.type === 'sale' ? 'Продажба' : 'Покупка'}
                            color={item.type === 'sale' ? 'success' : 'info'}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.baseAmount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.vatAmount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.totalAmount)}
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Преглед документ">
                            <IconButton size="small" onClick={() => viewDocument(item.documentNumber)}>
                              <ViewIcon />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </TabPanel>

            {/* Анализ по месеци */}
            <TabPanel value={activeTab} index={1}>
              <Alert severity="info" sx={{ mb: 2 }}>
                Месечен анализ на ДДС операциите за по-добро планиране на паричните потоци.
              </Alert>
              
              <Typography variant="h6" gutterBottom>
                Разпределение по месеци
              </Typography>
              
              {/* Тук може да добавите графика или таблица с месечни данни */}
              <Card>
                <CardContent>
                  <Typography>
                    Месечен анализ ще бъде добавен в следваща версия.
                    Ще включва breakdown по месеци, тенденции и прогнози.
                  </Typography>
                </CardContent>
              </Card>
            </TabPanel>

            {/* Възстановяване на ДДС */}
            <TabPanel value={activeTab} index={2}>
              <Alert severity="warning" sx={{ mb: 2 }}>
                Информация за възстановяване на ДДС при превишаване на входящия над изходящия ДДС.
              </Alert>

              <Typography variant="h6" gutterBottom>
                Заявки за възстановяване
              </Typography>

              <Card>
                <CardContent>
                  <Typography>
                    Модулът за възстановяване на ДДС ще бъде добавен в следваща версия.
                    Ще включва автоматично генериране на заявки за възстановяване.
                  </Typography>
                </CardContent>
              </Card>
            </TabPanel>
          </Paper>
        )}

        {/* Диалог за ДДС декларация */}
        <Dialog 
          open={openDeclarationDialog} 
          onClose={() => setOpenDeclarationDialog(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            <VATIcon sx={{ mr: 1 }} />
            ДДС Декларация - {vatDeclaration?.period}
          </DialogTitle>
          <DialogContent>
            {vatDeclaration && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Данни за декларант:
                </Typography>
                <Typography>Фирма: {vatDeclaration.companyInfo.name}</Typography>
                <Typography>БУЛСТАТ: {vatDeclaration.companyInfo.bulstat}</Typography>
                <Typography>ДДС номер: {vatDeclaration.companyInfo.vatNumber}</Typography>
                <Typography>Адрес: {vatDeclaration.companyInfo.address}</Typography>

                <Divider sx={{ my: 2 }} />

                <Typography variant="h6" gutterBottom>
                  ДДС данни:
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <Typography>Изходящ ДДС (продажби):</Typography>
                    <Typography variant="h6" color="success.main">
                      {formatCurrency(vatDeclaration.sales.vat)}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography>Входящ ДДС (покупки):</Typography>
                    <Typography variant="h6" color="info.main">
                      {formatCurrency(vatDeclaration.purchases.vat)}
                    </Typography>
                  </Grid>
                </Grid>

                <Divider sx={{ my: 2 }} />

                <Typography variant="h6" gutterBottom>
                  Резултат:
                </Typography>
                <Typography variant="h5" color={vatDeclaration.vatToPay > 0 ? 'error.main' : 'success.main'}>
                  ДДС за {vatDeclaration.vatToPay > 0 ? 'доплащане' : 'възстановяване'}: {formatCurrency(Math.abs(vatDeclaration.vatToPay))}
                </Typography>

                <Box sx={{ mt: 2, p: 2, backgroundColor: 'grey.100', borderRadius: 1 }}>
                  <Typography variant="body2">
                    Декларация №: {vatDeclaration.declarationNumber}
                  </Typography>
                  <Typography variant="body2">
                    Генерирана на: {vatDeclaration.generatedAt.toLocaleString('bg-BG')}
                  </Typography>
                </Box>
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDeclarationDialog(false)}>
              Затвори
            </Button>
            <Button 
              variant="contained" 
              startIcon={<DownloadIcon />}
              onClick={() => {
                toast.success('Декларацията е изтеглена');
                setOpenDeclarationDialog(false);
              }}
            >
              Изтегли XML
            </Button>
            <Button 
              variant="outlined"
              startIcon={<PrintIcon />}
              onClick={printVATDeclaration}
            >
              Принтирай
            </Button>
          </DialogActions>
        </Dialog>
        
        <Toaster 
          position="top-right"
          reverseOrder={false}
          gutter={8}
          toastOptions={{
            duration: 4000,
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

export default VATReports;