import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
  const asset = name => readFileSync(new URL('../static/img/' + name, import.meta.url));
  const version = name => createHash('sha256').update(asset(name)).digest('hex').slice(0, 16);
  const cardPath = '/img/social-card.' + version('social-card.png') + '.png';
  expect(card).toBe('https://verum-lang.org' + cardPath);
  await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute('content', card);
  for (const [selector, path] of [
    ['link[rel="icon"][type="image/svg+xml"]', '/img/verum-micro.svg'],
    ['link[rel="icon"][href$=".ico"]', '/favicon.ico'],
    ['link[rel="icon"][type="image/png"]', '/img/favicon.' + version('favicon.png') + '.png'],
    ['link[rel="apple-touch-icon"]', '/img/apple-touch-icon.' + version('apple-touch-icon.png') + '.png'],
  ]) {
    await expect(page.locator(selector)).toHaveAttribute('href', path);
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(/^image\//);
    const original = path.replace(/\.[a-f0-9]{16}\./, '.');
    expect((await response.body()).equals(readFileSync(new URL('../static' + original, import.meta.url)))).toBe(true);
  }
  // Request the local build rather than fetching from the publishing domain.
  const social = await request.get(new URL(card).pathname);
  expect(social.headers()['content-type']).toContain('image/png');
  const png = await social.body();
  expect(png.equals(asset('social-card.png'))).toBe(true);
  const previous = await request.get('/img/social-card.png');
  expect((await previous.body()).equals(png)).toBe(true);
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
  await expect(card).toHaveCSS('outline-offset', '-3px');
});

test('home links retain keyboard focus across client startup', async ({ page }) => {
  // Hold the client so the user can reach a real server-rendered link first.
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname.endsWith('.js'), async route => {
    await ready;
    await route.continue();
  });
  await page.goto('/ru/', { waitUntil: 'commit' });
  const card = page.locator('.topology-node > a').first();
  let original;
  try {
    await expect(card).toBeVisible();
    await expect(page.locator('[data-open-search]')).toBeDisabled();
    await page.keyboard.press('Tab');
    await card.focus();
    await expect(card).toBeFocused();
    original = await card.elementHandle();
  } finally {
    release();
  }
  await expect(page.locator('[data-open-search]')).toBeEnabled();
  // Scroll to a real client island without moving keyboard focus.
  const gallery = page.locator('.studio-gallery').first();
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.getByRole('tab').first()).toBeEnabled();
  expect(await card.evaluate((el, initial) => {
    const style = getComputedStyle(el);
    return {
      same: el === initial,
      focused: document.activeElement === el && el.matches(':focus-visible'),
      ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
    };
  }, original)).toEqual({ same: true, focused: true, ring: ['solid', '2px', '-3px'] });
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
