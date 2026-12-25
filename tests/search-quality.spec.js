import { readFileSync } from 'node:fs';
import { parseSafeFrontmatter } from '@omnitron-dev/lumen-ast';
import { expect, test } from '@playwright/test';

const locales = ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh', 'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id'];
const titleSlugs = [
  'getting-started/installation',
  'language/memory-model', 'language/types', 'language/dependent-types', 'language/generics',
  'language/modules', 'language/protocols', 'language/iterators', 'language/context-system',
  'language/async-concurrency', 'language/error-handling', 'language/functions',
  'architecture/compilation-pipeline', 'architecture/verification-pipeline',
  'architecture/trusted-kernel', 'architecture/module-system',
  'architecture/incremental-compilation', 'architecture/runtime-tiers',
  'tooling/cog-packages',
];

// Expected titles come from the sources, independently of the generated search index.
function documentInfo(prefix, slug) {
  const file = new URL(`../docs${prefix}/${slug}.md`, import.meta.url);
  const { frontmatter, content } = parseSafeFrontmatter(readFileSync(file, 'utf8'), file.pathname);
  const heading = content.match(/^# (.+)$/m)?.[1].replace(/\s+\{#[^}]+\}$/, '');
  if (!frontmatter.title || !heading) throw new Error(`Missing title or h1 in ${file.pathname}`);
  return { title: frontmatter.title, heading, path: `${prefix}/docs/${slug}` };
}

async function openSearch(page, prefix, requests) {
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/pagefind/')) requests.push(pathname);
  });
  await page.goto(prefix + '/');
  const trigger = page.locator('[data-open-search]').first();
  await expect(trigger).toBeEnabled();
  expect(requests, 'Pagefind must stay idle until search intent').toEqual([]);
  await trigger.click();
  return page.getByRole('dialog').getByRole('searchbox');
}

// Lumen keeps the previous list inert during a search. Measure from the actual
// input event to the next usable results, including empty searches in the report.
async function search(page, input, query) {
  await input.evaluate((box) => {
    box.addEventListener('input', () => performance.mark('query'), { once: true });
  });
  await input.fill(query);
  const frame = await page.waitForFunction(() => {
    const region = document.querySelector('[role="dialog"] [aria-busy="false"]');
    if (!region) return false;
    const paths = Array.from(region.querySelectorAll('.lumen-search-result-link'), (link) => link.pathname.replace(/\/$/, ''));
    const started = performance.getEntriesByName('query', 'mark').at(-1).startTime;
    return { paths, ms: Math.round(performance.now() - started) };
  });
  return frame.jsonValue();
}

