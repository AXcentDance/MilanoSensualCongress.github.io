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
        await expect(nav.getByRole('link')).toHaveCount(page.viewportSize().width <= 700 ? 2 : 6);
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

const visitPages = {
  en: ['Navigation menu', ['Weekend schedule', 'Hotel', 'Transfer', 'News'], ['/program', '/hotel', '/shuttle', '/news']],
  de: ['Navigationsmenü', ['Wochenendprogramm', 'Hotel', 'Transfer', 'News'], ['/de/wochenendprogramm', '/de/hotel', '/de/flughafentransfer', '/de/news']],
  es: ['Menú de navegación', ['Programa del fin de semana', 'Hotel', 'Traslado', 'Noticias'], ['/es/programa', '/es/hotel', '/es/traslado', '/es/news']],
  it: ['Menu di navigazione', ['Programma del weekend', 'Hotel', 'Transfer', 'News'], ['/it/programma', '/it/hotel', '/it/navetta', '/it/news']],
  fr: ['Menu de navigation', ['Programme du week-end', 'Hôtel', 'Transfert', 'Actualités'], ['/fr/programme', '/fr/hotel', '/fr/transfert', '/fr/news']],
};

for (const [language, [menu, labels, destinations]] of Object.entries(visitPages)) {
  for (const javaScriptEnabled of [true, false]) {
    test.describe(languages[language] + ' site header ' + (javaScriptEnabled ? 'with' : 'without') + ' JavaScript', () => {
      test.use({ javaScriptEnabled, reducedMotion: 'reduce' });
      test('one row and keyboard navigation through all four navigation links', async ({ page, baseURL }) => {
        await page.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
        const nav = page.locator('nav.e27-nav');
        const toggle = nav.getByRole('button', { name: menu });
        const links = nav.locator('.e27-visit-links a');
        const phone = page.viewportSize().width <= 700;
        await page.goto(homepages[language]);
        for (const [i, target] of destinations.entries()) {
          if (phone) {
            await toggle.focus();
            await page.keyboard.press('Enter');
            await expect(links.first()).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(links.first()).toBeHidden();
            await expect(toggle).toBeFocused();
            await page.keyboard.press('Space');
            await expect(links.first()).toBeVisible();
          }
          await expect(links).toHaveText(labels);
          await links.nth(i).focus();
          await page.keyboard.press('Enter');
          await expect(page).toHaveURL(baseURL + target);
          await expect(links.nth(i)).toHaveAttribute('aria-current', 'page');
          await expect(nav.locator('.home-languages [aria-current]')).toHaveAttribute('href', target);
          if (phone) await expect(links.first()).toBeHidden();
        }
        const summary = nav.locator('.home-languages summary');
        await summary.click();
        await expect(nav.locator('.home-languages ul')).toBeVisible();
        if (javaScriptEnabled) {
          await page.keyboard.press('Escape');
          await expect(summary).toBeFocused();
        } else await summary.click();
        await expect(nav.locator('.home-languages ul')).toBeHidden();
      });
    });
  }

  test(languages[language] + ' site header fits narrow phones and stays usable when rotated', async ({ page }) => {
    await page.goto(destinations[0]);
    const nav = page.locator('nav.e27-nav');
    const button = nav.locator('button');
    const links = nav.locator('.e27-visit-links');
    for (const width of [320, 368, 369, 375, 384, 385, 401, 700, 701, 768, 897]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.fonts.ready);
      const bounds = await nav.boundingBox();
      expect(bounds.height).toBeLessThan(90);
      await expect(nav.locator('.e27-nav-cta')).toBeInViewport({ ratio: 1 });
      await expect(nav.locator('.home-languages summary')).toBeInViewport({ ratio: 1 });
      if (width <= 700) {
        await button.click();
        await expect(links).toBeInViewport({ ratio: 1 });
        await page.mouse.click(width - 5, 250);
        await expect(links).toBeHidden();
      } else await expect(links).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await button.click();
    await page.setViewportSize({ width: 812, height: 375 });
    await expect(links).toBeInViewport({ ratio: 1 });
    expect((await links.boundingBox()).y).toBeGreaterThan((await button.boundingBox()).height);
    await page.keyboard.press('Escape');
    await expect(button).toBeHidden();
    await expect(links).toBeInViewport({ ratio: 1 });
  });
}
