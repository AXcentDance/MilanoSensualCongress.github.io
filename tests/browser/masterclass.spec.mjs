import { test, expect } from '@playwright/test';

const options = [
  { id: 'three-masterclasses', en: 'bachata-partnerwork-masterclasses', it: 'masterclass-bachata-partnerwork', teachers: ['Gero y Migle', 'Klau y Ros', 'Pablo y Raquel'] },
  { id: 'ladystyle', en: 'bachata-sensual-lady-style-masterclass', it: 'masterclass-bachata-sensual-lady-style', teachers: ['Alba'] },
  { id: 'dominican-bachata', en: 'dominican-bachata-masterclass', it: 'masterclass-bachata-dominicana', teachers: ['Aitor Gomez'] },
];

for (const lang of ['en', 'it']) {
  const base = lang === 'en' ? '/' : '/it/';
  test(`${base}: each masterclass card opens its own translated 2027 page`, async ({ page }) => {
    await page.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
    await page.goto(base);
    const cards = page.locator('.learning-masterclass-details');
    await expect(cards).toHaveCount(options.length);
    for (const [index, option] of options.entries()) {
      await expect(cards.nth(index)).toHaveAttribute('href', base + option[lang]);
    }
    await page.locator('.learning-masterclass-title a').click();
    await expect(page).toHaveURL(new RegExp(base + 'masterclass$'));
    for (const option of options) {
      await page.locator('#' + option.id).getByRole('link').click();
      await expect(page).toHaveURL(new RegExp(base + option[lang] + '$'));
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://milanosensualcongress.com' + base + option[lang]);
      for (const teacher of option.teachers) await expect(page.locator('main')).toContainText(teacher);
      if (option.id === 'dominican-bachata') await expect(page.locator('.stage-lead')).toContainText(/90.minut/);
      const other = lang === 'en' ? 'it' : 'en';
      await expect(page.locator('.e27-desktop .e27-languages a[lang="' + other + '"]')).toHaveAttribute('href', (other === 'en' ? '/' : '/it/') + option[other]);
      await expect(page.locator('main .stage-button')).toHaveAttribute('href', 'https://lasalsadelbaile.com/MSC2027');
      await expect(page.locator('main')).not.toContainText('€59');
      await page.locator('main .experience-text-link').click();
    }
    await expect(page.locator('#booking')).toContainText(lang === 'it' ? 'saranno annunciati' : 'will be announced');
  });
}