for (const locale of locales) {
  const prefix = locale === 'en' ? '' : '/' + locale;

  test(`Pagefind ranks and reuses local results in ${locale}`, async ({ page }, testInfo) => {
    const { title, path: installation } = documentInfo(prefix, 'getting-started/installation');
    const requests = [];
    const input = await openSearch(page, prefix, requests);
    const cold = await search(page, input, title);
    const cbgr = await search(page, input, 'CBGR');
    const beforeRepeat = requests.length;
    const repeat = await search(page, input, title);

    await testInfo.attach('search-latency', {
      contentType: 'application/json',
      body: JSON.stringify({ locale, firstMs: cold.ms, changedMs: cbgr.ms, repeatMs: repeat.ms }),
    });
    expect(cold.paths[0]).toBe(installation);
    expect(cbgr.paths.slice(0, 3)).toContain(prefix + '/docs/language/cbgr');
    expect(repeat.paths).toEqual(cold.paths);
    expect(requests.slice(beforeRepeat), 'An identical query should reuse the index and fragments').toEqual([]);
    const titles = requests.filter(path => path.startsWith('/pagefind/lumen-titles.'));
    const [tag] = Intl.getCanonicalLocales(locale);
    expect(titles).toEqual([expect.stringContaining('/pagefind/lumen-titles.' + tag + '.')]);
    const metadata = requests.filter((path) => path.endsWith('.pf_meta'));
    expect(metadata).toEqual([expect.stringContaining('/pagefind/pagefind.' + locale + '_')]);
    for (const path of [...cold.paths, ...cbgr.paths]) {
      const segment = path.split('/')[1];
      expect(locales.includes(segment) ? segment : 'en', path).toBe(locale);
    }

    await page.getByRole('dialog').locator('.lumen-search-result-link').first().click();
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/$/, '') === installation);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('h1')).toHaveText(title);
  });

  test(`Pagefind keeps real prefixes but rejects unrelated long tokens in ${locale}`, async ({ page }) => {
    const input = await openSearch(page, prefix, []);
    const partial = await search(page, input, 'cbg');
    expect(partial.paths.slice(0, 3)).toContain(prefix + '/docs/language/cbgr');
    for (const term of ['zzverumnosuchdocumentationqzx', 'verumzzzzxxyyqw', 'notawordetw123198273zz']) {
      const invalid = await search(page, input, term);
      expect(invalid.paths, term).toEqual([]);
      await expect(page.getByRole('dialog').getByRole('status')).toContainText('0');
      await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
    }
  });

  test(`Pagefind exact titles in ${locale}`, async ({ page }, testInfo) => {
    const input = await openSearch(page, prefix, []);
    const docs = titleSlugs.map((slug) => documentInfo(prefix, slug));
    // The reference and tutorial share the "Protocols" title in every locale.
    // Both exact hits belong ahead of body matches, in either order.
    const candidates = [...docs, documentInfo(prefix, 'tutorials/protocols')];
    const rows = [];
    async function measure(kind, query, expected, limit = expected.length) {
      const { paths, ms } = await search(page, input, query);
      const ranks = expected.map((path) => paths.indexOf(path) + 1);
      const passed = ranks.every((rank) => rank > 0 && rank <= limit);
      rows.push({ kind, query, ms, expected, ranks, limit, passed, first: paths[0] });
    }

    for (const { title } of docs) {
      const matches = candidates.filter((doc) => doc.title === title).map((doc) => doc.path);
      await measure('title', title, matches);
    }
    await measure('term', 'CBGR', [prefix + '/docs/language/cbgr'], 3);
    // Keep the same 20 queries per locale for comparisons. Also check h1 aliases
    // such as “Узагальнення” for “Узагальнення (Generics)” independently.
    const baseline = rows.slice();
    for (const { title, heading, path } of docs) {
      if (title !== heading) await measure('heading', heading, [path]);
    }
    const times = baseline.map(({ ms }) => ms).sort((a, b) => a - b);
    const count = (limit) => baseline.filter(({ ranks: [rank] }) => rank > 0 && rank <= limit).length;
    const summary = {
      locale, queries: baseline.length, first: count(1), top3: count(3), visible: count(Infinity),
      p50Ms: times[Math.ceil(times.length * 0.5) - 1], p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    };
    console.log('Search quality', JSON.stringify(summary));
    await testInfo.attach('search-quality', {
      contentType: 'application/json',
      body: JSON.stringify({ summary, rows }),
    });
    expect(rows.filter((row) => !row.passed), 'Expected localized pages missing or ranked below body hits').toEqual([]);
  });
}

test('a late Pagefind fragment cannot replace the latest query or its keyboard target', async ({ page }) => {
  const input = await openSearch(page, '', []);
  const first = page.getByRole('dialog').locator('[aria-busy="false"] .lumen-search-result-link').first();
  // Hold a real fragment until the next query wins, with no timer or canned response.
  let release;
  const hold = new Promise((resolve) => { release = resolve; });
  await page.context().route('**/*.pf_fragment', async (route) => {
    await hold;
    await route.continue();
  }, { times: 1 });
  const pending = page.waitForRequest('**/*.pf_fragment');
  await input.fill('CBGR');
  const oldRequest = await pending;
  try {
    await input.fill('Install');
    await input.fill('Installation');
    await expect(first).toHaveAttribute('href', /^\/docs\/getting-started\/installation\/?$/);
  } finally {
    release();
  }
  await (await oldRequest.response())?.finished();
  await input.press('ArrowDown');
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);
});
