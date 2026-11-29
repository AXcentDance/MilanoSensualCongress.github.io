import { test, expect } from '@playwright/test';

const languages = { en: 'English', de: 'Deutsch', es: 'Español', it: 'Italiano', fr: 'Français' };
const paths = Object.keys(languages).map(lang => lang === 'en' ? '/' : '/' + lang + '/');

for (const [index, path] of paths.entries()) {
  const language = Object.keys(languages)[index];
  for (const javaScriptEnabled of [true, false]) {
    test(path + ': homepage language navigation with JavaScript ' + (javaScriptEnabled ? 'enabled' : 'disabled'), async ({ browser, baseURL }, info) => {
      const context = await browser.newContext({
        javaScriptEnabled, viewport: info.project.use.viewport,
        locale: language === 'en' ? 'fr-FR' : 'en-US'
      });
      try {
        await context.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
        const page = await context.newPage();
        const response = await page.goto(baseURL + path.replace(/(.)\/$/, '$1'));
        expect(response.status()).toBe(200);
        await expect(page).toHaveURL(baseURL + path);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        const home = page.locator('nav .e27-brand');
        await expect(home).toHaveAttribute('href', path);
        await expect(home).toHaveAccessibleName(/Milano Sensual Congress.*2027/);
        await home.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('h1')).toBeVisible();

        const menu = page.locator('.home-languages');
        const toggle = menu.locator('summary');
        await expect(toggle).toContainText(languages[language]);
        await toggle.focus();
        await page.keyboard.press('Enter');
        await expect(menu).toHaveAttribute('open', '');
        const links = menu.locator('a');
        await expect(links).toHaveText(Object.entries(languages).map(([code, name]) => code.toUpperCase() + ' · ' + name));
        expect(await links.evaluateAll(items => items.map(a => a.getAttribute('href')))).toEqual(paths);
        await expect(menu.locator('[aria-current="page"]')).toHaveAttribute('lang', language);
        const bounds = await menu.locator('ul').boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
        if (javaScriptEnabled) {
          await page.keyboard.press('Escape');
          await expect(menu).not.toHaveAttribute('open', '');
          await expect(toggle).toBeFocused();
          await toggle.click();
        }
        const next = (index + 1) % paths.length;
        await links.nth(next).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(baseURL + paths[next]);
        await expect(page.locator('html')).toHaveAttribute('lang', Object.keys(languages)[next]);
      } finally {
        await context.close();
      }
    });
  }
}
