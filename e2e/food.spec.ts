import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

const api = 'http://localhost:4107';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const snap = async (p: Page, name: string) => {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: 'screenshots/' + name + '.png',
    animations: 'disabled',
    fullPage: true,
  });
  const width = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(width[0]).toBeLessThanOrEqual(width[1]);
};
test.beforeEach(async ({ page, baseURL }) => {
  expect(baseURL).toBe('http://localhost:3107');
  await page.route('**/*', (r) =>
    [api, baseURL].includes(new URL(r.request().url()).origin) ? r.continue() : r.abort(),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});
test('guest, camera refusal, invalid barcode, uploaded text, correction and manual portions', async ({
  page,
}) => {
  await snap(page, 'login');
  await page.setViewportSize({ width: 390, height: 844 });
  await snap(page, 'login-phone');
  await button(page, 'Scan as guest').click();
  await button(page, 'Open camera').click();
  await expect(page.getByText(/Camera unavailable/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Barcode' }).fill('123');
  await button(page, 'Look up').click();
  await expect(page.getByText(/Enter a valid EAN/)).toBeVisible();
  await button(page, 'Nutrition label').click();
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({
    name: 'invalid.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('no'),
  });
  await expect(page.getByText(/cannot be read/)).toBeVisible();
  const buffer = await sharp(
    Buffer.from(
      '<svg width="840" height="230" xmlns="http://www.w3.org/2000/svg"><rect width="840" height="230" fill="white"/><text x="30" y="115" font-family="Arial" font-size="64">120 kcal per serving</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  await upload.setInputFiles({ name: 'nutrition.png', mimeType: 'image/png', buffer });
  await expect(page.getByText(/OCR confidence/)).toBeVisible({ timeout: 25000 });
  await expect(page.getByLabel('Package text')).toHaveValue(/120/);
  await page.getByLabel('Package text').fill('120 kcal per serving');
  await button(page, 'See results').click();
  await page.getByLabel('Quantity').fill('2');
  await button(page, 'Calculate calories').click();
  await expect(page.locator('.facts strong')).toContainText('240 kcal');
  await expect(button(page, 'Add to food diary')).toHaveCount(0);
});
test('convert a drink from per 100 ml to a serving, full bottle and custom volume', async ({
  page,
}) => {
  await button(page, 'Scan as guest').click();
  await button(page, 'Enter label text').click();
  await page.getByLabel('Product name').fill('Test drink');
  await page
    .getByLabel('Package text')
    .fill('Serving size: 200 ml\nNet volume: 1 L\nPer 100 ml\n40 kcal');
  await button(page, 'See results').click();
  const mode = page.getByRole('combobox', { name: 'Portion' });
  await button(page, 'Calculate calories').click();
  await expect(page.locator('.facts strong')).toContainText('80 kcal');
  await mode.selectOption('pack');
  await button(page, 'Calculate calories').click();
  await expect(page.locator('.facts strong')).toContainText('400 kcal');
  await mode.selectOption('millilitres');
  await page.getByLabel('Quantity').fill('250');
  await button(page, 'Calculate calories').click();
  await expect(page.locator('.facts strong')).toContainText('100 kcal');
});
test('decode a real EAN-8 image locally and review an unknown product', async ({ page }) => {
  await button(page, 'Scan as guest').click();
  // EAN-8 test vector 00000000. Quiet zones surround the guard and zero digit bars.
  const bits =
    '000000000000101' + '0001101'.repeat(4) + '01010' + '1110010'.repeat(4) + '101000000000000';
  const bars = Array.from(bits, (bit, index) =>
    bit === '1' ? '<rect x="' + index * 6 + '" width="6" height="220"/>' : '',
  ).join('');
  const buffer = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        bits.length * 6 +
        '" height="220"><rect width="100%" height="100%" fill="white"/>' +
        bars +
        '</svg>',
    ),
  )
    .png()
    .toBuffer();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'ean8.png', mimeType: 'image/png', buffer });
  await expect(page.getByText('Barcode 00000000')).toBeVisible();
  await expect(page.getByText(/No catalog match/)).toBeVisible();
  await expect(page.getByLabel('Package text')).toBeEditable();
});
test('scanner first, saved meal, favourites and diary confirmation', async ({ page }) => {
  const password = randomUUID(),
    username = 'food_' + randomUUID().slice(0, 8);
  const registration = await page.request.post(api + '/auth/register', {
    data: {
      username,
      fullName: 'Asha Patel',
      email: username + '@example.test',
      password,
      terms: true,
    },
    maxRedirects: 0,
  });
  expect(registration.ok()).toBeTruthy();
  const { accessToken } = await registration.json();
  const headers = { Authorization: 'Bearer ' + accessToken };
  try {
    await page.request.patch(api + '/users/me/preferences', {
      headers,
      data: {
        calorieTarget: 2100,
        nutritionTargets: { protein: 75, carbs: 220, fat: 65, fiber: 30, sugar: 45, sodium: 2000 },
      },
    });
    await page.getByLabel('Username or email').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button(page, 'Log in').click();
    await expect(button(page, 'Open camera')).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);
    await snap(page, 'scanner');
    await page.setViewportSize({ width: 390, height: 844 });
    await snap(page, 'scanner-phone');
    await page.setViewportSize({ width: 1440, height: 960 });
    await button(page, 'Enter label text').click();
    await page.getByLabel('Product name').fill('Roasted chickpeas');
    await page.getByLabel('Brand', { exact: true }).fill('Test kitchen');
    await page
      .getByLabel('Package text')
      .fill(
        'Ingredients: chickpeas, salt\nServing size: 50 g\nPer 100 g\n360 kcal\nProtein 18 g\nCarbs 54 g\nFat 8 g\nSaturated fat 1 g\nFibre 8 g\nSugar 4 g\nSodium 145 mg\nFVN: 95%',
      );
    await button(page, 'See results').click();
    await button(page, 'Calculate calories').click();
    await expect(page.locator('.facts strong').filter({ hasText: '180 kcal' })).toBeVisible();
    await button(page, 'Save to favourites').click();
    await expect(button(page, 'Remove from favourites')).toBeVisible();
    await snap(page, 'analysis');
    await button(page, 'Food Diary').click();
    await expect(page.getByText(/No confirmed servings/)).toBeVisible();
    await button(page, 'Favourites').click();
    await page
      .getByRole('button', { name: /Roasted chickpeas/ })
      .first()
      .click();
    await button(page, 'Add to food diary').click();
    await page.getByRole('button', { name: /Added to diary/ }).click();
    await expect(page.getByRole('heading', { name: '180 kcal' })).toBeVisible();
    await button(page, 'Edit serving').click();
    await page.getByLabel('Quantity').fill('2');
    await button(page, 'Save').click();
    await expect(page.getByRole('heading', { name: '360 kcal' })).toBeVisible();
    await button(page, 'Dashboard').click();
    await button(page, '250 ml').click();
    await expect(page.locator('p').filter({ hasText: /^250 ml$/ })).toBeVisible();
    await expect(page.getByText('1,740 kcal left')).toBeVisible();
    await snap(page, 'dashboard');
    await page.setViewportSize({ width: 390, height: 844 });
    await snap(page, 'dashboard-phone');
    await page.setViewportSize({ width: 1440, height: 960 });
    await button(page, 'Profile').click();
    await expect(page.getByLabel('Full name')).toHaveValue('Asha Patel');
    await snap(page, 'profile');
    await button(page, 'Scan History').click();
    await expect(page.getByRole('heading', { name: '1 scan' })).toBeVisible();
    await snap(page, 'history');
  } finally {
    await page.request.delete(api + '/users/me', { headers, data: { password }, maxRedirects: 0 });
  }
});
