// Both forms use the existing private AMBASSADOR_CONFIG = { sheetId, recipient }
// and the hourly trigger installed by enableNotificationRetries.
const APPLICATION_FIELDS = ['name','phone','country','city','role','community','message','language'];
const APPLICATION_HEADERS = ['Full name','Phone / WhatsApp','Country','City','Role','School, community or organisation','More about yourself','Language'];
const APPLICATION_ROLES = {promoter:'Promoter', teacher:'Teacher', school:'Dance school', organiser:'Event organiser', creator:'Content creator', other:'Other'};
const CONTACT_TOPICS = {
  general: 'A question about the congress', tickets: 'Tickets & passes', hotel: 'Hotels & travel',
  schools: 'Dance schools & groups', promoters: 'Promoters & collaborations', artists: 'Artists & show proposals'
};
const APPLICATIONS = {tab: 'Applications', headers: APPLICATION_HEADERS, subject: 'MSC 2027 | New ambassador application'};
const CONTACT = {tab: 'Contact form', headers: ['Name', 'Reply email', 'Topic', 'Message', 'Language'], subject: 'MSC 2027 | New contact enquiry'};
const CONTACT_RECEIPTS = {
  en: {success: 'Your message was received. Thank you!', error: 'We could not confirm your message. Go back to the form and try again.'},
  de: {success: 'Deine Nachricht ist angekommen. Vielen Dank!', error: 'Wir konnten den Eingang deiner Nachricht nicht bestätigen. Geh zurück zum Formular und versuche es erneut.'},
  es: {success: 'Hemos recibido tu mensaje. ¡Gracias!', error: 'No hemos podido confirmar la recepción de tu mensaje. Vuelve al formulario e inténtalo de nuevo.'},
  it: {success: 'Abbiamo ricevuto il tuo messaggio. Grazie!', error: 'Non siamo riusciti a confermare la ricezione del tuo messaggio. Torna al modulo e riprova.'},
  fr: {success: 'Nous avons bien reçu ton message. Merci !', error: 'Nous n’avons pas pu confirmer la réception de ton message. Reviens au formulaire et réessaie.'}
};

const APPLICATION_RECEIPTS = {
  en: {title: 'Application received', message: 'We will get back to you via WhatsApp.', error: 'Submission could not be confirmed. Go back to the form and try again.'},
  de: {title: 'Bewerbung erhalten', message: 'Wir melden uns per WhatsApp bei dir.', error: 'Der Eingang konnte nicht bestätigt werden. Geh zurück zum Formular und versuche es erneut.'},
  es: {title: 'Solicitud recibida', message: 'Nos pondremos en contacto contigo por WhatsApp.', error: 'No se pudo confirmar el envío. Vuelve al formulario e inténtalo de nuevo.'},
  it: {title: 'Candidatura ricevuta', message: 'Ti ricontatteremo su WhatsApp.', error: 'Invio non confermato. Torna al modulo e riprova.'},
  fr: {title: 'Candidature reçue', message: 'Nous te recontacterons sur WhatsApp.', error: 'La réception n’a pas pu être confirmée. Reviens au formulaire et réessaie.'}
};

function doGet(event) {
  if (event && event.parameter && event.parameter.form === 'contact') return json_({service:'msc-contact-2027', languages:Object.keys(CONTACT_RECEIPTS)});
  return json_({service:'msc-ambassadors-2027', languages:Object.keys(APPLICATION_RECEIPTS)});
}

