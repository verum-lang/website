import React from 'react';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { Button, Card, CardActionArea, Chip, Link } from '@omnitron-dev/prism/ui';
import { ArrowRightIcon, ArrowUpRightIcon } from '@omnitron-dev/prism/icons';
import { StudioGallery } from './studio-gallery.tsx';
import { VerumArchitectureModel } from './verum-architecture.tsx';
import { localizeRoute, resolveLocale, type SiteLocale } from './i18n.ts';
import { EXTRA_CLI_EXAMPLES, EXTRA_HOME_COPY } from './home-locales.ts';

export interface HomeCopy {
  metaLeft: string;
  metaRight: string;
  badges: [string, string, string, string];
  h1Line1: string;
  h1Lead: string;
  h1Em: string;
  heroLead: string;
  heroDescBefore: string;
  heroDescAfter: string;
  ctaStart: string;
  ctaStudio: string;
  ctaTour: string;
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
  surfaceDesc4: string;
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
    metaLeft: 'VERUM LANGUAGE PLATFORM // SYSTEMS · VERIFICATION · TOOLCHAIN',
    metaRight: 'VBC-FIRST · ZERO-LIBC AOT · DUAL NATIVE KERNEL',
    badges: ['3-tier CBGR', 'Refinements & Verification', 'Explicit using [...]', 'Verum Studio'],
    h1Line1: 'Build systems.',
    h1Lead: 'Make intent ',
    h1Em: 'checkable.',
    heroLead:
      'A systems programming language, bytecode and native execution engine, standard library, and verification toolchain engineered as one coherent platform.',
    heroDescBefore:
      'Start with records, sum types, and exhaustive pattern matching. Layer in explicit ',
    heroDescAfter:
      ' contexts, three-tier CBGR memory safety, refinement contracts, and machine-checked proofs as your system demands them.',
    ctaStart: 'Get started',
    ctaStudio: 'Explore Verum Studio',
    ctaTour: 'Language tour',
    diagramMeta: 'COMPILATION & VERIFICATION TOPOLOGY',
    diagramTitle: 'One source to execution and proof',
    node1Tag: '01 · FRONTEND',
    node1Title: 'Source (.vr)',
    node1Desc: 'Types, refinements, contexts, @arch_module',
    node2Tag: '02 · INTERMEDIATE REPRESENTATION',
    node2Title: 'VBC Bytecode & Proof Obligations',
    node2Desc: 'Unified register IR + CBGR escape analysis + VC generation',
    tier0Tag: 'TIER 0',
    tier0Title: 'Interpreter',
    tier0Desc: 'Scripts & fast loop',
    tier1Tag: 'TIER 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Zero-libc native',
    proofsTag: 'PROOFS',
    proofsTitle: 'Formal Verifier + Kernel',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'WORKBENCH',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, lint, proof replay & receipts',
    tool2Tag: 'LIBRARIES',
    tool2Title: 'Core Stdlib',
    tool2Desc: '53 Verum modules on VBC intrinsics',
    shortcutsAria: 'Documentation shortcuts',
    shortcuts: [
      ['01 · Start', 'Install & first program', '/docs/getting-started/first-hour'],
      ['02 · Language', 'Types, CBGR & contexts', '/docs/language/overview'],
      ['03 · Studio', 'Inspect workspace & proofs', '/studio'],
      ['04 · Reference', 'EBNF grammar & CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // PLATFORM LAYERS',
    layersTitle: 'Six connected layers, explicit contracts',
    layersLead:
      'Every layer publishes its scope, execution semantics, and current implementation boundaries—no hidden runtime magic.',
    layers: [
      [
        '01',
        'Language & Types',
        'Semantic Core',
        'Records (type ... is), sum types, protocols (implement), exhaustive matching, and semantic standard types (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'CBGR Memory',
        'Three-Tier Safety',
        'Capability-based generational references (&T), compiler-proven zero-cost borrows (&checked T), and explicit unsafe boundaries (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Context System',
        'Explicit DI',
        'Declare runtime dependencies via context, provide, and using [...] independently from compile-time computational properties.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Verification & ATS-V',
        'Gradual Proofs',
        'Refinement predicates, requires/ensures contracts, strategy routing, dual native proof kernel (verum-native/1), and architectural types.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC & LLVM AOT',
        'Unified Pipeline',
        'One Verum Bytecode representation feeding the Tier 0 interpreter and Tier 1 zero-libc native LLVM backend with differential parity checks.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Local Workbench',
        'Browser-based graphical workspace for Verum editing, live LSP diagnostics, project lint, source-bound proof replay, and reviewed agent workflows.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // LANGUAGE SURFACE',
    surfaceTitle: 'State invariants once, verify and execute across tiers',
    surfaceDesc1: 'Refinements constrain values, ',
    surfaceDesc2: ' makes dependencies explicit, ',
    surfaceDesc3: ' eliminates runtime borrow checks where proven safe, and ',
    surfaceDesc4: ' tie behavior directly to verification.',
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
    studioTitle: 'Source, diagnostics, and proof evidence in one workbench',
    studioLead:
      'Run Verum Studio locally in your browser. Inspect LSP diagnostics, workspace lint, source-bound proof replay, ATS-V architecture declarations, and reviewed agent sessions in both Dark and Light themes.',
    studioCta: 'Full Studio overview',
    specEyebrow: '04 // ARCHITECTURAL GUARANTEES',
    specTitle: 'Inspect memory, execution, and ABI contracts',
    specLead:
      'Switch views to inspect how references, VBC lowering, zero-libc native targets, and context injection compose without conflation.',
    tracksEyebrow: '05 // ENGINEERING TRACKS',
    tracksTitle: 'Choose your path into the corpus',
    tracks: [
      [
        'PRACTICE',
        'Follow guided tutorials',
        'Build CLI tools, HTTP/3 services, parsers, verified data structures, and async pipelines step by step.',
        '/docs/tutorials',
      ],
      [
        'ARCHITECTURE',
        'Architecture as types (ATS-V)',
        'Express capability surfaces, boundary invariants, and evidence maturity directly in module declarations.',
        '/docs/architecture-types',
      ],
      [
        'RESEARCH & ESSAYS',
        'Read engineering notes',
        'Deep dives on checkable intent, architectural contracts, and verifiable agent-assisted development.',
        '/blog',
      ],
    ],
    lumenTag: 'BUILT ON LUMEN & PRISM',
    lumenText:
      'Static HTML, local Pagefind search, build-time Verum Shiki highlighting, strict link/anchor verification, and machine-readable Markdown mirrors.',
    lumenLink: 'Agent index (/llms.txt) ↗',
  },
  ru: {
    metaLeft: 'ПЛАТФОРМА ЯЗЫКА VERUM // СИСТЕМЫ · ВЕРИФИКАЦИЯ · ИНСТРУМЕНТАРИЙ',
    metaRight: 'VBC-FIRST · ZERO-LIBC AOT · ДВОЙНОЕ НАТИВНОЕ ЯДРО',
    badges: ['3-уровневый CBGR', 'Уточнения и верификация', 'Явный using [...]', 'Verum Studio'],
    h1Line1: 'Стройте системы.',
    h1Lead: 'Делайте замысел ',
    h1Em: 'проверяемым.',
    heroLead:
      'Системный язык программирования, байткод и нативный движок исполнения, стандартная библиотека и инструментарий верификации, спроектированные как единая платформа.',
    heroDescBefore:
      'Начните с записей, сумм-типов и исчерпывающего сопоставления с образцом. По мере роста требований подключайте явные контексты ',
    heroDescAfter:
      ', трёхуровневую безопасность памяти CBGR, контракты с типами-уточнениями и машинно-проверяемые доказательства.',
    ctaStart: 'Начать работу',
    ctaStudio: 'Обзор Verum Studio',
    ctaTour: 'Тур по языку',
    diagramMeta: 'ТОПОЛОГИЯ КОМПИЛЯЦИИ И ВЕРИФИКАЦИИ',
    diagramTitle: 'Один исходник — исполнение и доказательство',
    node1Tag: '01 · ФРОНТЕНД',
    node1Title: 'Исходный код (.vr)',
    node1Desc: 'Типы, уточнения, контексты, @arch_module',
    node2Tag: '02 · ПРОМЕЖУТОЧНОЕ ПРЕДСТАВЛЕНИЕ',
    node2Title: 'Байткод VBC и обязательства доказательств',
    node2Desc: 'Единый регистровый IR + анализ ускользания CBGR + генерация VC',
    tier0Tag: 'УРОВЕНЬ 0',
    tier0Title: 'Интерпретатор',
    tier0Desc: 'Скрипты и быстрый цикл',
    tier1Tag: 'УРОВЕНЬ 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Нативный код без libc',
    proofsTag: 'ДОКАЗАТЕЛЬСТВА',
    proofsTitle: 'Формальный верификатор + Ядро',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'РАБОЧАЯ СРЕДА',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, линт, реплей доказательств и квитанции',
    tool2Tag: 'БИБЛИОТЕКИ',
    tool2Title: 'Стандартная библиотека',
    tool2Desc: '53 модуля Verum поверх VBC-интринсиков',
    shortcutsAria: 'Быстрые переходы по документации',
    shortcuts: [
      ['01 · Старт', 'Установка и первая программа', '/docs/getting-started/first-hour'],
      ['02 · Язык', 'Типы, CBGR и контексты', '/docs/language/overview'],
      ['03 · Studio', 'Рабочая среда и доказательства', '/studio'],
      ['04 · Справочник', 'Грамматика EBNF и CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // СЛОИ ПЛАТФОРМЫ',
    layersTitle: 'Шесть связанных слоёв, явные контракты',
    layersLead:
      'Каждый слой явно фиксирует область ответственности, семантику исполнения и текущие границы реализации — без скрытой магии рантайма.',
    layers: [
      [
        '01',
        'Язык и типы',
        'Семантическое ядро',
        'Записи (type ... is), суммы типов, протоколы (implement), исчерпывающее сопоставление и семантические типы (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'Память CBGR',
        'Трёхуровневая защита',
        'Ссылки с поколениями и возможностями (&T), статически доказанные бесплатные заимствования (&checked T) и явные небезопасные границы (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Система контекстов',
        'Явное внедрение зависимостей',
        'Декларируйте зависимости времени выполнения через context, provide и using [...] отдельно от вычислительных свойств времени компиляции.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Верификация и ATS-V',
        'Постепенные доказательства',
        'Предикаты уточнения, контракты requires/ensures, маршрутизация стратегий, двойное ядро доказательств (verum-native/1) и архитектурные типы.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC и LLVM AOT',
        'Единый конвейер',
        'Одно представление байткода VBC питает интерпретатор Уровня 0 и нативный бэкенд LLVM Уровня 1 без libc с дифференциальными проверками паритета.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Локальная рабочая среда',
        'Браузерная графическая среда для редактирования Verum, живых диагностик LSP, линтера проекта, реплея доказательств и контролируемых сессий агента.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // ПОВЕРХНОСТЬ ЯЗЫКА',
    surfaceTitle: 'Задайте инварианты один раз — проверяйте и исполняйте на всех уровнях',
    surfaceDesc1: 'Типы-уточнения ограничивают значения, ',
    surfaceDesc2: ' делает зависимости явными, ',
    surfaceDesc3: ' устраняет проверки заимствований в рантайме там, где безопасность доказана, а ',
    surfaceDesc4: ' напрямую связывают поведение с верификацией.',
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
    studioTitle: 'Исходный код, диагностики и доказательства в одной рабочей среде',
    studioLead:
      'Запускайте Verum Studio локально в браузере. Изучайте диагностики LSP, линт рабочего пространства, привязанный к исходнику реплей доказательств, декларации ATS-V и рецензируемые сессии агента в тёмной и светлой темах.',
    studioCta: 'Полный обзор Studio',
    specEyebrow: '04 // АРХИТЕКТУРНЫЕ ГАРАНТИИ',
    specTitle: 'Контракты памяти, исполнения и системного ABI',
    specLead:
      'Переключайте вкладки, чтобы увидеть, как ссылки, понижение VBC, нативные цели без libc и внедрение контекстов сочетаются без смешения понятий.',
    tracksEyebrow: '05 // ИНЖЕНЕРНЫЕ МАРШРУТЫ',
    tracksTitle: 'Выберите маршрут изучения корпуса',
    tracks: [
      [
        'ПРАКТИКА',
        'Пошаговые руководства',
        'Создавайте CLI-инструменты, HTTP/3-сервисы, парсеры, верифицированные структуры данных и асинхронные конвейеры шаг за шагом.',
        '/docs/tutorials',
      ],
      [
        'АРХИТЕКТУРА',
        'Архитектура как типы (ATS-V)',
        'Выражайте поверхности возможностей, граничные инварианты и зрелость доказательной базы прямо в декларациях модулей.',
        '/docs/architecture-types',
      ],
      [
        'ИССЛЕДОВАНИЯ И ЭССЕ',
        'Инженерные заметки',
        'Разборы проверяемого замысла, архитектурных контрактов и верифицируемой разработки с участием ИИ-агентов.',
        '/blog',
      ],
    ],
    lumenTag: 'НА БАЗЕ LUMEN И PRISM',
    lumenText:
      'Статический HTML, локальный поиск Pagefind, подсветка синтаксиса Verum через Shiki на этапе сборки, строгая проверка ссылок/якорей и машиночитаемые зеркала Markdown.',
    lumenLink: 'Индекс для агентов (/llms.txt) ↗',
  },
  ...EXTRA_HOME_COPY,
};

export const verumSourceExample = `type Amount is Int { self > 0 };

type Account is {
    id: Int,
    balance: Int { self >= 0 },
};

context Ledger {
    fn record(from_id: Int, to_id: Int, amount: Amount);
}

fn debit(acc: &checked mut Account, amount: Amount) -> Bool
    using [Ledger]
    requires acc.balance >= amount
    ensures acc.balance == old(acc.balance) - amount
{
    acc.balance = acc.balance - amount;
    Ledger.record(acc.id, 0, amount);
    true
}`;

export const verumCliExampleEn = `# Type-check and inspect diagnostics
verum check src/ledger.vr

# Discharge refinements and function contracts
verum verify src/ledger.vr

# Execute explicitly on interpreter or native AOT
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Judge parity across both execution tiers
verum diff-tiers src/main.vr

# Launch Verum Studio on the current workspace
verum-studio --workspace . --verum verum`;

export const verumCliExampleRu = `# Проверка типов и инспекция диагностик
verum check src/ledger.vr

# Верификация уточнений и контрактов функций
verum verify src/ledger.vr

# Явный запуск на интерпретаторе или нативном AOT
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Проверка паритета между обоими уровнями исполнения
verum diff-tiers src/main.vr

# Запуск Verum Studio для текущего проекта
verum-studio --workspace . --verum verum`;

export const verumCliExample = verumCliExampleEn;

export const VERUM_CLI_EXAMPLES: Record<SiteLocale, string> = {
  en: verumCliExampleEn,
  ru: verumCliExampleRu,
  ...EXTRA_CLI_EXAMPLES,
};

export function Home({
  sourceCode,
  cliCode,
  locale: rawLocale = 'en',
}: {
  sourceCode: string;
  cliCode: string;
  locale?: SiteLocale;
}) {
  const locale = resolveLocale(rawLocale);
  const copy = HOME_COPY[locale];
  const gallery = { compact: true, locale };
  const architecture = { locale };
  const link = (route: string) => localizeRoute(route, locale);

  return (
    <main id="main-content" className="home" tabIndex={-1}>
      <header className="home-hero">
        <div className="hero-meta">
          <span>{copy.metaLeft}</span>
          <span>{copy.metaRight}</span>
        </div>

        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-badges">
              {copy.badges.map((badge) => (
                <Chip key={badge} size="small" variant="outlined" label={badge} />
              ))}
            </div>
            <h1>
              {copy.h1Line1}<br />
              {copy.h1Lead}
              <em>{copy.h1Em}</em>
            </h1>
            <p className="hero-lead">{copy.heroLead}</p>
            <p className="hero-description">
              {copy.heroDescBefore}
              <code>using</code>
              {copy.heroDescAfter}
            </p>
            <div className="hero-actions">
              <Button variant="contained" size="large" href={link('/docs/getting-started/installation')} endIcon={<ArrowRightIcon />}>
                {copy.ctaStart}
              </Button>
              <Button variant="outlined" size="large" href={link('/studio')} endIcon={<ArrowRightIcon />}>
                {copy.ctaStudio}
              </Button>
              <Button variant="text" href={link('/docs/getting-started/tour')} endIcon={<ArrowRightIcon />}>
                {copy.ctaTour}
              </Button>
            </div>
          </div>

          <aside className="system-diagram" aria-labelledby="system-topology-title">
            <div className="diagram-header">
              <p className="diagram-meta">{copy.diagramMeta}</p>
              <img src="/img/verum-emblem.svg" alt="" width={64} height={64} className="diagram-emblem" />
            </div>
            <h2 id="system-topology-title">{copy.diagramTitle}</h2>

            <div className="pipeline-schematic">
              <Card variant="outlined" className="topology-node">
                <CardActionArea component="a" href={link('/docs/language/syntax')} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', p: 1.5, minWidth: 0 }}>
                  <small>{copy.node1Tag}</small>
                  <strong>{copy.node1Title}</strong>
                  <span className="topology-description">{copy.node1Desc}</span>
                </CardActionArea>
              </Card>

              <div className="pipeline-arrow" aria-hidden="true">↓</div>

              <Card variant="outlined" className="topology-node topology-node-accent">
                <CardActionArea component="a" href={link('/docs/architecture/vbc-bytecode')} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', p: 1.5, minWidth: 0 }}>
                  <small>{copy.node2Tag}</small>
                  <strong>{copy.node2Title}</strong>
                  <span className="topology-description">{copy.node2Desc}</span>
                </CardActionArea>
              </Card>

              <div className="pipeline-split-arrows" aria-hidden="true">
                <span>↙</span>
                <span>↓</span>
                <span>↘</span>
              </div>

              <div className="topology-branches">
                <Card variant="outlined" className="topology-node">
                  <CardActionArea component="a" href={link('/docs/architecture/runtime-tiers')} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', p: 1.25, minWidth: 0 }}>
                    <small>{copy.tier0Tag}</small>
                    <strong>{copy.tier0Title}</strong>
                    <span className="topology-description">{copy.tier0Desc}</span>
                  </CardActionArea>
                </Card>
                <Card variant="outlined" className="topology-node">
                  <CardActionArea component="a" href={link('/docs/architecture/no-libc-architecture')} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', p: 1.25, minWidth: 0 }}>
                    <small>{copy.tier1Tag}</small>
                    <strong>{copy.tier1Title}</strong>
                    <span className="topology-description">{copy.tier1Desc}</span>
                  </CardActionArea>
                </Card>
                <Card variant="outlined" className="topology-node">
                  <CardActionArea component="a" href={link('/docs/verification/trusted-kernel')} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', p: 1.25, minWidth: 0 }}>
                    <small>{copy.proofsTag}</small>
                    <strong>{copy.proofsTitle}</strong>
                    <span className="topology-description">{copy.proofsDesc}</span>
                  </CardActionArea>
                </Card>
              </div>
            </div>

            <div className="system-tools">
              <CardActionArea component="a" href={link('/studio')}>
                <small>{copy.tool1Tag}</small>
                <strong>{copy.tool1Title}</strong>
                <span className="tool-description">{copy.tool1Desc}</span>
              </CardActionArea>
              <CardActionArea component="a" href={link('/docs/stdlib/overview')}>
                <small>{copy.tool2Tag}</small>
                <strong>{copy.tool2Title}</strong>
                <span className="tool-description">{copy.tool2Desc}</span>
              </CardActionArea>
            </div>
          </aside>
        </div>

        <nav className="home-tasks" aria-label={copy.shortcutsAria}>
          {copy.shortcuts.map(([label, task, href]) => (
            <CardActionArea key={label} component="a" href={link(href)} className="home-task">
              <small>{label}</small>
              <strong>{task}</strong>
              <ArrowRightIcon aria-hidden="true" />
            </CardActionArea>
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
            <CardActionArea component="a" href={link(href)} key={name}>
              <span className="layer-number">{number}</span>
              <h3>
                {name}
                <small>{role}</small>
              </h3>
              <p>{description}</p>
              <ArrowUpRightIcon className="layer-arrow" aria-hidden="true" />
            </CardActionArea>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="contract-title">
        <div className="section-heading">
          <p className="eyebrow">{copy.surfaceEyebrow}</p>
          <h2 id="contract-title">{copy.surfaceTitle}</h2>
          <p>
            {copy.surfaceDesc1}
            <code>using</code>
            {copy.surfaceDesc2}
            <code>&amp;checked</code>
            {copy.surfaceDesc3}
            <code>requires</code>/<code>ensures</code>
            {copy.surfaceDesc4}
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
            <CardActionArea key={title} component="a" href={link(href)}>
              <small>{tag}</small>
              <h3>{title}</h3>
              <p>{desc}</p>
              <ArrowRightIcon className="start-path-arrow" aria-hidden="true" />
            </CardActionArea>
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
