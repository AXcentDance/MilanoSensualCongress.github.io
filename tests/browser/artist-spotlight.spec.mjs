import { test, expect } from '@playwright/test';

const article = '/news/gero-y-migle-bachata-milan-2027';
const clip = '/images/news/gero-y-migle-primera-vez-geneva-2026.mp4';

test.beforeEach(async ({ context }) => {
  await context.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
});

test('Artist spotlight: the News menu leads to the article and film without a homepage shortcut', async ({ page }, info) => {
  const movies = [];
  page.on('request', request => { if (request.url().endsWith(clip)) movies.push(request.url()); });
  await page.goto('/');
  await expect(page.locator('.premiere-hero a[href^="/news"]')).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const menu = nav.getByRole('button', { name: 'Navigation menu' });
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole('link', { name: 'News', exact: true }).click();
  await expect(page).toHaveURL(/\/news$/);
  await expect(page.locator('.spotlight-stars i')).toHaveCount(7);
  await expect(page.locator('.spotlight-label img')).toHaveAttribute('src', '/images/flags/it.svg');
  await page.getByRole('link', { name: /Read the story/ }).click();
  await expect(page).toHaveURL(article);
  await expect(page.getByRole('heading', { name: 'Gero y Migle', level: 1 })).toBeVisible();
  const play = page.locator('.spotlight-play');
  const dialog = page.getByRole('dialog');
  const film = dialog.locator('video');
  await expect(play).toHaveAttribute('href', clip);
  expect(movies).toEqual([]);
  if (info.project.use.hasTouch) await play.tap();
  else await play.press('Enter');
  await expect(dialog).toBeVisible();
  await expect.poll(() => film.evaluate(v => !v.paused && v.currentTime > 0.2 && !v.muted && !v.error)).toBe(true);
  await expect(dialog.getByRole('status')).toBeHidden();
  await expect(dialog.getByRole('link')).toHaveCount(0);
  if (info.project.use.hasTouch) await dialog.getByRole('button', { name: 'Close video' }).tap();
  else await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.locator('video').evaluate(v => v.paused && v.currentTime < .1)).toBe(true);
  await expect(page.getByRole('link', { name: 'Explore the masterclasses' })).toHaveAttribute('href', '/bachata-partnerwork-masterclasses');
});

test('Artist spotlight: reduced motion keeps the graphic still and a failed clip has a fallback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**' + clip, route => route.fulfill({ status: 404, body: '' }));
  await page.goto(article);
  await expect(page.locator('.spotlight-portrait')).toBeVisible();
  await expect(page.locator('script[src*="gsap"]')).toHaveCount(0);
  await page.locator('.spotlight-play').click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.getByRole('status').getByRole('link')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=nbCbiVxRTeA');
  await expect(page.getByRole('link', { name: /Full video on YouTube/ })).toBeVisible();
});

test.describe('Without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('Artist spotlight: direct film, portrait and class details remain available', async ({ page }) => {
    await page.goto(article);
    await expect(page.locator('.spotlight-portrait')).toBeVisible();
    await expect(page.locator('.spotlight-play')).toHaveAttribute('href', clip);
    await expect(page.locator('.spotlight-copy')).toContainText('two bachata workshops');
    await expect(page.locator('.spotlight-copy a[href^="https:"]')).toHaveCount(1);
    await expect(page.getByRole('link', { name: '@geroymigleoficial' })).toHaveAttribute('href', 'https://www.instagram.com/geroymigleoficial/');
    await expect(page.locator('.spotlight-event')).toContainText('one of our three advanced partnerwork masterclasses');
    await expect(page.locator('.spotlight-event')).toContainText('Klau y Ros and Pablo y Raquel');
  });
});
