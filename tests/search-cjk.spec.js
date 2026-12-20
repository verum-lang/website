import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const cases = [
  ['ja', 'language/comprehensions', '種類の内包表記', '内包表記の種類'],
  ['ja', 'architecture/incremental-compilation', '異なるコンパイルステージごとに複数のキャッシュ', '異なるコンパイルステージのキャッシュ'],
  ['ja', 'tooling/lsp', '主要なエディタから接続', '主要なエディタ接続'],
  ['zh', 'architecture/runtime-tiers', '三个相互独立的维度决定了一个', '三个独立的维度决定了一个'],
  ['zh', 'architecture/trusted-kernel', '将证明构造与证明检查分离开来', '将证明检查与证明构造分离开来'],
];

for (const worker of [true, false]) {
  test.describe(worker ? 'CJK phrases in worker' : 'CJK phrases inline', () => {
    for (const [locale, slug, passage, different] of cases) {
      test(locale + ' ' + slug + ' respects quoted text across word boundaries', async ({ page }) => {
        if (!worker) {
          await page.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }));
        }
        const source = readFileSync(new URL('../docs/' + locale + '/' + slug + '.md', import.meta.url), 'utf8');
        expect(source).toContain(passage);
        expect(source).not.toContain(different);
        await page.goto('/' + locale + '/search/');
        await page.locator('[data-open-search]').click();
        const dialog = page.getByRole('dialog');
        const box = dialog.getByRole('searchbox');
        async function search(text) {
          await box.fill(text);
          await expect(dialog.locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false');
          await expect(dialog.getByRole('alert')).toHaveCount(0);
          return dialog.locator('.lumen-search-result-link').evaluateAll(links => links.map(link => link.pathname));
        }
        const url = '/' + locale + '/docs/' + slug + '/';
        expect(await search(passage)).toContain(url);
        expect(page.workers().some(w => new URL(w.url()).pathname.endsWith('/pagefind-worker.js'))).toBe(worker);
        // Unquoted word matches cannot establish the presence of a phrase.
        expect(await search('"' + different + '"')).not.toContain(url);
        expect(await search('"' + passage + '"')).toContain(url);
        await dialog.locator('a[href="' + url + '"]').first().click();
        await expect(page.locator('article').first()).toContainText(passage);
      });
    }
  });
}
