const { chromium } = require('playwright');
const out = require('os').tmpdir() + '/';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 300)));
  await page.goto((process.env.BASE_URL || 'http://localhost:3000') + '/primer', { waitUntil: 'load' });
  const launcher = page.locator('#omega-widget').getByRole('button', { name: /Razgovor sa asistentom/ });
  await launcher.waitFor({ timeout: 15000 });
  await page.waitForTimeout(3200); // the teaser appears after 2.5 s
  await page.screenshot({ path: out + 'primer-1-teaser.png' });
  await launcher.click();
  const chat = page.frameLocator('#omega-widget iframe');
  await chat.getByRole('button', { name: 'Koliko košta šišanje?' }).click();
  await chat.locator('ol[aria-label="Izvor"]').first().waitFor({ timeout: 15000 });
  await chat.getByRole('textbox').fill('Hoću da zakažem termin za farbanje');
  await chat.getByRole('button', { name: 'Pošalji', exact: true }).click();
  await chat.getByRole('heading', { name: 'Zahtev za termin' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + 'primer-2-form.png' });
  await chat.getByLabel('Ime i prezime').fill('Ana Anić');
  await chat.getByLabel('Telefon').fill('064 123 4567');
  await chat.getByLabel('Kada vam odgovara').fill('subota pre podne');
  await chat.getByRole('checkbox').check();
  await chat.getByRole('button', { name: 'Pošalji zahtev' }).click();
  await chat.getByText('Hvala, Ana Anić!').waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + 'primer-3-sent.png' });
  console.log('errors:', errors);

  // phone
  const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await phone.goto((process.env.BASE_URL || 'http://localhost:3000') + '/primer', { waitUntil: 'load' });
  const l2 = phone.locator('#omega-widget').getByRole('button', { name: /Razgovor sa asistentom/ });
  await l2.waitFor({ timeout: 15000 });
  await phone.screenshot({ path: out + 'phone-1.png' });
  await l2.click();
  const c2 = phone.frameLocator('#omega-widget iframe');
  await c2.getByRole('button', { name: 'Kada radite?' }).click();
  await c2.locator('ol[aria-label="Izvor"]').first().waitFor({ timeout: 15000 });
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: out + 'phone-2.png' });
  await phone.goto((process.env.BASE_URL || 'http://localhost:3000') + '/', { waitUntil: 'load' });
  await phone.waitForTimeout(1500);
  await phone.screenshot({ path: out + 'phone-home.png', fullPage: true });
  await browser.close();
})().catch((e) => { console.error('FAILED', e.message.slice(0, 900)); process.exit(1); });
