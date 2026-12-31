---
sidebar_position: 4
title: "Архитектурная система типов (architecture)"
description: "Библиотека архитектурной системы типов ATS-V — канонические примитивы, умные конструкторы, типы спецификации CVE, каталог из 46 антипаттернов, MTAC, контрфактуальный анализ, сопряжения, эквивалентность Йонеды, композиция, корпус, онтология возможностей и оркестрация фазы."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем 11 наборам подмодулей в core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus и phase). Мосты разгрузки в ядро и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/ru/docs/stdlib/architecture"
---

# `core.architecture` — архитектурная система типов ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` — это нативная сторона на Verum для **архитектурной
системы типов (ATS-V)**. Она зеркально отражает примитивы ядра
доказательств в `crates/verum_kernel/src/arch*.rs`, закреплённые от
расхождения межсторонним набором тестов соответствия в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Уровень Ring:** Ring 5 (`domain`) в `core/rings.toml`.
- **Путь монтирования:** `core.architecture` (реэкспортирует типы, чистые
  вспомогательные функции и мосты разгрузки в ядро из `types`,
  `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` и `parse`).
- **Когда выбирать `core.architecture`, а когда альтернативы:** используйте
  `@arch_module(...)` и `core.architecture` для объявления и инспекции
  архитектурных границ уровня пакета (cog), возможностей, оснований,
  жизненных циклов и инвариантов рефакторинга. Для внедрения зависимостей
  во время выполнения используйте [`core.context`](./context.md); для
  сертификатов доказательств и разгрузки тактик используйте
  [`core.proof`](./proof.md).

## Дисциплина переиспользования вместо изобретения {#reuse-over-invention-discipline}

ATS-V не вводит отдельную систему типов и новые продукции грамматики. Она
опирается на три существующих механизма Verum:

1. **Один типизированный атрибут** — `@arch_module(...)` — разбираемый по
   стандартному синтаксису аргументов атрибута в `grammar/verum.ebnf`.
2. **Эта библиотека** — обычные типы-суммы, записи и чистые функции Verum,
   отражающие примитивы со стороны ядра.
3. **Мосты разгрузки в ядро** — аксиомы `@kernel_discharge("<intrinsic>")`,
   связывающие неразрешимые статические анализы с ядром доказательств по
   тому же образцу, что и `core.verify.separation_soundness` и
   `core.verify.codegen_soundness`.

Субструктурная дисциплина использования (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) присоединяется ортогонально в месте связывания через
`@quantity(...)`, а не дублирует варианты `Capability`.

## Выбор подмодуля ATS-V {#choosing-an-atsv-submodule}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Объявление возможностей, границ, уровней выполнения, страт и жизненных циклов модулей | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Регистрация пользовательских возможностей или инспекция каталога из 46 антипаттернов | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Моделирование эволюции архитектуры, контрфактуальных компромиссов и сопряжённых рефакторингов | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Проверка эквивалентности по Йонеде для пяти наблюдателей, типизированной композиции `A ⊗ B` и инвариантов корпуса | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Внедрение зависимостей во время выполнения или разгрузка формальных сертификатов доказательств | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Быстрый старт {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Объявления модулей, синтаксис атрибутов и покрытие {#module-declarations-attribute-syntax-and-coverage}

### Область действия проверок {#enforcement-scope}

- **Проверка покрытия стандартной библиотеки:** покрытие аттестацией
  `@arch_module(...)` по всему `core/` является полным — каждый файл `.vr`,
  содержащий заголовок файла `module core;` или `module core.<path>;`,
  объявляет ровно одну корректно разобранную границу модуля `@arch_module(...)`,
  что непрерывно проверяется межсторонним тестом соответствия
  `pin_universal_arch_module_coverage_in_core` в
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Что исключается или отклоняется:** файлы без заголовка
  `module core...;` этим тестом покрытия stdlib не проверяются.
  Комментарии, упоминающие `@arch_module`, атрибуты на функциях и атрибуты
  на встроенных дочерних модулях не засчитываются как объявления уровня
  файла. Повторные атрибуты `@arch_module(...)` на одной границе модуля или
  повторяющиеся имена полей внутри одного атрибута отклоняются как
  дублирующиеся объявления.
