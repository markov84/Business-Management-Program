import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Paper,
  Grid,
  IconButton,
  Divider
} from '@mui/material';
import {
  Close as CloseIcon,
  QrCode as BarcodeIcon,
  Print as PrintIcon,
  Download as DownloadIcon,
  ContentCopy as CopyIcon
} from '@mui/icons-material';

const BarcodeGenerator = ({ open, onClose, product, title = "Генериране на баркод" }) => {
  const canvasRef = useRef(null);
  const svgRef = useRef(null);

  useEffect(() => {
    if (open && product && canvasRef.current && svgRef.current) {
      generateBarcode();
    }
  }, [open, product]);

  const generateBarcode = () => {
    if (!product || !product.barcode) return;

    try {
      // Generate canvas barcode
      JsBarcode(canvasRef.current, product.barcode, {
        format: "CODE128",
        width: 2,
        height: 100,
        displayValue: true,
        fontSize: 14,
        margin: 10,
        background: "#ffffff",
        lineColor: "#000000"
      });

      // Generate SVG barcode
      JsBarcode(svgRef.current, product.barcode, {
        format: "CODE128",
        width: 2,
        height: 100,
        displayValue: true,
        fontSize: 14,
        margin: 10,
        background: "#ffffff",
        lineColor: "#000000"
      });
    } catch (error) {
      console.error('Barcode generation error:', error);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    const barcodeImg = canvasRef.current.toDataURL();
    
    printWindow.document.write(`
      <html>
        <head>
          <title>Баркод - ${product.name}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 0;
              padding: 20px;
              display: flex;
              flex-direction: column;
              align-items: center;
            }
            .barcode-container {
              border: 2px solid #ccc;
              padding: 20px;
              margin: 20px;
              text-align: center;
              background: white;
            }
            .product-info {
              margin-bottom: 15px;
            }
            .barcode-img {
              margin: 10px 0;
            }
            h2 {
              margin-top: 0;
              color: #333;
            }
            @media print {
              body { margin: 0; }
              .barcode-container { border: 1px solid #000; }
            }
          </style>
        </head>
        <body>
          <div class="barcode-container">
            <h2>${product.name}</h2>
            <div class="product-info">
              <strong>Цена:</strong> ${product.sellPrice?.toFixed(2)} лв.<br>
              <strong>Баркод:</strong> ${product.barcode}
            </div>
            <div class="barcode-img">
              <img src="${barcodeImg}" alt="Barcode" />
            </div>
          </div>
        </body>
      </html>
    `);
    
    printWindow.document.close();
    printWindow.print();
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    const link = document.createElement('a');
    link.href = canvas.toDataURL();
    link.click();
  };

  const handleCopyBarcode = () => {
    navigator.clipboard.writeText(product.barcode).then(() => {
      // Could show a success message here
    });
  };

  if (!product) {
    return null;
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <BarcodeIcon sx={{ mr: 2, color: 'primary.main' }} />
            {title}
          </Box>
          <IconButton onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Grid container spacing={3}>
          {/* Product Information */}
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, height: 'fit-content' }}>
              <Typography variant="h6" gutterBottom color="primary">
                Информация за продукта
              </Typography>
              
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">Име:</Typography>
                <Typography variant="body1" fontWeight="medium">{product.name}</Typography>
              </Box>
              
                <Box sx={{ mb: 2 }}>
                  <Typography variant="body2" color="text.secondary">Артикул:</Typography>
                </Box>
              )}
              
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">Цена:</Typography>
                <Typography variant="body1" fontWeight="medium">{product.sellPrice?.toFixed(2)} лв.</Typography>
              </Box>
              
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">Категория:</Typography>
                <Typography variant="body1" fontWeight="medium">{product.category || 'N/A'}</Typography>
              </Box>
              
              <Divider sx={{ my: 2 }} />
              
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">Баркод:</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Typography variant="body1" fontWeight="medium" sx={{ mr: 1 }}>
                    {product.barcode}
                  </Typography>
                  <IconButton size="small" onClick={handleCopyBarcode} title="Копирай">
                    <CopyIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Box>
            </Paper>
          </Grid>
          
          {/* Barcode Display */}
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="h6" gutterBottom color="primary">
                Генериран баркод
              </Typography>
              
              {product.barcode ? (
                <Box>
                  {/* Canvas version for printing/downloading */}
                  <Box sx={{ mb: 3 }}>
                    <canvas 
                      ref={canvasRef}
                      style={{ 
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        padding: '10px',
                        background: '#fff'
                      }}
                    />
                  </Box>
                  
                  {/* SVG version for display */}
                  <Box sx={{ display: 'none' }}>
                    <svg ref={svgRef} />
                  </Box>
                  
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    CODE128 формат • {product.barcode}
                  </Typography>
                  
                  <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <Button
                      variant="outlined"
                      startIcon={<PrintIcon />}
                      onClick={handlePrint}
                      size="small"
                    >
                      Печат
                    </Button>
                    
                    <Button
                      variant="outlined"
                      startIcon={<DownloadIcon />}
                      onClick={handleDownload}
                      size="small"
                    >
                      Изтегли PNG
                    </Button>
                    
                    <Button
                      variant="outlined"
                      startIcon={<CopyIcon />}
                      onClick={handleCopyBarcode}
                      size="small"
                    >
                      Копирай код
                    </Button>
                  </Box>
                </Box>
              ) : (
                <Box sx={{ py: 4 }}>
                  <BarcodeIcon sx={{ fontSize: 64, color: 'grey.300', mb: 2 }} />
                  <Typography variant="body1" color="text.secondary">
                    Няма баркод за този продукт
                  </Typography>
                </Box>
              )}
            </Paper>
          </Grid>
        </Grid>
      </DialogContent>
      
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} variant="outlined" size="large">
          Затвори
        </Button>
        
        {product.barcode && (
          <>
            <Button
              onClick={handlePrint}
              variant="contained"
              startIcon={<PrintIcon />}
              size="large"
            >
              Печат на етикет
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default BarcodeGenerator;