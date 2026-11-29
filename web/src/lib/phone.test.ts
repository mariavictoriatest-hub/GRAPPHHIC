import { describe, expect, it } from 'vitest';
import { extractPhone, formatPhone, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it.each([
    ['099 123 456', '+59899123456'],
    ['099123456', '+59899123456'],
    ['99 123 456', '+59899123456'],
    ['+598 99 123 456', '+59899123456'],
    ['+598 099 123 456', '+59899123456'],
    ['598099123456', '+59899123456'],
    ['0059899123456', '+59899123456'],
    ['2901 2345', '+59829012345'],
    ['4352 1234', '+59843521234'],
    ['091208962', '+59891208962'],
  ])('Uruguay: %s -> %s', (input, expected) => {
    expect(normalizePhone(input)?.e164).toBe(expected);
  });

  it.each([
    ['+54 9 11 2345-6789', '+5491123456789'],
    ['+54 11 15 2345 6789', '+5491123456789'],
    ['5491123456789', '+5491123456789'],
  ])('Argentina: %s -> %s', (input, expected) => {
    expect(normalizePhone(input)?.e164).toBe(expected);
  });

  it('Argentina with local default: 011 15 ...', () => {
    expect(normalizePhone('011 15 2345-6789', 'AR')?.e164).toBe('+5491123456789');
  });

  it('Argentina: with and without the mobile 9 share the dedupe key', () => {
    const a = normalizePhone('+54 11 2345 6789');
    const b = normalizePhone('+54 9 11 2345 6789');
    expect(a?.key).toBe(b?.key);
    expect(a?.key).toBe('+541123456789');
  });

  it.each([
    ['+56 9 8765 4321', '+56987654321'],
    ['56987654321', '+56987654321'],
  ])('Chile: %s -> %s', (input, expected) => {
    expect(normalizePhone(input)?.e164).toBe(expected);
  });

  it.each(['', '   ', 'hola', '123', '099 12'])('rejects invalid input %j', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it('keeps Uruguayan key equal to e164', () => {
    const n = normalizePhone('099123456');
    expect(n?.key).toBe(n?.e164);
    expect(n?.country).toBe('UY');
  });
});

describe('extractPhone', () => {
  it('finds a number inside a shared message', () => {
    expect(extractPhone('Hola, mi cel es 099 123 456, gracias')?.e164).toBe('+59899123456');
  });
  it('reads the TEL line of a vCard', () => {
    const vcard = 'BEGIN:VCARD\nVERSION:3.0\nFN:Ferretería Pepe\nTEL;type=CELL;waid=59899123456:+598 99 123 456\nEND:VCARD';
    expect(extractPhone(vcard)?.e164).toBe('+59899123456');
  });
  it('returns null when there is no phone', () => {
    expect(extractPhone('sin número')).toBeNull();
  });
});

describe('formatPhone', () => {
  it('formats international', () => {
    expect(formatPhone('+59899123456')).toBe('+598 99 123 456');
  });
});
