/**
 * Clean what a person types into a money box: keep digits and one decimal point,
 * drop commas, spaces and currency signs (₹, $, €), and allow at most 2 decimals.
 * "₹1,500.509" -> "1500.50"
 */
export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  if (rest.length === 0) return whole;
  return `${whole}.${rest.join('').slice(0, 2)}`;
}
