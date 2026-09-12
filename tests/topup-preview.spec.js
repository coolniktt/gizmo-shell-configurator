const { test, expect } = require('playwright/test');

const url = 'http://127.0.0.1:8920/?ulta=1&topupPreview=1&profile=registered&viewport=1920x1080';
async function login(frame) {
  await frame.locator('input[type="password"]').fill('demo', { timeout: 60000 });
  await frame.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(frame.locator('.ulta-topup-trigger')).toBeVisible({ timeout: 60000 });
}
async function boot(page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url);
  const frame = page.frameLocator('#realPreviewFrame');
  await login(frame);
  return frame;
}
async function create(page, frame) {
  await page.getByLabel('Состояние счёта USDT').selectOption('none');
  await frame.getByRole('button', { name: 'Пополнить баланс', exact: true }).click();
  await frame.locator('[data-action="next"]').click();
  await frame.locator('[data-action="usdt"]').click();
  await frame.locator('[data-network="TRON"]').click();
  await frame.locator('[data-action="create"]').click();
  await expect(frame.locator('.utp-quote-row')).toContainText('1.500010 USDT');
}

test('150 RUB contract, local checkout, separate credit status and restart recovery', async ({ page, context }, testInfo) => {
  test.setTimeout(120000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const paymentCalls = [];
  page.on('request', request => { if (/pay\.coolnik|deposittransactions/.test(request.url())) paymentCalls.push(request.url()); });
  const frame = await boot(page);
  await create(page, frame);
  const request = await page.evaluate(() => window.UltaPreviewStore.connect('client-a').trace().find(row => row.route === '/v1/gizmo/topups'));
  expect(request.body).toMatchObject({ amount_rub: '150.00', payment_method_id: 'usdt-tron-preview', locale: 'ru-RU' });
  expect(Object.keys(request.body).sort()).toEqual(['amount_rub', 'client_request_id', 'locale', 'payment_method_id']);
  expect(request.idempotency_key).toBe(request.body.client_request_id);
  const original = await page.evaluate(() => window.UltaPreviewStore.connect('client-a').latest().order_id);
  const popupPromise = context.waitForEvent('page');
  await frame.locator('[data-action="external"]').click();
  const checkout = await popupPromise;
  await expect(checkout.locator('#checkoutContent')).toContainText('150.00 ₽');
  await expect(checkout.locator('#checkoutContent')).toContainText('1.500010 USDT');
  await checkout.getByLabel('Результат магазина').selectOption('paid');
  await checkout.locator('#applyScenario').click();
  await expect(frame.locator('.utp-status-tag')).toHaveText('Зачисляем на депозит');
  await expect(frame.locator('[data-action="checkout"]')).toHaveCount(0);
  await expect(frame.locator('.utp-credit-result')).toHaveCount(0);
  await checkout.getByLabel('Результат магазина').selectOption('unknown');
  await checkout.locator('#applyScenario').click();
  await expect(frame.locator('.utp-status-tag')).toHaveText('Проверяем зачисление');
  await page.getByRole('button', { name: 'Повторный вход', exact: true }).click();
  await login(frame);
  await frame.locator('.ulta-topup-trigger').click();
  await frame.locator('[data-action="history"]').click();
  await expect(frame.locator('.utp-status-tag')).toHaveText('Проверяем зачисление');
  expect(await page.evaluate(() => window.UltaPreviewStore.connect('client-a').latest().order_id)).toBe(original);
  await page.getByLabel('Состояние счёта USDT').selectOption('credited');
  await expect(frame.locator('.utp-credit-result')).toContainText('зачислены');
  await page.screenshot({ path: testInfo.outputPath('credited-fullhd.png') });
  expect(paymentCalls).toEqual([]);
  expect(errors).toEqual([]);
});

test('Full HD geometry, 20px labels, motion preference and customer isolation', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  const frame = await boot(page);
  const sizes = await frame.locator('body').evaluate(body => {
    const topup = body.querySelector('.ulta-topup-trigger'), wifi = body.querySelector('.ulta-wifi-preview');
    const a = topup.getBoundingClientRect(), b = wifi.getBoundingClientRect();
    return { topup: [a.width, a.height], wifi: [b.width, b.height], font: getComputedStyle(topup).fontSize,
      wifiFont: getComputedStyle(wifi.querySelector('.ulta-wifi-preview-label')).fontSize,
      overlap: Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top),
      topupOverflow: topup.scrollWidth > topup.clientWidth, wifiOverflow: wifi.scrollWidth > wifi.clientWidth };
  });
  expect(sizes).toEqual({ topup: [190, 42], wifi: [98, 42], font: '20px', wifiFont: '20px', overlap: false, topupOverflow: false, wifiOverflow: false });
  await page.screenshot({ path: testInfo.outputPath('buttons-fullhd.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(frame.locator('.ulta-topup-trigger')).toHaveCSS('animation-name', 'none');
  await create(page, frame);
  await frame.locator('[data-action="close"]').click();
  await page.getByLabel('Тестовый клиент').selectOption('client-b');
  await login(frame);
  await frame.locator('.ulta-topup-trigger').click();
  await frame.locator('[data-action="history"]').click();
  await expect(frame.locator('.utp-empty')).toContainText('пока нет');
  await frame.locator('[data-action="close"]').click();
  await page.getByLabel('Тестовый клиент').selectOption('client-a');
  await login(frame);
  await frame.locator('.ulta-topup-trigger').click();
  await expect(frame.locator('.utp-resume')).toContainText('150');
});

test('blocked, offline and expired states; checkout fits mobile', async ({ page, context }, testInfo) => {
  test.setTimeout(120000);
  const frame = await boot(page);
  await create(page, frame);
  await page.getByLabel('Состояние счёта USDT').selectOption('invalid');
  await expect(frame.locator('.utp-status-tag')).toHaveText('Требуется помощь');
  await expect(frame.locator('[data-action="new"]')).toHaveCount(0);
  await page.getByLabel('Состояние счёта USDT').selectOption('offline');
  await frame.locator('[data-action="check"]').click();
  await expect(frame.locator('.utp-error')).toContainText('Ваш счёт сохранён');
  await page.getByLabel('Состояние счёта USDT').selectOption('expired');
  await expect(frame.locator('[data-action="new"]')).toBeVisible();
  const checkoutUrl = await page.evaluate(() => { const client = window.UltaPreviewStore.connect('client-a'); return client.checkout(client.latest().order_id); });
  const mobile = await context.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.goto(checkoutUrl);
  await expect(mobile.locator('#checkoutContent')).toContainText('150.00');
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await mobile.locator('.utp-checkout-brand img').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await mobile.screenshot({ path: testInfo.outputPath('checkout-mobile.png'), fullPage: true });
});