- **Неаннотированные пользовательские модули:** при компиляции модули без
  объявления `@arch_module(...)` получают `shape_default_for_unannotated()`
  и тривиально проходят проверки в мягком режиме (`strict: false`).
- **Объём проверки:** контрольная точка покрытия проверяет наличие
  атрибута и синтаксис его аргументов; она не доказывает функциональную
  корректность или полноту архитектурного анализа модуля.

### Синтаксис аргументов атрибута (`:` vs `=`) {#attribute-argument-syntax-vs}

Канонический синтаксис `@arch_module(...)` использует именованные аргументы
через двоеточие (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Парсер атрибутов в ядре (`crates/verum_kernel/src/arch_parse.rs`) также
принимает именованные аргументы через знак равенства (`field = value`),
например:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Обе формы отображаются в одну и ту же 13-польную диспетчеризацию парсера.
Позиционные аргументы без имени поля всегда отклоняются с
`ArchParseError.InvalidValue`.

### Авторское намерение и `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` обозначает определение, а не доказанную теорему. Не
добавляйте метки теорем, сохраняемые инварианты или свидетельства
доказательств исключительно ради прохождения проверки покрытия. Добавляйте
только те ограничения и свидетельства, которые модуль действительно
предоставляет. В частности, опущенное поле `requires` или `exposes`
записывает `false` в `ModuleShape.capability_fields`
(`CapabilityFieldPresence`) и не накладывает авторского ограничения,
тогда как явно пустой список (`requires: []`) записывает `true` и
ограничивает соответствующую поверхность пустым множеством.

Объявление по-прежнему интерпретируется совместно с разрешёнными
компилятором операциями, доступными входными данными анализа и любыми
независимо проверенными свидетельствами. См.
[выводимая и закреплённая архитектура](../architecture-types/ats-v2-direction.md),
где описаны раздельные роли объявлений, выводимых зависимостей и
обязательств доказательства.

## Реестр модулей {#module-roster}

| Файл | Назначение |
| --- | --- |
| `types.vr` | Канонические примитивы (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), умные конструкторы `capability_*`, типы спецификации CVE и чистые вспомогательные функции |
| `parse.vr` | Тип ошибок разбора `@arch_module(...)` (`ArchParseError`) и канонический перечень из 13 полей (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Реестр пользовательских возможностей (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Каталог из 46 паттернов (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), чистые помощники реестра и мосты разгрузки в ядро |
| `mtac.vr` | Модально-темпоральное архитектурное исчисление (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Неразрушающие контрфактуальные рассуждения (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Анализатор сопряжений рефакторинга (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Проверка эквивалентности по Йонеде (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Типизированная композиция `A ⊗ B` (`CompositionResult`) и мост ассоциативности |
| `corpus.vr` | Межпакетные инварианты (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Поверхность оркестратора фазы компиляции (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Корневой зонтичный модуль и реэкспорты |

## Канонические поля `@arch_module` и ошибки парсера (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` возвращает точные 13 имён полей,
принимаемых внутри `@arch_module(...)`, закреплённые инвариантом
`arch_module_field_count_invariant()`.

| Поле | Допустимая форма значения | Смысл |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Возможности, выставляемые модулем наружу |
| `requires` | `List<Capability>` | Возможности, требуемые от смежных модулей |
| `preserves` | `List<BoundaryInvariant>` | Граничные инварианты, соблюдаемые при внутренних вызовах |
| `consumes` | `List<Text>` | Линейные/аффинные бюджеты ресурсов в формате `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` или `ns`) |
| `at_tier` | `Tier` | Допустимый уровень исполнения (`Interp`, `Aot`, `Gpu`, `Check` или `MultiTier([...])`) |
| `foundation` | `Foundation` | Метатеоретический профиль основания (по умолчанию `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Позиция в пространстве модулей MSFS (по умолчанию `MsfsStratum.LFnd`; `LAbs` запрещён) |
| `lifecycle` | `Lifecycle` | Эпистемическая стадия зрелости |
| `cve_closure_C` | `Text` | Путь к конструктивному свидетельству (ось K/C в `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Ступень лестницы верификации (ось V в `CveClosure`) |
| `cve_closure_E` | `Text` | Исполняемая точка входа или команда аудита (ось E в `CveClosure`) |
| `composes_with` | `List<Text>` | Пути смежных модулей, с которыми компонуется этот пакет |
| `strict` | `Bool` | Переключатель строгого режима (`true` превращает отсутствующее замыкание CVE и мягкие предупреждения в жёсткие ошибки) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` предоставляет пятизначное перечисление
`ArchParseError` — реализующее `Display`, `Debug`, `PartialEq` и `Eq` —
вместе с функцией `arch_parse_error_tag(e: ArchParseError) -> Text`:

| Вариант | `arch_parse_error_tag` | Когда возникает |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Имя поля вне перечня из 13 полей (при наличии включает подсказку для опечатки) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Значение аргумента имеет неверную форму AST или передано позиционно |
| `MissingRequired { field: Text }` | `"missing_required"` | Обязательное поле опущено в строгом режиме |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Нераспознанное имя варианта для `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` и т. д. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Выражение, переданное парсеру, не является вызовом `@arch_module(...)` |

На стороне ядра (`crates/verum_kernel/src/arch_parse.rs`) дублирующиеся
атрибуты `@arch_module` или повторяющиеся имена полей внутри одного
атрибута дополнительно отклоняются ошибкой дублирующегося объявления.

## Канонические примитивы и умные конструкторы (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Возможности и семейства тегов {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Вспомогательные типы тегов:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (миллисекунды), `OnEvent(Text)` со вспомогательными функциями `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` и `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` с консервативным откатом `capability_schema_inferred_default()`.

#### Умные конструкторы `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Конструктор | Сигнатура | Эквивалентное значение `Capability` |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Границы, основания, уровни выполнения, страты и жизненные циклы {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **Вспомогательные типы границ:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) и `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Поглощение оснований (`foundation_directly_subsumed_by`):** рефлексивно на всех непользовательских вариантах плюс два канонических вложения без моста — `Mltt` в `Cic` и `Hott` в `Cubical`. Межпарадигмальные пары (такие как `ZfcTwoInacc` и `Hott`) требуют явного `@framework(bridge_corpus, ...)`. Пометка `Foundation.Hott` или `Foundation.Cubical` на коде, реализованном на стандартном Verum (`ZfcTwoInacc`), вызывает `FoundationForgery` (`ATS-V-AP-023`).
- **Совместимость уровней (`tier_compatible_with`):** рефлексивна на `Interp`, `Aot` и `Gpu`, а также проверка принадлежности для `MultiTier`. `Tier.Check` (только проверка типов) несовместим ни с одним исполняемым уровнем.
- **Допустимость страты (`stratum_is_admissible`):** `true` для `LFnd`, `LCls` и `LClsTop`; `false` исключительно для `LAbs` (заявление `LAbs` вызывает `ATS-V-AP-011`).
- **Частичный порядок рангов жизненного цикла (`lifecycle_rank` и `lifecycle_cve_glyph`):**
  `Theorem` (ранг 6, `"T"`) `>` `Definition` / `Conditional` (ранг 5, `"D"` / `"C"`) `>` `Postulate` (ранг 4, `"P"`) `>` `Plan` (ранг 3, `"Plan"`) `>` `Hypothesis` (ранг 2, `"H"`) `>` `Interpretation` (ранг 1, `"I"`, отклоняется в зрелых корпусах функцией `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (ранг 0, `"✗"` / `"O"`).
- **Замыкание CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` упорядочивает девять стратегий от `Runtime` (0) через `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` до `Synthesize` (8) посредством `verify_strategy_rank`. `cve_closure_degree(cve)` подсчитывает заполненные оси (`0..=3`), а `cve_closure_is_fully_closed(cve)` выполняется тогда и только тогда, когда заданы все три оси. `CveAxisMode` (`Positive`, `Partial`, `Absent`) и `seven_configurations_closure_witness(c, v, e)` отображают каждую тройку в 27-ячеечном пространстве конфигураций в канонический продуктивный глиф жизненного цикла (`"[T]"`, `"[C]"`, `"[H]"` или `"[I]"`).

### `ModuleShape` и чистые фиксаторы корректности {#moduleshape-and-pure-soundness-pins}

`ModuleShape` — это агрегатный отпечаток, строящийся из `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `cve_closure`,
`lifecycle`, `composes_with`, `strict` и `declarations: Maybe<ShapeDeclarations>`).
Чистые тегирующие помощники (`tier_tag`, `stratum_tag`, `foundation_tag`,
`lifecycle_tag`, `verify_strategy_tag`, `capability_tag`,
`cve_axis_mode_tag`) и разрешимые фиксаторы инвариантов
(`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`,
`foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`,
`seven_configurations_closure_exhaustive`) выполняются непосредственно в
Verum без обращения к ядру.

## Типы спецификации CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` операционализирует примитивы архитектурного
закона CVE, опционально упакованные в `ShapeDeclarations` (пустой
экземпляр создаётся через `shape_declarations_empty()`).

| Тип | Варианты / Поля | Чистые помощники и семантика |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Только `StructuralReadiness` является каноническим содержанием оси CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Модули `[T]` в строгом режиме без явного раскрытия вызывают `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Не-CHL утверждения без привязки вызывают `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — достаточный порог по конструктивной оси |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — достаточный порог по оси верификации |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — достаточный порог по оси структурной готовности |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Завершает строгие аудиты при достижении порогов; отсутствие в строгом режиме вызывает `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` меняет архитектурный закон; `L2Refinement` уточняет методологию) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Структурированная запись происхождения для дефектов, поданных против самой архитектуры |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Классификатор неподвижных точек через универсальные свойства с умными конструкторами `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Переформулирует самореферентные формы модулей как `(T_X, Fix(T_X))`; отсутствие на самореферентных формах вызывает `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Заглушка для тестов: `self_reference_witness_unspecified()`. |

`FixpointCategory` имеет варианты `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` и `CustomCategory(Text)`; `EndomorphismClass` имеет
`Contracting`, `Monotone`, `ContinuousFunctor` и
`CustomEndomorphismClass(Text)`; `FixpointTheorem` имеет `Banach`, `Tarski`,
`Adamek` и `Custom(Text)`.

## Онтология пользовательских возможностей (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Каждое значение `Capability.CustomCapability(name)`, используемое в
объявлении `@arch_module(...)`, должно присутствовать в
`ATS_V_CANONICAL_CAPABILITIES` (или в расширенном реестре корпуса).
Незарегистрированные пользовательские имена не проходят проверку онтологии
возможностей, чтобы пакет не мог подделывать привилегированные теги на месте.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Описание |
| --- | --- | --- |
| `"logger"` | `false` | Приёмник структурированного логирования для записи логов |
| `"metrics"` | `false` | Источник метрик для счётчиков, датчиков и гистограмм |
| `"tracing"` | `false` | Источник спанов распределённой трассировки |
| `"config_read"` | `false` | Доступ только на чтение к хранилищу конфигурации |
| `"config_admin"` | `true` | Административное изменение конфигурации |
| `"supervisor_spawn"` | `false` | Запуск дочерней задачи в структурированном дереве супервизии |
| `"kernel_intrinsic"` | `true` | Вызов интринсика ядра через `@kernel_discharge` |

Все канонические записи в настоящее время имеют `deprecation: Maybe.None`.

## Перечень антипаттернов (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` перечисляет 46 канонических антипаттернов, разделённых на
пять групп; каждый отображается в устойчивый код `ATS-V-AP-NNN` через
`anti_pattern_code_str` и в краткий идентификатор через `anti_pattern_name`.
`anti_pattern_full_roster()` возвращает все 46 записей (закреплено через
`anti_pattern_roster_size_invariant()`), а `anti_pattern_is_proof_honesty`
выделяет группу честности доказательств.

| Группа | Коды | Типичные паттерны |
| --- | --- | --- |
| Ядро возможностей и композиции | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Расширения границ, жизненного цикла и онтологии | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Модально-темпоральные ветви MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Группа гигиены артикуляции CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Группа честности доказательств и защиты от обхода метрик | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Каждый `AntiPatternViolation` содержит `code`, `severity: Severity`
(`Error`, `Warning` или `Hint`, помечается через `severity_tag`), `summary`,
`human_message` и `auto_fix_suggestion: Maybe<Text>`. `DiagnosticContext`
передаёт `cog_name` и `parent_module: Maybe<Text>` (значение по умолчанию —
через `diagnostic_context_default()`).

## Модально-темпоральное архитектурное исчисление (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC моделирует архитектуру как функтор из времени, решений и наблюдателей
в формы модулей с использованием `TimePoint` (`Past(Int)`, `Now`,
`Future(Int)`, `Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`), `CounterfactualPair` и
`AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Чистые помощники и фиксаторы корректности: `time_point_tag`,
`time_point_precedes` (нелинейная решётка; различные контрфактуальные ветви
несравнимы), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (точный реестр из пяти наблюдателей,
закреплённый `observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) и `time_counterfactual_branches_isolated`.

## Контрфактуальные рассуждения (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Неразрушающая оценка «что если» сравнивает базовое и альтернативное решения
`ModuleShape` по 11 базовым проекциям `ArchMetric` плюс `CustomMetric(Text)`
(`MetricValue`: `IntegerMetric`, `FloatMetric`, `CategoricalMetric`,
`UnknownMetric`) и вычисляет статус каждого утверждения устойчивости как
`InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Чистые помощники и фиксаторы: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (возвращает `true` тогда и только тогда,
когда `invariant_evaluations` непуст и каждая запись равна
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` и `empty_invariants_unstable_pin`.

## Анализатор сопряжений (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Моделирует рефакторинги как сопряжённые пары функторов
`F: Old → New ⊣ G: New → Old` по четырём каноническим распознавателям
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) плюс `CustomAdjunction(Text)` с направлением
`RefactoringDirection` (`Forward` или `Backward`). Анализ возвращает
`AdjunctionAnalysis`, содержащий `PreservedCoverage`, `GainedCoverage` и
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Последовательные цепочки
компонуются через `RefactoringChain` и `ChainAnalysis`; пустые цепочки
отклоняются предикатом `chain_acceptance_predicate` (закреплено через
`empty_chain_rejected_pin` и `verdict_acceptance_uniqueness_pin`). Чистые
вспомогательные функции: `canonical_adjunction_tag`,
`refactoring_direction_tag`, `adjunction_verdict_tag`,
`adjunction_verdict_is_accepted`, `all_preservation_holds` и
`all_gain_holds`.

## Проверка эквивалентности по Йонеде (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` агрегирует записи `ObserverAgreement` (`AgreementStatus`:
`Agree` или `Disagree`), сравнивающие проекции `ShapeObservation`
(`EndUserView`, `PeerCogView`, `StakeholderView`, `AuditorView`,
`AdversaryView`) по каноническому реестру из пяти наблюдателей:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` возвращает `true` тогда и только
тогда, когда `agreements` непуст и выполняется `all_agreements_agree`;
`count_disagreements` подсчитывает записи `Disagree`, а мост ядра
`kernel_arch_yoneda_canonical_roster_complete` требует присутствия полного
реестра из пяти наблюдателей. Вспомогательные функции и закрепители (pins):
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` и `agreement_status_disjoint_pin`.

## Композиция (`composition.vr`) {#composition-composition-vr}

Типизированная композиция `A ⊗ B` возвращает `CompositionResult`
(`Composed(ModuleShape)` или `Rejected(List<AntiPatternViolation>)`) со
вспомогательными функциями `composition_result_is_composed`,
`composition_result_tag` и `composition_result_violation_count`.
Корректная композиция проверяет поток возможностей
(`B.requires ⊆ A.exposes`), совместимость оснований, совместимость уровней
выполнения, допустимость страты (отсутствие `LAbs`) и ацикличность;
ассоциативность `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` опирается на
`kernel_arch_composition_associative`.

## Инварианты корпуса (`corpus.vr`) {#corpus-invariants-corpus-vr}

Межпакетная верификация проверяет четыре канонических правила
`CorpusInvariant` по смонтированному графу зависимостей (возвращается
`corpus_invariant_full_list`, закреплено через
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — граф композиции ацикличен для всех пакетов.
- `FoundationConsistency` (`"foundation_consistency"`) — пакеты разделяют одно основание или объявляют явный `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — ни один пакет не объявляет `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — каждая требуемая возможность предоставляется пакетом-производителем или зарегистрирована с `transfers_privilege: true` в `capability_ontology`.

`CorpusReport` агрегирует `total_cogs` и `violations: List<CorpusViolation>`
со вспомогательными функциями `corpus_invariant_tag`,
`corpus_invariant_name`, `corpus_report_empty()` и
`corpus_report_is_load_bearing`.

## Оркестратор фазы (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` зеркально отражает драйвер фазы ядра в
`crates/verum_kernel/src/arch_phase.rs` (подключённый к конвейеру
компилятора между выводом типов и генерацией кода VBC в
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Фаза обходит каждый
модуль без досрочного выхода, чтобы все ошибки разбора и нарушения
антипаттернов выявлялись за один проход.

Предоставляет `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` и чистые помощники
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count` и
`composition_verification_is_load_bearing`.

## Мосты разгрузки в ядро (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Каждая неразрешимая архитектурная проверка в `core.architecture` объявлена
как аксиома `@framework(ats_v, ...)` с аннотацией
`@kernel_discharge("<intrinsic>")`, направляющей проверку напрямую в ядро
доказательств:

| Подмодуль | Аксиомы `@kernel_discharge` | Разгружаемая задача |
| --- | --- | --- |
| `anti_patterns.vr` (базовое ядро) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Базовая проверка возможностей, границ, композиции, жизненного цикла, оснований, замыкания CVE, полная диспетчеризация по 46 паттернам и сквозное свидетельство корректности |
| `anti_patterns.vr` (усиливающие замыкания) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Валидация зарегистрированных пользовательских возможностей, полнота Йонеды по всем пяти наблюдателям, безусловное замыкание CVE для `Lifecycle.Theorem` и валидация грамматики ресурсов `consumes` |
| `anti_patterns.vr` (гигиена артикуляции CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Попаттернная разгрузка для `ATS-V-AP-033`..`ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Модально-темпоральные структурные инварианты и `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Неразрушающий движок контрфактуальных метрик и инвариантов |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Классификация сопряжённых рефакторингов и анализ цепочек |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Проверка эквивалентности по Йонеде для пяти наблюдателей |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Корректность `A ⊗ B` и фиксатор ассоциативности |
| `corpus.vr` | `kernel_arch_corpus_verify` | Обходчик межпакетных инвариантов корпуса (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Драйвер фазы ATS-V в компиляторе (`run_arch_phase`) |

## Межстороннее выравнивание {#cross-side-alignment}

Примитивы со стороны ядра находятся в `crates/verum_kernel/src/arch*.rs`, а
набор тестов `crates/verum_kernel/tests/k_arch_v_alignment.rs` связывает обе
стороны так, чтобы любое расхождение варианта, поля, тега или помощника
останавливало CI до слияния. Это следует той же дисциплине единого
источника истины, что и `crates/verum_common/src/well_known_types.rs` и
`core/base/primitives.vr`.

## Статус {#status}

| Файл | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `mod.vr` | **partial** | — (зонтичные реэкспорты проверенных подмодулей) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## См. также {#see-also}

- [Выводимая и закреплённая архитектура](../architecture-types/ats-v2-direction.md) — раздельные роли авторских объявлений, выводимых зависимостей и обязательств доказательства.
- [Stdlib → proof](./proof.md) — разгрузка в ядро доказательств и сертификаты.
- [Stdlib → math](./math.md) — страты MSFS и реестры фреймворков, на которые ссылается `@arch_module`.
- [Stdlib → action](./action.md) — акты исполнения стороны DC и верификация когерентности.
