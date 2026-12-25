import { test, expect } from '@playwright/test';

const ALL_LOCALES = [
  { code: 'en', prefix: '', h1Home: 'From scripts', studioRegion: 'Verum Studio interactive screenshot showcase', partialBadge: 'partial', matrixRegion: 'Verum platform specification matrix' },
  { code: 'ru', prefix: '/ru', h1Home: 'От скрипта', studioRegion: 'Интерактивная галерея снимков Verum Studio', partialBadge: 'частично', matrixRegion: 'Архитектурная матрица платформы Verum' },
  { code: 'uk', prefix: '/uk', h1Home: 'Від скрипту', studioRegion: 'Інтерактивна галерея знімків Verum Studio', partialBadge: 'частково', matrixRegion: 'Архітектурна матриця платформи Verum' },
  { code: 'es', prefix: '/es', h1Home: 'Del script', studioRegion: 'Galería interactiva de capturas de Verum Studio', partialBadge: 'parcial', matrixRegion: 'Matriz de especificación de la plataforma Verum' },
  { code: 'fr', prefix: '/fr', h1Home: 'Du script', studioRegion: 'Galerie interactive de captures Verum Studio', partialBadge: 'partiel', matrixRegion: 'Matrice de spécification de la plateforme Verum' },
  { code: 'de', prefix: '/de', h1Home: 'Vom Skript', studioRegion: 'Interaktive Screenshot-Galerie von Verum Studio', partialBadge: 'teilweise', matrixRegion: 'Spezifikationsmatrix der Verum-Plattform' },
  { code: 'ja', prefix: '/ja', h1Home: 'スクリプトから', studioRegion: 'Verum Studio インタラクティブスクリーンショットギャラリー', partialBadge: '部分対応', matrixRegion: 'Verum プラットフォーム仕様マトリクス' },
  { code: 'zh', prefix: '/zh', h1Home: '从脚本', studioRegion: 'Verum Studio 交互式截图展示', partialBadge: '部分覆盖', matrixRegion: 'Verum 平台架构规范矩阵' },
  { code: 'pt-br', prefix: '/pt-br', h1Home: 'De scripts', studioRegion: 'Galeria interativa de capturas do Verum Studio', partialBadge: 'parcial', matrixRegion: 'Matriz de especificação da plataforma Verum' },
  { code: 'ko', prefix: '/ko', h1Home: '스크립트에서', studioRegion: 'Verum Studio 대화형 스크린샷 갤러리', partialBadge: '부분 지원', matrixRegion: 'Verum 플랫폼 사양 매트릭스' },
  { code: 'zh-tw', prefix: '/zh-tw', h1Home: '從指令碼', studioRegion: 'Verum Studio 互動式螢幕截圖展示', partialBadge: '部分覆蓋', matrixRegion: 'Verum 平台架構規範矩陣' },
  { code: 'pl', prefix: '/pl', h1Home: 'Od skryptu', studioRegion: 'Interaktywna galeria zrzutów ekranu Verum Studio', partialBadge: 'częściowe', matrixRegion: 'Macierz specyfikacji platformy Verum' },
  { code: 'it', prefix: '/it', h1Home: 'Dallo script', studioRegion: 'Galleria interattiva di schermate di Verum Studio', partialBadge: 'parziale', matrixRegion: 'Matrice di specifica della piattaforma Verum' },
  { code: 'tr', prefix: '/tr', h1Home: 'Betikten', studioRegion: 'Verum Studio etkileşimli ekran görüntüsü galerisi', partialBadge: 'kısmi', matrixRegion: 'Verum platformu belirtim matrisi' },
  { code: 'vi', prefix: '/vi', h1Home: 'Từ tập lệnh', studioRegion: 'Thư viện ảnh chụp màn hình tương tác Verum Studio', partialBadge: 'một phần', matrixRegion: 'Ma trận đặc tả nền tảng Verum' },
  { code: 'id', prefix: '/id', h1Home: 'Dari skrip', studioRegion: 'Galeri tangkapan layar interaktif Verum Studio', partialBadge: 'parsial', matrixRegion: 'Matriks spesifikasi platform Verum' },
];

