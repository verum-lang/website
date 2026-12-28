---
sidebar_position: 10
title: "Corpus — межмодульные примитивы"
description: "Уровень корпуса в ATS-V: варианты CorpusInvariant, объявления @arch_corpus, транзитивный обходчик смежных модулей (AP-019 / AP-024) и межфундаментные мосты. Архитектурный примитив, живущий на уровень выше покомпонентной формы Shape."
slug: "/ru/docs/architecture-types/primitives/corpus"
locale: "ru"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — межмодульные примитивы {#corpus-cross-cog-primitives}

Восемь примитивов уровня отдельного cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
описывают архитектурное намерение *отдельного cog*. Некоторые
архитектурные дефекты не относятся к одному cog: они проявляются только
при композиции двух и более cog. **Примитивы корпуса** представляют
собой механизм для этих межмодульных проверок.

Эта страница завершает каталог примитивов. Если примитивы уровня cog
отвечают на вопрос «как выглядит *этот* cog?», то примитивы корпуса
отвечают на вопрос «как выглядит *весь граф cog* целиком?»

## 1. Зачем нужен отдельный примитив {#1-why-a-separate-primitive}

Проверки уровня отдельного cog в `@arch_module(...)` срабатывают во
время компиляции самого этого cog — дисциплина возможностей, целостность
жизненного цикла и каталог из 46 паттернов (`AP-001`..`AP-046`)
архитектурных дефектов. Но сам по себе cog не может знать такие вещи, как:

- Образует ли его цепочка `composes_with` многошаговый цикл.
- Согласовано ли заявленное им основание с каждым cog, достижимым от
  него транзитивно.
- *Предоставляются* ли возможности, указанные у него в `requires`,
  каким-либо cog в другой части корпуса (или зарегистрированы как внешние).
- Не понижает ли какой-нибудь cog в двух и более шагах далее жизненный
  цикл ниже ранга, на который претендует этот cog.

Каждое из этих свойств является эмерджентным свойством всего графа
композиции. ATS-V моделирует их с помощью схемы атрибута
`@arch_corpus(...)` и `verum_kernel::arch_corpus::verify_corpus`
(проверяемой тестами ядра и командой `verum audit --arch-discharges`
через `arch_probe`), наряду с обходчиком всего корпуса в CLI
`verum audit --arch-corpus`. (На сегодняшний день у `parse_arch_corpus`
пока нет вызовов в компиляторе и CLI, а `verum audit --arch-corpus`
запускает движок антипаттернов уровня отдельного cog по аннотированным
модулям, а не вызывает `verify_corpus` напрямую.) Поверхность на стороне Verum
находится в
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
реализация на стороне ядра находится в
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Четыре канонических инварианта корпуса {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Размер перечня зафиксирован ровно на **4** элементах (обеспечивается
функцией `corpus_invariant_roster_size_invariant()` на стороне Verum и
`architectural_pin_4_invariants_in_canonical_list` в ядре; см.
[перекрёстная фиксация сторон](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Транзитивное замыкание рёбер `composes_with` является направленным
ациклическим графом (DAG). Этот инвариант относится к корпусу, а не к
отдельному cog, поскольку обнаружение циклов требует полного графа:
локальное объявление cog `A` о композиции с `B` не несёт информации о
том, достигает ли `B` (или транзитивное замыкание `B`) обратно `A`.

Ядро запускает поиск циклов в глубину (`check_no_circular_dependencies`)
по графу `composes_with`, начиная с каждого cog, и возвращает
`CorpusViolation` со списком всех cog, участвующих в цикле, в поле
`affected_cogs` (охватывая как прямые петли, так и многошаговые кольца).

**Примечание**: дефект уровня отдельного cog
[`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
проверяет участие отдельного cog в цикле по переданному `composes_graph`;
`NoCircularDependencies` агрегирует все циклические cog по всему корпусу
в единый отчёт уровня корпуса.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Каждая пара cog `(A, B)` в корпусе должна обитать в совместимых
основаниях:

- Если `A.foundation == B.foundation`, пара тривиально согласована.
- Если `A.foundation` напрямую поглощается `B.foundation` (или наоборот)
  по каноническим включениям `Mltt → Cic` и `Hott → Cubical`, пара
  согласована без моста.
- В противном случае `check_foundation_consistency` сообщает о
  `CorpusViolation` (она проверяет равенство и прямое поглощение по
  формам корпуса без обращения к `foundation_bridges` или маркерам
  `@framework(...)`; явные мосты документируют границу для аудита
  людьми и аудита аксиом фреймворков).

Без моста уточнения, корректные в основании `A`, могут вычисляться
несовместимо в основании `B`. Прямые несовпадения смежных модулей
вызывают [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
многошаговые цепочки вызывают
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
через транзитивный обходчик смежных модулей (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Ни один cog в корпусе не может объявлять `stratum: MsfsStratum.LAbs`.
`LAbs` — пустая абсолютная граница, исключённая AFN-T α (теоремой MSFS
5.1), которую никогда не может заявить продуктивный cog. Дефект уровня
отдельного cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
перехватывает локальное объявление; `NoLAbsClaim` служит его
страховочным зеркалом на рубеже корпуса для каждого cog в реестре.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Для каждого cog `A` в корпусе каждая запись из `A.requires` должна
удовлетворять хотя бы одному из условий:

- Некоторый cog `B` в корпусе предоставляет соответствующую возможность
  (`B.exposes` содержит её).
- Возможность является пользовательской возможностью, чей тег
  присутствует в базовой канонической онтологии возможностей
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 базовых записей: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, из которых `config_admin` и
  `kernel_intrinsic` имеют `transfers_privilege: true`).

Без замыкания в корпусе остаются *неудовлетворённые требования* — cog
запрашивает возможность, которую не предоставляет ни один смежный cog и
которая не зарегистрирована базовой онтологией как внешняя.

## 3. Структурированные диагностические типы {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

На стороне ядра Rust (`verum_kernel::arch_corpus::CorpusViolation`)
первое поле называется `invariant: CorpusInvariant`. `CorpusReport` —
агрегированный результат. Пустой список `violations` означает, что
корпус прошёл все четыре инварианта:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Сопутствующие вспомогательные функции чистых данных в
`core.architecture.corpus` включают `corpus_invariant_tag`,
`corpus_invariant_name`, `corpus_invariant_full_list`,
`corpus_invariant_roster_size_invariant` и `corpus_report_empty`. В CLI
команда `verum audit --arch-corpus` запускает межмодульный анализ всего
корпуса и завершается с ненулевым кодом при обнаружении нарушений.

## 4. Аннотация — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Там, где `@arch_module(...)` аннотирует отдельный cog, `@arch_corpus(...)`
является схемой атрибута корневого уровня для многомодульного
исполняемого файла или библиотеки. Парсер ядра
(`verum_kernel::arch_parse::parse_arch_corpus` — в настоящее время
проверяется модульными тестами ядра и пока не подключён в компилятор или
драйвер CLI) разбирает два опциональных именованных поля в
`verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>`, выбирающий проверяемые
  инварианты (пропуск поля или передача `[]` по умолчанию включает все
  четыре базовых инварианта).
- **`foundation_bridges`** — список кортежей из двух элементов
  `(peer_cog, framework_corpus_label)`, разрешающих межфундаментную
  композицию для указанного смежного cog.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Передача нераспознанных имён полей в `@arch_corpus(...)` вызывает
`ArchParseError.UnknownField`. Если `invariants` опущено, по умолчанию
применяется полный канонический перечень из 4 инвариантов.

## 5. Транзитивный обходчик смежных модулей (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Два антипаттерна из каталога 46 паттернов выполняют **многошаговый**
анализ корпуса — они срабатывают, когда цепочка `composes_with` длины
`≥ 2` достигает cog, нарушающего предикат, дополняя одношаговые проверки
`AP-005` и `AP-009`:

| Антипаттерн | Предикат (глубина ≥ 2) | Резолвер |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` и ни одно из них напрямую не поглощает другое | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` вдоль цепочки | `resolve_transitive_lifecycle_regressions` |

Общий теоретико-графовый примитив находится в
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
в виде обходчика в глубину, предоставляющего `for_each_transitive_peer`:

| Параметр | Роль |
|----------|------|
| `start`    | Имя начального cog (`&str`). |
| `registry` | Реестр форм cog (`&BTreeMap<String, Shape>`), индексированный по имени. |
| `visit`    | Функция обратного вызова, вызываемая один раз для каждого достижимого смежного cog и возвращающая `ControlFlow<()>`. |

Обходчик порождает `PeerVisit { path, shape }` для каждого достижимого
cog на глубине `≥ 1` (сам `start` не выдаётся), где `path` фиксирует
цепочку от `start` до посещённого cog включительно. Резолверы отдельных
антипаттернов фильтруют по `visit.depth() >= 2` (что эквивалентно
`path.len() >= 3`, поскольку глубина 1 уже покрывается `AP-005` и
`AP-009`).

### 5.1 Зачем нужен общий обходчик {#5-1-why-a-shared-walker}

Объединение DFS-обхода, дедупликации циклов и ограничения глубины в
одном модуле ядра предотвращает расхождения между многошаговыми
проверками:

- **Единая семантика циклов** — каждый транзитивный проверщик разделяет
  одно и то же множество посещённых узлов для дедупликации.
- **Общая граница глубины** — одна константа `MAX_TRANSITIVE_DEPTH`
  ограничивает все транзитивные обходы.
- **Единая точка повторного использования** — дополнительные
  многошаговые проверки (например, многошаговый анализ
  `AP-022 CapabilityLaundering`) строятся поверх
  `for_each_transitive_peer`, не дублируя логику DFS.

### 5.2 Предотвращение циклов {#5-2-cycle-prevention}

Графы `composes_with` должны быть ациклическими (`AP-003` и
`NoCircularDependencies` обеспечивают ацикличность). Тем не менее
обходчик защищён от циклов на случай, когда `AP-003` ещё не сработал или
реестр заполнен частично: имя каждого посещённого cog записывается в
`BTreeSet<String>`, и повторное посещение уже виденного cog немедленно
прерывается.

### 5.3 Ограничение глубины {#5-3-depth-bound}

Константа `MAX_TRANSITIVE_DEPTH = 32` ограничивает глубину рекурсии на
состязательных или вырожденных графах. Когда
`path.len() >= MAX_TRANSITIVE_DEPTH`, обходчик прекращает спуск по этой
ветви и продолжает остальной обход без порождения более глубоких
посещений.

## 6. Межфундаментные мосты — `@framework(...)` {#6-cross-foundation-bridges-framework}

Когда корпус смешивает основания, не состоящие в каноническом отношении
поглощения (например, `Foundation.ZfcTwoInacc` и `Foundation.Cic`),
цитирование моста фиксируется на связующем объявлении с помощью
`@framework(bridge_corpus, "...")`, тогда как межуровневые переходы
используют специализированный атрибут `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Атрибут / разновидность | Разряжает / помечает | Примечания |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Цитирование моста оснований | Перечисляется через `verum audit --framework-axioms`; называет цитируемый функтор интерпретации без повторного доказательства в ядре (не подавляет `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Список мостов уровня корпуса `(peer_cog, corpus_label)` | Разбирается функцией `verum_kernel::arch_parse::parse_arch_corpus` (покрыто модульными тестами ядра; пока не подключено к проверкам компилятора и CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Аннотация межуровневого вызова | Разбирается функцией `verum_kernel::arch_parse::parse_bridge_tier` (пока не учитывается в `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Цитирование разрядки ядра ATS-V | Документирует контракт разрядки на стороне ядра |

Маркеры `@framework(...)` прозрачно фиксируют доверенную границу, чтобы
аудиторы (или внешние артефакты доказательств в
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
могли просмотреть каждое межфундаментное обязательство через
`verum audit --framework-axioms` и `verum audit --foundation-profiles`.

## 7. Дисциплина уровня cog, замыкающая корпус {#7-per-cog-discipline-that-closes-the-corpus}

Несколько аннотаций ATS-V уровня отдельного cog являются несущими для
проверок корпуса, хотя они объявляют локальные факты cog:

| Объявление уровня cog | Замыкание корпуса, которое его потребляет |
|---|---|
| `composes_with: [...]` | Ребро графа `NoCircularDependencies` + транзитивный обходчик смежных модулей |
| `foundation: F` | Попарная проверка `FoundationConsistency` + `AP-019` |
| `stratum: S` | Фильтр `NoLAbsClaim` (отклоняет `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Сопоставление поставщика/потребителя в `CapabilityClosure` |
| `lifecycle: L` | Анализ цепочек транзитивной регрессии жизненного цикла `AP-024` |

В этом заключается сила ATS-V: каждое утверждение уровня cog напрямую
питает инварианты уровня корпуса. Отдельные cog объявляют только свою
локальную `ModuleShape`; проверщик корпуса выводит межмодульные свойства
из реестра.

## 8. Композиция с `@arch_module` {#8-composition-with-archmodule}

Каждый cog в многомодульном корпусе объявляет своё локальное намерение
через `@arch_module(...)`; корень корпуса объявляет межмодульную
дисциплину через `@arch_corpus(...)`. Эти две аннотации компонуются
*путём агрегации*:

```verum
// уровень cog (есть у каждого cog в корпусе)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// корень корпуса (один на исполняемый файл или библиотеку)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Во время компиляции фаза ATS-V запускает
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` для каждого
модуля, порождая диагностики `AntiPatternViolation` со стабильными
кодами `ATS-V-AP-NNN`. На уровне корпуса в ядре
`verum_kernel::arch_corpus::verify_corpus(...)` (проверяемая через
`arch_probe` в рамках `verum audit --arch-discharges` и модульными
тестами ядра) оценивает все четыре проверки `CorpusInvariant` по реестру
форм и выдаёт структурированные записи `CorpusViolation`, несущие тег
инварианта (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"` или `"capability_closure"`).

## 9. Интеграция с пакетом аудита {#9-audit-bundle-integration}

Проверки как уровня отдельного cog, так и межмодульные проверки
выполняются через `verum audit`:

- **`verum audit --arch-corpus`** обходит каждый аннотированный файл
  `.vr`, агрегирует разрешённые рёбра `mount` в `composes_graph`,
  запускает проверщик антипаттернов с подключёнными смежными модулями,
  уровнями исполнения/основаниями/жизненными циклами смежных модулей и
  транзитивным разрешением смежных модулей (он не вызывает
  `verify_corpus` и не заполняет неподключённые поля обхода тела) и
  записывает `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** диспетчеризует 20 интринсиков
  разрядки ядра ATS-V (включая `kernel_arch_corpus_verify`, который
  запускает `verify_corpus` через `arch_probe`) и записывает
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** запускает набор рубежей аудита и сохраняет
  привязанные к прогону диагностики в `target/audit-reports/bundle.json`.

Чистый `CorpusReport` (`corpus_report_is_load_bearing(r) == true`) и
ноль нарушений в `verum audit --arch-corpus` подтверждают проверяемые
межмодульные архитектурные свойства.

## 10. Самоприменение — корпус типизирует сам себя {#10-self-application-the-corpus-types-itself}

Сам cog `core.architecture.corpus` объявляет
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Корпус, включающий
проверщик корпуса, проверяется самим проверщиком корпуса. Такова
дисциплина [самоприменения](../self-application.md): ATS-V типизирует
собственную реализацию тем же механизмом, который предоставляет
пользовательскому коду. Четыре канонических инварианта применяются к
`core.architecture.corpus` в той же мере, что и к любому
пользовательскому cog:

- **`NoCircularDependencies`** — `core.architecture.corpus` не
  компонуется ни с чем, что транзитивно реимпортирует его.
- **`FoundationConsistency`** — каждый транзитивный смежный модуль
  `core.architecture.corpus` использует `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` объявляет `LFnd`, а не
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` не требует ни
  одной непроизводимой возможности.

## 11. Перекрёстные ссылки {#11-cross-reference}

- [Обзор каталога антипаттернов](../anti-patterns/overview.md)
- [Примитив Capability — онтология AT-1](./capability.md)
- [Тесты перекрёстной фиксации сторон](../cross-side-pin.md)
- [Операционализация](../operationalisation.md)
- [Самоприменение](../self-application.md)
- [Моделирование состязательных угроз](../red-team.md)
