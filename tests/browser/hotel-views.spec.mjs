import { test, expect } from '@playwright/test';

const routes = [
  ['/hotel','/shuttle'], ['/de/hotel','/de/flughafentransfer'], ['/es/hotel','/es/traslado'],
  ['/it/hotel','/it/navetta'], ['/fr/hotel','/fr/transfert']
];
for (const [hotel, shuttle] of routes) {
  for (const javaScriptEnabled of [true, false]) {
    test(hotel + ': hotel and transfer links with JavaScript ' + javaScriptEnabled, async ({ browser, baseURL }, info) => {
      const context = await browser.newContext({ javaScriptEnabled, viewport: info.project.use.viewport });
      try {
        await context.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
        const page = await context.newPage();
        await page.goto(baseURL + hotel);
        await expect(page.locator('main h1')).toHaveText('Devero Hotel.');
        await expect(page.locator('#as-hotel-cambiago')).toContainText('AS Hotel Cambiago');
        const transfer = page.locator('.stay-hotel-hero a');
        await expect(transfer).toHaveAttribute('href', shuttle);
        await transfer.click();
        await expect(page).toHaveURL(baseURL + shuttle);
        const legs = page.locator('.shuttle-leg');
        await expect(legs).toHaveCount(2);
        await expect(legs.first().locator('time')).toHaveAttribute('datetime', '2027-11-19T16:00:00+01:00');
        await expect(legs.last().locator('time')).toHaveAttribute('datetime', '2027-11-21T14:00:00+01:00');
        await page.locator('main a[href="' + hotel + '"]').click();
        await expect(page).toHaveURL(baseURL + hotel);
      } finally { await context.close(); }
    });
  }
}
