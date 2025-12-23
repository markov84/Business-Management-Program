import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

// Default export for CustomerDetails
const CustomerDetails = () => (
  <Box>
    <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
      Детайли за клиент
    </Typography>
    <Paper sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" color="text.secondary">
        Страницата е в разработка...
      </Typography>
    </Paper>
  </Box>
);

// Named export for CreateCustomer
export const CreateCustomer = () => (
  <Box>
    <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 3 }}>
      Добавяне на клиент
    </Typography>
    <Paper sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" color="text.secondary">
        Страницата е в разработка...
      </Typography>
    </Paper>
  </Box>
);

export default CustomerDetails;