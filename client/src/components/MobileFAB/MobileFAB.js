import React, { useState } from 'react';
import {
  SpeedDial,
  SpeedDialAction,
  SpeedDialIcon,
  useMediaQuery,
  useTheme,
  Box
} from '@mui/material';
import {
  ShoppingCart,
  Person,
  Lightbulb,
  Store,
  Assessment,
  Receipt,
  Inventory
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const MobileFAB = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  // Don't show on desktop or if user is not authenticated
  if (!isMobile || !user) {
    return null;
  }

  const actions = [
    {
      icon: <ShoppingCart />,
      name: 'Нова поръчка',
      action: () => navigate('/orders/create'),
      roles: ['admin', 'manager', 'employee']
    },
    {
      icon: <Person />,
      name: 'Нов клиент',
      action: () => navigate('/customers/create'),
      roles: ['admin', 'manager', 'employee']
    },
    {
      icon: <Lightbulb />,
      name: 'Нов продукт',
      action: () => navigate('/products/create'),
      roles: ['admin', 'manager']
    },
    {
      icon: <Store />,
      name: 'Нов магазин',
      action: () => navigate('/stores/create'),
      roles: ['admin']
    },
    {
      icon: <Inventory />,
      name: 'Склад',
      action: () => navigate('/inventory'),
      roles: ['admin', 'manager']
    },
    {
      icon: <Assessment />,
      name: 'Отчети',
      action: () => navigate('/reports'),
      roles: ['admin', 'manager']
    },
    {
      icon: <Receipt />,
      name: 'Фактури',
      action: () => navigate('/invoices'),
      roles: ['admin', 'manager', 'employee']
    }
  ].filter(action => action.roles.includes(user?.role));

  const handleActionClick = (action) => {
    action();
    setOpen(false);
  };

  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 80, // Above bottom navigation
        right: 16,
        zIndex: 1000
      }}
    >
      <SpeedDial
        ariaLabel="Бързи действия"
        icon={<SpeedDialIcon />}
        onClose={() => setOpen(false)}
        onOpen={() => setOpen(true)}
        open={open}
        direction="up"
        sx={{
          '& .MuiFab-primary': {
            backgroundColor: 'primary.main',
            '&:hover': {
              backgroundColor: 'primary.dark'
            }
          }
        }}
      >
        {actions.map((action) => (
          <SpeedDialAction
            key={action.name}
            icon={action.icon}
            tooltipTitle={action.name}
            tooltipPlacement="left"
            onClick={() => handleActionClick(action.action)}
            sx={{
              '& .MuiSpeedDialAction-fab': {
                backgroundColor: 'background.paper',
                color: 'primary.main',
                '&:hover': {
                  backgroundColor: 'primary.main',
                  color: 'white'
                }
              }
            }}
          />
        ))}
      </SpeedDial>
    </Box>
  );
};

export default MobileFAB;