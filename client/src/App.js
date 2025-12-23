import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './context/AuthContext';
import notificationService from './services/notificationService';
import Layout from './components/Layout/Layout';
import Login from './pages/Auth/Login';
import Dashboard from './pages/Dashboard/Dashboard';
import Products from './pages/Products/Products';
import ProductDetails from './pages/Products/ProductDetails';
import CreateProduct from './pages/Products/CreateProduct';
import Inventory from './pages/Inventory/Inventory';
import Sales from './pages/Sales/Sales';
import Reports from './pages/Reports/Reports';
import Requests from './pages/Requests/Requests';
import Stores from './pages/Stores/Stores';
import StoreDetails from './pages/Stores/StoreDetails';
import CreateStore from './pages/Stores/CreateStore';
import Customers from './pages/Customers/Customers';
import CustomerDetails from './pages/Customers/CustomerDetails';
import CreateCustomer from './pages/Customers/CreateCustomer';
import Orders from './pages/Orders/Orders';
import OrderDetails from './pages/Orders/OrderDetails';
import CreateOrder from './pages/Orders/CreateOrder';
import Employees from './pages/Employees/Employees';
import Profile from './pages/Profile/Profile';
import NotificationTest from './pages/NotificationTest/NotificationTest';
import Invoices from './pages/Invoices/Invoices';
import BankingDashboard from './pages/Banking/BankingDashboard';
import CRMDashboard from './pages/CRM/CRMDashboard';
import VATReports from './pages/VATReports/VATReports';
import Protocols from './pages/Protocols/Protocols';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';

function App() {
  const { loading, isAuthenticated, user } = useAuth();

  // Стартиране на notification service при влизане
  useEffect(() => {
    if (isAuthenticated && user) {
      // Заявка за разрешение за notifications
      notificationService.requestPermission();
      
      // Стартиране на автоматичното проверяване
      notificationService.start(60000); // проверка на всяка минута
      
      // Cleanup при излизане
      return () => {
        notificationService.stop();
      };
    }
  }, [isAuthenticated, user]);

  if (loading) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
      >
        <CircularProgress size={60} />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Navigate to="/dashboard" replace />} />
        
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        
        {/* Products */}
        <Route path="/products" element={<Products />} />
        <Route path="/products/create" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <CreateProduct />
          </ProtectedRoute>
        } />
        <Route path="/products/:id" element={<ProductDetails />} />
        <Route path="/products/:id/edit" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <CreateProduct />
          </ProtectedRoute>
        } />
        
        {/* Inventory */}
        <Route path="/inventory" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']} hideFromGuest={true}>
            <Inventory />
          </ProtectedRoute>
        } />
        <Route path="/transfers" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']} hideFromGuest={true}>
            <Inventory initialTab={1} />
          </ProtectedRoute>
        } />

        {/* Stock Requests - accessible for all roles */}
        <Route path="/requests" element={<Requests />} />
        
        {/* Sales */}
        <Route path="/sales" element={<Sales />} />
        
        {/* Reports */}
        <Route path="/reports" element={<Reports />} />
        
        {/* Notification Test */}
        <Route path="/notification-test" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <NotificationTest />
          </ProtectedRoute>
        } />
        
        {/* Stores */}
        <Route path="/stores" element={<Stores />} />
        <Route path="/stores/create" element={
          <ProtectedRoute allowedRoles={['admin']}>
            <CreateStore />
          </ProtectedRoute>
        } />
        <Route path="/stores/:id" element={<StoreDetails />} />
        <Route path="/stores/:id/edit" element={
          <ProtectedRoute allowedRoles={['admin']}>
            <CreateStore />
          </ProtectedRoute>
        } />
        
        {/* Customers */}
        <Route path="/customers" element={<Customers />} />
        <Route path="/customers/create" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <CreateCustomer />
          </ProtectedRoute>
        } />
        <Route path="/customers/:id" element={<CustomerDetails />} />
        <Route path="/customers/:id/edit" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <CreateCustomer />
          </ProtectedRoute>
        } />
        
        {/* Orders */}
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/create" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <CreateOrder />
          </ProtectedRoute>
        } />
        <Route path="/orders/:id" element={<OrderDetails />} />
        <Route path="/orders/:id/edit" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <CreateOrder />
          </ProtectedRoute>
        } />
        
        {/* Employees */}
        <Route path="/employees" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <Employees />
          </ProtectedRoute>
        } />
        
        {/* Invoices */}
        <Route path="/invoices" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <Invoices />
          </ProtectedRoute>
        } />
        <Route path="/protocols" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <Protocols />
          </ProtectedRoute>
        } />
        
        {/* Banking */}
        <Route path="/banking" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <BankingDashboard />
          </ProtectedRoute>
        } />
        
        {/* CRM */}
        <Route path="/crm" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'employee']}>
            <CRMDashboard />
          </ProtectedRoute>
        } />
        
        {/* VAT Reports */}
        <Route path="/dds-otcheti-deklaracii" element={
          <ProtectedRoute allowedRoles={['admin', 'manager']}>
            <VATReports />
          </ProtectedRoute>
        } />
        <Route path="/vat-reports" element={<Navigate to="/dds-otcheti-deklaracii" replace />} />
        
        {/* Catch all route */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}

export default App;