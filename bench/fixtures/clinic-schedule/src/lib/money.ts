export function formatMoney(amount: number): string {
  return `EGP ${amount.toLocaleString('en-US')}`;
}
