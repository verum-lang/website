import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { parseSafeFrontmatter } from '@omnitron-dev/lumen-ast';

// A common locale prefix does not affect order. The final slash does
// when one slug is a prefix of another, e.g. proof/ and proof-api/.
function byPublication(a, b) {
  const left = a.slug + '/';
  const right = b.slug + '/';
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) ||
    (left < right ? -1 : left > right ? 1 : 0);
}

test('same-day posts use the complete public URL to break ties', () => {
  const posts = ['proof', 'proof2', 'proof-api'].map(slug => ({ slug, publishedAt: '2026-04-17' }));
  expect(posts.sort(byPublication).map(post => post.slug)).toEqual(['proof-api', 'proof', 'proof2']);
});

const directory = new URL('../pages/blog/', import.meta.url);
const postsByDate = readdirSync(directory).filter(name => name.endsWith('.md')).map(name => {
  const { slug, publishedAt, cover } = parseSafeFrontmatter(readFileSync(new URL(name, directory), 'utf8')).frontmatter;
  return { slug: slug.slice('/blog/'.length), publishedAt, cover };
}).sort(byPublication);
const languages = ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'];

async function checkArticle(page, lang, route) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.status(), route).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  const article = page.locator('#main-content');
  await expect(article.locator('h1')).toHaveCount(1);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  // A hard character cutoff used to truncate several teasers mid-word.
  expect(description, route).toMatch(/[.!?。！？]$/u);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description);
  const links = await article.locator(':is(.lumen-doc, .lumen-article-feed) a[href^="/"]').evaluateAll((nodes) =>
    nodes.map((a) => new URL(a.href).pathname));
  const root = lang === 'en' ? '/' : '/' + lang + '/';
  for (const link of links) {
    if (lang === 'en') expect(link).not.toMatch(/^\/(?:ru|uk|es|fr|de|ja|zh)\//);
    else expect(link, route).toMatch(new RegExp('^' + root));
  }
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    expect(overflow, route + ' at ' + width).toBeLessThanOrEqual(1);
  }
  return { article, description, links };
}

for (const lang of languages) {
  test('Newest articles, covers, mirrors and return links in ' + lang, async ({ page }) => {
    const base = (lang === 'en' ? '' : '/' + lang) + '/blog/';
    const index = await checkArticle(page, lang, base);
    const entries = await index.article.locator('h2 > a').evaluateAll((nodes) =>
      nodes.map((a) => ({ path: new URL(a.href).pathname, title: a.textContent.trim(), id: a.parentElement.id })));
    const series = ['ai-agents-tests-and-proofs', 'architecture-as-types', 'verum-examined']
      .map(slug => base + slug + '/');
    const paths = postsByDate.map(({ slug }) => base + slug + '/');
    expect(paths.length).toBeGreaterThan(1);
    expect(entries.map((entry) => entry.path)).toEqual(paths);
    const cards = index.article.locator('li > article');
    await expect(cards).toHaveCount(paths.length);
    await expect(cards.first()).toHaveAttribute('data-featured', 'true');
    await expect(index.article.locator('article[data-featured="true"]')).toHaveCount(1);
    expect(await cards.locator('time').evaluateAll(nodes => nodes.map(n => n.dateTime)))
      .toEqual(postsByDate.map(p => p.publishedAt));
    // A featured grid item spanning every column must not keep empty
    // columns alive when there are only one or two regular articles.
    const [lead, ...rest] = await cards.evaluateAll(nodes => nodes.map(node => {
      const { top, left, right } = node.getBoundingClientRect();
      return { top, left, right };
    }));
    const firstRow = rest.filter(card => Math.abs(card.top - rest[0].top) < 1);
    expect(Math.abs(firstRow[0].left - lead.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(firstRow.at(-1).right - lead.right)).toBeLessThanOrEqual(1);
    // A file on the CDN is insufficient. Each declared cover must be
    // attached to its own visible article in the right reading order.
    for (const [i, post] of postsByDate.entries()) {
      const local = lang === 'en' ? post.cover : parseSafeFrontmatter(readFileSync(
        new URL('../' + lang + '/blog/' + post.slug + '.md', directory), 'utf8'
      )).frontmatter.cover ?? post.cover;
      const image = cards.nth(i).locator('img');
      await expect(image).toHaveCount(local ? 1 : 0);
      if (!local) continue;
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute('src', local.src);
      await expect(image).toHaveAttribute('alt', local.alt ?? '');
      await expect(image).toHaveAttribute('loading', i === 0 ? 'eager' : 'lazy');
    }
    const covers = cards.locator('img');
    expect(await covers.count()).toBeGreaterThan(0);
    for (const cover of await covers.all()) {
      await cover.scrollIntoViewIfNeeded();
      expect(await cover.evaluate(async img => {
        await img.decode();
        return img.hasAttribute('alt') && img.naturalWidth === Number(img.getAttribute('width')) &&
          img.naturalHeight === Number(img.getAttribute('height'));
      })).toBe(true);
    }
    const md = await page.request.get(base.slice(0, -1) + '.md');
    expect(md.ok()).toBe(true);
    const mirror = await md.text();
    let last = -1;
    for (const path of paths) {
      const at = mirror.indexOf(path);
      expect(at, 'Markdown index link for ' + path).toBeGreaterThan(last);
      last = at;
    }
    const descriptions = new Set([index.description]);
    for (const [i, post] of entries.entries()) {
      const { article, description, links } = await checkArticle(page, lang, post.path);
      const h1 = article.locator('h1');
      await expect(h1).toHaveText(post.title);
      await expect(article.locator('.lumen-doc > p').first()).toContainText(postsByDate[i].publishedAt);
      await expect(h1).toHaveAttribute('id', post.id);
      expect(links).toContain(base);
      // Standalone articles need a path back to the index. The original
      // three-part series also has direct links between its installments.
      if (series.includes(post.path)) {
        expect(links.some((link) => link !== post.path && series.includes(link))).toBe(true);
      }
      descriptions.add(description);
    }
    expect(descriptions.size).toBe(entries.length + 1);
  });
}

test.describe('Static blog navigation', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 840 } });

  test('cover and title share one native link before scripts load', async ({ page }) => {
    await page.goto('/blog/');
    const story = page.locator('#main-content article:has(.lumen-article-cover)').first();
    const link = story.locator('h2 > a');
    await expect(story.locator('a')).toHaveCount(1);
    const href = await link.getAttribute('href');
    expect(href).toMatch(/^\/blog\/.+\/$/);
    const cover = story.locator('img');
    await cover.scrollIntoViewIfNeeded();
    const box = await cover.boundingBox();
    expect(box).not.toBeNull();
    await Promise.all([
      page.waitForURL(href),
      page.mouse.click(box.x + box.width / 2, box.y + box.height / 2),
    ]);
    await expect(page.locator('#main-content h1')).toBeVisible();
  });
});
