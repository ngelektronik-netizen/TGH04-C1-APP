// German currency formatting utility ensuring exact 2 decimal places (e.g. 1.183,48 € or 0,00 €)
export const formatCurrency = (amount: number | string | undefined | null): string => {
  const num = typeof amount === 'string' ? parseFloat(amount.replace(',', '.')) : Number(amount);
  if (isNaN(num)) return '0,00 €';
  
  return num.toLocaleString('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' €';
};

export const parseCurrencyInput = (input: string | number): number => {
  if (typeof input === 'number') return isNaN(input) ? 0 : input;
  if (!input) return 0;
  // Replace German comma with dot
  const clean = input.replace(/\s/g, '').replace('€', '').replace(',', '.');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
};
