---
sidebar_position: 4
title: "architecture"
description: "Бібліотека архітектурної системи типів ATS-V — канонічні примітиви, розумні конструктори, типи специфікації CVE, каталог із 46 антипатернів, MTAC, контрфактуальний аналіз, спряження, Йонеда, композиція, корпус, онтологія спроможностей та оркестрація фази."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх 11 наборів підмодулів у core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus та phase). Мости розвантаження ядра та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/uk/docs/stdlib/architecture"
---

# `core.architecture` — архітектурна система типів ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` — це нативний бік мовою Verum для **архітектурної
системи типів (ATS-V)**. Вона дзеркально відображає примітиви ядра доведень у
`crates/verum_kernel/src/arch*.rs`, зафіксовані від розходження набором
перехресних тестів узгодження у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Рівень:** Рівень 5 (`domain`) у `core/rings.toml`.
- **Шлях монтування:** `core.architecture` (реекспортує типи, чисті
  допоміжні функції та мости розвантаження ядра з модулів `types`,
  `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` і `parse`).
- **Коли обирати `core.architecture` замість альтернатив:** використовуйте
  `@arch_module(...)` і `core.architecture` для оголошення та інспектування
  архітектурних меж на рівні пакета (`cog`), спроможностей, засад,
  життєвих циклів та інваріантів рефакторингу. Для впровадження залежностей
  під час виконання використовуйте [`core.context`](./context.md); для
  сертифікатів доведень і розвантаження тактик — [`core.proof`](./proof.md).

## Дисципліна повторного використання замість винайдення {#reuse-over-invention-discipline}

ATS-V не запроваджує окрему систему типів чи нові граматичні продукції.
Вона спирається на три наявні механізми Verum:

1. **Один типізований атрибут** — `@arch_module(...)` — що розбирається за
   стандартним синтаксисом аргументів атрибутів у `grammar/verum.ebnf`.
2. **Ця бібліотека** — звичайні типи-суми, записи та чисті функції Verum,
   які дзеркально відтворюють примітиви з боку ядра.
3. **Мости розвантаження ядра** — аксіоми `@kernel_discharge("<intrinsic>")`,
   які прив’язують нерозв’язні статичні аналізи до ядра доведень за тим
   самим зразком, що й `core.verify.separation_soundness` та
   `core.verify.codegen_soundness`.

Субструктурна дисципліна використання (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) приєднується ортогонально в місці зв’язування через
`@quantity(...)`, а не через дублювання варіантів `Capability`.

## Вибір підмодуля ATS-V {#choosing-an-atsv-submodule}

| Завдання | Що обрати | Основна поверхня |
| --- | --- | --- |
| Оголошення спроможностей, меж, рівнів виконання, страт і життєвих циклів модулів | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Реєстрація користувацьких спроможностей або інспектування каталогу з 46 антипатернів | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Моделювання еволюції архітектури, контрфактуальних компромісів і спряжених рефакторингів | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Перевірка еквівалентності Йонеди для п'яти спостерігачів, типізованої композиції `A ⊗ B` та інваріантів корпусу | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Впровадження залежностей під час виконання або розвантаження формальних сертифікатів доведень | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Швидкий старт {#quick-start}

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

## Оголошення модулів, синтаксис атрибута та покриття {#module-declarations-attribute-syntax-and-coverage}

### Область застосування перевірок {#enforcement-scope}

- **Шлюз покриття стандартної бібліотеки:** покриття атестацією
  `@arch_module(...)` у `core/` є повним — кожен файл `.vr` із
  заголовком `module core;` або `module core.<path>;` оголошує одну
  коректно розібрану межу модуля `@arch_module(...)`, що безперервно
  перевіряється перехресним тестом узгодження
  `pin_universal_arch_module_coverage_in_core` у
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Що виключається або відхиляється:** файли без заголовка
  `module core...;` не перевіряються цим шлюзом покриття стандартної
  бібліотеки. Коментарі зі згадкою `@arch_module`, атрибути на функціях і
  атрибути на вбудованих дочірніх модулях не вважаються оголошеннями рівня
  файла. Повторні атрибути `@arch_module(...)` на тій самій межі модуля
  або повторювані імена полів у межах одного атрибута відхиляються як
  дублікати оголошень.
