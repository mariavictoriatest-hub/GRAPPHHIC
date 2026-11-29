import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';

export type SupportedCountry = 'UY' | 'AR' | 'CL';

export interface NormalizedPhone {
  /** E.164 as parsed, e.g. +59899123456 */
  e164: string;
  /**
   * Deduplication key. Equal to e164 except for Argentina, where the mobile
   * "9" after +54 is removed so "+54 11 2345 6789" and "+54 9 11 2345 6789"
   * (the form WhatsApp uses) collapse into the same lead.
   */
  key: string;
  country: string | undefined;
  type: string | undefined;
}

/**
 * Normalizes a phone typed or pasted in any common Uruguayan, Argentine or
 * Chilean format. Numbers without an international prefix are read as
 * Uruguayan unless another default country is given.
 * Returns null when the number is not valid.
 */
export function normalizePhone(
  input: string | null | undefined,
  defaultCountry: SupportedCountry = 'UY',
): NormalizedPhone | null {
  if (!input) return null;
  let cleaned = String(input).trim();
  if (!cleaned) return null;

  // 00598... / 0054... -> +598... / +54...
  cleaned = cleaned.replace(/^\s*00(?=[1-9])/, '+');

  const digitsOnly = cleaned.replace(/\D/g, '');
  // Bare international numbers without "+" (e.g. "59899123456", "5491123456789").
  if (!cleaned.startsWith('+') && /^(598|54|56)\d{8,11}$/.test(digitsOnly)) {
    const asIntl = parsePhoneNumberFromString('+' + digitsOnly);
    if (asIntl?.isValid()) return build(asIntl.number, asIntl.country, asIntl.getType());
  }

  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry as CountryCode);
  if (!parsed || !parsed.isValid()) return null;
  return build(parsed.number, parsed.country, parsed.getType());
}

function build(e164: string, country: string | undefined, type: string | undefined): NormalizedPhone {
  return { e164, key: phoneKey(e164), country, type };
}

export function phoneKey(e164: string): string {
  return e164.startsWith('+549') ? '+54' + e164.slice(4) : e164;
}

/** Pulls the first phone-looking sequence out of free text (shared messages, vCards). */
export function extractPhone(text: string | null | undefined, defaultCountry: SupportedCountry = 'UY'): NormalizedPhone | null {
  if (!text) return null;
  const telLine = text.match(/TEL[^:]*:([+\d\s().-]{7,})/i);
  const candidates = telLine ? [telLine[1]] : [];
  const re = /\+?\d[\d\s().-]{6,}\d/g;
  for (const m of text.matchAll(re)) candidates.push(m[0]);
  for (const c of candidates) {
    const n = normalizePhone(c, defaultCountry);
    if (n) return n;
  }
  return null;
}

/** Human-friendly display, e.g. +598 99 123 456 */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  const p = parsePhoneNumberFromString(e164);
  return p ? p.formatInternational() : e164;
}

/** wa.me link for opening the chat from the lead card. */
export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}`;
}
