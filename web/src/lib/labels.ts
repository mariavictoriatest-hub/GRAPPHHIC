export type LeadStatus =
  | 'new' | 'filter_sent' | 'replied' | 'no_reply' | 'assigned'
  | 'sale' | 'no_sale' | 'already_client' | 'discarded';

export const STATUS_ORDER: LeadStatus[] = [
  'new', 'filter_sent', 'replied', 'no_reply', 'assigned', 'sale', 'no_sale', 'already_client', 'discarded',
];

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'Nuevo',
  filter_sent: 'Filtro enviado',
  replied: 'Respondió',
  no_reply: 'No respondió',
  assigned: 'Asignado a vendedor',
  sale: 'Venta',
  no_sale: 'No venta',
  already_client: 'Ya es cliente',
  discarded: 'Descartado',
};

/** Statuses that need a reason when chosen. */
export const STATUS_NEEDS_REASON: LeadStatus[] = ['no_sale', 'discarded'];

export const NO_SALE_REASONS = ['Precio', 'No le interesa', 'No contesta al vendedor', 'Lo piensa / más adelante', 'Otro'];
export const DISCARD_REASONS = ['Spam', 'Particular, no es un negocio', 'Busca un servicio, no publicarse', 'Número equivocado', 'Otro'];

export const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  meta_form: 'Formulario de Meta',
  email_form: 'Formulario web (mail)',
  manual: 'Carga manual',
  import: 'Importado de la planilla',
};

export const DEPARTMENTS = [
  'Artigas', 'Canelones', 'Cerro Largo', 'Colonia', 'Durazno', 'Flores', 'Florida', 'Lavalleja',
  'Maldonado', 'Montevideo', 'Paysandú', 'Río Negro', 'Rivera', 'Rocha', 'Salto', 'San José',
  'Soriano', 'Tacuarembó', 'Treinta y Tres',
];

const dateFmt = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo', day: '2-digit', month: '2-digit', year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function fmtDate(iso: string | null | undefined): string {
  return iso ? dateFmt.format(new Date(iso)) : '';
}
export function fmtDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFmt.format(new Date(iso)) : '';
}

/** "hace 3 h", "hace 2 días" */
export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'recién';
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}
