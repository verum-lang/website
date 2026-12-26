---
sidebar_position: 92
title: "Межстороннее выравнивание — pin-тесты ядро ↔ Verum"
description: "Как объявления `core.architecture.*` на стороне Verum остаются согласованными с перечислениями, структурами и вспомогательными функциями `verum_kernel::arch*` на стороне Rust. Дисциплина pin-тестов, обнаружение расхождений и полный двусторонний инвентарь."
slug: "/ru/docs/architecture-types/cross-side-pin"
locale: "ru"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Межстороннее выравнивание — pin-тесты ядро ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

Реализация ATS-V разделена на две стороны:

- **Сторона Verum** (`core/architecture/*.vr`) — это интерфейс,
  который видят `cog`-модули, когда пишут `@arch_module(...)` и
  вспомогательные функции анализа чистых данных: типы, варианты,
  вспомогательные функции и аксиомы `@kernel_discharge(...)`.
- **Сторона ядра** (`crates/verum_kernel/src/arch*.rs`) — это
  реализация на Rust, которая разбирает `@arch_module(...)`, строит
  структуры `Shape`, запускает каталог из 46 паттернов
  (`AP-001`..`AP-046`) и разряжает архитектурные инварианты через
  интринсики.

Обе стороны обязаны совпадать. Парсер принимает строку варианта
`"Check"`, чтобы построить `verum_kernel::arch::Tier::Check`; если бы на стороне Verum тип
назывался `Tier.TierCheck`, ни один `cog` не смог бы породить
разбираемое объявление. Набор межсторонних pin-тестов устраняет этот
класс скрытых расхождений.

## 1. Что остаётся синхронизированным {#1-what-stays-in-sync}

Дисциплина pin-тестов охватывает **каждый общий вариант, каждый тег
варианта, каждую закреплённую вспомогательную функцию, каждый размер
реестра и каждый стабильный код RFC** для архитектурной системы типов.
Полный двусторонний инвентарь по всем модулям `core/architecture/*.vr`
и `crates/verum_kernel/src/arch*.rs` приведён в §10.

### 1.1 Примитивы возможностей и границ {#1-1-capability-boundary-primitives}

| Элемент | Сторона Verum | Сторона ядра | Форма / варианты |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (запись) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 полей |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 поля |

### 1.2 Жизненный цикл / основание / уровень / страта {#1-2-lifecycle-foundation-tier-stratum}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 канонических + 2 устаревших) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Примитивы CVE (Конструктивность / Верифицируемость / Исполняемость) {#1-3-cve-primitives-constructive-verifiable-executable}

