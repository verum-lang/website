import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

for (const width of [1440, 320]) {
  test('execution cards align and remain clickable to the bottom at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/ru/');
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('.topology-branches .topology-node');
    await expect(cards).toHaveCount(3);

    // Keep the uneven row reproducible even when the current translation is short.
    if (width === 1440) {
      await cards.last().locator('.topology-description').evaluate(node => {
        node.textContent = Array(5).fill(node.textContent).join(' ');
      });
    }

    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height - 5;
      await page.mouse.move(x, y);
      const link = card.getByRole('link');
      const hit = await link.evaluate((a, { x, y }) =>
        a.matches(':hover') && a.contains(document.elementFromPoint(x, y)), { x, y });
      expect.soft(hit, await link.getAttribute('href')).toBe(true);
    }

    // The first line starts at the same edge across a row or down a stack.
    const tags = cards.locator('small');
    await expect(tags).toHaveCount(3);
    const starts = await tags.evaluateAll((nodes, edge) =>
      nodes.map(node => node.getBoundingClientRect()[edge]), width === 320 ? 'left' : 'top');
    expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(1);
  });
}
for (const locale of ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh', 'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id']) {
  test('home cards keep one shape and align translated content in ' + locale, async ({ page }) => {
    await page.goto(locale === 'en' ? '/' : '/' + locale + '/');
    await page.evaluate(() => document.fonts.ready);
    const tools = page.locator('.system-tools > a');
    await expect(tools).toHaveCount(2);
    for (const width of [1440, 660, 421, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const problems = await page.evaluate(() => {
        const errors = [];
        const rect = node => node.getBoundingClientRect();
        for (const [selector, fields] of [
          ['.topology-branches .topology-node', ['small', 'strong', 'span']],
          ['.system-tools > a', ['small', 'strong', 'span']],
          ['.contract-panel', ['.contract-code']],
          ['.start-paths > a', ['small', 'h3', 'p', 'svg']],
        ]) {
          const cards = [...document.querySelectorAll(selector)];
          for (const card of cards) {
            const link = card.querySelector('a');
            if (link && ['left', 'right', 'top', 'bottom'].some(
              edge => Math.abs(rect(card)[edge] - rect(link)[edge]) > 1
            )) errors.push(selector + ' hit area');
            if (card.scrollWidth > card.clientWidth + 1) errors.push(selector + ' overflow');
            const row = cards.filter(other => Math.abs(rect(card).top - rect(other).top) < 1);
            for (const field of fields) {
              const positions = row.map(item => rect(item.querySelector(field)).top);
              if (Math.max(...positions) - Math.min(...positions) > 1) errors.push(selector + ' ' + field);
            }
          }
        }
        return errors;
      });
      expect(problems, width + 'px').toEqual([]);

      if (width !== 1440 && width !== 390) continue;
      const shapes = [];
      for (const tool of await tools.all()) {
        await tool.hover();
        const hover = await tool.evaluate(node => {
          const css = getComputedStyle(node);
          return {
            corners: [css.borderTopLeftRadius, css.borderTopRightRadius,
              css.borderBottomRightRadius, css.borderBottomLeftRadius],
            border: css.borderWidth, fill: css.backgroundColor,
          };
        });
        expect(new Set(hover.corners).size).toBe(1);
        expect(parseFloat(hover.corners[0])).toBeGreaterThan(0);
        expect(hover.fill).not.toBe('rgba(0, 0, 0, 0)');
        shapes.push(hover);
      }
      expect(shapes[1]).toEqual(shapes[0]);
      await page.mouse.move(0, 0);
      await page.locator('.topology-branches a').last().focus();
      for (const tool of await tools.all()) {
        await page.keyboard.press('Tab');
        await expect(tool).toBeFocused();
        await expect(tool).toHaveCSS('outline-style', 'solid');
        await expect(tool).toHaveCSS('background-color', shapes[0].fill);
      }
    }
  });
}
