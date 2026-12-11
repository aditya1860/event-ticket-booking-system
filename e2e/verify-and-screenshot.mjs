import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const backend = spawn('npm', ['--prefix', 'backend', 'run', 'dev'], {
    shell: true,
    stdio: 'ignore',
  });
  const frontend = spawn('npm', ['--prefix', 'frontend', 'run', 'dev'], {
    shell: true,
    stdio: 'ignore',
  });

  try {
    await waitForUrl('http://localhost:4000/api/health');
    await waitForUrl('http://localhost:5173');

    const browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // 1. Register
    await page.goto('http://localhost:5173/register');
    await page.waitForSelector('h1');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-register.png') });

    const uniqueEmail = `e2e-${Date.now()}@example.com`;
    await page.fill('#reg-name', 'E2E User');
    await page.fill('#reg-email', uniqueEmail);
    await page.fill('#reg-password', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/login');

    // 2. Login
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-login.png') });
    await page.fill('#login-email', uniqueEmail);
    await page.fill('#login-password', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForSelector('text=Midnight Jazz Quartet');

    // 3. Dashboard
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-dashboard.png') });

    // 4. Search & Filters
    await page.fill('input[type="search"]', 'Jazz');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-search-filters.png') });
    await page.click('button:has-text("Clear Filters")');
    await page.waitForTimeout(400);

    // 5. Booking Modal
    await page.click('article:has-text("Midnight Jazz Quartet") button:has-text("Book")');
    await page.waitForSelector('[role="dialog"]');
    await page.click('button[aria-label="Increase tickets"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-booking-modal.png') });
    await page.click('button:has-text("Confirm Booking")');
    await page.waitForSelector('text=Booked 2 ticket(s) successfully!');

    // 6. My Bookings & Cancel
    await page.click('a:has-text("My Bookings")');
    await page.waitForSelector('text=CONFIRMED');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-my-bookings.png') });
    await page.click('button:has-text("Cancel Booking")');
    await page.click('button:has-text("Confirm Cancel")');
    await page.waitForSelector('text=CANCELLED');

    // 7. Mobile Dashboard
    await page.setViewportSize({ width: 360, height: 800 });
    await page.click('a:has-text("Events")');
    await page.waitForSelector('text=Midnight Jazz Quartet');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-mobile-dashboard.png') });

    // 8. Admin Login, Dashboard & Edit Modal
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('button[aria-label="Log out"]');
    await page.fill('#login-email', 'admin@eventbook.local');
    await page.fill('#login-password', 'AdminPassword123!');
    await page.click('button[type="submit"]');
    await page.waitForSelector('a:has-text("Admin")');
    await page.click('a:has-text("Admin")');
    await page.waitForSelector('text=Admin Event Management');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-admin-dashboard.png') });

    await page.click('button:has-text("Edit")');
    await page.waitForSelector('[role="dialog"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-admin-edit-modal.png') });
    await page.click('button:has-text("Cancel")');

    await browser.close();
    console.log('E2E verification and screenshot capture completed successfully.');
  } finally {
    backend.kill();
    frontend.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
