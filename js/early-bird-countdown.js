(() => {
  'use strict';

  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  function formatHours(totalHours, locale) {
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    const parts = [];
    if (days) parts.push(days.toLocaleString(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' }));
    if (hours) parts.push(hours.toLocaleString(locale, { style: 'unit', unit: 'hour', unitDisplay: 'long' }));
    return parts.join(' ');
  }

  document.querySelectorAll('[data-early-bird-countdown]').forEach(timer => {
    const { deadline: value, daysLeft, tomorrow, lastDay, lastHour, expiredMessage, expiredDescription } = timer.dataset;
    const duration = timer.querySelector('[data-countdown-hours]');
    const format = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
    if (!format.test(value)) return;
    if (duration ? !lastHour : !daysLeft || !tomorrow || !lastDay) return;
    const deadline = Date.parse(value);
    const calendar = new Date(`${value.slice(0, 19)}Z`);
    // Date.parse alone normalizes dates such as February 30.
    if (!Number.isFinite(deadline) || !Number.isFinite(calendar.getTime()) ||
        calendar.toISOString().slice(0, 19) !== value.slice(0, 19)) return;

    const offer = timer.closest('section');
    const status = offer.querySelector('[data-countdown-status]');
    const description = offer.querySelector('#early-bird-description');
    const fallback = offer.querySelector('[data-countdown-fallback]');
    if (fallback) fallback.hidden = true;
    let nextUpdate;
    function refresh() {
      clearTimeout(nextUpdate);
      const remaining = deadline - Date.now();
      timer.hidden = remaining <= 0;
      if (timer.hidden) {
        if (status && expiredMessage) status.textContent = expiredMessage;
        if (description && expiredDescription) description.textContent = expiredDescription;
        return;
      }
      let delay;
      if (duration) {
        const wholeHours = Math.floor(remaining / hour);
        duration.textContent = wholeHours ? formatHours(wholeHours, document.documentElement.lang || 'en') : lastHour;
        // A whole hour drops from the display just after its exact boundary.
        delay = wholeHours ? remaining % hour + 1 : remaining;
      } else {
        // The cutoff is midnight after the final day in Italy.
        const days = Math.ceil(remaining / day) - 1;
        if (days === 0) timer.textContent = lastDay;
        else if (days === 1) timer.textContent = tomorrow;
        else timer.textContent = daysLeft.replace('{days}', String(days));
        delay = remaining - days * day;
      }
      if (!document.hidden) nextUpdate = setTimeout(refresh, delay);
    }
    document.addEventListener('visibilitychange', refresh);
    refresh();
  });
})();
