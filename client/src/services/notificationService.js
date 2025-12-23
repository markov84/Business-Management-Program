import api from '../services/api';

class NotificationService {
  constructor() {
    this.intervalId = null;
    this.lastCheck = null;
    this.listeners = new Set();
    this.lastStockRequestIds = new Set();
  }

  // Стартиране на автоматичното проверяване
  start(interval = 60000) { // 1 минута по подразбиране
    this.stop(); // Спиране на предишен interval ако съществува
    
    this.intervalId = setInterval(() => {
      this.checkForNewNotifications();
    }, interval);

    // Първоначална проверка
    this.checkForNewNotifications();
  }

  // Спиране на автоматичното проверяване
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  // Добавяне на listener за нови известия
  addListener(callback) {
    this.listeners.add(callback);
    
    // Връщане на функция за премахване на listener
    return () => {
      this.listeners.delete(callback);
    };
  }

  // Известяване на всички listeners
  notifyListeners(notifications) {
    this.listeners.forEach(callback => {
      try {
        callback(notifications);
      } catch (error) {
        console.error('Error in notification listener:', error);
      }
    });
  }

  // Проверка за нови известия
  async checkForNewNotifications() {
    try {
      // Проверка на складови известия
      await this.checkInventoryNotifications();
      
      // Проверка на заявки за стока
      await this.checkStockRequestNotifications();
      
      // Проверка на системни известия
      await this.checkSystemNotifications();
      
      this.lastCheck = new Date();
    } catch (error) {
      console.error('Error checking notifications:', error);
    }
  }

  // Проверка на складови известия
  async checkInventoryNotifications() {
    try {
      const response = await api.post('/api/v1/notifications/check-inventory');
      
      if (response.data.success && response.data.data.length > 0) {
        // Показване на push notifications в браузъра
        this.showBrowserNotifications(response.data.data);
        
        // Известяване на UI компонентите
        this.notifyListeners({
          type: 'inventory',
          notifications: response.data.data
        });
      }
    } catch (error) {
      console.error('Error checking inventory notifications:', error);
    }
  }

  async checkStockRequestNotifications() {
    try {
      const response = await api.get('/api/v1/stock-requests', {
        params: { status: 'pending' }
      });

      const requests = response.data?.data?.requests || [];
      if (requests.length === 0) {
        return;
      }

      const freshRequests = requests.filter((request) => !this.lastStockRequestIds.has(request._id));
      if (freshRequests.length === 0) {
        return;
      }

      const notifications = freshRequests.slice(0, 5).map((request) => ({
        _id: request._id,
        title: 'Нова заявка за стока',
        message: `${request.productName} • ${request.quantity} бр. (${request.store?.name || request.storeName || 'Централен склад'})`,
        type: 'stock_request',
        requestId: request._id,
        priority: request.priority,
        createdAt: request.createdAt || request.updatedAt || new Date().toISOString(),
        link: '/requests'
      }));

      this.lastStockRequestIds = new Set(requests.map((request) => request._id));

      this.showBrowserNotifications(notifications);
      this.notifyListeners({
        type: 'stock_request',
        notifications,
        raw: requests
      });
    } catch (error) {
      console.error('Error checking stock requests notifications:', error);
    }
  }

  // Проверка на системни известия
  async checkSystemNotifications() {
    try {
      // Тук можете да добавите проверки за:
      // - Неуспешни трансфери
      // - Системни грешки
      // - Backup статус
      // - Performance предупреждения
      
      const systemChecks = [
        this.checkFailedTransfers(),
        this.checkSystemHealth(),
        this.checkBackupStatus()
      ];

      const results = await Promise.allSettled(systemChecks);
      const notifications = results
        .filter(result => result.status === 'fulfilled' && result.value.length > 0)
        .flatMap(result => result.value);

      if (notifications.length > 0) {
        this.showBrowserNotifications(notifications);
        this.notifyListeners({
          type: 'system',
          notifications: notifications
        });
      }
    } catch (error) {
      console.error('Error checking system notifications:', error);
    }
  }

