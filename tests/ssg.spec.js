import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('SSR starts each bundled font once without a competing HTTP preload', async ({ page }) => {
  const rules = readFileSync(new URL('../static/_headers', import.meta.url), 'utf8');
  expect(rules).not.toMatch(/^\s*link:.*\bas\s*=\s*"?font\b/im);

  const requests = [];
  page.on('request', request => {
    if (request.resourceType() === 'font') requests.push(new URL(request.url()).pathname);
  });
  await page.goto('/docs/intro/');
  await page.evaluate(() => document.fonts.ready);
  expect(requests.sort()).toEqual([
    '/fonts/JetBrainsMono-Regular.woff2',
    '/fonts/golos-text.woff2',
    '/fonts/manrope.woff2',
  ]);
});

test('SSR head exposes canonical alternates, icons and styles without client JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    for (const path of ['/', '/ru/docs/intro/', '/zh/studio/', '/ja/404.html', '/pt-br/docs/intro/', '/ko/docs/intro/', '/zh-tw/studio/']) {
      const response = await page.goto(path);
      expect(response.ok(), path).toBe(true);
      const head = page.locator('head');
      const canonical = await head.locator('link[rel="canonical"]').getAttribute('href');
      expect(new URL(canonical).pathname).toBe(path);
      const alternatives = head.locator('link[rel="alternate"][hreflang]');
      await expect(alternatives).toHaveCount(17);
      const current = await page.locator('html').getAttribute('lang');
      await expect(head.locator('link[hreflang="' + current + '"]')).toHaveAttribute('href', canonical);
      await expect(head.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
      await expect(head.locator('meta[property="og:image"]')).toHaveCount(1);
      const fonts = 'link[rel="preload"][as="font"]';
      const primary = head.locator(fonts);
      await expect(primary).toHaveCount(1);
      await expect(primary).toHaveAttribute('href', '/fonts/golos-text.woff2');
      await expect(primary).toHaveAttribute('crossorigin', 'anonymous');
      const hints = page.locator('body ' + fonts);
      await expect(hints).toHaveCount(2);
      expect(await hints.evaluateAll(links => links.map(link => [new URL(link.href).pathname, link.crossOrigin]))).toEqual([
        ['/fonts/manrope.woff2', 'anonymous'],
        ['/fonts/JetBrainsMono-Regular.woff2', 'anonymous'],
      ]);
      const sheets = head.locator('link[rel="stylesheet"]');
      await expect(sheets).toHaveCount(1);
      await expect(sheets).toHaveAttribute('href', /\/assets\/lumen-styles\.[a-f0-9]+\.css$/);
      const shared = head.locator('link[as="style"][href*="lumen-ssr."]');
      expect(await shared.count()).toBeGreaterThan(0);
      await expect(page.locator('.site-header')).toHaveCSS('display', 'flex');
      await expect(page.locator('h1')).toBeVisible();
    }
  } finally {
    await page.close();
  }
});

test('documentation shares one responsive sidebar and defers unrelated features', async ({ page }) => {
  const scripts = [];
  page.on('request', request => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/intro/');
  const sidebar = page.locator('[data-lumen-island="documentation-navigation"]');
  await expect(sidebar).toHaveCount(1);
  const index = page.locator('.section-index');
  await expect(index).toBeVisible();
  await expect(sidebar).toBeHidden();
  await expect(index.locator('a[aria-current="page"]')).toHaveAttribute('href', '/docs/intro');
  await expect(page.locator('[data-open-search]')).toBeEnabled();
  expect(scripts.filter(path => /\/(?:home|studio-gallery|verum-architecture)[.-]|\/pagefind\//.test(path))).toEqual([]);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(index).toBeHidden();
  await sidebar.getByRole('button', { name: 'In this section' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Installation', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(index).toBeVisible();
  await expect(sidebar).toBeHidden();
  await expect(index.locator('a[aria-current="page"]')).toHaveAttribute('href', '/docs/intro');
});

test('mobile documentation links work without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 610 } });
  try {
    await page.goto('/docs/intro/');
    await page.locator('.section-index').getByRole('link', { name: 'Installation', exact: true }).click();
    await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);
  } finally {
    await page.close();
  }
});

for (const javaScriptEnabled of [false, true]) {
  test('documentation keeps the cold CSS budget with JavaScript ' + (javaScriptEnabled ? 'on' : 'off'), async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled });
    try {
      const sheets = [];
      page.on('request', request => {
        if (request.resourceType() === 'stylesheet' || new URL(request.url()).pathname.endsWith('.css')) {
          sheets.push(request.url());
        }
      });
      await page.goto('/docs/intro/');
      if (javaScriptEnabled) await expect(page.locator('[data-open-search]')).toBeEnabled();
      await expect(page.locator('.site-header')).toHaveCSS('display', 'flex');
      await expect(page.locator('h1').first()).toBeVisible();
      // Base, syntax tokens and site CSS share one blocking stylesheet.
      // Emotion still owns independent globals across theme transitions.
      await expect(page.locator('head link[rel="stylesheet"]')).toHaveCount(1);
      expect(sheets.length).toBeGreaterThan(0);
      expect(sheets.length, sheets.join('\n')).toBeLessThanOrEqual(6);
      expect(new Set(sheets).size).toBe(sheets.length);
    } finally {
      await page.close();
    }
  });
}

test('startup reuses external styles across theme changes without relying on HTTP cache', async ({ page }) => {
  const requests = [];
  await page.route('**/assets/lumen-ssr.*.css', async route => {
    requests.push(new URL(route.request().url()).pathname);
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'cache-control': 'no-store' } });
  });
  await page.goto('/docs/intro/');
  const button = page.getByRole('button', { name: /^Color theme:/ });
  await expect(button).toBeEnabled();
  const title = page.locator('h1').first();
  const color = () => title.evaluate(node => getComputedStyle(node).color);
  const dark = await color();
  for (const mode of ['Light', 'Dark']) {
    await button.click();
    await page.getByRole('menuitem', { name: mode, exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    if (mode === 'Light') await expect.poll(color).not.toEqual(dark);
    else await expect.poll(color).toEqual(dark);
  }
  expect(requests.length).toBeGreaterThan(0);
  expect(requests).toHaveLength(new Set(requests).size);
});

test('documentation preloads static modules without loading lazy features', async ({ page }) => {
  const scripts = [];
  page.on('request', request => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  await page.goto('/uk/docs/intro/');
  await expect(page.locator('[data-open-search]')).toBeEnabled();
  const preloads = await page.locator('head link[rel="modulepreload"]').evaluateAll(links => links.map(link => new URL(link.href).pathname));
  const entry = await page.locator('script[type="module"][src]').evaluate(script => new URL(script.src).pathname);
  expect(preloads.length).toBeGreaterThan(0);
  expect(preloads).toHaveLength(new Set(preloads).size);
  expect(scripts).toHaveLength(new Set(scripts).size);
  expect(new Set(scripts)).toEqual(new Set([entry, ...preloads]));
  expect(scripts.filter(path => /\/(?:home|studio-gallery|verum-architecture)[.-]|\/pagefind\//.test(path))).toEqual([]);
});
