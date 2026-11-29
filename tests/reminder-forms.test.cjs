const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const pages = ['index.html', 'de/index.html', 'es/index.html', 'it/index.html', 'fr/index.html', 'tickets.html', 'it/tickets.html'];
const messages = require('../data/homepage-translations.json').messages;

function mount(page, { reply = 'success', httpOK = true, networkError = false, analyticsError = false, sourceOverride, analyticsSourceOverride } = {}) {
  const html = readFileSync(resolve(__dirname, '..', page), 'utf8');
  const script = /<script\b(?=[^>]*\bdefer\b)[^>]*\bsrc="(\/js\/reminder-form\.js\?v=\d+)"[^>]*>/.exec(html);
  assert.ok(script, `${page} loads the shared reminder handler`);
  const handler = readFileSync(resolve(__dirname, '..', script[1].split('?')[0].slice(1)), 'utf8');
  const success = { innerHTML: /<template id="reminder-success">([\s\S]*?)<\/template>/.exec(html)[1] };
  const sourceTag = /<input\b[^>]*name="source"[^>]*>/.exec(html)[0];
  const source = sourceOverride ?? /\bvalue="([^"]+)"/.exec(sourceTag)[1];
  const formTag = /<form\b[^>]*id="reminder-form"[^>]*>/.exec(html)[0];
  const analyticsSource = analyticsSourceOverride ?? /data-analytics-source="([^"]+)"/.exec(formTag)?.[1];
  const action = /\baction="([^"]+)"/.exec(formTag)[1];
  const button = { innerHTML: 'Submit', disabled: false, querySelector: () => null };
  const container = { innerHTML: 'Original form', setAttribute() {} };
  const status = { hidden: true, style: {}, setAttribute() {} };
  let submit, finishRequest, timer, request;
  const leads = [];
  const form = {
    action,
    dataset: {
      analyticsSource,
      processing: /data-processing="([^"]+)"/.exec(html)[1],
      error: /data-error="([^"]+)"/.exec(html)[1]
    },
    querySelector: () => button,
    setAttribute() {}, removeAttribute() {}, after() {},
    addEventListener: (_, listener) => { submit = listener; }
  };
  const context = {
    document: {
      getElementById: id => ({ 'reminder-form': form, 'reminder-container': container, 'reminder-success': success })[id],
      createElement: () => status
    },
    FormData: class { get(key) { return key === 'email' ? '  test+reminder@example.com  ' : source; } },
    URL, AbortController,
    setTimeout: callback => { timer = callback; return 1; },
    clearTimeout: () => { timer = null; },
    fetch: (url, options) => {
      request = { url, options };
      return new Promise((resolve, reject) => {
        finishRequest = () => networkError ? reject(new Error('Offline'))
          : resolve({ ok: httpOK, text: async () => reply });
        options.signal.addEventListener('abort', () => reject(new Error('Timeout')));
      });
    },
    window: { mscAnalytics: { trackReminder: source => {
      if (analyticsError) throw new Error('Analytics unavailable');
      leads.push({ source });
    } } }
  };
  vm.runInNewContext(handler, context);
  return {
    html, source, analyticsSource: analyticsSource || source, button, container, status, leads,
    submit: () => submit.call(form, { preventDefault() {} }),
    finish: () => finishRequest(),
    timeout: () => timer(),
    request: () => request,
    timer: () => timer
  };
}

