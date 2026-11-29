import { describe, expect, it } from 'vitest';
import {
  parseCsv, parseDate, prepareRows, rowHash, suggestMapping, suggestSource, suggestStatus,
} from './importCsv';

const CSV = `﻿Fecha;Nombre;Negocio;Teléfono;Mail;Origen;Estado;Vendedor;Comentario
03/11/2026;Pepe;Ferretería Pepe;099 123 456;pepe@ferre.uy;Instagram;No respondió;;
04/11/2026;Ana;;+598 98 111 222;;Anuncio WhatsApp;Asignado;Juan;llamar tarde
05/11/2026;Sin datos;;12;;Web;;;
06/11/2026;Pepe otra vez;;099123456;;Facebook formulario;Venta;Juan;
`;

describe('parseCsv + suggestMapping', () => {
  const parsed = parseCsv(CSV);
  it('reads semicolon CSV with BOM', () => {
    expect(parsed.headers[0]).toBe('Fecha');
    expect(parsed.rows).toHaveLength(4);
  });
  it('suggests sensible columns', () => {
    const m = suggestMapping(parsed.headers);
    expect(m).toMatchObject({
      Fecha: 'date', Nombre: 'contact_name', Negocio: 'business_name', 'Teléfono': 'phone',
      Mail: 'email', Origen: 'source', Estado: 'status', Vendedor: 'seller', Comentario: 'notes',
    });
  });
});

describe('value suggestions', () => {
  it.each([
    ['Instagram', 'instagram_organic'],
    ['Anuncio WhatsApp', 'meta_ads_whatsapp'],
    ['Facebook formulario', 'meta_ads_form'],
    ['Formulario + WhatsApp', 'meta_ads_form_whatsapp'],
    ['Google Ads', 'google_ads'],
    ['Google', 'google_organic'],
    ['Web', 'web'],
    ['', 'direct'],
    ['Feria', 'other'],
  ])('source %j -> %s', (v, k) => expect(suggestSource(v)).toBe(k));

  it.each([
    ['Venta', 'sale'],
    ['No venta', 'no_sale'],
    ['No respondió', 'no_reply'],
    ['Respondió', 'replied'],
    ['Asignado', 'assigned'],
    ['Ya es cliente', 'already_client'],
    ['Spam', 'discarded'],
    ['', 'new'],
  ])('status %j -> %s', (v, k) => expect(suggestStatus(v)).toBe(k));
});

describe('parseDate', () => {
  it.each([
    ['03/11/2026', '2026-11-03T12:00:00-03:00'],
    ['3/11/26', '2026-11-03T12:00:00-03:00'],
    ['2026-11-03', '2026-11-03T12:00:00-03:00'],
    ['03/11/2026 14:30', '2026-11-03T14:30:00-03:00'],
  ])('%s', (v, iso) => expect(parseDate(v)).toBe(iso));
  it.each(['', 'ayer', '31/02/2026', '13/13/2026'])('rejects %j', (v) => expect(parseDate(v)).toBeNull());
});

describe('prepareRows', () => {
  const parsed = parseCsv(CSV);
  const mapping = suggestMapping(parsed.headers);
  const rows = prepareRows(parsed.rows, mapping, { source: {}, status: {}, seller: { Juan: 'seller-1' } });

  it('normalizes and builds payloads', () => {
    expect(rows[0].payload).toMatchObject({
      phone_e164: '+59899123456', email: 'pepe@ferre.uy', source: 'instagram_organic',
      status: 'no_reply', occurred_at: '2026-11-03T12:00:00-03:00', channel: 'import',
    });
    expect(rows[1].payload).toMatchObject({ seller_id: 'seller-1', status: 'assigned', notes: 'llamar tarde' });
  });
  it('rejects rows without contact data', () => {
    expect(rows[2].payload).toBeNull();
    expect(rows[2].errors[0]).toMatch(/Sin teléfono/);
    expect(rows[2].line).toBe(4);
  });
  it('flags repeated phones in the file', () => {
    expect(rows[3].warnings.join()).toMatch(/fila 2/);
  });
  it('is stable across runs (idempotent re-import)', () => {
    expect(rowHash(parsed.rows[0])).toBe(rowHash({ ...parsed.rows[0] }));
    expect(rowHash(parsed.rows[0])).not.toBe(rowHash(parsed.rows[1]));
  });
});
