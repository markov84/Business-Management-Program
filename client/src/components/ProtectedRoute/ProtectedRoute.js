import React from 'react';
import { Box, Typography, Paper } from '@mui/material';
import { Lock } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ children, allowedRoles = [], hideFromGuest = false }) => {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  // If content should be hidden from guests and user is a guest
  if (hideFromGuest && user.role === 'guest') {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="60vh"
      >
        <Paper
          elevation={2}
          sx={{
            p: 4,
            textAlign: 'center',
            maxWidth: 400,
          }}
        >
          <Lock
            sx={{
              fontSize: 64,
              color: 'text.secondary',
              mb: 2,
            }}
          />
          <Typography variant="h5" gutterBottom>
            Ограничен достъп
          </Typography>
          <Typography variant="body1" color="text.secondary">
          Това съдържание не е достъпно за наблюдатели.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Моля, влезте с администраторски или служебен акаунт.
          </Typography>
        </Paper>
      </Box>
    );
  }

  const hasAccess = allowedRoles.length === 0 || allowedRoles.includes(user.role);

  if (!hasAccess) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="60vh"
      >
        <Paper
          elevation={2}
          sx={{
            p: 4,
            textAlign: 'center',
            maxWidth: 400,
          }}
        >
          <Lock
            sx={{
              fontSize: 64,
              color: 'text.secondary',
              mb: 2,
            }}
          />
          <Typography variant="h5" gutterBottom>
            Няма достъп
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Нямате необходимите права за достъп до тази страница.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Необходима роля: {allowedRoles.join(', ')}
          </Typography>
        </Paper>
      </Box>
    );
  }

  return children;
};

export default ProtectedRoute;