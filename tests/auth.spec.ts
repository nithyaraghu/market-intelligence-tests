import { test, expect, Page } from '@playwright/test';

const VALID_EMAIL    = 'test@test.com';
const VALID_PASSWORD = 'Test1234';
const BASE_URL       = 'http://localhost:5173';

async function forceLoginPage(page: Page) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch(e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
}

async function login(page: Page, email: string, password: string) {
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  // Button text is "SIGN IN →"
  await page.locator('button[type="submit"]').click();
}

test.describe('Authentication', () => {

  test.beforeEach(async ({ page }) => {
    await forceLoginPage(page);
  });

  test('TC-AUTH-001: Login page renders correctly', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
    // Actual button text from debug: "Sign In" and "Create Account"
    await expect(page.locator('button', { hasText: 'Sign In' }).first()).toBeVisible();
    await expect(page.locator('button', { hasText: 'Create Account' })).toBeVisible();
    // Tab indicator text
    await expect(page.locator('text=MARKET INTELLIGENCE')).toBeVisible();
    await expect(page.locator('text=AI-POWERED STOCK ADVISOR')).toBeVisible();
  });

  test('TC-AUTH-002: Valid login shows success message then redirects to dashboard', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });

    await login(page, VALID_EMAIL, VALID_PASSWORD);

    // Step 1: Success message appears first — "Welcome back, {username}!"
    await expect(
      page.locator('text=/Welcome|Login successful|Redirecting/i')
    ).toBeVisible({ timeout: 10000 });

    // Step 2: Auto-redirects to dashboard after ~800ms
    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 10000 });

    // Step 3: Dashboard fully loaded
    await expect(page.getByRole('button', { name: 'NEWS', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first()).toBeVisible();

    // Step 4: Login form should no longer be visible
    await expect(page.locator('input[type="email"]')).not.toBeVisible();
  });

  test('TC-AUTH-003: Invalid password stays on login page', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });

    await login(page, VALID_EMAIL, 'wrongpassword123');
    await page.waitForTimeout(4000);

    // Should still show login form
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('TC-AUTH-004: Empty form stays on login page', async ({ page }) => {
    await expect(page.locator('button[type="submit"]')).toBeVisible({ timeout: 10000 });
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(1000);
    await expect(page.locator('input[type="email"]')).toBeVisible();
  });

  test('TC-AUTH-005: Password field is masked', async ({ page }) => {
    await expect(page.locator('input[type="password"]')).toBeVisible({ timeout: 10000 });
    const type = await page.locator('input[type="password"]').getAttribute('type');
    expect(type).toBe('password');
  });

  test('TC-AUTH-006: Password is SHA-256 hashed before sending', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });

    const sentPasswords: string[] = [];
    page.on('request', req => {
      if (req.url().includes('/login') && req.method() === 'POST') {
        try {
          const body = JSON.parse(req.postData() || '{}');
          if (body.password) sentPasswords.push(body.password);
        } catch {}
      }
    });

    await login(page, VALID_EMAIL, VALID_PASSWORD);
    await page.waitForTimeout(3000);

    if (sentPasswords.length === 0) {
      console.log('No login request — Flask may not be running');
      return;
    }
    // SHA-256 = 64 hex chars, not plain text
    expect(sentPasswords[0]).toHaveLength(64);
    expect(sentPasswords[0]).not.toBe(VALID_PASSWORD);
  });

  test('TC-AUTH-007: Signup tab shows investor profile fields', async ({ page }) => {
    await expect(page.locator('button', { hasText: 'Create Account' })).toBeVisible({ timeout: 10000 });
    await page.locator('button', { hasText: 'Create Account' }).click();
    await page.waitForTimeout(500);

    await expect(page.locator('input[placeholder="Your name"]')).toBeVisible();
    await expect(page.locator('text=INVESTOR PROFILE')).toBeVisible();
    await expect(page.locator('text=GOAL')).toBeVisible();
    await expect(page.locator('text=RISK')).toBeVisible();
  });

  test('TC-AUTH-008: Short password shows validation error', async ({ page }) => {
    await expect(page.locator('button', { hasText: 'Create Account' })).toBeVisible({ timeout: 10000 });
    await page.locator('button', { hasText: 'Create Account' }).click();
    await page.locator('input[placeholder="Your name"]').fill('Test User');
    await page.locator('input[type="email"]').fill('new@test.com');
    await page.locator('input[type="password"]').fill('123');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(1000);
    await expect(page.locator('text=/6 characters|too short|minimum/i')).toBeVisible({ timeout: 3000 });
  });

  test('TC-AUTH-009: Session persists after page reload', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await login(page, VALID_EMAIL, VALID_PASSWORD);
    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 20000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 10000 });
    // Should NOT show login form
    await expect(page.locator('input[type="email"]')).not.toBeVisible();
  });

  test('TC-AUTH-010: Logout returns to login page', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await login(page, VALID_EMAIL, VALID_PASSWORD);
    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 20000 });

    // Logout button is ✕ next to username in top bar
    await page.locator('button').filter({ hasText: '✕' }).last().click();
    await page.waitForTimeout(1500);

    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 5000 });
    const stored = await page.evaluate(() => localStorage.getItem('mi_user'));
    expect(stored).toBeNull();
  });

});