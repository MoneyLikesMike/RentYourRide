/** CAD money with $ and commas — e.g. $1,832.55 */
export function formatCadMoney(amount: number | null | undefined): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
