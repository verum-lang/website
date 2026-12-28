---
sidebar_position: 9
title: "Shape — агрегатный носитель"
description: "Запись Shape: агрегат всех архитектурных примитивов, которые объявляет cog. Чтение и запись форм через @arch_module."
slug: "/ru/docs/architecture-types/primitives/shape"
locale: "ru"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — агрегатный носитель {#shape-aggregate-carrier}

**Shape** в ATS-V — это агрегатный носитель: запись из 13 полей,
содержащая *каждый* архитектурный примитив, который объявляет cog,
упакованный в единое типизированное значение. Именно `Shape` читает
архитектурный проверщик типов, потребляют рубежи аудита и обрабатывает
проектная алгебра композиции.

Если вы читаете только один подробный разбор ATS-V, выберите этот, чтобы
собрать воедино остальные — он связывает все примитивы вместе.

## 1. Запись `Shape` {#1-the-shape-record}

Носитель в стандартной библиотеке — `core.architecture.types.ModuleShape`.
Компилятор использует `verum_kernel::arch::Shape`. Оба хранят признак
присутствия полей возможностей отдельно от сохранённых списков
возможностей и синхронно несут все 13 полей:

| Поле | Тип | Что переносит |
|------|-----|---------------|
| `exposes` | `List<Capability>` | Возможности, предоставляемые другим компонентам |
| `requires` | `List<Capability>` | Требуемые возможности, сопоставляемые с выведенным использованием в теле |
| `capability_fields` | `CapabilityFieldPresence` | Были ли явно указаны `requires` и `exposes`, включая пустые списки |
| `preserves` | `List<BoundaryInvariant>` | Граничные инварианты, соблюдение которых объявляет cog |
| `consumes` | `List<Text>` | Записи ограниченного расхода ресурсов (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Размещение исполнения |
| `foundation` | `Foundation` | Метатеоретический профиль |
| `stratum` | `MsfsStratum` | Страта логической допустимости |
| `cve_closure` | `CveClosure` | Тройка разрядки C / V / E |
| `lifecycle` | `Lifecycle` | 7-символьный статус зрелости CVE |
| `composes_with` | `List<Text>` | Имена исходящих смежных cog композиции |
| `strict` | `Bool` | Применяются ли правила разбора и антипаттерны строгого режима |
| `declarations` | `Maybe<ShapeDeclarations>` | Опциональные объявления CVE (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Восьмой примитив ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
связывает поле `preserves` в `ModuleShape` с типами сообщений cog
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding` и
`physical_layer`.

## 2. Тройка `CveClosure` {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` суммирует цитирования разрядки осей CVE для
cog в виде записи:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Три поля, каждое имеет тип `Maybe`:

- **`constructive`** — `Maybe.Some(path)`, называющее функцию или
  конструктор, порождающий конструктивное свидетельство; `Maybe.None`,
  если отсутствует.
- **`verifiable_strategy`** — `Maybe.Some(strategy)`, выбирающее одну из
  девяти упорядоченных ступеней `VerifyStrategy` (`Runtime`, `Static`,
  `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
  `Synthesize`) из
  [лестницы верификации](../../verification/gradual-verification.md);
  иначе `Maybe.None`.
- **`executable`** — `Maybe.Some(entry_or_command)`, называющее
  исполняемую точку входа или команду сборки/аудита; иначе `Maybe.None`.

Внутри `@arch_module(...)` функция
`verum_kernel::arch_parse::parse_arch_module` принимает как запись
`cve_closure: CveClosure { ... }`, так и три плоских поля
`cve_closure_C`, `cve_closure_V_strategy` и `cve_closure_E`.
Вспомогательные функции `cve_closure_degree(cve) -> Int` (0..=3) и
`cve_closure_is_fully_closed(cve) -> Bool` проверяют тройку напрямую.
Отсутствие любой оси в режиме `strict: true` или в cog с
`Lifecycle.Theorem(...)` вызывает
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Флаг `strict` {#3-the-strict-flag}

Поле `ModuleShape.strict: Bool` управляет строгим архитектурным
контролем. Значение по умолчанию: `false`.

В режиме `strict: true`:

- **Замыкание CVE на этапе разбора**: `parse_arch_module` требует все
  три поля замыкания CVE (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E` или полную запись `cve_closure: CveClosure { ... }`);
  пропуск любого из них вызывает `ArchParseError.MissingRequired`.
- **Запрет переходного статуса**: `Lifecycle.Interpretation` отклоняется
  через
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Обязательные объявления CVE**: пропуск `declarations.purpose`
  вызывает [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  для `Lifecycle.Theorem(...)` пропуск `declarations.substrate` вызывает
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Повышение серьёзности**: четыре проверки, выдающие `Warning` в
  мягком режиме — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` и `AP-040 SelfReferenceWithoutOperator` —
  повышаются до `Error`.

`strict: true` — рекомендуемая настройка для зрелых промышленных cog;
кодовые базы могут включать её постепенно, по одному cog за раз.

## 4. Атрибут `@arch_module(...)` — полная поверхность {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

В мягком режиме каждое поле опционально и получает значение по умолчанию
из `shape_default_for_unannotated()` (в ядре `verum_kernel::arch::Shape::default_for_unannotated()`):

| Поле | Значение по умолчанию |
|------|-----------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Опущенное ограничение (`capability_fields.exposes == false`); хранимый список `[]` |
| `requires` | Опущенное ограничение (`capability_fields.requires == false`); хранимый список `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (исходящие смежные модули композиции не объявлены) |
| `cve_closure` | все `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` фиксирует 13
базовых имён полей атрибута (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), а `parse_arch_module` дополнительно
принимает поля-записи `cve_closure` и `declarations`. Повторение имени
поля или прикрепление двух атрибутов `@arch_module` к одной границе
модуля завершается в `parse_arch_module` ошибкой
`ArchParseError.DuplicateDeclaration` (ошибка парсера на стороне ядра).

Парсер сохраняет признак присутствия каждого поля возможностей. Явное
`requires: []` ограничивает требуемые возможности пустым множеством;
пропуск поля не делает такого утверждения. У `exposes` есть собственный
флаг присутствия. Носитель Verum `ModuleShape` сохраняет оба флага в
`capability_fields`; выведенный список не становится авторским
намерением.

Cog без `@arch_module(...)` проходит архитектурные проверки тривиально,
а `verum audit --arch-coverage` отмечает его как пробел в покрытии
аннотациями.

## 5. Как проверяется `Shape` {#5-how-the-shape-is-checked}

Фаза ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`,
вызывающая `verum_kernel::arch_phase::run_arch_phase_one_with`)
проверяет `Shape` относительно тела cog и реестра смежных модулей в пять
этапов:

1. **Разбор атрибута.** `parse_arch_module` валидирует каждое имя поля
   (`UnknownField` с подсказкой написания), форму значения
   (`InvalidValue`), написание варианта (`UnknownVariant`), уникальность
   (`DuplicateDeclaration`) и наличие CVE в строгом режиме
   (`MissingRequired`).
2. **Тело против `Shape`.** Транзитивный вывод возможностей на основе
   строк сопоставляет выведенные возможности тела с явно заданным
   ограничением `requires` (`AP-001 CapabilityEscalation`). Опущенное
   `requires` остаётся неограниченным; `exposes` описывает предлагаемую
   поверхность и никогда не расширяет права тела. Неразрешённые вызовы
   остаются видимыми, а не угадываются. AT-5 проверяет формат `consumes`
   (`<resource>/<positive_int> <unit>`, где `unit ∈ {bytes, ops, ms, ns}`,
   иначе `AP-025 DeclarationDrift`), а сборщики честности доказательств
   проверяют `AP-041`..`AP-046`.
3. **Межмодульные и транзитивные проверки.** Разрешённые смежные модули
   `composes_with` и реестр форм сессии питают проверки `AP-004`
   (смешивание уровней исполнения), `AP-005` / `AP-019` (прямая и
   транзитивная совместимость оснований), `AP-009` / `AP-024` (прямое и
   транзитивное упорядочение жизненного цикла), `AP-026` (конструкции
   чужого основания в теле в `phase_ats_v`) и `AP-033` (отозванные
   цитирования). Обнаружение циклов (`AP-003`) выполняется в
   `verum audit --arch-corpus` по разрешённым рёбрам `mount` (пока не
   подключено в `phase_ats_v`).
4. **Замыкание CVE и гигиена артикуляции.** `AP-010` проверяет полноту
   замыкания CVE (безусловно для `Lifecycle.Theorem` и для всех cog с
   `strict: true`); в `phase_ats_v` напрямую выполняются `AP-034` (сейчас
   срабатывает на каждом `Lifecycle.Hypothesis`, так как `@plan` не
   подключён), `AP-035` (`strict: true`), `AP-037` (`Purpose`) и
   `AP-038` (`CognitiveSubstrate`), тогда как `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (не-CHL основания) и
   `AP-040` (`self_module_path`) находятся в
   `verum_kernel::arch_anti_pattern` и пока не заполняются фазой
   `phase_ats_v`.
5. **Страта и честность доказательств.** `AP-011` отклоняет
   `MsfsStratum.LAbs`, а `AP-041`..`AP-046` отклоняют пустые контракты,
   негласные допущения, «голые» `Bool`-свидетельства, отсутствующие
   свидетельства непустоты, несертифицированные аксиомы и отсутствующие
   отрицательные контроли.

Каждое нарушение несёт стабильный код `ATS-V-AP-NNN`, человекочитаемое
сообщение и рекомендуемое исправление.

## 6. Чтение форм `Shape` проекта {#6-reading-a-project-s-shapes}

Четыре CLI-поверхности инспектируют `Shape` в отдельных файлах и по
целым корпусам:

- **`verum arch query --at FILE [--json]`** — выводит выведенные строки
  возможностей, авторское закрепление `requires`, `exposes`, эскалации,
  неиспользуемые права (`dead_rights`) и неразрешённые локальные вызовы.
- **`verum arch check FILE [--strict] [--format json]`** — запускает
  фазу ATS-V на файле `.vr`.
- **`verum audit --arch-coverage`** — сообщает плотность внедрения
  `@arch_module(...)` по файлам `.vr` в
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — обходит каждый
  аннотированный cog, выполняет межмодульный анализ и записывает
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Программный доступ {#7-programmatic-access}

Обе стороны предоставляют согласованные функции доступа (закреплённые
через [`cross-side-pin`](../cross-side-pin.md)):

**Сторона ядра (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — конструирует базовую форму для
  неаннотированного cog.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])`, когда `requires: []` было явно указано автором; `None`,
  когда поле опущено.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  заданное автором ограничение `exposes` (никогда не даёт разрешений на
  использование в теле).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — проекции жизненного цикла.

**Сторона Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Инструменты, потребляющие отчёты аудита, должны использовать эти функции
доступа, а не выводить строки тегов или ранги повторно.

## 8. Стирание `Shape` и инспекция манифеста AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` проверяется статически во время компиляции —
**представления времени исполнения на каждый вызов нет**, как нет и
накладных расходов на диспетчеризацию при вызовах функций.

Для аудита цепочки поставок без исходных файлов генератор AOT-кода
(`verum_codegen`) встраивает доступный только для чтения JSON-манифест
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`,
закреплённые модули и выведенная поверхность возможностей) в отдельную
секцию скомпилированных бинарных файлов AOT. Проинспектируйте любой
скомпилированный бинарный файл AOT напрямую:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Это позволяет аудиторам проверить, что именно объявил скомпилированный
артефакт и какие возможности были выведены из него, без доступа к
исходным файлам `.vr` и при нулевых накладных расходах на каждый вызов
во время исполнения.

## 9. Перекрёстные ссылки {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — семь типизированных примитивов, агрегируемых
  в `Shape`.
- [Примитивы CVE](./cve.md) — `ShapeDeclarations` и `CveClosure`.
- [Примитивы Corpus](./corpus.md) — межмодульные инварианты над формами
  `Shape`.
- [Обзор CVE](../cve/overview.md) — базовая рамка тройки `CveClosure`.
- [Обзор антипаттернов](../anti-patterns/overview.md) — 46 паттернов
  (`AP-001`..`AP-046`), потребляющих формы `Shape`.
- [Протокол аудита](../audit-protocol.md) — исполнитель рубежей аудита.
- [Три ортогональные оси](../orthogonality.md) — возможность против
  свойства и контекста.
