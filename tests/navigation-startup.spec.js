import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// Start each gesture on the server-rendered document. Wait for
// both the search trigger and the independent sidebar drawer to mount.
async function beforeStartup(page, action) {
  const gate = Promise.withResolvers();
  await page.route(url => url.pathname.endsWith('.js'), async route => {
    await gate.promise;
    await route.continue();
  });
  try {
    await page.goto('/docs/intro/', { waitUntil: 'commit' });
    await expect(page.locator('.section-index')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('[data-open-search]')).toBeDisabled();
    await action();
  } finally {
    gate.resolve();
  }
  await expect(page.locator('[data-open-search]')).toBeEnabled();
  await expect(page.locator('[data-lumen-island="documentation-navigation"] button').first()).toBeAttached();
  // The scroll hook reveals the active row on the next animation frame.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

for (const width of [1440, 390]) {
  test('a press spanning startup follows the original documentation link at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 750 });
    const link = page.locator('.section-index').getByRole('link', { name: 'Installation', exact: true });
    let before;
    await beforeStartup(page, async () => {
      if (width === 390) await link.focus(); // Expand the pre-interactive mobile index.
      await link.hover();
      await page.mouse.down();
      before = await link.boundingBox();
    });
    await expect(link).toBeFocused();
    expect(await link.boundingBox()).toEqual(before);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);
  });
}

test('a reader can close a topic before startup and keep keyboard focus there', async ({ page }) => {
  const topic = page.locator('.section-index details').first();
  const summary = topic.locator(':scope > summary');
  await beforeStartup(page, async () => {
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(topic).not.toHaveAttribute('open', '');
  });
  await expect(summary).toBeFocused();
  await expect(topic).not.toHaveAttribute('open', '');
  await page.keyboard.press('Enter');
  await expect(topic).toHaveAttribute('open', '');
});

test('a manually scrolled sidebar keeps its link in view during startup', async ({ page }) => {
  const owner = page.locator('.lumen-doc-sidebar');
  const link = owner.locator('a[href="/docs/verification/proof-honesty"]');
  const position = () => link.evaluate(a => ({
    y: window.scrollY,
    top: a.getBoundingClientRect().top,
    list: a.closest('.lumen-doc-sidebar').scrollTop,
  }));
  let initial;
  await beforeStartup(page, async () => {
    await link.focus();
    await expect(link).toBeInViewport();
    initial = await position();
    expect(initial.list).toBeGreaterThan(900);
  });
  await expect(link).toBeFocused();
  expect(await position()).toEqual(initial);
});

test('the active sidebar entry remains visible when navigating to a deep page', async ({ page }) => {
  await page.goto('/docs/verification/proof-honesty/');
  await expect(page.locator('[data-open-search]')).toBeEnabled();
  const current = page.locator('.section-index a[aria-current="page"]');
  await expect(current).toHaveAttribute('href', '/docs/verification/proof-honesty');
  await expect(current).toBeInViewport({ ratio: 1 });
});

test('the outline preserves a focused section link and still tracks the reading position', async ({ page }) => {
  const link = page.locator('.lumen-doc-toc a[href="#verum-in-30-seconds"]');
  await beforeStartup(page, async () => {
    await link.focus();
    await expect(link).toBeFocused();
  });
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#verum-in-30-seconds$/);
  await expect(page.locator('#verum-in-30-seconds')).toBeInViewport();
  await expect(link).toHaveAttribute('aria-current', 'location');
});
