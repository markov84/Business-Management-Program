import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Alert,
  IconButton,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider
} from '@mui/material';
import {
  Close as CloseIcon,
  QrCodeScanner as ScannerIcon,
  CheckCircle as CheckIcon,
  Inventory as ProductIcon
} from '@mui/icons-material';

const BarcodeScanner = ({ open, onClose, onScan, title = "Сканиране на баркод" }) => {
  const [scanner, setScanner] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedCodes, setScannedCodes] = useState([]);
  const [error, setError] = useState('');

  const onScanSuccess = (decodedText, decodedResult) => {
    console.log('Scan success:', decodedText);
    
    // Add to scanned codes list
    const newScan = {
      id: Date.now(),
      code: decodedText,
      timestamp: new Date().toLocaleTimeString('bg-BG'),
      type: decodedResult.format
    };
    
    setScannedCodes(prev => [newScan, ...prev.slice(0, 4)]); // Keep last 5 scans
    
    // Call the parent callback
    if (onScan) {
      onScan(decodedText);
    }
  };

  const onScanFailure = (error) => {
    // Handle scan failure silently
    console.log('Scan failure:', error);
  };

  const cleanupScanner = React.useCallback(() => {
    if (scanner) {
      try {
        scanner.clear();
      } catch (err) {
        console.error('Scanner cleanup error:', err);
      }
      setScanner(null);
    }
    setIsScanning(false);
  }, [scanner]);

  const initializeScanner = React.useCallback(() => {
    try {
      const html5QrcodeScanner = new Html5QrcodeScanner(
        "barcode-scanner-container",
        {
          fps: 10,
          qrbox: { width: 300, height: 200 },
          aspectRatio: 1.0
        }
      );

      html5QrcodeScanner.render(onScanSuccess, onScanFailure);
      setScanner(html5QrcodeScanner);
      setIsScanning(true);
      setError('');
    } catch (err) {
      console.error('Scanner initialization error:', err);
      setError('Не може да се стартира камерата. Моля, проверете разрешенията.');
    }
  }, []);

  useEffect(() => {
    if (open && !scanner) {
      initializeScanner();
    }
    
    return () => {
      cleanupScanner();
    };
  }, [open, scanner, initializeScanner, cleanupScanner]);

  const handleClose = () => {
    cleanupScanner();
    setScannedCodes([]);
    setError('');
    onClose();
  };

  const selectScannedCode = (code) => {
    if (onScan) {
      onScan(code);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ScannerIcon sx={{ mr: 2, color: 'primary.main' }} />
            {title}
          </Box>
          <IconButton onClick={handleClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          {/* Scanner Area */}
          <Box sx={{ flex: 1 }}>
            {error ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            ) : (
              <Alert severity="info" sx={{ mb: 2 }}>
                Насочете камерата към баркода за сканиране
              </Alert>
            )}
            
            <Paper sx={{ p: 2, bgcolor: 'grey.100', minHeight: 300 }}>
              <div id="barcode-scanner-container" style={{ width: '100%' }} />
            </Paper>
            
            {isScanning && (
              <Box sx={{ mt: 2, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  🔍 Сканиране... Поставете баркода в рамката
                </Typography>
              </Box>
            )}
          </Box>

          {/* Scanned Codes History */}
          <Box sx={{ flex: 0.6, minWidth: 300 }}>
            <Typography variant="h6" gutterBottom>
              Сканирани кодове
            </Typography>
            
            {scannedCodes.length === 0 ? (
              <Paper sx={{ p: 3, textAlign: 'center', bgcolor: 'grey.50' }}>
                <ScannerIcon sx={{ fontSize: 48, color: 'grey.300', mb: 2 }} />
                <Typography variant="body2" color="text.secondary">
                  Все още няма сканирани кодове
                </Typography>
              </Paper>
            ) : (
              <List sx={{ maxHeight: 400, overflow: 'auto' }}>
                {scannedCodes.map((scan, index) => (
                  <React.Fragment key={scan.id}>
                    <ListItem 
                      button 
                      onClick={() => selectScannedCode(scan.code)}
                      sx={{ 
                        border: 1, 
                        borderColor: 'divider', 
                        borderRadius: 1, 
                        mb: 1,
                        '&:hover': { bgcolor: 'primary.50' }
                      }}
                    >
                      <ListItemIcon>
                        <CheckIcon color="success" />
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Typography variant="subtitle2" fontWeight="medium">
                            {scan.code}
                          </Typography>
                        }
                        secondary={
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              {scan.timestamp} • {scan.type || 'Баркод'}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                    {index < scannedCodes.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
              </List>
            )}
            
            {scannedCodes.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Alert severity="success" icon={<ProductIcon />}>
                  Натиснете на код за да го използвате
                </Alert>
              </Box>
            )}
          </Box>
        </Box>
      </DialogContent>
      
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button 
          onClick={handleClose} 
          variant="outlined" 
          size="large"
        >
          Затвори
        </Button>
        
        <Button
          onClick={() => {
            cleanupScanner();
            setTimeout(initializeScanner, 500);
          }}
          variant="contained"
          disabled={!scanner}
          size="large"
        >
          Рестартирай скенера
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BarcodeScanner;