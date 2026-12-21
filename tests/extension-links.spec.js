import { expect, test } from '@playwright/test';
import { SUPPORTED_LOCALES, localizeRoute } from '../src/site/i18n.ts';

const id = 'MaximSereda.verum-vscode';
const listing = 'https://marketplace.visualstudio.com/items?itemName=' + id;
const setup = ['getting-started/installation', 'tooling/lsp', 'tooling/vscode-extension'];

// Verify the public links without depending on Marketplace availability in CI.
for (const locale of SUPPORTED_LOCALES) {
  test(`${locale} editor guides point to the same VS Code extension`, async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    try {
      for (const guide of [...setup, 'guides/faq', 'category/tooling']) {
        const path = localizeRoute('/docs/' + guide, locale) + '/';
        const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
        expect(response.ok(), path).toBe(true);
        const link = page.locator('main a[href^="https://marketplace.visualstudio.com/items"]');
        await expect(link, path).toHaveAttribute('href', listing);
        await expect(link, path).toBeVisible();
        if (setup.includes(guide)) {
          const command = page.locator('main pre').filter({ hasText: 'code --install-extension' });
          await expect(command, path).toHaveText('code --install-extension ' + id);
        }
      }
    } finally {
      await page.close();
    }
  });
}
