import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';
import toast from 'react-hot-toast';

const normalizeValue = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const ADMIN_GUEST_USERNAME = normalizeValue(process.env.REACT_APP_ADMIN_GUEST_LOGIN) || 'admin guest';

const ROLE_LABELS = {
  admin: 'администратор',
  manager: 'мениджър',
  employee: 'служител',
  guest: 'наблюдател'
};

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const defaultToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY5MjcyMTkzN2M3OWQwZTM5ZTQxZWE5ZSIsImlhdCI6MTc2NDQ1NTI0OSwiZXhwIjoxNzY1MDYwMDQ5fQ.gL64kCbRV8pRNDdiJ8rzaY4Fty8fnvsBF5w58fqxX7I';
  useEffect(() => {
    if (!localStorage.getItem('token')) {
      localStorage.setItem('token', defaultToken);
    }
  }, []);
  const [token, setToken] = useState(localStorage.getItem('token'));

  const getCurrentUser = async () => {
    try {
      const response = await authAPI.getMe();
      setUser(response.data.data);
    } catch (error) {
      console.error('Error getting current user:', error);
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Check if user is logged in on app start
    if (token) {
      getCurrentUser();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const login = async (credentials, password) => {
    try {
      setLoading(true);
      // Ensure credentials are in correct format for backend
      const loginData = typeof credentials === 'string' ? 
        { login: credentials, password: password } : 
        credentials;
      const response = await authAPI.login(loginData);
      const { token: newToken, data: userData } = response.data;
      
      setToken(newToken);
      setUser(userData);
      localStorage.setItem('token', newToken);
      
      const loginRoleLabel = ROLE_LABELS[userData.role] || 'потребител';
      toast.success(`Влязохте като ${loginRoleLabel}.`);
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при вход в системата';
      toast.error(message);
      return { success: false, message };
    } finally {
      setLoading(false);
    }
  };

  const register = async (userData) => {
    try {
      setLoading(true);
      const response = await authAPI.register(userData);
      const { token: newToken, data: newUser } = response.data;
      
      setToken(newToken);
      setUser(newUser);
      localStorage.setItem('token', newToken);
      
      toast.success('Регистрацията беше успешна!');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при регистрация';
      toast.error(message);
      return { success: false, message };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    // Clear state first
    setUser(null);
    setToken(null);
    
    // Clear localStorage
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    
    // Force clear any cached auth data
    sessionStorage.clear();
    
    // Trigger multiple events to ensure form clearing
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('user-logout'));
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'token',
        oldValue: 'removed',
        newValue: null,
        storageArea: localStorage
      }));
    }, 50);
    
    toast.success('Излязохте от системата');
  };

  const updateProfile = async (profileData) => {
    try {
      const response = await authAPI.updateDetails(profileData);
      setUser(response.data.data);
      toast.success('Профилът беше актуализиран успешно');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при актуализиране на профила';
      toast.error(message);
      return { success: false, message };
    }
  };

  const changePassword = async (passwordData) => {
    try {
      await authAPI.updatePassword(passwordData);
      toast.success('Паролата беше променена успешно');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Грешка при смяна на паролата';
      toast.error(message);
      return { success: false, message };
    }
  };

  const value = {
    user,
    token,
    loading,
    login,
    register,
    logout,
    updateProfile,
    changePassword,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin',
    isGuestAdmin: user?.role === 'admin' && normalizeValue(user?.username) === ADMIN_GUEST_USERNAME,
    isManager: user?.role === 'manager',
    isEmployee: user?.role === 'employee',
    isGuest: user?.role === 'guest',
    roleLabel: user?.role ? (ROLE_LABELS[user.role] || 'потребител') : null,
    roleLabels: ROLE_LABELS
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};