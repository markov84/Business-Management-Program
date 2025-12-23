// Сервис за валутни курсове и конвертиране
const EUR_TO_BGN_RATE = 1.95583;
const BGN_TO_EUR_RATE = Number((1 / EUR_TO_BGN_RATE).toFixed(5));

class CurrencyService {
  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    this.bnbApiUrl = 'https://www.bnb.bg/PublicationsOnline/XML/ExchangeRates/2024/XRates_';
    
    // Кеширани курсове
    this.cachedRates = null;
    this.lastUpdate = null;
    this.cacheExpiry = 30 * 60 * 1000; // 30 минути

    // Симулирани курсове за тестване
    this.mockRates = {
      date: new Date().toISOString().split('T')[0],
      baseCurrency: 'BGN',
      rates: {
        'EUR': BGN_TO_EUR_RATE, // фиксиран курс 1 BGN = 0.51129 EUR
        'USD': 0.5512, // 1 BGN = 0.5512 USD
        'GBP': 0.4345, // 1 BGN = 0.4345 GBP
        'CHF': 0.4892, // 1 BGN = 0.4892 CHF
        'JPY': 82.45,  // 1 BGN = 82.45 JPY
        'RUB': 53.12,  // 1 BGN = 53.12 RUB
        'TRY': 18.97,  // 1 BGN = 18.97 TRY
        'RON': 2.453,  // 1 BGN = 2.453 RON
        'HUF': 201.23, // 1 BGN = 201.23 HUF
        'CZK': 12.45,  // 1 BGN = 12.45 CZK
        'PLN': 2.234,  // 1 BGN = 2.234 PLN
        'SEK': 5.712,  // 1 BGN = 5.712 SEK
        'NOK': 5.934   // 1 BGN = 5.934 NOK
      }
    };
  }

  // Проверка дали кешът е валиден
  isCacheValid() {
    return this.cachedRates && 
           this.lastUpdate && 
           (Date.now() - this.lastUpdate) < this.cacheExpiry;
  }

  // Получаване на курсове от БНБ чрез наш backend proxy
  async fetchFromBNB() {
    try {
      const url = `${this.baseUrl}/exchange-rates`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error('Backend proxy недостъпен');
      }

      const jsonData = await response.json();
      
      if (!jsonData.success) {
        throw new Error(jsonData.message || 'Грешка при получаване на курсове');
      }

      const rates = { BGN: 1, ...jsonData.data.rates };

      return {
        date: jsonData.data.date,
        baseCurrency: jsonData.data.baseCurrency,
        rates: rates,
        source: jsonData.data.source
      };
    } catch (error) {
      console.warn('Грешка при зареждане от БНБ:', error.message);
      return null;
    }
  }

  // Получаване на валутни курсове
  async getExchangeRates(forceRefresh = false) {
    try {
      // Проверка на кеша
      if (!forceRefresh && this.isCacheValid()) {
        return {
          success: true,
          data: this.cachedRates,
          cached: true
        };
      }

      // Опит за зареждане от БНБ
      let rates = await this.fetchFromBNB();

      // Ако БНБ не работи, използваме симулираните данни
      if (!rates) {
        console.warn('Използваме симулирани курсове');
        rates = this.mockRates;
        rates.source = 'Симулирани данни';
      }

      // Кеширане
      this.cachedRates = rates;
      this.lastUpdate = Date.now();

      return {
        success: true,
        data: rates,
        cached: false
      };
    } catch (error) {
      console.error('Error fetching exchange rates:', error);
      
      // При грешка връщаме кешираните данни или симулираните
      if (this.cachedRates) {
        return {
          success: true,
          data: this.cachedRates,
          cached: true,
          warning: 'Използваме кеширани данни поради грешка'
        };
      }

      return {
        success: true,
        data: this.mockRates,
        cached: false,
        warning: 'Използваме симулирани данни поради грешка'
      };
    }
  }

  // Конвертиране между валути
  async convertCurrency(amount, fromCurrency, toCurrency) {
    try {
      if (fromCurrency === toCurrency) {
        return {
          success: true,
          data: {
            originalAmount: amount,
            convertedAmount: amount,
            fromCurrency,
            toCurrency,
            rate: 1,
            date: new Date().toISOString().split('T')[0]
          }
        };
      }

      const ratesResponse = await this.getExchangeRates();
      if (!ratesResponse.success) {
        throw new Error('Не могат да се заредят валутните курсове');
      }

      const rates = ratesResponse.data.rates;
      let convertedAmount;
      let rate;

      if (fromCurrency === 'BGN') {
        rate = rates[toCurrency];
        if (!rate) {
          throw new Error(`Няма курс за валута ${toCurrency}`);
        }
        convertedAmount = amount * rate;
      } else if (toCurrency === 'BGN') {
        const fromRate = rates[fromCurrency];
        if (!fromRate) {
          throw new Error(`Няма курс за валута ${fromCurrency}`);
        }
        rate = fromCurrency === 'EUR' ? EUR_TO_BGN_RATE : (1 / fromRate);
        convertedAmount = amount * rate;
      } else {
        const fromRate = rates[fromCurrency];
        const toRate = rates[toCurrency];

        if (!fromRate || !toRate) {
          throw new Error(`Няма курс за валути ${fromCurrency}/${toCurrency}`);
        }

        const bgnAmount = amount / fromRate;
        convertedAmount = bgnAmount * toRate;
        rate = toRate / fromRate;
      }

      return {
        success: true,
        data: {
          originalAmount: amount,
          convertedAmount: Math.round(convertedAmount * 100) / 100,
          fromCurrency,
          toCurrency,
          rate: Math.round(rate * 100000) / 100000,
          date: ratesResponse.data.date,
          source: ratesResponse.data.source
        }
      };
    } catch (error) {
      console.error('Error converting currency:', error);
      return {
        success: false,
        message: 'Грешка при конвертиране на валута',
        error: error.message
      };
    }
  }

  // Форматиране на сума с валута
  formatCurrency(amount, currency = 'BGN', locale = 'bg-BG') {
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      // Fallback форматиране
      const symbols = {
        'BGN': 'лв.',
        'EUR': '€',
        'USD': '$',
        'GBP': '£'
      };
      
      const symbol = symbols[currency] || currency;
      return `${Number(Number(amount) || 0).toFixed(2)} ${symbol}`;
    }
  }

  // Получаване на списък с поддържани валути
  getSupportedCurrencies() {
    return [
      { code: 'BGN', name: 'Български лев', symbol: 'лв.' },
      { code: 'EUR', name: 'Евро', symbol: '€' },
      { code: 'USD', name: 'Американски долар', symbol: '$' },
      { code: 'GBP', name: 'Британска лира', symbol: '£' },
      { code: 'CHF', name: 'Швейцарски франк', symbol: 'CHF' },
      { code: 'JPY', name: 'Японска йена', symbol: '¥' },
      { code: 'RUB', name: 'Руска рубла', symbol: '₽' },
      { code: 'TRY', name: 'Турска лира', symbol: '₺' },
      { code: 'RON', name: 'Румънска лея', symbol: 'RON' },
      { code: 'HUF', name: 'Унгарски форинт', symbol: 'HUF' },
      { code: 'CZK', name: 'Чешка крона', symbol: 'CZK' },
      { code: 'PLN', name: 'Полска злота', symbol: 'PLN' },
      { code: 'SEK', name: 'Шведска крона', symbol: 'SEK' },
      { code: 'NOK', name: 'Норвежка крона', symbol: 'NOK' }
    ];
  }

  // Исторически курсове (симулирани)
  async getHistoricalRates(currency, days = 30) {
    try {
      const rates = [];
      const currentRates = await this.getExchangeRates();
      
      if (!currentRates.success) {
        throw new Error('Не могат да се заредят текущите курсове');
      }

      const baseRate = currentRates.data.rates[currency];
      if (!baseRate) {
        throw new Error(`Няма курс за валута ${currency}`);
      }

      // Генериране на симулирани исторически данни
      for (let i = days; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        
        // Добавяме малко случайна вариация (±2%)
        const variation = (Math.random() - 0.5) * 0.04;
        const rate = baseRate * (1 + variation);
        
        rates.push({
          date: date.toISOString().split('T')[0],
          rate: Math.round(rate * 10000) / 10000,
          change: i === days ? 0 : ((rate / rates[rates.length - 1]?.rate - 1) * 100)
        });
      }

      return {
        success: true,
        data: {
          currency,
          baseCurrency: 'BGN',
          period: `${days} дни`,
          rates: rates
        }
      };
    } catch (error) {
      console.error('Error fetching historical rates:', error);
      return {
        success: false,
        message: 'Грешка при зареждане на исторически курсове',
        error: error.message
      };
    }
  }

  // Калкулатор за валутни курсове
  async getCurrencyCalculator() {
    try {
      const ratesResponse = await this.getExchangeRates();
      if (!ratesResponse.success) {
        throw new Error('Не могат да се заредят валутните курсове');
      }

      const supportedCurrencies = this.getSupportedCurrencies();
      const rates = ratesResponse.data.rates;

      return {
        success: true,
        data: {
          baseCurrency: 'BGN',
          supportedCurrencies,
          rates,
          lastUpdate: ratesResponse.data.date,
          source: ratesResponse.data.source
        }
      };
    } catch (error) {
      console.error('Error getting currency calculator:', error);
      return {
        success: false,
        message: 'Грешка при зареждане на калкулатор',
        error: error.message
      };
    }
  }
}

export default new CurrencyService();