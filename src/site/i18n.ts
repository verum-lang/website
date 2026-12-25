// Logical document paths have no trailing slash. Published directory
// URLs must match the Pages route on the first request.
export const TRAILING_SLASH = true;

export function pageHref(route: string): string {
  return TRAILING_SLASH && !route.endsWith('/') && !route.endsWith('.html') ? route + '/' : route;
}

export const SUPPORTED_LOCALES = [
  'en',
  'ru',
  'uk',
  'es',
  'fr',
  'de',
  'ja',
  'zh',
  'pt-br',
  'ko',
  'zh-tw',
  'pl',
  'it',
  'tr',
  'vi',
  'id',
] as const;
export type SiteLocale = (typeof SUPPORTED_LOCALES)[number];
export const TRANSLATED_LOCALES = [
  'ru',
  'uk',
  'es',
  'fr',
  'de',
  'ja',
  'zh',
  'pt-br',
  'ko',
  'zh-tw',
  'pl',
  'it',
  'tr',
  'vi',
  'id',
] as const;
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];

export interface LocaleInfo {
  code: SiteLocale;
  shortLabel: string;
  nativeName: string;
  hrefLang: string;
}

export const LOCALE_INFO: Record<SiteLocale, LocaleInfo> = {
  en: { code: 'en', shortLabel: 'EN', nativeName: 'English', hrefLang: 'en' },
  ru: { code: 'ru', shortLabel: 'RU', nativeName: 'Русский', hrefLang: 'ru' },
  uk: { code: 'uk', shortLabel: 'UK', nativeName: 'Українська', hrefLang: 'uk' },
  es: { code: 'es', shortLabel: 'ES', nativeName: 'Español', hrefLang: 'es' },
  fr: { code: 'fr', shortLabel: 'FR', nativeName: 'Français', hrefLang: 'fr' },
  de: { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch', hrefLang: 'de' },
  ja: { code: 'ja', shortLabel: 'JA', nativeName: '日本語', hrefLang: 'ja' },
  zh: { code: 'zh', shortLabel: 'ZH', nativeName: '中文', hrefLang: 'zh' },
  'pt-br': { code: 'pt-br', shortLabel: 'PT-BR', nativeName: 'Português (BR)', hrefLang: 'pt-br' },
  ko: { code: 'ko', shortLabel: 'KO', nativeName: '한국어', hrefLang: 'ko' },
  'zh-tw': { code: 'zh-tw', shortLabel: 'ZH-TW', nativeName: '繁體中文', hrefLang: 'zh-tw' },
  pl: { code: 'pl', shortLabel: 'PL', nativeName: 'Polski', hrefLang: 'pl' },
  it: { code: 'it', shortLabel: 'IT', nativeName: 'Italiano', hrefLang: 'it' },
  tr: { code: 'tr', shortLabel: 'TR', nativeName: 'Türkçe', hrefLang: 'tr' },
  vi: { code: 'vi', shortLabel: 'VI', nativeName: 'Tiếng Việt', hrefLang: 'vi' },
  id: { code: 'id', shortLabel: 'ID', nativeName: 'Bahasa Indonesia', hrefLang: 'id' },
};

const ROUTE_LOCALES: readonly TranslatedLocale[] = [...TRANSLATED_LOCALES].sort((a, b) => b.length - a.length);

export function resolveLocale(raw?: string | null): SiteLocale {
  if (!raw) return 'en';
  const normalized = raw.toLowerCase().replace(/_/g, '-');
  if ((SUPPORTED_LOCALES as readonly string[]).includes(normalized)) return normalized as SiteLocale;
  if (normalized === 'zh-hant' || normalized === 'zh-hk' || normalized === 'zh-mo') return 'zh-tw';
  if (normalized === 'pt' || normalized.startsWith('pt-')) return 'pt-br';
  const primary = normalized.split('-')[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(primary) ? (primary as SiteLocale) : 'en';
}

export function localeFromRoute(routePath?: string | null): SiteLocale {
  if (!routePath) return 'en';
  for (const loc of ROUTE_LOCALES) {
    if (routePath === `/${loc}` || routePath.startsWith(`/${loc}/`)) return loc;
  }
  return 'en';
}

export function localePrefix(locale: SiteLocale): string {
  return locale === 'en' ? '' : `/${locale}`;
}

export function stripLocalePrefix(route: string): string {
  for (const loc of ROUTE_LOCALES) {
    if (route === `/${loc}` || route === `/${loc}/`) return '/';
    if (route.startsWith(`/${loc}/`)) return route.slice(loc.length + 1);
  }
  return route;
}

export function localizeRoute(route: string, locale: SiteLocale): string {
  const base = stripLocalePrefix(route);
  if (locale === 'en') return base;
  if (base === '/') return `/${locale}`;
  return `/${locale}${base}`;
}

export function localePageHref(currentPath: string, locale: SiteLocale): string {
  return pageHref(localizeRoute(currentPath, locale));
}

// Each locale has the same heading IDs. Read the live URL when a menu
// opens, since the reader can follow a section link after hydration.
export function localeSwitchHref(route: string): string {
  if (typeof window === 'undefined') return route;
  return route + window.location.search + window.location.hash;
}

export interface SiteStrings {
  mainNavAria: string;
  mobileNavTitle: string;
  openNav: string;
  closeNav: string;
  inThisSection: string;
  mobileDocNavAria: string;
  docSectionsAria: string;
  searchButtonFull: string;
  themeLabel: string;
  themeChoose: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  themeCurrent: string;
  localeAria: string;
}

export const SITE_STRINGS: Record<SiteLocale, SiteStrings> = {
  en: {
    mainNavAria: 'Main navigation',
    mobileNavTitle: 'Navigation',
    openNav: 'Open navigation',
    closeNav: 'Close navigation',
    inThisSection: 'In this section',
    mobileDocNavAria: 'Mobile documentation sections',
    docSectionsAria: 'Documentation sections',
    searchButtonFull: 'Search all documentation',
    themeLabel: 'Color theme',
    themeChoose: 'Choose color theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    themeCurrent: 'current',
    localeAria: 'Language',
  },
  ru: {
    mainNavAria: 'Основная навигация',
    mobileNavTitle: 'Навигация',
    openNav: 'Открыть навигацию',
    closeNav: 'Закрыть меню',
    inThisSection: 'В этом разделе',
    mobileDocNavAria: 'Разделы документации',
    docSectionsAria: 'Разделы документации',
    searchButtonFull: 'Искать по всей документации',
    themeLabel: 'Тема оформления',
    themeChoose: 'Выбрать тему оформления',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    themeSystem: 'Системная',
    themeCurrent: 'текущая',
    localeAria: 'Язык интерфейса',
  },
  uk: {
    mainNavAria: 'Основна навігація',
    mobileNavTitle: 'Навігація',
    openNav: 'Відкрити навігацію',
    closeNav: 'Закрити меню',
    inThisSection: 'У цьому розділі',
    mobileDocNavAria: 'Розділи документації',
    docSectionsAria: 'Розділи документації',
    searchButtonFull: 'Шукати по всій документації',
    themeLabel: 'Тема оформлення',
    themeChoose: 'Вибрати тему оформлення',
    themeLight: 'Світла',
    themeDark: 'Темна',
    themeSystem: 'Системна',
    themeCurrent: 'поточна',
    localeAria: 'Мова інтерфейсу',
  },
  es: {
    mainNavAria: 'Navegación principal',
    mobileNavTitle: 'Navegación',
    openNav: 'Abrir navegación',
    closeNav: 'Cerrar menú',
    inThisSection: 'En esta sección',
    mobileDocNavAria: 'Secciones de documentación móvil',
    docSectionsAria: 'Secciones de documentación',
    searchButtonFull: 'Buscar en toda la documentación',
    themeLabel: 'Tema de color',
    themeChoose: 'Elegir tema de color',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeSystem: 'Sistema',
    themeCurrent: 'actual',
    localeAria: 'Idioma',
  },
  fr: {
    mainNavAria: 'Navigation principale',
    mobileNavTitle: 'Navigation',
    openNav: 'Ouvrir la navigation',
    closeNav: 'Fermer le menu',
    inThisSection: 'Dans cette section',
    mobileDocNavAria: 'Sections de la documentation',
    docSectionsAria: 'Sections de la documentation',
    searchButtonFull: 'Rechercher dans toute la documentation',
    themeLabel: 'Thème de couleur',
    themeChoose: 'Choisir le thème de couleur',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    themeSystem: 'Système',
    themeCurrent: 'actuel',
    localeAria: 'Langue',
  },
  de: {
    mainNavAria: 'Hauptnavigation',
    mobileNavTitle: 'Navigation',
    openNav: 'Navigation öffnen',
    closeNav: 'Menü schließen',
    inThisSection: 'In diesem Abschnitt',
    mobileDocNavAria: 'Dokumentationsabschnitte',
    docSectionsAria: 'Dokumentationsabschnitte',
    searchButtonFull: 'Gesamte Dokumentation durchsuchen',
    themeLabel: 'Farbschema',
    themeChoose: 'Farbschema wählen',
    themeLight: 'Hell',
    themeDark: 'Dunkel',
    themeSystem: 'System',
    themeCurrent: 'aktuell',
    localeAria: 'Sprache',
  },
  ja: {
    mainNavAria: 'メインナビゲーション',
    mobileNavTitle: 'ナビゲーション',
    openNav: 'ナビゲーションを開く',
    closeNav: 'メニューを閉じる',
    inThisSection: 'このセクション内',
    mobileDocNavAria: 'ドキュメントセクション',
    docSectionsAria: 'ドキュメントセクション',
    searchButtonFull: '全ドキュメントを検索',
    themeLabel: 'カラーテーマ',
    themeChoose: 'カラーテーマを選択',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    themeSystem: 'システム',
    themeCurrent: '現在',
    localeAria: '言語',
  },
  zh: {
    mainNavAria: '主导航',
    mobileNavTitle: '导航',
    openNav: '打开导航',
    closeNav: '关闭菜单',
    inThisSection: '本节目录',
    mobileDocNavAria: '文档栏目',
    docSectionsAria: '文档栏目',
    searchButtonFull: '搜索全部文档',
    themeLabel: '配色主题',
    themeChoose: '选择配色主题',
    themeLight: '浅色',
    themeDark: '深色',
    themeSystem: '跟随系统',
    themeCurrent: '当前',
    localeAria: '语言',
  },
  'pt-br': {
    mainNavAria: 'Navegação principal',
    mobileNavTitle: 'Navegação',
    openNav: 'Abrir navegação',
    closeNav: 'Fechar menu',
    inThisSection: 'Nesta seção',
    mobileDocNavAria: 'Seções da documentação',
    docSectionsAria: 'Seções da documentação',
    searchButtonFull: 'Pesquisar em toda a documentação',
    themeLabel: 'Tema de cor',
    themeChoose: 'Escolher tema de cor',
    themeLight: 'Claro',
    themeDark: 'Escuro',
    themeSystem: 'Sistema',
    themeCurrent: 'atual',
    localeAria: 'Idioma',
  },
  ko: {
    mainNavAria: '주 탐색',
    mobileNavTitle: '탐색',
    openNav: '탐색 열기',
    closeNav: '메뉴 닫기',
    inThisSection: '이 섹션',
    mobileDocNavAria: '문서 섹션',
    docSectionsAria: '문서 섹션',
    searchButtonFull: '전체 문서 검색',
    themeLabel: '색상 테마',
    themeChoose: '색상 테마 선택',
    themeLight: '라이트',
    themeDark: '다크',
    themeSystem: '시스템',
    themeCurrent: '현재',
    localeAria: '언어',
  },
  'zh-tw': {
    mainNavAria: '主導覽',
    mobileNavTitle: '導覽',
    openNav: '開啟導覽',
    closeNav: '關閉選單',
    inThisSection: '本節目錄',
    mobileDocNavAria: '文件章節',
    docSectionsAria: '文件章節',
    searchButtonFull: '搜尋全部文件',
    themeLabel: '色彩主題',
    themeChoose: '選擇色彩主題',
    themeLight: '淺色',
    themeDark: '深色',
    themeSystem: '跟隨系統',
    themeCurrent: '目前',
    localeAria: '語言',
  },
  pl: {
    mainNavAria: 'Nawigacja główna',
    mobileNavTitle: 'Nawigacja',
    openNav: 'Otwórz nawigację',
    closeNav: 'Zamknij menu',
    inThisSection: 'W tej sekcji',
    mobileDocNavAria: 'Sekcje dokumentacji',
    docSectionsAria: 'Sekcje dokumentacji',
    searchButtonFull: 'Przeszukaj całą dokumentację',
    themeLabel: 'Motyw kolorystyczny',
    themeChoose: 'Wybierz motyw kolorystyczny',
    themeLight: 'Jasny',
    themeDark: 'Ciemny',
    themeSystem: 'Systemowy',
    themeCurrent: 'bieżący',
    localeAria: 'Język',
  },
  it: {
    mainNavAria: 'Navigazione principale',
    mobileNavTitle: 'Navigazione',
    openNav: 'Apri navigazione',
    closeNav: 'Chiudi menu',
    inThisSection: 'In questa sezione',
    mobileDocNavAria: 'Sezioni della documentazione',
    docSectionsAria: 'Sezioni della documentazione',
    searchButtonFull: 'Cerca in tutta la documentazione',
    themeLabel: 'Tema cromatico',
    themeChoose: 'Scegli tema cromatico',
    themeLight: 'Chiaro',
    themeDark: 'Scuro',
    themeSystem: 'Sistema',
    themeCurrent: 'attuale',
    localeAria: 'Lingua',
  },
  tr: {
    mainNavAria: 'Ana gezinme',
    mobileNavTitle: 'Gezinme',
    openNav: 'Gezinmeyi aç',
    closeNav: 'Menüyü kapat',
    inThisSection: 'Bu bölümde',
    mobileDocNavAria: 'Belge bölümleri',
    docSectionsAria: 'Belge bölümleri',
    searchButtonFull: 'Tüm belgelerde ara',
    themeLabel: 'Renk teması',
    themeChoose: 'Renk teması seçin',
    themeLight: 'Açık',
    themeDark: 'Koyu',
    themeSystem: 'Sistem',
    themeCurrent: 'geçerli',
    localeAria: 'Dil',
  },
  vi: {
    mainNavAria: 'Điều hướng chính',
    mobileNavTitle: 'Điều hướng',
    openNav: 'Mở điều hướng',
    closeNav: 'Đóng trình đơn',
    inThisSection: 'Trong mục này',
    mobileDocNavAria: 'Các mục tài liệu',
    docSectionsAria: 'Các mục tài liệu',
    searchButtonFull: 'Tìm kiếm toàn bộ tài liệu',
    themeLabel: 'Chủ đề màu',
    themeChoose: 'Chọn chủ đề màu',
    themeLight: 'Sáng',
    themeDark: 'Tối',
    themeSystem: 'Hệ thống',
    themeCurrent: 'hiện tại',
    localeAria: 'Ngôn ngữ',
  },
  id: {
    mainNavAria: 'Navigasi utama',
    mobileNavTitle: 'Navigasi',
    openNav: 'Buka navigasi',
    closeNav: 'Tutup menu',
    inThisSection: 'Di bagian ini',
    mobileDocNavAria: 'Bagian dokumentasi',
    docSectionsAria: 'Bagian dokumentasi',
    searchButtonFull: 'Cari di seluruh dokumentasi',
    themeLabel: 'Tema warna',
    themeChoose: 'Pilih tema warna',
    themeLight: 'Terang',
    themeDark: 'Gelap',
    themeSystem: 'Sistem',
    themeCurrent: 'saat ini',
    localeAria: 'Bahasa',
  },
};

// Keep static page copy in a separate literal so the client bundle can omit it.
// Keep server-rendered copy separate so the browser only loads text used
// by interactive controls. Each locale supplies every document label.
export interface DocumentStrings {
  skipToContent: string;
  homeAria: string;
  browseSections: string;
  onThisPage: string;
  pageOptions: string;
  pageSectionsAria: string;
  breadcrumbAria: string;
  homeLabel: string;
  documentationLabel: string;
  studioLabel: string;
  overviewLabel: string;
  paginationAria: string;
  previous: string;
  next: string;
  readAsMarkdown: string;
  agentIndex: string;
  footerTagline: string;
  footerArchLink: string;
  footerNavAria: string;
  colophonLeft: string;
  colophonStudio: string;
  colophonSearch: string;
  colophonAgent: string;
  knownLimitations: string;
  areaColumn: string;
  limitationColumn: string;
  conformanceAriaPrefix: string;
  conformanceStatuses: Record<
    'complete' | 'stable' | 'partial' | 'regression-only' | 'undocumented' | 'unverified',
    readonly [label: string, description: string]
  >;
}

export const DOCUMENT_STRINGS: Record<SiteLocale, DocumentStrings> = {
  en: {
    skipToContent: 'Skip to content',
    homeAria: 'Verum home',
    browseSections: 'Browse sections',
    onThisPage: 'On this page',
    pageOptions: 'Page options',
    pageSectionsAria: 'Page sections',
    breadcrumbAria: 'Breadcrumb',
    homeLabel: 'Home',
    documentationLabel: 'Documentation',
    studioLabel: 'Studio',
    overviewLabel: 'Overview',
    paginationAria: 'Docs pagination',
    previous: 'Previous',
    next: 'Next',
    readAsMarkdown: 'Read as Markdown ↗',
    agentIndex: 'Agent index ↗',
    footerTagline:
      'A systems language, bytecode and native execution platform, standard library, and verification toolchain designed together.',
    footerArchLink: 'Inspect the platform architecture →',
    footerNavAria: 'Footer navigation',
    colophonLeft: 'Verum Language Project · Documentation CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Local search',
    colophonAgent: 'Agent index ↗',
    knownLimitations: 'Known limitations',
    areaColumn: 'Area',
    limitationColumn: 'Limitation',
    conformanceAriaPrefix: 'Conformance status',
    conformanceStatuses: {
      complete: [
        'complete',
        'All public APIs, algebraic laws and cross-module integration have conformance coverage on the interpreter and native AOT paths.',
      ],
      stable: [
        'stable',
        'The covered interpreter suite passes. Native parity and broader coverage require separate evidence.',
      ],
      partial: [
        'partial',
        'A subset of the API has conformance coverage. Consult the documented backend and API limitations.',
      ],
      'regression-only': [
        'regression-only',
        'Upstream defects block public API paths. Regression controls record the failing shapes and any working subset.',
      ],
      undocumented: [
        'unaudited',
        'No conformance assessment is published for this surface; consult the module documentation and tests.',
      ],
      unverified: [
        'unverified',
        'No conformance result is asserted for this surface. This is neither a passing nor a failing result.',
      ],
    },
  },
  ru: {
    skipToContent: 'Перейти к содержимому',
    homeAria: 'Verum — главная',
    browseSections: 'Разделы сайта',
    onThisPage: 'На этой странице',
    pageOptions: 'Параметры страницы',
    pageSectionsAria: 'Разделы страницы',
    breadcrumbAria: 'Навигационная цепочка',
    homeLabel: 'Главная',
    documentationLabel: 'Документация',
    studioLabel: 'Studio',
    overviewLabel: 'Обзор',
    paginationAria: 'Переходы между страницами документации',
    previous: 'Назад',
    next: 'Далее',
    readAsMarkdown: 'Открыть как Markdown ↗',
    agentIndex: 'Индекс для агентов ↗',
    footerTagline:
      'Системный язык программирования, байткод и нативное исполнение, стандартная библиотека и инструментарий верификации как единая платформа.',
    footerArchLink: 'Изучить архитектуру платформы →',
    footerNavAria: 'Навигация в подвале',
    colophonLeft: 'Проект языка Verum · Документация CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Локальный поиск',
    colophonAgent: 'Индекс для агентов ↗',
    knownLimitations: 'Известные ограничения',
    areaColumn: 'Область',
    limitationColumn: 'Ограничение',
    conformanceAriaPrefix: 'Статус соответствия',
    conformanceStatuses: {
      complete: [
        'полное покрытие',
        'Все публичные API, алгебраические законы и межмодульная интеграция покрыты тестами соответствия для интерпретатора и нативного AOT.',
      ],
      stable: [
        'стабильно',
        'Покрытый набор тестов интерпретатора проходит. Нативный паритет и расширенное покрытие требуют отдельных проверок.',
      ],
      partial: [
        'частично',
        'Тестами соответствия покрыто подмножество API. Изучите задокументированные ограничения бэкендов и интерфейсов.',
      ],
      'regression-only': [
        'только регрессии',
        'Вышестоящие дефекты блокируют публичные пути API. Регрессионные проверки фиксируют проблемные случаи и рабочее подмножество.',
      ],
      undocumented: [
        'без аудита',
        'Оценка соответствия для этой поверхности не опубликована; обратитесь к документации модуля и тестам.',
      ],
      unverified: [
        'не проверено',
        'Результат соответствия для этой поверхности не заявляется — это не является ни подтверждением, ни отказом.',
      ],
    },
  },
  uk: {
    skipToContent: 'Перейти до вмісту',
    homeAria: 'Verum — головна',
    browseSections: 'Розділи сайту',
    onThisPage: 'На цій сторінці',
    pageOptions: 'Параметри сторінки',
    pageSectionsAria: 'Розділи сторінки',
    breadcrumbAria: 'Навігаційний ланцюжок',
    homeLabel: 'Головна',
    documentationLabel: 'Документація',
    studioLabel: 'Studio',
    overviewLabel: 'Огляд',
    paginationAria: 'Переходи між сторінками документації',
    previous: 'Назад',
    next: 'Далі',
    readAsMarkdown: 'Відкрити як Markdown ↗',
    agentIndex: 'Індекс для агентів ↗',
    footerTagline:
      'Системна мова програмування, байткод і нативне виконання, стандартна бібліотека та інструментарій верифікації як єдина платформа.',
    footerArchLink: 'Ознайомитися з архітектурою платформи →',
    footerNavAria: 'Навігація в підвалі',
    colophonLeft: 'Проєкт мови Verum · Документація CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Локальний пошук',
    colophonAgent: 'Індекс для агентів ↗',
    knownLimitations: 'Відомі обмеження',
    areaColumn: 'Область',
    limitationColumn: 'Обмеження',
    conformanceAriaPrefix: 'Статус відповідності',
    conformanceStatuses: {
      complete: [
        'повне покриття',
        'Усі публічні API, алгебраїчні закони та міжмодульна інтеграція покриті тестами відповідності для інтерпретатора й нативного AOT.',
      ],
      stable: [
        'стабільно',
        'Покритий набір тестів інтерпретатора проходить. Нативний паритет і ширше покриття потребують окремих доказів.',
      ],
      partial: [
        'частково',
        'Тестами відповідності покрито підмножину API. Ознайомтеся із задокументованими обмеженнями бекендів та інтерфейсів.',
      ],
      'regression-only': [
        'лише регресії',
        'Вищестоящі дефекти блокують публічні шляхи API. Регресійні перевірки фіксують проблемні форми та робочу підмножину.',
      ],
      undocumented: [
        'без аудиту',
        'Оцінку відповідності для цієї поверхні не опубліковано; зверніться до документації модуля та тестів.',
      ],
      unverified: [
        'не перевірено',
        'Результат відповідності для цієї поверхні не заявляється — це не є ані підтвердженням, ані відмовою.',
      ],
    },
  },
  es: {
    skipToContent: 'Saltar al contenido',
    homeAria: 'Inicio de Verum',
    browseSections: 'Explorar secciones',
    onThisPage: 'En esta página',
    pageOptions: 'Opciones de página',
    pageSectionsAria: 'Secciones de la página',
    breadcrumbAria: 'Ruta de navegación',
    homeLabel: 'Inicio',
    documentationLabel: 'Documentación',
    studioLabel: 'Studio',
    overviewLabel: 'Resumen',
    paginationAria: 'Paginación de la documentación',
    previous: 'Anterior',
    next: 'Siguiente',
    readAsMarkdown: 'Leer como Markdown ↗',
    agentIndex: 'Índice para agentes ↗',
    footerTagline:
      'Un lenguaje de sistemas, plataforma de ejecución en bytecode y nativa, biblioteca estándar y herramientas de verificación diseñadas conjuntamente.',
    footerArchLink: 'Explorar la arquitectura de la plataforma →',
    footerNavAria: 'Navegación del pie de página',
    colophonLeft: 'Proyecto del lenguaje Verum · Documentación CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Búsqueda local',
    colophonAgent: 'Índice para agentes ↗',
    knownLimitations: 'Limitaciones conocidas',
    areaColumn: 'Área',
    limitationColumn: 'Limitación',
    conformanceAriaPrefix: 'Estado de conformidad',
    conformanceStatuses: {
      complete: [
        'completo',
        'Todas las API públicas, leyes algebraicas e integración entre módulos cuentan con cobertura de conformidad en el intérprete y en la compilación nativa AOT.',
      ],
      stable: [
        'estable',
        'La suite cubierta del intérprete supera las pruebas. La paridad nativa y una cobertura más amplia requieren evidencia adicional.',
      ],
      partial: [
        'parcial',
        'Un subconjunto de la API tiene cobertura de conformidad. Consulte las limitaciones documentadas de los backends y la API.',
      ],
      'regression-only': [
        'solo regresiones',
        'Defectos previos bloquean rutas de la API pública. Los controles de regresión registran los casos fallidos y el subconjunto operativo.',
      ],
      undocumented: [
        'sin auditar',
        'No se ha publicado ninguna evaluación de conformidad para esta superficie; consulte la documentación del módulo y las pruebas.',
      ],
      unverified: [
        'sin verificar',
        'No se declara ningún resultado de conformidad para esta superficie; esto no implica aprobación ni fallo.',
      ],
    },
  },
  fr: {
    skipToContent: 'Aller au contenu',
    homeAria: 'Accueil Verum',
    browseSections: 'Parcourir les sections',
    onThisPage: 'Sur cette page',
    pageOptions: 'Options de la page',
    pageSectionsAria: 'Sections de la page',
    breadcrumbAria: 'Fil d’Ariane',
    homeLabel: 'Accueil',
    documentationLabel: 'Documentation',
    studioLabel: 'Studio',
    overviewLabel: 'Aperçu',
    paginationAria: 'Pagination de la documentation',
    previous: 'Précédent',
    next: 'Suivant',
    readAsMarkdown: 'Lire en Markdown ↗',
    agentIndex: 'Index pour agents ↗',
    footerTagline:
      'Un langage système, un moteur d’exécution bytecode et natif, une bibliothèque standard et une chaîne de vérification conçus comme une seule plateforme.',
    footerArchLink: 'Explorer l’architecture de la plateforme →',
    footerNavAria: 'Navigation de pied de page',
    colophonLeft: 'Projet du langage Verum · Documentation CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Recherche locale',
    colophonAgent: 'Index pour agents ↗',
    knownLimitations: 'Limitations connues',
    areaColumn: 'Domaine',
    limitationColumn: 'Limitation',
    conformanceAriaPrefix: 'Statut de conformité',
    conformanceStatuses: {
      complete: [
        'complet',
        'Toutes les API publiques, lois algébriques et intégrations inter-modules disposent d’une couverture de conformité sur l’interpréteur et en AOT natif.',
      ],
      stable: [
        'stable',
        'La suite couverte sur l’interpréteur réussit. La parité native et une couverture plus large nécessitent des preuves distinctes.',
      ],
      partial: [
        'partiel',
        'Un sous-ensemble de l’API dispose d’une couverture de conformité. Consultez les limitations documentées des backends et de l’API.',
      ],
      'regression-only': [
        'régressions uniquement',
        'Des défauts en amont bloquent des chemins d’API publique. Les tests de régression consignent les formes défaillantes et tout sous-ensemble fonctionnel.',
      ],
      undocumented: [
        'non audité',
        'Aucune évaluation de conformité n’est publiée pour cette surface ; consultez la documentation du module et les tests.',
      ],
      unverified: [
        'non vérifié',
        'Aucun résultat de conformité n’est revendiqué pour cette surface ; cela ne constitue ni une validation ni un échec.',
      ],
    },
  },
  de: {
    skipToContent: 'Zum Inhalt springen',
    homeAria: 'Verum Startseite',
    browseSections: 'Bereiche durchsuchen',
    onThisPage: 'Auf dieser Seite',
    pageOptions: 'Seitenoptionen',
    pageSectionsAria: 'Seitenabschnitte',
    breadcrumbAria: 'Brotkrumen-Navigation',
    homeLabel: 'Startseite',
    documentationLabel: 'Dokumentation',
    studioLabel: 'Studio',
    overviewLabel: 'Überblick',
    paginationAria: 'Seitennavigation der Dokumentation',
    previous: 'Zurück',
    next: 'Weiter',
    readAsMarkdown: 'Als Markdown lesen ↗',
    agentIndex: 'Agenten-Index ↗',
    footerTagline:
      'Eine Systemprogrammiersprache, Bytecode- und native Ausführungsplattform, Standardbibliothek und Verifikations-Toolchain aus einem Guss.',
    footerArchLink: 'Plattformarchitektur erkunden →',
    footerNavAria: 'Fußzeilen-Navigation',
    colophonLeft: 'Verum-Sprachprojekt · Dokumentation CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Lokale Suche',
    colophonAgent: 'Agenten-Index ↗',
    knownLimitations: 'Bekannte Einschränkungen',
    areaColumn: 'Bereich',
    limitationColumn: 'Einschränkung',
    conformanceAriaPrefix: 'Konformitätsstatus',
    conformanceStatuses: {
      complete: [
        'vollständig',
        'Alle öffentlichen APIs, algebraischen Gesetze und modulübergreifenden Integrationen sind auf Interpreter- und nativem AOT-Pfad abgedeckt.',
      ],
      stable: [
        'stabil',
        'Die abgedeckte Interpreter-Suite besteht. Native Parität und breitere Abdeckung erfordern gesonderte Nachweise.',
      ],
      partial: [
        'teilweise',
        'Eine Teilmenge der API ist durch Konformitätstests abgedeckt. Beachten Sie die dokumentierten Backend- und API-Einschränkungen.',
      ],
      'regression-only': [
        'nur Regressionen',
        'Vorgelagerte Defekte blockieren öffentliche API-Pfade. Regressionskontrollen dokumentieren fehlerhafte Formen und funktionierende Teilmengen.',
      ],
      undocumented: [
        'nicht auditiert',
        'Für diese Oberfläche liegt keine Konformitätsbewertung vor; konsultieren Sie Moduldokumentation und Tests.',
      ],
      unverified: [
        'unverifiziert',
        'Für diese Oberfläche wird kein Konformitätsergebnis zugesichert; dies stellt weder ein Bestehen noch ein Fehlschlagen dar.',
      ],
    },
  },
  ja: {
    skipToContent: '本文へスキップ',
    homeAria: 'Verum ホーム',
    browseSections: 'セクション一覧',
    onThisPage: 'このページの内容',
    pageOptions: 'ページオプション',
    pageSectionsAria: 'ページ内セクション',
    breadcrumbAria: 'パンくずリスト',
    homeLabel: 'ホーム',
    documentationLabel: 'ドキュメント',
    studioLabel: 'Studio',
    overviewLabel: '概要',
    paginationAria: 'ドキュメントのページ移動',
    previous: '前へ',
    next: '次へ',
    readAsMarkdown: 'Markdown で表示 ↗',
    agentIndex: 'エージェント用インデックス ↗',
    footerTagline:
      'システムプログラミング言語、バイトコードおよびネイティブ実行基盤、標準ライブラリ、検証ツールチェーンを一体設計したプラットフォーム。',
    footerArchLink: 'プラットフォームアーキテクチャを見る →',
    footerNavAria: 'フッターナビゲーション',
    colophonLeft: 'Verum Language Project · ドキュメント CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'ローカル検索',
    colophonAgent: 'エージェント用インデックス ↗',
    knownLimitations: '既知の制限事項',
    areaColumn: '領域',
    limitationColumn: '制限事項',
    conformanceAriaPrefix: '適合性ステータス',
    conformanceStatuses: {
      complete: [
        '完全準拠',
        'すべての公開 API、代数的法則、モジュール間統合について、インタプリタおよびネイティブ AOT 経路で適合性テストが網羅されています。',
      ],
      stable: [
        '安定',
        '対象となるインタプリタテストスイートに合格しています。ネイティブパリティおよびより広いカバレッジには別途検証が必要です。',
      ],
      partial: [
        '部分対応',
        'API の一部サブセットが適合性テストでカバーされています。ドキュメント記載のバックエンドおよび API の制限事項を確認してください。',
      ],
      'regression-only': [
        'リグレッションのみ',
        '上流の不具合により公開 API 経路がブロックされています。リグレッションテストに失敗ケースと動作するサブセットが記録されています。',
      ],
      undocumented: [
        '未監査',
        'この領域の適合性評価は公開されていません。モジュールのドキュメントとテストを参照してください。',
      ],
      unverified: [
        '未検証',
        'この領域の適合性結果は表明されていません。合格・不合格のいずれを示すものでもありません。',
      ],
    },
  },
  zh: {
    skipToContent: '跳至正文',
    homeAria: 'Verum 首页',
    browseSections: '浏览栏目',
    onThisPage: '本页目录',
    pageOptions: '页面选项',
    pageSectionsAria: '页面章节',
    breadcrumbAria: '面包屑导航',
    homeLabel: '首页',
    documentationLabel: '文档',
    studioLabel: 'Studio',
    overviewLabel: '概览',
    paginationAria: '文档翻页',
    previous: '上一页',
    next: '下一页',
    readAsMarkdown: '以 Markdown 阅读 ↗',
    agentIndex: '智能体索引 ↗',
    footerTagline:
      '一体化设计的系统编程语言、字节码与原生执行引擎、标准库以及形式化验证工具链平台。',
    footerArchLink: '查看平台架构 →',
    footerNavAria: '页脚导航',
    colophonLeft: 'Verum 语言项目 · 文档采用 CC-BY-4.0 许可',
    colophonStudio: 'Verum Studio',
    colophonSearch: '本地搜索',
    colophonAgent: '智能体索引 ↗',
    knownLimitations: '已知限制',
    areaColumn: '范围',
    limitationColumn: '限制说明',
    conformanceAriaPrefix: '一致性状态',
    conformanceStatuses: {
      complete: [
        '完整覆盖',
        '所有公开 API、代数定律与跨模块集成均已在解释器和原生 AOT 路径上完成一致性测试覆盖。',
      ],
      stable: [
        '稳定',
        '已覆盖的解释器测试套件全部通过。原生路径一致性与更广泛的覆盖仍需独立验证证据。',
      ],
      partial: [
        '部分覆盖',
        '部分 API 子集具备一致性测试覆盖。请参阅文档中记录的后端与 API 限制。',
      ],
      'regression-only': [
        '仅回归测试',
        '上游缺陷阻塞了公开 API 路径。回归用例记录了失败形态及可用的子集。',
      ],
      undocumented: [
        '未审计',
        '该接口尚未发布一致性评估；请参阅模块文档与测试套件。',
      ],
      unverified: [
        '未验证',
        '该接口未声明一致性结论，既不代表通过也不代表失败。',
      ],
    },
  },
  'pt-br': {
    skipToContent: 'Pular para o conteúdo',
    homeAria: 'Página inicial do Verum',
    browseSections: 'Explorar seções',
    onThisPage: 'Nesta página',
    pageOptions: 'Opções da página',
    pageSectionsAria: 'Seções da página',
    breadcrumbAria: 'Trilha de navegação',
    homeLabel: 'Início',
    documentationLabel: 'Documentação',
    studioLabel: 'Studio',
    overviewLabel: 'Visão geral',
    paginationAria: 'Paginação da documentação',
    previous: 'Anterior',
    next: 'Próximo',
    readAsMarkdown: 'Ler como Markdown ↗',
    agentIndex: 'Índice para agentes ↗',
    footerTagline:
      'Uma linguagem de sistemas, plataforma de execução em bytecode e nativa, biblioteca padrão e ferramentas de verificação projetadas em conjunto.',
    footerArchLink: 'Explorar a arquitetura da plataforma →',
    footerNavAria: 'Navegação do rodapé',
    colophonLeft: 'Projeto da linguagem Verum · Documentação CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Busca local',
    colophonAgent: 'Índice para agentes ↗',
    knownLimitations: 'Limitações conhecidas',
    areaColumn: 'Área',
    limitationColumn: 'Limitação',
    conformanceAriaPrefix: 'Status de conformidade',
    conformanceStatuses: {
      complete: [
        'completo',
        'Todas as APIs públicas, leis algébricas e integrações entre módulos possuem cobertura de conformidade no interpretador e na compilação nativa AOT.',
      ],
      stable: [
        'estável',
        'A suíte coberta do interpretador passa nos testes. A paridade nativa e uma cobertura mais ampla exigem evidências separadas.',
      ],
      partial: [
        'parcial',
        'Um subconjunto da API possui cobertura de conformidade. Consulte as limitações documentadas dos backends e da API.',
      ],
      'regression-only': [
        'somente regressões',
        'Defeitos anteriores bloqueiam caminhos da API pública. Os controles de regressão registram os casos com falha e qualquer subconjunto funcional.',
      ],
      undocumented: [
        'não auditado',
        'Nenhuma avaliação de conformidade foi publicada para esta superfície; consulte a documentação do módulo e os testes.',
      ],
      unverified: [
        'não verificado',
        'Nenhum resultado de conformidade é declarado para esta superfície. Isso não representa aprovação nem falha.',
      ],
    },
  },
  ko: {
    skipToContent: '본문으로 건너뛰기',
    homeAria: 'Verum 홈',
    browseSections: '섹션 둘러보기',
    onThisPage: '이 페이지의 목차',
    pageOptions: '페이지 옵션',
    pageSectionsAria: '페이지 섹션',
    breadcrumbAria: '탐색 경로',
    homeLabel: '홈',
    documentationLabel: '문서',
    studioLabel: 'Studio',
    overviewLabel: '개요',
    paginationAria: '문서 페이지 이동',
    previous: '이전',
    next: '다음',
    readAsMarkdown: 'Markdown으로 보기 ↗',
    agentIndex: '에이전트 색인 ↗',
    footerTagline:
      '시스템 프로그래밍 언어, 바이트코드 및 네이티브 실행 플랫폼, 표준 라이브러리, 검증 도구 체인을 하나로 설계한 통합 플랫폼입니다.',
    footerArchLink: '플랫폼 아키텍처 살펴보기 →',
    footerNavAria: '바닥글 탐색',
    colophonLeft: 'Verum 언어 프로젝트 · 문서 CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: '로컬 검색',
    colophonAgent: '에이전트 색인 ↗',
    knownLimitations: '알려진 제한 사항',
    areaColumn: '영역',
    limitationColumn: '제한 사항',
    conformanceAriaPrefix: '적합성 상태',
    conformanceStatuses: {
      complete: [
        '완전 지원',
        '모든 공개 API, 대수적 법칙 및 모듈 간 통합이 인터프리터와 네이티브 AOT 경로 모두에서 적합성 테스트로 검증되었습니다.',
      ],
      stable: [
        '안정',
        '대상 인터프리터 테스트 스위트를 통과했습니다. 네이티브 동등성과 더 넓은 범위의 검증에는 별도의 근거가 필요합니다.',
      ],
      partial: [
        '부분 지원',
        'API의 일부 하위 집합이 적합성 테스트로 검증되었습니다. 문서화된 백엔드 및 API 제한 사항을 확인하세요.',
      ],
      'regression-only': [
        '회귀 테스트 전용',
        '상위 결함으로 인해 공개 API 경로가 차단되어 있습니다. 회귀 테스트에 실패 사례와 동작하는 하위 집합이 기록되어 있습니다.',
      ],
      undocumented: [
        '미감사',
        '이 영역에 대해 공개된 적합성 평가가 없습니다. 모듈 문서와 테스트를 참조하세요.',
      ],
      unverified: [
        '미검증',
        '이 영역에 대한 적합성 결과는 주장되지 않으며, 통과 또는 실패를 의미하지 않습니다.',
      ],
    },
  },
  'zh-tw': {
    skipToContent: '跳至正文',
    homeAria: 'Verum 首頁',
    browseSections: '瀏覽章節',
    onThisPage: '本頁目錄',
    pageOptions: '頁面選項',
    pageSectionsAria: '頁面章節',
    breadcrumbAria: '麵包屑導覽',
    homeLabel: '首頁',
    documentationLabel: '文件',
    studioLabel: 'Studio',
    overviewLabel: '概覽',
    paginationAria: '文件分頁導覽',
    previous: '上一頁',
    next: '下一頁',
    readAsMarkdown: '以 Markdown 閱讀 ↗',
    agentIndex: '代理程式索引 ↗',
    footerTagline:
      '一體化設計的系統程式語言、位元組碼與原生執行平台、標準函式庫以及驗證工具鏈。',
    footerArchLink: '探索平台架構 →',
    footerNavAria: '頁尾導覽',
    colophonLeft: 'Verum 語言專案 · 文件採用 CC-BY-4.0 授權',
    colophonStudio: 'Verum Studio',
    colophonSearch: '本機搜尋',
    colophonAgent: '代理程式索引 ↗',
    knownLimitations: '已知限制',
    areaColumn: '範圍',
    limitationColumn: '限制說明',
    conformanceAriaPrefix: '一致性狀態',
    conformanceStatuses: {
      complete: [
        '完整覆蓋',
        '所有公開 API、代數定律與跨模組整合皆已在直譯器與原生 AOT 路徑上完成一致性測試覆蓋。',
      ],
      stable: [
        '穩定',
        '已涵蓋的直譯器測試套件全部通過。原生路徑對等性與更廣泛的覆蓋仍需獨立驗證證據。',
      ],
      partial: [
        '部分覆蓋',
        '部分 API 子集具備一致性測試覆蓋。請參閱文件中記錄的後端與 API 限制。',
      ],
      'regression-only': [
        '僅回歸測試',
        '上游缺陷阻礙了公開 API 路徑。回歸測試記錄了失敗形態與可運作的子集。',
      ],
      undocumented: [
        '未稽核',
        '此介面尚未發布一致性評估；請參閱模組文件與測試套件。',
      ],
      unverified: [
        '未驗證',
        '此介面未宣告一致性結論，既不代表通過也不代表失敗。',
      ],
    },
  },
  pl: {
    skipToContent: 'Przejdź do treści',
    homeAria: 'Strona główna Verum',
    browseSections: 'Przeglądaj sekcje',
    onThisPage: 'Na tej stronie',
    pageOptions: 'Opcje strony',
    pageSectionsAria: 'Sekcje strony',
    breadcrumbAria: 'Ścieżka nawigacji',
    homeLabel: 'Strona główna',
    documentationLabel: 'Dokumentacja',
    studioLabel: 'Studio',
    overviewLabel: 'Przegląd',
    paginationAria: 'Paginacja dokumentacji',
    previous: 'Poprzednia',
    next: 'Następna',
    readAsMarkdown: 'Czytaj jako Markdown ↗',
    agentIndex: 'Indeks dla agentów ↗',
    footerTagline:
      'Język programowania systemowego, platforma uruchomieniowa bajtkodu i kodu natywnego, biblioteka standardowa oraz narzędzia weryfikacji zaprojektowane jako całość.',
    footerArchLink: 'Poznaj architekturę platformy →',
    footerNavAria: 'Nawigacja w stopce',
    colophonLeft: 'Projekt języka Verum · Dokumentacja CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Wyszukiwanie lokalne',
    colophonAgent: 'Indeks dla agentów ↗',
    knownLimitations: 'Znane ograniczenia',
    areaColumn: 'Obszar',
    limitationColumn: 'Ograniczenie',
    conformanceAriaPrefix: 'Status zgodności',
    conformanceStatuses: {
      complete: [
        'pełne',
        'Wszystkie publiczne API, prawa algebraiczne oraz integracja między modułami mają pokrycie testami zgodności w interpreterze i natywnej ścieżce AOT.',
      ],
      stable: [
        'stabilne',
        'Pokryty zestaw testów interpretera przechodzi pomyślnie. Równoważność natywna i szersze pokrycie wymagają osobnych dowodów.',
      ],
      partial: [
        'częściowe',
        'Podzbiór API posiada pokrycie testami zgodności. Zapoznaj się z udokumentowanymi ograniczeniami backendów i API.',
      ],
      'regression-only': [
        'tylko regresje',
        'Wcześniejsze defekty blokują ścieżki publicznego API. Testy regresyjne dokumentują błędne przypadki oraz działający podzbiór.',
      ],
      undocumented: [
        'nieaudytowane',
        'Dla tej powierzchni nie opublikowano oceny zgodności; sprawdź dokumentację modułu oraz testy.',
      ],
      unverified: [
        'niezweryfikowane',
        'Dla tej powierzchni nie deklaruje się wyniku zgodności — nie oznacza to ani zaliczenia, ani niepowodzenia.',
      ],
    },
  },
  it: {
    skipToContent: 'Vai al contenuto',
    homeAria: 'Home di Verum',
    browseSections: 'Esplora sezioni',
    onThisPage: 'In questa pagina',
    pageOptions: 'Opzioni pagina',
    pageSectionsAria: 'Sezioni della pagina',
    breadcrumbAria: 'Percorso di navigazione',
    homeLabel: 'Home',
    documentationLabel: 'Documentazione',
    studioLabel: 'Studio',
    overviewLabel: 'Panoramica',
    paginationAria: 'Paginazione della documentazione',
    previous: 'Precedente',
    next: 'Successivo',
    readAsMarkdown: 'Leggi come Markdown ↗',
    agentIndex: 'Indice per agenti ↗',
    footerTagline:
      'Un linguaggio di sistema, una piattaforma di esecuzione bytecode e nativa, una libreria standard e una toolchain di verifica progettati insieme.',
    footerArchLink: 'Esplora l’architettura della piattaforma →',
    footerNavAria: 'Navigazione del piè di pagina',
    colophonLeft: 'Progetto del linguaggio Verum · Documentazione CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Ricerca locale',
    colophonAgent: 'Indice per agenti ↗',
    knownLimitations: 'Limitazioni note',
    areaColumn: 'Area',
    limitationColumn: 'Limitazione',
    conformanceAriaPrefix: 'Stato di conformità',
    conformanceStatuses: {
      complete: [
        'completo',
        'Tutte le API pubbliche, le leggi algebriche e l’integrazione tra moduli dispongono di copertura di conformità sull’interprete e sul percorso AOT nativo.',
      ],
      stable: [
        'stabile',
        'La suite coperta dall’interprete supera i test. La parità nativa e una copertura più ampia richiedono verifiche separate.',
      ],
      partial: [
        'parziale',
        'Un sottoinsieme delle API dispone di copertura di conformità. Consulta le limitazioni documentate dei backend e delle API.',
      ],
      'regression-only': [
        'solo regressioni',
        'Difetti a monte bloccano percorsi dell’API pubblica. I controlli di regressione documentano i casi non funzionanti e il sottoinsieme operativo.',
      ],
      undocumented: [
        'non auditato',
        'Nessuna valutazione di conformità è pubblicata per questa superficie; consulta la documentazione del modulo e i test.',
      ],
      unverified: [
        'non verificato',
        'Nessun risultato di conformità è dichiarato per questa superficie; ciò non implica né superamento né fallimento.',
      ],
    },
  },
  tr: {
    skipToContent: 'İçeriğe atla',
    homeAria: 'Verum ana sayfa',
    browseSections: 'Bölümlere göz at',
    onThisPage: 'Bu sayfada',
    pageOptions: 'Sayfa seçenekleri',
    pageSectionsAria: 'Sayfa bölümleri',
    breadcrumbAria: 'Gezinme yolu',
    homeLabel: 'Ana sayfa',
    documentationLabel: 'Belgeler',
    studioLabel: 'Studio',
    overviewLabel: 'Genel bakış',
    paginationAria: 'Belge sayfalama',
    previous: 'Önceki',
    next: 'Sonraki',
    readAsMarkdown: 'Markdown olarak oku ↗',
    agentIndex: 'Ajan dizini ↗',
    footerTagline:
      'Birlikte tasarlanmış bir sistem programlama dili, bayt kodu ve yerel yürütme platformu, standart kütüphane ve doğrulama araç zinciri.',
    footerArchLink: 'Platform mimarisini inceleyin →',
    footerNavAria: 'Alt bilgi gezinmesi',
    colophonLeft: 'Verum Dil Projesi · Belgeler CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Yerel arama',
    colophonAgent: 'Ajan dizini ↗',
    knownLimitations: 'Bilinen sınırlamalar',
    areaColumn: 'Alan',
    limitationColumn: 'Sınırlama',
    conformanceAriaPrefix: 'Uyumluluk durumu',
    conformanceStatuses: {
      complete: [
        'tam',
        'Tüm genel API’ler, cebirsel yasalar ve modüller arası entegrasyon hem yorumlayıcı hem de yerel AOT yollarında uyumluluk testleriyle kapsanmaktadır.',
      ],
      stable: [
        'kararlı',
        'Kapsanan yorumlayıcı test paketi başarılıdır. Yerel denklik ve daha geniş kapsam ayrı kanıt gerektirir.',
      ],
      partial: [
        'kısmi',
        'API’nin bir alt kümesi uyumluluk kapsamına sahiptir. Belgelenmiş arka uç ve API sınırlamalarını inceleyin.',
      ],
      'regression-only': [
        'yalnızca regresyon',
        'Üst akış hataları genel API yollarını engellemektedir. Regresyon kontrolleri başarısız biçimleri ve çalışan alt kümeyi kaydeder.',
      ],
      undocumented: [
        'denetlenmemiş',
        'Bu yüzey için yayımlanmış bir uyumluluk değerlendirmesi yoktur; modül belgelerine ve testlere başvurun.',
      ],
      unverified: [
        'doğrulanmamış',
        'Bu yüzey için hiçbir uyumluluk sonucu beyan edilmemiştir. Bu ne geçme ne de kalma sonucudur.',
      ],
    },
  },
  vi: {
    skipToContent: 'Chuyển đến nội dung chính',
    homeAria: 'Trang chủ Verum',
    browseSections: 'Duyệt các mục',
    onThisPage: 'Trên trang này',
    pageOptions: 'Tùy chọn trang',
    pageSectionsAria: 'Các mục trong trang',
    breadcrumbAria: 'Đường dẫn điều hướng',
    homeLabel: 'Trang chủ',
    documentationLabel: 'Tài liệu',
    studioLabel: 'Studio',
    overviewLabel: 'Tổng quan',
    paginationAria: 'Phân trang tài liệu',
    previous: 'Trước',
    next: 'Tiếp',
    readAsMarkdown: 'Đọc dưới dạng Markdown ↗',
    agentIndex: 'Chỉ mục cho tác tử ↗',
    footerTagline:
      'Ngôn ngữ lập trình hệ thống, nền tảng thực thi bytecode và mã gốc, thư viện chuẩn cùng chuỗi công cụ kiểm chứng được thiết kế đồng bộ.',
    footerArchLink: 'Khám phá kiến trúc nền tảng →',
    footerNavAria: 'Điều hướng chân trang',
    colophonLeft: 'Dự án ngôn ngữ Verum · Tài liệu CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Tìm kiếm cục bộ',
    colophonAgent: 'Chỉ mục cho tác tử ↗',
    knownLimitations: 'Giới hạn đã biết',
    areaColumn: 'Phạm vi',
    limitationColumn: 'Giới hạn',
    conformanceAriaPrefix: 'Trạng thái tuân thủ',
    conformanceStatuses: {
      complete: [
        'đầy đủ',
        'Tất cả API công khai, các định luật đại số và tích hợp liên mô-đun đều có kiểm thử tuân thủ trên cả trình thông dịch và đường dẫn AOT gốc.',
      ],
      stable: [
        'ổn định',
        'Bộ kiểm thử trình thông dịch được bao phủ đều đạt. Tính tương đương mã gốc và phạm vi rộng hơn cần bằng chứng riêng.',
      ],
      partial: [
        'một phần',
        'Một tập con của API có kiểm thử tuân thủ. Tham khảo các giới hạn đã được ghi nhận của backend và API.',
      ],
      'regression-only': [
        'chỉ hồi quy',
        'Các lỗi thượng nguồn đang chặn các đường dẫn API công khai. Kiểm thử hồi quy ghi nhận các trường hợp lỗi và tập con hoạt động được.',
      ],
      undocumented: [
        'chưa kiểm toán',
        'Chưa có đánh giá tuân thủ nào được công bố cho bề mặt này; hãy tham khảo tài liệu mô-đun và bộ kiểm thử.',
      ],
      unverified: [
        'chưa kiểm chứng',
        'Không khẳng định kết quả tuân thủ nào cho bề mặt này. Đây không phải là kết quả đạt hay không đạt.',
      ],
    },
  },
  id: {
    skipToContent: 'Langsung ke konten',
    homeAria: 'Beranda Verum',
    browseSections: 'Telusuri bagian',
    onThisPage: 'Di halaman ini',
    pageOptions: 'Opsi halaman',
    pageSectionsAria: 'Bagian halaman',
    breadcrumbAria: 'Jejak navigasi',
    homeLabel: 'Beranda',
    documentationLabel: 'Dokumentasi',
    studioLabel: 'Studio',
    overviewLabel: 'Ringkasan',
    paginationAria: 'Paginasi dokumentasi',
    previous: 'Sebelumnya',
    next: 'Berikutnya',
    readAsMarkdown: 'Baca sebagai Markdown ↗',
    agentIndex: 'Indeks agen ↗',
    footerTagline:
      'Bahasa pemrograman sistem, platform eksekusi bytecode dan natif, pustaka standar, serta rangkaian alat verifikasi yang dirancang secara terpadu.',
    footerArchLink: 'Tinjau arsitektur platform →',
    footerNavAria: 'Navigasi footer',
    colophonLeft: 'Proyek Bahasa Verum · Dokumentasi CC-BY-4.0',
    colophonStudio: 'Verum Studio',
    colophonSearch: 'Pencarian lokal',
    colophonAgent: 'Indeks agen ↗',
    knownLimitations: 'Keterbatasan yang diketahui',
    areaColumn: 'Area',
    limitationColumn: 'Keterbatasan',
    conformanceAriaPrefix: 'Status kesesuaian',
    conformanceStatuses: {
      complete: [
        'lengkap',
        'Seluruh API publik, hukum aljabar, dan integrasi lintas modul memiliki cakupan uji kesesuaian pada jalur interpreter maupun AOT natif.',
      ],
      stable: [
        'stabil',
        'Rangkaian uji interpreter yang tercakup lulus. Paritas natif dan cakupan lebih luas memerlukan bukti terpisah.',
      ],
      partial: [
        'parsial',
        'Sebagian subset API memiliki cakupan kesesuaian. Periksa keterbatasan backend dan API yang terdokumentasi.',
      ],
      'regression-only': [
        'hanya regresi',
        'Cacat hulu menghambat jalur API publik. Kontrol regresi mencatat bentuk kegagalan dan subset yang berfungsi.',
      ],
      undocumented: [
        'belum diaudit',
        'Belum ada penilaian kesesuaian yang dipublikasikan untuk permukaan ini; rujuk dokumentasi modul dan pengujiannya.',
      ],
      unverified: [
        'belum diverifikasi',
        'Tidak ada hasil kesesuaian yang dinyatakan untuk permukaan ini. Hal ini bukan hasil lulus maupun gagal.',
      ],
    },
  },
};
