// VAT Service - Управление на ДДС отчети и декларации

import API from './api';

class VATService {
  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    this.vatRate = 0.20; // 20% ДДС за България
    
    // Mock VAT data
    this.mockVATData = {
      // Период януари-март 2024
      '2024-Q1': {
        period: '2024-Q1',
        periodName: 'Q1 2024 (Януари-Март)',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-03-31'),
        status: 'submitted', // draft, calculated, submitted
        submittedDate: new Date('2024-04-15'),
        
        // Продажби (изходящи операции)
        sales: {
          totalSales: 125000.00,
          vatOnSales: 25000.00,
          salesExempt: 2000.00, // Освободени от ДДС продажби
          salesZeroRate: 0.00, // Продажби с 0% ДДС
          
          breakdown: [
            { description: 'LED лампи', netAmount: 45000, vatAmount: 9000 },
            { description: 'Луксозни лустри', netAmount: 38000, vatAmount: 7600 },
            { description: 'Осветление за офиси', netAmount: 25000, vatAmount: 5000 },
            { description: 'Декоративно осветление', netAmount: 17000, vatAmount: 3400 }
          ]
        },
        
        // Покупки (входящи операции)  
        purchases: {
          totalPurchases: 75000.00,
          vatOnPurchases: 15000.00,
          purchasesNonDeductible: 1500.00, // Невъзстановим ДДС
          
          breakdown: [
            { description: 'Суровини и материали', netAmount: 35000, vatAmount: 7000 },
            { description: 'Готови продукти', netAmount: 28000, vatAmount: 5600 },
            { description: 'Услуги', netAmount: 8000, vatAmount: 1600 },
            { description: 'Оборудване', netAmount: 4000, vatAmount: 800 }
          ]
        },
        
        // Изчисления
        calculations: {
          vatToPaySales: 25000.00,       // ДДС върху продажби
          vatToRecoverPurchases: 15000.00, // ДДС върху покупки
          netVATPayable: 10000.00,       // Чист ДДС за доплащане
          previousPeriodCarryover: 0.00, // Пренос от предишен период
          finalVATPayable: 10000.00      // Окончателен ДДС за плащане
        }
      },
      
      // Период април-юни 2024
      '2024-Q2': {
        period: '2024-Q2',
        periodName: 'Q2 2024 (Април-Юни)',
        startDate: new Date('2024-04-01'),
        endDate: new Date('2024-06-30'),
        status: 'calculated',
        
        sales: {
          totalSales: 142000.00,
          vatOnSales: 28400.00,
          salesExempt: 1800.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'LED лампи', netAmount: 52000, vatAmount: 10400 },
            { description: 'Луксозни лустри', netAmount: 41000, vatAmount: 8200 },
            { description: 'Осветление за офиси', netAmount: 28000, vatAmount: 5600 },
            { description: 'Декоративно осветление', netAmount: 21000, vatAmount: 4200 }
          ]
        },
        
        purchases: {
          totalPurchases: 85000.00,
          vatOnPurchases: 17000.00,
          purchasesNonDeductible: 1200.00,
          
          breakdown: [
            { description: 'Суровини и материали', netAmount: 38000, vatAmount: 7600 },
            { description: 'Готови продукти', netAmount: 32000, vatAmount: 6400 },
            { description: 'Услуги', netAmount: 10000, vatAmount: 2000 },
            { description: 'Оборудване', netAmount: 5000, vatAmount: 1000 }
          ]
        },
        
