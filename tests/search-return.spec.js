import { expect, test } from '@playwright/test';

const installation = '/docs/getting-started/installation/';
const scrollPosition = (page) => page.evaluate(() => window.scrollY);

// Locator clicks may scroll a sticky button into view before pressing it.
async function pressAtCenter(page, control, mobile) {
  await expect(control).toBeInViewport({ ratio: 1 });
  const box = await control.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (mobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function openSearch(page, method, mobile) {
  await page.goto(installation);
  const trigger = page.locator('.site-header').getByRole('button', { name: 'Search documentation' });
  await expect(trigger).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);

  const link = page.locator('article').getByRole('link', { name: 'SMT routing', exact: true });
  await link.focus();
  await expect(link).toBeInViewport({ ratio: 1 });
  if (method === 'Ctrl+K offscreen') {
    // Leave focus on the link. Send the shortcut to the page without
    // refocusing the link or scrolling it back into view.
    await page.mouse.move(page.viewportSize().width / 2, 300);
    await page.mouse.wheel(0, 1200);
    await expect(link).not.toBeInViewport();
  }
  await expect(link).toBeFocused();
  const y = await scrollPosition(page);
  expect(y).toBeGreaterThan(page.viewportSize().height);

  if (method === 'button') await pressAtCenter(page, trigger, mobile);
  else await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  const field = dialog.getByRole('searchbox', { name: 'Search query' });
  await expect(field).toBeFocused();
  expect(await scrollPosition(page)).toBe(y);
  return { trigger, dialog, field, link, y };
}

async function expectReturn(dialog, target, y) {
  await expect(dialog).toBeHidden();
  await expect.poll(() => target.evaluate(el => ({
    focused: document.activeElement === el,
    y: window.scrollY,
  }))).toEqual({ focused: true, y });
  await expect(target).toBeInViewport({ ratio: 1 });
}

for (const mobile of [false, true]) {
  const viewport = mobile ? { width: 320, height: 610 } : { width: 1360, height: 850 };
  test.describe('Search at ' + viewport.width + 'px', () => {
    test.use({ viewport, isMobile: mobile, hasTouch: mobile });

    test('dismissing search by pointer restores the header button without scrolling', async ({ page }) => {
      const { trigger, dialog, y } = await openSearch(page, 'button', mobile);
      if (mobile) {
        // The mobile dialog fills the viewport.
        await pressAtCenter(page, dialog.getByRole('button', { name: 'Close search' }), true);
      } else {
        const box = await dialog.boundingBox();
        expect(box.x).toBeGreaterThan(0);
        await page.mouse.click(box.x / 2, viewport.height / 2);
      }
      await expectReturn(dialog, trigger, y);
    });

    for (const method of ['button', 'Ctrl+K', 'Ctrl+K offscreen']) {
      test(method + ' and Escape restore visible focus without scrolling', async ({ page }) => {
        const { trigger, dialog, field, link, y } = await openSearch(page, method, mobile);
        await page.keyboard.press('Shift+Tab');
        await expect(dialog.getByRole('button', { name: 'Close search' })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(field).toBeFocused();
        await page.keyboard.press('Escape');
        await expectReturn(dialog, method === 'Ctrl+K' ? link : trigger, y);
      });

      test(method + ' and Back from a result restore the reading position', async ({ page }) => {
        const { trigger, dialog, field, y } = await openSearch(page, method, mobile);
        await field.fill('CBGR');
        const result = dialog.locator('.lumen-search-result-link').first();
        await expect(result).toHaveAttribute('href', /^\/docs\/language\/cbgr\/?$/);
        if (method === 'button') {
          await pressAtCenter(page, result, mobile);
        } else {
          await page.keyboard.press('ArrowDown');
          await expect(result).toBeFocused();
          await page.keyboard.press('Enter');
        }
        await expect(page).toHaveURL(/\/docs\/language\/cbgr\/?$/);
        await page.goBack();
        await expect(page).toHaveURL(installation);
        await expect(trigger).toBeEnabled();
        await page.evaluate(() => document.fonts.ready);
        await expect(dialog).toBeHidden();
        await expect.poll(() => scrollPosition(page)).toBe(y);
      });
    }
  });
}
