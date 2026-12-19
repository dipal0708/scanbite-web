import { randomBytes, randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 960 } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const nav = (page: Page, name: string) =>
  page.getByRole('complementary').getByRole('button', { name, exact: true });
const scanner = (page: Page) => page.getByRole('heading', { name: 'Scan a label', exact: true });

type Credentials = { username: string; password: string; email: string };

async function withAccount(
  page: Page,
  baseURL: string | undefined,
  scenario: (u: Credentials) => Promise<void>,
) {
  if (!baseURL || new URL(baseURL).hostname !== 'localhost')
    throw Error('Account E2E tests require a local test server.');
  // Keep account creation and cleanup on the disposable local API, even if the app is misconfigured.
  const api = 'http://localhost:4107';
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === api || url.origin === new URL(baseURL).origin
      ? route.continue()
      : route.abort();
  });
  const username = 'browser_' + randomUUID().slice(0, 12);
  const password = randomBytes(20).toString('hex');
  const email = username + '@example.test';
  let created = false,
    removed = false;
  try {
    await page.goto('/');
    await button(page, 'Create account').click();
    await field(page, 'Full name').fill('Browser Test');
    await field(page, 'Username').fill(username);
    await field(page, 'Email address').fill(email);
    await field(page, 'Password').fill(password);
    await field(page, 'Confirm password').fill(password);
    await page.getByRole('checkbox', { name: 'I agree to the', exact: true }).check();
    const registered = page.waitForResponse(
      (r) => r.url() === api + '/auth/register' && r.request().method() === 'POST',
    );
    await button(page, 'Create account').click();
    created = (await registered).ok();
    expect(created).toBe(true);
    await expect(page.getByRole('heading', { name: 'Make it yours' })).toBeVisible();
    await scenario({ username, password, email });
    await nav(page, 'Settings').click();
    await button(page, 'Delete account').click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Confirm your password', { exact: true }).fill(password);
    const deleted = page.waitForResponse(
      (r) => r.url() === api + '/users/me' && r.request().method() === 'DELETE',
    );
    await modal.getByRole('button', { name: 'Delete permanently' }).click();
    removed = (await deleted).ok();
    expect(removed).toBe(true);
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  } finally {
    if (created && !removed) {
      const session = await page.request.post(api + '/auth/login', {
        data: { identifier: username, password },
        maxRedirects: 0,
      });
      if (session.ok()) {
        const { accessToken } = await session.json();
        await page.request.delete(api + '/users/me', {
          headers: { Authorization: 'Bearer ' + accessToken },
          data: { password },
          maxRedirects: 0,
        });
      }
    }
  }
}

test('onboard, refresh a web session, update a profile, sign out and delete the test account', async ({
  page,
  baseURL,
}) => {
  await withAccount(page, baseURL, async ({ username, password }) => {
    await field(page, 'Age').fill('31');
    await field(page, 'Height (cm)').fill('165');
    await field(page, 'Weight (kg)').fill('66');
    await button(page, 'Next').click();
    await page.getByText('Vegetarian', { exact: true }).click();
    await field(page, 'Food allergies').fill('Peanuts, soy');
    await button(page, 'Next').click();
    await page.getByText('Estimate maintenance calories').click();
    await page.getByRole('combobox', { name: 'Equation', exact: true }).selectOption('female');
    await page
      .getByRole('combobox', { name: 'Activity for estimate', exact: true })
      .selectOption('Active');
    await button(page, 'Fill in estimate').click();
    await expect(field(page, 'Daily calories (kcal)')).toHaveValue('2386');
    await field(page, 'Daily calories (kcal)').fill('2100');
    await button(page, 'Finish').click();
    await expect(scanner(page)).toBeVisible();
    const cookies = await page.context().cookies('http://localhost:4107/auth/refresh');
    expect(cookies.find((c) => c.name === 'sb_refresh')?.httpOnly).toBe(true);
    const refresh = page.waitForResponse(
      (r) => r.url().endsWith('/auth/refresh') && r.request().method() === 'POST',
    );
    await page.reload();
    expect((await refresh).ok()).toBe(true);
    await expect(scanner(page)).toBeVisible();
    await nav(page, 'Profile').click();
    await expect(field(page, 'Age')).toHaveValue('31');
    await expect(page.getByRole('checkbox', { name: 'Vegetarian', exact: true })).toBeChecked();
    await expect(field(page, 'Food allergies')).toHaveValue('Peanuts, soy');
    await expect(field(page, 'Daily calories (kcal)')).toHaveValue('2100');
    await field(page, 'Full name').fill('Updated Profile');
    await button(page, 'Save profile').click();
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible();
    await nav(page, 'Log out').click();
    await field(page, 'Username or email').fill(username);
    await field(page, 'Password').fill('incorrect password');
    await button(page, 'Log in').click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'Check your username or email and password.',
    );
    await field(page, 'Password').fill(password);
    await button(page, 'Log in').click();
    await expect(scanner(page)).toBeVisible();
    await nav(page, 'Profile').click();
    await expect(field(page, 'Full name')).toHaveValue('Updated Profile');
  });
});

test('register and use a passkey with a local Chromium virtual authenticator', async ({
  page,
  baseURL,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Virtual WebAuthn support requires Chromium.');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  try {
    await withAccount(page, baseURL, async ({ password, email }) => {
      await button(page, 'Skip for now').click();
      await expect(scanner(page)).toBeVisible();
      await nav(page, 'Settings').click();
      await button(page, 'Add passkey').click();
      await field(page, 'Current password').fill(password);
      await button(page, 'Continue').click();
      await expect(page.getByText('Passkey added.', { exact: true })).toBeVisible();
      await nav(page, 'Log out').click();
      await button(page, 'Log in with a passkey').click();
      await expect(scanner(page)).toBeVisible();
      await nav(page, 'Profile').click();
      await expect(field(page, 'Email address')).toHaveValue(email);
    });
  } finally {
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
    await cdp.detach();
  }
});
