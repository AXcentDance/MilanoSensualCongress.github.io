import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const data = JSON.parse(readFileSync(new URL('../../data/community-2026.json', import.meta.url), 'utf8'));
const { statisticsConfirmation } = data;
const countries = data.countries.filter(country => !data.homepageOmittedCountries.includes(country.code));

function displayedValue(entry, field, lang) {
  const value = entry.statistics?.[field];
  if (value == null) return lang === 'en' ? 'To be confirmed' : 'Da confermare';
  const estimated = data.statisticsMode === 'demo' && statisticsConfirmation[field]?.[entry.code] !== value;
  const formatted = new Intl.NumberFormat(lang, { maximumSignificantDigits: 15 }).format(value);
  return (estimated ? '≈' : '') + formatted + (field === 'dancerPercent' ? '%' : '');
}

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled });
    for (const [path, lang] of [['/', 'en'], ['/it/', 'it']]) {
      test(`${path}: six flags are visible and one control opens the full roster`, async ({ page }) => {
        await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(path + '#home-nations');
        const section = page.locator('main > .premiere-hero ~ #home-nations');
        await expect(section.locator('svg, .nations-atlas, .nations-story')).toHaveCount(0);
        await expect(section.locator('#nations-key')).toBeHidden();
        await expect(section.locator('.nations-featured')).toHaveAccessibleDescription(/≈/);
        const barWidths = await section.locator('.nations-featured li').evaluateAll(items => items.map(item => ({
          country: item.dataset.country,
          share: item.style.getPropertyValue('--share'),
          background: getComputedStyle(item, '::after').backgroundImage,
        })));
        for (const bar of barWidths) {
          expect(bar.share).toBe(countries.find(country => country.code === bar.country).statistics.dancerPercent + '%');
          expect(bar.background).toContain('linear-gradient');
        }
        await expect(section.locator('h2')).toBeVisible();
        await expect(section.locator('.nations-edition')).toContainText('2026');
        await expect(section.locator('#congress-facts')).toBeVisible();
        await expect(section.locator('#congress-facts strong')).toHaveText([lang === 'en' ? '1,000+' : '1.000+', '50+', '70+', '50+']);
        await expect(section.locator('#congress-facts small')).toHaveText(lang === 'en'
          ? ['dancers', 'nations', 'guest artists', 'teaching artists'] : ['ballerini', 'nazioni', 'artisti ospiti', 'artisti docenti']);
        await expect(section.locator('#nations-breakdown-title')).toHaveText(lang === 'en' ? 'Top Countries' : 'Paesi più rappresentati');
        await expect(section.locator('.nations-featured [data-country="RO"]')).toContainText('≈6%');
        const details = section.locator('details');
        const toggle = details.locator('summary');
        const more = lang === 'en' ? 'Show 41 more countries' : 'Mostra altri 41 paesi';
        const less = lang === 'en' ? 'Show fewer countries' : 'Mostra meno paesi';
        const visibleCountries = section.locator('[data-country]:visible');
        await expect(details).not.toHaveAttribute('open', '');
        await expect(toggle).toContainText(more, { useInnerText: true });
        await expect(visibleCountries).toHaveCount(6);
        await expect(details.locator('.nations-roster')).toBeHidden();
        expect(await details.locator('img').evaluateAll(flags => flags.every(flag => !flag.getClientRects().length))).toBe(true);
        const previewHeight = await section.evaluate(el => el.offsetHeight);
        if (javaScriptEnabled) {
          await toggle.click();
        } else {
          // The native disclosure accepts keyboard input even during browser hash scrolling.
          await toggle.focus();
          await page.keyboard.press('Enter');
        }
        await expect(details).toHaveAttribute('open', '');
        await expect(toggle).toContainText(less, { useInnerText: true });
        await expect(visibleCountries).toHaveCount(countries.length);
        expect(await section.evaluate(el => el.offsetHeight)).toBeGreaterThan(previewHeight);
        const rows = await section.locator('[data-country]').evaluateAll(entries => entries.map(row => ({
          code: row.dataset.country,
          name: row.querySelector('.nations-country-name').innerText,
          share: row.querySelector('.nations-share').innerText,
        })));
        const byCode = new Map(rows.map(row => [row.code, row]));
        for (const country of countries) {
          const { name, share } = byCode.get(country.code);
          expect(name).toBe(country.name[lang]);
          expect(share).toBe(displayedValue(country, 'dancerPercent', lang));
        }
        const flags = section.locator('.nations-country-name img');
        for (const flag of await flags.all()) {
          if (await flag.evaluate(img => img.complete && img.naturalWidth > 1)) continue;
          await flag.evaluate(img => img.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await expect.poll(() => flag.evaluate(img => img.complete && img.naturalWidth > 1)).toBe(true);
        }
        await expect.poll(() => flags.evaluateAll(list => list.filter(img =>
          !img.complete || img.naturalWidth <= 1 || img.currentSrc !== img.src).map(img => img.src))).toEqual([]);
        const clipped = await section.evaluate(root => [...root.querySelectorAll('h2, h3, p, ul, li, .nations-country-name')].filter(node => {
          const box = node.getBoundingClientRect();
          // A font's ascenders or descenders can extend beyond its line box.
          // Only a constrained overflow mode can clip them or create an inner scroller.
          const cutsOffRows = getComputedStyle(node).overflowY !== 'visible' && node.scrollHeight > node.clientHeight + 1;
          return box.left < -1 || box.right > document.documentElement.clientWidth + 1 ||
            node.scrollWidth > node.clientWidth + 1 || cutsOffRows;
        }).map(node => node.innerText.slice(0, 40)));
        expect(clipped).toEqual([]);
        await toggle.focus();
        await page.keyboard.press('Space');
        await expect(details).not.toHaveAttribute('open', '');
        await expect(toggle).toBeFocused();
        await expect(visibleCountries).toHaveCount(6);
        expect(await section.evaluate(el => el.offsetHeight)).toBe(previewHeight);
        await page.keyboard.press('Enter');
        await expect(visibleCountries).toHaveCount(countries.length);
        expect(errors).toEqual([]);
      });
    }
  });
}
