/** Menu prices are before VAT (UAE, 5%). */
export const VAT_RATE = 0.05;

/** 1200 -> "AED 1,200", 199.5 -> "AED 199.50". Latin digits in both languages (client request). */
export function formatAED(amount: number): string {
  const fils = Number.isInteger(amount) ? 0 : 2;
  return `AED ${amount.toLocaleString('en-US', { minimumFractionDigits: fils, maximumFractionDigits: 2 })}`;
}
