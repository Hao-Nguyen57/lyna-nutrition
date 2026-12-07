export function formatNumber(val: number, decimals = 0): string {
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatKcal(val: number): string {
  return `${formatNumber(Math.round(val))} kcal`;
}

export function formatSignedKcal(val: number): string {
  const rounded = Math.round(val);
  if (rounded > 0) return `+${formatNumber(rounded)} kcal`;
  if (rounded < 0) return `${formatNumber(rounded)} kcal`;
  return '0 kcal';
}