| Элемент | Сторона Verum | Сторона ядра | Форма / варианты |
|---|---|---|---|
| `Purpose` (запись) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 поля (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 полей |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 поля (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 полей |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (запись) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 поля |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 поля |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 поля |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Таксономия дефектов {#1-4-defect-taxonomy}

| Элемент | Сторона Verum | Сторона ядра | Форма / варианты |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 полей |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 полей |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | запись (сводное зеркало на стороне Verum / полный контекст ядра) |

### 1.5 Уровень корпуса {#1-5-corpus-level}

| Элемент | Сторона Verum | Сторона ядра | Форма / варианты |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | запись |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | запись |

Для разбора атрибутов `core.architecture.parse.ArchParseError` зеркально отражает 5 канонических вариантов ошибок Verum (`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) и реализует `Display`, `Debug`, `PartialEq` и `Eq`, тогда как `verum_kernel::arch_parse::ArchParseError` добавляет 6-й доступный только в ядре вариант `DuplicateDeclaration` для повторяющихся объявлений или полей без неявного приоритета переопределения.

### 1.6 Выравнивание вспомогательных функций {#1-6-helper-function-alignment}

Набор pin-тестов гарантирует, что закреплённым методам ядра `tag()` /
`code()` / `rank()` и предикатам соответствуют вспомогательные функции
`public fn` на стороне Verum в модулях `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 эргономичных конструкторов возможностей в `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 эргономичных конструктора `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Контракт pin-тестов {#2-the-pin-test-contract}

Набор межсторонних pin-тестов находится в
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (запускается через
`cargo test -p verum_kernel --test k_arch_v_alignment`) и группирует свои
инварианты в девять структурных полос:

| Полоса | Охват |
|---|---|
| Выравнивание вариантов и форматов | Множество вариантов и строки тегов каждого общего перечисления (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, примитивы CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Фиксация реестров и замыкания | Точные размеры реестров (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) и исчерпывающее 27-клеточное `seven_configurations_closure_exhaustive` |
| Наличие модулей и реэкспортов | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` и реэкспорты соседних модулей в `core/architecture/mod.vr` |
| Наличие вспомогательных функций, парсеров и проверок | Функции `check_*` для всех 46 антипаттернов, red-team проверки и аксиомы, парсеры типизированных атрибутов, типы вспомогательных атрибутов и вспомогательные функции операционализации для `counterfactual`, `adjunction` и `yoneda` |
| Покрытие стандартной библиотеки и реестр | Покрытие `@arch_module(...)` в `core/math/`, `core/verify/`, `core/proof/`, универсальное покрытие по всему `core/` и согласованность `frameworks/registry.vr` ↔ `frameworks/mod.vr` |
| Онтология возможностей и данные red-team | Ядро `canonical_capability_registry()` (7 канонических тегов) ↔ `capability_ontology.vr` и проброс через `PhaseInputs` |
| Конвейер компилятора и вывод возможностей | `Session.arch_shape_registry`, меж-cog слоты `PhaseInputs`, общемодульная агрегация ссылок `@framework`, онтология вывода возможностей по телу модуля и обходчики AST |
| Транзитивный обходчик смежных узлов | DFS-обходчик `arch_transitive.rs`, проброс `PhaseInputs`, резолверы `Session` и проверка живости для глубины `≥ 2` |
| Гигиена публичных файлов | `pin_no_internal_references_in_arch_vr` гарантирует отсутствие ссылок на внутренние пути спецификаций в `core/architecture/*.vr` |

**Три структурных инварианта:**

1. **Равенство множеств вариантов.** Для каждого закреплённого
   перечисления из §1 множество тегов вариантов, выдаваемых методами
   `tag()` / `code()` / `name()` на стороне ядра, равно закреплённому
   каноническому реестру, а каждый соответствующий токен варианта
   присутствует на стороне Verum.
2. **Фиксация размера реестра.** Каждая вспомогательная функция
   полного реестра (`observer_full_canonical_roster`,
   `anti_pattern_full_roster`, `corpus_invariant_full_list`,
   `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) закреплена за точным
   размером или исчерпывающей областью определения. Расширение каталога
   требует обновления pin-теста в том же наборе изменений.
3. **Наличие вспомогательных функций.** Каждая вспомогательная функция
   операционализации должна существовать в виде `public fn <helper_name>`
   в `core/architecture/*.vr`, тогда как система типов Rust обеспечивает
   наличие её двойника на стороне ядра.

Когда CI запускает набор pin-тестов, расхождение в любом направлении
приводит к отказу с диагностикой, называющей отсутствующий или
несовпадающий элемент.

## 3. Почему реальный тест, а не комментарий {#3-why-a-real-test-rather-than-a-comment}

Комментарии, утверждающие «межстороннее выравнивание закреплено», без
исполняемого теста создают *ложный инвариант*: объявление на стороне
Verum может незаметно разойтись с парсером ядра (например, объявлять
`| TierCheck`, когда `verum_kernel::arch_parse::parse_tier` принимает только
`"Check"`). Тест `pin_tier_variants_aligned` явно проверяет как наличие
`| Check`, так и отсутствие `| TierCheck`, превращая правило
выравнивания в проверяемую сборкой гарантию вместо прозы.

## 4. Добавление нового варианта — рабочий процесс {#4-adding-a-new-variant-the-workflow}

Добавление новой архитектурной концепции (нового варианта `Capability`,
новой стадии `Lifecycle` или нового кода антипаттерна) следует
фиксированному шаблону набора изменений:

1. **Сначала обновите сторону ядра.** Добавьте вариант перечисления Rust
   в `crates/verum_kernel/src/arch*.rs`, его ветвь `tag()` / `code()` /
   `name()` и любые расширения методов в `impl` или функций `check_*`.
2. **Обновите сторону Verum.** Добавьте вариант в соответствующий файл
   `core/architecture/*.vr`, его ветвь вспомогательной функции
   `public fn` и при необходимости реэкспорт в `core/architecture/mod.vr`.
3. **Обновите pin-тест.** Увеличьте ожидаемый размер реестра и добавьте
   новый вариант/тег/проверку в
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Обновите документацию.** Расширьте соответствующую страницу каталога
   (антипаттерны, примитивы, MTAC, CVE), описав новый вариант.

Набор изменений, пропускающий любой из шагов в коде, немедленно
проваливает CI.

## 5. Pin-тесты дисциплины стандартной библиотеки {#5-stdlib-discipline-pins}

В дополнение к выравниванию интерфейса ядро ↔ Verum, файл
`k_arch_v_alignment.rs` обеспечивает инварианты дисциплины стандартной
библиотеки над `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Каждый файл `.vr` непосредственно в `core/math/` обязан нести
объявление самоаттестации `@arch_module(...)` (с нижним порогом не
менее 60 файлов). Подкаталоги (`frameworks/`, `foundations/`)
проверяются универсальным pin-тестом покрытия и pin-тестом реестра.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Каждое публичное объявление `mount core.math.frameworks.X` в
`core/math/frameworks/mod.vr` должно быть зарегистрировано через
`registry_register(r, framework_record_new(...))` в
`core/math/frameworks/registry.vr`:

- Все 15 канонических целевых модулей монтирования (`lurie_htt`,
  `schreiber_dcct`, `connes_reconstruction`, `petz_classification`,
  `arnold_catastrophe`, `baez_dolan`, `owl2_fs`, `diakrisis`,
  `diakrisis_biadjunction`, `diakrisis_stack_model`,
  `diakrisis_extensions`, `diakrisis_acts`, `bounded_arithmetic`,
  `registry`, `msfs`) присутствуют в `mod.vr`.
- Все 29 зарегистрированных фреймворков — 15 уровня Standard (7 пакетов
  цитирования + 6 базовых реализаций `zfc_two_inacc`, `hott`, `cubical`,
  `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) плюс 14 записей
  `VerifiedExtension` (4 расширения `diakrisis` + 4 каталога MSFS +
  6 записей ограниченной арифметики) — присутствуют в `registry.vr`.
- Экспортируются `populate_full_canonical` и
  `expected_full_canonical_count()`, совпадающие с точным буквальным
  числом регистраций, равным 29.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Все двенадцать файлов в `core/architecture/*.vr` не должны содержать
ссылок на внутренние пути спецификаций, сохраняя интерфейс стандартной
библиотеки самодостаточным.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Статическая функция ядра
`verum_kernel::arch::canonical_capability_registry()` возвращает те же
7 канонических тегов возможностей (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`),
что объявлены в `core/architecture/capability_ontology.vr`. Добавление
новой канонической возможности требует одновременного обновления обеих
сторон и этого pin-теста.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

Функция `verum_kernel::arch_phase::run_arch_phase_one_with` по умолчанию
заполняет `DiagnosticContext.capability_ontology_registry` из
`canonical_capability_registry()`, активируя проверки онтологии
пользовательских возможностей AT-1 в реальных сборках компилятора, а не
только в изолированных модульных тестах.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

Модуль `crates/verum_compiler/src/pipeline/ats_v_phase.rs` вызывает
`run_arch_phase_one_with` (а не голую `run_arch_phase_one`) и
конструирует `PhaseInputs` с полем `foreign_foundation_constructs`,
извлечённым через `extract_foreign_foundation_constructs`, активируя
`AP-026 FoundationContentMismatch` в реальных сборках.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Каждый файл `.vr` непосредственно в `core/verify/` и `core/proof/`
обязан нести объявление самоаттестации `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Стандартная библиотека `core/` поддерживает **100% покрытие `@arch_module`** во всех файлах `.vr`, содержащих модули: каждый файл `.vr` рекурсивно в `core/` (исключая `target/`), который разбирается с заголовком `module core...;`, обязан нести валидные метаданные границы модуля `@arch_module(...)`, принимаемые парсером `verum_fast_parser::FastParser` и функцией `verum_kernel::arch_parse::declared_arch_shape_of_module`. Этот тест проверяет полное покрытие объявлений с нулём неаннотированных файлов, содержащих модули (а не покрытие доказательств или соответствие модулей), опираясь на регрессионный нижний порог разумности в `k_arch_v_alignment.rs` (не менее 1500 аннотированных `cog`-модулей) для защиты от случайного удаления каталогов. Файлы без заголовка `module core...;` пропускаются автоматически.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Три pin-теста операционализации проверяют, что
`core/architecture/counterfactual.vr`, `adjunction.vr` и `yoneda.vr`
поставляют полную поверхность вспомогательных функций `public fn` для
тегов, предикатов и pin-тестов корректности.

## 6. Pin-тесты конвейера компилятора и вывода возможностей {#6-compiler-pipeline-and-capability-inference-pins}

Шесть pin-тестов фиксируют границу между `verum_kernel` и
`verum_compiler`, чтобы межмодульное разрешение и вывод возможностей по
телу модуля выполнялись в реальных компиляциях:

- **`pin_phase_inputs_cross_cog_fields_present`** — проверяет, что
  `PhaseInputs` предоставляет поля `composed_foundations`,
  `cited_lifecycles` и `callee_tiers`, и что `run_arch_phase_one_with`
  пробрасывает все три поля в `DiagnosticContext` (активируя `AP-005`,
  `AP-009` и `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — проверяет,
  что `verum_compiler::session::Session` предоставляет
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles` и
  `resolve_callee_tiers`, и что `ats_v_phase.rs` вызывает их через
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —
  проверяет, что `ats_v_phase.rs` обходит `module.items` через
  `collect_module_wide_foreign_foundations(module)`, чтобы `AP-026`
  видел ссылки `@framework(...)` по всему телу модуля.
- **`pin_capability_inference_ontology_present`** — проверяет, что
  `verum_kernel::arch_capability_inference::ontology_size()` содержит не
  менее 30 записей, канонические пути стандартной библиотеки (такие как
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`)
  разрешаются через `lookup_capability`, а неизвестные пути возвращают
  `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — проверяет,
  что `PhaseInputs.inferred_used_capabilities` пробрасывается в
  `DiagnosticContext.inferred_used_capabilities` для `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  проверяет, что `ats_v_phase.rs` подключает как поэлементный обход
  (`infer_used_capabilities_in_item`), так и строчно-полиморфный
  транзитивный вывод на уровне модуля (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) через
  `lookup_capability`.

## 7. Pin-тесты транзитивного обхода смежных узлов {#7-transitive-peer-walker-pins}

Транзитивное многошаговое замыкание (`AP-019` + `AP-024`) имеет
собственную полосу из четырёх pin-тестов, фиксирующих границу
ядро ↔ компилятор для межузлового DFS-обхода `cog`-модулей.

Сам обходчик находится на стороне ядра в
`crates/verum_kernel/src/arch_transitive.rs`. Два адаптера политик
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) компонуются поверх
`for_each_transitive_peer` и фильтруют посещения по условию `depth ≥ 2`
— прямые одношаговые проверки уже покрываются стандартным интерфейсом
разрешения смежных узлов. На стороне компилятора `Session` предоставляет
`resolve_transitive_lifecycle_regressions` и
`resolve_foundation_downgrades`, заполняя соответствующие поля
`PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`), которые пробрасываются в `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Проверяет, что `crates/verum_kernel/src/arch_transitive.rs` поставляет
канонический интерфейс:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` — граница глубины, защищённая от циклов.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Проверяет одновременно, что `PhaseInputs` предоставляет
`transitive_lifecycle_regressions` и `foundation_downgrades`, и что
`run_arch_phase_one_with` пробрасывает их в `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Проверяет, что `crates/verum_compiler/src/session.rs` предоставляет
`resolve_transitive_lifecycle_regressions` и
`resolve_foundation_downgrades`, и что
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` вызывает их и
заполняет соответствующие поля `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Функциональный тест живости, который конструирует реестр из трёх
`cog`-модулей (теорема `start` → теорема `A` → гипотеза `B`), вызывает
`resolve_transitive_lifecycle_regressions` и проверяет, что возвращена
ровно одна цепочка регрессии с `intermediate = "A"` и `terminal = "B"`.
Прямое ребро `start → A` не даёт регрессии; нарушает только цепочка
глубины 2 через `A` к `B`.

Любой дополнительный многошаговый резолвер в этой полосе компонуется
поверх `for_each_transitive_peer`, а не дублирует DFS-обход и защиту
от циклов.

## 8. Интеграция с пакетом диагностики {#8-diagnostic-bundle-integration}

Шлюз `verum audit --arch-discharges` (также вызываемый из
`verum audit --bundle`, который выдаёт привязанные к запуску диагностики
исполнения с `l4_load_bearing: false`) обходит статический список
`arch_intrinsics` в `crates/verum_cli/src/commands/audit.rs`. Тест
`pin_audit_bundle_walks_all_ats_v_intrinsics` закрепляет все **20**
записей, обходимых модулем `audit.rs`:

- **Базовые (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Поверхность анализа (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Операциональный движок (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Замыкания red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Кроме того, `crates/verum_kernel/src/intrinsic_dispatch.rs` и
`core/architecture/anti_patterns.vr` регистрируют **8 интринсиков
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), что в сумме составляет 28
интринсиков `kernel_arch_*` в таблице диспетчеризации ядра.

## 9. Перекрёстные ссылки {#9-cross-reference}

- [Поверхность операционализации](./operationalisation.md)
- [Состязательное моделирование угроз — закрытые векторы атак](./red-team.md)
- [Обзор каталога антипаттернов](./anti-patterns/overview.md)

## 10. Полное двустороннее сравнение инвентаря {#10-full-bidirectional-inventory-diff}

Экосистема архитектурных типов разделяется на три зоны в пределах
`core/architecture/*.vr` и `crates/verum_kernel/src/arch*.rs`.

### 10.1 Общая зеркальная зона (84 типа) {#10-1-shared-zone-47-types-alignment-pinned}

Объявления как на Rust (`pub enum` / `pub struct` в
`crates/verum_kernel/src/arch*.rs`), так и на Verum (`public type` в
`core/architecture/*.vr`) существуют для **84 типов** в десяти парных
модулях:

| Парный модуль (`core/architecture/` ↔ `verum_kernel::`) | Число | Типы |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Примитивы возможностей/границ, жизненного цикла/основания/уровня/страты, CVE, неподвижных точек, дефектов, `CapabilityFieldPresence` и `ModuleShape`/`Shape`, перечисленные в §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 вариантов Verum, реализующих `Display`, `Debug`, `PartialEq`, `Eq`; ядро добавляет 6-й вариант `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Ключевые перечисления, размеры реестров и поверхности вспомогательных
функций в этих десяти модулях закреплены тестами в
`crates/verum_kernel/tests/k_arch_v_alignment.rs` и реэкспортированы
через `core/architecture/mod.vr`.

### 10.2 Зона только для ядра (24 типа) — внутренние структуры парсера, фаз и вывода {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Эти типы Rust существуют только на стороне ядра, поскольку представляют
собой **внутренние представления атрибутов, связующие структуры фаз,
дескрипторы зондов, состояние строчно-полиморфного вывода или состояние
DFS-обходчика**, которые пользовательский код `.vr` никогда не
конструирует напрямую:

| Файл | Типы только для ядра | Роль |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Повариантная таблица метаданных жизненного цикла и разобранная полезная нагрузка атрибутов `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` и `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Классификация/метаданные полос каталога и внутренние входные данные дефектов для `AP-006`, `AP-009`, `AP-024` и `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Запись статической таблицы онтологии «путь вызова → `Capability`» для вывода по телу модуля |
| `arch_phase.rs` | `PhaseInputs` | Поставляемые компилятором входные данные, передаваемые функцией `run_arch_phase_one_with` в `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Типы синтетической обвязки зондов живости для самотестирования антипаттернов |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Состояние механизма строчно-полиморфного межпроцедурного вывода возможностей |
| `arch_transitive.rs` | `PeerVisit` | Пошаговая запись посещения, выдаваемая функцией `for_each_transitive_peer` |

Удержание временных внутренних структур парсера, фаз и механизма вывода
на стороне ядра позволяет не привязывать пользовательские модули `.vr`
к нестабильным внутренним раскладкам компилятора.

### 10.3 Зона только для Verum (1 тип) — запись реестра онтологии возможностей {#10-3-verum-only-zone-37-types-analysis-libraries}

| Модуль | Тип только для Verum | Назначение |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Запись реестра отдельной возможности (`name`, описание, флаг привилегии, метаданные устаревания), лежащая в основе `ATS_V_CANONICAL_CAPABILITIES` для замыкания AT-1 |

На стороне ядра `verum_kernel::arch::canonical_capability_registry()`
раскрывает канонические имена тегов напрямую как `Vec<String>`, а тест
`pin_capability_ontology_aligned` проверяет точное равенство множеств
тегов между обеими сторонами.

### 10.4 Как читать инвентарь {#10-4-reading-the-inventory}

Чтобы провести аудит состояния выравнивания для заданной концепции
(например, `ResourceTag` или `CounterfactualReport`):

1. Найдите тип в §1 или §10.1, чтобы подтвердить его модуль на стороне
   Verum и двойника на стороне ядра.
2. Откройте `crates/verum_kernel/tests/k_arch_v_alignment.rs` и найдите
   соответствующий pin-тест:
   - Pin-тесты уровня вариантов (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators` и т. д.).
   - Pin-тесты модулей и вспомогательных функций
     (`pin_composition_module_present`, `pin_corpus_module_present`,
     `pin_phase_module_present`, `pin_parse_module_present`,
     `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Pin-тесты реэкспортов и покрытия стандартной библиотеки
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
