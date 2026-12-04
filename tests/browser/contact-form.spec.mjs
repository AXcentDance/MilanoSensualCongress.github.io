import { test, expect } from '@playwright/test';

const pages = [
  ['en', '/contact', 'Send message', 'Message received'],
  ['de', '/de/kontakt', 'Nachricht senden', 'Nachricht erhalten'],
  ['es', '/es/contacto', 'Enviar mensaje', 'Mensaje recibido'],
  ['it', '/it/contact', 'Invia messaggio', 'Messaggio ricevuto'],
  ['fr', '/fr/contact', 'Envoyer le message', 'Message reçu'],
];
const receiver = 'https://script.google.com/macros/s/**/exec';

test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.fulfill({ contentType: 'text/plain', body: '' }));
});

for (const [language, path, sendLabel, receivedLabel] of pages) {
  test(`${path}: contact form validates, retries and confirms the matching receipt`, async ({ page }) => {
    const submissions = [];
    await page.route(receiver, route => {
      expect(route.request().method()).toBe('POST');
      const data = Object.fromEntries(new URLSearchParams(route.request().postData()));
      submissions.push(data);
      return route.fulfill({ json: { ok: true, submissionId: submissions.length === 1 ? 'unconfirmed' : data.submissionId } });
    });
    await page.goto(path + '?topic=promoters');
    await expect(page.locator('.stay-contact-header .stay-eyebrow, .visit-quick-help a[href*="wa.me"]')).toHaveCount(0);
    await expect(page.locator('.visit-quick-help a[href*="instagram.com"]')).toBeVisible();
    await expect(page.locator('.visit-social-whatsapp')).toHaveAttribute('href', /chat\.whatsapp\.com/);
    for (const [code, localizedPath] of pages) {
      await expect(page.locator(`.e27-desktop .e27-languages a[lang="${code}"]`)).toHaveAttribute('href', localizedPath);
      await expect(page.locator(`.e27-mobile-menu .e27-languages a[lang="${code}"]`)).toHaveAttribute('href', localizedPath);
    }
    const form = page.locator('#contact-form');
    const email = form.locator('[name=email]');
    const message = form.locator('textarea');
    const send = form.getByRole('button', { name: sendLabel });
    const status = form.getByRole('status');
    await expect(form.locator('select')).toHaveValue('promoters');
    await message.fill('  ');
    await send.click();
    expect(await email.evaluate(field => field.validity.valueMissing)).toBe(true);
    await email.fill('dancer@example.com');
    await send.click();
    expect(await message.evaluate(field => field.validationMessage)).toBe(await form.getAttribute('data-empty-message'));
    expect(submissions).toHaveLength(0);
    const enquiry = 'Tickets & travel\nCan we join as a group?';
    await message.fill(enquiry);
    await send.click();
    await expect(status).toHaveText(await form.getAttribute('data-error'));
    await expect(message).toHaveValue(enquiry);
    await send.click();
    await expect(status).toHaveText(await form.getAttribute('data-success'));
    await expect(form.getByRole('button', { name: receivedLabel })).toBeDisabled();
    expect(submissions).toHaveLength(2);
    expect(submissions[1]).toEqual(submissions[0]);
    expect(submissions[0]).toMatchObject({form: 'contact', name: '', email: 'dancer@example.com', topic: 'promoters', message: enquiry, language});
    expect(new URL(page.url()).pathname).toBe(path);
  });
}

test.describe('native form', () => {
  test.use({ javaScriptEnabled: false });
  for (const [language, path, sendLabel] of pages) {
    test(`${path}: contact form posts the reply address, topic and message without JavaScript`, async ({ page }) => {
      let received;
      await page.route(receiver, route => {
        expect(route.request().method()).toBe('POST');
        received = Object.fromEntries(new URLSearchParams(route.request().postData()));
        return route.fulfill({ contentType: 'text/plain', body: 'Receipt from test endpoint' });
      });
      await page.goto(path);
      const form = page.locator('#contact-form');
      await form.locator('[name=email]').fill('dancer@example.com');
      await form.locator('select').selectOption('hotel');
      await form.locator('textarea').fill('Can we book a room?');
      const submit = form.getByRole('button', { name: sendLabel });
      await submit.evaluate(button => button.scrollIntoView({block:'center', behavior:'instant'}));
      await submit.click();
      await expect(page.locator('body')).toHaveText('Receipt from test endpoint');
      expect(received).toMatchObject({form: 'contact', name: '', email: 'dancer@example.com', topic: 'hotel', message: 'Can we book a room?', language});
    });
  }
});
