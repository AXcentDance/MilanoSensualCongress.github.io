(() => {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const topic = form.elements.topic;
  const requestedTopic = new URLSearchParams(window.location.search).get('topic');
  if ([...topic.options].some(option => option.value === requestedTopic)) topic.value = requestedTopic;

  // The native POST also works without JavaScript.
  if (!window.fetch || !window.crypto?.randomUUID) return;
  const status = form.querySelector('[role="status"]');
  const button = form.querySelector('button[type="submit"]');
  const controls = [...form.querySelectorAll('input, select, textarea, button')];
  let lastPayload = '';
  let submissionId = '';

  form.addEventListener('input', event => event.target.setCustomValidity?.(''));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const message = form.elements.message;
    if (!message.value.trim()) {
      message.setCustomValidity(form.dataset.emptyMessage);
      message.reportValidity();
      return;
    }
    const data = new URLSearchParams(new FormData(form));
    const payload = data.toString();
    if (payload !== lastPayload) {
      submissionId = crypto.randomUUID();
      lastPayload = payload;
    }
    data.set('response', 'json');
    data.set('submissionId', submissionId);
    for (const control of controls) control.disabled = true;
    status.textContent = form.dataset.pending;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(form.action, {
        method: 'POST', body: data, credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      const receipt = await response.json();
      if (!response.ok || receipt.ok !== true || receipt.submissionId !== submissionId) throw Error('Missing contact receipt');
      form.reset();
      button.textContent = form.dataset.submitted;
      status.textContent = form.dataset.success;
    } catch {
      for (const control of controls) control.disabled = false;
      status.textContent = form.dataset.error;
    } finally {
      clearTimeout(timeout);
    }
  });
})();
