import React, { useMemo, useCallback } from 'react';
import {
  BottomNavigation,
  BottomNavigationAction,
  Paper,
  useMediaQuery,
  useTheme
} from '@mui/material';
import {
  SpaceDashboardRounded,
  Inventory2Rounded,
  ReceiptLongRounded,
  PeopleAltRounded,
  AppsRounded
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const MobileBottomNavigation = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const navigationItems = useMemo(() => ([
    {
      label: 'Табло',
      path: '/dashboard',
      icon: SpaceDashboardRounded
    },
    {
      label: 'Продукти',
      path: '/products',
      icon: Inventory2Rounded
    },
    {
      label: 'Поръчки',
      path: '/orders',
      icon: ReceiptLongRounded
    },
    {
      label: 'Клиенти',
      path: '/customers',
      icon: PeopleAltRounded
    },
    {
      label: 'Меню',
      path: '/profile',
      icon: AppsRounded
    }
  ]), []);

  const currentIndex = useMemo(() => {
    const path = location.pathname;
    const index = navigationItems.findIndex(item =>
      path === item.path || path.startsWith(`${item.path}/`)
    );
    return index === -1 ? navigationItems.length - 1 : index;
  }, [location.pathname, navigationItems]);

  const handleNavigationChange = useCallback((event, newValue) => {
    const item = navigationItems[newValue];
    if (item) {
      navigate(item.path);
    }
  }, [navigate, navigationItems]);

  // Don't show on desktop or if user is not authenticated
  if (!isMobile || !user) {
    return null;
  }

  return (
    <Paper 
      sx={{ 
        position: 'fixed', 
        bottom: 0, 
        left: 0, 
        right: 0, 
        zIndex: 1000,
        paddingBottom: 'env(safe-area-inset-bottom)', // Safe area for newer phones
        backdropFilter: 'blur(12px)',
        backgroundColor: 'rgba(18, 18, 18, 0.85)'
      }} 
      elevation={8}
    >
      <BottomNavigation
        value={currentIndex}
        onChange={handleNavigationChange}
        showLabels
        sx={{
          height: 'auto',
          minHeight: 64,
          paddingTop: 1,
          paddingBottom: 1,
          '& .MuiBottomNavigationAction-root': {
            minWidth: 'auto',
            maxWidth: 'none',
            padding: '8px 12px',
            '& .MuiBottomNavigationAction-label': {
              fontSize: '0.75rem',
              marginTop: '4px',
              fontWeight: 500
            }
          }
        }}
      >
        {navigationItems.map((item, index) => {
          const IconComponent = item.icon;
          const isActive = currentIndex === index;
          return (
            <BottomNavigationAction
              key={item.label}
              label={item.label}
              icon={<IconComponent fontSize="medium" />}
              sx={{
                color: isActive ? 'primary.main' : 'text.secondary',
                backgroundColor: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                borderRadius: 2,
                transition: 'all 0.2s ease',
                '& .MuiSvgIcon-root': {
                  transform: isActive ? 'scale(1.12)' : 'scale(0.98)',
                  transition: 'transform 0.2s ease'
                }
              }}
            />
          );
        })}
      </BottomNavigation>
    </Paper>
  );
};

export default MobileBottomNavigation;