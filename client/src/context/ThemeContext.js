import React, { createContext, useContext, useState, useEffect } from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';

const ThemeContext = createContext();

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeContextProvider');
  }
  return context;
};

const ThemeContextProvider = ({ children }) => {
  const [darkMode, setDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('darkMode');
    return savedTheme ? JSON.parse(savedTheme) : false;
  });

  useEffect(() => {
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(prev => !prev);
  };

  // Light Theme
  const lightTheme = createTheme({
    palette: {
      mode: 'light',
      primary: {
        main: '#1976d2',
        light: '#42a5f5',
        dark: '#1565c0',
        contrastText: '#ffffff'
      },
      secondary: {
        main: '#dc004e',
        light: '#ff5983',
        dark: '#9a0036',
        contrastText: '#ffffff'
      },
      success: {
        main: '#2e7d32',
        light: '#4caf50',
        dark: '#1b5e20'
      },
      warning: {
        main: '#ed6c02',
        light: '#ff9800',
        dark: '#e65100'
      },
      error: {
        main: '#d32f2f',
        light: '#f44336',
        dark: '#c62828'
      },
      background: {
        default: '#fafafa',
        paper: '#ffffff'
      },
      text: {
        primary: '#212121',
        secondary: '#757575'
      }
    },
    typography: {
      fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
      h1: {
        fontWeight: 600,
        fontSize: '2.5rem'
      },
      h2: {
        fontWeight: 600,
        fontSize: '2rem'
      },
      h3: {
        fontWeight: 600,
        fontSize: '1.75rem'
      },
      h4: {
        fontWeight: 600,
        fontSize: '1.5rem'
      },
      h5: {
        fontWeight: 600,
        fontSize: '1.25rem'
      },
      h6: {
        fontWeight: 600,
        fontSize: '1.1rem'
      }
    },
    components: {
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            borderRadius: 12,
            transition: 'box-shadow 0.3s ease-in-out, transform 0.2s ease-in-out'
          }
        }
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600
          }
        }
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRight: '1px solid rgba(0, 0, 0, 0.08)',
            background: '#ffffff'
          }
        }
      }
    }
  });

  // Dark Theme
  const darkTheme = createTheme({
    palette: {
      mode: 'dark',
      primary: {
        main: '#90caf9',
        light: '#bbdefb',
        dark: '#64b5f6',
        contrastText: '#000000'
      },
      secondary: {
        main: '#f48fb1',
        light: '#f8bbd9',
        dark: '#f06292',
        contrastText: '#000000'
      },
      success: {
        main: '#66bb6a',
        light: '#81c784',
        dark: '#4caf50'
      },
      warning: {
        main: '#ffa726',
        light: '#ffb74d',
        dark: '#ff9800'
      },
      error: {
        main: '#f44336',
        light: '#e57373',
        dark: '#d32f2f'
      },
      background: {
        default: '#121212',
        paper: '#1e1e1e'
      },
      text: {
        primary: '#ffffff',
        secondary: '#b3b3b3'
      }
    },
    typography: {
      fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
      h1: {
        fontWeight: 600,
        fontSize: '2.5rem'
      },
      h2: {
        fontWeight: 600,
        fontSize: '2rem'
      },
      h3: {
        fontWeight: 600,
        fontSize: '1.75rem'
      },
      h4: {
        fontWeight: 600,
        fontSize: '1.5rem'
      },
      h5: {
        fontWeight: 600,
        fontSize: '1.25rem'
      },
      h6: {
        fontWeight: 600,
        fontSize: '1.1rem'
      }
    },
    components: {
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            borderRadius: 12,
            transition: 'box-shadow 0.3s ease-in-out, transform 0.2s ease-in-out',
            background: '#1e1e1e'
          }
        }
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600
          }
        }
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRight: '1px solid rgba(255, 255, 255, 0.12)',
            background: '#1e1e1e'
          }
        }
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            background: '#1e1e1e',
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)'
          }
        }
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none'
          }
        }
      }
    }
  });

  const currentTheme = darkMode ? darkTheme : lightTheme;

  const contextValue = {
    darkMode,
    toggleDarkMode,
    theme: currentTheme
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      <ThemeProvider theme={currentTheme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeContext.Provider>
  );
};

export default ThemeContextProvider;