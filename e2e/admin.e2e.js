const { chromium } = require('playwright');
const out = require('os').tmpdir() + '/';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 300)));
  const step = (name) => console.log('ok:', name);

  // not signed in → login
  await page.goto(BASE + '/admin', { waitUntil: 'load' });
  if (!page.url().endsWith('/admin/login')) throw new Error('expected redirect to login, got ' + page.url());
  step('panel requires sign-in');
  await page.getByLabel('Lozinka').fill('pogresna');
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await page.getByText('Lozinka nije tačna.').waitFor();
  step('wrong password refused');
  await page.getByLabel('Lozinka').fill('omega-dev');
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await page.getByRole('heading', { name: 'Asistenti' }).waitFor();
  await page.screenshot({ path: out + 'admin-1-list.png' });
  step('signed in, list shown');

  // create a bot
  await page.getByRole('link', { name: 'Novi asistent' }).click();
  await page.getByLabel('Ime asistenta').fill('Zoki');
  await page.getByLabel('Naziv firme').fill('Auto servis Brzi');
  await page.getByRole('button', { name: 'Napravi asistenta' }).click();
  await page.getByText('Asistent je napravljen').waitFor();
  const botId = page.url().match(/bots\/(bot_[A-Za-z0-9]+)/)[1];
  step('bot created ' + botId);

  // add text content
  await page.getByLabel('Naslov').fill('Cenovnik');
  await page.getByLabel('Tekst').fill('# Mali servis\nMali servis košta 6.500 RSD.\n\n# Zamena guma\nZamena guma košta 1.200 RSD.');
  await page.getByRole('button', { name: 'Dodaj tekst' }).click();
  await page.getByText('Sadržaj je dodat.').waitFor();
  await page.screenshot({ path: out + 'admin-2-knowledge.png' });
  step('content added');

  // import of a private address is refused
  await page.getByLabel('Adresa stranice').fill('http://127.0.0.1:3000/admin');
  await page.getByRole('button', { name: 'Uvezi stranicu' }).click();
  await page.getByText('Ta adresa nije javna stranica.').waitFor();
  step('private address import refused');

  // settings
  await page.getByRole('link', { name: 'Podešavanja' }).click();
  await page.getByLabel('Pozdrav').fill('Dobar dan! Ja sam Zoki. Pitajte za cene servisa.');
  await page.getByLabel('Predložena pitanja').fill('Koliko košta mali servis?\nZamena guma');
  await page.getByLabel('Telefon koji asistent daje posetiocu').fill('021 555 0199');
  await page.getByLabel('Boja').fill('#1f4e9c');
  await page.getByRole('button', { name: 'Sačuvaj podešavanja' }).click();
  await page.getByText('Podešavanja su sačuvana.').waitFor();
  await page.screenshot({ path: out + 'admin-3-settings.png', fullPage: true });
  step('settings saved');

  // invalid settings are reported
  await page.getByLabel('Adresa na koju stižu novi kontakti').evaluate((el) => { el.type = 'text'; el.value = 'nije-mejl'; });
  await page.getByRole('button', { name: 'Sačuvaj podešavanja' }).click();
  await page.getByText('Nije sačuvano. Proverite: adresa za obaveštenja.').waitFor();
  step('invalid e-mail reported');

  // install tab: snippet + live preview answers from the new content
  await page.getByRole('link', { name: 'Ugradnja' }).click();
  const snippet = await page.locator('pre').first().innerText();
  if (!snippet.includes(`data-bot="${botId}"`) || !snippet.includes('/widget.js')) throw new Error('bad snippet: ' + snippet);
  const chat = page.frameLocator('iframe[title^="Proba"]');
  await chat.getByRole('button', { name: 'Koliko košta mali servis?' }).click();
  await chat.getByText('6.500 RSD').waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: out + 'admin-4-install.png' });
  step('snippet shown, preview answers from new content');

  // conversation appears
  await page.getByRole('link', { name: 'Razgovori' }).click();
  await page.locator('table tbody tr').first().locator('a').click();
  await page.getByText('Koliko košta mali servis?').waitFor();
  step('conversation transcript visible');

  // Mila (sample bot) has the booking from the earlier test
  await page.goto(BASE + '/admin/bots/bot_salonprimer000000/leads', { waitUntil: 'load' });
  await page.getByText('Ana Anić').first().waitFor();
  await page.screenshot({ path: out + 'admin-5-leads.png' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Preuzmi kao tabelu/ }).click()]);
  const csv = require('fs').readFileSync(await download.path(), 'utf8');
  if (!csv.includes('Ana Anić') || !csv.includes('064 123 4567')) throw new Error('csv missing lead');
  step('lead listed and exported: ' + csv.split('\r\n').length + ' lines');
  await page.getByRole('button', { name: 'Označi kao obrađen' }).first().click();
  await page.getByRole('button', { name: 'Obrađen', exact: true }).first().waitFor();
  step('lead marked as done');

  await page.goto(BASE + '/admin/bots/bot_salonprimer000000', { waitUntil: 'load' });
  await page.screenshot({ path: out + 'admin-6-overview.png' });

  // delete the test bot: wrong name refused, right name works
  await page.goto(BASE + `/admin/bots/${botId}/settings`, { waitUntil: 'load' });
  await page.getByLabel('Ime asistenta').last().fill('Pogresno');
  await page.getByRole('button', { name: 'Obriši asistenta' }).click();
  await page.getByText('Ime nije tačno upisano').waitFor();
  await page.getByLabel('Ime asistenta').last().fill('Zoki');
  await page.getByRole('button', { name: 'Obriši asistenta' }).click();
  await page.getByRole('heading', { name: 'Asistenti' }).waitFor();
  if (await page.getByText('Auto servis Brzi').count()) throw new Error('bot still listed');
  step('bot deleted only after typing its name');

  // sign out
  await page.getByRole('button', { name: 'Odjava' }).click();
  await page.waitForURL('**/admin/login');
  const res = await page.request.get(BASE + '/admin/bots/bot_salonprimer000000/leads/export');
  if (res.status() !== 401) throw new Error('export without session returned ' + res.status());
  step('signed out; export refused without session');

  console.log('errors:', errors);
  await browser.close();
})().catch((e) => { console.error('FAILED', e.message.slice(0, 1200)); process.exit(1); });
