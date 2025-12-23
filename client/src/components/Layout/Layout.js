import React from 'react';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  useTheme,
  useMediaQuery,
  Avatar,
  Menu,
  MenuItem,
  Divider
} from '@mui/material';
import {
  SpaceDashboardRounded,
  TipsAndUpdatesRounded,
  StorefrontRounded,
  PeopleAltRounded,
  ShoppingBagRounded,
  BadgeRounded,
  Settings,
  Menu as MenuIcon,
  AccountCircle,
  Logout,
  Inventory2Rounded,
  PointOfSaleRounded,
  InsightsRounded,
  CompareArrowsRounded,
  Brightness4,
  Brightness7,
  ReceiptLongRounded,
  AccountBalanceRounded,
  ContactPhoneRounded,
  RequestQuoteRounded,
  AssignmentTurnedInRounded,
  DescriptionRounded
} from '@mui/icons-material';
import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme as useCustomTheme } from '../../context/ThemeContext';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import NotificationCenter from '../NotificationCenter/NotificationCenter';
import MobileBottomNavigation from '../MobileBottomNavigation/MobileBottomNavigation';
import MobileFAB from '../MobileFAB/MobileFAB';

const drawerWidth = 280;

const menuItems = [
  {
    text: 'Табло',
    icon: <SpaceDashboardRounded />,
    path: '/dashboard',
    roles: ['admin', 'manager', 'employee']
  },
  {
    text: 'Продукти',
    icon: <TipsAndUpdatesRounded />,
    path: '/products',
    roles: ['admin', 'manager', 'employee', 'guest']
  },
  {
    text: 'Склад',
    icon: <Inventory2Rounded />,
    path: '/inventory',
    roles: ['admin', 'manager']
  },
  {
    text: 'Трансфери',
    icon: <CompareArrowsRounded />,
    path: '/transfers',
    roles: ['admin', 'manager']
  },
  {
    text: 'Заявки',
    icon: <AssignmentTurnedInRounded />,
    path: '/requests',
    roles: ['admin', 'manager', 'employee', 'guest']
  },
  {
    text: 'Продажби',
    icon: <PointOfSaleRounded />,
    path: '/sales',
    roles: ['admin', 'manager', 'employee', 'guest']
  },
  {
    text: 'Отчети',
    icon: <InsightsRounded />,
    path: '/reports',
    roles: ['admin', 'manager', 'guest']
  },
  {
    text: 'Магазини',
    icon: <StorefrontRounded />,
    path: '/stores',
    roles: ['admin', 'manager', 'employee','guest']
  },
  {
    text: 'Клиенти',
    icon: <PeopleAltRounded />,
    path: '/customers',
    roles: ['admin', 'manager', 'employee', 'guest']
  },
  {
    text: 'Поръчки',
    icon: <ShoppingBagRounded />,
    path: '/orders',
    roles: ['admin', 'manager', 'employee', 'guest']
  },
  {
    text: 'Служители',
    icon: <BadgeRounded />,
    path: '/employees',
    roles: ['admin', 'manager']
  },
  {
    text: 'Фактури',
    icon: <ReceiptLongRounded />,
    path: '/invoices',
    roles: ['admin', 'manager', 'employee']
  },
  {
    text: 'Протоколи',
    icon: <DescriptionRounded />,
    path: '/protocols',
    roles: ['admin', 'manager', 'employee']
  },
  {
    text: 'Банкови Операции',
    icon: <AccountBalanceRounded />,
    path: '/banking',
    roles: ['admin', 'manager']
  },
  {
    text: 'CRM',
    icon: <ContactPhoneRounded />,
    path: '/crm',
    roles: ['admin', 'manager', 'employee']
  },
  {
    text: 'ДДС отчети и декларации',
    icon: <RequestQuoteRounded />,
    path: '/dds-otcheti-deklaracii',
    roles: ['admin', 'manager']
  }
];

