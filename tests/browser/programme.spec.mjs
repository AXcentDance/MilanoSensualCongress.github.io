import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const edition = JSON.parse(readFileSync(new URL('../../data/editions/2027.json', import.meta.url)));
for (const path of ['/program', '/de/wochenendprogramm', '/es/programa', '/it/programma', '/fr/programme']) {
  test(path + ': provisional activity hours and one lunch break', async ({ page }) => {
    await page.route('https://**/*', route => route.fulfill({ status: 200, body: '' }));
    await page.goto(path);
    await expect(page.locator('.stage-program-hero .stage-kicker')).toHaveCount(0);
    const gap = await page.locator('#weekend-title').evaluate(title =>
      title.getBoundingClientRect().top - document.querySelector('h1').getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(32);
    await expect(page.locator('.weekend-day')).toHaveCount(3);
    for (const [index, day] of edition.provisionalProgramme.days.entries()) {
      const panel = page.locator('.weekend-day').nth(index);
      await expect(panel.locator('header time')).toHaveAttribute('datetime', day.date);
      const classes = day.sessions.filter(s => s.activity !== 'lunch');
      await expect(panel.locator('li span')).toHaveText(classes.map(s => s.start + ' – ' + s.end));
      for (const [row, session] of classes.entries()) {
        for (const [col, field, nextDay] of [[0,'start',session.startsNextDay],[1,'end',session.endsNextDay]]) {
          const date = new Date(day.date + 'T12:00:00Z');
          if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
          await expect(panel.locator('li').nth(row).locator('time').nth(col)).toHaveAttribute('datetime',
            date.toISOString().slice(0, 10) + 'T' + session[field] + ':00+01:00');
        }
      }
    }
    const lunch = edition.provisionalProgramme.days[1].sessions.filter(s => s.activity === 'lunch');
    expect(lunch.map(s => [s.start, s.end])).toEqual([['13:00', '15:00']]);
    await expect(page.locator('.weekend-grid + .experience-note time')).toHaveText(lunch.flatMap(s => [s.start,s.end]));
    const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())['@graph'];
    const event = graph.find(node => node['@id'] === edition.eventId);
    expect(event.startDate).toBe(edition.startDate);
    expect(event.endDate).toBe(edition.endDate);
    expect(event.subEvent).toBeUndefined();
  });
}
