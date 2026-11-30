import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const edition = JSON.parse(readFileSync(new URL('../../data/editions/2027.json', import.meta.url), 'utf8'));

// Functional checks never contact form, analytics or embedded-video services.
test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
});

const { messages } = JSON.parse(readFileSync(new URL('../../data/homepage-translations.json', import.meta.url), 'utf8'));
for (const lang of ['en', 'de', 'es', 'it', 'fr']) {
  const text = key => lang === 'en' ? key : messages[key][lang];
  const { earlyBird } = edition;
  const price = amount => new Intl.NumberFormat(lang, {
    style: 'currency', currency: 'EUR', maximumFractionDigits: 0
  }).format(amount);
  const copy = {
    path: lang === 'en' ? '/' : '/' + lang + '/',
    description: text('Set up a reminder before price increase'),
    label: text('Your email address'), button: text('Get reminded'), source: 'Home - ' + lang.toUpperCase()
  };
  test(`${copy.path}: early-bird email signup is readable in the homepage hero`, async ({ page, browserName }) => {
    // Keep the published timer in its active state regardless of when this
    // regression runs; its target must agree with the confirmed edition record.
    const now = Date.parse(edition.earlyBird.countdownDeadline) - 32.5 * 86400000;
    await page.clock.setFixedTime(now);
    await page.goto(copy.path);
    await page.evaluate(() => document.fonts.ready);
    const panel = page.locator('.premiere-hero #early-bird');
    const form = page.locator('#reminder-form');
    await expect(panel).toHaveCount(1);
    await expect(form).toHaveCount(1);
    await expect(panel.locator('#reminder-form')).toHaveCount(1);
    await expect(panel.locator('details')).toHaveCount(0);
    const status = panel.locator('[data-countdown-status]');
    await expect(status).toBeVisible();
    await expect(panel).toHaveAccessibleName(text('Tickets'));
    await expect(status.locator('.premiere-price-now')).toHaveText(text('Early-bird price') + ' ' + price(earlyBird.priceEUR));
    await expect(status.locator('s')).toHaveText(price(earlyBird.regularPriceEUR));
    await expect(status.locator('s')).toHaveCSS('text-decoration-line', 'line-through');
    await expect(status).toContainText(text('Save €50'));
    await expect(status).not.toContainText(earlyBird.pass);
    await expect(status.locator('[data-countdown-fallback]')).toBeHidden();
    await expect(status.locator('time')).toHaveAttribute('datetime', earlyBird.endsOn);
    const ticket = panel.getByRole('link', { name: text('Buy your ticket'), exact: true });
    await expect(ticket).toHaveAttribute('href', edition.websiteTicketDestination.url);
    const ticketBox = await ticket.boundingBox();
    const formBox = await form.boundingBox();
    const priceBox = await status.boundingBox();
    expect(ticketBox.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(ticketBox.x + ticketBox.width / 2 - page.viewportSize().width / 2)).toBeLessThan(2);
    expect(ticketBox.y + ticketBox.height).toBeLessThan(formBox.y);
    expect(ticketBox.y + ticketBox.height).toBeLessThanOrEqual(priceBox.y);
    await expect(status).toHaveAttribute('aria-live', 'polite');
    const timer = panel.getByRole('timer');
    await expect(timer).toHaveAttribute('data-deadline', edition.earlyBird.countdownDeadline);
    await expect(timer).toHaveAccessibleName(text('Price increase in'));
    const unit = (n, u) => n.toLocaleString(lang, { style: 'unit', unit: u, unitDisplay: 'long' });
    await expect(timer.locator('[data-countdown-hours]')).toHaveText(unit(32, 'day') + ' ' + unit(12, 'hour'));
    await expect(timer).toHaveAttribute('aria-live', 'off');
    const description = panel.locator('#early-bird-description');
    await expect(description).toHaveText(copy.description);
    await expect(description).toBeInViewport({ ratio: 1 });
    await expect(form).toHaveAttribute('data-analytics-source', copy.source);
    await expect(form.locator('input[name="source"]')).toHaveValue(`${copy.source} | 2027 early bird`);

    const email = panel.getByRole('textbox', { name: copy.label, exact: true });
    const button = panel.getByRole('button', { name: new RegExp(`^${copy.button}`) });
    await expect(email).toHaveAttribute('type', 'email');
    await expect(email).toHaveAttribute('required', '');
    await expect(email).toHaveAttribute('autocomplete', 'email');
    await expect(email).toHaveAttribute('aria-describedby', 'early-bird-description');
    await expect(panel).toBeInViewport({ ratio: 1 });
    await expect(email).toBeInViewport({ ratio: 1 });
    await expect(button).toBeInViewport({ ratio: 1 });
    const emailBox = await email.boundingBox();
    const buttonBox = await button.boundingBox();
    for (const bounds of [emailBox, buttonBox]) {
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
    }
    const timerBox = await timer.boundingBox();
    if (page.viewportSize().width >= 1000) {
      expect((await panel.boundingBox()).width).toBeGreaterThan(800);
      expect(ticketBox.width).toBeGreaterThan(500);
      expect(priceBox.x + priceBox.width).toBeLessThan(timerBox.x);
      expect(timerBox.y).toBeLessThan(priceBox.y + priceBox.height);
      expect(emailBox.x + emailBox.width).toBeLessThan(buttonBox.x);
      expect(Math.abs(emailBox.y - buttonBox.y)).toBeLessThan(1);
    } else {
      expect(priceBox.y + priceBox.height).toBeLessThanOrEqual(timerBox.y);
      expect(emailBox.y + emailBox.height).toBeLessThanOrEqual(buttonBox.y);
    }
    await email.focus();
    await expect(email).toBeFocused();
    // Match the existing navigation tests: macOS WebKit uses Option-Tab
    // to include buttons and links with its default keyboard preferences.
    await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
    await expect(button).toBeFocused();
    expect(await panel.evaluate(el => {
      const dates = document.getElementById('edition-facts');
      const artists = document.getElementById('artist-showcase');
      const follows = Node.DOCUMENT_POSITION_FOLLOWING;
      return !!(dates.compareDocumentPosition(el) & follows) && !!(el.compareDocumentPosition(artists) & follows);
    }), 'The event date, booking panel and artist gallery follow reading order').toBe(true);
    expect(await panel.evaluate(el => {
      for (let parent = el; parent; parent = parent.parentElement) {
        const css = getComputedStyle(parent);
        if (css.visibility !== 'visible' || Number(css.opacity) < 1) return false;
      }
      const width = document.documentElement.clientWidth;
      return document.documentElement.scrollWidth <= width + 1 &&
        [...el.querySelectorAll('h2:not(.sr-only), p:not(.sr-only), [role="timer"], input:not([type="hidden"]), button')].every(content => {
          const bounds = content.getBoundingClientRect();
          return bounds.left >= 0 && bounds.right <= width + 1 && content.scrollWidth <= content.clientWidth + 1;
        });
    }), 'Signup remains opaque and its readable contents fit the viewport').toBe(true);
  });

  test(`${copy.path}: the expired offer keeps email updates and tickets accessible`, async ({ page }) => {
    await page.clock.install({ time: Date.parse(earlyBird.countdownDeadline) - 300000 });
    await page.goto(copy.path);
    const panel = page.locator('#early-bird');
    await expect(panel.getByRole('timer').locator('[data-countdown-hours]')).toHaveText(text('less than 1 hour'));
    await expect(panel.locator('s')).toHaveText(price(earlyBird.regularPriceEUR));
    await page.clock.fastForward(300000);
    await expect(panel.locator('[data-countdown-status]')).toHaveText(price(earlyBird.nextPriceEUR));
    await expect(panel.locator('s')).toHaveCount(0);
    await expect(panel.locator('.premiere-countdown')).toBeHidden();
    await expect(panel.locator('#early-bird-description')).toHaveText(text('Leave your email for 2027 congress updates.'));
    await expect(panel.getByRole('textbox', { name: copy.label })).toBeVisible();
    await expect(panel.locator('.premiere-hero-ticket')).toHaveAttribute('href', edition.websiteTicketDestination.url);
  });
}
