// CRM Service - Управление на клиентски връзки
import { customersAPI } from './api';

class CRMService {
  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    this.mapApiCustomer = (customer = {}) => {
      if (!customer) return null;
      const address = customer.address || {};
      const name = customer.name || [customer.firstName, customer.lastName].filter(Boolean).join(' ') || 'Неименуван клиент';
      const status = this.normalizeStatus(customer.status, customer.isActive);
      const businessInfo = customer.businessInfo || {};
      const taxNumber = customer.taxNumber || businessInfo.vatNumber || customer.vatNumber || businessInfo.registrationNumber || '';
      return {
        id: customer._id || customer.id || crypto.randomUUID?.() || `cust-${Date.now()}`,
        type: customer.customerType || customer.type || 'individual',
        name,
        contactPerson: customer.contactPerson || customer.contact?.person || '',
        email: customer.email || '',
        phone: customer.phone || '',
        address: {
          street: address.street || '',
          city: address.city || '',
          postalCode: address.postalCode || address.zipCode || '',
          zipCode: address.zipCode || address.postalCode || '',
          country: address.country || 'България'
        },
        taxNumber,
        vatNumber: customer.vatNumber || businessInfo.vatNumber || '',
        status,
        isActive: status === 'active',
        loyaltyTier: customer.loyaltyProgram?.tier || customer.loyaltyTier || 'bronze',
        loyaltyPoints: customer.loyaltyProgram?.points || customer.loyaltyPoints || 0,
        discountEarned: customer.discountEarned || 0,
        favoriteCategories: customer.favoriteCategories || [],
        rating: customer.rating || 0,
        totalSpent: customer.totalSpent || customer.loyaltyProgram?.totalSpent || 0,
        totalOrders: customer.totalOrders || customer.loyaltyProgram?.totalOrders || 0,
        notes: customer.notes || '',
        lastPurchaseDate: customer.lastPurchaseDate || null,
        registrationStore: customer.registrationStore || null
      };
    };
    // Default loyalty programs shown in UI when API has no custom tiers
    this.loyaltyPrograms = {
      bronze: {
        name: 'Бронзов',
        minSpent: 0,
        discount: 2,
        benefits: ['Бонусни точки', 'Известия за промоции'],
        color: '#CD7F32'
      },
      silver: {
        name: 'Сребърен',
        minSpent: 5000,
        discount: 5,
        benefits: ['5% отстъпка', 'Приоритетна поддръжка', 'Безплатна доставка'],
        color: '#C0C0C0'
      },
      gold: {
        name: 'Златен',
        minSpent: 10000,
        discount: 10,
        benefits: ['10% отстъпка', 'Персонален консултант', 'Ексклузивни оферти'],
        color: '#FFD700'
      },
      platinum: {
        name: 'Платинен',
        minSpent: 25000,
        discount: 15,
        benefits: ['15% отстъпка', 'VIP поддръжка', 'Първи достъп до нови продукти'],
        color: '#E5E4E2'
      }
    };
  }

  normalizeStatus(status, isActive) {
    if (typeof status === 'string') {
      return status === 'inactive' ? 'inactive' : 'active';
    }
    if (typeof isActive === 'boolean') {
      return isActive ? 'active' : 'inactive';
    }
    return 'active';
  }

  buildCustomerPayload(customerData = {}) {
    const status = this.normalizeStatus(customerData.status, customerData.isActive);
    return {
      ...customerData,
      status,
      isActive: status === 'active'
    };
  }

  // Customers Management
  async getCustomers(filters = {}) {
    try {
      const { data } = await customersAPI.getAll(filters);
      const rawCustomers = data.data || [];
      const mappedCustomers = rawCustomers
        .map(this.mapApiCustomer)
        .filter(Boolean);

      const filteredCustomers = this.filterCustomers(mappedCustomers, filters);

      return {
        success: true,
        data: filteredCustomers,
        total: filteredCustomers.length,
        sourceTotal: data.count ?? data.pagination?.total ?? mappedCustomers.length
      };
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при зареждане на клиенти';
      console.error('CRM API недостъпен:', message);
      const enhancedError = new Error(message);
      enhancedError.response = error.response;
      throw enhancedError;
    }
  }

  async getCustomerById(customerId) {
    try {
      const { data } = await customersAPI.getById(customerId);
      return {
        success: true,
        data: this.mapApiCustomer(data.data)
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Клиентът не е намерен',
        error: error.response?.data?.error || error.message
      };
    }
  }

  async createCustomer(customerData) {
    try {
      const payload = this.buildCustomerPayload(customerData);
      const { data } = await customersAPI.create(payload);
      return {
        success: true,
        message: data.message || 'Клиентът е създаден успешно',
        data: this.mapApiCustomer(data.data)
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Грешка при създаване на клиент',
        error: error.response?.data?.error || error.message
      };
    }
  }

  async updateCustomer(customerId, updateData) {
    try {
      const payload = this.buildCustomerPayload(updateData);
      const { data } = await customersAPI.update(customerId, payload);
      return {
        success: true,
        message: data.message || 'Клиентът е актуализиран успешно',
        data: this.mapApiCustomer(data.data)
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Грешка при актуализиране на клиент',
        error: error.response?.data?.error || error.message
      };
    }
  }

  async deleteCustomer(customerId) {
    try {
      const { data } = await customersAPI.delete(customerId);
      return {
        success: true,
        message: data.message || 'Клиентът е изтрит успешно',
        data: data.data
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Грешка при изтриване на клиент',
        error: error.response?.data?.error || error.message
      };
    }
  }

  async updateCustomerStatus(customerId, status) {
    return this.updateCustomer(customerId, { status });
  }

  // Loyalty Program Management
  getLoyaltyPrograms() {
    return {
      success: true,
      data: this.loyaltyPrograms
    };
  }

  calculateLoyaltyTier(totalSpent) {
    if (totalSpent >= 25000) return 'platinum';
    if (totalSpent >= 10000) return 'gold';
    if (totalSpent >= 5000) return 'silver';
    return 'bronze';
  }

  // Analytics
  async getCustomerAnalytics() {
    try {
      const { data } = await customersAPI.getStats();
      if (data?.success) {
        return {
          success: true,
          data: data.data
        };
      }
      throw new Error(data?.message || 'Неуспешен отговор от CRM analytics API');
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Грешка при зареждане на CRM анализи';
      console.error('CRM analytics недостъпен:', message);
      const enhancedError = new Error(message);
      enhancedError.response = error.response;
      throw enhancedError;
    }
  }

  filterCustomers(customers, filters) {
    const search = filters.search?.toLowerCase().trim();
    return customers.filter((customer) => {
      const status = this.normalizeStatus(customer.status, customer.isActive);
      if (search) {
        const searchable = [
          customer.name,
          customer.contactPerson,
          customer.email,
          customer.phone
        ]
          .filter(Boolean)
          .map((field) => field.toLowerCase());
        const matchesSearch = searchable.some((field) => field.includes(search));
        if (!matchesSearch) {
          return false;
        }
      }

      if (filters.type && customer.type !== filters.type) {
        return false;
      }

      if (filters.status && filters.status !== status) {
        return false;
      }

      if (filters.loyaltyTier && customer.loyaltyTier !== filters.loyaltyTier) {
        return false;
      }

      return true;
    });
  }

}

export default new CRMService();