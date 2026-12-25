import { expect, test } from '@playwright/test';

for (const mode of ['light', 'dark']) {
  test.describe('Static syntax highlighting in ' + mode + ' mode', () => {
    test.use({ javaScriptEnabled: false, colorScheme: mode });

    test('uses the palette of the visible background before startup', async ({ page }) => {
      await page.goto('/docs/getting-started/script-mode/');
      const block = page.locator('article pre.lumen-code-block[data-language="verum"][data-code]').first();
      await expect(block).toBeVisible();
      const palette = await block.evaluate((pre, scheme) => {
        const code = pre.querySelector('code.shiki');
        const colors = new Set();
        const mismatches = [];
        const probe = document.createElement('span');
        probe.hidden = true;
        document.body.append(probe);
        try {
          const expected = property => {
            probe.style.color = property;
            return getComputedStyle(probe).color;
          };
          const text = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
          for (let node = text.nextNode(); node; node = text.nextNode()) {
            if (!node.textContent.trim()) continue;
            const style = getComputedStyle(node.parentElement);
            const value = style.getPropertyValue('--shiki-' + scheme).trim();
            if (!value || style.color !== expected(value)) mismatches.push(style.color);
            colors.add(style.color);
          }
          return {
            colors: colors.size,
            mismatches,
            background: getComputedStyle(pre).backgroundColor,
            surface: expected('var(--verum-surface)'),
          };
        } finally {
          probe.remove();
        }
      }, mode);
      expect(palette.background).toBe(palette.surface);
      expect(palette.colors).toBeGreaterThan(1);
      expect(palette.mismatches).toEqual([]);
    });
  });
}
