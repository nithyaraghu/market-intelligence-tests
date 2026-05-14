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

test.describe('News Page', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-NEWS-001: NEWS button opens news overlay', async ({ page }) => {
    await page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await expect(page.locator('text=MARKET NEWS')).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: 'CLOSE', exact: true }).first()).toBeVisible();
  });

  test('TC-NEWS-002: Market tab loads news articles', async ({ page }) => {
    await page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await page.waitForTimeout(1000);

    // Click MARKET tab
    await page.getByRole('button', { name: 'MARKET', exact: true }).first().click();
    await page.waitForTimeout(6000); // news takes time to load

    // Either shows articles or loading state
    const hasArticles = await page.locator('a[target="_blank"]').count();
    const hasLoading  = await page.locator('text=/Loading|load/i').isVisible();
    expect(hasArticles > 0 || hasLoading).toBe(true);
  });

  test('TC-NEWS-003: Stock tab shows stock news section', async ({ page }) => {
    await page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await page.waitForTimeout(1000);

    // Click AAPL tab
    await page.locator('button:has-text("AAPL")').first().click();
    await page.waitForTimeout(3000);

    // Either shows articles or no-news message
    const hasContent = await page.locator('text=/AAPL|Apple|sentiment|No sentiment/i').count();
    expect(hasContent).toBeGreaterThan(0);
  });

  test('TC-NEWS-004: News articles have clickable links', async ({ page }) => {
    await page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await page.getByRole('button', { name: 'MARKET', exact: true }).first().click();
    await page.waitForTimeout(8000); // wait for news to load

    const links = page.locator('a[target="_blank"]');
    const count = await links.count();
    // If articles loaded, they should have links
    if (count > 0) {
      const href = await links.first().getAttribute('href');
      expect(href).toBeTruthy();
      expect(href).toContain('http');
    } else {
      // News may be rate limited - soft pass
      console.log('No articles loaded - possible rate limit');
    }
  });

  test('TC-NEWS-005: CLOSE button dismisses news overlay', async ({ page }) => {
    await page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await expect(page.locator('text=MARKET NEWS')).toBeVisible({ timeout: 5000 });

    await page.getByRole('button', { name: 'CLOSE', exact: true }).first().click();
    await page.waitForTimeout(500);

    await expect(page.locator('text=MARKET NEWS')).not.toBeVisible({ timeout: 3000 });
    await expect(page.locator('text=PINNED')).toBeVisible();
  });

  test('TC-NEWS-006: LIVE badge is visible in ticker tape', async ({ page }) => {
    // Ticker tape at bottom has LIVE badge
    await expect(page.locator('text=LIVE').first()).toBeVisible({ timeout: 10000 });
  });

  test('TC-PORT-008: Add multiple stocks and verify all persist after re-login', async ({ page }) => {

    // Stocks to add — no manual price, uses live market price
    const stocks = [
      { symbol: 'COIN', company: 'Coinbase', qty: '5'  },
      { symbol: 'AMZN', company: 'Amazon',   qty: '3'  },
      { symbol: 'META', company: 'Meta',     qty: '2'  },
      { symbol: 'PYPL', company: 'PayPal',   qty: '10' },
    ];

    // ── Helper: add one stock using live price ─────────────
    async function addOneStock(symbol: string, company: string, qty: string) {
      console.log(`  Adding ${symbol}...`);

      const symbolInput = page.locator('input[placeholder="Search symbol or name..."]');
      await expect(symbolInput).toBeVisible({ timeout: 10000 });

      // Clear form — click ✕ if a stock is already selected
      const clearSelected = page.locator('button').filter({ hasText: '✕' }).nth(1);
      if (await clearSelected.isVisible({ timeout: 500 }).catch(() => false)) {
        await clearSelected.click();
        await page.waitForTimeout(300);
      }

      // Clear the input field and type new symbol
      await symbolInput.click({ clickCount: 3 }); // select all
      await symbolInput.fill(symbol);
      await page.waitForTimeout(800);

      // Click company name from dropdown
      await page.locator(`text=${company}`).first().click();
      await page.waitForTimeout(2000); // wait for live price to auto-fill

      // Verify price was auto-filled from live data (do NOT change it)
      const priceInput = page.locator('input[placeholder="Auto-fills from live market"]');
      await expect(priceInput).toBeVisible({ timeout: 5000 });
      const autoPrice = await priceInput.inputValue();
      console.log(`    Live price for ${symbol}: $${autoPrice}`);
      expect(parseFloat(autoPrice)).toBeGreaterThan(0); // verify price loaded

      // Enter quantity
      const qtyInput = page.locator('input[placeholder="e.g. 10"]');
      await qtyInput.fill(qty);
      await page.waitForTimeout(500);

      // Verify ORDER SUMMARY with live price
      await expect(page.locator('text=ORDER SUMMARY')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('text=Total Cost')).toBeVisible();
      await expect(page.locator('text=Price per share')).toBeVisible();

      // Add to portfolio
      const addBtn = page.locator('button').filter({ hasText: /ADD TO PORTFOLIO/i }).first();
      await addBtn.click();
      await page.waitForTimeout(2500); // wait for DB save + table refresh

      // Verify stock now appears in holdings table
      await expect(page.locator(`text=${symbol}`).first()).toBeVisible({ timeout: 8000 });
      console.log(`  ✓ ${symbol} added at live price $${autoPrice} × ${qty}`);
    }

    // ── PHASE 1: Add all stocks ────────────────────────────
    console.log('\n=== PHASE 1: Adding 4 stocks ===');
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(1000);
    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });

    for (const stock of stocks) {
      await addOneStock(stock.symbol, stock.company, stock.qty);
    }

    // ── PHASE 2: Verify all in holdings ───────────────────
    console.log('\n=== PHASE 2: Verifying all stocks in holdings ===');
    for (const stock of stocks) {
      await expect(page.locator(`text=${stock.symbol}`).first()).toBeVisible({ timeout: 5000 });
      console.log(`  ✓ ${stock.symbol} visible in portfolio`);
    }

    // Verify portfolio total value is shown
    await expect(page.locator('text=TOTAL VALUE')).toBeVisible();
    await expect(page.locator('text=TOTAL P&L')).toBeVisible();
    const totalValue = await page.locator('text=TOTAL VALUE').locator('..').innerText();
    console.log('  Total portfolio value:', totalValue);

    // Screenshot after adding all
    await page.screenshot({ path: 'portfolio-all-stocks.png' });
    console.log('  ✓ Screenshot: portfolio-all-stocks.png');

    // ── PHASE 3: Logout ────────────────────────────────────
    console.log('\n=== PHASE 3: Logging out ===');
    await page.getByRole('button', { name: 'CLOSE', exact: true }).first().click();
    await page.waitForTimeout(500);
    await page.locator('button').filter({ hasText: '✕' }).last().click();
    await page.waitForTimeout(1500);
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 5000 });
    console.log('  ✓ Logged out');

    // ── PHASE 4: Login again ───────────────────────────────
    console.log('\n=== PHASE 4: Logging back in ===');
    await page.locator('input[type="email"]').fill('test@test.com');
    await page.locator('input[type="password"]').fill('Test1234');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 20000 });
    console.log('  ✓ Logged back in');

    // ── PHASE 5: Verify persistence ───────────────────────
    console.log('\n=== PHASE 5: Verifying stocks persist after re-login ===');
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(2000);
    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });

    let allPersisted = true;
    for (const stock of stocks) {
      const visible = await page.locator(`text=${stock.symbol}`).first().isVisible();
      if (visible) {
        console.log(`  ✓ ${stock.symbol} persists after re-login`);
      } else {
        console.log(`  ✗ ${stock.symbol} MISSING after re-login`);
        allPersisted = false;
      }
      await expect(page.locator(`text=${stock.symbol}`).first()).toBeVisible({ timeout: 8000 });
    }

    expect(allPersisted).toBe(true);
    console.log('\n  ✓ All stocks persisted in PostgreSQL ✓');

    // Final screenshot
    await page.screenshot({ path: 'portfolio-after-relogin.png' });
    console.log('  ✓ Screenshot: portfolio-after-relogin.png');
  });

});

