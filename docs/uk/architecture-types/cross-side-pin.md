---
sidebar_position: 92
title: "Міжстороннє узгодження — pin-тести ядро ↔ Verum"
description: "Як оголошення `core.architecture.*` на боці Verum залишаються узгодженими з переліками та допоміжними функціями `verum_kernel::arch::*` на боці Rust між випусками. Дисципліна pin-тестів, виявлення розбіжностей і контракт тестів узгодження."
slug: "/uk/docs/architecture-types/cross-side-pin"
locale: "uk"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# Міжстороннє узгодження — `pin`-тести ядро ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V розділяє свою реалізацію між двома сторонами:

- **Бік Verum** (`core/architecture/*.vr`) — це інтерфейс,
  який бачать `cog`-и, коли пишуть `@arch_module(...)`. Типи,
  варіанти, допоміжні функції, аксіоми розвантаження ядра.
- **Бік ядра** (`crates/verum_kernel/src/arch*.rs`) — це
  реалізація на Rust, яка фактично розбирає
  `@arch_module(...)`, будує `Shape`, запускає каталог із 40
  патернів і розвантажує архітектурні інваріанти через
  інтринсики.

Обидві сторони мають збігатися. Парсер приймає рядок варіанта
`"Check"`, щоб побудувати `Tier::Check`; якщо на боці Verum
тип має назву `Tier.TierCheck`, жоден `cog` ніколи не зможе
створити оголошення, яке вдасться розібрати. Міжсторонній
`pin`-тест усуває цей клас тихих розбіжностей (drift).

## 1. Що залишається синхронізованим {#1-what-stays-in-sync}

Дисципліна `pin`-тестів охоплює **кожен варіант, кожен тег
варіанта, кожну допоміжну функцію, кожен розмір реєстру та кожен
стабільний RFC-код** для системи архітектурних типів. Конкретно
(усі кількості варіантів наведено станом на базову лінію з 53
`pin`-тестів; повний двонаправлений перелік див. у §10):

### 1.1 Примітиви повноважень і меж {#1-1-capability-boundary-primitives}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `Capability`            | `core.architecture.types.Capability`            | `verum_kernel::arch::Capability`            | 9 |
| `ResourceTag`           | `core.architecture.types.ResourceTag`           | `verum_kernel::arch::ResourceTag`           | 7 |
| `ExecTarget`            | `core.architecture.types.ExecTarget`            | `verum_kernel::arch::ExecTarget`            | 4 |
| `PrivilegeRealm`        | `core.architecture.types.PrivilegeRealm`        | `verum_kernel::arch::PrivilegeRealm`        | 4 |
| `TaskLifetime`          | `core.architecture.types.TaskLifetime`          | `verum_kernel::arch::TaskLifetime`          | 3 |
| `ExpirationPolicy`      | `core.architecture.types.ExpirationPolicy`      | `verum_kernel::arch::ExpirationPolicy`      | 3 |
| `PersistenceMedium`     | `core.architecture.types.PersistenceMedium`     | `verum_kernel::arch::PersistenceMedium`     | 3 |
| `NetProtocol`           | `core.architecture.types.NetProtocol`           | `verum_kernel::arch::NetProtocol`           | 12 |
| `NetDirection`          | `core.architecture.types.NetDirection`          | `verum_kernel::arch::NetDirection`          | 3 |
| `Boundary` (запис)      | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 полів |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | запис |