        calculations: {
          vatToPaySales: 28400.00,
          vatToRecoverPurchases: 17000.00,
          netVATPayable: 11400.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 11400.00
        }
      },
      
      // Текущ период (юли-септември 2024)
      '2024-Q3': {
        period: '2024-Q3',
        periodName: 'Q3 2024 (Юли-Септември)',
        startDate: new Date('2024-07-01'),
        endDate: new Date('2024-09-30'),
        status: 'draft',
        
        sales: {
          totalSales: 98500.00,
          vatOnSales: 19700.00,
          salesExempt: 1200.00,
          salesZeroRate: 500.00,
          
          breakdown: [
            { description: 'LED лампи', netAmount: 38000, vatAmount: 7600 },
            { description: 'Луксозни лустри', netAmount: 29000, vatAmount: 5800 },
            { description: 'Осветление за офиси', netAmount: 20000, vatAmount: 4000 },
            { description: 'Декоративно осветление', netAmount: 11500, vatAmount: 2300 }
          ]
        },
        
        purchases: {
          totalPurchases: 62000.00,
          vatOnPurchases: 12400.00,
          purchasesNonDeductible: 800.00,
          
          breakdown: [
            { description: 'Суровини и материали', netAmount: 28000, vatAmount: 5600 },
            { description: 'Готови продукти', netAmount: 23000, vatAmount: 4600 },
            { description: 'Услуги', netAmount: 7000, vatAmount: 1400 },
            { description: 'Оборудване', netAmount: 4000, vatAmount: 800 }
          ]
        },
        
        calculations: {
          vatToPaySales: 19700.00,
          vatToRecoverPurchases: 12400.00,
          netVATPayable: 7300.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 7300.00
        }
      },

      // Период октомври-декември 2024
      '2024-Q4': {
        period: '2024-Q4',
        periodName: 'Q4 2024 (Октомври-Декември)',
        startDate: new Date('2024-10-01'),
        endDate: new Date('2024-12-31'),
        status: 'submitted',
        submittedDate: new Date('2025-01-15'),
        
        sales: {
          totalSales: 165000.00,
          vatOnSales: 33000.00,
          salesExempt: 3500.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'Коледна украса', netAmount: 58000, vatAmount: 11600 },
            { description: 'Външно осветление', netAmount: 47000, vatAmount: 9400 },
            { description: 'Smart осветление', netAmount: 35000, vatAmount: 7000 },
            { description: 'Индустриални лампи', netAmount: 25000, vatAmount: 5000 }
          ]
        },
        
        purchases: {
          totalPurchases: 98000.00,
          vatOnPurchases: 19600.00,
          purchasesNonDeductible: 2000.00,
          
          breakdown: [
            { description: 'Електронни компоненти', netAmount: 45000, vatAmount: 9000 },
            { description: 'Опаковки и материали', netAmount: 28000, vatAmount: 5600 },
            { description: 'Транспортни услуги', netAmount: 15000, vatAmount: 3000 },
            { description: 'Маркетингови услуги', netAmount: 10000, vatAmount: 2000 }
          ]
        },
        
        calculations: {
          vatToPaySales: 33000.00,
          vatToRecoverPurchases: 19600.00,
          netVATPayable: 13400.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 13400.00
        }
      },

      // Период януари-март 2025
      '2025-Q1': {
        period: '2025-Q1',
        periodName: 'Q1 2025 (Януари-Март)',
        startDate: new Date('2025-01-01'),
        endDate: new Date('2025-03-31'),
        status: 'draft',
        submittedDate: null,
        
        sales: {
          totalSales: 142000.00,
          vatOnSales: 28400.00,
          salesExempt: 2800.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'LED панели', netAmount: 52000, vatAmount: 10400 },
            { description: 'Модерни лустри', netAmount: 41000, vatAmount: 8200 },
            { description: 'Офис осветление', netAmount: 29000, vatAmount: 5800 },
            { description: 'Декоративни лампи', netAmount: 20000, vatAmount: 4000 }
          ]
        },
        
        purchases: {
          totalPurchases: 85000.00,
          vatOnPurchases: 17000.00,
          purchasesNonDeductible: 1700.00,
          
          breakdown: [
            { description: 'Диоди и чипове', netAmount: 40000, vatAmount: 8000 },
            { description: 'Метални части', netAmount: 25000, vatAmount: 5000 },
            { description: 'Консултантски услуги', netAmount: 12000, vatAmount: 2400 },
            { description: 'Софтуер и лицензи', netAmount: 8000, vatAmount: 1600 }
          ]
        },
        
        calculations: {
          vatToPaySales: 28400.00,
          vatToRecoverPurchases: 17000.00,
          netVATPayable: 11400.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 11400.00
        }
      },
      
      // Период април-юни 2025
      '2025-Q2': {
        period: '2025-Q2',
        periodName: 'Q2 2025 (Април-Юни)',
        startDate: new Date('2025-04-01'),
        endDate: new Date('2025-06-30'),
        status: 'draft',
        
        sales: {
          totalSales: 89000.00,
          vatOnSales: 17800.00,
          salesExempt: 1200.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'LED панели', netAmount: 35000, vatAmount: 7000 },
            { description: 'Смарт осветление', netAmount: 28000, vatAmount: 5600 },
            { description: 'Външно осветление', netAmount: 26000, vatAmount: 5200 }
          ]
        },
        
        purchases: {
          totalPurchases: 45000.00,
          vatOnPurchases: 9000.00,
          purchasesExempt: 800.00,
          
          breakdown: [
            { description: 'LED чипове', netAmount: 25000, vatAmount: 5000 },
            { description: 'Алуминиеви профили', netAmount: 20000, vatAmount: 4000 }
          ]
        },
        
        calculations: {
          vatToPaySales: 17800.00,
          vatToRecoverPurchases: 9000.00,
          netVATPayable: 8800.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 8800.00
        }
      },
      
      // Период юли-септември 2025
      '2025-Q3': {
        period: '2025-Q3',
        periodName: 'Q3 2025 (Юли-Септември)',
        startDate: new Date('2025-07-01'),
        endDate: new Date('2025-09-30'),
        status: 'calculated',
        
        sales: {
          totalSales: 112000.00,
          vatOnSales: 22400.00,
          salesExempt: 1800.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'Лятно промо LED', netAmount: 48000, vatAmount: 9600 },
            { description: 'Градински осветители', netAmount: 35000, vatAmount: 7000 },
            { description: 'Соларни лампи', netAmount: 29000, vatAmount: 5800 }
          ]
        },
        
        purchases: {
          totalPurchases: 58000.00,
          vatOnPurchases: 11600.00,
          purchasesExempt: 900.00,
          
          breakdown: [
            { description: 'Соларни батерии', netAmount: 32000, vatAmount: 6400 },
            { description: 'Водоустойчиви корпуси', netAmount: 26000, vatAmount: 5200 }
          ]
        },
        
        calculations: {
          vatToPaySales: 22400.00,
          vatToRecoverPurchases: 11600.00,
          netVATPayable: 10800.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 10800.00
        }
      },
      
      // Период октомври-декември 2025
      '2025-Q4': {
        period: '2025-Q4',
        periodName: 'Q4 2025 (Октомври-Декември)',
        startDate: new Date('2025-10-01'),
        endDate: new Date('2025-12-31'),
        status: 'draft',
        submittedDate: null,
        
        sales: {
          totalSales: 156000.00,
          vatOnSales: 31200.00,
          salesExempt: 2400.00,
          salesZeroRate: 0.00,
          
          breakdown: [
            { description: 'Коледна декорация LED', netAmount: 58000, vatAmount: 11600 },
            { description: 'Офис осветление', netAmount: 42000, vatAmount: 8400 },
            { description: 'Луксозни лустри', netAmount: 36000, vatAmount: 7200 },
            { description: 'Зимни промоции', netAmount: 20000, vatAmount: 4000 }
          ]
        },
        
        purchases: {
          totalPurchases: 78000.00,
          vatOnPurchases: 15600.00,
          purchasesExempt: 1200.00,
          
          breakdown: [
            { description: 'Коледни LED ленти', netAmount: 35000, vatAmount: 7000 },
            { description: 'Кристални елементи', netAmount: 25000, vatAmount: 5000 },
            { description: 'Трансформатори', netAmount: 18000, vatAmount: 3600 }
          ]
        },
        
        calculations: {
          vatToPaySales: 31200.00,
          vatToRecoverPurchases: 15600.00,
          netVATPayable: 15600.00,
          previousPeriodCarryover: 0.00,
          finalVATPayable: 15600.00
        }
      }
    };
    
    // Mock VAT rates history
    this.vatRatesHistory = [
      {
        effectiveFrom: new Date('2007-01-01'),
        effectiveTo: null, // current
        standardRate: 20,
        reducedRates: [
          { category: 'Books', rate: 9 },
          { category: 'Medicines', rate: 9 },
          { category: 'Accommodation', rate: 9 }
        ]
      }
    ];
  }

  formatDate(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      return null;
    }
    return date.toISOString().split('T')[0];
  }

  getPeriodRange(periodKey, reportType = 'quarterly') {
    if (!periodKey) {
      return null;
    }

    if (periodKey.includes('Q')) {
      const [yearStr, quarterStr] = periodKey.split('-Q');
      const year = Number(yearStr);
      const quarter = Number(quarterStr);
      if (!year || !quarter) {
        return null;
      }
      const startMonth = (quarter - 1) * 3;
      const startDate = new Date(year, startMonth, 1);
      const endDate = new Date(year, startMonth + 3, 0);
      return {
        startDate: this.formatDate(startDate),
        endDate: this.formatDate(endDate),
        midpointDate: this.formatDate(new Date((startDate.getTime() + endDate.getTime()) / 2)),
        reportType
      };
    }

    const [yearStr, monthStr] = periodKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) {
      return null;
    }
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    return {
      startDate: this.formatDate(startDate),
      endDate: this.formatDate(endDate),
      midpointDate: this.formatDate(new Date((startDate.getTime() + endDate.getTime()) / 2)),
      reportType
    };
  }

  async fetchVATFromServer(periodKey, reportType = 'quarterly') {
    const range = this.getPeriodRange(periodKey, reportType);
    if (!range?.startDate || !range.endDate) {
      return null;
    }

    const response = await API.get('/api/v1/banking/tax-report', {
      params: {
        startDate: range.startDate,
        endDate: range.endDate,
        reportType: 'vat'
      }
    });

    if (!response.data?.success || !response.data.data) {
      return null;
    }

    return this.transformApiVatResponse(response.data.data, range);
  }

  transformApiVatResponse(report, range) {
    if (!report) {
      return null;
    }

    const breakdown = Array.isArray(report.breakdown) ? report.breakdown : [];
    const findRow = (keyword) => breakdown.find((item = {}) =>
      (item.category || '').toLowerCase().includes(keyword)
    );

    const salesRow = findRow('продаж');
    const purchaseRow = findRow('закуп') || findRow('покуп');

    const salesNet = Number(salesRow?.taxableAmount ?? report.taxableIncome ?? report.taxableAmount ?? 0);
    const salesVat = Number(salesRow?.vatAmount ?? report.vatAmount ?? 0);
    const purchasesNet = Number(
      purchaseRow ? Math.abs(purchaseRow.taxableAmount ?? 0) : Math.abs(report.taxableExpenses ?? 0)
    );
    const purchasesVat = Number(
      purchaseRow ? Math.abs(purchaseRow.vatAmount ?? 0) : Math.abs(report.vatOnExpenses ?? 0)
    );

    const periodLabel = report.period || `${range.startDate} - ${range.endDate}`;

    const finalVAT = Number((salesVat - purchasesVat).toFixed(2));

    return {
      period: periodLabel,
      periodName: periodLabel,
      status: 'calculated',
      sales: {
        totalSales: salesNet,
        vatOnSales: salesVat,
        breakdown: (salesNet || salesVat)
          ? [this.buildBreakdownEntry(salesRow?.category || 'Продажби', salesNet, salesVat, 'sale', range)]
          : []
      },
      purchases: {
        totalPurchases: purchasesNet,
        vatOnPurchases: purchasesVat,
        breakdown: (purchasesNet || purchasesVat)
          ? [this.buildBreakdownEntry(purchaseRow?.category || 'Покупки', purchasesNet, purchasesVat, 'purchase', range)]
          : []
      },
      calculations: {
        vatToPaySales: salesVat,
        vatToRecoverPurchases: purchasesVat,
        netVATPayable: finalVAT,
        previousPeriodCarryover: 0,
        finalVATPayable: finalVAT
      }
    };
  }

  buildBreakdownEntry(category, netAmount, vatAmount, type, range) {
    const date = range?.midpointDate || range?.startDate || this.formatDate(new Date());
    const sanitizedCategory = category || (type === 'sale' ? 'Продажби' : 'Покупки');
    return {
      id: `${type}-${sanitizedCategory}-${date}`.replace(/\s+/g, '-'),
      description: sanitizedCategory,
      netAmount: Number(netAmount || 0),
      vatAmount: Number(vatAmount || 0),
      baseAmount: Number(netAmount || 0),
      totalAmount: Number(netAmount || 0) + Number(vatAmount || 0),
      documentNumber: `${type === 'sale' ? 'INV' : 'BILL'}-${date?.replace?.(/-/g, '') || ''}`,
      date,
      customer: type === 'sale' ? 'Основни клиенти' : undefined,
      supplier: type === 'purchase' ? 'Основни доставчици' : undefined,
      type
    };
  }

  // Get VAT declarations for a specific period
  async getVATDeclaration(period, options = {}) {
    const { reportType = 'quarterly' } = options;
    try {
      const apiDeclaration = await this.fetchVATFromServer(period, reportType);
      if (apiDeclaration) {
        return {
          success: true,
          data: apiDeclaration
        };
      }

      const declaration = this.mockVATData[period];
      
      if (!declaration) {
        return {
          success: false,
          message: 'Декларацията за този период не е намерена'
        };
      }

      return {
        success: true,
        data: declaration
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при зареждане на ДДС декларация',
        error: error.message
      };
    }
  }

  // Get all VAT declarations
  async getVATDeclarations() {
    try {
      const declarations = Object.values(this.mockVATData)
        .sort((a, b) => new Date(b.endDate) - new Date(a.endDate));

      return {
        success: true,
        data: declarations
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при зареждане на ДДС декларации',
        error: error.message
      };
    }
  }

  // Calculate VAT for a period
  async calculateVAT(period, salesData, purchasesData) {
    try {
      const calculations = {
        vatToPaySales: salesData.reduce((sum, item) => sum + (item.netAmount * this.vatRate), 0),
        vatToRecoverPurchases: purchasesData.reduce((sum, item) => sum + (item.netAmount * this.vatRate), 0),
        netVATPayable: 0,
        previousPeriodCarryover: 0,
        finalVATPayable: 0
      };

      calculations.netVATPayable = calculations.vatToPaySales - calculations.vatToRecoverPurchases;
      calculations.finalVATPayable = calculations.netVATPayable + calculations.previousPeriodCarryover;

      return {
        success: true,
        data: calculations
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при изчисляване на ДДС',
        error: error.message
      };
    }
  }

  // Submit VAT declaration
  async submitVATDeclaration(period) {
    try {
      if (!this.mockVATData[period]) {
        return {
          success: false,
          message: 'Декларацията не е намерена'
        };
      }

      // Simulate submission
      this.mockVATData[period].status = 'submitted';
      this.mockVATData[period].submittedDate = new Date();

      return {
        success: true,
        message: 'ДДС декларацията е подадена успешно',
        data: {
          period,
          submittedDate: this.mockVATData[period].submittedDate,
          referenceNumber: `VAT-${period}-${Date.now()}`
        }
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при подаване на ДДС декларация',
        error: error.message
      };
    }
  }

  // Generate VAT report
  async generateVATReport(period, format = 'pdf') {
    try {
      const declaration = this.mockVATData[period];
      
      if (!declaration) {
        return {
          success: false,
          message: 'Декларацията не е намерена'
        };
      }

      // Simulate report generation
      const reportData = {
        period,
        format,
        generatedDate: new Date(),
        fileName: `VAT-Report-${period}.${format}`,
        size: Math.floor(Math.random() * 500 + 100), // KB
        downloadUrl: `/api/reports/vat/${period}.${format}`
      };

      return {
        success: true,
        message: `${format.toUpperCase()} отчетът е генериран успешно`,
        data: reportData
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при генериране на отчет',
        error: error.message
      };
    }
  }

  // Get VAT analysis
  async getVATAnalysis(startPeriod, endPeriod) {
    try {
      const periods = Object.keys(this.mockVATData)
        .filter(period => period >= startPeriod && period <= endPeriod)
        .sort();

      if (periods.length === 0) {
        return {
          success: false,
          message: 'Няма данни за избрания период'
        };
      }

      let totalSales = 0;
      let totalVATPayable = 0;
      let totalPurchases = 0;
      let totalVATRecoverable = 0;
      let totalNetVAT = 0;

      const periodDetails = [];

      periods.forEach(period => {
        const data = this.mockVATData[period];
        totalSales += data.sales.totalSales;
        totalVATPayable += data.calculations.vatToPaySales;
        totalPurchases += data.purchases.totalPurchases;
        totalVATRecoverable += data.calculations.vatToRecoverPurchases;
        totalNetVAT += data.calculations.finalVATPayable;

        periodDetails.push({
          period: data.periodName,
          sales: data.sales.totalSales,
          purchases: data.purchases.totalPurchases,
          vatPayable: data.calculations.finalVATPayable,
          status: data.status
        });
      });

      const analysis = {
        summary: {
          totalSales,
          totalPurchases,
          totalVATPayable,
          totalVATRecoverable,
          totalNetVAT,
          averageVATRate: Number(totalSales) > 0 ? Number(((Number(totalVATPayable) || 0) / Number(totalSales) * 100).toFixed(2)) : 0,
          periodsCount: periods.length
        },
        periodDetails,
        trends: {
          salesTrend: this.calculateTrend(periodDetails.map(p => p.sales)),
          vatTrend: this.calculateTrend(periodDetails.map(p => p.vatPayable))
        }
      };

      return {
        success: true,
        data: analysis
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при анализ на ДДС данни',
        error: error.message
      };
    }
  }

  // Helper function to calculate trend
  calculateTrend(values) {
    if (values.length < 2) return 'stable';
    
    const firstHalf = values.slice(0, Math.floor(values.length / 2));
    const secondHalf = values.slice(Math.floor(values.length / 2));
    
    const firstAvg = firstHalf.reduce((sum, val) => sum + val, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, val) => sum + val, 0) / secondHalf.length;
    
    const changePercent = ((secondAvg - firstAvg) / firstAvg) * 100;
    
    if (changePercent > 10) return 'increasing';
    if (changePercent < -10) return 'decreasing';
    return 'stable';
  }

  // Get current VAT rate
  getCurrentVATRate() {
    return {
      success: true,
      data: {
        standardRate: this.vatRate * 100,
        effectiveDate: new Date('2007-01-01')
      }
    };
  }

  // Validate VAT number (Bulgarian format)
  validateVATNumber(vatNumber) {
    // Bulgarian VAT number format: BG + 9 or 10 digits
    const cleanNumber = vatNumber.replace(/\s/g, '');
    const bgVatRegex = /^BG\d{9,10}$/;
    
    return {
      success: true,
      data: {
        isValid: bgVatRegex.test(cleanNumber),
        format: 'BG + 9-10 digits',
        cleaned: cleanNumber
      }
    };
  }

  // Get VAT payment reminders
  async getPaymentReminders() {
    try {
      const today = new Date();
      const reminders = [];

      // Check for upcoming deadlines
      Object.values(this.mockVATData).forEach(declaration => {
        if (declaration.status === 'calculated' || declaration.status === 'draft') {
          // VAT declaration deadline is usually 14th of the month following the quarter
          const deadline = new Date(declaration.endDate);
          deadline.setMonth(deadline.getMonth() + 1);
          deadline.setDate(14);

          const daysUntilDeadline = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));

          if (daysUntilDeadline <= 30 && daysUntilDeadline > 0) {
            reminders.push({
              period: declaration.period,
              periodName: declaration.periodName,
              deadline,
              daysUntilDeadline,
              amount: declaration.calculations.finalVATPayable,
              status: declaration.status,
              urgency: daysUntilDeadline <= 7 ? 'high' : daysUntilDeadline <= 14 ? 'medium' : 'low'
            });
          }
        }
      });

      reminders.sort((a, b) => a.daysUntilDeadline - b.daysUntilDeadline);

      return {
        success: true,
        data: reminders
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при зареждане на напомняния',
        error: error.message
      };
    }
  }

  // Export VAT data
  async exportVATData(period, format = 'xlsx') {
    try {
      const declaration = this.mockVATData[period];
      
      if (!declaration) {
        return {
          success: false,
          message: 'Декларацията не е намерена'
        };
      }

      // Simulate export
      const exportData = {
        period,
        format,
        exportedDate: new Date(),
        fileName: `VAT-Export-${period}.${format}`,
        size: Math.floor(Math.random() * 1000 + 200), // KB
        downloadUrl: `/api/exports/vat/${period}.${format}`,
        data: declaration
      };

      return {
        success: true,
        message: `Данните са експортирани в ${format.toUpperCase()} формат`,
        data: exportData
      };
    } catch (error) {
      return {
        success: false,
        message: 'Грешка при експорт на данни',
        error: error.message
      };
    }
  }
}

const vatServiceInstance = new VATService();
export default vatServiceInstance;