for (const page of pages) {
  const language = page.includes('/') ? page.split('/')[0] : 'en';
  const text = key => language === 'en' ? key : messages[key][language];
  test(`${page}: CSP permits the request and Google response redirect`, () => {
    const { html } = mount(page);
    for (const directive of ['connect-src', 'form-action']) {
      const policy = new RegExp(`${directive} ([^;]+)`).exec(html)[1].split(' ');
      assert.ok(policy.includes('https://script.google.com'));
      assert.ok(policy.includes('https://script.googleusercontent.com'));
    }
    assert.match(/<form\b[^>]*id="reminder-form"[^>]*>/.exec(html)[0], /\bmethod="GET"/);
    assert.doesNotMatch(html, /hiddenIframe|formspree\.io/);
  });

  test(`${page}: waits for acknowledgement, encodes fields and prevents duplicate sends`, async () => {
    const app = mount(page);
    const pending = app.submit();
    const request = app.request();
    assert.equal(request.url.searchParams.get('email'), 'test+reminder@example.com');
    assert.equal(request.url.searchParams.get('source'), app.source);
    assert.equal(request.options.mode, 'cors');
    assert.equal(request.options.cache, 'no-store');
    assert.equal(app.button.disabled, true);
    assert.ok(app.button.innerHTML.includes(text('Processing...').replace(/\.{3}|…/g, '').trim()));
    assert.equal(app.container.innerHTML, 'Original form');
    assert.equal(app.leads.length, 0);
    await app.submit();
    assert.equal(app.request(), request);
    app.finish();
    await pending;
    assert.ok(app.container.innerHTML.includes(text('Thank you!')));
    const artistsPath = language === 'it' ? '/it/artists' : '/artists';
    assert.equal(app.container.innerHTML.includes('href="' + artistsPath + '"'), page.endsWith('index.html'));
    assert.equal(app.leads.length, 1);
    const expectedAnalyticsSource = `${page.endsWith('index.html') ? 'Home' : 'Tickets'} - ${language.toUpperCase()}`;
    assert.equal(app.analyticsSource, expectedAnalyticsSource);
    assert.deepEqual(app.leads[0], { source: app.analyticsSource });
    assert.equal(app.timer(), null);
  });

  for (const [reason, options] of Object.entries({
    'server error': { httpOK: false },
    'unacknowledged response': { reply: 'error: spreadsheet unavailable' },
    'login HTML with HTTP 200': { reply: '<html>Sign in</html>' },
    'network failure': { networkError: true }
  })) {
    test(`${page}: ${reason} keeps the form and enables retry`, async () => {
      const app = mount(page, options);
      const pending = app.submit();
      app.finish();
      await pending;
      assert.equal(app.container.innerHTML, 'Original form');
      assert.equal(app.button.disabled, false);
      assert.equal(app.button.innerHTML, 'Submit');
      assert.equal(app.status.hidden, false);
      assert.equal(app.status.textContent, text('We could not confirm your reminder. Please try again or contact us on WhatsApp.'));
      assert.equal(app.leads.length, 0);
      assert.equal(app.timer(), null);
    });
  }

  test(`${page}: timeout cancels waiting and allows a fresh attempt`, async () => {
    const app = mount(page);
    const pending = app.submit();
    app.timeout();
    await pending;
    assert.equal(app.request().options.signal.aborted, true);
    assert.equal(app.status.hidden, false);
    assert.equal(app.button.disabled, false);
    assert.equal(app.leads.length, 0);
    const retry = app.submit();
    assert.equal(app.status.hidden, true);
    app.finish();
    await retry;
    assert.equal(app.leads.length, 1);
  });

  test(`${page}: analytics failure does not undo confirmed success`, async () => {
    const app = mount(page, { analyticsError: true });
    const pending = app.submit();
    app.finish();
    await pending;
    assert.ok(app.container.innerHTML.includes(text('Thank you!')));
    assert.equal(app.status.hidden, true);
  });
}

test('edition-specific signup labels are saved while established analytics sources are preserved', async () => {
  const app = mount('index.html', {
    sourceOverride: 'Home - EN | 2027 early bird',
    analyticsSourceOverride: 'Home - EN'
  });
  const pending = app.submit();
  assert.equal(app.request().url.searchParams.get('source'), 'Home - EN | 2027 early bird');
  assert.equal(app.leads.length, 0);
  app.finish();
  await pending;
  assert.deepEqual(app.leads, [{ source: 'Home - EN' }]);
});

test('forms without an analytics-source override retain their saved source for analytics', async () => {
  const app = mount('tickets.html');
  const pending = app.submit();
  app.finish();
  await pending;
  assert.equal(app.request().url.searchParams.get('source'), app.source);
  assert.deepEqual(app.leads, [{ source: app.source }]);
});
