---
sidebar_position: 15
title: "Самоприменение — ATS-V, аннотированная самой ATS-V"
description: "ATS-V типизирует саму себя. Каждый примитив архитектурной системы типов объявлен в cog на Verum, чья собственная ModuleShape проверяется тем же самым архитектурным проверщиком типов."
slug: "/ru/docs/architecture-types/self-application"
locale: "ru"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Самоприменение — ATS-V, аннотированная самой ATS-V {#self-application-ats-v-annotated-by-ats-v}

Утверждение о корректности системы, классифицирующей другие объекты,
сильнее тогда, когда *система выдерживает собственную классификацию*.
Архитектурная система типов, неспособная аннотировать собственные
примитивы, слабее тех артефактов, которыми она претендует управлять.

ATS-V является **самоприменимой**. Каждый примитив архитектурной системы
типов — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` и `CveClosure`, агрегированные в
`ModuleShape` (зеркально отражающую `verum_kernel::arch::Shape` в ядре),
— объявлен в модулях Verum, чьи собственные формы `@arch_module(...)`
проверяются тем же самым архитектурным проверщиком типов.

Эта страница документирует самоприменение: какой именно cog объявляет
типы ATS-V, что утверждает его форма, как рекурсия заземляется без
порочного круга и что фиксирует команда `verum audit --arch-corpus`.

## 1. Cog, который объявляет ATS-V {#1-the-cog-that-declares-ats-v}

Примитивы ATS-V живут в `core.architecture.types`. Фактическое
объявление `@arch_module(...)` и директивы `mount` в
`core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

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

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

Модуль `core.architecture.types` — как и соседние модули в каталоге
`core/architecture/` (`mod`, `types`, `capability_ontology`, `mtac`,
`counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`,
`phase`, `parse`) — объявляет себя со статусом
`Lifecycle.Definition`, основанием `Foundation.ZfcTwoInacc` и стратой
`MsfsStratum.LFnd` (`anti_patterns` задаёт
`@arch_module(lifecycle = Lifecycle.Definition)` и наследует значения по
умолчанию `Foundation.ZfcTwoInacc` и `MsfsStratum.LFnd` из
`Shape::default_for_unannotated()`). Эта дисциплина самоаттестации распространяется на всю
стандартную библиотеку: **100%** файлов `.vr` с модулями в каталоге `core/`
содержат объявления `@arch_module(...)`, что структурно обеспечивается тестом
`pin_universal_arch_module_coverage_in_core` в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Компилятор проверяет эти
заявления относительно каждого модуля точно так же, как и для любого другого
аннотированного cog.

## 2. Дисциплина — без привилегированного обходного пути {#2-the-discipline-no-privileged-escape}

**Привилегированного обходного пути не существует.** Архитектурный
проверщик типов, который валидирует прикладной код, также валидирует
`core.architecture.types` и соседние модули `core.architecture.*`.
Любое нарушение формы в модулях ATS-V стандартной библиотеки проходит
через тот же диагностический конвейер, что и пользовательский код.

Три конкретных следствия:

1. **Честность жизненного цикла на уровне `Definition`.** Поскольку
   `core.architecture.types` определяет типы и чистые вспомогательные
   функции обработки данных, а не заявляет самостоятельную теорему над
   внешним телом доказательства, он объявляет `Lifecycle.Definition`
   (`[D]`) — в соответствии с таксономией CVE, где определения
   конструктивны и исполнимы с тривиальной верификацией.
2. **Согласованность основания с монтируемыми модулями.** Его объявление
   `Foundation.ZfcTwoInacc` проверяется относительно монтируемого
   смежного модуля (`core.io`), который также занимает `ZfcTwoInacc`.
3. **Дисциплина межкомпонентного графа.** Нижестоящие модули в
   `core.architecture` — включая `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` и
   `yoneda` — чисто монтируют `core.architecture.types` без циклов
   (`AP-003`) и регрессий жизненного цикла (`AP-009`).

## 3. Почему самоприменение — больше, чем эстетика {#3-why-self-application-is-more-than-aesthetics}

Примитив, который требуется самой ATS-V, но не может быть выражен на её
собственной поверхности, указывал бы на неполноту словаря.
Самоприменение проверяет, что канонических примитивов достаточно для
описания собственных модулей ATS-V.

Три конкретные проверки:

### 3.1 Тест: способна ли ATS-V выразить собственный фундаментальный характер? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` объявляет `Foundation.ZfcTwoInacc` и
`MsfsStratum.LFnd`. Для типизации собственных модулей ATS-V не требуется
никакого особого варианта основания или страты.

### 3.2 Тест: способна ли ATS-V выразить собственную дисциплину возможностей? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` определяет чистые типы данных и тотальные
вспомогательные функции (`tier_tag`, `tier_compatible_with`,
`lifecycle_rank`, `stratum_is_admissible`,
`foundation_directly_subsumed_by` и фиксаторы корректности), не
предоставляя и не требуя фоновых возможностей. Отсутствие полей
`exposes` и `requires` (по умолчанию пустые списки с флагами отсутствия
явного указания в `CapabilityFieldPresence`) выражает это напрямую.

### 3.3 Тест: способна ли ATS-V выразить собственные правила композиции? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` монтирует `core.io` и монтируется остальными
подмодулями `core.architecture.*`. Стандартные правила ацикличного графа
композиции, совместимости оснований и упорядочения жизненного цикла
типизируют эти связи без исключений.

## 4. Заземление рекурсии без порочного круга {#4-the-recursion-grounded-by-lifecycle-theorem}

Самоприменение было бы порочным кругом, если бы корректность проверщика
зависела от исполнения тех самых определений на Verum, которые он
проверяет. Рекурсия заземляется двумя структурными границами:

1. **`Lifecycle.Definition` исключает циклические притязания на доказательство.**
   `core.architecture.types` объявляет `[D]` Definition, а не
   незаземлённую самоссылающуюся теорему `[T]` Theorem. Его чистые
   фиксаторы корректности (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   являются разрешимыми тотальными функциями над этими определениями.
2. **Доверенная база проверщика независима.** Поверхностные типы ATS-V
   находятся в Verum (`core/architecture/*.vr`), тогда как архитектурный
   парсер, алгебра композиции и проверщик антипаттернов реализованы на
   Rust в `crates/verum_kernel/src/arch*.rs`. Ядро на Rust поддаётся
   независимому аудиту, а модули на Verum зеркально отражают его типы.

Таким образом, эта рекурсия является рекурсией *самоописания*
(поверхностные модули ATS-V несут валидные аннотации ATS-V, проверяемые
компилятором), а не циклической *раскрутки* (ядро не опирается на
зеркало на Verum для валидации самого себя).

## 5. Взгляд с позиции семи слоёв CVE {#5-the-cve-seven-layer-perspective}

Самоприменение — это вопрос уровня CVE-L6: *удовлетворяет ли фреймворк
дисциплине C-V-E при применении к самому себе?* О правилах запрета
регистров на уровне L6 см.
[CVE — гигиена артикуляции](./cve/articulation-hygiene.md).

Для `core.architecture.types` в статусе `[D]` Definition:

- **C (Конструктивность):** примитивы и чистые вспомогательные функции
  реализованы непосредственно как типы и функции Verum.
- **V (Верифицируемость):** модуль проверяется ATS-V во время компиляции
  и закреплён относительно ядра на Rust тестами согласования.
- **E (Исполнимость):** типы и чистые вспомогательные функции
  компилируются и исполняются как обычный код стандартной библиотеки
  Verum.

## 6. Запись в хронике аудита {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` обходит каждый аннотированный файл `.vr` в
проекте и каталоге `core/`, строит глобальный межкомпонентный граф
монтирования, запускает `check_all_anti_patterns` для каждого cog и
записывает `target/audit-reports/arch-corpus.json`. Каждая запись cog в
`cogs` имеет схему, формируемую функцией
`audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Объемлющий отчёт фиксирует поля `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` тогда и
только тогда, когда `total_violation_count == 0`),
`annotated_cog_count`, `total_violation_count`, `violations_by_code` и
`cogs`. Отчёт по корпусу обрабатывает `core.architecture.types` по той
же самой схеме и с теми же проверками нарушений, что и любой другой
аннотированный cog — никакого специального флага освобождения от
проверок нет.

## 7. Зеркало на стороне ядра {#7-the-kernel-side-mirror}

Модули `core.architecture.*` на стороне Verum зеркально отражают модули
Rust в `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
Набор тестов перекрёстного согласования в
`crates/verum_kernel/tests/k_arch_v_alignment.rs` проверяет списки
вариантов, вспомогательные функции, записи онтологии возможностей и
имена аксиом разрядки ядра с обеих сторон.

Сторона ядра — это *доверенная база*, выполняющая архитектурную
проверку; сторона Verum — это *поверхность самоприменения*, доступная
библиотекам Verum и инструментам аудита. Любое расхождение между ними
проявляется как сбой в `k_arch_v_alignment`.

## 8. Финальное замыкание {#8-the-final-closure}

Самоприменение замыкает дисциплину фреймворка: каждый аннотированный
cog объявляет свою `ModuleShape`, ядро проверяет эту форму по каталогу
антипаттернов, а нарушения проявляются как диагностики с RFC-кодами
(`ATS-V-AP-NNN`). ATS-V включает в эту проверку собственные модули
стандартной библиотеки, а не освобождает их от неё.

## 9. Перекрёстные ссылки {#9-cross-references}

- [Обзор «Архитектура как типы»](./index.md) — фреймворк в применении
  к пользовательскому коду.
- [Восемь архитектурных примитивов](./primitives/overview.md) —
  канонический набор, который проверяет самоприменение.
- [CVE — гигиена артикуляции](./cve/articulation-hygiene.md) —
  дисциплина запрета регистров L6, которой удовлетворяет самоприменение.
- [Протокол аудита](./audit-protocol.md) — рабочий процесс аудита и
  отчёты по корпусу.
