export function calculatePriceWithVAT(basePrice, quantity = 1, taxRate = 20) {
  const bp = Number(basePrice || 0);
  const qty = Number(quantity || 1);
    const subtotal = Number(bp * qty || 0);
    const vat = Number((subtotal * (Number(taxRate || 0) / 100)).toFixed(2));
    const total = Number((subtotal + vat).toFixed(2));
  return {
    basePrice: Number(bp.toFixed(2)),
    quantity: qty,
    subtotal: Number(subtotal.toFixed(2)),
    vat,
    vatRate: Number(taxRate || 0),
    total
  };
}

export function formatCurrency(amount, locale = 'bg-BG', currency = 'BGN') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(Number(amount || 0));
}