const Layout = ({ children }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isSmallMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, roleLabel } = useAuth();
  const { darkMode, toggleDarkMode } = useCustomTheme();
  
  // Инициализиране на клавишни комбинации
  useKeyboardShortcuts();

  const isMenuItemActive = (item) => {
    const [itemPath, itemQuery] = item.path.split('?');
    if (location.pathname !== itemPath) {
      return false;
    }
    if (!itemQuery) {
      return true;
    }
    return location.search === `?${itemQuery}`;
  };

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleProfileMenuOpen = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleProfileMenuClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = () => {
    logout();
    handleProfileMenuClose();
    navigate('/login');
  };

  const handleNavigate = (path) => {
    navigate(path);
    if (isMobile) {
      setMobileOpen(false);
    }
  };

  const formattedRoleLabel = roleLabel ? roleLabel.charAt(0).toUpperCase() + roleLabel.slice(1) : 'Потребител';

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Logo Section */}
      <Box
        sx={{
          p: 3,
          background: 'linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)',
          color: 'white'
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 'bold', textAlign: 'center' }}>
          💡 Business Management System
        </Typography>
        <Typography variant="body2" sx={{ textAlign: 'center', opacity: 0.8, mt: 0.5 }}>
          Управление на магазини
        </Typography>
      </Box>

      {/* Navigation Menu */}
      <List sx={{ flexGrow: 1, px: 1 }}>
        {menuItems
          .filter(item => item.roles.includes(user?.role))
          .map((item) => {
            const isActive = isMenuItemActive(item);
            return (
              <ListItem key={item.text} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton
                  onClick={() => handleNavigate(item.path)}
                  sx={{
                    borderRadius: 2,
                    backgroundColor: isActive ? 'primary.main' : 'transparent',
                    color: isActive ? 'white' : 'inherit',
                    '&:hover': {
                      backgroundColor: isActive ? 'primary.dark' : 'action.hover',
                    },
                    py: isMobile ? 2 : 1.5, // Larger touch targets on mobile
                    minHeight: isMobile ? 56 : 'auto', // Better touch target size
                    px: 2
                  }}
                >
                  <ListItemIcon sx={{ 
                    color: isActive ? 'white' : 'primary.main',
                    minWidth: isMobile ? 48 : 40 // Larger icon spacing on mobile
                  }}>
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText 
                    primary={item.text}
                    primaryTypographyProps={{
                      fontSize: isMobile ? '1rem' : '0.95rem', // Larger text on mobile
                      fontWeight: isActive ? 600 : 500
                    }}
                  />
                </ListItemButton>
              </ListItem>
            );
          })}
      </List>

      {/* User Info Section */}
      <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
        <Box sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          p: 1,
          borderRadius: 2,
          backgroundColor: 'grey.50'
        }}>
          <Avatar sx={{ width: 32, height: 32, mr: 1.5, bgcolor: 'primary.main' }}>
            {user?.firstName?.charAt(0) || 'U'}
          </Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
              {user?.firstName} {user?.lastName}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {formattedRoleLabel}
            </Typography>
            <Box sx={{ mt: 1 }}>
              <IconButton color="error" onClick={handleLogout} size="small">
                <Logout />
                <Typography sx={{ ml: 1, fontWeight: 600, fontSize: '0.95rem' }}>Изход</Typography>
              </IconButton>
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );

  return (
    <>
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* App Bar */}
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          backgroundColor: 'background.paper',
          color: 'text.primary',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1, color: 'text.primary', fontWeight: 600 }}>
            {menuItems.find((item) => isMenuItemActive(item))?.text || 'Табло'}
          </Typography>

          {/* Header Actions */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <NotificationCenter />
            
            <IconButton color="inherit" onClick={toggleDarkMode}>
              {darkMode ? <Brightness7 /> : <Brightness4 />}
            </IconButton>
            
            <IconButton onClick={handleProfileMenuOpen} color="inherit">
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main' }}>
                {user?.firstName?.charAt(0) || 'U'}
              </Avatar>
            </IconButton>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Profile Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleProfileMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={() => { handleNavigate('/profile'); handleProfileMenuClose(); }}>
          <ListItemIcon><AccountCircle /></ListItemIcon>
          Профил
        </MenuItem>
        <MenuItem onClick={() => { handleNavigate('/settings'); handleProfileMenuClose(); }}>
          <ListItemIcon><Settings /></ListItemIcon>
          Настройки
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleLogout}>
          <ListItemIcon><Logout /></ListItemIcon>
          Изход
        </MenuItem>
      </Menu>

      {/* Drawer */}
      <Box
        component="nav"
        sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ 
            keepMounted: true, // Better mobile performance
            disableScrollLock: true // Prevent body scroll lock
          }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { 
              boxSizing: 'border-box', 
              width: isSmallMobile ? '85vw' : drawerWidth, // Responsive width
              maxWidth: drawerWidth
            },
            // Improved mobile drawer backdrop
            '& .MuiBackdrop-root': {
              backgroundColor: 'rgba(0, 0, 0, 0.3)'
            }
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${drawerWidth}px)` },
          minHeight: '100vh',
          backgroundColor: 'grey.50',
          // Mobile-friendly safe areas
          paddingTop: { xs: 'env(safe-area-inset-top)', md: 0 },
          paddingLeft: { xs: 'env(safe-area-inset-left)', md: 0 },
          paddingRight: { xs: 'env(safe-area-inset-right)', md: 0 },
          paddingBottom: { xs: 'env(safe-area-inset-bottom)', md: 0 }
        }}
      >
        <Toolbar sx={{ 
          minHeight: { xs: 56, sm: 64 }, // Responsive toolbar height
          px: { xs: 1, sm: 2, md: 3 } // Responsive padding
        }} />
        <Box sx={{ 
          p: { xs: 1, sm: 2, md: 3 }, // Responsive padding
          pb: { xs: 10, md: 3 } // Extra bottom padding on mobile for bottom navigation
        }}>
          {children}
        </Box>
      </Box>
    </Box>
    
    {/* Mobile Bottom Navigation */}
    <MobileBottomNavigation />
    
    {/* Mobile FAB for quick actions */}
    <MobileFAB />
    </>
  );
};

export default Layout;