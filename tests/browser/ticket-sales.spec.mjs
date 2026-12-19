import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const edition = JSON.parse(readFileSync(new URL('../../data/editions/2027.json', import.meta.url), 'utf8'));
const checkout = edition.websiteTicketDestination.url;
const routes = [
  ['en', '/contact', '/tickets', '2027 Full Passes are on sale now.'],
  ['de', '/de/kontakt', '/de/tickets', 'Der Full Pass für 2027 ist jetzt erhältlich.'],
  ['es', '/es/contacto', '/es/entradas', 'El Full Pass de 2027 ya está a la venta.'],
  ['it', '/it/contact', '/it/tickets', 'Il Full Pass 2027 è già in vendita.'],
  ['fr', '/fr/contact', '/fr/billets', 'Le Full Pass 2027 est en vente.'],
];

for (const [language, contact, tickets, status] of routes) {
  for (const javaScriptEnabled of [true, false]) {
    test.describe(tickets + (javaScriptEnabled ? ' with JavaScript' : ' without JavaScript'), () => {
      test.use({ javaScriptEnabled });
      test('contact shortcut leads to the active Full Pass checkout', async ({ page, baseURL }) => {
        // Intercept all external traffic, including the last click. No sale or analytics hit.
        await page.route('https://**/*', route => route.fulfill({ contentType: 'text/plain', body: '' }));
        await page.goto(contact);
        const shortcut = page.locator('.visit-contact-shortcuts a[href="' + tickets + '"]');
        await expect(shortcut).toBeVisible();
        await shortcut.click();
        await expect(page).toHaveURL(baseURL + tickets);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        await expect(page.locator('main header')).toContainText(status);
        await expect(page.locator('main')).not.toContainText('2026');
        await expect(page.locator('#reminder-form, #countdown, a[href*="MSC2026"]')).toHaveCount(0);
        for (const [code, , destination] of routes) {
          await expect(page.locator('.e27-desktop .e27-languages a[lang="' + code + '"]')).toHaveAttribute('href', destination);
          await expect(page.locator('.e27-mobile-menu .e27-languages a[lang="' + code + '"]')).toHaveAttribute('href', destination);
        }
        await expect(page.locator('#full-pass a')).toHaveAttribute('href', checkout);
        const buy = page.locator('main header a');
        await expect(buy).toHaveAttribute('href', checkout);
        // The no-script layout expands the mobile menu above the hero.
        const menuBuy = page.locator('#mobile-menu .e27-nav-cta');
        const firstBooking = !javaScriptEnabled && await menuBuy.isVisible() ? menuBuy : buy;
        await expect(firstBooking).toBeInViewport({ ratio: 1 });
        await expect(firstBooking).toHaveAttribute('href', checkout);
        await firstBooking.click();
        await expect(page).toHaveURL(checkout);
      });
    });
  }
}
