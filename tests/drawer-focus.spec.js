import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 750 } });

async function recordHiddenFocus(page) {
  // A post-transition check misses a trigger refocused while its ancestor
  // is still hidden from assistive technology.
  return page.evaluateHandle(() => {
    const hidden = [];
    document.addEventListener('focusin', ({ target }) => {
      if (target instanceof Element && target.closest('[aria-hidden="true"], [inert]')) {
        hidden.push(target.getAttribute('aria-label') || target.tagName);
      }
    }, true);
    return hidden;
  });
}

for (const [name, lastMobileWidth] of [['Open navigation', 1120], ['In this section', 960]]) {
  test(name + ' returns focus only after the page is accessible', async ({ page }) => {
    await page.goto('/docs/intro/');
    const trigger = page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog');
    await trigger.click();
    await expect(dialog).toBeVisible();
    const hiddenFocus = await recordHiddenFocus(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await hiddenFocus.jsonValue()).toEqual([]);

    // The drawer is already closed when a later resize hides its button.
    const y = await page.evaluate(() => window.scrollY);
    await page.setViewportSize({ width: lastMobileWidth + 1, height: 750 });
    await expect(trigger).toBeHidden();
    await expect(page.locator('.site-header [data-open-search]')).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
    expect(await hiddenFocus.jsonValue()).toEqual([]);
  });

  test(name + ' closes and restores visible focus when its trigger disappears', async ({ page }) => {
    await page.goto('/docs/intro/');
    const trigger = page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog');
    const search = page.locator('.site-header [data-open-search]');
    const overflow = () => page.evaluate(() => getComputedStyle(document.body).overflowY);
    const initialOverflow = await overflow();
    await trigger.click();
    await expect(dialog).toBeVisible();
    const hiddenFocus = await recordHiddenFocus(page);

    // Resizing within the mobile layout must keep the dialog usable.
    await page.setViewportSize({ width: lastMobileWidth, height: 750 });
    await expect(dialog.getByRole('button', { name: 'Close navigation' })).toBeInViewport();
    await page.setViewportSize({ width: lastMobileWidth + 1, height: 750 });
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeHidden();
    await expect(search).toBeInViewport();
    await expect(search).toBeFocused();
    await expect.poll(overflow).toBe(initialOverflow);
    expect(await hiddenFocus.jsonValue()).toEqual([]);

    await page.setViewportSize({ width: 390, height: 750 });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog).toBeHidden();
    await expect(search).toBeFocused();
  });
}