### 1.2 Життєвий цикл / фундамент / рівень / стратум {#1-2-lifecycle-foundation-tier-stratum}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9 (7 канонічних + 2 застарілі) |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 Примітиви CVE (конструктивність / верифіковність / виконуваність) {#1-3-cve-primitives-constructive-verifiable-executable}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `Purpose` (запис)      | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 поля (роль + K/V/E) |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 полів |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | запис |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | перелік (enum) |
| `CveClosure` (запис)   | `core.architecture.types.CveClosure`          | `verum_kernel::arch::CveClosure`          | запис |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 поля |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 поля |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 Таксономія дефектів {#1-4-defect-taxonomy}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | запис |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | запис |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | запис |

### 1.5 Рівень корпусу {#1-5-corpus-level}

| Елемент | Бік Verum | Бік ядра | Варіанти |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | запис |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | запис |

### 1.6 Узгодження допоміжних функцій {#1-6-helper-function-alignment}

`pin`-тест вимагає, щоб кожен метод ядра `tag()` / `code()` /
`name()` мав відповідну гілку `public fn <tag>` на боці Verum:

  - `tier_compatible_with`, `lifecycle_rank`, `lifecycle_cve_glyph`
  - `foundation_directly_subsumed_by`, `stratum_is_admissible`
  - `cve_closure_degree`, `verify_strategy_rank`
  - `executability_sense_tag`, `executability_sense_is_canonical_e`
  - `cognitive_substrate_tag`, `cognitive_substrate_default`
  - `formal_anchoring_tag`, `formal_anchoring_default`
  - `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`
  - `fixpoint_category_tag`, `endomorphism_class_tag`,
    `fixpoint_theorem_tag`, `fixpoint_class_tag`
  - `anti_pattern_code_str`, `anti_pattern_full_roster`
  - `corpus_invariant_full_list`, `corpus_invariant_tag`
  - `arch_module_canonical_fields`
  - 13 ергономічних конструкторів повноважень
    (`capability_time_bounded`, `capability_spawn_structured`, …)
  - 2 ергономічні конструктори `ExpirationPolicy`
    (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Контракт `pin`-тестів {#2-the-pin-test-contract}

Міжсторонній `pin`-тест розташований у
`crates/verum_kernel/tests/k_arch_v_alignment.rs` і забезпечує
**53 `pin`-тести**, які охоплюють: реальну типізацію за 38 правилами
в усіх трьох фундаментах, повне замикання антипатернів і
транзитивне багатокрокове замикання. `pin`-тести поділяються на
вісім груп:

| Група | Кількість `pin`-тестів | Охоплення |
|---|---|---|
| Узгодження варіантів   | 14 | множина варіантів кожного спільного переліку ↔ двійник у Verum |
| Розміри реєстрів       |  5 | допоміжні функції повного реєстру зафіксовані на точному цілому значенні |
| Наявність модулів      |  4 | модулі composition / corpus / phase / parse існують на боці Verum |
| Наявність функцій      |  6 | типізовані парсери атрибутів / допоміжні атрибути / red-team / контрфактичні / спряження / допоміжні функції Йонеди |
| Універсальне покриття  |  6 | кожен `cog` у `core/`, `core/math/`, `core/verify/`, `core/proof/` має `@arch_module(...)` |
| Зв'язування компілятора|  9 | вхідні дані фаз, допоміжні функції сесії, підключення пакета аудиту |
| Онтологія повноважень  |  3 | реєстр замикання AT-1; канонічний реєстр із 7 тегів |
| Транзитивний обхідник  |  4 | наявність обхідника + поля вхідних даних фази + резольвер сесії + живучість функціональної коректності |

**Три структурні інваріанти:**

1. **Рівність множин варіантів.** Для кожного переліку, що
   відстежується в §1, множина тегів варіантів, обчислена методами
   ядра `tag()` / `code()` / `name()`, дорівнює множині тегів
   варіантів, обчисленій однойменною допоміжною функцією на боці
   Verum.
2. **Фіксація розміру реєстру.** Кожна допоміжна функція повного
   реєстру (`observer_full_canonical_roster`,
   `anti_pattern_full_roster`, `corpus_invariant_full_list`,
   `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) має розмір, жорстко
   зафіксований на точному цілому числі в тесті. Зміна розміру
   реєстру потребує явного оновлення тесту — запобіжник від
   непомітного розширення каталогу.
3. **Наявність допоміжних функцій.** Кожна наведена вище
   допоміжна функція повинна існувати з обох боків з однаковим
   іменем і сигнатурою. Пошук `grep` по `core/architecture/*.vr`
   перевіряє наявність `public fn <helper_name>`, а бік ядра
   забезпечує наявність засобами системи типів Rust.

Коли CI запускає `pin`-тест, розбіжність у будь-якому напрямку
призводить до збою з конкретним повідомленням, що називає
відсутній або невідповідний елемент.

## 3. Чому реальний тест кращий за коментар {#3-why-a-real-test-rather-than-a-comment}

Раніші чернетки `core.architecture.types` містили коментар із
твердженням: «міжстороннє узгодження закріплене набором тестів
ядра». Цей коментар був *брехливим інваріантом* (lying invariant) —
такого тесту не існувало. Варіант на боці Verum `Tier.TierCheck`
місяцями не збігався з `Tier::Check` у ядрі, і ніхто цього не
помічав, оскільки парсер тихо відхиляв оголошення `TierCheck`, які
жоден `cog` фактично не писав.

`pin`-тест робить цей коментар правдивим. Брехливі інваріанти самі
по собі є архітектурними дефектами: вони створюють хибне відчуття
безпеки, яке заважає команді інвестувати в реальну безпеку.

## 4. Додавання нового варіанта — робочий процес {#4-adding-a-new-variant-the-workflow}

Додавання нової архітектурної концепції (нового варіанта
`Capability`, нового етапу `Lifecycle`, нового коду антипатерну)
відбувається за фіксованим шаблоном набору змін:

1. **Спочатку оновіть бік ядра.** Додайте варіант Rust-переліку в
   `crates/verum_kernel/src/arch*.rs`, а також його гілку в
   `tag()` / `code()` / `name()` і будь-які розширення методів `impl`.
2. **Оновіть бік Verum.** Додайте варіант до відповідного файлу
   `core/architecture/*.vr` разом із будь-якою гілкою допоміжної
   функції `public fn`.
3. **Оновіть `pin`-тест.** Збільште очікуваний розмір реєстру та
   додайте новий тег до канонічних списків у
   `k_arch_v_alignment.rs`.
4. **Оновіть документацію.** Розширте відповідну сторінку каталогу
   (антипатерни, примітиви, MTAC тощо), щоб описати новий варіант.

Набір змін, у якому пропущено будь-який із цих кроків, провалить
CI: або `pin`-тест виявить розбіжність, або перевіряльник типів
виловить її через невідповідність між боком Verum і боком ядра.

## 5. `pin`-тести дисципліни стандартної бібліотеки {#5-stdlib-discipline-pins}

Окрім узгодження інтерфейсів ядро ↔ Verum, файл `pin`-тестів
забезпечує три інваріанти дисциплінарного рівня для стандартної
бібліотеки Verum (`core/`):

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Кожен файл `.vr` безпосередньо в `core/math/` повинен мати
оголошення самозасвідчення `@arch_module(foundation, stratum, lifecycle)`.
Це закрило прогалину в анотуванні ATS-V, коли чотири файли
(`distributed.vr`, `guardrails.vr`, `examples.vr`, `stack_model.vr`)
не мали цього атрибута попри те, що понад 60 сусідніх файлів його
містили. `pin`-тест зчитує кожен `.vr` безпосередньо в цьому
каталозі та перевіряє наявність атрибута; підкаталоги
(`frameworks/`, `foundations/`) перевіряються власними `pin`-тестами.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Кожне публічне оголошення `mount core.math.frameworks.X` у
`frameworks/mod.vr` повинно мати відповідний виклик
`framework_record_new(...)` десь у `frameworks/registry.vr`. Конкретно:

- Усі 15 цілей монтування (`lurie_htt`, `schreiber_dcct`, …,
  `diakrisis*`, `msfs`, `bounded_arithmetic`, …) присутні в `mod.vr`.
- Усі 29 зареєстрованих фреймворків (15 рівня Standard — 7 пакетів
  цитування + 6 фундаційних реалізацій + метакласифікатор +
  спеціальний `actic.raw` — плюс 14 записів VerifiedExtension — 4
  розширення diakrisis + 4 каталоги MSFS + 6 записів обмеженої
  арифметики) присутні в `registry.vr` як виклики
  `registry_register(r, framework_record_new(...))`.
- Задекларована функція `expected_full_canonical_count()` повертає
  рівно 29, що збігається з аудитом точного підрахунку.

Цей `pin`-тест усунув попередню розбіжність у рядку документації,
де `registry.vr` заявляв «Standard frameworks: ZFC, HoTT, MLTT,
CIC, NCG, ∞-topos, cohesive», але ніколи не реєстрував їх. Рівень
Standard тепер справді містить записи фундаційних реалізацій для
`zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, кожен із
яких вказує на відповідний `cog` `core/math/<tag>.vr`.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` не повинен містити перехресних посилань на
непублічні специфікації чи неопубліковані шляхи репозиторію — кожне
таке посилання було замінено на докладний вбудований виклад під час
зачистки для посилення ATS-V.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Статична функція ядра `arch::canonical_capability_registry()`
повертає ті самі 7 канонічних тегів повноважень (`logger` /
`metrics` / `tracing` / `config_read` / `config_admin` /
`supervisor_spawn` / `kernel_intrinsic`), які оголошує
`core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES`
на боці Verum. Додавання нового канонічного повноваження вимагає
оновлення обох сторін І цього `pin`-тесту в одному наборі змін.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with` (точка входу, яку викликає конвеєр
компілятора) заповнює `DiagnosticContext.capability_ontology_registry`
зі статичного канонічного реєстру ядра. Це активує замикання AT-1
у реальних збірках — без такого зв'язування замикання спрацьовує
лише в модульних тестах (ризик тихої регресії).

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

Функція компілятора `verum_compiler::pipeline::ats_v_phase` викликає
`run_arch_phase_one_with` (а не голий `run_arch_phase_one`) і
конструює `PhaseInputs`, де `foreign_foundation_constructs`
заповнено з анотацій у тілі `@framework(corpus, "...")`. Це активує
перевірку `AP-026 FoundationContentMismatch` у реальних збірках.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Дисципліна анотування `@arch_module(...)` поширюється на
`core/verify/*.vr` та `core/proof/*.vr`. Кожен `cog` у стеку
верифікації самозасвідчується.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**Універсальний `pin`-тест.** Кожен файл `.vr` у `core/`
(рекурсивно, 2158 `cog`-ів на момент написання) повинен містити
`@arch_module(...)`. Це найсильніша архітектурна обіцянка
стандартної бібліотеки: дисципліна анотування ATS-V не є
опціональною і не обмежена окремими каталогами — це універсальний
контракт, який підписує кожен `cog`.

`pin`-тест рекурсивно обходить `core/` (виключаючи артефакти збірки
`target/`), підраховує `cog`-и за їхнім оголошенням
`^module core.X.Y;` і перевіряє, що кожен `cog` має цей атрибут.
Також перевіряється нижній поріг у 1500 `cog`-ів як межа здорового
глузду проти випадкового видалення каталогу.

Додавання нового `cog` потребує або анотування його через
`@arch_module(...)`, АБО додавання явного винятку до `pin`-тесту з
обґрунтуванням. Файли без оголошення `module` (допоміжні скрипти,
тестові заготовки) звільняються автоматично.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Три `pin`-тести операціоналізації перевіряють, що кожен `cog`
постачає свій повний інтерфейс допоміжних функцій (функції тегів,
допоміжні предикати, тести коректності). Додавання нового варіанта
або вилучення допоміжної функції потребує синхронного оновлення
відповідного `pin`-тесту.

## 7. `pin`-тести транзитивного обхідника вузлів {#7-transitive-peer-walker-pins}

Транзитивне багатокрокове замикання (AP-019 + AP-024) запроваджує
власну групу `pin`-тестів — чотири додаткові тести, які закріплюють
межу ядро ↔ компілятор для між-`cog`-ового обходу вглиб (DFS).

Сам обхідник розташований на боці ядра.
Два адаптери політики
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) компонуються з
`for_each_transitive_peer` і фільтрують відвідування за умовою
`depth ≥ 2` — пряма однокрокова смуга вже покрита стандартним
інтерфейсом розв'язання вузлів. `Session` на боці компілятора надає
дві допоміжні функції
(`resolve_transitive_lifecycle_regressions`,
`resolve_foundation_downgrades`), які знімають знімок
`arch_shape_registry` і передають керування в ядро.
`PhaseInputs` отримала два відповідні поля
(`transitive_lifecycle_regressions`, `foundation_downgrades`),
які поширюються в `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Перевіряє, що `crates/verum_kernel/src/arch_transitive.rs` надає
канонічний інтерфейс:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

Перейменування обхідника, зняття обмеження глибини або вилучення
публічних адаптерів провалює `pin`-тест. `MAX_TRANSITIVE_DEPTH = 32`
є типовою межею запобігання циклам — достатньою для кожного
реального графа, зафіксованого в корпусі.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Перевіряє одночасно, що `PhaseInputs` надає два нові поля
(`transitive_lifecycle_regressions`, `foundation_downgrades`)
і що `run_arch_phase_one_with` поширює їх у `DiagnosticContext`.
Без такого поширення резольвери заповнюють вхідні дані, але
емітери діагностики ніколи їх не бачать, тож порушення виявлялися
б лише в модульних тестах.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Перевіряє, що крейт компілятора надає дві допоміжні функції
`Session` і що `verum_compiler/src/pipeline/ats_v_phase.rs`
викликає їх. Це усуває сценарій збою «підключено в модульних
тестах, але не в реальних збірках». `pin`-тест перевіряє
`crates/verum_compiler/src/session.rs` на наявність оголошень
`resolve_transitive_lifecycle_regressions` /
`resolve_foundation_downgrades`, а `ats_v_phase.rs` — на відповідні
місця виклику та посилання на заповнені поля.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Невеликий функціональний `pin`-тест, який будує реєстр із трьох
`cog`-ів (теорема `start` → теорема `A` → гіпотеза `B`), викликає
`resolve_transitive_lifecycle_regressions` і перевіряє, що
повідомляється рівно один ланцюжок регресії з `intermediate = "A"`
та `terminal = "B"`. Пряме ребро `start → A` не регресує (обидва
є теоремами); порушує лише ланцюжок глибини 2 через `A` до `B`.

Цей `pin`-тест є *тестом живучості* для резольвера: він провалиться,
якщо фільтр `depth ≥ 2` інвертовано, запобігання циклам занадто
агресивне або рекурсія завершується неправильно.

Ці чотири тести транзитивного замикання входять до **загальної
кількості з 53 `pin`-тестів**, що покривають поверхню
міжстороннього узгодження. Додавання нового резольвера в тій самій
групі (наприклад, майбутнього адаптера `CompositionPathDeception`,
якому також знадобиться семантика `depth ≥ 2`) вимагає композиції з
`for_each_transitive_peer` — повторна реалізація DFS в окремому
файлі не пройде рев'ю.

## 8. Інтеграція з пакетом діагностики {#8-diagnostic-bundle-integration}

Агрегатор пакета аудиту (`verum audit --bundle`) обходить кожну
аксіому розвантаження ядра ATS-V і підсумовує стан розвантаження
по кожному `cog` та по кожному корпусу. Після цього випуску пакет
охоплює всі дванадцять канонічних інтринсиків розвантаження ядра:

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check` (замикання AT-1)
- `kernel_arch_yoneda_canonical_roster_complete` (замикання AT-3)
- `kernel_arch_theorem_cve_required` (замикання AT-2)
- `kernel_arch_consumes_format_check` (замикання AT-5)

`pin`-тест перевіряє, що кожен запис диспетчеризації в таблиці
інтринсиків ядра має відповідне оголошення `axiom` на боці Verum,
що запобігає просочуванню розвантажень рівня ядра повз оголошення
Verum.

## 9. Перехресні посилання {#9-cross-reference}

- [Поверхня операціоналізації](./operationalisation.md)
- [Моделювання загроз від супротивника — закриті вектори атак](./red-team.md)
- [Огляд каталогу антипатернів](./anti-patterns/overview.md)

## 10. Повний двонаправлений диференційний перелік {#10-full-bidirectional-inventory-diff}

`pin`-тести охоплюють *узгоджену поверхню* — типи та допоміжні
функції, які мають збігатися через межу ядро/Verum. Але екосистема
архітектурних типів також має зони, що свідомо існують лише на
одній зі сторін. У цьому розділі перелічено всі три зони.

### 10.1 Спільна зона (47 типів) — закріплена узгодженням {#10-1-shared-zone-47-types-alignment-pinned}

Існують обидва оголошення: `pub enum` / `pub struct` (Rust) та
`public type` (Verum); кожен варіант або поле закріплене тестом у
`k_arch_v_alignment.rs`. Будь-яка розбіжність призводить до збою CI
із конкретною діагностикою.

47 спільних типів перелічено в §1 вище та поділено на п'ять
семантичних груп (повноваження/межі, життєвий цикл/фундамент,
примітиви CVE, таксономія дефектів, рівень корпусу).

### 10.2 Зона лише ядра (9 типів) — внутрішні атрибути парсера {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Ці типи Rust існують лише на боці ядра, оскільки вони є
**внутрішніми поданнями атрибутів** — ядро розбирає вбудований
синтаксис `@arch_module(...)` / `@arch_corpus(...)` /
`@framework(...)` У ці структури, виконує аналіз над ними, а потім
відкидає їх. Вони ніколи не з'являються в коді Verum, написаному
користувачем; у `core/architecture/*.vr` немає їхніх двійників
`public type`, оскільки користувачеві ні на що там посилатися.

| Тип лише ядра | Файл | Роль |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | Розібраний вміст `@arch_corpus(...)` |
| `MtacDecisionAttr`      | `arch.rs`              | Розібраний вміст `@mtac_decision(...)` |
| `BridgeTier`            | `arch.rs`              | Оголошення мосту рівнів, розібране з `@framework(bridge_tier, ...)` |
| `DeterministicMarker`   | `arch.rs`              | Маркер `@deterministic` |
| `ShapeDelta`            | `arch_anti_pattern.rs` | Різниця між оголошеною та виведеною формою `Shape` — живить AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | Запис графа цитувань для порушень AP-009 / AP-024 |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | Класифікатор змішування регістрів для AP-006 |
| `MtacModality`          | `arch.rs`              | Внутрішній тег модальності парсера (□ / ◇ / тощо) до побудови `ModalAssertion` |
| `PeerVisit`             | `arch_transitive.rs`   | Покроковий стан DFS-обхідника; ніколи не виходить за межі обхідника |

**Обґрунтування непублікації.** Кожен із цих типів є або
(а) проміжним об'єктом парсера, який ядро створює з тексту
вихідного коду, (б) внутрішнім станом обхідника, який не має бути
спостережуваним із користувацького коду, або (в) артефактом
виявлення дефектів, час життя якого обмежений одним викликом
`arch_phase_one`. Їх розкриття вимагало б зобов'язань щодо
стабільності дротового формату для тимчасового стану — тягар
підтримки без відповідної користі для користувача.

### 10.3 Зона лише Verum (37 типів) — бібліотеки аналізу {#10-3-verum-only-zone-37-types-analysis-libraries}

Ці оголошення `public type` існують лише на боці Verum, оскільки
вони є **бібліотеками аналізу стандартної бібліотеки**,
побудованими поверх спільних примітивів. Це чистий код рівня
користувача: `cog`, який хоче обчислити контрфактичні оцінки,
провести аудит згоди спостерігачів або верифікувати свідчення
спряжень, використовує ці типи без потреби для ядра знати про них.

| Модуль | Типи лише Verum | Призначення |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | Двогілкове повернення Ok/Err для `compose_cogs(a, b)` |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | Числення «спряження-як-рефакторинг» згідно з [`adjunctions.md`](./adjunctions.md) |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Запис онтології на рівні `cog` для замикання AT-1 |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | Модально-контрфактичні міркування згідно з [`counterfactual.md`](./counterfactual.md) |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | Модально-темпоральне архітектурне числення згідно з [`mtac.md`](./mtac.md) |
| `core.architecture.parse`           | `ArchParseError` | П'ятигілковий двійник помилок розбору ядра на боці Verum (ядро повертає власний внутрішній тип помилки; цей тип перепубліковує стабільну поверхню для споживачів) |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | Результати фази для окремих `cog` і корпусів, які повертає `arch_phase_one` |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | Перехресна перевірка спостерігачів у стилі Йонеди згідно з [`audit-protocol.md`](./audit-protocol.md) |

**Обґрунтування незакріплення.** Кожен із цих типів працює
**після** межі ядра. Ядро видає значення спільної зони (`Shape`,
`ArchitecturalDefect`, `AntiPatternViolation`); типи зони лише
Verum приймають це значення на вхід і створюють аналітичні
артефакти вищого рівня (контрфактичні ряди метрик, ланцюжки
свідчень спряжень, вердикти згоди спостерігачів). Додавання
двійника на боці ядра створило б циклічну залежність: бібліотека
аналізу мусила б жити в ядрі, і ядро втратило б розділення
між ядром і простором користувача.

Дисципліна `pin`-тестів усе одно діє *транзитивно*: кожен тип
зони лише Verum, який споживає значення спільної зони,
перевіряється під час перевірки типів на відповідність множині
варіантів цього спільного значення. Якщо ядро додасть новий
варіант `Lifecycle`, гілки `match` у типі Verum
`counterfactual.ArchEvolution` зламаються, доки його не оброблять —
перевірка вичерпності примусово виявляє розбіжності без явного
`pin`-тесту.

### 10.4 Як читати перелік {#10-4-reading-the-inventory}

Щоб перевірити стан узгодженості певної концепції (наприклад, «чи
належно синхронізований `ResourceTag`?»):

1. Знайдіть тип у підтаблицях §1, щоб переконатися, що він у
   спільній зоні із закріпленими N варіантами.
2. Відкрийте `crates/verum_kernel/tests/k_arch_v_alignment.rs` і
   знайдіть тест `pin_<name>_variants_aligned`. Якщо він є —
   узгодженість варіантів забезпечено.
3. Якщо окремого `pin`-тесту немає, тип покривається
   універсальними `pin`-тестами охоплення
   (`pin_universal_arch_module_coverage_in_core`,
   `pin_mod_re_exports_full_surface`) — `pin`-тест реекспорту
   `mod.vr` зазнає збою, якщо публічна поверхня розійдеться.

Щоб провести аудит бібліотеки аналізу зони лише Verum (наприклад,
`core.architecture.mtac.ModalAssertion`):

1. Відкрийте відповідний файл бібліотеки аналізу в
   `core/architecture/`.
2. Переконайтеся, що файл включено до реєстру
   `pin_<module>_module_present` у §2, група 3.
3. Переконайтеся, що `pin`-тест наявності допоміжних функцій
   (`pin_<helper>_helpers_present` для `counterfactual` /
   `adjunction` / `yoneda`) охоплює експортовані допоміжні
   функції цього `cog`.
