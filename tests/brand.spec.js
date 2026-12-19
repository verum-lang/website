import { test, expect } from '@playwright/test';

test('the home page serves the Verum mark, icons and social card', async ({ page, request }) => {
  await page.goto('/');
  for (const [selector, src] of [
    ['.site-header .verum-brand-mark', '/img/verum-compact.svg'],
    ['.diagram-emblem', '/img/verum-emblem.svg'],
  ]) {
    const mark = page.locator(selector).first();
    await expect(mark).toHaveAttribute('src', src);
    await mark.evaluate(img => img.decode());
  }

  const card = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(new URL(card).pathname).toBe('/img/social-card.png');
  for (const [selector, path] of [
    ['link[rel="icon"][type="image/svg+xml"]', '/img/verum-micro.svg'],
    ['link[rel="icon"][href$=".ico"]', '/img/favicon.ico'],
    ['link[rel="apple-touch-icon"]', '/img/apple-touch-icon.png'],
  ]) {
    await expect(page.locator(selector)).toHaveAttribute('href', path);
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(/^image\//);
  }
  // Request the local build rather than fetching from the publishing domain.
  const social = await request.get(new URL(card).pathname);
  expect(social.headers()['content-type']).toContain('image/png');
  const png = await social.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test('Russian navigation, local fonts and keyboard focus survive compact layouts', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 850 });
  await page.goto('/ru');
  await expect(page.locator('.site-header .mobile-nav button').first()).toBeVisible();
  await expect(page.locator('.header-navigation')).toBeHidden();
  const families = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter(face => face.status === 'loaded')
      .map(face => face.family.replaceAll('"', ''));
  });
  expect(families).toEqual(expect.arrayContaining(['Manrope', 'Golos Text', 'JetBrains Mono']));
  for (const width of [1024, 1121, 1201]) {
    await page.setViewportSize({ width, height: 850 });
    const header = page.locator('.site-header');
    expect(await header.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }

  await page.keyboard.press('Tab');
  const card = page.locator('.topology-node > a').first();
  await card.focus();
  await expect(card).toBeFocused();
  await expect(card).toHaveCSS('outline-style', 'solid');
  expect(await card.evaluate(el => parseFloat(getComputedStyle(el).outlineOffset))).toBeLessThan(0);
});

test('search shortcut respects the active menu and search input', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Language: EN' }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem').first().focus();
  await page.keyboard.press('/');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.keyboard.press('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const input = dialog.locator('input').first();
  await input.press('/');
  await expect(input).toHaveValue('/');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
