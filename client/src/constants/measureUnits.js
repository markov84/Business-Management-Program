export const MEASURE_UNITS = ['бр.', 'м', 'опаковка'];

export const normalizeUnit = (value) => (
  typeof value === 'string' && MEASURE_UNITS.includes(value) ? value : 'бр.'
);
