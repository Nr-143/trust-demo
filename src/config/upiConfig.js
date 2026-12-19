/**
 * Official UPI Donation Configuration for Mannin Maindhan Grama Arakkattalai (M2G Trust)
 *
 * IMPORTANT: Replace `NGO_UPI_ID` below with the Trust's verified official UPI ID
 * (for example: `trustname@sbi` or `m2gtrust@icici`) before accepting live donations.
 * No backend or third-party payment gateway is required.
 */

export const NGO_UPI_ID_PLACEHOLDER = 'YOUR_NGO_UPI_ID@upi';

/**
 * Configurable official UPI VPA (Virtual Payment Address) of the NGO.
 * Reads `VITE_NGO_UPI_ID` from `.env` (or deployment environment variables),
 * falling back to the placeholder until the verified UPI ID is supplied by the NGO.
 */
export const NGO_UPI_ID =
  (import.meta.env.VITE_NGO_UPI_ID || '').trim() || NGO_UPI_ID_PLACEHOLDER;

export const NGO_PAYEE_NAME = 'Mannin Maindhan Grama Arakkattalai';
export const NGO_DONATION_PURPOSE =
  'Supporting rural education, clean drinking water, healthcare, environmental protection, and sustainable livelihoods in Dharmapuri villages.';
export const NGO_TRANSACTION_NOTE = 'NGO Donation';

export const UPI_PRESET_AMOUNTS = [100, 250, 500, 1000];
export const MIN_DONATION_AMOUNT = 1;
export const MAX_DONATION_AMOUNT = 100000;

/**
 * Returns true once the placeholder UPI ID has been replaced with a real VPA.
 */
export function isUpiIdConfigured() {
  const trimmed = (NGO_UPI_ID || '').trim();
  return Boolean(trimmed && trimmed !== NGO_UPI_ID_PLACEHOLDER && trimmed.includes('@'));
}

/**
 * Validate a donation amount against the allowed ₹1 – ₹1,00,000 range.
 */
export function validateDonationAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    return { valid: false, error: 'Please enter a valid donation amount.' };
  }
  if (num < MIN_DONATION_AMOUNT) {
    return { valid: false, error: `Minimum donation amount is ₹${MIN_DONATION_AMOUNT}.` };
  }
  if (num > MAX_DONATION_AMOUNT) {
    return { valid: false, error: 'Maximum donation amount per UPI transaction is ₹1,00,000.' };
  }
  return { valid: true, amount: Math.round(num * 100) / 100, error: '' };
}

/**
 * Build a standards-compliant UPI deep link URI for the given amount.
 */
export function buildUpiPaymentUri(amount) {
  const check = validateDonationAmount(amount);
  const safeAmount = check.valid ? check.amount : UPI_PRESET_AMOUNTS[2];
  return (
    `upi://pay?pa=${encodeURIComponent(NGO_UPI_ID.trim())}` +
    `&pn=${encodeURIComponent(NGO_PAYEE_NAME)}` +
    `&am=${safeAmount}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent(NGO_TRANSACTION_NOTE)}`
  );
}

/**
 * Detect whether the visitor is on a mobile/handheld device.
 */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches;
  }
  return false;
}
