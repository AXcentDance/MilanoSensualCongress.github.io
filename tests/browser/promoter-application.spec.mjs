import {test, expect} from '@playwright/test';

const endpoint = 'https://script.google.com/macros/s/**/exec';
test.beforeEach(async ({context}) => {
  // Never submit test data to Google or the congress team.
  await context.route('https://**/*', route => route.abort());
});

async function requiredFields(page) {
  for (const [name, value] of Object.entries({name:'Alex & Test',phone:'+00123',country:'Italy',city:'Milano'}))
    await page.locator('#promoter-' + name).fill(value);
}

const pages = {en:'/promoters', de:'/de/botschafter', es:'/es/embajadores', it:'/it/promoters', fr:'/fr/ambassadeurs'};
const messages = {
  en:'We will get back to you via WhatsApp.', de:'Wir melden uns per WhatsApp bei dir.',
  es:'Nos pondremos en contacto contigo por WhatsApp.', it:'Ti ricontatteremo su WhatsApp.',
  fr:'Nous te recontacterons sur WhatsApp.'
};
const shirtPerks = {
  en: 'A Congress T-shirt',
  de: 'Ein Kongress-T-Shirt',
  es: 'Una camiseta del congreso',
  it: 'Una maglietta del congresso',
  fr: 'Un t-shirt du congrès',
};
const commissionPerks = {
  en: 'A commission for each sale made with your promo code',
  de: 'Eine Provision für jeden Verkauf mit deinem Promo-Code',
  es: 'Una comisión por cada venta realizada con tu código promocional',
  it: 'Una commissione per ogni vendita effettuata con il tuo codice promo',
  fr: 'Une commission pour chaque vente réalisée avec ton code promo',
};
for (const [language, path] of Object.entries(pages)) {
  test(path + ': application includes all fields and confirms a matching receipt', async ({page}, testInfo) => {
    let request;
    await page.route(endpoint, route => {
      expect(route.request().method()).toBe('POST');
      request = Object.fromEntries(new URLSearchParams(route.request().postData()));
      return route.fulfill({json:{ok:true,submissionId:request.submissionId}});
    });
    await page.goto(path);
    const photo = page.locator('.promoters-hero-photo');
    await expect(photo).toBeVisible();
    await expect(photo).toHaveAttribute('alt', /\S/);
    await expect.poll(() => photo.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('.promoters-hero .promoters-join')).toHaveAttribute('href','#ambassador-application');
    await expect(page.locator('#promoter-email, #promoter-social, option[value="dancer"]')).toHaveCount(0);
    await expect(page.locator('#promoter-phone')).toHaveJSProperty('required',true);
    await expect(page.locator('#promoter-role')).toHaveJSProperty('required',true);
    await expect(page.locator('#application-received')).toBeHidden();
    const perks = page.locator('.promoters-perks li');
    await expect(perks).toHaveCount(6);
    await expect(perks.filter({hasText: shirtPerks[language]})).toHaveText(shirtPerks[language]);
    await expect(perks.filter({hasText: commissionPerks[language]})).toHaveText(commissionPerks[language]);
    await expect(page.locator('#promoter-message')).toHaveJSProperty('required',false);
    await page.evaluate(() => document.fonts.ready);
    const bounds = await page.locator('.promoters-application-fields > div').evaluateAll(fields =>
      fields.map(field => { const r = field.getBoundingClientRect(); return {top:r.top,left:r.left,right:r.right}; }));
    expect(bounds).toHaveLength(6);
    const width = page.viewportSize().width;
    bounds.forEach((r, i) => {
      expect(r.right).toBeLessThanOrEqual(width);
      if (!i) return;
      if (width > 600 && i % 2) expect(r.top).toBeCloseTo(bounds[i-1].top,0);
      else expect(r.top).toBeGreaterThan(bounds[i-1].top);
    });
    await page.locator('#ambassador-application').screenshot({path:testInfo.outputPath('application-form.png'),animations:'disabled'});
    await requiredFields(page);
    await page.locator('#promoter-role').selectOption('teacher');
    await page.locator('#promoter-community').fill('Dance School');
    await page.locator('#promoter-message').fill('Local classes.\nSchool events.');
    const submit = page.locator('.promoters-application-submit');
    await submit.click();
    await expect(page).toHaveURL(url => url.pathname === path && url.hash === '#application-received');
    const receipt = page.locator('#application-received');
    await expect(receipt).toBeFocused();
    await expect(receipt).toContainText(messages[language]);
    await expect(page.locator('[data-application-form]')).toBeHidden();
    await expect(page.locator('.promoters-hero')).toBeHidden();
    await page.reload();
    await expect(receipt).toBeVisible();
    await expect(receipt.getByRole('link')).toHaveAttribute('href', language === 'en' ? '/' : '/' + language + '/');
    expect(request).toEqual({name:'Alex & Test',phone:'+00123',country:'Italy',city:'Milano',role:'teacher',
      community:'Dance School',message:'Local classes.\nSchool events.',website:'',language,
      response:'json',submissionId:expect.stringMatching(/^[0-9a-f-]{36}$/)});
  });

  test(path + ': phone and role are required and an unconfirmed receipt can be retried', async ({page}) => {
    const posts = [];
    await page.route(endpoint, route => {
      const data = new URLSearchParams(route.request().postData());
      posts.push(data);
      return route.fulfill({json:{ok:true,submissionId:posts.length === 1 ? 'different' : data.get('submissionId')}});
    });
    await page.goto(path);
    await requiredFields(page);
    const phone = page.locator('#promoter-phone');
    const submit = page.locator('.promoters-application-submit');
    await phone.fill('');
    await submit.click();
    expect(await phone.evaluate(input => input.validity.valueMissing)).toBe(true);
    const role = page.locator('#promoter-role');
    await role.selectOption('other');
    await phone.fill('   ');
    await submit.click();
    expect(await phone.evaluate(input => input.validity.customError)).toBe(true);
    expect(posts).toHaveLength(0);
    await phone.fill('+00123');
    await role.selectOption('');
    await submit.click();
    expect(await role.evaluate(select => select.validity.valueMissing)).toBe(true);
    expect(posts).toHaveLength(0);
    await role.selectOption('other');
    await submit.click();
    await expect(page.getByRole('status')).toHaveText(await page.locator('form[data-application-form]').getAttribute('data-error'));
    await expect(phone).toHaveValue('+00123');
    await submit.click();
    await expect(page.locator('#application-received')).toBeVisible();
    expect(posts).toHaveLength(2);
    expect(posts[1].get('submissionId')).toBe(posts[0].get('submissionId'));
    expect(posts[1].get('role')).toBe('other');
    for (const name of ['community','message']) expect(posts[1].get(name)).toBe('');
  });

  test(path + ': native form submits all details without JavaScript', async ({browser, baseURL}) => {
    const context = await browser.newContext({javaScriptEnabled:false,baseURL});
    try {
      await context.route('https://**/*', route => route.abort());
      const page = await context.newPage();
      let request;
      await page.route(endpoint, route => {
        request = new URLSearchParams(route.request().postData());
        return route.fulfill({contentType:'text/plain',body:'Received'});
      });
      await page.goto(path);
      await requiredFields(page);
      await page.locator('.promoters-application-submit').press('Enter');
      expect(request).toBeUndefined();
      expect(await page.locator('#promoter-role').evaluate(select => select.validity.valueMissing)).toBe(true);
      await page.locator('#promoter-role').selectOption('other');
      await page.locator('.promoters-application-submit').press('Enter');
      await expect(page.locator('body')).toContainText('Received');
      expect(request.get('phone')).toBe('+00123');
      expect(request.get('role')).toBe('other');
      expect(request.get('language')).toBe(language);
    } finally { await context.close(); }
  });
}
