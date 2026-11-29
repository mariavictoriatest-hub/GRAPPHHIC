import Papa from 'papaparse';
import { normalizePhone, type SupportedCountry } from './phone';
import type { LeadStatus } from './labels';

export type ImportField =
  | 'phone' | 'email' | 'contact_name' | 'business_name' | 'department' | 'locality'
  | 'rubro' | 'source' | 'sub_source' | 'status' | 'status_reason' | 'seller' | 'date'
  | 'notes' | 'ignore' | 'extra';

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  phone: 'Teléfono',
  email: 'Email',
  contact_name: 'Nombre del contacto',
  business_name: 'Nombre del negocio',
  department: 'Departamento',
  locality: 'Localidad',
  rubro: 'Rubro',
  source: 'Origen',
  sub_source: 'Campaña / detalle del origen',
  status: 'Estado',
  status_reason: 'Motivo',
  seller: 'Vendedor',
  date: 'Fecha de ingreso',
  notes: 'Notas',
  extra: 'Guardar como dato extra',
  ignore: 'No importar',
};

export type Mapping = Record<string, ImportField>;

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsv(text: string): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const headers = (result.meta.fields ?? []).filter((h) => h !== '');
  return { headers, rows: result.data };
}

export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const HEADER_RULES: [RegExp, ImportField][] = [
  [/whats|tel|cel|movil|numero|phone/, 'phone'],
  [/mail|correo/, 'email'],
  [/negocio|empresa|comercio|razon|local\b|fantasia|marca/, 'business_name'],
  [/contacto|nombre|cliente|persona/, 'contact_name'],
  [/departamento|depto|dpto/, 'department'],
  [/localidad|ciudad|barrio|zona/, 'locality'],
  [/rubro|categoria|actividad|sector/, 'rubro'],
  [/campan|anuncio|conjunto|formulario/, 'sub_source'],
  [/origen|fuente|canal|via|medio|source/, 'source'],
  [/motivo|razon de/, 'status_reason'],
  [/estado|etapa|status|resultado/, 'status'],
  [/vendedor|asignado|ejecutivo/, 'seller'],
  [/fecha|dia|ingreso|alta|date/, 'date'],
  [/nota|comentario|observ/, 'notes'],
];

/** Suggests a target field per column. Each target is used at most once (except extra/ignore). */
export function suggestMapping(headers: string[]): Mapping {
  const used = new Set<ImportField>();
  const mapping: Mapping = {};
  for (const h of headers) {
    const n = norm(h);
    const rule = HEADER_RULES.find(([re, field]) => re.test(n) && !used.has(field));
    const field = rule ? rule[1] : 'extra';
    if (field !== 'extra') used.add(field);
    mapping[h] = field;
  }
  return mapping;
}

export function suggestSource(value: string): string {
  const n = norm(value);
  if (!n) return 'direct';
  const meta = /face|fb|meta|ads|anuncio|pauta/.test(n);
  if (/whats|wsp|wpp/.test(n) && /form/.test(n)) return 'meta_ads_form_whatsapp';
  if (/whats|wsp|wpp/.test(n) && meta) return 'meta_ads_whatsapp';
  if (/form/.test(n) && (meta || /lead/.test(n))) return 'meta_ads_form';
  if (/google ads|adwords|sem\b|gads/.test(n)) return 'google_ads';
  if (/insta|\big\b/.test(n)) return 'instagram_organic';
  if (/google|organic|seo/.test(n)) return 'google_organic';
  if (/1122|guia ?movil|sitio oficial/.test(n)) return 'official_site';
  if (/web|sitio|pagina|landing/.test(n)) return 'web';
  if (meta) return 'meta_ads_form';
  if (/recom|referid|boca/.test(n)) return 'referral';
  if (/directo|whats|wsp|wpp/.test(n)) return 'direct';
  return 'other';
}

export function suggestStatus(value: string): LeadStatus {
  const n = norm(value);
  if (!n) return 'new';
  if (/no ?venta|perdid|no compr|no le interes|no interesad/.test(n)) return 'no_sale';
  if (/ya es cliente|cliente/.test(n)) return 'already_client';
  if (/descart|spam|particular|no es negocio/.test(n)) return 'discarded';
  if (/venta|vendid|ganad|cerrad/.test(n)) return 'sale';
  if (/no respon|no contest|sin respuesta/.test(n)) return 'no_reply';
  if (/asign|derivad|vendedor|pasad/.test(n)) return 'assigned';
  if (/respond|contest/.test(n)) return 'replied';
  if (/filtro|enviad|contactad|escrib/.test(n)) return 'filter_sent';
  return 'new';
}

