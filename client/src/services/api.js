import axios from 'axios';

const resolveBaseURL = () => {
  const configuredUrl = process.env.REACT_APP_API_URL;

  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      const isEnvLocalhost = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);

      if (!isEnvLocalhost) {
        return configuredUrl;
      }

      if (typeof window === 'undefined' || !window.location) {
        return configuredUrl;
      }

      const currentHostIsLocal = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
      if (currentHostIsLocal) {
        return configuredUrl;
      }
      // If UI е отворен от друго устройство, използвай неговия host за да може проксито на CRA да работи
    } catch {
      return configuredUrl;
    }
  }

  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, port } = window.location;
    const normalizedPort = port ? `:${port}` : '';
    return `${protocol}//${hostname}${normalizedPort}`;
  }

  return 'http://localhost:5000';
};

// Създаване на axios инстанция
const API = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 10000, // 10 секундно изчакване
});

// Прехващач на заявки за добавяне на токен за автентификация
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);
// Прехващач на отговори за обработка на общи грешки
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Токенът е изтекъл или невалиден
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// API за автентификация
export const authAPI = {
  login: (credentials) => API.post('/api/v1/auth/login', credentials),
  register: (userData) => API.post('/api/v1/auth/register', userData),
  getMe: () => API.get('/api/v1/auth/me'),
  updateDetails: (data) => API.put('/api/v1/auth/updatedetails', data),
  updatePassword: (data) => API.put('/api/v1/auth/updatepassword', data),
};

// API за продукти
export const productsAPI = {
  getAll: (params) => API.get('/api/v1/products', { params }),
  getById: (id) => API.get(`/api/v1/products/${id}`),
  create: (data) => API.post('/api/v1/products', data),
  update: (id, data) => API.put(`/api/v1/products/${id}`, data),
  delete: (id, config) => API.delete(`/api/v1/products/${id}`, config),
  getCategories: () => API.get('/api/v1/products/categories'),
  getTopSelling: (limit) => API.get('/api/v1/products/top-selling', { params: { limit } }),
  getLowStock: (storeId) => API.get(`/api/v1/products/low-stock/${storeId}`),
};

export const uploadsAPI = {
  uploadProductImage: (formData) => API.post('/api/v1/uploads/products', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
};

// API за магазини
export const storesAPI = {
  getAll: (params) => API.get('/api/v1/stores', { params }),
  getById: (id) => API.get(`/api/v1/stores/${id}`),
  create: (data) => API.post('/api/v1/stores', data),
  update: (id, data) => API.put(`/api/v1/stores/${id}`, data),
  delete: (id) => API.delete(`/api/v1/stores/${id}`),
  getInventory: (id, params) => API.get(`/api/v1/stores/${id}/inventory`, { params }),
  updateInventory: (id, data) => API.put(`/api/v1/stores/${id}/inventory`, data),
  deleteInventory: (storeId, productId) => API.delete(`/api/v1/inventory/${storeId}/${productId}`),
};

export const inventoryAPI = {
  upsert: (storeId, productId, data) => API.put(`/api/v1/inventory/${storeId}/${productId}`, data)
};

export const stockRequestsAPI = {
  getAll: (params) => API.get('/api/v1/stock-requests', { params }),
  create: (data) => API.post('/api/v1/stock-requests', data),
  update: (id, data) => API.put(`/api/v1/stock-requests/${id}`, data),
  updateStatus: (id, data) => API.patch(`/api/v1/stock-requests/${id}/status`, data),
  delete: (id) => API.delete(`/api/v1/stock-requests/${id}`),
  sendEmail: (id, data) => API.post(`/api/v1/stock-requests/${id}/email`, data),
};

// API за клиенти
export const customersAPI = {
  getAll: (params) => API.get('/api/v1/customers', { params }),
  getById: (id) => API.get(`/api/v1/customers/${id}`),
  create: (data) => API.post('/api/v1/customers', data),
  update: (id, data) => API.put(`/api/v1/customers/${id}`, data),
  delete: (id) => API.delete(`/api/v1/customers/${id}`),
  getTopCustomers: (limit) => API.get('/api/v1/customers/top-customers', { params: { limit } }),
  getStats: () => API.get('/api/v1/customers/stats'),
  manageLoyalty: (id, data) => API.post(`/api/v1/customers/${id}/loyalty`, data),
};

// API за поръчки
export const ordersAPI = {
  getAll: (params) => API.get('/api/v1/orders', { params }),
  getById: (id) => API.get(`/api/v1/orders/${id}`),
  create: (data) => API.post('/api/v1/orders', data),
  update: (id, data) => API.put(`/api/v1/orders/${id}`, data),
  delete: (id) => API.delete(`/api/v1/orders/${id}`),
  updateStatus: (id, status) => API.put(`/api/v1/orders/${id}/status`, { status }),
  addPayment: (id, data) => API.post(`/api/v1/orders/${id}/payment`, data),
  getByDateRange: (params) => API.get('/api/v1/orders/date-range', { params }),
  getSalesStats: (params) => API.get('/api/v1/orders/stats/sales', { params }),
};

// API за служители
export const employeesAPI = {
  getAll: (params) => API.get('/api/v1/employees', { params }),
  getById: (id) => API.get(`/api/v1/employees/${id}`),
  create: (data) => API.post('/api/v1/employees', data),
  update: (id, data) => API.put(`/api/v1/employees/${id}`, data),
  delete: (id) => API.delete(`/api/v1/employees/${id}`),
  resetPassword: (id, data) => API.post(`/api/v1/employees/${id}/reset-password`, data),
  getStats: () => API.get('/api/v1/employees/stats'),
};

// API за табло
export const dashboardAPI = {
  getOverview: (params) => API.get('/api/v1/dashboard/overview', { params }),
  getSalesChart: (params) => API.get('/api/v1/dashboard/sales-chart', { params }),
  getTopProducts: (params) => API.get('/api/v1/dashboard/top-products', { params }),
  getRecentOrders: (params) => API.get('/api/v1/dashboard/recent-orders', { params }),
  getLowStock: (params) => API.get('/api/v1/dashboard/low-stock', { params }),
  getOrderStatus: (params) => API.get('/api/v1/dashboard/order-status', { params }),
  getCustomerGrowth: (params) => API.get('/api/v1/dashboard/customer-growth', { params }),
};

// API за трансфери
export const transfersAPI = {
  create: (data) => API.post('/api/v1/transfers', data),
  update: (id, data) => API.put(`/api/v1/transfers/${id}`, data),
  getAll: (params) => API.get('/api/v1/transfers', { params }),
  getById: (id) => API.get(`/api/v1/transfers/${id}`),
  updateStatus: (id, status) => API.put(`/api/v1/transfers/${id}/status`, { status }),
  sendEmail: (id, data) => API.post(`/api/v1/transfers/${id}/email`, data),
  delete: (id) => API.delete(`/api/v1/transfers/${id}`),
};

export default API;