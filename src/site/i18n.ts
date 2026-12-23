// Logical document paths have no trailing slash. Published directory
// URLs must match the Pages route on the first request.
export const TRAILING_SLASH = true;

export function pageHref(route: string): string {
  return TRAILING_SLASH && !route.endsWith('/') && !route.endsWith('.html') ? route + '/' : route;
}

export const SUPPORTED_LOCALES = ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'] as const;
export type SiteLocale = (typeof SUPPORTED_LOCALES)[number];
export const TRANSLATED_LOCALES = ['ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'] as const;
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
};

export function resolveLocale(raw?: string | null): SiteLocale {
  if (!raw) return 'en';
  const primary = raw.toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(primary) ? (primary as SiteLocale) : 'en';
}

export function localeFromRoute(routePath?: string | null): SiteLocale {
  if (!routePath) return 'en';
  for (const loc of TRANSLATED_LOCALES) {
    if (routePath === `/${loc}` || routePath.startsWith(`/${loc}/`)) return loc;
  }
  return 'en';
}

export function localePrefix(locale: SiteLocale): string {
  return locale === 'en' ? '' : `/${locale}`;
}

export function stripLocalePrefix(route: string): string {
  for (const loc of TRANSLATED_LOCALES) {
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
};
