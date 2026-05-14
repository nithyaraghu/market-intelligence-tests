import { test, expect } from '@playwright/test';

test('DEBUG: What does Playwright see?', async ({ page }) => {
  console.log('\n========== DEBUG START ==========');

  // Step 1: Go to app
  await page.goto('http://localhost:5173');
  await page.waitForTimeout(3000);

  console.log('1. URL:', page.url());
  console.log('2. Title:', await page.title());

  // Step 2: Check localStorage
  const stored = await page.evaluate(() => localStorage.getItem('mi_user'));
  console.log('3. localStorage mi_user:', stored);

  // Step 3: Check what's visible
  const emailVisible = await page.locator('input[type="email"]').isVisible();
  const pinnedVisible = await page.locator('text=PINNED').isVisible();
  const dashboardVisible = await page.locator('text=MARKET INTELLIGENCE').isVisible();
  console.log('4. Email input visible:', emailVisible);
  console.log('5. PINNED visible (dashboard):', pinnedVisible);
  console.log('6. MARKET INTELLIGENCE visible:', dashboardVisible);

  // Step 4: All buttons
  const buttons = await page.locator('button').allTextContents();
  console.log('7. All buttons:', JSON.stringify(buttons));

  // Step 5: All inputs
  const inputCount = await page.locator('input').count();
  console.log('8. Input count:', inputCount);

  // Step 6: Page HTML snippet
  const html = await page.locator('body').innerHTML();
  console.log('9. Body HTML (first 300):', html.slice(0, 300));

  console.log('========== DEBUG END ==========\n');

  // Take screenshot
  await page.screenshot({ path: 'debug-screenshot.png', fullPage: true });
  console.log('Screenshot saved as debug-screenshot.png');

  expect(true).toBe(true);
});

test('DEBUG: What does chat response look like?', async ({ page }) => {
  // Login
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch(e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const onLogin = await page.locator('input[type="email"]').isVisible();
  if (onLogin) {
    await page.locator('input[type="email"]').fill('test@test.com');
    await page.locator('input[type="password"]').fill('Test1234');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(3000);
  }

  // Send a message
  const input = page.locator('input[placeholder*="Ask about any stock"]');
  await input.fill('Analyze AAPL technically');
  await page.getByRole('button', { name: 'SEND', exact: true }).click();

  // Wait for response
  await page.waitForTimeout(20000);

  // Print chat panel text
  const chatText = await page.locator('[style*="assistant"], [style*="bg3"]').allInnerTexts();
  console.log('\n=== CHAT PANEL TEXT ===');
  chatText.forEach((t, i) => console.log(`[${i}]: ${t.slice(0, 200)}`));
  console.log('=== END ===\n');

  // Print agent label
  const agentLabels = await page.locator('text=/AGENT/i').allTextContents();
  console.log('Agent labels:', agentLabels);

  expect(true).toBe(true);
});

test('DEBUG: Chart buttons and LIVE badge', async ({ page }) => {
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch(e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const onLogin = await page.locator('input[type="email"]').isVisible();
  if (onLogin) {
    await page.locator('input[type="email"]').fill('test@test.com');
    await page.locator('input[type="password"]').fill('Test1234');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(3000);
  }

  await page.waitForSelector('text=MARKET INTELLIGENCE', { timeout: 15000 });
  await page.waitForTimeout(5000);

  // Print ALL button texts
  const allBtns = await page.locator('button').allTextContents();
  console.log('\n=== ALL BUTTONS ===');
  allBtns.forEach((b, i) => console.log(`[${i}]: "${b.trim()}"`));

  // Check LIVE badge
  const liveVisible = await page.locator('text=LIVE').isVisible();
  console.log('\nLIVE badge visible:', liveVisible);

  // Check ticker tape area
  const tickerHTML = await page.locator('[style*="ticker"], [style*="LIVE"]').first().innerHTML().catch(() => 'not found');
  console.log('Ticker HTML:', tickerHTML.slice(0, 200));

  // Check what's in the bottom area
  const bottomText = await page.locator('body').evaluate(el => {
    const bottom = document.querySelectorAll('*');
    const texts: string[] = [];
    bottom.forEach(el => {
      if (el.textContent?.includes('LIVE')) texts.push(el.textContent.slice(0, 50));
    });
    return texts.slice(0, 5);
  });
  console.log('Elements with LIVE:', bottomText);

  expect(true).toBe(true);
});

test('DEBUG: Portfolio overlay elements', async ({ page }) => {
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch(e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const onLogin = await page.locator('input[type="email"]').isVisible();
  if (onLogin) {
    await page.locator('input[type="email"]').fill('test@test.com');
    await page.locator('input[type="password"]').fill('Test1234');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(3000);
  }

  // Open portfolio
  await page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
  await page.waitForTimeout(1000);

  // Print all inputs in portfolio overlay
  const inputs = await page.locator('input').all();
  console.log('\n=== PORTFOLIO INPUTS ===');
  for (const input of inputs) {
    const placeholder = await input.getAttribute('placeholder');
    const type = await input.getAttribute('type');
    const value = await input.inputValue();
    console.log(`  placeholder="${placeholder}" type="${type}" value="${value}"`);
  }

  // Type in symbol search
  const symbolInput = page.locator('input[placeholder*="Search symbol"]');
  const symVisible = await symbolInput.isVisible();
  console.log('\nSymbol input visible:', symVisible);

  if (symVisible) {
    await symbolInput.fill('MSFT');
    await page.waitForTimeout(800);

    // Print all visible text after typing
    const allText = await page.locator('body').innerText();
    const lines = allText.split('\n').filter(l => l.includes('MSFT'));
    console.log('\nLines containing MSFT:', lines.slice(0, 10));

    // Count MSFT occurrences
    const msftCount = await page.locator('text=MSFT').count();
    console.log('MSFT element count:', msftCount);
  }

  expect(true).toBe(true);
});