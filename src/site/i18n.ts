export type SiteLocale = 'en' | 'ru';

export function resolveLocale(raw?: string | null): SiteLocale {
  return raw?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

export function localePrefix(locale: SiteLocale): string {
  return locale === 'ru' ? '/ru' : '';
}

export function localizeRoute(route: string, locale: SiteLocale): string {
  if (locale === 'en') return route;
  if (route === '/') return '/ru';
  return route.startsWith('/ru') ? route : `/ru${route}`;
}

export interface SiteStrings {
  skipToContent: string;
  homeAria: string;
  mainNavAria: string;
  mobileNavTitle: string;
  openNav: string;
  browseSections: string;
  inThisSection: string;
  mobileDocNavAria: string;
  docSectionsAria: string;
  onThisPage: string;
  pageOptions: string;
  pageSectionsAria: string;
  breadcrumbAria: string;
  homeLabel: string;
  documentationLabel: string;
  studioLabel: string;
  previous: string;
  next: string;
  readAsMarkdown: string;
  agentIndex: string;
  searchTooltip: string;
  searchAria: string;
  searchButtonFull: string;
  themeLabel: string;
  themeChoose: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  themeCurrent: string;
  localeAria: string;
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
  conformanceStatuses: Record<string, [string, string]>;
}

export const SITE_STRINGS: Record<SiteLocale, SiteStrings> = {
  en: {
    skipToContent: 'Skip to content',
    homeAria: 'Verum home',
    mainNavAria: 'Main navigation',
    mobileNavTitle: 'Navigation',
    openNav: 'Open navigation',
    browseSections: 'Browse sections',
    inThisSection: 'In this section',
    mobileDocNavAria: 'Mobile documentation sections',
    docSectionsAria: 'Documentation sections',
    onThisPage: 'On this page',
    pageOptions: 'Page options',
    pageSectionsAria: 'Page sections',
    breadcrumbAria: 'Breadcrumb',
    homeLabel: 'Home',
    documentationLabel: 'Documentation',
    studioLabel: 'Studio',
    previous: 'Previous',
    next: 'Next',
    readAsMarkdown: 'Read as Markdown ↗',
    agentIndex: 'Agent index ↗',
    searchTooltip: 'Search documentation (/)',
    searchAria: 'Search documentation',
    searchButtonFull: 'Search all documentation',
    themeLabel: 'Color theme',
    themeChoose: 'Choose color theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    themeCurrent: 'current',
    localeAria: 'Language',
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
    mainNavAria: 'Основная навигация',
    mobileNavTitle: 'Навигация',
    openNav: 'Открыть навигацию',
    browseSections: 'Разделы сайта',
    inThisSection: 'В этом разделе',
    mobileDocNavAria: 'Разделы документации',
    docSectionsAria: 'Разделы документации',
    onThisPage: 'На этой странице',
    pageOptions: 'Параметры страницы',
    pageSectionsAria: 'Разделы страницы',
    breadcrumbAria: 'Навигационная цепочка',
    homeLabel: 'Главная',
    documentationLabel: 'Документация',
    studioLabel: 'Studio',
    previous: 'Назад',
    next: 'Далее',
    readAsMarkdown: 'Открыть как Markdown ↗',
    agentIndex: 'Индекс для агентов ↗',
    searchTooltip: 'Поиск по документации (/)',
    searchAria: 'Поиск по документации',
    searchButtonFull: 'Искать по всей документации',
    themeLabel: 'Тема оформления',
    themeChoose: 'Выбрать тему оформления',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    themeSystem: 'Системная',
    themeCurrent: 'текущая',
    localeAria: 'Язык интерфейса',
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
};
