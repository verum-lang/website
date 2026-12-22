import { expect, test } from '@playwright/test';

const series = ['verum-examined', 'architecture-as-types', 'ai-agents-tests-and-proofs'];
const languages = ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'];

async function checkArticle(page, lang, route) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.status(), route).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  const article = page.locator('#main-content article');
  await expect(article.locator('h1')).toHaveCount(1);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  // A hard character cutoff used to truncate several teasers mid-word.
  expect(description, route).toMatch(/[.!?。！？]$/u);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description);
  const links = await article.locator('a[href^="/"]').evaluateAll((nodes) =>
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
  test('Blog reading order, descriptions and return links in ' + lang, async ({ page }) => {
    const base = (lang === 'en' ? '' : '/' + lang) + '/blog/';
    const index = await checkArticle(page, lang, base);
    const entries = await index.article.locator('h2 > a').evaluateAll((nodes) =>
      nodes.map((a) => ({ path: new URL(a.href).pathname, title: a.textContent.trim(), id: a.parentElement.id })));
    const paths = series.map((slug) => base + slug + '/');
    const posts = entries.filter((entry) => paths.includes(entry.path));
    expect(posts.map((entry) => entry.path)).toEqual(paths);
    const descriptions = new Set([index.description]);
    for (const post of posts) {
      const { article, description, links } = await checkArticle(page, lang, post.path);
      const h1 = article.locator('h1');
      await expect(h1).toHaveText(post.title);
      await expect(h1).toHaveAttribute('id', post.id);
      expect(links).toContain(base);
      expect(links.some((link) => link !== post.path && paths.includes(link))).toBe(true);
      descriptions.add(description);
    }
    expect(descriptions.size).toBe(posts.length + 1);
  });
}