function doPost(event) {
  const p = event && event.parameter || {};
  const form = p.form === 'contact' ? CONTACT : APPLICATIONS;
  const lock = LockService.getScriptLock();
  let ok = false;
  try {
    if (!event.postData || event.postData.length > 16000 || p.website) throw Error('Invalid request');
    const values = form === CONTACT ? contactValues_(p) : applicationValues_(p);
    const id = applicationId_(p, values);
    lock.waitLock(15000);
    const sheet = submissionSheet_(form);
    const idColumn = form.headers.length + 2;
    const last = sheet.getLastRow();
    const match = last > 1 && sheet.getRange(2,idColumn,last-1,1).createTextFinder(id).matchEntireCell(true).findNext();
    const row = match ? match.getRow() : last + 1;
    if (!match) {
      sheet.getRange(row,2,1,idColumn-1).setNumberFormat('@');
      sheet.getRange(row,1,1,idColumn).setValues([[new Date(), ...values.map(v => v ? "'" + v : ''), id]]);
      sheet.getRange(row,1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
      SpreadsheetApp.flush();
    }
    ok = true; // A delayed notification must not make a saved submission look lost.
    if (!sheet.getRange(row,idColumn+1).getValue()) notifySubmission_(form, sheet, row);
  } catch (error) {
    if (ok) console.warn(form.tab + ' notification pending retry.');
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
  if (p.response === 'json') return json_({ok:ok, submissionId:p.submissionId || ''});
  if (form === CONTACT) {
    const copy = Object.prototype.hasOwnProperty.call(CONTACT_RECEIPTS, p.language)
      ? CONTACT_RECEIPTS[p.language] : CONTACT_RECEIPTS.en;
    return ContentService.createTextOutput(ok ? copy.success : copy.error);
  }
  const language = Object.prototype.hasOwnProperty.call(APPLICATION_RECEIPTS, p.language) ? p.language : 'en';
  const copy = APPLICATION_RECEIPTS[language];
  if (!ok) return ContentService.createTextOutput(copy.error);
  return HtmlService.createHtmlOutput(
    '<!doctype html><html lang="' + language + '"><body style="font:1.1rem/1.6 system-ui;background:#0b1d1c;color:#fff8eb">' +
    '<main style="max-width:38rem;margin:15vh auto;padding:1.5rem"><p>Milano Sensual Congress 2027</p>' +
    '<h1>' + copy.title + '</h1><p>' + copy.message + '</p></main></body></html>'
  ).setTitle(copy.title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function applicationValues_(p) {
  const values = APPLICATION_FIELDS.map((key, index) => {
    const value = String(p[key] || '').trim();
    if (index < 4 && !value) throw Error('Missing required field');
    if (value.length > (key === 'message' ? 1200 : 100)) throw Error('Field too long');
    const controls = key === 'message' ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[\x00-\x1f\x7f]/;
    if (controls.test(value)) throw Error('Invalid text');
    return value;
  });
  if (!Object.prototype.hasOwnProperty.call(APPLICATION_RECEIPTS, values[7])) throw Error('Invalid language');
  if (!Object.prototype.hasOwnProperty.call(APPLICATION_ROLES, values[4])) throw Error('Invalid role');
  values[4] = APPLICATION_ROLES[values[4]];
  return values;
}

function applicationId_(p, values) {
  if (p.submissionId || p.response === 'json') {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.submissionId || '')) throw Error('Invalid submission ID');
    return p.submissionId;
  }
  // Native HTML submissions can be refreshed or retried without JavaScript.
  const body = JSON.stringify([Math.floor(Date.now()/600000), values]);
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8)
    .map(byte => ('0' + (byte & 255).toString(16)).slice(-2)).join('');
}

function contactValues_(p) {
  const name = String(p.name || '').trim();
  const email = String(p.email || '').trim();
  const message = String(p.message || '').trim();
  const singleLine = /[\x00-\x1f\x7f]/;
  if (name.length > 100 || singleLine.test(name)) throw Error('Invalid name');
  if (email.length > 254 || !/^[^\s@<>,;:"()\\\[\]]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*$/i.test(email) || singleLine.test(email)) throw Error('Invalid reply email');
  if (!message || message.length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message)) throw Error('Invalid message');
  if (!Object.prototype.hasOwnProperty.call(CONTACT_TOPICS, p.topic)) throw Error('Invalid contact topic');
  if (!Object.prototype.hasOwnProperty.call(CONTACT_RECEIPTS, p.language)) throw Error('Invalid contact language');
  return [name, email, CONTACT_TOPICS[p.topic], message, p.language];
}

function submissionSheet_(form) {
  const sheet = SpreadsheetApp.openById(AMBASSADOR_CONFIG.sheetId).getSheetByName(form.tab);
  if (!sheet || sheet.getRange(1, form.headers.length + 2).getValue() !== 'Submission ID') throw Error('Unexpected sheet layout');
  return sheet;
}

function notifySubmission_(form, sheet, row) {
  const entry = sheet.getRange(row,1,1,form.headers.length + 1).getDisplayValues()[0];
  const lines = form.headers.map((label, i) => label + ': ' + (entry[i+1] || 'Not provided'));
  const url = sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId() + '&range=A' + row;
  const options = form === CONTACT ? {replyTo: entry[2]} : {};
  MailApp.sendEmail(AMBASSADOR_CONFIG.recipient, form.subject,
    ['Received (Milan time): ' + entry[0], ...lines, '', url].join('\n'), options);
  sheet.getRange(row,form.headers.length + 3).setValue(new Date()).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  SpreadsheetApp.flush();
}

function retryNotifications() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    for (const form of [APPLICATIONS, CONTACT]) {
      try {
        const sheet = submissionSheet_(form);
        const last = sheet.getLastRow();
        if (last < 2) continue;
        const rows = sheet.getRange(2,form.headers.length + 2,last-1,2).getValues();
        let remaining = Math.min(25, MailApp.getRemainingDailyQuota());
        for (let i = 0; i < rows.length && remaining > 0; i++) {
          if (!rows[i][0] || rows[i][1]) continue;
          notifySubmission_(form, sheet, i + 2);
          remaining--;
        }
      } catch (error) {
        console.warn(form.tab + ' notifications pending retry.');
      }
    }
  } finally { lock.releaseLock(); }
}

function enableNotificationRetries() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'retryNotifications')) {
    ScriptApp.newTrigger('retryNotifications').timeBased().everyHours(1).create();
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
