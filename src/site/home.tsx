import React from 'react';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { Button, Link } from '@omnitron-dev/prism/ui';
import { ArrowRightIcon, ArrowUpRightIcon } from '@omnitron-dev/prism/icons';
import { StudioGallery } from './studio-gallery.tsx';
import { VerumArchitectureModel } from './verum-architecture.tsx';
import { localizeRoute, resolveLocale, type SiteLocale } from './i18n.ts';
import { EXTRA_CLI_EXAMPLES, EXTRA_HOME_COPY } from './home-locales.ts';

export interface HomeCopy {
  h1Line1: string;
  h1Em: string;
  heroLead: string;
  ctaStart: string;
  ctaTour: string;
  scriptLink: string;
  diagramMeta: string;
  diagramTitle: string;
  node1Tag: string;
  node1Title: string;
  node1Desc: string;
  node2Tag: string;
  node2Title: string;
  node2Desc: string;
  tier0Tag: string;
  tier0Title: string;
  tier0Desc: string;
  tier1Tag: string;
  tier1Title: string;
  tier1Desc: string;
  proofsTag: string;
  proofsTitle: string;
  proofsDesc: string;
  tool1Tag: string;
  tool1Title: string;
  tool1Desc: string;
  tool2Tag: string;
  tool2Title: string;
  tool2Desc: string;
  shortcutsAria: string;
  shortcuts: readonly (readonly [string, string, string])[];
  layersEyebrow: string;
  layersTitle: string;
  layersLead: string;
  layers: readonly (readonly [string, string, string, string, string])[];
  surfaceEyebrow: string;
  surfaceTitle: string;
  surfaceDesc1: string;
  surfaceDesc2: string;
  surfaceDesc3: string;
  sourceLabel: string;
  cliLabel: string;
  surfaceNote1: string;
  surfaceNoteGrammar: string;
  surfaceNote2: string;
  surfaceNoteTiers: string;
  surfaceNote3: string;
  surfaceNoteLimits: string;
  surfaceNote4: string;
  studioEyebrow: string;
  studioTitle: string;
  studioLead: string;
  studioCta: string;
  specEyebrow: string;
  specTitle: string;
  specLead: string;
  tracksEyebrow: string;
  tracksTitle: string;
  tracks: readonly (readonly [string, string, string, string])[];
  lumenTag: string;
  lumenText: string;
  lumenLink: string;
}

