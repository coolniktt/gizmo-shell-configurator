const { test, expect } = require('playwright/test');
const path = require('node:path');

test('ULTA CSS loads into the real Host.Web preview and core routes work', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/?ulta=1&route=shop');

  const markerResponse = await page.request.get('/real-client/configurator-runtime.json');
  expect(markerResponse.ok()).toBeTruthy();
  const marker = await markerResponse.json();
  expect(['TestClient', 'DemoClient']).toContain(marker.client);
  expect(marker.demoLogin).toBe(true);

  await page.locator('#viewportSelect').selectOption('1920x1080');
  await expect(page.locator('#realPreviewFrame')).toHaveCSS('width', '1920px');
  await expect(page.locator('#realPreviewFrame')).toHaveCSS('height', '1080px');

  await expect(page.locator('#importCssStatus')).toHaveText('Импортирован: ulta-current.css');

  const realPreview = page.frameLocator('#realPreviewFrame');
  await expect(realPreview.locator('[client-theme]').first()).toBeAttached({ timeout: 40_000 });
  await expect.poll(async () => realPreview.locator('body').evaluate(() => window.innerWidth)).toBe(1920);
  await expect.poll(async () => realPreview.locator('body').evaluate(() => window.innerHeight)).toBe(1080);
  await expect(realPreview.getByText('Всё', { exact: true }).first()).toBeVisible();
  await expect(realPreview.getByText('Добавить в корзину', { exact: true }).first()).toBeVisible();
  await expect(realPreview.locator('.ulta-mir-button')).toBeVisible();
  await expect(realPreview.locator('.ulta-wifi-button')).toBeVisible();
  await expect(realPreview.locator('.giz-shop__cat-btn').first()).toHaveCSS('font-family', /Segoe UI/);
  await expect(realPreview.locator('.giz-shop__cat-btn').first()).toHaveCSS('font-size', '18px');
  await expect(realPreview.locator('#gizmoConfiguratorImportedCss')).toHaveCount(1);
  await expect.poll(async () => realPreview.locator('#gizmoConfiguratorImportedCss').evaluate((style) => style.textContent.length)).toBeGreaterThan(200_000);
  await expect.poll(async () => realPreview.locator('body').evaluate((body) => getComputedStyle(body).fontFamily)).toContain('Segoe UI');
  await expect(page.locator('#ultaModeBadge')).toContainText(
    marker.client === 'DemoClient' ? 'ULTA DLL' : 'ULTA CSS активен',
  );
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/shop');
  const productCount = await realPreview.locator('.giz-product-card').count();
  expect(productCount).toBeGreaterThan(0);
  if (marker.client === 'DemoClient') expect(productCount).toBeGreaterThan(5);

  if (marker.client === 'DemoClient') {
    await page.locator('#profileSelect').selectOption('guest');
    await expect(realPreview.locator('.ulta-mir-button')).toHaveCount(0, { timeout: 40_000 });
    await expect(realPreview.locator('.ulta-wifi-button')).toHaveCount(0);

    await page.locator('#profileSelect').selectOption('verify');
    await expect(realPreview.locator('.ulta-mir-button')).toBeVisible({ timeout: 40_000 });
    await expect(realPreview.locator('a[href="store"]')).toBeVisible();
  }

  await realPreview.locator('a[href="apps"]').click();
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/apps');
  await expect(realPreview.locator('.giz-app-card')).not.toHaveCount(0);

  await realPreview.locator('a[href="shop"]').click();
  await expect.poll(async () => realPreview.locator('body').evaluate(() => location.pathname)).toBe('/real-client/shop');
  await expect(realPreview.locator('.giz-product-card')).toHaveCount(productCount);

  await page.screenshot({
    path: path.join(__dirname, '..', 'preview-ulta-shop-1920x1080.png'),
    fullPage: true,
  });
});
