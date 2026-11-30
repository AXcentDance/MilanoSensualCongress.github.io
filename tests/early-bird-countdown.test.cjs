const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const script = readFileSync(resolve(__dirname, '../js/early-bird-countdown.js'), 'utf8');
const deadline = '2026-12-31T00:00:00+01:00';

function mount({ cutoff = deadline, now = '2026-11-28T12:00:00Z', hours = false } = {}) {
  let clock = Date.parse(now);
  let visibilityChanged;
  let next;
  const status = { textContent: 'Early bird until 30 Dec 2026' };
  const description = { textContent: 'Get a reminder before the price goes up' };
  const offer = { querySelector: selector => ({ '[data-countdown-status]': status, '#early-bird-description': description })[selector] };
  const duration = { textContent: '' };
  const timer = {
    querySelector: selector => hours && selector === '[data-countdown-hours]' ? duration : null,
    hidden: true, textContent: '', closest: () => offer,
    dataset: { deadline: cutoff, lastHour: 'less than 1 hour', daysLeft: '{days} days left', tomorrow: 'Ends tomorrow', lastDay: 'Last day',
      expiredMessage: 'Early bird has ended.', expiredDescription: 'Leave your email for 2027 congress updates.' }
  };
  const document = {
    documentElement: { lang: 'en' }, hidden: false, querySelectorAll: () => [timer],
    addEventListener(event, listener) { assert.equal(event, 'visibilitychange'); visibilityChanged = listener; }
  };
  class Clock extends Date { static now() { return clock; } }
  vm.runInNewContext(script, {
    document, Date: Clock,
    setTimeout(callback, delay) { next = { callback, at: clock + delay }; return 1; },
    clearTimeout() { next = undefined; }
  });
  return { timer, duration, status, description, nextUpdate: () => next?.at,
    advance(to) { clock = Date.parse(to); if (next && clock >= next.at) next.callback(); },
    visibility(hidden) { document.hidden = hidden; visibilityChanged(); }
  };
}

test('the short countdown changes at midnight in Italy and keeps the final deadline visible', () => {
  const app = mount();
  assert.equal(app.timer.hidden, false);
  assert.equal(app.timer.textContent, '32 days left');
  assert.equal(app.nextUpdate(), Date.parse('2026-11-29T00:00:00+01:00'));
  app.advance('2026-12-29T00:00:00+01:00');
  assert.equal(app.timer.textContent, 'Ends tomorrow');
  app.advance('2026-12-30T00:00:00+01:00');
  assert.equal(app.timer.textContent, 'Last day');
  app.advance('2026-12-30T23:59:59.999+01:00');
  assert.equal(app.timer.textContent, 'Last day');
  assert.match(app.status.textContent, /30 Dec 2026/);
  app.advance(deadline);
  assert.equal(app.timer.hidden, true);
  assert.equal(app.status.textContent, 'Early bird has ended.');
  assert.match(app.description.textContent, /congress updates/);
  assert.equal(app.nextUpdate(), undefined);
});

test('equivalent offsets give the same day count and next update', () => {
  const original = mount();
  for (const cutoff of ['2026-12-30T23:00:00Z', '2026-12-30T18:00:00-05:00']) {
    const result = mount({ cutoff });
    assert.equal(result.timer.textContent, original.timer.textContent);
    assert.equal(result.nextUpdate(), original.nextUpdate());
  }
});

for (const cutoff of [null, '', 'invalid', '2026-12-30', '2026-12-30T23:00:00',
  '2026-02-30T23:00:00+01:00', '2026-12-30T24:00:00+01:00', '2026-12-30T23:00:00+25:00']) {
  test(`an invalid cutoff leaves the published date and reminder available: ${cutoff}`, () => {
    const app = mount({ cutoff });
    assert.equal(app.timer.hidden, true);
    assert.match(app.status.textContent, /30 Dec 2026/);
    assert.equal(app.nextUpdate(), undefined);
  });
}

test('a hidden tab catches up on return and a fresh visit after expiry shows the same offer state', () => {
  const app = mount();
  app.visibility(true);
  assert.equal(app.nextUpdate(), undefined);
  app.advance(deadline);
  app.visibility(false);
  const fresh = mount({ now: deadline });
  for (const result of [app, fresh]) {
    assert.equal(result.timer.hidden, true);
    assert.equal(result.status.textContent, 'Early bird has ended.');
    assert.match(result.description.textContent, /congress updates/);
    assert.equal(result.nextUpdate(), undefined);
  }
});

test('the hourly timer drops at the next hour and removes the offer at the Milan cutoff', () => {
  const app = mount({ hours: true, now: '2026-12-29T21:30:00+01:00' });
  assert.equal(app.duration.textContent, '1 day 2 hours');
  assert.equal(app.nextUpdate(), Date.parse('2026-12-29T22:00:00.001+01:00'));
  app.advance('2026-12-29T22:00:00.001+01:00');
  assert.equal(app.duration.textContent, '1 day 1 hour');
  app.advance('2026-12-30T23:30:00+01:00');
  assert.equal(app.duration.textContent, 'less than 1 hour');
  app.advance(deadline);
  assert.equal(app.timer.hidden, true);
  assert.equal(app.status.textContent, 'Early bird has ended.');
});
