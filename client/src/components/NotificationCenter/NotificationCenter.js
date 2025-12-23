import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Badge,
  IconButton,
  Menu,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Switch,
  FormControlLabel,
  TextField,
  Grid,
  Paper
} from '@mui/material';
import {
  Notifications as NotificationsIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  CheckCircle as SuccessIcon,
  Inventory as InventoryIcon,
  Schedule as ScheduleIcon,
  Settings as SettingsIcon,
  Clear as ClearIcon,
  MarkAsUnread as MarkAsUnreadIcon,
  CheckCircle
} from '@mui/icons-material';
import api from '../../services/api';
import notificationService from '../../services/notificationService';

const NotificationCenter = () => {
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState({
    lowStockEnabled: true,
    lowStockThreshold: 10,
    criticalStockEnabled: true,
    criticalStockThreshold: 5,
    expiringProductsEnabled: true,
    expiringDays: 30,
    emailNotifications: true,
    pushNotifications: true,
    dailyReports: false
  });
  const [selectedNotification, setSelectedNotification] = useState(null);

  const computeUnread = (items) => items.filter((n) => !n.read).length;

  const updateNotificationList = useCallback((updater) => {
    setNotifications((prev) => {
      const base = Array.isArray(prev) ? prev : [];
      const next = typeof updater === 'function' ? updater(base) : (Array.isArray(updater) ? updater : []);
      setUnreadCount(computeUnread(next));
      return next;
    });
  }, []);

  const handleServiceNotifications = useCallback((payload) => {
    if (!payload || !Array.isArray(payload.notifications) || payload.notifications.length === 0) {
      return;
    }

    const normalized = payload.notifications.map((notification) => {
      if (payload.type === 'stock_request') {
        const id = notification._id || notification.requestId || `stock_request_${Date.now()}`;
        return {
          ...notification,
          _id: id,
          title: notification.title || 'Нова заявка за стока',
          message: notification.message,
          type: 'stock_request',
          read: false,
          createdAt: notification.createdAt || new Date().toISOString(),
          link: notification.link || '/requests'
        };
      }

      const fallbackId = `${payload.type || 'system'}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      return {
        ...notification,
        _id: notification._id || fallbackId,
        type: notification.type || payload.type || 'system',
        read: false,
        createdAt: notification.createdAt || new Date().toISOString()
      };
    });

    updateNotificationList((prev) => {
      const existingIds = new Set(prev.map((n) => n._id));
      const merged = [
        ...normalized.filter((n) => !existingIds.has(n._id)),
        ...prev
      ];

      return merged.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    });
  }, [updateNotificationList]);

  useEffect(() => {
    fetchNotifications();
    fetchNotificationSettings();
    
    // Проверка за нови нотификации на всеки 30 секунди
    const interval = setInterval(fetchNotifications, 30000);
    const unsubscribe = notificationService.addListener(handleServiceNotifications);
    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, [handleServiceNotifications]);

  const fetchNotifications = async () => {
    try {
      const response = await api.get('/api/v1/notifications');
      if (response.data.success) {
        const notifs = response.data.data;
        updateNotificationList(notifs);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const fetchNotificationSettings = async () => {
    try {
      const response = await api.get('/api/v1/notifications/settings');
      if (response.data.success) {
        setSettings(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching notification settings:', error);
    }
  };

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const markAsRead = async (notificationId) => {
    if (!notificationId) return;
    updateNotificationList((prev) => prev.map((n) => (n._id === notificationId ? { ...n, read: true } : n)));
    try {
      await api.patch(`/api/v1/notifications/${notificationId}/read`);
    } catch (error) {
      console.error('Error marking notification as read:', error);
      fetchNotifications();
    }
  };

  const markAllAsRead = async () => {
    updateNotificationList((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await api.patch('/api/v1/notifications/read-all');
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      fetchNotifications();
    }
  };

  const deleteNotification = async (notificationId) => {
    if (!notificationId) return;
    updateNotificationList((prev) => prev.filter((n) => n._id !== notificationId));
    try {
      await api.delete(`/api/v1/notifications/${notificationId}`);
    } catch (error) {
      console.error('Error deleting notification:', error);
      fetchNotifications();
    }
  };

  const clearAllNotifications = async () => {
    updateNotificationList([]);
    try {
      await api.delete('/api/v1/notifications/clear-all');
    } catch (error) {
      console.error('Error clearing notifications:', error);
      fetchNotifications();
    }
  };

  const saveSettings = async () => {
    try {
      await api.put('/api/v1/notifications/settings', settings);
      setSettingsOpen(false);
      // Показване на success message
    } catch (error) {
      console.error('Error saving notification settings:', error);
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'low_stock':
        return <WarningIcon color="warning" />;
      case 'critical_stock':
        return <ErrorIcon color="error" />;
      case 'expiring':
        return <ScheduleIcon color="info" />;
      case 'stock_request':
        return <InventoryIcon color="primary" />;
      case 'system':
        return <InfoIcon color="info" />;
      case 'success':
        return <SuccessIcon color="success" />;
      default:
        return <NotificationsIcon />;
    }
  };

  const getNotificationColor = (type) => {
    switch (type) {
      case 'low_stock':
        return 'warning';
      case 'critical_stock':
        return 'error';
      case 'expiring':
        return 'info';
      case 'stock_request':
        return 'primary';
      case 'system':
        return 'info';
      case 'success':
        return 'success';
      default:
        return 'default';
    }
  };

  const formatTime = (timestamp) => {
    const now = new Date();
    const notificationTime = new Date(timestamp);
    const diffMs = now - notificationTime;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Току-що';
    if (diffMins < 60) return `Преди ${diffMins} мин.`;
    if (diffHours < 24) return `Преди ${diffHours} ч.`;
    if (diffDays < 7) return `Преди ${diffDays} дни`;
    return notificationTime.toLocaleDateString('bg-BG');
  };

  const handleNavigateToLink = (link) => {
    if (!link) return;
    handleClose();
    navigate(link);
  };

  const handleNotificationClick = async (notification) => {
    if (!notification) return;
    if (!notification.read) {
      await markAsRead(notification._id);
    }

    if (notification.link) {
      handleNavigateToLink(notification.link);
      return;
    }

    handleClose();
    setSelectedNotification(notification);
  };

  const closeNotificationDetails = () => setSelectedNotification(null);

  return (
    <>
      <IconButton
        color="inherit"
        onClick={handleClick}
        sx={{ mr: 2 }}
      >
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        PaperProps={{
          sx: { width: 360, maxHeight: 500 }
        }}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">
              Известия ({unreadCount})
            </Typography>
            <Box>
              <IconButton 
                size="small" 
                onClick={() => setSettingsOpen(true)}
                title="Настройки"
              >
                <SettingsIcon />
              </IconButton>
              {unreadCount > 0 && (
                <IconButton 
                  size="small" 
                  onClick={markAllAsRead}
                  title="Маркирай всички като прочетени"
                >
                  <MarkAsUnreadIcon />
                </IconButton>
              )}
              <IconButton 
                size="small" 
                onClick={clearAllNotifications}
                title="Изчисти всички"
              >
                <ClearIcon />
              </IconButton>
            </Box>
          </Box>
        </Box>

        {notifications.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <NotificationsIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
            <Typography color="text.secondary">
              Няма нови известия
            </Typography>
          </Box>
        ) : (
          <List sx={{ p: 0, maxHeight: 400, overflow: 'auto' }}>
            {notifications.map((notification) => (
              <ListItem
                key={notification._id}
                button
                onClick={() => handleNotificationClick(notification)}
                sx={{
                  backgroundColor: notification.read ? 'transparent' : 'action.hover',
                  borderLeft: notification.read ? 'none' : `4px solid`,
                  borderLeftColor: `${getNotificationColor(notification.type)}.main`,
                  cursor: 'pointer'
                }}
              >
                <ListItemIcon>
                  {getNotificationIcon(notification.type)}
                </ListItemIcon>
                <ListItemText
                  primaryTypographyProps={{ component: 'div' }}
                  secondaryTypographyProps={{ component: 'div' }}
                  primary={
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <Typography variant="body2" sx={{ fontWeight: notification.read ? 'normal' : 'bold' }}>
                        {notification.title}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                        {!notification.read && (
                          <IconButton
                            size="small"
                            onClick={(event) => {
                              event.stopPropagation();
                              markAsRead(notification._id);
                            }}
                            title="Маркирай като прочетено"
                          >
                            <CheckCircle fontSize="small" />
                          </IconButton>
                        )}
                        <IconButton
                          size="small"
                          onClick={(event) => {
                            event.stopPropagation();
                            deleteNotification(notification._id);
                          }}
                          title="Изтрий"
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {notification.message}
                      </Typography>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Chip
                          label={notification.type.replace('_', ' ').toUpperCase()}
                          size="small"
                          color={getNotificationColor(notification.type)}
                          variant="outlined"
                        />
                        <Typography variant="caption" color="text.secondary">
                          {formatTime(notification.createdAt)}
                        </Typography>
                      </Box>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        )}

        {notifications.length > 5 && (
          <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
            <Button
              fullWidth
              variant="text"
              onClick={() => {
                handleClose();
                // Navigate to full notifications page
              }}
            >
              Виж всички известия
            </Button>
          </Box>
        )}
      </Menu>

      <Dialog
        open={Boolean(selectedNotification)}
        onClose={closeNotificationDetails}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {selectedNotification?.title || 'Детайли за известие'}
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            {selectedNotification?.type?.replace('_', ' ').toUpperCase()}
          </Typography>
          <Typography variant="body1" sx={{ mb: 2 }}>
            {selectedNotification?.message}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Получено: {selectedNotification ? new Date(selectedNotification.createdAt).toLocaleString('bg-BG') : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          {selectedNotification?.link && (
            <Button
              onClick={() => {
                const link = selectedNotification.link;
                closeNotificationDetails();
                handleNavigateToLink(link);
              }}
              variant="contained"
            >
              Отвори свързан екран
            </Button>
          )}
          <Button onClick={closeNotificationDetails}>Затвори</Button>
        </DialogActions>
      </Dialog>

      {/* Настройки Dialog */}
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <SettingsIcon sx={{ mr: 1 }} />
            Настройки за известия
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            {/* Складови известия */}
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  <InventoryIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                  Складови известия
                </Typography>
                
                <Box sx={{ mb: 2 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={settings.lowStockEnabled}
                        onChange={(e) => setSettings(prev => ({
                          ...prev,
                          lowStockEnabled: e.target.checked
                        }))}
                      />
                    }
                    label="Известия за нисък запас"
                  />
                  {settings.lowStockEnabled && (
                    <TextField
                      size="small"
                      type="number"
                      label="Праг за нисък запас"
                      value={settings.lowStockThreshold}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        lowStockThreshold: parseInt(e.target.value)
                      }))}
                      sx={{ ml: 2, width: 150 }}
                    />
                  )}
                </Box>

                <Box sx={{ mb: 2 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={settings.criticalStockEnabled}
                        onChange={(e) => setSettings(prev => ({
                          ...prev,
                          criticalStockEnabled: e.target.checked
                        }))}
                      />
                    }
                    label="Известия за критично нисък запас"
                  />
                  {settings.criticalStockEnabled && (
                    <TextField
                      size="small"
                      type="number"
                      label="Праг за критичен запас"
                      value={settings.criticalStockThreshold}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        criticalStockThreshold: parseInt(e.target.value)
                      }))}
                      sx={{ ml: 2, width: 150 }}
                    />
                  )}
                </Box>

                <Box>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={settings.expiringProductsEnabled}
                        onChange={(e) => setSettings(prev => ({
                          ...prev,
                          expiringProductsEnabled: e.target.checked
                        }))}
                      />
                    }
                    label="Известия за изтичащи продукти"
                  />
                  {settings.expiringProductsEnabled && (
                    <TextField
                      size="small"
                      type="number"
                      label="Дни преди изтичане"
                      value={settings.expiringDays}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        expiringDays: parseInt(e.target.value)
                      }))}
                      sx={{ ml: 2, width: 150 }}
                    />
                  )}
                </Box>
              </Paper>
            </Grid>

            {/* Канали за доставка */}
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Канали за доставка
                </Typography>
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.pushNotifications}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        pushNotifications: e.target.checked
                      }))}
                    />
                  }
                  label="Push известия в браузъра"
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.emailNotifications}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        emailNotifications: e.target.checked
                      }))}
                    />
                  }
                  label="Email известия"
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.dailyReports}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        dailyReports: e.target.checked
                      }))}
                    />
                  }
                  label="Дневни отчети по email"
                />
              </Paper>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>
            Отказ
          </Button>
          <Button onClick={saveSettings} variant="contained">
            Запази
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default NotificationCenter;