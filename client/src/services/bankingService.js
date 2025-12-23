// Банкова интеграция и валутни курсове

// Симулирана банкова интеграция
class BankingService {
  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    this.mockTransactions = [
      {
        id: '1',
        date: new Date('2024-11-20'),
        amount: 720,
        currency: 'BGN',
        type: 'income',
        description: 'Плащане по фактура INV-202411-001',
        customer: 'ООД Електро Плюс',
        status: 'completed',
        reference: 'INV-202411-001'
      },
      {
        id: '2',
        date: new Date('2024-11-22'),
        amount: 1140,
        currency: 'BGN',
        type: 'income',
        description: 'Плащане по фактура INV-202411-002',
        customer: 'ЕООД Осветление Мастър',
        status: 'completed',
        reference: 'INV-202411-002'
      },
      {
        id: '3',
        date: new Date('2024-11-23'),
        amount: -2500,
        currency: 'BGN',
        type: 'expense',
        description: 'Закупуване на стоки - LED осветление',
        supplier: 'ООД ЛЕД Импорт',
        status: 'completed',
        category: 'inventory'
      },
      {
        id: '4',
        date: new Date('2024-11-24'),
        amount: -480,
        currency: 'BGN',
        type: 'expense',
        description: 'Наем за магазин - ноември 2024',
        supplier: 'ООД Имоти Център',
        status: 'pending',
        category: 'rent'
      }
    ];
  }

  get apiBase() {
    return `${this.baseUrl}/banking`;
  }

  // Централизирана заявка към backend-а
  async apiRequest(path, options = {}) {
    const url = `${this.apiBase}${path}`;
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };

    const response = await fetch(url, config);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const json = await response.json();
    if (json.success !== true) {
      throw new Error(json.message || 'Банковият API върна грешка');
    }

    return json.data;
  }

  applyMockFilters(filters = {}) {
    let transactions = [...this.mockTransactions];

    if (filters.startDate) {
      const startDate = new Date(filters.startDate);
      transactions = transactions.filter(t => new Date(t.date) >= startDate);
    }

    if (filters.endDate) {
      const endDate = new Date(filters.endDate);
      transactions = transactions.filter(t => new Date(t.date) <= endDate);
    }

    if (filters.type) {
      transactions = transactions.filter(t => t.type === filters.type);
    }

    if (filters.status) {
      transactions = transactions.filter(t => t.status === filters.status);
    }

    return transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  // Получаване на банкови транзакции
  async getTransactions(filters = {}) {
    try {
      const params = new URLSearchParams();
      if (filters.startDate) params.append('startDate', new Date(filters.startDate).toISOString());
      if (filters.endDate) params.append('endDate', new Date(filters.endDate).toISOString());
      if (filters.type) params.append('type', filters.type);
      if (filters.status) params.append('status', filters.status);

      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await this.apiRequest(`/transactions${query}`);

      return {
        success: true,
        data
      };
    } catch (error) {
      console.warn('Проблем с банковия API, използваме mock данни:', error.message);
      return {
        success: true,
        data: this.applyMockFilters(filters),
        fallback: true,
        message: 'Използваме локални данни поради грешка в API'
      };
    }
  }

  // Баланс по сметки
  async getAccountBalance() {
    try {
      const data = await this.apiRequest('/balance');
      return {
        success: true,
        data
      };
    } catch (error) {
      console.warn('Проблем с банковия баланс, използваме mock:', error.message);
      const mockBalance = {
        primary: {
          currency: 'BGN',
          balance: 15750.45,
          accountNumber: 'BG80BNBG96611020345678',
          bank: 'Българска пощенска банка'
        },
        secondary: {
          currency: 'EUR',
          balance: 2840.30,
          accountNumber: 'BG52STSA93000000123456',
          bank: 'ДСК Банк'
        }
      };

      return {
        success: true,
        data: mockBalance,
        fallback: true
      };
    }
  }

  // Създаване на банков превод
  async createTransfer(transferData) {
    try {
      const data = await this.apiRequest('/transfer', {
        method: 'POST',
        body: JSON.stringify(transferData)
      });

      return {
        success: true,
        message: 'Преводът е създаден успешно',
        data
      };
    } catch (error) {
      console.error('Error creating transfer:', error);
      return {
        success: false,
        message: 'Грешка при създаване на превод',
        error: error.message
      };
    }
  }

  // Автоматично свързване на плащания с фактури
  async matchPayments() {
    try {
      const data = await this.apiRequest('/match-payments');
      return {
        success: true,
        data
      };
    } catch (error) {
      console.warn('Проблем при свързване на плащания, fallback към mock:', error.message);
      const transactions = this.applyMockFilters({ type: 'income' });
      const matched = [];
      const unmatched = [];

      transactions.forEach(transaction => {
        if (transaction.reference && transaction.reference.startsWith('INV-')) {
          matched.push({
            transaction,
            invoiceNumber: transaction.reference,
            matched: true
          });
        } else {
          unmatched.push({
            transaction,
            matched: false
          });
        }
      });

      return {
        success: true,
        data: {
          matched,
          unmatched,
          matchRate: matched.length / (matched.length + unmatched.length || 1) * 100
        },
        fallback: true
      };
    }
  }

  // Финансов анализ
  async getFinancialAnalysis(period = 'month') {
    try {
      const data = await this.apiRequest(`/analysis?period=${period}`);
      return {
        success: true,
        data
      };
    } catch (error) {
      console.warn('Проблем при финансовия анализ, използваме локално изчисление:', error.message);
      const transactions = await this.getTransactions();
      if (!transactions.success) {
        return transactions;
      }

      const dataSet = transactions.data;
      const now = new Date();
      let startDate;

      switch (period) {
        case 'week':
          startDate = new Date(now.setDate(now.getDate() - 7));
          break;
        case 'quarter':
          startDate = new Date(now.setMonth(now.getMonth() - 3));
          break;
        case 'year':
          startDate = new Date(now.setFullYear(now.getFullYear() - 1));
          break;
        default:
          startDate = new Date(now.setMonth(now.getMonth() - 1));
      }

      const filteredData = dataSet.filter(t => new Date(t.date) >= startDate);
      const incomeTransactions = filteredData.filter(t => t.type === 'income');
      const expenseTransactions = filteredData.filter(t => t.type === 'expense');
      const income = incomeTransactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      const expenses = expenseTransactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      const netProfit = income - expenses;
      const profitMargin = income > 0 ? (netProfit / income) * 100 : 0;

      const expensesByCategory = {};
      expenseTransactions.forEach(t => {
        const category = t.category || 'other';
        expensesByCategory[category] = (expensesByCategory[category] || 0) + Math.abs(t.amount);
      });

      return {
        success: true,
        data: {
          period,
          income,
          expenses,
          netProfit,
          profitMargin,
          transactionCount: filteredData.length,
          averageTransaction: incomeTransactions.length > 0 ? income / incomeTransactions.length : 0,
          expensesByCategory,
          cashFlow: filteredData.map(t => ({
            date: t.date,
            amount: t.type === 'income' ? Math.abs(t.amount) : -Math.abs(t.amount)
          }))
        },
        fallback: true
      };
    }
  }
}

export default new BankingService();