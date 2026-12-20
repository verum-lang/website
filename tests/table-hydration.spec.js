import { test, expect } from '@playwright/test';

function readPosition(container) {
  return container.evaluate(el => ({
    left: el.scrollLeft,
    documentY: window.scrollY,
    focused: document.activeElement === el,
    focusVisible: el.matches(':focus-visible'),
  }));
}

for (const [width, height] of [[320, 610], [390, 750]]) {
  for (const moveOn of [false, true]) {
    const action = moveOn ? 'after tabbing away' : 'with keyboard focus';
    test(`CBGR table retains horizontal scroll ${action} during startup at ${width}px`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height });
      const client = Promise.withResolvers();
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL).origin) return route.abort();
        if (url.pathname.endsWith('.js')) await client.promise;
        await route.continue();
      });

      const name = 'Three-tier references (CBGR)';
      const tab = page.getByRole('tab', { name });
      const container = page.getByRole('tabpanel', { name }).locator('[tabindex="0"]');
      const next = page.locator('.start-paths a').first();
      let before;
      try {
        await page.goto('/', { waitUntil: 'commit' });
        await expect(tab).toBeDisabled();
        await expect(container).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        // Reach the server-rendered scroll region through ordinary keyboard navigation.
        await next.focus();
        await page.keyboard.press('Shift+Tab');
        await expect(container).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect.poll(() => container.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);

        // Use the actual column width, including the browser's loaded fonts.
        const edge = await container.evaluate(el => {
          el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
          return el.scrollWidth - el.clientWidth;
        });
        expect(edge).toBeGreaterThan(0);
        if (moveOn) {
          await page.keyboard.press('Tab');
          await expect(next).toBeFocused();
          // Bring the lazy island into view without changing keyboard focus.
          await container.scrollIntoViewIfNeeded();
        }
        await expect(container).toBeInViewport();
        before = await readPosition(container);
        expect(before).toMatchObject({ left: edge, focused: !moveOn, focusVisible: !moveOn });
      } finally {
        client.resolve();
      }

      // This tab belongs to the same lazy island. The header can be ready much earlier.
      await expect(tab).toBeEnabled();
      expect(await readPosition(container)).toEqual(before);
      if (moveOn) {
        await expect(next).toBeFocused();
      } else {
        await page.keyboard.press('ArrowLeft');
        await expect.poll(() => container.evaluate(el => el.scrollLeft)).toBeLessThan(before.left);
        await page.keyboard.press('Tab');
        await expect(next).toBeFocused();
      }
    });
  }
}
