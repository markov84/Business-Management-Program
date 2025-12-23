import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Grid,
  Alert,
  Card,
  CardContent,
  Divider
} from '@mui/material';
import {
  NotificationsActive as NotificationsIcon,
  Science as TestIcon,
  PlayArrow as PlayIcon,
  Stop as StopIcon,
  Settings as SettingsIcon
} from '@mui/icons-material';
import notificationService from '../../services/notificationService';

const NotificationTest = () => {
  const [isServiceRunning, setIsServiceRunning] = useState(false);
  const [lastTestResult, setLastTestResult] = useState(null);
  const [permissionStatus, setPermissionStatus] = useState(
    Notification?.permission || 'default'
  );

  const requestNotificationPermission = async () => {
    const granted = await notificationService.requestPermission();
    setPermissionStatus(granted ? 'granted' : 'denied');
  };

  const startNotificationService = () => {
    notificationService.start(30000); // Проверка на всеки 30 секунди
    setIsServiceRunning(true);
  };

  const stopNotificationService = () => {
    notificationService.stop();
    setIsServiceRunning(false);
  };

  const testNotification = async () => {
    try {
      await notificationService.testNotification();
      setLastTestResult({
        type: 'success',
        message: 'Тестовото известие е изпратено успешно!'
      });
    } catch (error) {
      setLastTestResult({
        type: 'error',
        message: 'Грешка при тест: ' + (error?.message || 'Неизвестна грешка')
      });
    }
  };

  const triggerLowStockCheck = async () => {
    try {
      // Симулиране на проверка за нисък запас
      const mockNotifications = [
        {
          title: 'Нисък запас - ТЕСТ',
          message: 'Тестов продукт има само 5 броя в наличност',
          type: 'low_stock'
        }
      ];

      notificationService.showBrowserNotifications(mockNotifications);
      
      setLastTestResult({
        type: 'info',
        message: 'Симулирано известие за нисък запас'
      });
    } catch (error) {
      setLastTestResult({
        type: 'error',
        message: 'Грешка при симулация: ' + (error?.message || 'Неизвестна грешка')
      });
    }
  };

  const triggerCriticalStockCheck = async () => {
    try {
      const mockNotifications = [
        {
          title: 'КРИТИЧЕН запас - ТЕСТ',
          message: 'Тестов продукт има само 1 брой в наличност!',
          type: 'critical_stock'
        }
      ];

      notificationService.showBrowserNotifications(mockNotifications);
      
      setLastTestResult({
        type: 'warning',
        message: 'Симулирано критично известие за запас'
      });
    } catch (error) {
      setLastTestResult({
        type: 'error',
        message: 'Грешка при симулация: ' + (error?.message || 'Неизвестна грешка')
      });
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
        <TestIcon sx={{ mr: 2, verticalAlign: 'middle' }} />
        Тест на системата за известия
      </Typography>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        Тази страница ви позволява да тествате функционалността на системата за автоматични известия.
      </Typography>

      <Grid container spacing={3}>
        {/* Статус */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <SettingsIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                Статус на системата
              </Typography>
              
              <Box sx={{ my: 2 }}>
                <Typography variant="body2" gutterBottom>
                  <strong>Разрешение за известия:</strong>{' '}
                  <Alert 
                    severity={
                      permissionStatus === 'granted' ? 'success' : 
                      permissionStatus === 'denied' ? 'error' : 'warning'
                    }
                    sx={{ display: 'inline-flex', py: 0, px: 1, minHeight: 'auto' }}
                  >
                    {
                      permissionStatus === 'granted' ? 'Разрешено' : 
                      permissionStatus === 'denied' ? 'Отказано' : 'Не е заявено'
                    }
                  </Alert>
                </Typography>
              </Box>

              <Box sx={{ my: 2 }}>
                <Typography variant="body2" gutterBottom>
                  <strong>Автоматична служба:</strong>{' '}
                  <Alert 
                    severity={isServiceRunning ? 'success' : 'warning'}
                    sx={{ display: 'inline-flex', py: 0, px: 1, minHeight: 'auto' }}
                  >
                    {isServiceRunning ? 'Работи' : 'Спряна'}
                  </Alert>
                </Typography>
              </Box>

              <Divider sx={{ my: 2 }} />

              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                {permissionStatus !== 'granted' && (
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={requestNotificationPermission}
                    startIcon={<NotificationsIcon />}
                  >
                    Заяви разрешение
                  </Button>
                )}
                
                {!isServiceRunning ? (
                  <Button
                    variant="contained"
                    color="success"
                    onClick={startNotificationService}
                    startIcon={<PlayIcon />}
                  >
                    Стартирай служба
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    color="error"
                    onClick={stopNotificationService}
                    startIcon={<StopIcon />}
                  >
                    Спри служба
                  </Button>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Тестове */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <TestIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                Тестване на известия
              </Typography>

              {lastTestResult && (
                <Alert severity={lastTestResult.type} sx={{ mb: 2 }}>
                  {lastTestResult.message}
                </Alert>
              )}

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Button
                  variant="outlined"
                  onClick={testNotification}
                  disabled={permissionStatus !== 'granted'}
                  fullWidth
                >
                  Тест на основното известие
                </Button>

                <Button
                  variant="outlined"
                  color="warning"
                  onClick={triggerLowStockCheck}
                  disabled={permissionStatus !== 'granted'}
                  fullWidth
                >
                  Симулирай нисък запас
                </Button>

                <Button
                  variant="outlined"
                  color="error"
                  onClick={triggerCriticalStockCheck}
                  disabled={permissionStatus !== 'granted'}
                  fullWidth
                >
                  Симулирай критичен запас
                </Button>
              </Box>

              {permissionStatus !== 'granted' && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
                  * Тестовете са неактивни докато не се разреши достъпът до известия
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Инструкции */}
        <Grid item xs={12}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              📋 Инструкции за тестване
            </Typography>
            
            <Typography variant="body2" paragraph>
              <strong>1.</strong> Първо заявете разрешение за известия от браузъра
            </Typography>
            
            <Typography variant="body2" paragraph>
              <strong>2.</strong> Стартирайте автоматичната служба за проверка
            </Typography>
            
            <Typography variant="body2" paragraph>
              <strong>3.</strong> Използвайте тестовите бутони за симулиране на различни типове известия
            </Typography>
            
            <Typography variant="body2" paragraph>
              <strong>4.</strong> Проверете дали известията се появяват като browser notifications и в NotificationCenter в горния десен ъгъл
            </Typography>

            <Alert severity="info" sx={{ mt: 2 }}>
              <strong>Забележка:</strong> В реална среда, системата автоматично ще проверява за нисък запас, 
              критични състояния и други събития всяка минута, без да е нужна намеса от потребителя.
            </Alert>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default NotificationTest;