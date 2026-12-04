import { test, expect } from '@playwright/test';

const languages = { en: 'English', de: 'Deutsch', es: 'Español', it: 'Italiano', fr: 'Français' };
const homepages = Object.fromEntries(Object.keys(languages).map(lang => [lang, lang === 'en' ? '/' : '/' + lang + '/']));
const pages = Object.entries(homepages).map(([language, path]) => ({ language, path, destinations: homepages }));
const ambassadors = { en: '/promoters', de: '/de/botschafter', es: '/es/embajadores', it: '/it/promoters', fr: '/fr/ambassadeurs' };
for (const [language, path] of Object.entries(ambassadors)) pages.push({ language, path, destinations: ambassadors });

for (const { language, path, destinations } of pages) {
  const isHome = path === homepages[language];
  const codes = Object.keys(destinations);
  for (const javaScriptEnabled of [true, false]) {
    test(path + (isHome ? ': homepage' : ': ambassador') + ' language navigation with JavaScript ' + (javaScriptEnabled ? 'enabled' : 'disabled'), async ({ browser, baseURL }, info) => {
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
        await expect(home).toHaveAttribute('href', homepages[language]);
        await expect(home).toHaveAccessibleName(/Milano Sensual Congress.*2027/);
        if (isHome) {
          await home.focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('h1')).toBeVisible();
        }

        const nav = page.locator('nav.e27-nav');
        const booking = nav.locator('.e27-nav-cta');
        await expect(booking).toHaveAttribute('href', 'https://lasalsadelbaile.com/MSC2027');
        await expect(nav.getByRole('link')).toHaveCount(2);
        await expect(booking).toBeInViewport();
        const menu = nav.locator('.home-languages');
        const toggle = menu.locator('summary');
        await expect(toggle).toContainText(languages[language]);
        await toggle.focus();
        await page.keyboard.press('Enter');
        await expect(menu).toHaveAttribute('open', '');
        const links = menu.locator('a');
        await expect(links).toHaveText(codes.map(code => code.toUpperCase() + ' · ' + languages[code]));
        expect(await links.evaluateAll(items => items.map(a => a.getAttribute('href')))).toEqual(Object.values(destinations));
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
        const next = (codes.indexOf(language) + 1) % codes.length;
        await links.nth(next).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(baseURL + destinations[codes[next]]);
        await expect(page.locator('html')).toHaveAttribute('lang', codes[next]);
      } finally {
        await context.close();
      }
    });
  }
}
