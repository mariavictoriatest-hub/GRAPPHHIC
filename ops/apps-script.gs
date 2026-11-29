/**
 * CRM 1122 — operaciones gratis desde la cuenta digital@1122.com.uy
 *
 * 1) weeklyBackup(): todos los domingos baja la base completa y la guarda
 *    comprimida en una carpeta de Google Drive. Conserva las últimas 12.
 * 2) healthCheck(): cada hora verifica que Supabase responda (y de paso lo
 *    mantiene activo). Si falla 2 veces seguidas, manda un mail de alerta.
 *
 * Configuración (Proyecto > Configuración del proyecto > Propiedades del script):
 *   SUPABASE_URL      https://xxxx.supabase.co
 *   SUPABASE_ANON_KEY la anon key (la misma del panel)
 *   EXPORT_TOKEN      el mismo valor cargado como secreto en Supabase
 *   ALERT_EMAIL       a quién avisar (Vicky)
 *   BACKUP_FOLDER_ID  el id de la carpeta de Drive (lo que sigue a /folders/ en la URL)
 * Después ejecutá una vez installTriggers() y aceptá los permisos.
 */

const KEEP_BACKUPS = 12;

function props_() {
  return PropertiesService.getScriptProperties();
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(4).create();
  ScriptApp.newTrigger('healthCheck').timeBased().everyHours(1).create();
}

function weeklyBackup() {
  const p = props_();
  try {
    const res = UrlFetchApp.fetch(p.getProperty('SUPABASE_URL') + '/functions/v1/export-data', {
      method: 'get',
      headers: { 'x-export-token': p.getProperty('EXPORT_TOKEN') },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
    }
    const stamp = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    const blob = Utilities.gzip(Utilities.newBlob(res.getContentText(), 'application/json', 'crm-1122-' + stamp + '.json'));
    blob.setName('crm-1122-' + stamp + '.json.gz');
    const folder = DriveApp.getFolderById(p.getProperty('BACKUP_FOLDER_ID'));
    folder.createFile(blob);
    pruneOldBackups_(folder);
  } catch (err) {
    alert_('Falló el backup semanal del CRM', 'Error: ' + err + '\n\nRevisá el script de backup en Google Apps Script.');
    throw err;
  }
}

function pruneOldBackups_(folder) {
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^crm-1122-.*\.json\.gz$/.test(f.getName())) files.push(f);
  }
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  files.slice(KEEP_BACKUPS).forEach((f) => f.setTrashed(true));
}

function healthCheck() {
  const p = props_();
  let ok = false;
  let detail = '';
  try {
    const res = UrlFetchApp.fetch(p.getProperty('SUPABASE_URL') + '/rest/v1/sources?select=key&limit=1', {
      headers: { apikey: p.getProperty('SUPABASE_ANON_KEY') },
      muteHttpExceptions: true,
    });
    // RLS hides rows from anonymous callers, so an empty 200 still means "up".
    ok = res.getResponseCode() === 200;
    detail = 'HTTP ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200);
  } catch (err) {
    detail = String(err);
  }

  const previous = Number(p.getProperty('HEALTH_FAILS') || 0);
  const fails = ok ? 0 : previous + 1;
  p.setProperty('HEALTH_FAILS', String(fails));
  if (fails === 2) {
    alert_(
      'El CRM 1122 no responde',
      'Supabase no respondió en las últimas 2 verificaciones.\n' + detail +
      '\n\nSi el proyecto está en pausa: entrá a supabase.com, abrí el proyecto y tocá "Restore project".',
    );
  }
  if (ok && previous >= 2) {
    alert_('El CRM 1122 volvió a responder', 'Supabase responde de nuevo. No hace falta hacer nada.');
  }
}

function alert_(subject, body) {
  MailApp.sendEmail(props_().getProperty('ALERT_EMAIL'), '[CRM 1122] ' + subject, body);
}
