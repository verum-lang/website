import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// Start each gesture on the server-rendered document. Wait for
// both the search trigger and the independent sidebar drawer to mount.
async function beforeStartup(page, action, mounted = 'button') {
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
  await expect(page.locator('.section-drawer').locator(mounted).first()).toBeAttached();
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


test('the drawer uses the original section links and keeps their order and current page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  const index = page.locator('#section-index');
  const rows = nav => nav.locator('a').evaluateAll(links => links.map(link => [
    link.textContent,
    link.getAttribute('href') ?? link.getAttribute('data-lumen-href'),
    link.getAttribute('aria-current'),
  ]));
  let original;
  await beforeStartup(page, async () => {
    const props = JSON.parse(await page.locator('.section-drawer').getAttribute('data-props'));
    expect(props).toEqual({
      activePath: '/docs/intro', title: 'Docs', locale: 'en',
      size: await index.locator('details, a').count(),
    });
    const current = index.locator('a[aria-current="page"]');
    await expect(current).not.toHaveAttribute('href');
    await expect(current).toHaveAttribute('data-lumen-href', '/docs/intro');
    original = await rows(index);
  });
  const trigger = page.getByRole('button', { name: 'In this section', exact: true });
  await trigger.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  expect(await rows(drawer)).toEqual(original);
  await drawer.locator('a[aria-current="page"]').click();
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await rows(index)).toEqual(original);
});

for (const invalid of ['external', 'invalid current page', 'incomplete']) {
  test('the mobile index stays usable when the section is ' + invalid, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 750 });
    const index = page.locator('#section-index');
    await beforeStartup(page, async () => {
      await index.evaluate((nav, reason) => {
        if (reason === 'external') nav.querySelector('a[href]').setAttribute('href', '//example.invalid/path');
        if (reason === 'invalid current page') nav.querySelector('[aria-current]').setAttribute('data-lumen-href', '/wrong');
        if (reason === 'incomplete') nav.querySelector('a[href]').remove();
      }, invalid);
    }, '[data-section-fallback]');
    await expect(page.locator('.section-drawer button')).toHaveCount(0);
    await expect(index).toBeVisible();
    expect(await index.evaluate(nav => nav.clientHeight)).toBeGreaterThan(36);
    await index.getByRole('link', { name: 'Installation', exact: true }).click();
    await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);
  });
}

test('the article outline reuses the exact server links and labels', async ({ page }) => {
  const outline = page.locator('[data-lumen-island="page-sections"]');
  const rows = () => outline.locator('a').evaluateAll(links =>
    links.map(link => [link.getAttribute('href'), link.textContent, link.dataset.lumenFocus]));
  let original;
  await beforeStartup(page, async () => {
    original = await rows();
    expect(original.length).toBeGreaterThan(1);
    expect(JSON.parse(await outline.getAttribute('data-props'))).toEqual({ size: original.length });
    for (const name of ['site-navigation', 'site-locale']) {
      const props = JSON.parse(await page.locator('[data-lumen-island="' + name + '"]').getAttribute('data-props'));
      expect(props.currentPath).toBe('/docs/intro');
      expect(props).not.toHaveProperty('hrefs');
      expect(props).not.toHaveProperty('localeHrefs');
    }
  });
  await expect(outline.locator('[aria-current="location"]')).toHaveCount(1);
  expect(await rows()).toEqual(original);
});

test('an incomplete outline keeps working as native anchors', async ({ page }) => {
  const outline = page.locator('[data-lumen-island="page-sections"]');
  await beforeStartup(page, async () => {
    await outline.locator('a').last().evaluate(link => link.remove());
    await outline.locator('a').first().evaluate(link => link.dataset.retained = 'true');
  });
  const first = outline.locator('a[data-retained]');
  await first.click();
  await expect(page).toHaveURL(/#verum-in-30-seconds$/);
  await expect(page.locator('#verum-in-30-seconds')).toBeInViewport();
});

test('language menu paths match all published alternates for roots, articles and error pages', async ({ page }) => {
  for (const path of ['/pt-br/', '/zh-tw/docs/intro/', '/ja/404.html']) {
    await page.goto(path);
    const trigger = page.locator('[data-lumen-island="site-locale"] button');
    await expect(trigger).toBeEnabled();
    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    const targets = links => links.evaluateAll(nodes =>
      Object.fromEntries(nodes.map(a => [a.hreflang, new URL(a.href).pathname])));
    const expected = await targets(page.locator('head link[rel="alternate"][hreflang]:not([hreflang="x-default"])'));
    expect(Object.keys(expected)).toHaveLength(16);
    expect(await targets(menu.locator('a[hreflang]'))).toEqual(expected);
    await page.keyboard.press('Escape');
  }
});
