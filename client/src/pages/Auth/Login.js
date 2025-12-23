import React, { useState } from 'react';
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  InputAdornment,
  IconButton,
  Divider,
  Card,
  CardContent
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Email,
  Lock,
  Lightbulb
} from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const OBSERVER_LOGIN = process.env.REACT_APP_OBSERVER_LOGIN || 'guest';
const OBSERVER_PASSWORD = process.env.REACT_APP_OBSERVER_PASSWORD || 'guest123';
const ADMIN_GUEST_LOGIN = process.env.REACT_APP_ADMIN_GUEST_LOGIN || 'Admin guest';
const ADMIN_GUEST_PASSWORD = process.env.REACT_APP_ADMIN_GUEST_PASSWORD || '';

const Login = () => {
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();

  // Force clear form whenever we navigate to login page
  React.useEffect(() => {
    const clearForm = () => {
      setFormData({ username: '', password: '' });
      setError('');
    };
    
    // Clear immediately
    clearForm();
    
    // Clear after a short delay as well (in case of async operations)
    const timeoutId = setTimeout(clearForm, 200);
    
    return () => clearTimeout(timeoutId);
  }, [navigate]);

  // Clear form fields when component mounts (after logout)
  React.useEffect(() => {
    // Clear fields on component mount
    setFormData({ username: '', password: '' });
    setError('');
    
    // Listen for logout events to clear fields
    const handleLogout = () => {
      setTimeout(() => {
        setFormData({ username: '', password: '' });
        setError('');
      }, 100); // Small delay to ensure state update
    };
    
    window.addEventListener('user-logout', handleLogout);
    
    // Also listen for storage changes (when localStorage is cleared)
    const handleStorageChange = (e) => {
      if (e.key === 'token' && !e.newValue) {
        // Token was removed, clear form
        setFormData({ username: '', password: '' });
        setError('');
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    
    return () => {
      window.removeEventListener('user-logout', handleLogout);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);
  
  // Additional effect to watch for authentication changes
  React.useEffect(() => {
    // If we're on login page and there's no token, ensure form is clear
    const token = localStorage.getItem('token');
    if (!token) {
      setFormData({ username: '', password: '' });
      setError('');
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.username || !formData.password) {
      setError('Моля, въведете потребителско име и парола');
      return;
    }

    setLoading(true);
    try {
      // Send login credentials with username
      await login({
        login: formData.username,  // Backend expects 'login' field (can be username or email)
        password: formData.password
      });
      // Clear form fields after successful login
      setFormData({ username: '', password: '' });
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Грешка при влизане в системата');
    } finally {
      setLoading(false);
    }
  };

  const handleObserverLogin = async () => {
    if (!OBSERVER_LOGIN || !OBSERVER_PASSWORD) {
      setError('Липсват валидни данни за наблюдател. Попълнете ги в .env файла.');
      return;
    }
    setLoading(true);
    try {
      await login({
        login: OBSERVER_LOGIN,
        password: OBSERVER_PASSWORD
      });
      setFormData({ username: '', password: '' });
      navigate('/dashboard');
    } catch (err) {
      setError('Грешка при влизане като наблюдател');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminGuestLogin = async () => {
    if (!ADMIN_GUEST_LOGIN || !ADMIN_GUEST_PASSWORD) {
      setError('Липсват валидни данни за Admin guest. Попълнете ги в .env файла.');
      return;
    }
    setLoading(true);
    try {
      await login({
        login: ADMIN_GUEST_LOGIN,
        password: ADMIN_GUEST_PASSWORD
      });
      setFormData({ username: '', password: '' });
      navigate('/dashboard');
    } catch (err) {
      setError('Грешка при влизане като Admin guest');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2
      }}
    >
      <Card
        elevation={24}
        sx={{
          width: '100%',
          maxWidth: 450,
          borderRadius: 4,
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <Box
          sx={{
            background: 'linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)',
            color: 'white',
            p: 4,
            textAlign: 'center'
          }}
        >
          <Lightbulb sx={{ fontSize: 48, mb: 2 }} />
          <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 1 }}>
            Business Management System
          </Typography>
          <Typography variant="body1" sx={{ opacity: 0.9 }}>
            Система за управление на магазини
          </Typography>
        </Box>

        {/* Login Form */}
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 3, textAlign: 'center' }}>
            Вход в системата
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 3 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} autoComplete="off">
            <TextField
              fullWidth
              type="text"
              name="username"
              label="Потребителско име или Email"
              value={formData.username}
              onChange={handleChange}
              disabled={loading}
              required
              autoComplete="username"
              helperText="Всеки служител влиза с потребителско име или служебен email"
              sx={{ mb: 3 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Email color="action" />
                  </InputAdornment>
                ),
              }}
            />

            <TextField
              fullWidth
              type={showPassword ? 'text' : 'password'}
              name="password"
              label="Парола"
              value={formData.password}
              onChange={handleChange}
              disabled={loading}
              required
              autoComplete="new-password"
              sx={{ mb: 4 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Lock color="action" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              sx={{
                py: 1.5,
                fontSize: '1.1rem',
                fontWeight: 600,
                borderRadius: 2,
                mb: 2,
                background: 'linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #1565c0 0%, #1976d2 100%)',
                }
              }}
            >
              {loading ? 'Влизане...' : 'Влез в системата'}
            </Button>

            <Divider sx={{ my: 2 }}>
              <Typography variant="body2" color="text.secondary">
                или
              </Typography>
            </Divider>

            <Button
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              onClick={handleObserverLogin}
              sx={{
                py: 1.5,
                fontSize: '1rem',
                fontWeight: 600,
                borderRadius: 2,
                background: 'linear-gradient(135deg, #42a5f5 0%, #1976d2 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
                }
              }}
            >
              Влез като наблюдател
            </Button>

            <Button
              fullWidth
              variant="outlined"
              size="large"
              disabled={loading}
              onClick={handleAdminGuestLogin}
              sx={{
                py: 1.4,
                fontSize: '1rem',
                fontWeight: 600,
                borderRadius: 2,
                mt: 2,
                borderColor: 'rgba(255,255,255,0.4)',
                color: 'text.primary',
                backgroundColor: 'background.paper',
                '&:hover': {
                  borderColor: '#1976d2',
                  backgroundColor: 'rgba(25,118,210,0.08)'
                }
              }}
            >
              Влез като Admin guest
            </Button>
          </Box>


        </CardContent>
      </Card>
    </Box>
  );
};

export default Login;