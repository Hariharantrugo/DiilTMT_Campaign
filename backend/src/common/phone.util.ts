/**
 * Digits only from a phone string.
 */
export function digitsOnly(phone: string): string {
  return String(phone || '').replace(/[^\d]/g, '');
}

/**
 * Extract Indian 10-digit mobile from local or 91-prefixed input.
 */
export function toLocalMobile10(
  phone: string,
  defaultCountryCode = '91',
): string {
  let digits = digitsOnly(phone);
  const cc = defaultCountryCode.replace(/[^\d]/g, '') || '91';

  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (digits.startsWith(cc) && digits.length === cc.length + 10) {
    digits = digits.slice(cc.length);
  }

  return digits;
}

/**
 * True when value is a valid Indian 10-digit mobile (starts with 6–9).
 */
export function isValidIndianMobile10(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(toLocalMobile10(phone));
}

/**
 * Normalize WhatsApp numbers to digits with country code.
 * Default country code is India (91): 10-digit locals become 91XXXXXXXXXX.
 */
export function normalizeWhatsAppNumber(
  phone: string,
  defaultCountryCode = '91',
): string {
  const cc = defaultCountryCode.replace(/[^\d]/g, '') || '91';
  const local = toLocalMobile10(phone, cc);

  if (/^[6-9]\d{9}$/.test(local)) {
    return `${cc}${local}`;
  }

  return digitsOnly(phone);
}

/**
 * All common DB storage variants for the same Indian mobile
 * (10-digit local, 91-prefixed, leading 0).
 */
export function phoneLookupVariants(
  phone: string,
  defaultCountryCode = '91',
): string[] {
  const cc = defaultCountryCode.replace(/[^\d]/g, '') || '91';
  const local = toLocalMobile10(phone, cc);
  if (!/^[6-9]\d{9}$/.test(local)) {
    const digits = digitsOnly(phone);
    return digits ? [digits] : [];
  }
  return [...new Set([local, `${cc}${local}`, `0${local}`])];
}
