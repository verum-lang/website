---
sidebar_position: 92
title: "Міжстороннє узгодження — pin-тести ядро ↔ Verum"
description: "Як оголошення `core.architecture.*` на боці Verum залишаються узгодженими з переліками, структурами та допоміжними функціями `verum_kernel::arch*` на боці Rust. Дисципліна pin-тестів, виявлення розбіжностей і повний двонаправлений перелік."
slug: "/uk/docs/architecture-types/cross-side-pin"
locale: "uk"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Міжстороннє узгодження — `pin`-тести ядро ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V розділяє свою реалізацію між двома сторонами:

- **Бік Verum** (`core/architecture/*.vr`) — це інтерфейс,
  який бачать `cog`-и, коли пишуть `@arch_module(...)` і допоміжні
  функції аналізу над чистими даними: типи, варіанти, допоміжні
  функції та аксіоми `@kernel_discharge(...)`.
- **Бік ядра** (`crates/verum_kernel/src/arch*.rs`) — це
  реалізація на Rust, яка розбирає `@arch_module(...)`, будує
  `Shape`, запускає каталог із 46 патернів (`AP-001`..`AP-046`)
  і розвантажує архітектурні інваріанти через інтринсики.

Обидві сторони мають збігатися. Парсер приймає рядок варіанта
`"Check"`, щоб побудувати `verum_kernel::arch::Tier::Check`; якби на боці Verum тип
мав назву `Tier.TierCheck`, жоден `cog` не зміг би створити
оголошення, придатне до розбору. Набір міжсторонніх `pin`-тестів
усуває цю категорію тихих розбіжностей.

## 1. Що залишається синхронізованим {#1-what-stays-in-sync}

Дисципліна `pin`-тестів охоплює **кожен спільний варіант, кожен
тег варіанта, кожну закріплену допоміжну функцію, кожен розмір
реєстру та кожен стабільний RFC-код** для системи архітектурних
типів. Повний двонаправлений перелік для всіх модулів
`core/architecture/*.vr` і `crates/verum_kernel/src/arch*.rs` див.
у §10.

### 1.1 Примітиви повноважень і меж {#1-1-capability-boundary-primitives}

| Елемент | Бік Verum | Бік ядра | Форма / варіанти |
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
| `Boundary` (запис) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 полів |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 поля |

### 1.2 Життєвий цикл / фундамент / рівень / стратум {#1-2-lifecycle-foundation-tier-stratum}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 канонічних + 2 застарілі) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Примітиви CVE (конструктивність / верифіковність / виконуваність) {#1-3-cve-primitives-constructive-verifiable-executable}

