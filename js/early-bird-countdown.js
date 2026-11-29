(() => {
  'use strict';

  const day = 24 * 60 * 60 * 1000;
  document.querySelectorAll('[data-early-bird-countdown]').forEach(timer => {
    const { deadline: value, daysLeft, tomorrow, lastDay, expiredMessage, expiredDescription } = timer.dataset;
    const format = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
    if (!format.test(value) || !daysLeft || !tomorrow || !lastDay) return;
    const deadline = Date.parse(value);
    const calendar = new Date(`${value.slice(0, 19)}Z`);
    // Date.parse alone normalizes dates such as February 30.
    if (!Number.isFinite(deadline) || !Number.isFinite(calendar.getTime()) ||
        calendar.toISOString().slice(0, 19) !== value.slice(0, 19)) return;

    const offer = timer.closest('section');
    const status = offer.querySelector('[data-countdown-status]');
    const description = offer.querySelector('#early-bird-description');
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
      // The cutoff is midnight after the final day in Italy.
      const days = Math.ceil(remaining / day) - 1;
      if (days === 0) timer.textContent = lastDay;
      else if (days === 1) timer.textContent = tomorrow;
      else timer.textContent = daysLeft.replace('{days}', String(days));
      if (!document.hidden) nextUpdate = setTimeout(refresh, remaining - days * day);
    }
    document.addEventListener('visibilitychange', refresh);
    refresh();
  });
})();
