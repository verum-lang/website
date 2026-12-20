import { expect, test } from '@playwright/test';

test('SSR head exposes canonical alternates, icons and styles without client JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    for (const path of ['/', '/ru/docs/intro/', '/zh/studio/', '/ja/404.html']) {
      const response = await page.goto(path);
      expect(response.ok(), path).toBe(true);
      const head = page.locator('head');
      const canonical = await head.locator('link[rel="canonical"]').getAttribute('href');
      expect(new URL(canonical).pathname).toBe(path);
      const alternatives = head.locator('link[rel="alternate"][hreflang]');
      await expect(alternatives).toHaveCount(9);
      const current = await page.locator('html').getAttribute('lang');
      await expect(head.locator('link[hreflang="' + current + '"]')).toHaveAttribute('href', canonical);
      await expect(head.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
      await expect(head.locator('meta[property="og:image"]')).toHaveCount(1);
      await expect(head.locator('link[rel="preload"][as="font"]')).toHaveCount(3);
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