| Елемент | Бік Verum | Бік ядра | Форма / варіанти |
|---|---|---|---|
| `Purpose` (запис) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 поля (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 полів |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 поля (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 полів |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (запис) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 поля |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 поля |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 поля |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Таксономія дефектів {#1-4-defect-taxonomy}

| Елемент | Бік Verum | Бік ядра | Форма / варіанти |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 полів |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 полів |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | запис (зведене дзеркало Verum / повний контекст ядра) |

### 1.5 Рівень корпусу {#1-5-corpus-level}

| Елемент | Бік Verum | Бік ядра | Форма / варіанти |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | запис |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | запис |

Для розбору атрибутів `core.architecture.parse.ArchParseError` віддзеркалює
5 канонічних варіантів помилок Verum (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) і реалізує
`Display`, `Debug`, `PartialEq` та `Eq`, тоді як
`verum_kernel::arch_parse::ArchParseError` додає 6-й доступний лише в ядрі
варіант `DuplicateDeclaration` для повторюваних оголошень або полів без
неявного пріоритету перевизначення.

### 1.6 Узгодження допоміжних функцій {#1-6-helper-function-alignment}

Набір `pin`-тестів гарантує, що закріплені методи ядра `tag()` /
`code()` / `rank()` та предикатні методи мають відповідні допоміжні
функції `public fn` на боці Verum у `core/architecture/*.vr`:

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
- 13 ергономічних конструкторів повноважень у
  `core/architecture/types.vr` (`capability_time_bounded`,
  `capability_spawn_structured`, `capability_spawn_detached`,
  `capability_spawn_deadlined`, `capability_persist_database`,
  `capability_persist_disk`, `capability_persist_log`,
  `capability_http_inbound`, `capability_http2_inbound`,
  `capability_http3_inbound`, `capability_http_outbound`,
  `capability_grpc_inbound`, `capability_websocket_inbound`)
- 2 ергономічні конструктори `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Контракт `pin`-тестів {#2-the-pin-test-contract}

Набір міжсторонніх `pin`-тестів розташований у
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (запускається
командою `cargo test -p verum_kernel --test k_arch_v_alignment`)
і впорядковує свої інваріанти в дев'ять структурних груп:

| Група | Охоплення |
|---|---|
| Узгодження варіантів і форматів | Множина варіантів і рядки тегів кожного спільного переліку (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, примітиви CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Закріплення реєстрів і замикання | Точні розміри реєстрів (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) та вичерпне 27-коміркове `seven_configurations_closure_exhaustive` |
| Наявність модулів і реекспортів | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` та сусідні реекспорти в `core/architecture/mod.vr` |
| Наявність допоміжних функцій, парсерів і перевірок | Функції `check_*` для всіх 46 антипатернів, перевірки та аксіоми red-team, типізовані парсери атрибутів, допоміжні типи атрибутів та допоміжні функції операціоналізації для `counterfactual`, `adjunction` і `yoneda` |
| Покриття стандартної бібліотеки та реєстр | Покриття `@arch_module(...)` у `core/math/`, `core/verify/`, `core/proof/`, універсальне покриття в усьому `core/` та відповідність `frameworks/registry.vr` проти `frameworks/mod.vr` |
| Онтологія повноважень і дані red-team | Ядровий `canonical_capability_registry()` (7 канонічних тегів) ↔ `capability_ontology.vr` та поширення `PhaseInputs` |
| Конвеєр компілятора та виведення повноважень | `Session.arch_shape_registry`, між-`cog`-ові поля `PhaseInputs`, агрегування цитувань `@framework` у межах усього модуля, онтологія виведення повноважень на рівні тіла та обхідники AST |
| Транзитивний обхідник вузлів | DFS-обхідник `arch_transitive.rs`, поширення `PhaseInputs`, резольвери `Session` та перевірка живучості для глибини `≥ 2` |
| Гігієна публічних файлів | `pin_no_internal_references_in_arch_vr` гарантує, що `core/architecture/*.vr` не містить посилань на шляхи внутрішніх специфікацій |

**Три структурні інваріанти:**

1. **Рівність множин варіантів.** Для кожного закріпленого переліку
   в §1 множина тегів варіантів, яку формують методи ядра `tag()` /
   `code()` / `name()`, дорівнює закріпленому канонічному реєстру,
   а кожен відповідний токен варіанта існує на боці Verum.
2. **Фіксація розміру реєстру.** Кожна допоміжна функція повного
   реєстру (`observer_full_canonical_roster`,
   `anti_pattern_full_roster`, `corpus_invariant_full_list`,
   `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) закріплена на своєму
   точному розмірі або вичерпній області визначення. Розширення
   каталогу вимагає оновлення `pin`-тесту в тому самому наборі змін.
3. **Наявність допоміжних функцій.** Кожна допоміжна функція
   операціоналізації має існувати як `public fn <helper_name>` у
   `core/architecture/*.vr`, тоді як система типів Rust забезпечує
   наявність двійника на боці ядра.

Коли CI запускає набір `pin`-тестів, розбіжність у будь-якому
напрямку спричиняє збій із діагностикою, що називає відсутній або
невідповідний елемент.

## 3. Чому реальний тест кращий за коментар {#3-why-a-real-test-rather-than-a-comment}

Коментарі зі ствердженням «міжстороннє узгодження закріплено» без
виконуваного тесту створюють *брехливий інваріант*: оголошення на
боці Verum може тихо розійтися з парсером ядра (наприклад,
оголошення `| TierCheck`, коли `verum_kernel::arch_parse::parse_tier` приймає
лише `"Check"`). Тест `pin_tier_variants_aligned` явно перевіряє
водночас наявність `| Check` і відсутність `| TierCheck`,
перетворюючи правило узгодження на перевірку, яку забезпечує
збірка, а не проза.

## 4. Додавання нового варіанта — робочий процес {#4-adding-a-new-variant-the-workflow}

Додавання нової архітектурної концепції (нового варіанта
`Capability`, нового етапу `Lifecycle` або нового коду
антипатерну) відбувається за фіксованим шаблоном набору змін:

1. **Спочатку оновіть бік ядра.** Додайте варіант Rust-переліку в
   `crates/verum_kernel/src/arch*.rs`, його гілку в `tag()` /
   `code()` / `name()` і будь-які розширення методів `impl` чи
   `check_*`.
2. **Оновіть бік Verum.** Додайте варіант до відповідного файлу
   `core/architecture/*.vr`, а також гілку допоміжної функції
   `public fn` і реекспорт у `core/architecture/mod.vr`, якщо це
   застосовно.
3. **Оновіть `pin`-тест.** Збільште очікуваний розмір реєстру та
   додайте новий варіант / тег / перевірку до
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Оновіть документацію.** Розширте відповідну сторінку каталогу
   (антипатерни, примітиви, MTAC, CVE), щоб описати новий варіант.

Набір змін, у якому пропущено будь-який із кодових кроків, негайно
провалить CI.

## 5. `pin`-тести дисципліни стандартної бібліотеки {#5-stdlib-discipline-pins}

Окрім узгодження інтерфейсів ядро ↔ Verum, файл
`k_arch_v_alignment.rs` забезпечує інваріанти дисципліни
стандартної бібліотеки в `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Кожен файл `.vr` безпосередньо в `core/math/` повинен мати
оголошення самозасвідчення `@arch_module(...)` (із нижнім порогом
щонайменше 60 файлів). Підкаталоги (`frameworks/`, `foundations/`)
перевіряються універсальним `pin`-тестом покриття та `pin`-тестом
реєстру.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Кожна публічна ціль `mount core.math.frameworks.X` у
`core/math/frameworks/mod.vr` повинна бути зареєстрована через
`registry_register(r, framework_record_new(...))` у
`core/math/frameworks/registry.vr`:

- Усі 15 канонічних цілей монтування (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`,
  `arnold_catastrophe`, `baez_dolan`, `owl2_fs`, `diakrisis`,
  `diakrisis_biadjunction`, `diakrisis_stack_model`,
  `diakrisis_extensions`, `diakrisis_acts`, `bounded_arithmetic`,
  `registry`, `msfs`) присутні в `mod.vr`.
- Усі 29 зареєстрованих фреймворків — 15 рівня Standard (7 пакетів
  цитування + 6 фундаційних реалізацій `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`)
  плюс 14 записів VerifiedExtension (4 розширення diakrisis + 4
  каталоги MSFS + 6 записів обмеженої арифметики) — присутні в
  `registry.vr`.
- Експоновані `populate_full_canonical` та
  `expected_full_canonical_count()` збігаються з точною
  літеральною кількістю реєстрацій — 29.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Усі дванадцять файлів у `core/architecture/*.vr` не повинні
містити посилань на шляхи внутрішніх специфікацій, зберігаючи
поверхню стандартної бібліотеки самодостатньою.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Статична функція ядра `verum_kernel::arch::canonical_capability_registry()`
повертає ті самі 7 канонічних тегів повноважень (`logger`,
`metrics`, `tracing`, `config_read`, `config_admin`,
`supervisor_spawn`, `kernel_intrinsic`), оголошені в
`core/architecture/capability_ontology.vr`. Додавання нового
канонічного повноваження вимагає спільного оновлення обох сторін і
цього `pin`-тесту.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` за замовчуванням
заповнює `DiagnosticContext.capability_ontology_registry` із
`canonical_capability_registry()`, активуючи перевірки онтології
користувацьких повноважень AT-1 у реальних збірках компілятора, а
не лише в ізольованих модульних тестах.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` викликає
`run_arch_phase_one_with` (а не голий `run_arch_phase_one`) та
конструює `PhaseInputs` із полем `foreign_foundation_constructs`,
видобутим через `extract_foreign_foundation_constructs`, що активує
`AP-026 FoundationContentMismatch` у реальних збірках.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Кожен файл `.vr` безпосередньо в `core/verify/` та `core/proof/`
повинен містити оголошення самозасвідчення `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Стандартна бібліотека `core/` підтримує **100% покриття `@arch_module`**
для всіх файлів `.vr`, що містять модулі: кожен файл `.vr` рекурсивно в
`core/` (за винятком `target/`), який розбирається із заголовком
`module core...;`, повинен нести валідні метадані межі модуля
`@arch_module(...)`, які приймають `verum_fast_parser::FastParser` і
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Це перевіряє
повне покриття оголошеннями з нулем неанотованих файлів із модулями (а не
покриття доведеннями чи відповідність модулів), підкріплене регресійним
нижнім порогом здорового глузду в `k_arch_v_alignment.rs` (щонайменше
1500 анотованих `cog`-ів) для захисту від випадкового видалення каталогу.
Файли без заголовка `module core...;` пропускаються автоматично.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Три `pin`-тести операціоналізації перевіряють, що
`core/architecture/counterfactual.vr`, `adjunction.vr` та
`yoneda.vr` постачають свої повні поверхні допоміжних функцій
`public fn` для тегів, предикатів і закріплень коректності.

## 6. `pin`-тести конвеєра компілятора та виведення повноважень {#6-compiler-pipeline-and-capability-inference-pins}

Шість `pin`-тестів закріплюють межу між `verum_kernel` і
`verum_compiler`, щоб між-`cog`-ове розв'язання та виведення
повноважень на рівні тіла виконувалися в реальних компіляціях:

- **`pin_phase_inputs_cross_cog_fields_present`** — перевіряє, що
  `PhaseInputs` експонує `composed_foundations`, `cited_lifecycles`
  і `callee_tiers`, а `run_arch_phase_one_with` поширює всі три
  поля в `DiagnosticContext` (активуючи `AP-005`, `AP-009` та
  `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** —
  перевіряє, що `verum_compiler::session::Session` експонує
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles` та
  `resolve_callee_tiers`, а `ats_v_phase.rs` викликає їх через
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — перевіряє, що `ats_v_phase.rs` обходить `module.items` через
  `collect_module_wide_foreign_foundations(module)`, завдяки чому
  `AP-026` бачить цитування `@framework(...)` по всьому тілу
  модуля.
- **`pin_capability_inference_ontology_present`** — перевіряє, що
  `verum_kernel::arch_capability_inference::ontology_size()` має
  щонайменше 30 записів, канонічні шляхи стандартної бібліотеки
  (такі як `core.io.fs.read_file`, `core.net.http.get`,
  `core.shell.exec`) розв'язуються через `lookup_capability`, а
  невідомі шляхи повертають `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  перевіряє, що `PhaseInputs.inferred_used_capabilities`
  поширюється в `DiagnosticContext.inferred_used_capabilities` для
  `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  перевіряє, що `ats_v_phase.rs` зв'язує як поелементний обхід
  (`infer_used_capabilities_in_item`), так і транзитивне модульне
  виведення на основі рядків (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) через
  `lookup_capability`.

## 7. `pin`-тести транзитивного обхідника вузлів {#7-transitive-peer-walker-pins}

Транзитивне багатокрокове замикання (`AP-019` + `AP-024`) має
власну групу з чотирьох `pin`-тестів, які закріплюють межу
ядро ↔ компілятор для між-`cog`-ового обходу вглиб (DFS).

Обхідник розташований на боці ядра в
`crates/verum_kernel/src/arch_transitive.rs`. Два адаптери політики
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) компонуються з
`for_each_transitive_peer` і фільтрують відвідування за умовою
`depth ≥ 2` — прямі однокрокові перевірки вже обробляються
стандартною поверхнею розв'язання вузлів. `Session` компілятора
експонує `resolve_transitive_lifecycle_regressions` та
`resolve_foundation_downgrades`, заповнюючи відповідні поля
`PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`), які поширюються в `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Перевіряє, що `crates/verum_kernel/src/arch_transitive.rs` надає
канонічну поверхню:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` — це безпечна щодо циклів межа глибини.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Перевіряє одночасно, що `PhaseInputs` експонує
`transitive_lifecycle_regressions` і `foundation_downgrades` та що
`run_arch_phase_one_with` поширює їх у `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Перевіряє, що `crates/verum_compiler/src/session.rs` експонує
`resolve_transitive_lifecycle_regressions` та
`resolve_foundation_downgrades`, а
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` викликає їх і
заповнює відповідні поля `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Функціональний `pin`-тест живучості, який будує реєстр із трьох
`cog`-ів (теорема `start` → теорема `A` → гіпотеза `B`), викликає
`resolve_transitive_lifecycle_regressions` і перевіряє, що
повідомляється рівно один ланцюжок регресії з `intermediate = "A"`
та `terminal = "B"`. Пряме ребро `start → A` не регресує; порушує
лише ланцюжок глибини 2 через `A` до `B`.

Будь-який додатковий багатокроковий резольвер у цій групі
компонується з `for_each_transitive_peer`, а не дублює DFS-обхід і
запобігання циклам.

## 8. Інтеграція з пакетом діагностики {#8-diagnostic-bundle-integration}

Аудитний бар'єр `verum audit --arch-discharges` (який також
викликається командою `verum audit --bundle`, що видає прив'язані
до прогону діагностики виконання з `l4_load_bearing: false`)
проходить статичним списком `arch_intrinsics` у
`crates/verum_cli/src/commands/audit.rs`. Тест
`pin_audit_bundle_walks_all_ats_v_intrinsics` закріплює всі **20**
записів, які обходить `audit.rs`:

- **Базові (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Поверхневі (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Операційний рушій (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Замикання red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Крім того, `crates/verum_kernel/src/intrinsic_dispatch.rs` і
`core/architecture/anti_patterns.vr` реєструють **8 інтринсиків
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`) — разом 28 інтринсиків
`kernel_arch_*` у таблиці диспетчеризації ядра.

## 9. Перехресні посилання {#9-cross-reference}

- [Поверхня операціоналізації](./operationalisation.md)
- [Моделювання загроз від супротивника — закриті вектори атак](./red-team.md)
- [Огляд каталогу антипатернів](./anti-patterns/overview.md)

## 10. Повний двонаправлений диференційний перелік {#10-full-bidirectional-inventory-diff}

Екосистема архітектурних типів поділяється на три зони між
`core/architecture/*.vr` та `crates/verum_kernel/src/arch*.rs`.

### 10.1 Спільна віддзеркалена зона (84 типи) {#10-1-shared-zone-47-types-alignment-pinned}

Обидва оголошення — на боці Rust (`pub enum` / `pub struct` у
`crates/verum_kernel/src/arch*.rs`) і на боці Verum (`public type`
у `core/architecture/*.vr`) — існують для **84 типів** у десяти
парних модулях:

| Парний модуль (`core/architecture/` ↔ `verum_kernel::`) | Кількість | Типи |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Примітиви повноважень/меж, життєвого циклу/фундаменту/рівня/стратуму, CVE, нерухомої точки, дефектів, `CapabilityFieldPresence` та `ModuleShape`/`Shape`, перелічені в §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 варіантів Verum із реалізаціями `Display`, `Debug`, `PartialEq`, `Eq`; ядро додає 6-й варіант `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Ключові переліки, розміри реєстрів і поверхні допоміжних функцій у
цих десяти модулях закріплені тестами в
`crates/verum_kernel/tests/k_arch_v_alignment.rs` та
реекспортуються через `core/architecture/mod.vr`.

### 10.2 Зона лише ядра (24 типи) — внутрішні структури парсера, фаз і розв'язувача {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Ці типи Rust існують лише на боці ядра, оскільки вони є
**внутрішніми поданнями атрибутів, інфраструктурою фаз,
дескрипторами зондів, станом рядкового виведення або станом
DFS-обхідника**, які користувацький код `.vr` ніколи не конструює
напряму:

| Файл | Типи лише ядра | Роль |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Таблиця метаданих життєвого циклу за варіантами та розібрані корисні навантаження атрибутів `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` і `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Класифікація/метадані груп каталогу та внутрішні вхідні дані дефектів для `AP-006`, `AP-009`, `AP-024` і `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Статичний запис таблиці онтології «шлях виклику → `Capability`» для виведення на рівні тіла |
| `arch_phase.rs` | `PhaseInputs` | Вхідні дані від компілятора, які `run_arch_phase_one_with` передає до `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Типи синтетичного стенду зондів живучості для самотестування антипатернів |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Стан рядково-поліморфного міжпроцедурного розв'язувача виведення повноважень |
| `arch_transitive.rs` | `PeerVisit` | Покроковий запис відвідування, який видає `for_each_transitive_peer` |

Збереження тимчасових внутрішніх структур парсера, фаз і
розв'язувача на боці ядра дозволяє не прив'язувати користувацькі
модулі `.vr` до нестабільних внутрішніх розкладок компілятора.

### 10.3 Зона лише Verum (1 тип) — запис реєстру онтології повноважень {#10-3-verum-only-zone-37-types-analysis-libraries}

| Модуль | Тип лише Verum | Призначення |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Запис реєстру для окремого повноваження (`name`, опис, прапорець привілеїв, метадані застарілості), що лежить в основі `ATS_V_CANONICAL_CAPABILITIES` для замикання AT-1 |

На боці ядра функція `verum_kernel::arch::canonical_capability_registry()`
експонує канонічні імена тегів безпосередньо як `Vec<String>`, а
`pin_capability_ontology_aligned` перевіряє точну рівність множин
тегів між обома сторонами.

### 10.4 Як читати перелік {#10-4-reading-the-inventory}

Щоб перевірити стан узгодженості певної концепції (наприклад,
`ResourceTag` або `CounterfactualReport`):

1. Знайдіть тип у §1 або §10.1, щоб підтвердити його модуль на боці
   Verum та двійник на боці ядра.
2. Відкрийте `crates/verum_kernel/tests/k_arch_v_alignment.rs` і
   знайдіть відповідний `pin`-тест:
   - `pin`-тести рівня варіантів (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators` тощо).
   - `pin`-тести модулів і допоміжних функцій
     (`pin_composition_module_present`, `pin_corpus_module_present`,
     `pin_phase_module_present`, `pin_parse_module_present`,
     `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - `pin`-тести реекспорту та покриття стандартної бібліотеки
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
