import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Use real passages, not titles or aliases. A valid title index can hide a
// broken full-text index. Check the article reached via the result link too.
const passages = {
  en: 'edit and inspect your source',
  ru: 'редактирования и анализа исходного кода',
  uk: 'редагування та інспектування вихідного коду',
  es: 'editar e inspeccionar tu código fuente',
  fr: 'éditer et inspecter votre code source',
  de: 'Bearbeiten und Prüfen Ihres Quellcodes',
  ja: 'ソースの編集と検査',
  zh: '编辑并检查源码',
};

// Page navigation and the first search have separate budgets. Keep the
// request timeline on failure too, including requests made inside the worker.
async function firstSearch(page, testInfo, url, language, worker, query) {
  const requests = [];
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const sample = { language, worker, requests };
  const track = request => requests.push({ request, path: new URL(request.url()).pathname, startMs: elapsed() });
  page.context().on('request', track);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 13_000 });
    sample.domMs = elapsed();
    const trigger = page.locator('[data-open-search]').first();
    await expect(trigger).toBeEnabled();
    sample.enabledMs = elapsed();
    await trigger.click();
    const box = page.getByRole('dialog').getByRole('searchbox');
    await expect(box).toBeFocused();
    const index = () => requests.filter(r => r.path.startsWith('/pagefind/')).map(r => r.path);
    expect(index()).toEqual([]);

    await box.evaluate(field => {
      field.addEventListener('input', () => performance.mark('first-input'), { once: true });
    });
    sample.typedMs = elapsed();
    await box.fill(query);
    const result = await page.waitForFunction(() => {
      const hit = document.querySelector('[role="dialog"] [aria-busy="false"] .lumen-search-result-link');
      if (!hit) return false;
      const input = performance.getEntriesByName('first-input', 'mark')[0];
      return Math.round(performance.now() - input.startTime);
    }, null, { timeout: 5000 });
    sample.firstResultMs = await result.jsonValue();
    expect(sample.firstResultMs).toBeLessThanOrEqual(5000);
    expect(page.workers().some(w => new URL(w.url()).pathname.endsWith('/pagefind-worker.js'))).toBe(worker);
    expect(index().filter(path => path.endsWith('/pagefind-entry.json'))).toHaveLength(1);
    expect(index().filter(path => path.endsWith('.pf_meta'))).toHaveLength(1);
    return box;
  } finally {
    page.context().off('request', track);
    sample.requests = requests.map(({ request, path, startMs }) => {
      const { responseStart, responseEnd } = request.timing();
      return { path, startMs, responseStart, responseEnd };
    });
    await testInfo.attach('search-startup', { contentType: 'application/json', body: JSON.stringify(sample) });
  }
}

for (const [language, passage] of Object.entries(passages)) {
  for (const worker of [true, false]) {
    const mode = worker ? 'worker' : 'inline';
    test('mobile full-text search finds and opens a passage in ' + language + ' (' + mode + ')', async ({ page }, testInfo) => {
      if (!worker) {
        await page.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }));
      }
      const prefix = language === 'en' ? '' : '/' + language;
      const slug = '/getting-started/first-hour';
      const article = prefix + '/docs' + slug + '/';
      const source = new URL('../docs' + prefix + slug + '.md', import.meta.url);
      expect(readFileSync(source, 'utf8'), 'Select a current passage from ' + source.pathname).toContain(passage);

      await page.setViewportSize({ width: 390, height: 844 });
      const box = await firstSearch(page, testInfo, prefix + '/docs/intro/', language, worker, passage);
      const ready = page.getByRole('dialog').locator('[aria-busy="false"] .lumen-search-result-link');
      for (const query of [passage, '"' + passage + '"']) {
        if (query !== passage) await box.fill(query);
        await expect(ready.first()).toBeVisible();
        const paths = await ready.evaluateAll(links => links.map(link => link.pathname));
        expect(paths, query).toContain(article);
        for (const path of paths) {
          const segment = path.split('/')[1];
          expect(Object.hasOwn(passages, segment) ? segment : 'en', path).toBe(language);
        }
      }
      await expect(ready.first()).toHaveAttribute('href', article);
      await ready.first().click();
      await expect(page).toHaveURL(url => url.pathname === article);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('article').first()).toContainText(passage);
    });
  }
}
