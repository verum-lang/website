import { expect, test } from '@playwright/test';

// Independent accessible names catch a fallback to English even if the page
// itself, its title and the Pagefind results were all translated correctly.
const languages = {
  en: ['Search documentation', 'Search query', 'Close search', 'Search unavailable', 'No results'],
  ru: ['Поиск по документации', 'Поисковый запрос', 'Закрыть поиск', 'Поиск недоступен', 'ничего не найдено'],
  uk: ['Пошук у документації', 'Пошуковий запит', 'Закрити пошук', 'Пошук недоступний', 'нічого не знайдено'],
  es: ['Buscar en la documentación', 'Consulta de búsqueda', 'Cerrar búsqueda', 'Búsqueda no disponible', 'No hay resultados'],
  fr: ['Rechercher dans la documentation', 'Requête de recherche', 'Fermer la recherche', 'Recherche indisponible', 'Aucun résultat'],
  de: ['Dokumentation durchsuchen', 'Suchanfrage', 'Suche schließen', 'Suche nicht verfügbar', 'Keine Ergebnisse'],
  ja: ['ドキュメントを検索', '検索キーワード', '検索を閉じる', '検索できません', '一致する結果はありません'],
  zh: ['搜索文档', '搜索关键词', '关闭搜索', '搜索不可用', '没有找到'],
};

for (const [locale, [name, query, close, unavailable, empty]] of Object.entries(languages)) {
  const path = (locale === 'en' ? '' : '/' + locale) + '/search/';
  test('localized search, empty results and focus in ' + locale, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 610 });
    await page.goto(path);
    const trigger = page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
    await expect(trigger).toBeEnabled();
    await trigger.focus();
    await trigger.press('Control+k');
    const dialog = page.getByRole('dialog', { name, exact: true });
    const field = dialog.getByRole('searchbox', { name: query, exact: true });
    await expect(field).toBeFocused();
    const dismiss = dialog.getByRole('button', { name: close, exact: true });
    await expect(dismiss).toBeVisible();
    const status = dialog.getByRole('status');
    await expect(status).not.toBeEmpty();
    if (locale !== 'en') {
      await expect(dialog).not.toContainText(/Type to search|Navigate|Search by topic/);
      await expect(field).not.toHaveAttribute('placeholder', /Search documentation/);
    }
    // Quoted phrases exercise Pagefind's exact mode. The ranking suite
    // covers unquoted terms and partial matches independently.
    await field.fill('"zzverumnosuchdocumentationqzx"');
    await expect(dialog).toContainText(empty);
    await expect(status).toContainText('0');
    await expect(dialog.locator('.lumen-search-result-link')).toHaveCount(0);
    await field.fill('CBGR');
    const first = dialog.locator('.lumen-search-result-link').first();
    await expect(first).toBeVisible();
    await field.press('ArrowDown');
    await expect(first).toBeFocused();
    await first.press('ArrowUp');
    await expect(field).toBeFocused();
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await dismiss.click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('localized index failure is distinct from zero matches in ' + locale, async ({ page }) => {
    await page.route('**/pagefind/pagefind.js', route => route.abort('failed'));
    await page.goto(path);
    await page.locator('[data-open-search]').click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await dialog.getByRole('searchbox').fill('CBGR');
    await expect(dialog.getByRole('status')).toHaveText(unavailable);
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog).not.toContainText(empty);
    await expect(dialog.locator('.lumen-search-result-link')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}

test('Japanese IME composition waits for a confirmed phrase', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/pagefind/')) requests.push(request.url());
  });
  await page.goto('/ja/docs/intro/');
  await page.locator('[data-open-search]').click();
  const field = page.getByRole('searchbox');
  await expect(field).toBeFocused();
  await page.clock.install();
  await field.dispatchEvent('compositionstart', { data: '' });
  await page.keyboard.insertText('けんしょう');
  // Advance past the debounce window without committing the IME input.
  await page.clock.runFor(400);
  expect(requests).toEqual([]);
  await field.fill('検証パイプライン');
  await field.dispatchEvent('compositionend', { data: '検証パイプライン' });
  await page.clock.runFor(200);
  const first = page.getByRole('dialog').locator('.lumen-search-result-link').first();
  await expect(first).toHaveAttribute('href', /\/ja\/docs\/architecture\/verification-pipeline\/?$/);
});
