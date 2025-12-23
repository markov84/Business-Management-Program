import React from 'react';
import { Box, Typography, Stack, Divider } from '@mui/material';

/**
 * Компонент за преглед на цена със ДДС
 * Показва: Ед. цена, Кол-во, Общо без ДДС, ДДС, КРАЙНА ЦЕНА
 */
const PriceCalculator = ({ 
  unitPrice = 0, 
  quantity = 1, 
  taxRate = 20, 
  label = 'Преглед на цена',
  showWhenZero = false,
  compact = false,
  priceIncludesVat = false
}) => {
  const rateFraction = Math.max(Number(taxRate || 0), 0) / 100;
  const qty = Math.max(Number(quantity || 0), 0);
  const basePrice = Number(unitPrice || 0);
  const includesVat = Boolean(priceIncludesVat);

  let netTotal = 0;
  let grossTotal = 0;

  if (includesVat) {
    grossTotal = basePrice * qty;
    netTotal = rateFraction > 0 ? grossTotal / (1 + rateFraction) : grossTotal;
  } else {
    netTotal = basePrice * qty;
    grossTotal = netTotal * (1 + rateFraction);
  }

  const vatAmount = grossTotal - netTotal;
  const unitLabel = includesVat ? 'Ед. цена (с ДДС)' : 'Ед. цена (без ДДС)';

  // Ако сумата е 0 и не трябва да се показва, връщаме null
  if (grossTotal === 0 && !showWhenZero) return null;

  // Compact view: render a single-line or two-line compact summary
  if (compact) {
    return (
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{netTotal.toFixed(2)} лв</Typography>
        <Typography variant="caption" color="text.secondary">
          {vatAmount >= 0 ? '+' : ''}{vatAmount.toFixed(2)} лв ДДС
        </Typography>
        <Typography variant="body2" color="primary" sx={{ fontWeight: 700 }}>= {grossTotal.toFixed(2)} лв</Typography>
      </Box>
    );
  }

  const detailRows = [
    {
      label: unitLabel,
      value: `${basePrice.toFixed(2)} лв`,
      highlight: true
    },
    {
      label: 'Кол-во',
      value: `${qty} бр.`
    },
    {
      label: 'Без ДДС',
      value: `${netTotal.toFixed(2)} лв`
    },
    {
      label: `ДДС (${taxRate}%)`,
      value: `${vatAmount >= 0 ? '+' : ''}${vatAmount.toFixed(2)} лв`,
      color: 'error.main'
    }
  ];

  return (
    <Box sx={{ p: 2, mb: 2 }}>
      {label && (
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
          {label}
        </Typography>
      )}
      <Stack spacing={1.2}>
        {detailRows.map(({ label: rowLabel, value, color, highlight }) => (
          <Box
            key={rowLabel}
            sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}
          >
            <Typography variant="caption" color="textSecondary">
              {rowLabel}
            </Typography>
            <Typography
              variant="body2"
              color={color || 'text.primary'}
              sx={{ fontWeight: highlight ? 'bold' : 500 }}
            >
              {value}
            </Typography>
          </Box>
        ))}
      </Stack>
      <Divider sx={{ my: 1.5 }} />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
        <Typography variant="caption" color="primary" sx={{ fontWeight: 600 }}>
          КРАЙНА ЦЕНА С ДДС:
        </Typography>
        <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
            {grossTotal.toFixed(2)} лв
        </Typography>
      </Box>
    </Box>
  );
};

export default PriceCalculator;
