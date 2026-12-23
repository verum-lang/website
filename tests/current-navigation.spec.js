import { expect, test } from '@playwright/test';

const header = '.site-header .main-navigation';
const current = '[aria-current="page"]';
const drawerButton = '.site-header .mobile-nav button';
const routes = ['/', '/ru/blog/', '/docs/architecture/overview/', '/ja/docs/intro/', '/uk/studio/',
  '/zh/docs/language/overview/', '/fr/docs/stdlib/overview/', '/es/docs/reference/grammar-ebnf/', '/de/blog/'];

async function prepare(page, path) {
  await page.goto(path);
  await expect(page.locator('[data-open-search]').first()).toBeEnabled();
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({top: 700, behavior: 'instant'});
  });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
}

async function documentState(page) {
  return page.evaluate(() => [location.href, performance.timeOrigin, history.length, scrollY]);
}

// A cached navigation also destroys the reader's local state. Observe both
// document identity and requests, including the first leg of a redirect.
async function expectSamePage(page, activate) {
  const before = await documentState(page);
  const documents = [];
  const observe = request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(request.url());
  };
  page.on('request', observe);
  try {
    await activate();
    await page.waitForLoadState('load');
    expect(documents).toEqual([]);
    expect(await documentState(page)).toEqual(before);
  } finally {
    page.off('request', observe);
  }
}

test.describe('current page in the header', () => {
  test.use({ viewport: { width: 1440, height: 640 } });

  for (const path of routes) {
    test('ordinary activation preserves document and reading position on ' + path, async ({ page }) => {
      await prepare(page, path);
      const link = page.locator(path === '/' ? '.site-header .brand' : header + ' ' + current);
      await expect(link).toHaveAttribute('href', path);
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expectSamePage(page, () => link.click());
      await link.focus();
      await expectSamePage(page, () => page.keyboard.press('Enter'));
      await expect(link).toBeFocused();
    });
  }

  test('the active page retains a query and in-page anchor', async ({ page }) => {
    await prepare(page, '/docs/intro/?ref=guide#verum-in-30-seconds');
    await expectSamePage(page, () => page.locator(header + ' ' + current).click());
  });

  test('the current section still links from a post to its index without a redirect', async ({ page }) => {
    await prepare(page, '/ru/blog/architecture-as-types/');
    const index = page.locator(header + ' [aria-current="location"]');
    await expect(index).toHaveAttribute('href', '/ru/blog/');
    const [response] = await Promise.all([
      page.waitForResponse(r => r.request().isNavigationRequest() && new URL(r.url()).pathname === '/ru/blog/'),
      index.click(),
    ]);
    expect(response.status()).toBe(200);
    expect(response.request().redirectedFrom()).toBeNull();
    await expect(page).toHaveURL(/\/ru\/blog\/$/);
  });

  test('middle click on the current page opens a separate tab', async ({ page }) => {
    await prepare(page, '/ru/blog/');
    const link = page.locator(header + ' ' + current);
    const before = await documentState(page);
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click({ button: 'middle' })]);
    await expect(tab).toHaveURL(/\/ru\/blog\/$/);
    await tab.close();
    expect(await documentState(page)).toEqual(before);
  });

  test('static current page is a label, other destinations remain links without JavaScript', async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1440, height: 640 } });
    try {
      await page.goto('/ru/blog/');
      const label = page.locator(header + ' ' + current);
      await expect(label).toBeVisible();
      await expect(label).not.toHaveAttribute('href');
      await page.evaluate(() => window.scrollTo(0, 700));
      await expect(label).toHaveAttribute('aria-disabled', 'true');
      await expect(label).toHaveAttribute('tabindex', '-1');
      const box = await label.boundingBox();
      await expectSamePage(page, () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2));
      await page.locator(header + ' a[href="/ru/docs/intro/"]').click();
      await expect(page).toHaveURL(/\/ru\/docs\/intro\/$/);
    } finally {
      await page.close();
    }
  });
});

test('the current item closes mobile navigation and restores the trigger', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await prepare(page, '/ru/blog/');
  const trigger = page.locator(drawerButton);
  const drawer = page.getByRole('dialog');
  await expectSamePage(page, async () => {
    await trigger.click();
    const item = drawer.locator('nav a' + current);
    await expect(item).toHaveAttribute('href', '/ru/blog/');
    await item.click();
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