/** Dates as people type them in a spreadsheet, read as Montevideo time (UTC-3, no DST). */
export function parseDate(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  let y: number, mo: number, d: number, h = 12, mi = 0;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    [y, mo, d] = [+m[1], +m[2], +m[3]];
    if (m[4]) [h, mi] = [+m[4], +m[5]];
  } else {
    m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    [d, mo, y] = [+m[1], +m[2], +m[3]];
    if (y < 100) y += 2000;
    if (m[4]) [h, mi] = [+m[4], +m[5]];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCMonth() !== mo - 1) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:00-03:00`;
}

/** Deterministic 64-bit FNV-1a, so re-importing the same file does not duplicate anything. */
export function rowHash(row: Record<string, string>): string {
  const s = JSON.stringify(Object.keys(row).sort().map((k) => [k, (row[k] ?? '').trim()]));
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export interface ValueMaps {
  source: Record<string, string>;      // raw value -> source key
  status: Record<string, LeadStatus>;  // raw value -> status
  seller: Record<string, string | null>; // raw value -> seller id
}

export interface PreparedRow {
  line: number;
  payload: Record<string, unknown> | null;
  errors: string[];
  warnings: string[];
  phoneKey: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function distinctValues(rows: Record<string, string>[], column: string | undefined): string[] {
  if (!column) return [];
  return [...new Set(rows.map((r) => (r[column] ?? '').trim()))].sort((a, b) => a.localeCompare(b));
}

export function columnFor(mapping: Mapping, field: ImportField): string | undefined {
  return Object.keys(mapping).find((h) => mapping[h] === field);
}

export function prepareRows(
  rows: Record<string, string>[],
  mapping: Mapping,
  maps: ValueMaps,
  defaultCountry: SupportedCountry = 'UY',
): PreparedRow[] {
  const get = (row: Record<string, string>, field: ImportField) => {
    const col = columnFor(mapping, field);
    return col ? (row[col] ?? '').trim() : '';
  };
  const seen = new Map<string, number>();

  return rows.map((row, i) => {
    const line = i + 2; // header is line 1
    const errors: string[] = [];
    const warnings: string[] = [];

    const rawPhone = get(row, 'phone');
    const phone = normalizePhone(rawPhone, defaultCountry);
    if (rawPhone && !phone) warnings.push(`Teléfono no válido: "${rawPhone}"`);

    const rawEmail = get(row, 'email').toLowerCase();
    const email = EMAIL_RE.test(rawEmail) ? rawEmail : null;
    if (rawEmail && !email) warnings.push(`Email no válido: "${rawEmail}"`);

    if (!phone && !email) errors.push('Sin teléfono ni email válidos');

    const rawDate = get(row, 'date');
    const date = parseDate(rawDate);
    if (rawDate && !date) warnings.push(`Fecha no reconocida: "${rawDate}"`);

    if (phone) {
      const prev = seen.get(phone.key);
      if (prev) warnings.push(`Mismo teléfono que la fila ${prev}: se suma al mismo lead`);
      else seen.set(phone.key, line);
    }

    const details: Record<string, string> = {};
    for (const [col, field] of Object.entries(mapping)) {
      if (field === 'extra' && (row[col] ?? '').trim()) details[col] = row[col].trim();
    }

    const rawSource = get(row, 'source');
    const rawStatus = get(row, 'status');
    const rawSeller = get(row, 'seller');
    const sellerId = rawSeller ? maps.seller[rawSeller] ?? null : null;
    if (rawSeller && !sellerId) warnings.push(`Vendedor "${rawSeller}" sin asociar`);
    if (rawSeller && !sellerId) details['Vendedor (planilla)'] = rawSeller;

    const payload = errors.length
      ? null
      : {
          channel: 'import',
          phone_e164: phone?.e164 ?? null,
          email,
          contact_name: get(row, 'contact_name') || null,
          business_name: get(row, 'business_name') || null,
          department: get(row, 'department') || null,
          locality: get(row, 'locality') || null,
          rubro: get(row, 'rubro') || null,
          notes: get(row, 'notes') || null,
          source: maps.source[rawSource] ?? suggestSource(rawSource),
          sub_source: get(row, 'sub_source') || (rawSource || null),
          status: maps.status[rawStatus] ?? suggestStatus(rawStatus),
          status_reason: get(row, 'status_reason') || null,
          seller_id: sellerId,
          occurred_at: date,
          details,
          external_id: 'import:' + rowHash(row),
        };

    return { line, payload, errors, warnings, phoneKey: phone?.key ?? null };
  });
}
