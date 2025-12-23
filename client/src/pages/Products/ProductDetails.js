import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

const ProductDetails = () => {
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
        Детайли за продукт
      </Typography>
      
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" color="text.secondary">
          Страницата е в разработка...
        </Typography>
      </Paper>
    </Box>
  );
};

export default ProductDetails;