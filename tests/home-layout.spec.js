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
