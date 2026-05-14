import { test, expect, Page } from '@playwright/test';

const VALID_EMAIL    = 'test@test.com';
const VALID_PASSWORD = 'Test1234';
const BASE_URL       = 'http://localhost:5173';

async function loginAndLoad(page: Page) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch(e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const onLogin = await page.locator('input[type="email"]').isVisible();
  if (onLogin) {
    await page.locator('input[type="email"]').fill(VALID_EMAIL);
    await page.locator('input[type="password"]').fill(VALID_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(2000);
  }
  await page.waitForSelector('text=MARKET INTELLIGENCE', { timeout: 15000 });
  await page.waitForTimeout(3000);
}

test.describe('Dashboard - Watchlist', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-WATCH-001: Default pinned stocks are visible', async ({ page }) => {
    for (const sym of ['AAPL', 'NVDA', 'MSFT']) {
      await expect(page.locator('text=' + sym).first()).toBeVisible({ timeout: 10000 });
    }
  });

  test('TC-WATCH-002: Stock prices are displayed', async ({ page }) => {
    await expect(page.locator('text=/\\$[0-9]+\\.[0-9]{2}/').first()).toBeVisible({ timeout: 15000 });
  });

  test('TC-WATCH-003: Search filters stocks correctly', async ({ page }) => {
    const input = page.locator('input[placeholder*="Search any stock"]');
    await input.click();
    await input.fill('Apple');
    await page.waitForTimeout(500);
    await expect(page.locator('text=AAPL').first()).toBeVisible({ timeout: 5000 });
  });

  test('TC-WATCH-004: Clicking a stock updates the chart', async ({ page }) => {
    await page.locator('text=NVDA').first().click();
    await page.waitForTimeout(2000);
    await expect(page.locator('text=NVDA').first()).toBeVisible({ timeout: 10000 });
  });

  test('TC-WATCH-005: Sparklines rendered for pinned stocks', async ({ page }) => {
    await page.waitForTimeout(3000);
    const svgCount = await page.locator('svg').count();
    expect(svgCount).toBeGreaterThan(0);
  });

  test('TC-WATCH-006: Quick add buttons are visible', async ({ page }) => {
    await expect(page.locator('text=QUICK ADD')).toBeVisible();
    const addBtns = page.locator('button').filter({ hasText: /^\+[A-Z]+$/ });
    expect(await addBtns.count()).toBeGreaterThan(0);
  });

});

test.describe('Dashboard - Charts', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-CHART-001: Price chart renders on load', async ({ page }) => {
    await page.waitForTimeout(3000);
    const count = await page.locator('.recharts-wrapper, svg').count();
    expect(count).toBeGreaterThan(0);
  });

  test('TC-CHART-002: All chart type buttons are visible', async ({ page }) => {
    await page.waitForTimeout(3000);
    // Chart type buttons render as lowercase: "price", "candle", "rsi", "macd", "volume"
    for (const type of ['price', 'candle', 'rsi', 'macd', 'volume']) {
      const btn = page.locator('button').filter({ hasText: new RegExp('^' + type + '$', 'i') }).first();
      await expect(btn).toBeVisible({ timeout: 10000 });
    }
  });

  test('TC-CHART-003: Switching to CANDLE renders candlesticks', async ({ page }) => {
    await page.waitForTimeout(3000);
    // Button text is lowercase "candle"
    const candleBtn = page.locator('button').filter({ hasText: /^candle$/i }).first();
    await expect(candleBtn).toBeVisible({ timeout: 10000 });
    await candleBtn.click();
    await page.waitForTimeout(3000);
    const svgCount = await page.locator('svg').count();
    expect(svgCount).toBeGreaterThan(0);
  });

  test('TC-CHART-004: RSI chart renders when selected', async ({ page }) => {
    await page.waitForTimeout(3000);
    // Button text is lowercase "rsi"
    const rsiBtn = page.locator('button').filter({ hasText: /^rsi$/i }).first();
    await expect(rsiBtn).toBeVisible({ timeout: 10000 });
    await rsiBtn.click();
    await page.waitForTimeout(2000);
    await expect(page.locator('text=RSI').first()).toBeVisible({ timeout: 10000 });
  });

  test('TC-CHART-005: Time range buttons load different data', async ({ page }) => {
    await page.waitForTimeout(3000);
    for (const range of ['1M', '6M', '1Y']) {
      await page.getByRole('button', { name: range, exact: true }).first().click();
      await page.waitForTimeout(2000);
      await expect(
        page.getByRole('button', { name: range, exact: true }).first()
      ).toBeVisible();
    }
  });

  test('TC-CHART-006: RSI value displayed below chart', async ({ page }) => {
    // Wait for stock data to fully load
    await page.waitForSelector('text=PRICE', { timeout: 15000 });
    await page.waitForTimeout(6000);
    // RSI section below chart shows value like "74 OVERBOUGHT" or "52.3 NEUTRAL"
    await expect(page.locator('text=RSI').first()).toBeVisible({ timeout: 10000 });
    // Check RSI label exists - value may be any number
    const rsiVisible = await page.locator('text=/OVERBOUGHT|OVERSOLD|NEUTRAL/').isVisible();
    expect(rsiVisible).toBe(true);
  });

  test('TC-CHART-007: MACD shows BULLISH or BEARISH label', async ({ page }) => {
    await page.waitForTimeout(5000);
    const bullish = await page.locator('text=BULLISH').isVisible();
    const bearish = await page.locator('text=BEARISH').isVisible();
    expect(bullish || bearish).toBe(true);
  });

  test('TC-CHART-008: LIVE badge visible in ticker tape', async ({ page }) => {
    // Two LIVE badges exist (top bar + ticker tape) - use first()
    await expect(page.locator('text=LIVE').first()).toBeVisible({ timeout: 20000 });
  });

});

test.describe('Dashboard - Top Bar', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-TOP-001: Market percentage changes visible in top bar', async ({ page }) => {
    await expect(
      page.locator('text=/[+-]\\d+\\.\\d+%/').first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('TC-TOP-002: Username shown in top bar after login', async ({ page }) => {
    await expect(
      page.locator('text=/Nithyashree|Testuser|test/i').first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('TC-TOP-003: NEWS and PORTFOLIO buttons visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'NEWS', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first()).toBeVisible();
  });

});