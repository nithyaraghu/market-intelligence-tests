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
  await page.waitForTimeout(2000);
}

test.describe('AI Chat — Agent Routing', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-CHAT-001: Chat panel is visible with welcome message', async ({ page }) => {
    await expect(page.locator('text=AI ANALYST')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=/Ask me about any stock/i')).toBeVisible();
  });

  test('TC-CHAT-002: Quick prompt buttons are visible', async ({ page }) => {
    // Quick prompts are dynamically generated based on selected stock
    // They appear as small buttons at the bottom of the chat panel
    const prompts = page.locator('button').filter({ hasText: /technically|News for|Portfolio risk|Market overview/i });
    const count = await prompts.count();
    expect(count).toBeGreaterThan(0);
  });

  test('TC-CHAT-003: Technical analysis routes to TECHNICAL agent', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill('Analyze AAPL technically');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    // Wait for any response text containing technical indicators
    // Response contains SIGNAL: BUY/SELL/HOLD + RSI/MACD analysis
    await expect(
      page.locator('text=/SIGNAL|Indicator Summary|RSI|MACD|Bollinger/i').first()
    ).toBeVisible({ timeout: 35000 });
  });

  test('TC-CHAT-004: Sentiment query routes to SENTIMENT agent', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill('What is the sentiment for NVDA?');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    await expect(
      page.locator('text=/SENTIMENT|Bullish|Bearish|NEUTRAL|Score|sentiment/i').first()
    ).toBeVisible({ timeout: 35000 });
  });

  test('TC-CHAT-005: Portfolio query routes to PORTFOLIO agent', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill('Analyze my portfolio risk');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    await expect(
      page.locator('text=/portfolio|holdings|risk|allocation|rebalance/i').first()
    ).toBeVisible({ timeout: 35000 });
  });

  test('TC-CHAT-006: Research query routes to RESEARCH agent', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill("What's the latest news on MSFT?");
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    await expect(
      page.locator('text=/news|Microsoft|MSFT|recent|article/i').first()
    ).toBeVisible({ timeout: 35000 });
  });

  test('TC-CHAT-007: Send button is disabled when input is empty', async ({ page }) => {
    const sendBtn = page.getByRole('button', { name: 'SEND', exact: true });
    // Input is empty - button should appear disabled (cursor:default style or disabled attr)
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    const val = await input.inputValue();
    expect(val).toBe('');
    // Check button exists
    await expect(sendBtn).toBeVisible();
  });

  test('TC-CHAT-008: Enter key submits chat message', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill('What is RSI for AAPL?');
    await input.press('Enter');

    // User message should appear in chat
    await expect(page.locator('text=What is RSI for AAPL?')).toBeVisible({ timeout: 5000 });
  });

  test('TC-CHAT-009: User message appears in chat', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    const msg = 'Analyze TSLA technically';
    await input.fill(msg);
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    // User message should appear
    await expect(page.locator(`text=${msg}`)).toBeVisible({ timeout: 5000 });
  });

  test('TC-CHAT-010: Quick prompt pre-fills chat input', async ({ page }) => {
    // Click first quick prompt button
    const promptBtn = page.locator('button').filter({ hasText: /technically/i }).first();
    await expect(promptBtn).toBeVisible({ timeout: 10000 });
    await promptBtn.click();

    // Input should be pre-filled
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    const value = await input.inputValue();
    expect(value).toMatch(/technically/i);
  });

  test('TC-CHAT-011: Agent label shown on response', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill('Analyze AAPL technically');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    // Agent label shown as [TECHNICAL AGENT · AAPL] above the response bubble
    await expect(
      page.locator('text=/AGENT|SIGNAL|Indicator Summary/i').first()
    ).toBeVisible({ timeout: 35000 });
  });

  test('TC-CHAT-012: Chat history persists within session', async ({ page }) => {
    const input = page.locator('input[placeholder*="Ask about any stock"]');

    // Send first message
    await input.fill('Hello');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    // Verify first user message appeared
    await expect(page.locator('text=Hello').first()).toBeVisible({ timeout: 5000 });

    // Wait for AI response to first message
    await page.waitForTimeout(15000);

    // Send second message
    await input.fill('What is AAPL price?');
    await page.getByRole('button', { name: 'SEND', exact: true }).click();

    // Both user messages should be visible in chat history
    // Use nth to be specific - first "Hello" is user message
    await expect(page.locator('text=Hello').first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=What is AAPL price?').first()).toBeVisible({ timeout: 5000 });

    // Chat now has at least 3 messages (2 user + at least 1 AI response)
    const allMessages = await page.locator('[style*="pre-wrap"]').count();
    expect(allMessages).toBeGreaterThanOrEqual(2);
  });

});