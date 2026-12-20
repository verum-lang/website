import { expect, test } from '@playwright/test';

// A failed chunk used to leave one exact title in English and an empty
// result in Japanese. Neither the first hit nor the count alone is enough.
const locales = {
  en: { prefix: '', name: 'Search documentation', unavailable: 'Search unavailable', empty: 'No results' },
  ja: { prefix: '/ja', name: 'ドキュメントを検索', unavailable: '検索できません', empty: '一致する結果はありません' },
};
const missing = '"zzverumnosuchdocumentationqzx"';

async function openSearch(page, locale, worker) {
  const { prefix, name, empty } = locales[locale];
  await page.goto(prefix + '/search/');
  await page.locator('[data-open-search]').click();
  const dialog = page.getByRole('dialog', { name, exact: true });
  const box = dialog.getByRole('searchbox');
  await expect(box).toBeFocused();
  return async query => {
    await box.fill(query);
    await expect(dialog.locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false');
    const usedWorker = page.workers().some(w => new URL(w.url()).pathname.endsWith('/pagefind-worker.js'));
    expect(usedWorker).toBe(worker);
    return {
      paths: await dialog.locator('.lumen-search-result-link').evaluateAll(
        links => links.map(link => link.pathname.replace(/\/$/, '')),
      ),
      status: await dialog.getByRole('status').innerText(),
      alert: await dialog.getByRole('alert').isVisible(),
      empty: await dialog.getByText(empty, { exact: false }).isVisible(),
    };
  };
}

for (const worker of [true, false]) {
  for (const [locale, { prefix, unavailable }] of Object.entries(locales)) {
    test.describe('Pagefind ' + (worker ? 'worker ' : 'inline ') + locale, () => {
      test.beforeEach(async ({ page }) => {
        if (!worker) {
          await page.addInitScript(() => {
            Object.defineProperty(window, 'Worker', { value: undefined });
          });
        }
      });

      // Initialization failures must allow subsequent queries. Include
      // the language-independent entry and any shared WebAssembly fallback.
      const files = {
        entry: /^\/pagefind\/pagefind-entry\.json$/,
        wasm: /^\/pagefind\/wasm\.[\w-]+\.pagefind$/,
        pf_meta: new RegExp('^/pagefind/pagefind\\.' + locale + '_[\\w-]+\\.pf_meta$'),
        pf_index: new RegExp('^/pagefind/index/' + locale + '_[\\w-]+\\.pf_index$'),
        pf_filter: new RegExp('^/pagefind/filter/' + locale + '_[\\w-]+\\.pf_filter$'),
        pf_fragment: new RegExp('^/pagefind/fragment/' + locale + '_[\\w-]+\\.pf_fragment$'),
      };
      for (const [part, pattern] of Object.entries(files)) {
        for (const temporary of [true, false]) {
          const scenario = temporary ? 'retries a single 503 on ' : 'reports repeated 503s and recovers on ';
          test(scenario + part, async ({ page }) => {
            // Compare the complete set of successful fragment requests. A retry
            // must not download already available sibling fragments again.
            const fragments = [];
            page.context().on('response', response => {
              const path = new URL(response.url()).pathname;
              if (response.ok() && path.endsWith('.pf_fragment')) fragments.push(path);
            });
            const control = await openSearch(page, locale, worker);
            const healthy = await control('CBGR');
            expect(healthy).toMatchObject({ alert: false, empty: false });
            expect(healthy.paths.slice(0, 3)).toContain(prefix + '/docs/language/cbgr');
            expect(healthy.paths.length).toBeGreaterThan(1);
            const baseline = fragments.splice(0).sort();
            expect(baseline.length).toBeGreaterThan(1);
            expect(new Set(baseline).size).toBe(baseline.length);

            // A new document starts a fresh search engine. Intercept just one
            // real file and keep the same dialog throughout the recovery.
            let blocked = true;
            let attempts = 0;
            let target;
            await page.context().route(url => pattern.test(url.pathname), route => {
              const path = new URL(route.request().url()).pathname;
              target ??= path;
              if (path !== target) return route.continue();
              attempts++;
              if (blocked && (!temporary || attempts === 1)) {
                return route.fulfill({ status: 503, headers: { 'Retry-After': '0' }, body: 'Service unavailable' });
              }
              return route.continue();
            });
            const search = await openSearch(page, locale, worker);
            const result = await search('CBGR');
            expect(target, 'the test intercepted the requested resource').toBeDefined();
            expect.soft(attempts, 'exactly one bounded retry of the failed file').toBe(2);
            if (temporary) {
              expect(result).toEqual(healthy);
            } else {
              expect.soft(result).toEqual({ status: unavailable, alert: true, empty: false, paths: [] });
              blocked = false;
              const noHits = await search(missing);
              expect(noHits).toMatchObject({ alert: false, empty: true, paths: [] });
              expect(noHits.status).toContain('0');
              expect(await search('CBGR')).toEqual(healthy);
              expect(attempts, 'one fresh request after recovery').toBe(3);
            }
            expect(fragments.sort()).toEqual(baseline);
          });
        }
      }
    });
  }
}