const HOME_COPY: Record<SiteLocale, HomeCopy> = {
  en: {
    h1Line1: 'From scripts',
    h1Em: 'to systems.',
    heroLead: 'Verum is a statically typed language for scripting and systems programming. Run a single file without a project, check function contracts, and build native applications with LLVM.',
    ctaStart: 'Install Verum',
    ctaTour: 'Language tour',
    scriptLink: 'Script guide',
    diagramMeta: 'Execution and verification',
    diagramTitle: 'How Verum works',
    node1Tag: 'Source',
    node1Title: 'Script or application',
    node1Desc: 'Type checking, references and explicit dependencies',
    node2Tag: 'Compilation',
    node2Title: 'Verum bytecode',
    node2Desc: 'The interpreter and the native compiler share one representation.',
    tier0Tag: 'TIER 0',
    tier0Title: 'Interpreter',
    tier0Desc: 'Run a script',
    tier1Tag: 'TIER 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Native code',
    proofsTag: 'Verification',
    proofsTitle: 'Proof kernel',
    proofsDesc: 'Check proofs',
    tool1Tag: 'Workspace',
    tool1Title: 'Verum Studio',
    tool1Desc: 'Edit, run and inspect proofs',
    tool2Tag: 'Libraries',
    tool2Title: 'Standard library',
    tool2Desc: 'Collections, files and networking',
    shortcutsAria: 'Documentation shortcuts',
    shortcuts: [
      ['01 · Start', 'Install & first program', '/docs/getting-started/first-hour'],
      ['02 · Language', 'Types, CBGR & contexts', '/docs/language/overview'],
      ['03 · Studio', 'Inspect workspace & proofs', '/studio'],
      ['04 · Reference', 'EBNF grammar & CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // PLATFORM LAYERS',
    layersTitle: 'From types to execution',
    layersLead: 'What belongs in a type, what goes in a contract, and what does the runtime check?',
    layers: [
      [
        '01',
        'Data types',
        'Refinements',
        'Define records and variants, then match on each case. Use refinements to restrict a value to a range.',
        '/docs/language/overview',
      ],
      [
        '02',
        'References',
        'CBGR',
        'The runtime checks &T. With &checked T, the compiler must establish that the borrow is safe.',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Contexts',
        'Dependencies',
        'Declare services such as a logger with using. Supply a different implementation in tests with provide.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Contracts',
        'Verification',
        'Use requires to state what must hold before a call and ensures to describe the result, such as the new balance.',
        '/docs/category/verification',
      ],
      [
        '05',
        'Execution',
        'VBC and LLVM',
        'The interpreter runs VBC bytecode. For native builds, the compiler translates the same bytecode to machine code through LLVM.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Diagnostics',
        'If a call passes an argument of the wrong type, follow the diagnostic to the call site.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // FUNCTION CONTRACTS',
    surfaceTitle: 'The contract for a debit',
    surfaceDesc1: 'The two ',
    surfaceDesc2: ' clauses require a positive amount no greater than the balance. ',
    surfaceDesc3: ' states the exact balance after the debit.',
    sourceLabel: 'VERUM SOURCE // src/ledger.vr',
    cliLabel: 'TOOLCHAIN // CLI WORKFLOW',
    surfaceNote1: 'Syntax conforms to ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Inspect ',
    surfaceNoteTiers: 'runtime tiers',
    surfaceNote3: ' and ',
    surfaceNoteLimits: 'current implementation limits',
    surfaceNote4: ' before selecting an execution target.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Inside Verum Studio',
    studioLead: 'Open a local project in your browser. Inspect compiler diagnostics and trace proof results back to the source.',
    studioCta: 'Full Studio overview',
    specEyebrow: '04 // ARCHITECTURAL GUARANTEES',
    specTitle: 'When do checks run?',
    specLead: 'Compare &T, &checked T and &unsafe T. The other tabs cover execution, native platforms and contexts.',
    tracksEyebrow: '05 // FURTHER READING',
    tracksTitle: 'Where to go next',
    tracks: [
      [
        'TUTORIALS',
        'Two small projects',
        'Count lines, words and bytes in a file, or write a parser for arithmetic expressions.',
        '/docs/tutorials',
      ],
      [
        'ARCHITECTURE',
        'Module boundaries in ATS-V',
        'Use @arch_module to declare what a module needs and which capabilities it exposes.',
        '/docs/architecture-types',
      ],
      [
        'BLOG',
        'Who checks the tests?',
        'How do you check a change when the same AI agent wrote both the code and the tests?',
        '/blog',
      ],
    ],
    lumenTag: 'BUILT ON LUMEN & PRISM',
    lumenText: 'Pagefind searches the selected language in your browser. The documentation is also available in Markdown.',
    lumenLink: 'Agent index (/llms.txt) ↗',
  },
  ru: {
    h1Line1: 'От скрипта',
    h1Em: 'до системы.',
    heroLead: 'Verum — скриптовый и системный язык со статической типизацией. Запускайте один файл без настройки проекта, проверяйте контракты функций и собирайте нативные приложения с LLVM.',
    ctaStart: 'Установить Verum',
    ctaTour: 'Обзор языка',
    scriptLink: 'Как писать скрипты',
    diagramMeta: 'Исполнение и проверка',
    diagramTitle: 'Как работает Verum',
    node1Tag: 'Исходный код',
    node1Title: 'Скрипт или приложение',
    node1Desc: 'Проверка типов, ссылок и явных зависимостей',
    node2Tag: 'Компиляция',
    node2Title: 'Байткод Verum',
    node2Desc: 'Общее представление для интерпретатора и нативного компилятора.',
    tier0Tag: 'УРОВЕНЬ 0',
    tier0Title: 'Интерпретатор',
    tier0Desc: 'Запуск скрипта',
    tier1Tag: 'УРОВЕНЬ 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Нативный код',
    proofsTag: 'Проверка',
    proofsTitle: 'Ядро',
    proofsDesc: 'Доказательства',
    tool1Tag: 'Рабочая среда',
    tool1Title: 'Verum Studio',
    tool1Desc: 'Редактор, запуск и проверка кода',
    tool2Tag: 'Библиотеки',
    tool2Title: 'Стандартная библиотека',
    tool2Desc: 'Коллекции, файлы и сеть',
    shortcutsAria: 'Быстрые переходы по документации',
    shortcuts: [
      ['01 · Старт', 'Установка и первая программа', '/docs/getting-started/first-hour'],
      ['02 · Язык', 'Типы, CBGR и контексты', '/docs/language/overview'],
      ['03 · Студия', 'Рабочая среда и доказательства', '/studio'],
      ['04 · Справочник', 'Грамматика EBNF и CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // СЛОИ ПЛАТФОРМЫ',
    layersTitle: 'От типов до запуска',
    layersLead: 'Что задать в типе, что описать в контракте и какие проверки оставить на время выполнения?',
    layers: [
      [
        '01',
        'Типы данных',
        'Уточнения',
        'Описывайте данные записями и вариантами. Через match можно разобрать каждый случай, а уточнением типа — ограничить диапазон значений.',
        '/docs/language/overview',
      ],
      [
        '02',
        'Ссылки',
        'CBGR',
        'Ссылку &T проверяет среда выполнения. Для &checked T компилятор должен доказать безопасность заимствования.',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Контексты',
        'Зависимости',
        'Через using укажите нужные сервисы, например журнал событий. В тестах передайте другую реализацию через provide.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Контракты',
        'Проверка',
        'В requires задайте условия вызова, а в ensures — ожидаемый результат, например баланс после списания.',
        '/docs/category/verification',
      ],
      [
        '05',
        'Выполнение',
        'VBC и LLVM',
        'Интерпретатор исполняет байткод VBC. При нативной сборке компилятор переводит тот же байткод в машинный код с помощью LLVM.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Диагностика',
        'Если тип аргумента не подходит, из сообщения об ошибке можно перейти к месту вызова.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // КОНТРАКТЫ ФУНКЦИЙ',
    surfaceTitle: 'Контракт на списание со счёта',
    surfaceDesc1: 'Два условия ',
    surfaceDesc2: ' требуют, чтобы сумма была положительной и не превышала остаток. Условие ',
    surfaceDesc3: ' задаёт точный остаток после списания.',
    sourceLabel: 'ИСХОДНИК VERUM // src/ledger.vr',
    cliLabel: 'ИНСТРУМЕНТАРИЙ // РАБОЧИЙ ПРОЦЕСС CLI',
    surfaceNote1: 'Синтаксис соответствует ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Изучите ',
    surfaceNoteTiers: 'уровни исполнения',
    surfaceNote3: ' и ',
    surfaceNoteLimits: 'текущие границы реализации',
    surfaceNote4: ' перед выбором целевого режима запуска.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Как устроена Verum Studio',
    studioLead: 'Откройте локальный проект в браузере. Из сообщений компилятора и отчётов о доказательствах можно перейти к исходному коду.',
    studioCta: 'Полный обзор Студии',
    specEyebrow: '04 // АРХИТЕКТУРНЫЕ ГАРАНТИИ',
    specTitle: 'Когда выполняются проверки?',
    specLead: 'Сравните ссылки &T, &checked T и &unsafe T. На соседних вкладках — выполнение кода, нативные платформы и контексты.',
    tracksEyebrow: '05 // ЧТО ЧИТАТЬ ДАЛЬШЕ',
    tracksTitle: 'Что изучить дальше',
    tracks: [
      [
        'ПРАКТИКА',
        'Два небольших проекта',
        'Подсчитайте строки, слова и байты в файле или напишите парсер арифметических выражений.',
        '/docs/tutorials',
      ],
      [
        'АРХИТЕКТУРА',
        'Границы модулей в ATS-V',
        'Узнайте, как с помощью @arch_module описать, что нужно модулю для работы и какие возможности он предоставляет.',
        '/docs/architecture-types',
      ],
      [
        'БЛОГ',
        'Кто проверит тесты?',
        'Как проверить изменения, если и код, и тесты к нему написал один ИИ-агент?',
        '/blog',
      ],
    ],
    lumenTag: 'НА БАЗЕ LUMEN И PRISM',
    lumenText: 'Pagefind ищет по страницам на выбранном языке прямо в браузере. Документация также доступна в Markdown.',
    lumenLink: 'Индекс для агентов (/llms.txt) ↗',
  },
  ...EXTRA_HOME_COPY,
};

export const scriptExample = `#!/usr/bin/env verum
let samples = [12, 18, 30];
let mut total = 0;
for ms in samples { total += ms; };
print(f"{total} ms");`;

export const verumSourceExample = `fn debit(balance: Int, amount: Int) -> Int
    requires amount > 0
    requires balance >= amount
    ensures result == balance - amount
{
    balance - amount
}`;

export const verumCliExampleEn = `# Check types
verum check src/ledger.vr

# Verify the contract
verum verify src/ledger.vr

# Open the project in Studio
verum studio .`;

export const verumCliExampleRu = `# Проверить типы
verum check src/ledger.vr

# Проверить контракт
verum verify src/ledger.vr

# Открыть проект в Студии
verum studio .`;

export const verumCliExample = verumCliExampleEn;

export const VERUM_CLI_EXAMPLES: Record<SiteLocale, string> = {
  en: verumCliExampleEn,
  ru: verumCliExampleRu,
  ...EXTRA_CLI_EXAMPLES,
};

export function Home({
  scriptCode,
  sourceCode,
  cliCode,
  locale: rawLocale = 'en',
}: {
  scriptCode: string;
  sourceCode: string;
  cliCode: string;
  locale?: SiteLocale;
}) {
  const locale = resolveLocale(rawLocale);
  const copy = HOME_COPY[locale];
  const gallery = { compact: true, locale };
  const architecture = { locale };
  const link = (route: string) => localizeRoute(route, locale);
  const node = (route: string, tag: string, title: string, description: string) => (
    <div className="topology-node">
      <a href={link(route)}>
        <small>{tag}</small>
        <strong>{title}</strong>
        <span className="topology-description">{description}</span>
      </a>
    </div>
  );

  return (
    <main id="main-content" className="home" tabIndex={-1}>
      <span id="content-start" hidden />
      <header className="home-hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>{copy.h1Line1} <em>{copy.h1Em}</em></h1>
            <p className="hero-lead">{copy.heroLead}</p>
            <div className="hero-actions">
              <Button variant="contained" size="large" href={link('/docs/getting-started/installation')} endIcon={<ArrowRightIcon />}>
                {copy.ctaStart}
              </Button>
              <Button variant="outlined" size="large" href={link('/docs/getting-started/tour')}>
                {copy.ctaTour}
              </Button>
            </div>
            <figure className="script-example">
              <figcaption>
                <code>report.vr</code>
                <a href={link('/docs/getting-started/script-mode')}>
                  {copy.scriptLink}<ArrowUpRightIcon aria-hidden="true" />
                </a>
              </figcaption>
              <div className="script-code" dangerouslySetInnerHTML={{ __html: scriptCode }} />
              <div className="script-run">
                <code><span aria-hidden="true">$ </span>verum report.vr</code>
                <samp>60 ms</samp>
              </div>
            </figure>
          </div>

          <aside className="system-diagram" aria-labelledby="system-topology-title">
            <div className="diagram-header">
              <div>
                <p className="diagram-meta">{copy.diagramMeta}</p>
                <h2 id="system-topology-title">{copy.diagramTitle}</h2>
              </div>
              <img src="/img/verum-emblem.svg" alt="" width={64} height={64} className="diagram-emblem" />
            </div>
            <div className="system-topology">
              {node('/docs/language/syntax', copy.node1Tag, copy.node1Title, copy.node1Desc)}
              {node('/docs/architecture/vbc-bytecode', copy.node2Tag, copy.node2Title, copy.node2Desc)}
              <div className="topology-branches">
                {node('/docs/architecture/runtime-tiers', copy.tier0Tag, copy.tier0Title, copy.tier0Desc)}
                {node('/docs/architecture/no-libc-architecture', copy.tier1Tag, copy.tier1Title, copy.tier1Desc)}
                {node('/docs/verification/trusted-kernel', copy.proofsTag, copy.proofsTitle, copy.proofsDesc)}
              </div>
            </div>
            <div className="system-tools">
              <a href={link('/studio')}>
                <small>{copy.tool1Tag}</small>
                <strong>{copy.tool1Title}</strong>
                <span className="tool-description">{copy.tool1Desc}</span>
              </a>
              <a href={link('/docs/stdlib/overview')}>
                <small>{copy.tool2Tag}</small>
                <strong>{copy.tool2Title}</strong>
                <span className="tool-description">{copy.tool2Desc}</span>
              </a>
            </div>
          </aside>
        </div>

        <nav className="home-tasks" aria-label={copy.shortcutsAria}>
          {copy.shortcuts.map(([label, task, href]) => (
            <a key={label} href={link(href)} className="home-task">
              <small>{label}</small>
              <strong>{task}</strong>
              <ArrowRightIcon aria-hidden="true" />
            </a>
          ))}
        </nav>
      </header>

      <section className="home-section" aria-labelledby="layers-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.layersEyebrow}</p>
          <h2 id="layers-title">{copy.layersTitle}</h2>
          <p>{copy.layersLead}</p>
        </div>
        <div className="layer-list">
          {copy.layers.map(([number, name, role, description, href]) => (
            <a href={link(href)} key={name}>
              <span className="layer-number">{number}</span>
              <h3>
                {name}
                <small>{role}</small>
              </h3>
              <p>{description}</p>
              <ArrowUpRightIcon className="layer-arrow" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="contract-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.surfaceEyebrow}</p>
          <h2 id="contract-title">{copy.surfaceTitle}</h2>
          <p>
            {copy.surfaceDesc1}<code>requires</code>
            {copy.surfaceDesc2}<code>ensures</code>
            {copy.surfaceDesc3}
          </p>
        </div>
        <div className="contract-grid">
          <div className="contract-panel" role="region" aria-labelledby="contract-source">
            <div className="file-label" id="contract-source">{copy.sourceLabel}</div>
            <div className="contract-code" dangerouslySetInnerHTML={{ __html: sourceCode }} />
          </div>
          <div className="contract-panel" role="region" aria-labelledby="contract-cli">
            <div className="file-label" id="contract-cli">{copy.cliLabel}</div>
            <div className="contract-code" dangerouslySetInnerHTML={{ __html: cliCode }} />
          </div>
        </div>
        <p className="section-note">
          {copy.surfaceNote1}
          <Link href={link('/docs/reference/grammar-ebnf')}>{copy.surfaceNoteGrammar}</Link>
          {copy.surfaceNote2}
          <Link href={link('/docs/architecture/runtime-tiers')}>{copy.surfaceNoteTiers}</Link>
          {copy.surfaceNote3}
          <Link href={link('/docs/intro#current-implementation')}>{copy.surfaceNoteLimits}</Link>
          {copy.surfaceNote4}
        </p>
      </section>

      <section className="home-section" aria-labelledby="studio-showcase-title">
        <div className="section-heading section-heading-row">
          <div>
            <p className="eyebrow">{copy.studioEyebrow}</p>
            <h2 id="studio-showcase-title">{copy.studioTitle}</h2>
            <p>{copy.studioLead}</p>
          </div>
          <Button variant="outlined" href={link('/studio')} endIcon={<ArrowRightIcon />} sx={{ flexShrink: 0, alignSelf: 'flex-end' }}>
            {copy.studioCta}
          </Button>
        </div>
        <PortalIslandHost islandId="home-gallery" component="StudioGallery" hydrate="visible" props={gallery}>
          <StudioGallery {...gallery} />
        </PortalIslandHost>
      </section>

      <section className="home-section" aria-labelledby="spec-matrix-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.specEyebrow}</p>
          <h2 id="spec-matrix-title">{copy.specTitle}</h2>
          <p>{copy.specLead}</p>
        </div>
        <PortalIslandHost islandId="home-architecture" component="VerumArchitectureModel" hydrate="visible" props={architecture}>
          <VerumArchitectureModel {...architecture} />
        </PortalIslandHost>
      </section>

      <section className="home-section" aria-labelledby="paths-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.tracksEyebrow}</p>
          <h2 id="paths-title">{copy.tracksTitle}</h2>
        </div>
        <div className="start-paths">
          {copy.tracks.map(([tag, title, desc, href]) => (
            <a key={title} href={link(href)}>
              <small>{tag}</small>
              <h3>{title}</h3>
              <p>{desc}</p>
              <ArrowRightIcon className="start-path-arrow" aria-hidden="true" />
            </a>
          ))}
        </div>
        <div className="lumen-note">
          <span>{copy.lumenTag}</span>
          <p>{copy.lumenText}</p>
          <Link href="/llms.txt" target="_blank" rel="noopener noreferrer">
            {copy.lumenLink}
          </Link>
        </div>
      </section>
    </main>
  );
}
