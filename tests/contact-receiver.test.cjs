const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('scripts/ambassador-receiver.gs', 'utf8');
const sample = { form: 'contact', name: '=Dancer', email: 'dancer@example.com', topic: 'hotel',
  message: 'A question about\nrooms & travel', language: 'en', response: 'json', submissionId: '7dcc9a95-cf9b-43ed-b50f-88141f813996' };

function stubSheet(headers) {
  const rows = [headers];
  return {
    rows, getSheetId: () => 42, getLastRow: () => rows.length,
    getParent: () => ({ getUrl: () => 'https://example.test/workbook' }),
    getRange(row, column, count = 1, width = 1) {
      const values = () => rows.slice(row - 1, row - 1 + count).map(line => line.slice(column - 1, column - 1 + width));
      return {
        getValue: () => rows[row - 1]?.[column - 1], getValues: values,
        getDisplayValues: () => values().map(line => line.map(v => String(v).replace(/^'/, ''))),
        setNumberFormat() { return this; },
        setValue(v) { rows[row - 1][column - 1] = v; return this; },
        setValues([line]) { rows[row - 1] ??= []; rows[row - 1].splice(column - 1, width, ...line); },
        createTextFinder(id) { return { matchEntireCell() { return this; }, findNext() {
          const offset = values().findIndex(line => line[0] === id);
          return offset < 0 ? null : { getRow: () => row + offset };
        } }; }
      };
    }
  };
}

function receiver() {
  const applications = stubSheet([...Array(9).fill(''), 'Submission ID', 'Email sent at']);
  const contacts = stubSheet(['Received (Milan time)', 'Name', 'Reply email', 'Topic', 'Message', 'Language', 'Submission ID', 'Email sent at']);
  const sent = [];
  const mail = { sendEmail: (...args) => sent.push(args), getRemainingDailyQuota: () => 100 };
  const context = { Date, console, MailApp: mail, AMBASSADOR_CONFIG: {sheetId: 'fixture', recipient: 'owner@example.test'},
    LockService: { getScriptLock: () => ({waitLock() {}, tryLock: () => true, hasLock: () => true, releaseLock() {}}) },
    SpreadsheetApp: { openById: () => ({getSheetByName: name => ({Applications: applications, 'Contact form': contacts})[name]}), flush() {} },
    ContentService: { MimeType: {JSON:'json'}, createTextOutput: text => ({text, setMimeType: () => JSON.parse(text)}) },
    HtmlService: { createHtmlOutput: html => ({html, setTitle(title) { this.title = title; return this; }, addMetaTag() { return this; }}) }
  };
  vm.runInNewContext(code, context);
  const send = (changes = {}) => context.doPost({parameter: {...sample, ...changes}, postData: {length: 300}});
  return { applications, contacts, sent, mail, send, context };
}

test('contact enquiry goes to its own tab, mails the fixed organizer and sets the visitor as reply-to', () => {
  const r = receiver();
  assert.equal(r.send().submissionId, sample.submissionId);
  assert.equal(r.send().ok, true);
  assert.equal(r.applications.rows.length, 1);
  assert.equal(r.contacts.rows.length, 2);
  assert.deepEqual(r.contacts.rows[1].slice(1, 7), ["'=Dancer", "'dancer@example.com", "'Hotels & travel", "'" + sample.message, "'en", sample.submissionId]);
  assert.ok(r.contacts.rows[1][7] instanceof Date);
  assert.equal(r.sent.length, 1);
  const [to, subject, body, options] = r.sent[0];
  assert.equal(to, 'owner@example.test');
  assert.match(subject, /contact enquiry/);
  assert.equal(options.replyTo, sample.email);
  assert.ok(body.includes(sample.message));
  assert.ok(body.includes('#gid=42&range=A2'));
});

test('invalid enquiries have no side effects and an email failure can be retried after saving', () => {
  const r = receiver();
  for (const invalid of [{email: ''}, {email: 'x@y.z\nBcc: other@example.com'}, {email: 'x@example.com,second@example.com'}, {topic:'toString'}, {language:'xx'}, {language:'toString'}, {message:' \t'}, {message:'x'.repeat(2001)}, {website:'bot'}, {submissionId:'wrong'}]) {
    assert.equal(r.send(invalid).ok, false);
  }
  assert.equal(r.contacts.rows.length, 1);
  const sendEmail = r.mail.sendEmail;
  r.mail.sendEmail = () => { throw Error('Temporarily unavailable'); };
  assert.equal(r.send({name:''}).ok, true);
  assert.equal(r.contacts.rows[1][7], undefined);
  r.mail.sendEmail = sendEmail;
  r.context.retryNotifications();
  r.context.retryNotifications();
  assert.equal(r.sent.length, 1);
  assert.ok(r.contacts.rows[1][7] instanceof Date);
  assert.equal(r.contacts.rows.length, 2);
});

test('the existing ambassador submission still uses Applications and its notification subject', () => {
  const r = receiver();
  assert.equal(r.send({form: undefined, name:'Dancer', country:'Italy', city:'Milano', phone:'+39000', role:'teacher'}).ok, true);
  assert.equal(r.contacts.rows.length, 1);
  assert.equal(r.applications.rows.length, 2);
  assert.match(r.sent[0][1], /ambassador application/);
  assert.equal(r.context.doGet().service, 'msc-ambassadors-2027');
  assert.equal(r.context.doGet({parameter:{form:'contact'}}).service, 'msc-contact-2027');
});

test('anonymous contact submissions store each supported language and return a localized native receipt', () => {
  const receipts = {
    en: ['Your message was received. Thank you!', 'We could not confirm'],
    de: ['Deine Nachricht ist angekommen. Vielen Dank!', 'Wir konnten den Eingang'],
    es: ['Hemos recibido tu mensaje. ¡Gracias!', 'No hemos podido confirmar'],
    it: ['Abbiamo ricevuto il tuo messaggio. Grazie!', 'Non siamo riusciti'],
    fr: ['Nous avons bien reçu ton message. Merci !', 'Nous n’avons pas pu confirmer']
  };
  assert.deepEqual(receiver().context.doGet({parameter:{form:'contact'}}).languages, Object.keys(receipts));
  for (const [language, [success, error]] of Object.entries(receipts)) {
    const r = receiver();
    assert.equal(r.send({language, response: ''}).text, success);
    assert.equal(r.contacts.rows[1][5], "'" + language);
    assert.equal(r.sent.length, 1);
    assert.ok(r.send({language, email: '', response: ''}).text.startsWith(error));
    assert.equal(r.contacts.rows.length, 2);
    assert.equal(r.sent.length, 1);
  }
});


test('ambassador applications record the form locale and return its native confirmation', () => {
  const success = {en:'We will get back to you via WhatsApp.', de:'Wir melden uns per WhatsApp bei dir.', es:'Nos pondremos en contacto contigo por WhatsApp.', it:'Ti ricontatteremo su WhatsApp.', fr:'Nous te recontacterons sur WhatsApp.'};
  for (const [locale, message] of Object.entries(success)) {
    const r = receiver();
    const request = {form:undefined, name:'Test', country:'Italy', city:'Milano', phone:'+39000',
      role:'teacher', language:locale, response:''};
    const receipt = r.send(request);
    assert.ok(receipt.html.includes('<html lang="' + locale + '">'));
    assert.ok(receipt.html.includes('<p>' + message + '</p>'));
    assert.ok(receipt.html.includes('<h1>' + receipt.title + '</h1>'));
    assert.equal(r.applications.rows[1][8], "'" + locale);
    assert.equal(r.send({...request, response:'json', language:'xx'}).ok, false);
  }
});
