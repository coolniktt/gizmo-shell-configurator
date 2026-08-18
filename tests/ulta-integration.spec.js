const { test, expect } = require('playwright/test');
const path = require('node:path');

test('ULTA CSS loads into the real Host.Web preview and core routes work', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/?ulta=1&route=shop');

  await expect(page.locator('#importCssStatus')).toHaveText('Импортирован: ulta-current.css');

  const realPreview = page.frameLocator('#realPreviewFrame');
  await expect(realPreview.locator('[client-theme]').first()).toBeAttached({ timeout: 40_000 });
  await expect(realPreview.locator('#gizmoConfiguratorImportedCss')).toHaveCount(1);
  await expect.poll(async () => realPreview.locator('#gizmoConfiguratorImportedCss').evaluate((style) => style.textContent.length)).toBeGreaterThan(200_000);
  await expect.poll(async () => realPreview.locator('body').evaluate((body) => getComputedStyle(body).fontFamily)).toContain('Segoe UI');
  await expect(page.locator('#ultaModeBadge')).toContainText('ULTA CSS активен');
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/shop');
  await expect(realPreview.locator('.giz-product-card')).toHaveCount(5);

  await realPreview.locator('a[href="apps"]').click();
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/apps');
  await expect(realPreview.locator('.giz-app-card')).toHaveCount(4);

  await realPreview.locator('a[href="shop"]').click();
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/shop');
  await expect(realPreview.locator('.giz-product-card')).toHaveCount(5);

  await page.screenshot({
    path: path.join(__dirname, '..', 'preview-ulta-shop-1920x1080.png'),
    fullPage: true,
  });
});
