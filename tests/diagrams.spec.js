import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseSafeFrontmatter } from '@omnitron-dev/lumen-ast';
import { expect, test } from '@playwright/test';
import { SUPPORTED_LOCALES } from '../src/site/i18n.ts';

// Count diagrams in the sources, independently of the islands that survived SSR.
function diagramPages(locale) {
  const root = join(import.meta.dirname, '..', 'docs');
  const pages = [];
  for (const name of readdirSync(root, { recursive: true })) {
    if (!name.endsWith('.md')) continue;
    const path = name.replaceAll('\\', '/');
    const language = path.split('/')[0];
    if ((SUPPORTED_LOCALES.includes(language) ? language : 'en') !== locale) continue;
    const source = readFileSync(join(root, name), 'utf8');
    const count = source.match(/^ *```mermaid\s*$/gm)?.length;
    if (!count) continue;
    const { frontmatter } = parseSafeFrontmatter(source, name);
    const slug = frontmatter.slug ?? '/docs/' + path.slice(0, -3);
    pages.push({ path: slug.replace(/\/?$/, '/'), count });
  }
  return pages;
}

function inspectDiagrams() {
  const issues = [];
  const figures = document.querySelectorAll('.lumen-diagram-mermaid');
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('document overflow');
  for (const [index, figure] of figures.entries()) {
    const host = figure.querySelector('.lumen-diagram-content');
    const svg = host?.querySelector(':scope > svg');
    const fail = issue => issues.push([index + 1, issue]);
    if (!svg) {
      fail(figure.querySelector('[role=alert]')?.textContent ?? 'missing diagram');
      continue;
    }
    const { width, height } = svg.viewBox.baseVal;
    const box = host.getBoundingClientRect();
    host.scrollLeft = 0;
    const media = svg.getBoundingClientRect();
    const available = host.clientWidth;
    const left = media.left - box.left - host.clientLeft;
    if (!(width > 0 && height > 0 && available > 0)) fail('empty viewport');
    if (media.width > width + 1 || media.width < 0.75 * width - 1) fail('unexpected scale');
    if (Math.abs(media.height - media.width * height / width) > 1) fail('distorted diagram');
    if (Math.abs(left - Math.max(0, (available - media.width) / 2)) > 1) fail('off center or missing start');
    if (media.width > available + 1) {
      if (host.tabIndex < 0 || !['auto', 'scroll'].includes(getComputedStyle(host).overflowX)) fail('cannot pan');
      host.scrollLeft = host.scrollWidth;
      if (svg.getBoundingClientRect().right > box.right + 1) fail('missing end');
      host.scrollLeft = 0;
    }
    const label = host.getAttribute('aria-label');
    const source = figure.querySelector('details summary')?.textContent;
    if (!label || !source || (document.documentElement.lang !== 'en' &&
        (label === 'Diagram' || source === 'Diagram source'))) fail('untranslated controls');
  }
  return issues;
}

test.use({ reducedMotion: 'reduce' });
for (const locale of SUPPORTED_LOCALES) {
  test('render every documentation diagram in ' + locale, async ({ page }) => {
    const pages = diagramPages(locale);
    expect(pages.length).toBeGreaterThan(0);
    test.setTimeout(15000 + 5000 * pages.length);
    for (const { path, count } of pages) {
      await test.step(path, async () => {
        await page.setViewportSize({ width: 1440, height: 900 });
        const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
        expect(response.ok()).toBe(true);
        const figures = page.locator('figure.lumen-diagram-mermaid');
        await expect(figures).toHaveCount(count);
        await page.evaluate(() => document.fonts.ready);
        for (const figure of await figures.all()) {
          await figure.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await expect(figure.locator('.lumen-diagram-content > svg, [role=alert]')).toHaveCount(1);
        }
        // A syntactically valid SVG can still lose generic arguments to the HTML parser.
        const labels = page.locator('.lumen-diagram-content');
        if (path.endsWith('/term/concepts/event-loop/')) {
          await expect(labels.first()).toContainText('channel<Msg>');
          await expect(labels.first()).toContainText('Maybe<Msg>');
          await expect(labels.last()).toContainText('AppFuture<Msg>');
        }
        if (path.endsWith('/term/concepts/layout-system/')) await expect(labels).toContainText('List<Rect>');
        for (const width of [1440, 320]) {
          if (width !== 1440) await page.setViewportSize({ width, height: 900 });
          expect.soft(await page.evaluate(inspectDiagrams), path + ' @ ' + width).toEqual([]);
        }
      });
    }
  });
}
