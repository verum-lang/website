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

for (const [language, passage] of Object.entries(passages)) {
  test('mobile full-text search finds and opens a passage in ' + language, async ({ page }) => {
    const prefix = language === 'en' ? '' : '/' + language;
    const slug = '/getting-started/first-hour';
    const article = prefix + '/docs' + slug + '/';
    const source = new URL('../docs' + prefix + slug + '.md', import.meta.url);
    expect(readFileSync(source, 'utf8'), 'Select a current passage from ' + source.pathname).toContain(passage);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(prefix + '/docs/intro/');
    await page.locator('[data-open-search]').first().click();
    const dialog = page.getByRole('dialog');
    const box = dialog.getByRole('searchbox');
    const ready = dialog.locator('[aria-busy="false"] .lumen-search-result-link');
    for (const query of [passage, '"' + passage + '"']) {
      await box.fill(query);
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
