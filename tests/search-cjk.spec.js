import { expect, test } from '@playwright/test';
import { globSync, readFileSync } from 'node:fs';
import { parseSafeFrontmatter } from '@omnitron-dev/lumen-ast';

const cases = [
  ['ja', 'language/comprehensions', '種類の内包表記', '内包表記の種類'],
  ['ja', 'architecture/incremental-compilation', '異なるコンパイルステージごとに複数のキャッシュ', '異なるコンパイルステージのキャッシュ'],
  ['ja', 'tooling/lsp', '主要なエディタから接続', '主要なエディタ接続'],
  ['zh', 'architecture/runtime-tiers', '三个相互独立的维度决定了一个', '三个独立的维度决定了一个'],
  ['zh', 'architecture/trusted-kernel', '将证明构造与证明检查分离开来', '将证明检查与证明构造分离开来'],
];

// Each passage is unique but its individual words occur in many articles.
// The search dialog should find the source even when it ranks below the
// first page of unquoted word matches.
const passages = [
  ['zh', 'getting-started/installation', '格式化工具与测试运行器'],
  ['zh', 'getting-started/first-hour', 'Verum 工具链运行'],
  ['ja', 'getting-started/first-hour', 'Verum ツールチェーンで実行'],
  ['ja', 'guides/testing-best-practices', 'すべてのコード例がコンパイルでき'],
];

// Pagefind used to split these differently at query time and index time.
// Neither phrase had an exact result, even though both occur verbatim.
const japanesePhrases = [
  ['architecture-types/red-team', 'フィールドインジェクション'],
  ['architecture-types/ats-v2-direction', 'を省略した場合はこのサーフェスを制約せず'],
];
const japaneseTable = /^\/pagefind\/lumen-segments\.ja\.[a-f0-9]{16}\.json$/;

const sharedPassages = [
  ['ja', 'を指定してください'],
  ['ja', '証明のエクスポート'],
  ['zh', '中的所有指南与参考页面'],
];
const resultLimit = 14;

// Read the source bodies independently of Pagefind. Include category pages
// and allow any 14 matching URLs when more pages contain the same phrase.
function literalPaths(locale, phrase) {
  const root = new URL('../', import.meta.url);
  const matches = new Set();
  for (const file of globSync(`{docs,pages}/${locale}/**/*.md`, { cwd: root })) {
    const source = readFileSync(new URL(file, root), 'utf8');
    if (!source.includes(phrase)) continue;
    const { frontmatter, content } = parseSafeFrontmatter(source, file);
    if (content.includes(phrase)) matches.add(frontmatter.slug.replace(/\/?$/, '/'));
  }
  return matches;
}

function observeFragments(page) {
  const fragments = [];
  page.context().on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.ok() && path.endsWith('.pf_fragment')) fragments.push(path);
  });
  return fragments;
}

function expectBoundedResults(locale, paths, fragments) {
  expect(paths.length).toBeGreaterThan(1);
  expect(paths.length).toBeLessThanOrEqual(resultLimit);
  expect(paths.every(path => path.startsWith('/' + locale + '/'))).toBe(true);
  expect(new Set(paths).size).toBe(paths.length);
  expect(fragments.length).toBeGreaterThan(0);
  expect(fragments.length).toBeLessThanOrEqual(resultLimit);
  expect(new Set(fragments).size).toBe(fragments.length);
  expect(fragments.every(path => path.startsWith('/pagefind/fragment/' + locale + '_'))).toBe(true);
}

async function openSearch(page, locale, worker) {
  const tables = [];
  page.context().on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/pagefind/lumen-segments.')) tables.push(path);
  });
  await page.goto('/' + locale + '/search/');
  await page.locator('[data-open-search]').click();
  const dialog = page.getByRole('dialog');
  const box = dialog.getByRole('searchbox');
  const links = dialog.locator('.lumen-search-result-link');
  async function submit(text) {
    await box.fill(text);
    await expect(dialog.locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false');
    expect(page.workers().some(w => new URL(w.url()).pathname.endsWith('/pagefind-worker.js'))).toBe(worker);
  }
  async function search(text) {
    await submit(text);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    return links.evaluateAll(items => items.map(link => link.pathname));
  }
  return { dialog, links, search, submit, tables };
}

