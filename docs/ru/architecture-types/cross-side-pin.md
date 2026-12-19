---
sidebar_position: 92
title: "Межстороннее выравнивание — pin-тесты ядро ↔ Verum"
description: "Как объявления `core.architecture.*` на стороне Verum остаются согласованными с перечислениями и вспомогательными функциями `verum_kernel::arch::*` на стороне Rust между релизами. Дисциплина pin-тестов, обнаружение расхождений и контракт тестов согласованности."
slug: "/ru/docs/architecture-types/cross-side-pin"
locale: "ru"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# Межстороннее выравнивание — pin-тесты ядро ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

Реализация ATS-V разделена на две стороны:

- **Сторона Verum** (`core/architecture/*.vr`) — это внешний интерфейс,
  который видят `cog`-модули, когда пишут `@arch_module(...)`: типы,
  варианты, вспомогательные функции и аксиомы разрядки ядра.
- **Сторона ядра** (`crates/verum_kernel/src/arch*.rs`) — это
  реализация на Rust, которая непосредственно разбирает
  `@arch_module(...)`, строит структуры `Shape`, запускает каталог из
  40 антипаттернов и разряжает архитектурные инварианты через
  интринсики.

Обе стороны обязаны совпадать. Парсер принимает строку варианта
`"Check"`, чтобы построить `Tier::Check`; если на стороне Verum тип
назван `Tier.TierCheck`, ни один `cog` никогда не сможет породить
разбираемое объявление. Межсторонний pin-тест устраняет этот класс
скрытых расхождений.

## 1. Что остаётся синхронизированным {#1-what-stays-in-sync}

Дисциплина pin-тестов охватывает **каждый вариант, каждый тег варианта,
каждую вспомогательную функцию, каждый размер реестра и каждый
стабильный код RFC** для архитектурной системы типов. Конкретно (все
счётчики вариантов приведены по базовой линии из 53 pin-тестов, см.
полный двусторонний инвентарь в §10):

### 1.1 Примитивы возможностей и границ {#1-1-capability-boundary-primitives}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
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
| `Boundary` (запись)     | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 полей |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | запись |

