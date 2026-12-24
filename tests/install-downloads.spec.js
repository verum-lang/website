import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { SUPPORTED_LOCALES, localizeRoute } from '../src/site/i18n.ts';

const receipt = new URL('../src/data/verum-release.json', import.meta.url);
const release = existsSync(receipt) ? JSON.parse(readFileSync(receipt, 'utf8')).manifest : null;
const releases = 'https://github.com/verum-lang/verum/releases';

test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });

for (const locale of SUPPORTED_LOCALES) {
  test(`${locale} installation offers matching archives, checksum files and local checks without JS`, async ({ page }) => {
    const path = localizeRoute('/docs/getting-started/installation', locale) + '/';
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response.ok()).toBe(true);
    const article = page.locator('article.lumen-doc');
    await expect(article.locator('#stable-downloads')).toBeVisible();
    await expect(article.locator(`a[href="${releases}/tag/dev"]`).first()).toBeVisible();

    const links = article.locator(`a[href^="${releases}/download/"]`);
    const expected = [];
    if (release) {
      const base = `${releases}/download/${release.tag}/`;
      expected.push(base + 'SHA256SUMS', base + 'downloads.json');
      for (const { filename } of release.downloads) {
        expected.push(base + filename, base + filename + '.sha256');
      }
    }
    const hrefs = await links.evaluateAll(items => items.map(link => link.href));
    expect(hrefs.sort()).toEqual(expected.sort());
    for (const id of ['linux-x8664', 'macos-apple-silicon', 'windows-x64']) {
      await expect(article.locator(`a[href$="#${id}"]`).first()).toBeVisible();
      await expect(article.locator('#' + id)).toBeVisible();
    }

    const checks = [
      ['sha256sum', 'tar -xzf', './verum-bin/verum'],
      ['shasum -a 256', 'tar -xzf', './verum-bin/verum'],
      ['Get-FileHash', 'Expand-Archive', '.\\verum-bin\\verum.exe'],
    ];
    for (const [hash, extract, version] of checks) {
      const command = article.locator('pre').filter({ hasText: hash }).filter({ hasText: 'SHA-256 mismatch' });
      await expect(command).toBeVisible();
      const text = await command.textContent();
      expect(text).toContain(version + ' --version');
      expect(text.indexOf(hash)).toBeLessThan(text.indexOf('SHA-256 mismatch'));
      expect(text.indexOf('SHA-256 mismatch')).toBeLessThan(text.indexOf(extract));
      expect(text.indexOf(extract)).toBeLessThan(text.indexOf(version));
    }
    for (const flag of ['verum doctor --json --strict', 'verum smt-info --json']) {
      await expect(article.locator('pre').filter({ hasText: flag })).toBeVisible();
    }
  });
}