  // Проверка за неуспешни трансфери
  async checkFailedTransfers() {
    try {
      const response = await api.get('/api/v1/transfers?status=failed&limit=5');
      
      if (response.data.success && response.data.data.transfers.length > 0) {
        return response.data.data.transfers.map(transfer => ({
          title: 'Неуспешен трансфер',
          message: `Трансфер ${transfer.transferId} е неуспешен`,
          type: 'system',
          transferId: transfer._id
        }));
      }
      
      return [];
    } catch (error) {
      return [];
    }
  }

  // Проверка на системното здраве
  async checkSystemHealth() {
    try {
      const response = await api.get('/api/v1/health');
      
      if (response.data.success) {
        const notifications = [];
        
        // Проверка на базата данни
        if (response.data.database?.status !== 'connected') {
          notifications.push({
            title: 'Проблем с базата данни',
            message: 'Връзката с базата данни е прекъсната',
            type: 'critical_system'
          });
        }

        // Проверка на паметта
        if (response.data.memory?.usage > 0.9) {
          const memPercent = Number(((response.data.memory?.usage || 0) * 100));
          const memPercentFixed = Number(memPercent || 0);
          notifications.push({
            title: 'Висока употреба на памет',
            message: `Паметта е ${memPercentFixed.toFixed(1)}% използвана`,
            type: 'system'
          });
        }

        return notifications;
      }
      
      return [];
    } catch (error) {
      return [{
        title: 'Системна грешка',
        message: 'Неуспешна проверка на системното здраве',
        type: 'system'
      }];
    }
  }

  // Проверка на backup статуса
  async checkBackupStatus() {
    try {
      // Симулирана проверка - заменете с реална логика
      const lastBackup = localStorage.getItem('lastBackup');
      
      if (!lastBackup) {
        return [{
          title: 'Липсва backup',
          message: 'Няма направени backup-и на системата',
          type: 'system'
        }];
      }

      const lastBackupDate = new Date(lastBackup);
      const daysSinceBackup = (new Date() - lastBackupDate) / (1000 * 60 * 60 * 24);
      
      if (daysSinceBackup > 7) {
        return [{
          title: 'Остарял backup',
          message: `Последният backup е от преди ${Math.floor(daysSinceBackup)} дни`,
          type: 'system'
        }];
      }
      
      return [];
    } catch (error) {
      return [];
    }
  }

  // Показване на browser push notifications
  showBrowserNotifications(notifications) {
    // Проверка дали браузърът поддържа notifications
    if (!('Notification' in window)) {
      return;
    }

    // Проверка на разрешенията
    if (Notification.permission !== 'granted') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          this.displayNotifications(notifications);
        }
      });
    } else {
      this.displayNotifications(notifications);
    }
  }

  // Показване на конкретните notifications
  displayNotifications(notifications) {
    notifications.forEach(notification => {
      const options = {
        body: notification.message,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: notification.type,
        requireInteraction: notification.type === 'critical_stock'
        // actions са позволени само за ServiceWorkerRegistration.showNotification()
      };

      const browserNotification = new Notification(notification.title, options);
      
      browserNotification.onclick = () => {
        window.focus();
        
        // Навигиране към релевантната страница
        if (notification.type.includes('stock_request')) {
          window.location.href = '/requests';
        } else if (notification.type.includes('stock')) {
          window.location.href = '/inventory';
        } else if (notification.type === 'system') {
          window.location.href = '/dashboard';
        }
        
        browserNotification.close();
      };

      // Автоматично затваряне след 5 секунди
      setTimeout(() => {
        browserNotification.close();
      }, 5000);
    });
  }

  // Заявка на разрешение за notifications
  async requestPermission() {
    if (!('Notification' in window)) {
      console.log('Този браузър не поддържа notifications');
      return false;
    }

    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  // Тестване на notification system
  async testNotification() {
    const testNotifications = [
      {
        title: 'Тестово известие',
        message: 'Това е тест на системата за известия',
        type: 'system'
      }
    ];

    this.showBrowserNotifications(testNotifications);
    this.notifyListeners({
      type: 'test',
      notifications: testNotifications
    });
  }
}

// Singleton instance
const notificationService = new NotificationService();

export default notificationService;