### 1.2 Жизненный цикл / основание / уровень / страта {#1-2-lifecycle-foundation-tier-stratum}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9 (7 канонических + 2 устаревших) |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 Примитивы CVE (Конструктивность / Верифицируемость / Исполняемость) {#1-3-cve-primitives-constructive-verifiable-executable}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
|---|---|---|---|
| `Purpose` (запись)     | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 поля (роль + K/V/E) |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 полей |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | запись |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | перечисление |
| `CveClosure` (запись)  | `core.architecture.types.CveClosure`          | `verum_kernel::arch::CveClosure`          | запись |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 поля |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 поля |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 Таксономия дефектов {#1-4-defect-taxonomy}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | запись |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | запись |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | запись |

### 1.5 Уровень корпуса {#1-5-corpus-level}

| Элемент | Сторона Verum | Сторона ядра | Варианты |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | запись |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | запись |

### 1.6 Выравнивание вспомогательных функций {#1-6-helper-function-alignment}

Pin-тест требует, чтобы каждому методу ядра `tag()` / `code()` /
`name()` соответствовала ветвь `public fn <tag>` на стороне Verum:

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
  - 13 эргономичных конструкторов возможностей
    (`capability_time_bounded`, `capability_spawn_structured`, …)
  - 2 эргономичных конструктора `ExpirationPolicy`
    (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Контракт pin-тестов {#2-the-pin-test-contract}

Межсторонний pin-тест находится в
`crates/verum_kernel/tests/k_arch_v_alignment.rs` и обеспечивает
**53 pin-теста**, охватывающих: 38-правильную реальную типизацию во всех
трёх основаниях, полное замыкание антипаттернов и транзитивное
многошаговое замыкание. Pin-тесты делятся на восемь групп:

| Группа | Число pin-тестов | Охват |
|---|---|---|
| Выравнивание вариантов      | 14 | множество вариантов каждого общего перечисления ↔ двойник в Verum |
| Размеры реестров            |  5 | вспомогательные функции полных реестров привязаны к точному целому числу |
| Наличие модулей             |  4 | модули `composition` / `corpus` / `phase` / `parse` существуют на стороне Verum |
| Наличие вспомогательных функций |  6 | парсеры типизированных атрибутов / вспомогательные атрибуты / red-team / контрфактуальный анализ / сопряжения / функции Йонеды |
| Универсальное покрытие      |  6 | каждый `cog` в `core/`, `core/math/`, `core/verify/`, `core/proof/` содержит `@arch_module(...)` |
| Подключение в компиляторе   |  9 | входные данные фаз, вспомогательные функции сессии, связка с пакетом аудита |
| Онтология возможностей      |  3 | реестр замыкания AT-1; канонический реестр из 7 тегов |
| Транзитивный обходчик       |  4 | наличие обходчика + поля входных данных фазы + резолвер сессии + живость функциональной корректности |

**Три структурных инварианта:**

1. **Равенство множеств вариантов.** Для каждого перечисления,
   отслеживаемого в §1, множество тегов вариантов, вычисляемое методами
   `tag()` / `code()` / `name()` на стороне ядра, равно множеству тегов
   вариантов, вычисляемому одноимённой вспомогательной функцией на стороне
   Verum.
2. **Фиксация размера реестра.** Для каждой вспомогательной функции
   полного реестра (`observer_full_canonical_roster`,
   `anti_pattern_full_roster`, `corpus_invariant_full_list`,
   `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) размер жёстко зафиксирован
   точным целым числом в тесте. Изменение размера реестра требует явного
   обновления теста — это защита от незаметного расширения каталога.
3. **Наличие вспомогательных функций.** Каждая перечисленная выше
   вспомогательная функция должна существовать на обеих сторонах с одним
   и тем же именем и сигнатурой. Поиск grep по `core/architecture/*.vr`
   проверяет наличие `public fn <helper_name>`, а сторона ядра
   обеспечивает наличие через систему типов Rust.

Когда CI запускает pin-тест, расхождение в любом направлении приводит к
отказу с конкретным сообщением, называющим отсутствующий или
несовпадающий элемент.

## 3. Почему реальный тест, а не комментарий {#3-why-a-real-test-rather-than-a-comment}

Ранние черновики `core.architecture.types` содержали комментарий,
утверждающий: «межстороннее выравнивание закреплено набором тестов
ядра». Этот комментарий был *ложным инвариантом* — никакого такого теста
не существовало. Вариант `Tier.TierCheck` на стороне Verum месяцами не
совпадал с `Tier::Check` в ядре, и никто этого не замечал, потому что
парсер молча отвергал объявления `TierCheck`, которые ни один `cog`
фактически не писал.

Pin-тест делает этот комментарий правдивым. Ложные инварианты сами по
себе являются архитектурными дефектами: они создают иллюзорное ощущение
безопасности, мешающее команде вкладываться в настоящую безопасность.

## 4. Добавление нового варианта — рабочий процесс {#4-adding-a-new-variant-the-workflow}

Добавление новой архитектурной концепции (нового варианта `Capability`,
новой стадии `Lifecycle`, нового кода антипаттерна) следует
фиксированному шаблону набора изменений:

1. **Сначала обновите сторону ядра.** Добавьте вариант перечисления Rust
   в `crates/verum_kernel/src/arch*.rs`, а также его ветвь `tag()` /
   `code()` / `name()` и любые расширения методов в `impl`.
2. **Обновите сторону Verum.** Добавьте вариант в соответствующий файл
   `core/architecture/*.vr`, а также любую ветвь вспомогательной
   функции `public fn`.
3. **Обновите pin-тест.** Увеличьте ожидаемый размер реестра и добавьте
   новый тег в канонические списки в `k_arch_v_alignment.rs`.
4. **Обновите документацию.** Расширьте соответствующую страницу каталога
   (антипаттерны, примитивы, MTAC, …), описав новый вариант.

Набор изменений, пропускающий любой из этих шагов, не проходит CI: либо
pin-тест перехватывает расхождение, либо система типов фиксирует ошибку,
поскольку сторона Verum и сторона ядра расходятся.

## 5. Pin-тесты дисциплины стандартной библиотеки {#5-stdlib-discipline-pins}

В дополнение к выравниванию интерфейса ядро ↔ Verum, файл pin-тестов
обеспечивает три дисциплинарных инварианта для стандартной библиотеки
Verum (`core/`):

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Каждый файл `.vr` непосредственно в `core/math/` обязан содержать
объявление самоаттестации `@arch_module(foundation, stratum, lifecycle)`.
Это закрыло пробел в аннотациях ATS-V, при котором четыре файла
(`distributed.vr`, `guardrails.vr`, `examples.vr`, `stack_model.vr`) не
имели этого атрибута, несмотря на то что более 60 соседних файлов его
несли. Pin-тест считывает каждый `.vr` непосредственно в этом каталоге
и проверяет наличие; подкаталоги (`frameworks/`, `foundations/`)
проверяются собственными pin-тестами.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Каждое публичное объявление `mount core.math.frameworks.X` в
`frameworks/mod.vr` должно иметь соответствующий вызов
`framework_record_new(...)` где-либо в `frameworks/registry.vr`.
Конкретно:

- Все 15 целевых модулей монтирования (`lurie_htt`, `schreiber_dcct`, …,
  `diakrisis*`, `msfs`, `bounded_arithmetic`, …) присутствуют в `mod.vr`.
- Все 29 зарегистрированных фреймворков (15 уровня Standard — 7 пакетов
  цитирования + 6 базовых реализаций + метаклассификатор + специальный
  `actic.raw` — плюс 14 записей `VerifiedExtension` — 4 расширения
  `diakrisis` + 4 каталога MSFS + 6 записей ограниченной арифметики)
  присутствуют в `registry.vr` как вызовы `registry_register(r,
  framework_record_new(...))`.
- Заявленная функция `expected_full_canonical_count()` возвращает ровно
  29, что соответствует аудиту по буквальному подсчёту.

Этот pin-тест устраняет прежнее расхождение в строке документации, где
`registry.vr` заявлял «Standard frameworks: ZFC, HoTT, MLTT, CIC, NCG,
∞-topos, cohesive», но никогда не регистрировал их. Теперь уровень
Standard действительно содержит записи базовых реализаций для
`zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, каждая из
которых указывает на соответствующий `cog` вида `core/math/<tag>.vr`.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` не должен содержать перекрёстных ссылок на
непубличные спецификации или неопубликованные пути репозитория — все
подобные ссылки были заменены подробным встроенным изложением в ходе
кампании по укреплению ATS-V.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Статический метод ядра `arch::canonical_capability_registry()` возвращает
те же 7 канонических тегов возможностей (`logger` / `metrics` /
`tracing` / `config_read` / `config_admin` / `supervisor_spawn` /
`kernel_intrinsic`), которые объявляет на стороне Verum
`core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES`.
Добавление новой канонической возможности требует обновления обеих
сторон И этого pin-теста в одном и том же наборе изменений.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with` (точка входа, которую вызывает конвейер
компилятора) заполняет `DiagnosticContext.capability_ontology_registry`
из статического канонического реестра ядра. Это активирует замыкание
AT-1 в реальных сборках — без этого подключения замыкание срабатывало бы
только в модульных тестах (риск скрытой регрессии).

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

Функция на стороне компилятора `verum_compiler::pipeline::ats_v_phase`
вызывает `run_arch_phase_one_with` (а не голую `run_arch_phase_one`) и
конструирует `PhaseInputs` с полем `foreign_foundation_constructs`,
заполненным из аннотаций тела `@framework(corpus, "...")`. Это
активирует проверку AP-026 `FoundationContentMismatch` в реальных
сборках.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Дисциплина аннотирования `@arch_module(...)` применяется к
`core/verify/*.vr` и `core/proof/*.vr`. Каждый `cog` в стеке
верификации выполняет самоаттестацию.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**Универсальный pin-тест.** Каждый файл `.vr` в `core/` (рекурсивно,
2158 `cog`-модулей на момент написания) обязан нести `@arch_module(...)`.
Это самое сильное архитектурное обещание стандартной библиотеки:
дисциплина аннотирования ATS-V не является опциональной и не ограничена
отдельными каталогами — это универсальный контракт, который подписывает
каждый `cog`.

Pin-тест рекурсивно обходит `core/` (исключая артефакты сборки
`target/`), подсчитывает `cog`-модули по их объявлению
`^module core.X.Y;` и проверяет, что каждый `cog` несёт этот атрибут.
Также в качестве границы разумности против случайного удаления каталога
проверяется нижний порог в 1500 `cog`-модулей.

Добавление нового `cog`-модуля требует либо аннотирования его с помощью
`@arch_module(...)`, либо добавления явного исключения в pin-тест с
обоснованием. Файлы без объявления `module` (вспомогательные файлы,
фикстуры) исключаются автоматически.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Три pin-теста операционализации проверяют, что каждый `cog` поставляет
свой полный набор вспомогательных функций (функции тегов,
вспомогательные предикаты, pin-тесты корректности). Добавление нового
варианта или удаление вспомогательной функции требует синхронного
обновления соответствующего pin-теста.

## 7. Pin-тесты транзитивного обхода смежных узлов {#7-transitive-peer-walker-pins}

Транзитивное многошаговое замыкание (AP-019 + AP-024) вводит
собственную группу pin-тестов — четыре дополнительных pin-теста,
которые фиксируют границу ядро ↔ компилятор для межузлового
DFS-обхода `cog`-модулей.

Сам обходчик находится на стороне ядра. Два адаптера политик
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) компонуются поверх
`for_each_transitive_peer` и фильтруют посещения по условию `depth ≥ 2`
— прямой одношаговый диапазон уже покрывается стандартным интерфейсом
разрешения смежных узлов. На стороне компилятора `Session`
предоставляет две вспомогательные функции
(`resolve_transitive_lifecycle_regressions`,
`resolve_foundation_downgrades`), которые снимают срез
`arch_shape_registry` и передают управление в ядро. В `PhaseInputs`
появились два соответствующих поля
(`transitive_lifecycle_regressions`, `foundation_downgrades`), которые
пробрасываются в `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Проверяет, что `crates/verum_kernel/src/arch_transitive.rs`
предоставляет канонический интерфейс:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

Переименование обходчика, снятие ограничения глубины или удаление
публичных адаптеров приводят к падению pin-теста.
`MAX_TRANSITIVE_DEPTH = 32` — это базовый порог защиты от циклов,
достаточный для любого реального графа, наблюдаемого в корпусе.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Проверяет одновременно, что `PhaseInputs` объявляет два новых поля
(`transitive_lifecycle_regressions`, `foundation_downgrades`), и что
`run_arch_phase_one_with` пробрасывает их в `DiagnosticContext`. Без
этого проброса резолверы заполняют входные структуры, но эмиттеры
диагностики их никогда не видят, поэтому нарушения проявлялись бы
только в модульных тестах.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Проверяет, что крейт компилятора предоставляет две вспомогательные
функции `Session` и что `verum_compiler/src/pipeline/ats_v_phase.rs`
вызывает их. Это закрывает режим отказа «подключено в модульных
тестах, но не в реальных сборках». Pin-тест проверяет
`crates/verum_compiler/src/session.rs` на наличие объявлений
`resolve_transitive_lifecycle_regressions` /
`resolve_foundation_downgrades` и `ats_v_phase.rs` на наличие
соответствующих мест вызова, а также обращений к заполненным полям.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Небольшой функциональный pin-тест, который конструирует реестр из трёх
`cog`-модулей (теорема `start` → теорема `A` → гипотеза `B`), вызывает
`resolve_transitive_lifecycle_regressions` и проверяет, что
зафиксирована ровно одна цепочка регрессии с `intermediate = "A"` и
`terminal = "B"`. Прямое ребро `start → A` не даёт регрессии (оба узла
являются теоремами); нарушает только цепочка глубины 2 через `A` к `B`.

Этот pin-тест является *тестом живости* (*liveness pin*) для резолвера:
он упадёт, если фильтр `depth ≥ 2` окажется инвертирован, защита от
циклов будет чрезмерной или рекурсия завершится некорректно.

Эти четыре pin-теста транзитивного замыкания входят в **общее число
53 pin-тестов**, покрывающих поверхность межстороннего выравнивания.
Добавление нового резолвера в той же группе (например, будущего
адаптера `CompositionPathDeception`, которому также потребуется
семантика глубины `≥ 2`) требует композиции поверх
`for_each_transitive_peer` — повторная реализация DFS в отдельном файле
не пройдёт ревью.

## 8. Интеграция с пакетом диагностики {#8-diagnostic-bundle-integration}

Агрегатор пакета аудита (`verum audit --bundle`) обходит каждую
аксиому разрядки ядра ATS-V и суммирует статус разрядки по каждому
`cog`-модулю и по всему корпусу. После этого релиза пакет покрывает
все двенадцать канонических интринсиков разрядки ядра:

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check` (замыкание AT-1)
- `kernel_arch_yoneda_canonical_roster_complete` (замыкание AT-3)
- `kernel_arch_theorem_cve_required` (замыкание AT-2)
- `kernel_arch_consumes_format_check` (замыкание AT-5)

Pin-тест проверяет, что каждая запись диспетчеризации в таблице
интринсиков ядра имеет соответствующее объявление `axiom` на стороне
Verum, предотвращая утечку разрядок, существующих только в ядре, мимо
объявлений Verum.

## 9. Перекрёстные ссылки {#9-cross-reference}

- [Поверхность операционализации](./operationalisation.md)
- [Состязательное моделирование угроз — закрытые векторы атак](./red-team.md)
- [Обзор каталога антипаттернов](./anti-patterns/overview.md)

## 10. Полное двустороннее сравнение инвентаря {#10-full-bidirectional-inventory-diff}

Pin-тесты покрывают *выровненную поверхность* — типы и вспомогательные
функции, которые должны совпадать на границе ядро/Verum. Но экосистема
архитектурных типов также содержит зоны, которые намеренно живут
только на одной стороне. В этом разделе перечислены три зоны.

### 10.1 Общая зона (47 типов) — закреплена pin-тестами {#10-1-shared-zone-47-types-alignment-pinned}

Существуют объявления как `pub enum` / `pub struct` (Rust), так и
`public type` (Verum); каждый вариант или поле закреплено тестом в
`k_arch_v_alignment.rs`. Любое расхождение проваливает CI с конкретной
диагностикой.

47 общих типов перечислены выше в §1 и разбиты на пять семантических
групп (возможности/границы, жизненный цикл/основание, примитивы CVE,
таксономия дефектов, уровень корпуса).

### 10.2 Зона только для ядра (9 типов) — внутренние атрибуты парсера {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Эти типы Rust существуют только на стороне ядра, поскольку представляют
собой **внутренние представления атрибутов** — ядро разбирает
встроенный синтаксис `@arch_module(...)` / `@arch_corpus(...)` /
`@framework(...)` В эти структуры, выполняет анализ над ними, а затем
отбрасывает их. Они никогда не появляются в пользовательском коде на
Verum; у них нет двойника `public type` в `core/architecture/*.vr`,
поскольку пользователю здесь не на что ссылаться.

| Тип только для ядра | Файл | Роль |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | Разобранная полезная нагрузка `@arch_corpus(...)` |
| `MtacDecisionAttr`      | `arch.rs`              | Разобранная полезная нагрузка `@mtac_decision(...)` |
| `BridgeTier`            | `arch.rs`              | Объявление моста уровней, разобранное из `@framework(bridge_tier, ...)` |
| `DeterministicMarker`   | `arch.rs`              | Маркер `@deterministic` |
| `ShapeDelta`            | `arch_anti_pattern.rs` | Разница между объявленной и выведенной структурой `Shape` — питает AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | Запись графа цитирования для нарушений AP-009 / AP-024 |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | Классификатор смешения регистров для AP-006 |
| `MtacModality`          | `arch.rs`              | Внутренний тег модальности парсера (□ / ◇ / и т. д.) до построения `ModalAssertion` |
| `PeerVisit`             | `arch_transitive.rs`   | Пошаговое состояние DFS-обходчика; никогда не покидает обходчик |

**Обоснование нераскрытия.** Каждый из этих типов является либо
(a) промежуточной структурой парсера, которую ядро порождает из
исходного текста, (b) внутренним состоянием обходчика, которое не
должно быть наблюдаемо из пользовательского кода, либо (c) артефактом
обнаружения дефектов, чьё время жизни ограничено одним вызовом
`arch_phase_one`. Их раскрытие потребовало бы взятия обязательств по
стабильности формата передачи для временного состояния — бремя
сопровождения без соразмерной ценности для пользователя.

### 10.3 Зона только для Verum (37 типов) — библиотеки анализа {#10-3-verum-only-zone-37-types-analysis-libraries}

Эти объявления `public type` существуют только на стороне Verum,
поскольку являются **библиотеками анализа стандартной библиотеки**,
построенными поверх общих примитивов. Это чистый код пользовательского
уровня: `cog`, который хочет вычислять контрфактуальные оценки,
проводить аудит согласия наблюдателей или верифицировать свидетельства
сопряжений, использует эти типы без необходимости знать о них ядру.

| Модуль | Типы только для Verum | Назначение |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | Двухветвевой возврат Ok/Err для `compose_cogs(a, b)` |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | Исчисление сопряжения как рефакторинга согласно [`adjunctions.md`](./adjunctions.md) |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Запись онтологии на уровне `cog` для замыкания AT-1 |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | Модально-контрфактуальное рассуждение согласно [`counterfactual.md`](./counterfactual.md) |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | Модально-темпоральное архитектурное исчисление согласно [`mtac.md`](./mtac.md) |
| `core.architecture.parse`           | `ArchParseError` | Пятирукавное зеркало на стороне Verum для ошибок разбора ядра (ядро возвращает свой внутренний тип ошибки; этот тип перепубликует стабильный интерфейс для потребителей) |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | Результаты фазы на уровне `cog` и корпуса, выдаваемые `arch_phase_one` |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | Перекрёстная проверка наблюдателей в стиле Йонеды согласно [`audit-protocol.md`](./audit-protocol.md) |

**Обоснование отсутствия pin-тестов.** Каждый из этих типов работает
**ниже по потоку** от границы ядра. Ядро испускает значение из общей
зоны (`Shape`, `ArchitecturalDefect`, `AntiPatternViolation`); типы
только для Verum принимают это значение и производят аналитические
артефакты более высокого уровня (ряды контрфактуальных метрик, цепочки
свидетельств сопряжения, вердикты согласия наблюдателей). Добавление
двойника на стороне ядра создало бы циклическую зависимость: библиотеке
анализа пришлось бы жить в ядре, и ядро потеряло бы разделение на ядро
и пользовательский уровень.

Дисциплина pin-тестов всё равно действует *транзитивно*: каждый тип
только для Verum, потребляющий значение из общей зоны, проверяется на
этапе проверки типов на соответствие множеству вариантов этого общего
значения. Если ядро добавит новый вариант `Lifecycle`, ветви `match`
в типе `counterfactual.ArchEvolution` на Verum сломаются до тех пор,
пока не обработают его — проверка исчерпываемости обеспечивает
обнаружение расхождений без явного pin-теста.

### 10.4 Как читать инвентарь {#10-4-reading-the-inventory}

Чтобы проверить состояние выравнивания для заданной концепции (например,
«правильно ли синхронизирован `ResourceTag`?»):

1. Найдите тип в подтаблицах §1, чтобы убедиться, что он находится в
   общей зоне с закреплёнными N вариантами.
2. Откройте `crates/verum_kernel/tests/k_arch_v_alignment.rs` и найдите
   тест `pin_<name>_variants_aligned`. Если он есть, выравнивание
   вариантов обеспечивается.
3. Если конкретного pin-теста нет, тип покрыт универсальными
   pin-тестами покрытия (`pin_universal_arch_module_coverage_in_core`,
   `pin_mod_re_exports_full_surface`) — pin-тест реэкспорта `mod.vr`
   упадёт, если публичный интерфейс разойдётся.

Чтобы проверить библиотеку анализа только для Verum (например,
`core.architecture.mtac.ModalAssertion`):

1. Откройте соответствующий файл библиотеки анализа в
   `core/architecture/`.
2. Убедитесь, что файл включён в реестр `pin_<module>_module_present`
   в группе 3 из §2.
3. Убедитесь, что pin-тест наличия вспомогательных функций
   (`pin_<helper>_helpers_present` для `counterfactual` /
   `adjunction` / `yoneda`) покрывает экспортируемые вспомогательные
   функции этого `cog`.
