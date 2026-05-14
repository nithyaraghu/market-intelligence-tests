import { Page, Locator, expect } from '@playwright/test';

// ─── AUTH PAGE ────────────────────────────────────────────────
export class AuthPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('http://localhost:5173');
    await this.page.waitForLoadState('networkidle');
  }

  async clearSession() {
    await this.page.evaluate(() => localStorage.removeItem('mi_user'));
    await this.page.reload();
    await this.page.waitForLoadState('networkidle');
  }

  async login(email: string, password: string) {
    await this.page.locator('input[type="email"]').fill(email);
    await this.page.locator('input[type="password"]').fill(password);
    await this.page.locator('button[type="submit"]').click();
  }

  async switchToSignup() {
    await this.page.locator('button', { hasText: 'Create Account' }).click();
  }

  async signup(name: string, email: string, password: string) {
    await this.switchToSignup();
    await this.page.locator('input[placeholder="Your name"]').fill(name);
    await this.page.locator('input[type="email"]').fill(email);
    await this.page.locator('input[type="password"]').fill(password);
    await this.page.locator('button[type="submit"]').click();
  }

  get emailInput()    { return this.page.locator('input[type="email"]'); }
  get passwordInput() { return this.page.locator('input[type="password"]'); }
  get submitBtn()     { return this.page.locator('button[type="submit"]'); }
}

// ─── DASHBOARD PAGE ───────────────────────────────────────────
export class DashboardPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async waitForLoad() {
    await this.page.waitForSelector('text=MARKET INTELLIGENCE', { timeout: 15000 });
    await this.page.waitForSelector('text=AAPL', { timeout: 15000 });
  }

  async searchStock(query: string) {
    const input = this.page.locator('input[placeholder*="Search any stock"]');
    await input.click();
    await input.fill(query);
    await this.page.waitForTimeout(500);
  }

  async selectChartType(type: string) {
    await this.page.locator(`button:has-text("${type}")`).first().click();
    await this.page.waitForTimeout(1000);
  }

  async selectTimeRange(range: string) {
    await this.page.locator(`button:has-text("${range}")`).first().click();
    await this.page.waitForTimeout(2000);
  }

  async openNews() {
    await this.page.getByRole('button', { name: 'NEWS', exact: true }).first().click();
    await this.page.waitForTimeout(1000);
  }

  async openPortfolio() {
    await this.page.getByRole('button', { name: 'PORTFOLIO', exact: true }).first().click();
    await this.page.waitForTimeout(1000);
  }

  async closeOverlay() {
    await this.page.getByRole('button', { name: 'CLOSE', exact: true }).first().click();
    await this.page.waitForTimeout(500);
  }

  async logout() {
    const logoutBtn = this.page.locator('button').filter({ hasText: '✕' }).last();
    await logoutBtn.click();
    await this.page.waitForTimeout(1000);
  }

  async sendChatMessage(message: string) {
    const input = this.page.locator('input[placeholder*="Ask about any stock"]');
    await input.fill(message);
    await this.page.getByRole('button', { name: 'SEND', exact: true }).click();
    await this.page.waitForTimeout(500);
  }
}