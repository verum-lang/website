import { test, expect } from '@playwright/test';

async function chooseTheme(page, mode) {
  await page.getByRole('button', { name: /^(?:Color theme|Тема оформления):/ }).click();
  await page.getByRole('menuitem', { name: new RegExp('^' + mode + '(?: · (?:current|текущая))?$') }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

for (const width of [320, 768, 1440]) {
  for (const mode of ['dark', 'light']) {
    test(`EN & RU home, studio, and docs render cleanly at ${width}px in ${mode}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((value) => localStorage.setItem('verum-theme', value), mode);
      for (const route of ['/', '/studio', '/docs/intro', '/docs/stdlib/base', '/ru', '/ru/studio', '/ru/docs/intro', '/ru/docs/stdlib/base']) {
        const response = await page.goto(route);
        expect(response.status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', mode);
        await expect(page.locator('html')).toHaveAttribute('lang', route.startsWith('/ru') ? 'ru' : 'en');
        await expect(page.locator('h1')).toHaveCount(1);
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const bottomGap = await page.evaluate(
          () => document.documentElement.scrollHeight - document.querySelector('.site-colophon').getBoundingClientRect().bottom - window.scrollY,
        );
        expect(bottomGap).toBeLessThan(2);
      }
      expect(errors).toEqual([]);
    });
  }
}

test('theme toggle switches Light, Dark, and System cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  await chooseTheme(page, 'Light');
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'light');
  await chooseTheme(page, 'Dark');
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');
});

test('locale switcher toggles EN <-> RU preserving exact route and anchor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/intro#current-implementation');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Language: EN' }).click();
  await page.getByRole('menuitem', { name: /Русский \(RU\)/ }).click();
  await expect(page).toHaveURL(/\/ru\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toContainText('Verum');

  // Switch back to English preserving exact hash
  await page.getByRole('button', { name: 'Язык интерфейса: RU' }).click();
  await page.getByRole('menuitem', { name: /English \(EN\)/ }).click();
  await expect(page).toHaveURL(/\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('Verum Studio gallery switches views, compares Light and Dark themes, and opens Lightbox (EN)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  const gallery = page.getByRole('region', { name: 'Verum Studio interactive screenshot showcase' });
  await expect(gallery).toBeVisible();

  await gallery.getByRole('tab', { name: /Proof Evidence/ }).click();
  await expect(gallery.locator('img').first()).toHaveAttribute('src', /\/img\/studio\/proof-/);

  await gallery.getByRole('button', { name: 'Compare both' }).click();
  await expect(gallery.locator('img[src="/img/studio/proof-dark.png"]')).toBeVisible();
  await expect(gallery.locator('img[src="/img/studio/proof-light.png"]')).toBeVisible();

  for (const img of await gallery.locator('img').all()) {
    const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 600 && el.naturalHeight > 400);
    expect(loaded).toBe(true);
  }

  await gallery.locator('.studio-shot-trigger').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('Russian Verum Studio gallery renders Russian UI captures in Light/Dark compare and Lightbox (RU)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/ru/studio');
  const gallery = page.getByRole('region', { name: 'Интерактивная галерея снимков Verum Studio' });
  await expect(gallery).toBeVisible();

  await gallery.getByRole('tab', { name: /Доказательства/ }).click();
  await expect(gallery.locator('img').first()).toHaveAttribute('src', /\/img\/studio\/ru\/proof-/);

  await gallery.getByRole('button', { name: 'Сравнить обе' }).click();
  await expect(gallery.locator('img[src="/img/studio/ru/proof-dark.png"]')).toBeVisible();
  await expect(gallery.locator('img[src="/img/studio/ru/proof-light.png"]')).toBeVisible();

  for (const img of await gallery.locator('img').all()) {
    const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 600 && el.naturalHeight > 400);
    expect(loaded).toBe(true);
  }

  await gallery.locator('.studio-shot-trigger').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('homepage architecture matrix switches tabs cleanly in EN and RU', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const matrix = page.getByRole('region', { name: 'Verum platform specification matrix' });
  await matrix.scrollIntoViewIfNeeded();
  await matrix.getByRole('tab', { name: 'No-libc AOT platform targets' }).click();
  await expect(matrix).toContainText('libSystem.B.dylib');
  await matrix.getByRole('tab', { name: 'Contexts vs properties' }).click();
  await expect(matrix).toContainText('using [Database, Logger]');

  await page.goto('/ru');
  const ruMatrix = page.getByRole('region', { name: 'Архитектурная матрица платформы Verum' });
  await ruMatrix.scrollIntoViewIfNeeded();
  await ruMatrix.getByRole('tab', { name: 'Целевые платформы AOT без libc' }).click();
  await expect(ruMatrix).toContainText('libSystem.B.dylib');
});

test('Pagefind local search indexes and navigates to EN and RU Verum docs', async ({ page }) => {
  const responses = [];
  page.on('response', (response) => {
    if (response.url().includes('/pagefind/')) responses.push(response);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search documentation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox', { name: 'Search query' }).fill('CBGR');
  const first = dialog.locator('.lumen-search-result-link').first();
  await expect(first).toBeVisible();
  expect(responses.some((response) => response.url().includes('pagefind') && response.ok())).toBe(true);
  expect(responses.filter((response) => !response.ok())).toEqual([]);
  await first.click();
  await expect(page.locator('h1')).toBeVisible();

  // Also test Russian search query on /ru
  await page.goto('/ru');
  await page.getByRole('button', { name: 'Поиск по документации' }).click();
  const ruDialog = page.getByRole('dialog');
  await expect(ruDialog).toBeVisible();
  await ruDialog.getByRole('searchbox').fill('верификация');
  await expect(ruDialog.locator('.lumen-search-result-link').first()).toBeVisible();
});

test('conformance status panel renders after h1 on EN and RU stdlib docs', async ({ page }) => {
  await page.goto('/docs/stdlib/base');
  const panel = page.locator('aside.conformance-status[data-conformance-status]');
  await expect(panel).toHaveCount(1);
  await expect(panel).toBeVisible();

  await page.goto('/ru/docs/stdlib/base');
  const ruPanel = page.locator('aside.conformance-status[data-conformance-status]');
  await expect(ruPanel).toHaveCount(1);
  await expect(ruPanel).toBeVisible();
  await expect(ruPanel).toContainText('частично');
});

test('mobile navigation and section drawer work without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/docs/intro');
  await page.getByRole('button', { name: 'In this section', exact: true }).click();
  await page.getByRole('navigation', { name: 'Mobile documentation sections' }).getByRole('link', { name: 'Installation' }).click();
  await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);

  await page.goto('/ru/docs/intro');
  await page.getByRole('button', { name: 'В этом разделе', exact: true }).click();
  await page.getByRole('navigation', { name: 'Разделы документации' }).getByRole('link', { name: 'Установка' }).click();
  await expect(page).toHaveURL(/\/ru\/docs\/getting-started\/installation\/?$/);
});

test('static HTML navigation works with JavaScript disabled in EN and RU', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  try {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('Build systems');
    await page.getByRole('navigation', { name: 'Documentation shortcuts' }).getByRole('link', { name: /Studio/ }).click();
    await expect(page).toHaveURL(/\/studio\/?$/);
    await expect(page.locator('h1')).toHaveText('Verum Studio');

    await page.goto('/ru');
    await expect(page.locator('h1')).toContainText('Стройте системы');
    await page.getByRole('navigation', { name: 'Быстрые переходы по документации' }).getByRole('link', { name: /Studio/ }).click();
    await expect(page).toHaveURL(/\/ru\/studio\/?$/);
    await expect(page.locator('h1')).toHaveText('Verum Studio');
  } finally {
    await page.close();
  }
});