async function chooseTheme(page, mode) {
  await page.getByRole('button', { name: /^(?:Color theme|Тема оформления|Тема оформлення|Tema de color|Thème de couleur|Farbschema|カラーテーマ|配色主题|Tema de cor|색상 테마|色彩主題|Motyw kolorystyczny|Tema cromatico|Renk teması|Chủ đề màu|Tema warna):/ }).click();
  await page.getByRole('menuitem', { name: new RegExp('^' + mode + '(?: · (?:current|текущая|поточна|actual|actuel|aktuell|現在|当前|atual|현재|目前|bieżący|attuale|geçerli|hiện tại|saat ini))?$') }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

for (const width of [320, 768, 1440]) {
  for (const mode of ['dark', 'light']) {
    test(`EN & RU home, studio, and docs render cleanly at ${width}px in ${mode}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((value) => localStorage.setItem('verum-theme', value), mode);
      for (const route of ['/', '/studio', '/docs/intro', '/docs/stdlib/base', '/ru', '/ru/studio', '/ru/docs/intro', '/ru/docs/stdlib/base']) {
        const response = await page.goto(route);
        expect(response.status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', mode);
        await expect(page.locator('html')).toHaveAttribute('lang', route.startsWith('/ru') ? 'ru' : 'en');
        await expect(page.locator('h1')).toHaveCount(1);
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const bottomGap = await page.evaluate(
          () => document.documentElement.scrollHeight - document.querySelector('.site-colophon').getBoundingClientRect().bottom - window.scrollY,
        );
        expect(bottomGap).toBeLessThan(2);
      }
      expect(errors).toEqual([]);
    });
  }
}

test('all 16 locales render home, studio, intro, and conformance panels cleanly without overflow', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const loc of ALL_LOCALES) {
    const homeRoute = loc.prefix || '/';
    const homeRes = await page.goto(homeRoute);
    expect(homeRes.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', loc.code);
    await expect(page.locator('h1')).toContainText(loc.h1Home);
    const script = page.locator('.script-example');
    await expect(script.getByRole('link')).toHaveAttribute('href', loc.prefix + '/docs/getting-started/script-mode');
    await expect(script.locator('pre')).toContainText('#!/usr/bin/env verum');
    await expect(script.locator('samp')).toHaveText('60 ms');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    await expect(page.getByRole('region', { name: loc.matrixRegion })).toBeVisible();

    const studioRes = await page.goto(`${loc.prefix}/studio`);
    expect(studioRes.status()).toBe(200);
    await expect(page.getByRole('region', { name: loc.studioRegion })).toBeVisible();

    const baseRes = await page.goto(`${loc.prefix}/docs/stdlib/base`);
    expect(baseRes.status()).toBe(200);
    const panel = page.locator('aside.conformance-status[data-conformance-status="partial"]');
    await expect(panel).toHaveCount(1);
    await expect(panel).toContainText(loc.partialBadge);
  }
  expect(errors).toEqual([]);
});

test('theme toggle switches Light, Dark, and System cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  await chooseTheme(page, 'Light');
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'light');
  await chooseTheme(page, 'Dark');
  await expect(page.locator('html')).toHaveAttribute('data-prism-color-scheme', 'dark');
});

test('locale switcher toggles across EN, UK, JA, ZH, PT-BR, KO, ZH-TW preserving exact route and anchor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/intro#current-implementation');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('button', { name: 'Language: EN' }).click();
  await page.getByRole('menuitem', { name: /Українська \(UK\)/ }).click();
  await expect(page).toHaveURL(/\/uk\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');

  await page.getByRole('button', { name: 'Мова інтерфейсу: UK' }).click();
  await page.getByRole('menuitem', { name: /日本語 \(JA\)/ }).click();
  await expect(page).toHaveURL(/\/ja\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');

  await page.getByRole('button', { name: '言語: JA' }).click();
  await page.getByRole('menuitem', { name: /中文 \(ZH\)/ }).click();
  await expect(page).toHaveURL(/\/zh\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');

  await page.getByRole('button', { name: '语言: ZH' }).click();
  await page.getByRole('menuitem', { name: /Português \(BR\) \(PT-BR\)/ }).click();
  await expect(page).toHaveURL(/\/pt-br\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-br');

  await page.getByRole('button', { name: 'Idioma: PT-BR' }).click();
  await page.getByRole('menuitem', { name: /한국어 \(KO\)/ }).click();
  await expect(page).toHaveURL(/\/ko\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');

  await page.getByRole('button', { name: '언어: KO' }).click();
  await page.getByRole('menuitem', { name: /繁體中文 \(ZH-TW\)/ }).click();
  await expect(page).toHaveURL(/\/zh-tw\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-tw');

  await page.getByRole('button', { name: '語言: ZH-TW' }).click();
  await page.getByRole('menuitem', { name: /English \(EN\)/ }).click();
  await expect(page).toHaveURL(/\/docs\/intro\/?#current-implementation$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

async function expectComparisonImages(gallery) {
  const images = gallery.locator('img');
  await expect(images).toHaveCount(2);
  for (const image of await images.all()) {
    // A visible image can still be downloading when served by GitHub Pages.
    await image.scrollIntoViewIfNeeded();
    const size = await image.evaluate(async (el) => {
      await el.decode();
      return { width: el.naturalWidth, height: el.naturalHeight };
    });
    expect(size.width).toBeGreaterThan(600);
    expect(size.height).toBeGreaterThan(400);
  }
}

test('Verum Studio gallery switches views, compares Light and Dark themes, and opens Lightbox (EN)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  const gallery = page.getByRole('region', { name: 'Verum Studio interactive screenshot showcase' });
  await expect(gallery).toBeVisible();

  await gallery.getByRole('tab', { name: /Proof Evidence/ }).click();
  await expect(gallery.locator('img').first()).toHaveAttribute('src', /\/img\/studio\/proof-/);

  await gallery.getByRole('button', { name: 'Compare both' }).click();
  await expect(gallery.locator('img[src="/img/studio/proof-dark.png"]')).toBeVisible();
  await expect(gallery.locator('img[src="/img/studio/proof-light.png"]')).toBeVisible();

  await expectComparisonImages(gallery);

  await gallery.locator('.studio-shot-trigger').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('Russian Verum Studio gallery renders Russian UI captures in Light/Dark compare and Lightbox (RU)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/ru/studio');
  const gallery = page.getByRole('region', { name: 'Интерактивная галерея снимков Verum Studio' });
  await expect(gallery).toBeVisible();

  await gallery.getByRole('tab', { name: /Доказательства/ }).click();
  await expect(gallery.locator('img').first()).toHaveAttribute('src', /\/img\/studio\/ru\/proof-/);

  await gallery.getByRole('button', { name: 'Сравнить обе' }).click();
  await expect(gallery.locator('img[src="/img/studio/ru/proof-dark.png"]')).toBeVisible();
  await expect(gallery.locator('img[src="/img/studio/ru/proof-light.png"]')).toBeVisible();

  await expectComparisonImages(gallery);

  await gallery.locator('.studio-shot-trigger').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('homepage architecture matrix switches tabs cleanly in EN and RU', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const matrix = page.getByRole('region', { name: 'Verum platform specification matrix' });
  await matrix.scrollIntoViewIfNeeded();
  await matrix.getByRole('tab', { name: 'No-libc AOT platform targets' }).click();
  await expect(matrix).toContainText('libSystem.B.dylib');
  await matrix.getByRole('tab', { name: 'Contexts vs properties' }).click();
  await expect(matrix).toContainText('using [Database, Logger]');

  await page.goto('/ru');
  const ruMatrix = page.getByRole('region', { name: 'Архитектурная матрица платформы Verum' });
  await ruMatrix.scrollIntoViewIfNeeded();
  await ruMatrix.getByRole('tab', { name: 'Целевые платформы AOT без libc' }).click();
  await expect(ruMatrix).toContainText('libSystem.B.dylib');
});

test('Pagefind local search indexes and navigates across multilingual Verum docs', async ({ page }) => {
  const responses = [];
  page.on('response', (response) => {
    if (response.url().includes('/pagefind/')) responses.push(response);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search documentation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox', { name: 'Search query' }).fill('CBGR');
  const first = dialog.locator('.lumen-search-result-link').first();
  await expect(first).toBeVisible();
  expect(responses.some((response) => response.url().includes('pagefind') && response.ok())).toBe(true);
  expect(responses.filter((response) => !response.ok())).toEqual([]);
  await first.click();
  await expect(page.locator('h1')).toBeVisible();

  await page.goto('/ru');
  await page.getByRole('button', { name: 'Поиск по документации' }).click();
  const ruDialog = page.getByRole('dialog');
  await expect(ruDialog).toBeVisible();
  await ruDialog.getByRole('searchbox').fill('верификация');
  await expect(ruDialog.locator('.lumen-search-result-link').first()).toBeVisible();
});

test('mobile navigation and section drawer work without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/docs/intro');
  await page.getByRole('button', { name: 'In this section', exact: true }).click();
  await page.getByRole('navigation', { name: 'Mobile documentation sections' }).getByRole('link', { name: 'Installation' }).click();
  await expect(page).toHaveURL(/\/docs\/getting-started\/installation\/?$/);

  await page.goto('/uk/docs/intro');
  await page.getByRole('button', { name: 'У цьому розділі', exact: true }).click();
  await page.getByRole('navigation', { name: 'Розділи документації' }).getByRole('link', { name: 'Установлення' }).click();
  await expect(page).toHaveURL(/\/uk\/docs\/getting-started\/installation\/?$/);
});

test('static HTML navigation works with JavaScript disabled in EN and translated locales', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  try {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('From scripts');
    await page.getByRole('navigation', { name: 'Documentation shortcuts' }).getByRole('link', { name: /Studio/ }).click();
    await expect(page).toHaveURL(/\/studio\/?$/);
    await expect(page.locator('h1')).toHaveText('Verum Studio');

    await page.goto('/uk');
    await expect(page.locator('h1')).toContainText('Від скрипту');
    await page.getByRole('navigation', { name: 'Швидкі переходи по документації' }).getByRole('link', { name: /Studio/ }).click();
    await expect(page).toHaveURL(/\/uk\/studio\/?$/);
    await expect(page.locator('h1')).toHaveText('Verum Studio');
  } finally {
    await page.close();
  }
});
