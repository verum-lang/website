import { expect, test } from '@playwright/test';

const labels = { en: 'Copy code', ru: 'Скопировать код', uk: 'Скопіювати код', de: 'Code kopieren',
  es: 'Copiar código', fr: 'Copier le code', ja: 'コードをコピー', zh: '复制代码' };

async function inspect(pre) {
  return pre.evaluate(async box => {
    const code = box.querySelector(':scope > code');
    const button = box.querySelector('.lumen-code-copy button');
    const errors = [];
    const range = document.createRange();
    await document.fonts.ready;
    for (const edge of [0, box.scrollWidth]) {
      box.scrollTo({ left: edge, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      const bounds = box.getBoundingClientRect();
      const target = button.getBoundingClientRect();
      const walk = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!node.data.trim()) continue;
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (Math.max(r.left, target.left, bounds.left) < Math.min(r.right, target.right, bounds.right) &&
              Math.max(r.top, target.top) < Math.min(r.bottom, target.bottom))
            errors.push(node.data.slice(0, 45));
        }
      }
    }
    box.scrollTo({ left: 0, behavior: 'instant' });
    return errors;
  });
}

for (const [locale, label] of Object.entries(labels)) {
  for (const width of [320, 1440]) {
    test('Copy visible source without covering text ' + locale + ' ' + width, async ({ page }) => {
      await page.setViewportSize({width, height: 860});
      await page.addInitScript(() => {
        window.copied = [];
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async value => window.copied.push(value) },
        });
      });
      const root = locale === 'en' ? '/' : '/' + locale + '/';
      for (const url of [root, root + 'docs/getting-started/script-mode/']) {
        await page.goto(url);
        const blocks = page.locator('pre.lumen-code-block[data-code]');
        const total = await blocks.count();
        if (url === root) expect(total).toBe(3);
        else expect(total).toBeGreaterThan(0);
        await expect(blocks.getByRole('button', { name: label, exact: true })).toHaveCount(total);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        for (const pre of await blocks.all()) {
          expect(await inspect(pre), url).toEqual([]);
        }
        const expected = [];
        for (const pre of (await blocks.all()).slice(0, url === root ? total : 1)) {
          const button = pre.getByRole('button', { name: label, exact: true });
          await pre.focus();
          await page.keyboard.press('Tab');
          await expect(button).toBeFocused();
          await page.keyboard.press('Shift+Tab');
          await expect(pre).toBeFocused();
          await page.keyboard.press('Tab');
          await expect(button).toBeFocused();
          expected.push(await pre.getAttribute('data-code'));
          await page.keyboard.press('Enter');
          await expect(pre.locator('.lumen-code-copy')).toHaveAttribute('data-state', 'success');
          expect(await page.evaluate(() => window.copied)).toEqual(expected);
        }
      }
    });
  }
}
