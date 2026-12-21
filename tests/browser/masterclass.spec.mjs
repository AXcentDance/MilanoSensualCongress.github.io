import { test, expect } from '@playwright/test';

const options = [
  { id: 'three-masterclasses', en: 'bachata-partnerwork-masterclasses', de: 'bachata-partnerwork-masterclasses', es: 'masterclasses-bachata-en-pareja', it: 'masterclass-bachata-partnerwork', fr: 'masterclasses-bachata-en-couple', teachers: ['Gero y Migle', 'Klau y Ros', 'Pablo y Raquel'] },
  { id: 'ladystyle', en: 'bachata-sensual-lady-style-masterclass', de: 'bachata-sensual-ladystyle-masterclass', es: 'masterclass-bachata-sensual-ladystyle', it: 'masterclass-bachata-sensual-lady-style', fr: 'masterclass-bachata-sensual-ladystyle', teachers: ['Alba'] },
  { id: 'dominican-bachata', en: 'dominican-bachata-masterclass', de: 'dominikanische-bachata-masterclass', es: 'masterclass-bachata-dominicana', it: 'masterclass-bachata-dominicana', fr: 'masterclass-bachata-dominicaine', teachers: ['Aitor Gomez'] },
];

const partnerworkLabels = { en: 'Partnerwork', de: 'Partnerwork', es: 'Trabajo en pareja', it: 'In coppia', fr: 'Travail en couple' };

for (const [lang, label] of Object.entries(partnerworkLabels)) {
  const home = lang === 'en' ? '/' : `/${lang}/`;
  test(`${home}: the first masterclass ticket is labeled as partnerwork`, async ({ page }) => {
    await page.goto(home);
    const section = page.locator('.learning-masterclass');
    await expect(section.locator('.learning-masterclass-title').getByRole('link')).toHaveCount(0);
    const portraits = section.locator('.learning-masterclass-artists img');
    await expect(portraits).toHaveCount(5);
    const frames = await portraits.evaluateAll(images => images.map(img => [img.offsetWidth, img.offsetHeight]));
    for (const [width, height] of frames) {
      expect(width).toBeGreaterThan(0);
      expect(Math.abs(width - frames[0][0])).toBeLessThanOrEqual(1);
      expect(Math.abs(height - frames[0][1])).toBeLessThanOrEqual(1);
      expect(Math.abs(height - width * 1.25)).toBeLessThanOrEqual(1);
    }
    const firstCard = section.getByRole('article').first();
    await expect(firstCard.locator('.learning-masterclass-category')).toHaveText(label);
    await expect(firstCard.locator('.learning-masterclass-details')).toBeVisible();
    await expect(firstCard.locator('.learning-masterclass-ticket')).toBeVisible();
  });
}

const classCopy = {
  en: { advanced: 'For advanced dancers only.', schedule: 'will be announced' },
  de: { advanced: 'Nur für Fortgeschrittene.', schedule: 'werden noch bekannt gegeben' },
  es: { advanced: 'Solo para bailarines de nivel avanzado.', schedule: 'se anunciarán' },
  it: { advanced: 'Solo per ballerini di livello avanzato.', schedule: 'saranno annunciati' },
  fr: { advanced: 'Réservé aux danseurs de niveau avancé.', schedule: 'seront annoncés' },
};

for (const [lang, copy] of Object.entries(classCopy)) {
  const base = lang === 'en' ? '/' : '/' + lang + '/';
  test(`${base}: each masterclass card opens its own translated 2027 page`, async ({ page }) => {
    await page.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
    await page.goto(base);
    if (lang === 'en') {
      await expect(page.locator('.learning-masterclass-option h4')).toHaveText([
        '3 Partnerwork Masterclasses', '1.5h LadyStyle', '1.5h Dominican Bachata',
      ]);
    }
    const cards = page.locator('.learning-masterclass-details');
    await expect(cards).toHaveCount(options.length);
    for (const [index, option] of options.entries()) {
      await expect(cards.nth(index)).toHaveAttribute('href', base + option[lang]);
    }
    await page.locator('footer').getByRole('link', { name: 'Masterclass', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(base + 'masterclass$'));
    for (const option of options) {
      await page.locator('#' + option.id).getByRole('link').click();
      await expect(page).toHaveURL(new RegExp(base + option[lang] + '$'));
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://milanosensualcongress.com' + base + option[lang]);
      for (const teacher of option.teachers) await expect(page.locator('main')).toContainText(teacher);
      const intro = page.locator('.stage-studio-hero');
      await expect(intro.locator('.stage-lead strong')).toHaveText(copy.advanced);
      if (option.id === 'dominican-bachata') await expect(intro.locator('p.stage-lead')).toHaveCount(2);
      if (option.id !== 'three-masterclasses') {
        await expect(intro.locator('time')).toHaveAttribute('datetime', 'PT90M');
        await expect(intro.locator('time')).toContainText('90');
      }
      const other = lang === 'en' ? 'it' : 'en';
      await expect(page.locator('nav .home-languages a[lang="' + other + '"]')).toHaveAttribute('href', (other === 'en' ? '/' : '/it/') + option[other]);
      await expect(page.locator('main .stage-button')).toHaveAttribute('href', 'https://lasalsadelbaile.com/MSC2027');
      await expect(page.locator('main')).not.toContainText('€59');
      await page.locator('main .experience-text-link').click();
    }
    const booking = page.locator('#booking');
    await expect(booking).toContainText('Full Pass');
    await expect(booking.locator('a.experience-action').first()).toHaveAttribute('href', 'https://lasalsadelbaile.com/MSC2027');
    await expect(booking).toContainText(copy.schedule);
  });

  for (const demo of [
    { artist: 'Alba', id: 'alba-demo', page: options[1], file: 'alba-bachata-lady-style-demo.mp4' },
    { artist: 'Aitor', id: 'aitor-demo', page: options[2], file: 'msc-2026-aitor-gomez-dominican-bachata-demo.mp4' },
  ]) {
    test(base + ': ' + demo.artist + '’s demo plays only when the visitor starts it', async ({ page, browserName }) => {
      const mediaRequests = [];
      page.on('request', request => {
        if (request.url().endsWith('/' + demo.file)) mediaRequests.push(request.url());
      });
      await page.goto(base + demo.page[lang]);
      const video = page.locator('#' + demo.id + ' video');
      await video.scrollIntoViewIfNeeded();
      await expect(video).toBeVisible();
      await expect(video).toHaveAccessibleName(await page.locator('#' + demo.id + '-caption').textContent());
      await expect(video.locator('track[kind="captions"]')).toHaveAttribute('srclang', lang);
      await expect(video.locator('source')).toHaveAttribute('src', '/images/artists/' + demo.file);
      await expect(video).toHaveJSProperty('controls', true);
      await expect(video).toHaveJSProperty('autoplay', false);
      await expect(video).toHaveJSProperty('loop', false);
      await expect(video).toHaveJSProperty('paused', true);
      await expect(video).toHaveJSProperty('currentTime', 0);
      expect(mediaRequests).toHaveLength(0);

      if (browserName === 'chromium') {
        await video.press('Space');
      } else {
        await video.click();
      }
      await expect.poll(() => video.evaluate(player => player.currentTime)).toBeGreaterThan(0.15);
      expect(mediaRequests.length).toBeGreaterThan(0);
    });
  }
}
