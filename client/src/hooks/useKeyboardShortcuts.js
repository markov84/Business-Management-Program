import { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';

// Клавишни комбинации
const shortcuts = {
  // Навигация
  'ctrl+shift+d': { path: '/dashboard', description: 'Отваря Dashboard' },
  'ctrl+shift+p': { path: '/products', description: 'Отваря Продукти' },
  'ctrl+shift+i': { path: '/inventory', description: 'Отваря Склад' },
  'ctrl+shift+s': { path: '/sales', description: 'Отваря Продажби' },
  'ctrl+shift+r': { path: '/reports', description: 'Отваря Отчети' },
  'ctrl+shift+c': { path: '/customers', description: 'Отваря Клиенти' },
  'ctrl+shift+o': { path: '/orders', description: 'Отваря Поръчки' },
  'ctrl+shift+t': { path: '/stores', description: 'Отваря Магазини' },
  
  // Действия
  'ctrl+n': { action: 'new', description: 'Ново (зависи от страницата)' },
  'ctrl+f': { action: 'search', description: 'Търсене' },
  'ctrl+e': { action: 'edit', description: 'Редактиране' },
  'ctrl+s': { action: 'save', description: 'Запазване' },
  'escape': { action: 'cancel', description: 'Отказ/Затваряне' },
  
  // Системни
  'ctrl+shift+h': { action: 'help', description: 'Показва тази помощ' },
  'ctrl+shift+m': { action: 'theme', description: 'Превключва тема' },
  'ctrl+shift+n': { action: 'notifications', description: 'Отваря известия' }
};

export const useKeyboardShortcuts = () => {
  const navigate = useNavigate();

  const handleAction = useCallback((action) => {
    switch (action) {
      case 'help':
        // Създаваме помощен прозорец с клавишните комбинации
        const helpContent = Object.entries(shortcuts)
          .map(([key, { description }]) => `${key.toUpperCase()}: ${description}`)
          .join('\n');
        
        toast(
          <div style={{ maxWidth: '400px' }}>
            <h3>Клавишни комбинации</h3>
            <div style={{ fontSize: '12px', whiteSpace: 'pre-line', lineHeight: '1.4' }}>
              {helpContent}
            </div>
          </div>,
          { duration: 8000 }
        );
        break;
      case 'theme':
        // Ще бъде имплементирано с theme context
        document.dispatchEvent(new CustomEvent('toggleTheme'));
        break;
      case 'notifications':
        document.dispatchEvent(new CustomEvent('openNotifications'));
        break;
      case 'search':
        // Фокус на search поле ако съществува
        const searchInput = document.querySelector('[data-search="true"]');
        if (searchInput) {
          searchInput.focus();
        }
        break;
      case 'new':
        // Dispatch custom event за създаване на нов елемент
        document.dispatchEvent(new CustomEvent('newItem'));
        break;
      case 'save':
        // Dispatch custom event за запазване
        document.dispatchEvent(new CustomEvent('saveItem'));
        break;
      case 'edit':
        // Dispatch custom event за редактиране
        document.dispatchEvent(new CustomEvent('editItem'));
        break;
      case 'cancel':
        // Dispatch custom event за отказ
        document.dispatchEvent(new CustomEvent('cancelAction'));
        break;
      default:
        break;
    }
  }, []);

  const handleKeyPress = useCallback((event) => {
    // Игнориране на комбинации когато потребителят пише в input полета
    if (event.target.tagName === 'INPUT' || 
        event.target.tagName === 'TEXTAREA' || 
        event.target.contentEditable === 'true') {
      return;
    }

    // Построяване на ключа
    const key = [
      event.ctrlKey && 'ctrl',
      event.shiftKey && 'shift',
      event.altKey && 'alt',
      event.key.toLowerCase()
    ].filter(Boolean).join('+');

    const shortcut = shortcuts[key];
    
    if (shortcut) {
      event.preventDefault();
      
      if (shortcut.path) {
        navigate(shortcut.path);
        toast.success(`Навигиране към ${shortcut.path}`);
      } else if (shortcut.action) {
        handleAction(shortcut.action);
      }
    }
  }, [navigate, handleAction]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyPress);
    
    return () => {
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [handleKeyPress]);

  return {
    shortcuts
  };
};

export default useKeyboardShortcuts;