for (const worker of [true, false]) {
  test.describe(worker ? 'CJK phrases in worker' : 'CJK phrases inline', () => {
    test.beforeEach(async ({ page }) => {
      if (!worker) {
        await page.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }));
      }
    });

    test('Japanese phrases share one lazily loaded segmentation table', async ({ page }) => {
      const { search, tables } = await openSearch(page, 'ja', worker);
      expect(tables).toEqual([]);
      for (const [slug, phrase] of japanesePhrases) {
        const file = new URL('../docs/ja/' + slug + '.md', import.meta.url);
        expect(readFileSync(file, 'utf8')).toContain(phrase);
        expect(await search('"' + phrase + '"')).toEqual(['/ja/docs/' + slug + '/']);
        expect(tables).toEqual([expect.stringMatching(japaneseTable)]);
      }
    });

    test('Japanese segmentation errors do not cache a false zero in the dialog', async ({ page }) => {
      let blocked = true;
      await page.context().route(url => japaneseTable.test(url.pathname), route => blocked
        ? route.fulfill({ status: 503, headers: { 'Retry-After': '0' }, body: 'Service unavailable' })
        : route.continue());
      const { dialog, links, search, submit, tables } = await openSearch(page, 'ja', worker);
      const [slug, phrase] = japanesePhrases[0];
      const query = '"' + phrase + '"';
      await submit(query);
      await expect(dialog.getByRole('status')).toHaveText('検索できません');
      await expect(dialog.getByRole('alert')).toBeVisible();
      await expect(dialog).not.toContainText('一致する結果はありません');
      await expect(links).toHaveCount(0);
      expect(tables[0]).toMatch(japaneseTable);
      expect(tables).toEqual([tables[0], tables[0]]);

      // An ASCII query needs no table. Retry the original phrase without
      // closing the dialog or discarding its in-memory result cache.
      blocked = false;
      expect(await search('"zzverumnosuchdocumentationqzx"')).toEqual([]);
      await expect(dialog).toContainText('一致する結果はありません');
      expect(tables).toHaveLength(2);
      expect(await search(query)).toEqual(['/ja/docs/' + slug + '/']);
      expect(tables).toEqual([tables[0], tables[0], tables[0]]);
    });

    for (const [locale, phrase] of sharedPassages) {
      test(locale + ' retains secondary literal matches for ' + phrase, async ({ page }) => {
        const expected = literalPaths(locale, phrase);
        expect(expected.size, 'Choose a passage shared by multiple pages').toBeGreaterThan(1);
        const fragments = observeFragments(page);
        const { links, search } = await openSearch(page, locale, worker);
        const paths = await search(phrase);
        expectBoundedResults(locale, paths, fragments);
        const matches = paths.filter(path => expected.has(path));
        expect(matches[0]).toBe(paths[0]);
        expect(matches).toHaveLength(Math.min(resultLimit, expected.size));

        // Exercise a secondary hit after scrolling beyond the first result.
        const target = matches.at(-1);
        const { origin } = new URL(page.url());
        await links.nth(paths.indexOf(target)).click();
        await expect(page).toHaveURL(url => url.origin === origin && url.pathname === target);
        await expect(page.locator('article').first()).toContainText(phrase);
      });
    }

    for (const [locale, slug, passage] of passages) {
      test(locale + ' promotes an unquoted passage in ' + slug, async ({ page }) => {
        const file = new URL('../docs/' + locale + '/' + slug + '.md', import.meta.url);
        expect(readFileSync(file, 'utf8')).toContain(passage);
        const fragments = observeFragments(page);
        const { links, search } = await openSearch(page, locale, worker);
        const paths = await search(passage);
        // Keep other word matches available without fetching the whole result set.
        expect(paths[0]).toBe('/' + locale + '/docs/' + slug + '/');
        expectBoundedResults(locale, paths, fragments);
        // A native phrase lookup can return no hits for the same passage.
        // Verify that the fallback also considers distant word matches.
        fragments.length = 0;
        const quoted = await search('"' + passage + '"');
        expect(quoted).toEqual(['/' + locale + '/docs/' + slug + '/']);
        expect(fragments.length).toBeLessThanOrEqual(resultLimit);
        await links.first().click();
        await expect(page.locator('article').first()).toContainText(passage);
      });
    }

    for (const [locale, slug, passage, different] of cases) {
      test(locale + ' ' + slug + ' respects quoted text across word boundaries', async ({ page }) => {
        const source = readFileSync(new URL('../docs/' + locale + '/' + slug + '.md', import.meta.url), 'utf8');
        expect(source).toContain(passage);
        expect(source).not.toContain(different);
        const { dialog, search, tables } = await openSearch(page, locale, worker);
        const url = '/' + locale + '/docs/' + slug + '/';
        expect(await search(passage)).toContain(url);
        // Unquoted word matches cannot establish the presence of a phrase.
        expect(await search('"' + different + '"')).not.toContain(url);
        expect(await search('"' + passage + '"')).toContain(url);
        if (locale === 'zh') expect(tables).toEqual([]);
        await dialog.locator('a[href="' + url + '"]').first().click();
        await expect(page.locator('article').first()).toContainText(passage);
      });
    }
  });
}