- **Неанотовані користувацькі модулі:** під час компіляції модулі без
  оголошення `@arch_module(...)` отримують `shape_default_for_unannotated()`
  і вакуумно проходять перевірки в м’якому режимі (`strict: false`).
- **Обсяг перевірки:** шлюз покриття валідує наявність атрибута та
  синтаксис його аргументів; він не встановлює функціональну коректність
  чи повноту архітектурного аналізу модуля.

### Синтаксис аргументів атрибута (`:` проти `=`) {#attribute-argument-syntax-vs}

Канонічний синтаксис `@arch_module(...)` використовує іменовані аргументи,
розділені двокрапкою (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Парсер атрибутів у ядрі (`crates/verum_kernel/src/arch_parse.rs`) також
приймає іменовані аргументи зі знаком рівності (`field = value`),
наприклад:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Обидві форми відображаються на ту саму диспетчеризацію парсера із 13 полів.
Позиційні аргументи без імені поля завжди відхиляються з помилкою
`ArchParseError.InvalidValue`.

### Авторський намір і `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` позначає визначення, а не доведену теорему. Не
додавайте міток теорем, збережених інваріантів або свідків доведення лише
для того, щоб задовольнити покриття. Додавайте тільки ті обмеження й
свідчення, які модуль справді надає. Зокрема, пропущене поле `requires`
або `exposes` записує `false` у `ModuleShape.capability_fields`
(`CapabilityFieldPresence`) і не накладає авторського обмеження, тоді як
явно порожній список (`requires: []`) записує `true` й обмежує цю поверхню
бути порожньою.

Оголошення все одно потрібно інтерпретувати разом із розв’язаними
компілятором операціями, доступними вхідними даними аналізу та будь-якими
незалежно перевіреними свідченнями. Див.
[виведену та зафіксовану архітектуру](../architecture-types/ats-v2-direction.md)
щодо окремих ролей оголошень, виведених залежностей і зобов’язань
доведення.

## Склад модулів {#module-roster}

| Файл | Роль |
| --- | --- |
| `types.vr` | Канонічні примітиви (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), розумні конструктори `capability_*`, типи специфікації CVE та чисті допоміжні функції |
| `parse.vr` | Тип помилок парсингу `@arch_module(...)` (`ArchParseError`) і канонічний перелік із 13 полів (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Реєстр користувацьких спроможностей (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Каталог із 46 патернів (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), чисті допоміжні функції реєстру та мости розвантаження ядра |
| `mtac.vr` | Модально-часове архітектурне числення (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Недеструктивне контрфактуальне міркування (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Аналізатор спряжень рефакторингу (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Перевіряльник еквівалентності Йонеди (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Типізована композиція `A ⊗ B` (`CompositionResult`) і міст асоціативності |
| `corpus.vr` | Міжпакетні інваріанти (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Поверхня оркестратора фази компіляції (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Кореневий модуль-парасолька та реекспорти |

## Канонічні поля `@arch_module` та помилки парсера (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` повертає точні 13 імен полів, які
приймаються всередині `@arch_module(...)`, зафіксовані інваріантом
`arch_module_field_count_invariant()`.

| Поле | Очікувана форма значення | Значення |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Спроможності, які модуль відкриває назовні |
| `requires` | `List<Capability>` | Спроможності, потрібні від модулів-рівних |
| `preserves` | `List<BoundaryInvariant>` | Межові інваріанти, яких дотримуються крізь внутрішні виклики |
| `consumes` | `List<Text>` | Лінійні/афінні бюджети ресурсів у форматі `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` або `ns`) |
| `at_tier` | `Tier` | Допустимий рівень виконання (`Interp`, `Aot`, `Gpu`, `Check` або `MultiTier([...])`) |
| `foundation` | `Foundation` | Профіль метатеоретичної засади (типово `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Позиція в просторі модулів MSFS (типово `MsfsStratum.LFnd`; `LAbs` заборонено) |
| `lifecycle` | `Lifecycle` | Епістемічна стадія зрілості |
| `cve_closure_C` | `Text` | Шлях конструктивного свідка (вісь K/C у `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Крок драбини верифікації (вісь V у `CveClosure`) |
| `cve_closure_E` | `Text` | Виконувана точка входу або команда аудиту (вісь E у `CveClosure`) |
| `composes_with` | `List<Text>` | Шляхи сусідніх модулів, що компонуються з цим пакетом `cog` |
| `strict` | `Bool` | Перемикач суворого режиму (`true` перетворює відсутнє замикання CVE та м’які попередження на жорсткі помилки) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` надає п’ятиваріантний перелік `ArchParseError`
— який реалізує `Display`, `Debug`, `PartialEq` та `Eq` — разом із
функцією `arch_parse_error_tag(e: ArchParseError) -> Text`:

| Варіант | `arch_parse_error_tag` | Коли виникає |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Ім’я поля виходить за межі переліку з 13 полів (містить підказку написання при близькому збігу, коли доступна) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Значення аргументу має хибну форму AST або передане позиційно |
| `MissingRequired { field: Text }` | `"missing_required"` | Обов’язкове поле пропущене в суворому режимі |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Нерозпізнане ім’я варіанта для `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` тощо |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Вираз, переданий парсеру, не є викликом `@arch_module(...)` |

На боці ядра (`crates/verum_kernel/src/arch_parse.rs`) дубльовані атрибути
`@arch_module` або дубльовані імена полів усередині одного атрибута
додатково відхиляються з помилкою дублювання оголошення.

## Канонічні примітиви та розумні конструктори (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Спроможності та сімейства тегів {#capabilities-and-tag-families}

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

Допоміжні типи тегів:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (мілісекунди), `OnEvent(Text)`, із помічниками `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` та `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` із консервативним резервним значенням `capability_schema_inferred_default()`.

#### Розумні конструктори `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Конструктор | Сигнатура | Еквівалентне значення `Capability` |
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

### Межі, засади, рівні виконання, страти та життєві цикли {#boundaries-foundations-tiers-strata-and-lifecycles}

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

- **Допоміжні типи меж:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) та `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Поглинання засад (`foundation_directly_subsumed_by`):** рефлексивне на всіх некористувацьких варіантах плюс два канонічні включення без мосту — `Mltt` у `Cic` і `Hott` у `Cubical`. Міжпарадигмальні пари (як-от `ZfcTwoInacc` і `Hott`) потребують явного `@framework(bridge_corpus, ...)`. Позначення коду, реалізованого на стандартному Verum (`ZfcTwoInacc`), тегами `Foundation.Hott` або `Foundation.Cubical` спричиняє `FoundationForgery` (`ATS-V-AP-023`).
- **Сумісність рівнів (`tier_compatible_with`):** рефлексивна на `Interp`, `Aot` і `Gpu`, а також належність до множини щодо `MultiTier`. `Tier.Check` (лише перевірка типів) несумісний із будь-яким виконуваним рівнем.
- **Допустимість страт (`stratum_is_admissible`):** `true` для `LFnd`, `LCls` і `LClsTop`; `false` виключно для `LAbs` (заявка на `LAbs` спричиняє `ATS-V-AP-011`).
- **ЧОП рангів життєвого циклу (`lifecycle_rank` та `lifecycle_cve_glyph`):**
  `Theorem` (ранг 6, `"T"`) `>` `Definition` / `Conditional` (ранг 5, `"D"` / `"C"`) `>` `Postulate` (ранг 4, `"P"`) `>` `Plan` (ранг 3, `"Plan"`) `>` `Hypothesis` (ранг 2, `"H"`) `>` `Interpretation` (ранг 1, `"I"`, відхиляється у зрілих корпусах через `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (ранг 0, `"✗"` / `"O"`).
- **Замикання CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` впорядковує дев’ять стратегій від `Runtime` (0) через `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` до `Synthesize` (8) через `verify_strategy_rank`. `cve_closure_degree(cve)` підраховує заповнені осі (`0..=3`), а `cve_closure_is_fully_closed(cve)` істинне тоді й лише тоді, коли задано всі три осі. `CveAxisMode` (`Positive`, `Partial`, `Absent`) та `seven_configurations_closure_witness(c, v, e)` відображають кожну трійку в 27-комірковому просторі конфігурацій на її канонічний продуктивний гліф життєвого циклу (`"[T]"`, `"[C]"`, `"[H]"` або `"[I]"`).

### `ModuleShape` і чисті фіксатори надійності {#moduleshape-and-pure-soundness-pins}

`ModuleShape` — це агрегований відбиток, побудований з `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict` і
`declarations: Maybe<ShapeDeclarations>`). Чисті допоміжні функції тегів
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) і розв’язні
фіксатори інваріантів (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
виконуються безпосередньо у Verum без переходу в ядро.

## Типи специфікації CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` операціоналізує примітиви архітектурного закону
CVE, необов’язково упаковані всередині `ShapeDeclarations` (конструюються
порожніми через `shape_declarations_empty()`).

| Тип | Варіанти / Поля | Чисті помічники та семантика |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Лише `StructuralReadiness` є канонічним змістом осі CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Пакети `[T]` у суворому режимі без явного розкриття спричиняють `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Заяви поза CHL без прив’язки спричиняють `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — достатній поріг конструктивної осі |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — достатній поріг верифікаційної осі |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — достатній поріг структурної готовності |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Завершує суворі аудити після досягнення порогів; пропуск у суворому режимі спричиняє `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` змінює архітектурний закон; `L2Refinement` уточнює методологію) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Структурований запис походження для дефектів, поданих проти самої архітектури |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Класифікатор нерухомих точок з універсальною властивістю з розумними конструкторами `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Переформульовує самореференційні форми модулів як `(T_X, Fix(T_X))`; відсутність на самореференційних формах спричиняє `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Тестова заглушка: `self_reference_witness_unspecified()`. |

`FixpointCategory` має варіанти `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` та `CustomCategory(Text)`; `EndomorphismClass`
має `Contracting`, `Monotone`, `ContinuousFunctor` і
`CustomEndomorphismClass(Text)`; `FixpointTheorem` має `Banach`,
`Tarski`, `Adamek` і `Custom(Text)`.

## Онтологія користувацьких спроможностей (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Кожне `Capability.CustomCapability(name)`, використане в оголошенні
`@arch_module(...)`, повинне бути присутнім у `ATS_V_CANONICAL_CAPABILITIES`
(або в розширеному корпусом реєстрі). Незареєстровані користувацькі імена
не проходять перевірку онтології спроможностей, тож пакет не може
сфабрикувати привілейовані теги на місці.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Опис |
| --- | --- | --- |
| `"logger"` | `false` | Структурований приймач журналювання для записів журналу |
| `"metrics"` | `false` | Емітер метрик для лічильників, датчиків і гістограм |
| `"tracing"` | `false` | Емітер прольотів розподіленого трасування |
| `"config_read"` | `false` | Доступ лише для читання до сховища конфігурації |
| `"config_admin"` | `true` | Адміністративна зміна конфігурації |
| `"supervisor_spawn"` | `false` | Запуск дочірнього завдання у структурованому дереві супервізії |
| `"kernel_intrinsic"` | `true` | Виклик інтринсика ядра через `@kernel_discharge` |

Усі канонічні записи наразі мають `deprecation: Maybe.None`.

## Перелік антипатернів (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` перелічує 46 канонічних антипатернів у п’яти смугах;
кожен відображається на стабільний код `ATS-V-AP-NNN` функцією
`anti_pattern_code_str` і на короткий ідентифікатор функцією
`anti_pattern_name`. `anti_pattern_full_roster()` повертає всі 46 записів
(зафіксовано інваріантом `anti_pattern_roster_size_invariant()`), а
`anti_pattern_is_proof_honesty` ідентифікує смугу чесності доведень.

| Смуга | Коди | Типові патерни |
| --- | --- | --- |
| Ядро спроможностей і композиції | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Розширення меж, життєвого циклу та онтології | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Модально-часові гілки MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Смуга гігієни артикуляції CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Смуга чесності доведень і протидії зламу винагороди | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Кожен `AntiPatternViolation` містить `code`, `severity: Severity`
(`Error`, `Warning` або `Hint`, тегований через `severity_tag`), `summary`,
`human_message` і `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` надає `cog_name` і `parent_module: Maybe<Text>`
(типово через `diagnostic_context_default()`).

## Модально-часове архітектурне числення (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC моделює архітектуру як функтор із часу, рішень і спостерігачів у
форми модулів за допомогою `TimePoint` (`Past(Int)`, `Now`, `Future(Int)`,
`Counterfactual(Text)`), `Decision` / `DecisionOption`, `Observer`
(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`), `CounterfactualPair` і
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

Чисті помічники й фіксатори надійності: `time_point_tag`,
`time_point_precedes` (нелінійна ґратка; окремі контрфактуальні гілки
непорівнянні), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (точний перелік із п’яти спостерігачів,
зафіксований інваріантом `observer_roster_size_invariant`),
`modal_assertion_tag`, `modal_is_temporal`, `modal_is_modal`
(`modal_temporal_disjoint`), `arch_proposition_tag`,
`adjunction_witness_is_adjoint_of` (`adjunction_mirror_symmetry`) та
`time_counterfactual_branches_isolated`.

## Контрфактуальне міркування (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Недеструктивне оцінювання «що якби» порівнює базове та альтернативне
рішення `ModuleShape` за 11 базовими проєкціями `ArchMetric` і
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) та оцінює кожне твердження
стабільності до `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`).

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

Чисті помічники й фіксатори: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (повертає `true` тоді й лише тоді, коли
`invariant_evaluations` непорожній і кожен запис має статус
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` та `empty_invariants_unstable_pin`.

## Аналізатор спряжень (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Моделює рефакторинги як пари спряжених функторів `F: Old → New ⊣ G: New → Old`
у межах чотирьох канонічних розпізнавачів (`InlineExtract`,
`SpecialiseGeneralise`, `DecomposeCompose`, `StrengthenWeaken`) плюс
`CustomAdjunction(Text)` із напрямком `RefactoringDirection` (`Forward` або
`Backward`). Аналіз повертає `AdjunctionAnalysis`, що містить
`PreservedCoverage`, `GainedCoverage` і `AdjunctionVerdict` (`Accepted`,
`BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`). Послідовні
ланцюжки компонуються через `RefactoringChain` і `ChainAnalysis`; порожні
ланцюжки відхиляються предикатом `chain_acceptance_predicate` (зафіксовано
фіксаторами `empty_chain_rejected_pin` і `verdict_acceptance_uniqueness_pin`).
Чисті допоміжні функції: `canonical_adjunction_tag`,
`refactoring_direction_tag`, `adjunction_verdict_tag`,
`adjunction_verdict_is_accepted`, `all_preservation_holds` та `all_gain_holds`.

## Перевіряльник еквівалентності Йонеди (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` агрегує записи `ObserverAgreement` (`AgreementStatus`:
`Agree` або `Disagree`), порівнюючи проєкції `ShapeObservation`
(`EndUserView`, `PeerCogView`, `StakeholderView`, `AuditorView`,
`AdversaryView`) за канонічним переліком із п’яти спостерігачів:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` повертає `true` тоді й лише тоді,
коли `agreements` непорожній і виконується `all_agreements_agree`;
`count_disagreements` підраховує записи `Disagree`, а міст ядра
`kernel_arch_yoneda_canonical_roster_complete` вимагає присутності повного
переліку з п’яти спостерігачів. Допоміжні функції та фіксатори:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` та `agreement_status_disjoint_pin`.

## Композиція (`composition.vr`) {#composition-composition-vr}

Типізована композиція `A ⊗ B` повертає `CompositionResult`
(`Composed(ModuleShape)` або `Rejected(List<AntiPatternViolation>)`) із
помічниками `composition_result_is_composed`, `composition_result_tag` і
`composition_result_violation_count`. Коректно сформована композиція
перевіряє потік спроможностей (`B.requires ⊆ A.exposes`), сумісність засад,
сумісність рівнів виконання, допустимість страти (без `LAbs`) та
ациклічність; асоціативність `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` забезпечується
мостом `kernel_arch_composition_associative`.

## Корпусні інваріанти (`corpus.vr`) {#corpus-invariants-corpus-vr}

Міжпакетна верифікація перевіряє чотири канонічні правила `CorpusInvariant`
на підключеному графі залежностей (повертається функцією
`corpus_invariant_full_list`, зафіксованою інваріантом
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — граф композиції є ациклічним для всіх пакетів `cog`.
- `FoundationConsistency` (`"foundation_consistency"`) — пакети поділяють одну засаду або оголошують явний `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — жоден пакет не оголошує `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — кожна потрібна спроможність відкрита пакетом-виробником або зареєстрована з `transfers_privilege: true` у `capability_ontology`.

`CorpusReport` агрегує `total_cogs` та `violations: List<CorpusViolation>` із
помічниками `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` і `corpus_report_is_load_bearing`.

## Оркестратор фази (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` дзеркально відображає драйвер фази в ядрі у
`crates/verum_kernel/src/arch_phase.rs` (підключений до конвеєра
компілятора між виведенням типів і кодогенерацією VBC у
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Фаза обходить кожен
модуль без раннього виходу, щоб усі помилки парсингу й порушення
антипатернів виявилися за один прохід.

Надає `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` і чисті допоміжні функції
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
та `composition_verification_is_load_bearing`.

## Мости розвантаження ядра (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Кожна нерозв’язна архітектурна перевірка в `core.architecture` оголошена як
аксіома `@framework(ats_v, ...)` з анотацією
`@kernel_discharge("<intrinsic>")`, що маршрутизується безпосередньо в
ядро доведень:

| Підмодуль | Аксіоми `@kernel_discharge` | Розвантажена задача |
| --- | --- | --- |
| `anti_patterns.vr` (базове ядро) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Базова дисципліна спроможностей, меж, композиції, життєвого циклу, засад, замикання CVE, повна диспетчеризація 46 патернів і наскрізний свідок надійності |
| `anti_patterns.vr` (замикання посилення) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Валідація зареєстрованих користувацьких спроможностей, повнота п’яти спостерігачів Йонеди, безумовне замикання CVE для `Lifecycle.Theorem` і валідація граматики ресурсів `consumes` |
| `anti_patterns.vr` (гігієна артикуляції CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Попатерне розвантаження для `ATS-V-AP-033`..`ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Модально-часові структурні інваріанти та `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Недеструктивний рушій контрфактуальних метрик та інваріантів |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Класифікація спряжених рефакторингів і аналіз ланцюжків |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Перевіряльник еквівалентності Йонеди за п’ятьма спостерігачами |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Коректність `A ⊗ B` і фіксатор асоціативності |
| `corpus.vr` | `kernel_arch_corpus_verify` | Обхідник міжпакетних корпусних інваріантів (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Драйвер фази ATS-V у компіляторі (`run_arch_phase`) |

## Перехресне узгодження {#cross-side-alignment}

Примітиви з боку ядра містяться у `crates/verum_kernel/src/arch*.rs`, а
`crates/verum_kernel/tests/k_arch_v_alignment.rs` фіксує обидва боки разом,
щоб будь-яке розходження варіанта, поля, тега чи помічника зупиняло CI до
злиття. Це слідує тій самій дисципліні єдиного джерела істини, що й
`crates/verum_common/src/well_known_types.rs` і `core/base/primitives.vr`.

## Статус {#status}

| Файл | Статус | Набір відповідності |
| --- | --- | --- |
| `mod.vr` | **partial** | — (парасолькові реекспорти перевірених підмодулів) |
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

## Див. також {#see-also}

- [Виведена та зафіксована архітектура](../architecture-types/ats-v2-direction.md) — окремі ролі авторських оголошень, виведених залежностей і зобов’язань доведення.
- [Stdlib → proof](./proof.md) — розвантаження ядром доведень і сертифікати.
- [Stdlib → math](./math.md) — страти MSFS та реєстри засад, на які посилається `@arch_module`.
- [Stdlib → action](./action.md) — DC-бічні втілення та верифікація когерентності.
