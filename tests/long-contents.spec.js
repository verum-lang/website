import { expect, test } from '@playwright/test';

const route = '/ru/docs/reference/grammar-ebnf/';
const settle = page => page.evaluate(() =>
  new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function openReference(page, hash = '') {
  await page.goto(route + hash);
  await page.evaluate(() => document.fonts.ready);
  const panel = page.locator('.lumen-doc-toc');
  const current = panel.locator('a[aria-current="location"]');
  await expect(current).toHaveCount(1);
  const long = await panel.evaluate(el => el.scrollHeight > 2 * el.clientHeight);
  expect(long).toBe(true);
  return { panel, current };
}

async function jump(page, { panel, current }, fraction, follow = true) {
  const before = await panel.evaluate((el, f) => {
    const links = el.querySelectorAll('a[href^="#"]');
    const hash = links[Math.round(f * (links.length - 1))].hash;
    const heading = document.getElementById(decodeURIComponent(hash.slice(1)));
    window.scrollTo({ top: heading.getBoundingClientRect().top + scrollY - 50, behavior: 'instant' });
    return { hash, y: scrollY, url: location.href, entries: history.length };
  }, fraction);
  await expect(current).toHaveJSProperty('hash', before.hash);
  if (follow) await expect(current).toBeInViewport({ ratio: 0.99 });
  await settle(page);
  const after = await page.evaluate(() => ({ y: scrollY, url: location.href, entries: history.length }));
  expect(after.url).toBe(before.url);
  expect(after.entries).toBe(before.entries);
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  return before.hash;
}

test.describe('long article contents', () => {
  test.use({ viewport: { width: 1440, height: 790 }, reducedMotion: 'reduce' });

  test('follows headings both ways and on deep links, respects manual scrolling', async ({ page }) => {
    const toc = await openReference(page);
    const deep = await jump(page, toc, 0.83);
    const manual = await toc.panel.evaluate(el => {
      el.scrollTop = 180;
      return el.scrollTop;
    });
    await page.evaluate(() => window.scrollBy({ top: 1, behavior: 'instant' }));
    await settle(page);
    await expect(toc.current).toHaveJSProperty('hash', deep);
    expect(await toc.panel.evaluate(el => el.scrollTop)).toBe(manual);
    await jump(page, toc, 0.77);
    await jump(page, toc, 0.08);
    await page.goto('about:blank');
    const direct = await openReference(page, deep);
    await expect(direct.current).toHaveJSProperty('hash', deep);
    await expect(direct.current).toBeInViewport({ ratio: 0.99 });
    expect(new URL(page.url()).hash).toBe(deep);
  });

  test('keeps a different focused link in view while reading', async ({ page }) => {
    const toc = await openReference(page);
    const first = toc.panel.locator('a[href^="#"]').first();
    await first.focus();
    const position = await toc.panel.evaluate(el => el.scrollTop);
    await jump(page, toc, 0.71, false);
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 0.99 });
    expect(await toc.panel.evaluate(el => el.scrollTop)).toBe(position);
  });
});

for (const width of [390, 1440]) {
  test('offscreen highlighting preserves text and heading positions at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('article pre [data-lumen-copy-host]').first()).toBeAttached();
    await settle(page);
    const blocks = page.locator('article pre > code[data-lines][data-cols]');
    const info = await blocks.evaluateAll(nodes => nodes.map(code => {
      const source = code.parentElement.dataset.code;
      const lines = source.replace(/\n$/, '').split('\n');
      return {
        exact: source === code.textContent && lines.length === Number(code.dataset.lines) &&
          Math.max(...lines.map(line => line.length)) === Number(code.dataset.cols),
        skipped: code.querySelector('span')?.checkVisibility({ contentVisibilityAuto: true }) === false,
      };
    }));
    expect(info.length).toBeGreaterThan(1);
    expect(info.every(block => block.exact)).toBe(true);
    expect(info.some(block => block.skipped)).toBe(true);

    const positions = () => page.locator('article :is(h2, h3)').evaluateAll(headings =>
      headings.map(heading => heading.getBoundingClientRect().top + scrollY));
    const before = await positions();
    await page.emulateMedia({ media: 'print' });
    await expect(blocks.last()).toHaveCSS('content-visibility', 'visible');
    await page.emulateMedia({ media: 'screen' });
    await blocks.evaluateAll(nodes => nodes.forEach(code => { code.style.contentVisibility = 'visible'; }));
    await settle(page);
    const after = await positions();
    expect(after.length).toEqual(before.length);
    expect(Math.max(...after.map((y, i) => Math.abs(y - before[i])))).toBeLessThanOrEqual(1);
  });
}