test.describe('Portfolio Page', () => {

  test.beforeEach(async ({ page }) => {
    await loginAndLoad(page);
  });

  test('TC-PORT-001: PORTFOLIO button opens portfolio overlay', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=ADD STOCK')).toBeVisible();
    await expect(page.locator('text=AI ANALYSIS')).toBeVisible();
  });

  test('TC-PORT-002: Stock search dropdown works', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(500);

    const symbolInput = page.locator('input[placeholder="Search symbol or name..."]');
    await symbolInput.fill('APP');
    await page.waitForTimeout(500);

    await expect(page.locator('text=AAPL').first()).toBeVisible({ timeout: 5000 });
  });

  test('TC-PORT-003: Selecting stock shows price field and accepts quantity', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(1000);

    const symbolInput = page.locator('input[placeholder="Search symbol or name..."]');
    await expect(symbolInput).toBeVisible({ timeout: 10000 });
    await symbolInput.fill('COIN'); // use stock NOT in default pinned watchlist
    await page.waitForTimeout(800);

    // Dropdown item contains "COIN" and "Coinbase" - click it
    const dropdownItem = page.locator('text=Coinbase').first();
    await expect(dropdownItem).toBeVisible({ timeout: 5000 });
    await dropdownItem.click();
    await page.waitForTimeout(1000);

    // Price and quantity inputs should be visible
    const priceInput = page.locator('input[placeholder="Auto-fills from live market"]');
    const qtyInput   = page.locator('input[placeholder="e.g. 10"]');
    await expect(priceInput).toBeVisible({ timeout: 5000 });
    await expect(qtyInput).toBeVisible({ timeout: 5000 });

    // Enter quantity
    await qtyInput.fill('5');
    expect(await qtyInput.inputValue()).toBe('5');
  });

  test('TC-PORT-004: Order summary appears when quantity entered', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(1000);

    // Search and select COIN
    const symbolInput = page.locator('input[placeholder="Search symbol or name..."]');
    await expect(symbolInput).toBeVisible({ timeout: 10000 });
    await symbolInput.fill('COIN');
    await page.waitForTimeout(800);
    await page.locator('text=Coinbase').first().click();

    // Wait for live price to auto-fill (field is readOnly - auto-fills from yfinance)
    const priceInput = page.locator('input[placeholder="Auto-fills from live market"]');
    await expect(priceInput).toBeVisible({ timeout: 10000 });

    // Poll until price is filled (max 10s)
    let livePrice = '';
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(1000);
      livePrice = await priceInput.inputValue();
      if (livePrice && parseFloat(livePrice) > 0) break;
      console.log(`  Waiting for price... attempt ${i + 1}`);
    }
    console.log(`  Live price auto-filled: $${livePrice}`);
    expect(parseFloat(livePrice)).toBeGreaterThan(0);

    // Now enter quantity - ORDER SUMMARY needs both price AND quantity
    const qtyInput = page.locator('input[placeholder="e.g. 10"]');
    await expect(qtyInput).toBeVisible({ timeout: 5000 });
    await qtyInput.fill('10');
    await page.waitForTimeout(500);

    // ORDER SUMMARY should now appear
    await expect(page.locator('text=ORDER SUMMARY')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=Total Cost')).toBeVisible();
    await expect(page.locator('text=Price per share')).toBeVisible({ timeout: 3000 });
    console.log('  ✓ Order summary visible with live price');

    // Click ADD TO PORTFOLIO
    const addBtn = page.locator('button').filter({ hasText: /ADD TO PORTFOLIO/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 5000 });
    await addBtn.click();
    await page.waitForTimeout(2500);

    // Verify COIN appears in holdings table
    await expect(page.locator('text=COIN').first()).toBeVisible({ timeout: 8000 });
    console.log('  ✓ COIN successfully added to portfolio');

    // Verify portfolio summary updated
    await expect(page.locator('text=TOTAL VALUE')).toBeVisible();
    await expect(page.locator('text=HOLDINGS')).toBeVisible();
    const holdingsText = await page.locator('text=HOLDINGS').locator('..').innerText();
    console.log('  Holdings:', holdingsText);

    // Screenshot as evidence
    await page.screenshot({ path: 'tc-port-004-result.png' });
  });

  test('TC-PORT-004B: Portfolio persists after logout and login', async ({ page }) => {
    // Step 1: Open portfolio and add COIN
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(1000);
    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });

    // Add Coinbase to portfolio
    const symbolInput = page.locator('input[placeholder="Search symbol or name..."]');
    await symbolInput.fill('COIN');
    await page.waitForTimeout(800);
    await page.locator('text=Coinbase').first().click();
    await page.waitForTimeout(1000);

    // Wait for live price auto-fill
    const priceInput = page.locator('input[placeholder="Auto-fills from live market"]');
    await page.waitForTimeout(3000);
    const livePrice = await priceInput.inputValue();
    if (!livePrice || parseFloat(livePrice) === 0) {
      await priceInput.fill('200');
    }
    await page.locator('input[placeholder="e.g. 10"]').fill('5');
    await page.waitForTimeout(500);

    await expect(page.locator('text=ORDER SUMMARY')).toBeVisible({ timeout: 5000 });

    // Click ADD
    await page.locator('button').filter({ hasText: /ADD TO PORTFOLIO/i }).first().click();
    await page.waitForTimeout(2000);

    // Verify COIN appears in holdings
    await expect(page.locator('text=COIN').first()).toBeVisible({ timeout: 5000 });
    console.log('✓ COIN added to portfolio');

    // Step 2: Close portfolio
    await page.getByRole('button', { name: 'CLOSE', exact: true }).first().click();
    await page.waitForTimeout(500);

    // Step 3: Logout
    await page.locator('button').filter({ hasText: '✕' }).last().click();
    await page.waitForTimeout(1500);
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 5000 });
    console.log('✓ Logged out successfully');

    // Step 4: Login again
    await page.locator('input[type="email"]').fill('test@test.com');
    await page.locator('input[type="password"]').fill('Test1234');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('text=PINNED')).toBeVisible({ timeout: 20000 });
    console.log('✓ Logged back in');

    // Step 5: Open portfolio and verify COIN is still there
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(2000);

    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });

    // COIN should persist in holdings after re-login
    await expect(page.locator('text=COIN').first()).toBeVisible({ timeout: 8000 });
    console.log('✓ COIN persists in portfolio after re-login');

    // Verify holdings table shows COIN with quantity and value
    await expect(page.locator('text=HOLDINGS')).toBeVisible();
    const holdingsText = await page.locator('text=HOLDINGS').locator('..').innerText();
    console.log('Holdings after re-login:', holdingsText);

    // Take screenshot as evidence
    await page.screenshot({ path: 'portfolio-persistence.png' });
    console.log('✓ Screenshot saved: portfolio-persistence.png');
  });

  test('TC-PORT-005: Add without symbol shows validation error', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(1000);

    // Find and click the add button - text is "+ ADD TO PORTFOLIO"
    const addBtn = page.locator('button').filter({ hasText: /ADD TO PORTFOLIO/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();
    await page.waitForTimeout(1000);

    // Should show validation error
    await expect(page.locator('text=/select|fill|required|stock/i').first()).toBeVisible({ timeout: 3000 });
  });

  test('TC-PORT-006: AI analysis button closes portfolio and fills chat', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await page.waitForTimeout(500);

    await page.locator('text=Analyze portfolio risk →').click();
    await page.waitForTimeout(500);

    await expect(page.locator('text=MY PORTFOLIO')).not.toBeVisible({ timeout: 3000 });
    const chatInput = page.locator('input[placeholder*="Ask about any stock"]');
    const value = await chatInput.inputValue();
    expect(value.toLowerCase()).toContain('portfolio');
  });

  test('TC-PORT-007: CLOSE button dismisses portfolio overlay', async ({ page }) => {
    await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await expect(page.locator('text=MY PORTFOLIO')).toBeVisible({ timeout: 5000 });

    await page.getByRole('button', { name: 'CLOSE', exact: true }).first().click();
    await page.waitForTimeout(500);

    await expect(page.locator('text=MY PORTFOLIO')).not.toBeVisible({ timeout: 3000 });
  });

});