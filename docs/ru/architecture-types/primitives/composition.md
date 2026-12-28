---
sidebar_position: 4
title: "Composition — алгебра композиции cog"
description: "Примитив Composition: как компонуются cog, законы сохранения и дисциплина composes_with."
slug: "/ru/docs/architecture-types/primitives/composition"
locale: "ru"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — алгебра композиции cog {#composition-cog-composition-algebra}

**Композиция** (`Composition`) в ATS-V — это типизированное отношение
между двумя cog, при котором один из них компонуется с другим
(подключает / цитирует его). На декларативной поверхности `ModuleShape`
композиция представлена единственным полем-списком:

```verum
composes_with: List<Text>,    // имена смежных cog, с которыми компонуется данный cog
```

За этим полем стоит типизированная **алгебра композиции** `A ⊗ B`,
реализованная в `verum_kernel::arch_composition` и зеркально отражённая
в `core.architecture.composition`: какие cog имеют право компоноваться,
как возможности и метаданные объединяются на границе и каким инвариантам
должен удовлетворять результирующий граф.

## 1. Поле `composes_with` {#1-the-composeswith-field}

Каждый cog объявляет смежные cog, с которыми он компонуется, через
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Полем `composes_with` управляют два режима:

- **`composes_with: ["a", "b", "c"]`** — явный список смежных модулей.
  Фаза ATS-V и межмодульные проверки разрешают `"a"`, `"b"` и `"c"` в
  реестре форм сессии, чтобы проверить прямую и транзитивную
  совместимость оснований (`AP-005` / `AP-019`), упорядочение жизненного
  цикла (`AP-009` / `AP-024`), совместимость уровней исполнения
  (`AP-004`) и цитирование отозванных модулей (`AP-033`). Ацикличность
  (`AP-003` / `CorpusInvariant.NoCircularDependencies`) реализована в
  `verum_kernel::arch_anti_pattern` и `verum_kernel::arch_corpus` (пока
  не подключена в `phase_ats_v` из `composes_with`).
- **`composes_with: []` (или поле опущено)** — исходящие смежные модули
  композиции не объявлены (`shape_default_for_unannotated()`
  инициализирует `composes_with` значением `[]`). На уровне аудита
  корпуса `verum audit --arch-corpus` строит свой `composes_graph` для
  `AP-003` из разрешённых рёбер `mount` по всем файлам `.vr` (а не из
  объявлений `composes_with`, и без вызова `verify_corpus`).

## 2. Граф композиции {#2-the-composition-graph}

В масштабах проекта объявления `composes_with` управляют проверками
смежных модулей, тогда как `verum audit --arch-corpus` строит граф
циклов `AP-003` из разрешённых рёбер `mount` по всем файлам `.vr`.
Вместе они моделируют ориентированный граф зависимостей: ребро из cog
`A` в cog `B` фиксирует, что `A` зависит от `B` или компонуется с `B`.

Этот граф является *архитектурным скелетом* проекта. Важны три свойства:

1. **Ацикличность.** Граф должен быть направленным ациклическим графом
   (DAG). Cog, участвующий в цикле, вызывает
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), а
   проверка уровня корпуса
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   обнаруживает многошаговые циклы по всему графу.
2. **Дисциплина передачи возможностей.** При попарной композиции `A ⊗ B`
   каждая возможность из `B.requires` должна удовлетворяться из
   `A.exposes` (`B.requires ⊆ A.exposes`); любая недостающая возможность
   вызывает [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   См. [примитив Capability](./capability.md#3-capability-conservation-across-composition).
3. **Замкнутость относительно упорядочения жизненного цикла.** Если `A`
   цитирует `B` и `Lifecycle` у `A` имеет ранг `R`, то `Lifecycle` у `B`
   должен иметь ранг `≥ R` (прямое цитирование: `AP-009`; транзитивное:
   `AP-024`). См.
   [примитив Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Эти проверки образуют структурную дисциплину *алгебры композиции*.

## 3. Четыре канонических хода композиции {#3-the-four-canonical-composition-moves}

[Анализатор сопряжений](../adjunctions.md) (`core.architecture.adjunction`,
зеркально отражающий `verum_kernel::arch_adjunction`) классифицирует
архитектурные рефакторинги на четыре канонические сопряжённые пары
`F ⊣ G` (плюс `CustomAdjunction(Text)`):

| Сопряжённая пара (`CanonicalAdjunction`) | Прямой (`F`) / Обратный (`G`) | Распознаватель дельты формы |
|------------------------------------------|-------------------------------|-----------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Степень композиции уменьшается / увеличивается |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Основание и страта остаются стабильными при специализации / обобщении |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` растёт / сокращается по мере разделения или слияния cog по шву |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` растёт / сокращается |

Каждый ход несёт манифест покрытия сохранения/прироста, проверяемый
функцией `analyze_refactoring` и описанный в разделе
[Сопряжения](../adjunctions.md).

## 4. Межмодульный поток возможностей {#4-cross-cog-capability-flow}

Когда `compose(A, B)` (`A ⊗ B`) вычисляет композицию двух форм в
`verum_kernel::arch_composition`, он проверяет передачу возможностей и
детерминированно вычисляет поля скомпонованной `ModuleShape`:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Конкретно `compose(A, B)` применяет следующие правила слияния:

- **`exposes`**: объединение `A.exposes` и `B.exposes` за вычетом
  возможностей из `A.exposes`, потреблённых `B.requires` (они становятся
  внутренней передачей и больше не выставляются наружу).
- **`requires`**: объединение `A.requires` с любыми `B.requires`, не
  удовлетворёнными из `A.exposes` (когда правило 1 выполнено, каждая
  возможность из `B.requires` удовлетворяется из `A.exposes`, поэтому
  `requires` равно `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: теоретико-множественное
  объединение обеих сторон (объединённые записи `preserves` остаются
  декларациями и сами по себе не доказывают поведенческое сохранение).
- **`foundation`**: более специфичное основание по отношению
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: пересечение уровней (`compose_tiers`); конкретный
  уровень сужает множество `MultiTier`, а два множества `MultiTier`
  пересекаются.
- **`stratum`**: нижняя грань (meet) на цепи `LFnd < LCls < LClsTop`
  (`LAbs` отклоняется).
- **`lifecycle`**: жизненный цикл с меньшим рангом
  (`min(A.rank, B.rank)` — композиция настолько же зрелая, насколько
  зрел её самый слабый участник).
- **`cve_closure`**: нижняя грань по осям (каждая ось замкнута, только
  если её замыкают обе стороны; `verifiable_strategy` выбирает стратегию
  с меньшим рангом).
- **`strict`**: логическое И (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }`, поскольку композиция выводит значения, а не создаёт
  новое авторское объявление.

Любая возможность из `B.requires`, отсутствующая в `A.exposes`, отклоняет
`A ⊗ B` с [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
На уровне тела cog и многошаговых цепочек
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) и
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
защищают от необъявленного использования в теле и многошагового
повышения привилегий.

## 5. Закон ассоциативности {#5-the-associativity-law}

Архитектурная композиция должна быть **ассоциативной** для попарно
совместимых троек:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Разная расстановка скобок для совместимой тройки должна давать
совпадающие поля результирующей формы (`foundation`, `stratum`, `tier`,
`strict`, `lifecycle`). Это особенно важно, когда макросы или
многомодульные конвейеры сборки собирают композиции механически.

На стороне Verum `core.architecture.composition` объявляет мост разрядки
ядра `kernel_arch_composition_associative`; на стороне ядра модульные и
property-тесты для `verum_kernel::arch_composition` напрямую проверяют
алгебру метаданных (property-тесты проверяют поведение алгебры
метаданных, но не доказывают поведенческое уточнение скомпонованных
реализаций). Сбой не является отдельным кодом `AP-NNN` в каноническом
каталоге из 46 паттернов (`AP-001`..`AP-046`) — он напрямую проваливает
набор тестов композиции ядра.

## 6. Единичный элемент {#6-the-identity-element}

Тривиальной единичной формой служит `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Композиция двух форм по умолчанию тривиально успешна (`compose(u, u)`
возвращает `CompositionResult.Composed(...)`), а композиция
неаннотированного cog с любой совместимой формой ZFC/LFnd не добавляет
новых требований или предоставляемых возможностей.

## 7. Композиция пакетов cog против композиции дерева исходников {#7-cog-package-composition-vs-source-tree-composition}

Поле `composes_with` опирается на *имена cog*, а не на пути к файлам.
Одни и те же правила композиции действуют независимо от того, где
находится скомпонованный cog:

- В том же дереве исходников (локальный cog).
- В зависимости рабочего пространства (соседний cog).
- В пакете cog, загруженном из реестра (удалённый cog).

Архитектурный проверщик обходит граф имён cog независимо от физического
расположения файлов, сохраняя объявления композиции инвариантными при
перемещении файлов или репозиториев.

## 8. Дисциплина транзитивной композиции {#8-the-transitive-composition-discipline}

Тонкий вопрос: *если `A` компонуется с `B`, а `B` компонуется с `C`,
как `C` влияет на `A`?*

Действуют два различных механизма:

- **Поверхность возможностей**: в `A ⊗ B` возможности из `A.exposes`,
  потреблённые `B.requires`, становятся внутренними передачами и
  исключаются из скомпонованного списка `exposes`; возможности, которые
  `B` не переэкспонирует, остаются инкапсулированными за `Boundary`
  модуля `B` (`messages_in` / `messages_out`).
- **Дисциплина транзитивных смежных модулей**: транзитивный обходчик
  смежных модулей
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, с
  ограничением глубины `32`) всё равно проходит цепочку `A → B → C` по
  рёбрам `composes_with`, чтобы выявить многошаговые регрессии
  жизненного цикла
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  и многошаговые понижения основания
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Инкапсуляция скрывает внутренние возможности от вышестоящих вызывающих
сторон, но никогда не скрывает более слабые основания или недоказанные
жизненные циклы от транзитивного обходчика аудита.

## 9. `composes_with` и жизненный цикл CVE {#9-composeswith-and-cve-lifecycle}

Объявление смежного модуля в `composes_with` действует как цитирование в
смысле [CVE](../cve/overview.md). Отсюда следуют три прямых и
транзитивных следствия:

1. **Упорядочение жизненного цикла** — ранг `Lifecycle` каждого прямого
   смежного модуля `B` должен быть `≥` ранга `A` (иначе `AP-009
   LifecycleRegression`), и каждый транзитивно достижимый смежный модуль
   на глубине `≥ 2` также должен удовлетворять условию `rank ≥ A.rank`
   (иначе `AP-024 TransitiveLifecycleRegression`). Цитирование
   отозванного cog `[✗]` `Retracted` из любого активного жизненного
   цикла вызывает `AP-033 RetractedCitationUse`.
2. **Совместимость оснований** — `Foundation` модуля `B` должно быть
   равно или находиться в отношении прямого поглощения с `Foundation`
   модуля `A` (иначе `AP-005 FoundationDrift` напрямую или `AP-019
   FoundationDowngrade` транзитивно).
3. **Допустимость страты** — ни одна из сторон не может объявлять
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Следовательно, алгебра композиции *не* является свободным моноидом — она
ограничена поосевыми правилами допустимости.

## 10. Операционный движок — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Изложенное выше охватывает *декларативную* поверхность — поле
`composes_with`, правила допустимости и законы сохранения. ATS-V также
предоставляет *операционную* поверхность в виде cog на стороне Verum
`core.architecture.composition`, зеркально отражающего модуль ядра
`verum_kernel::arch_composition`.

Операционная поверхность экспортирует:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Движок ядра `verum_kernel::arch_composition::compose` вызывается на
многомодульных цепочках функцией `verify_composition_chain` в
`verum_kernel::arch_phase` (зеркально отражённой в
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Для каждого шага `(A, B)` в цепочке `compose(A, B)` оценивает четыре
попарных правила метаданных:

1. Поток возможностей (`B.requires ⊆ A.exposes`, иначе `AP-018 MissingHandoff`).
2. Совместимость оснований (`directly_subsumed_by`, иначе `AP-005 FoundationDrift`).
3. Совместимость уровней исполнения (`tier_compatible_with`, иначе `AP-004 TierMixing`).
4. Допустимость страты (ни одна из сторон не является `LAbs`, иначе `AP-011 AbsoluteBoundaryAttempt`).

Ацикличность (`AP-003 DependencyCycle` и
`CorpusInvariant.NoCircularDependencies`) обеспечивается на уровне графа
и корпуса, где доступен полный граф `composes_with`. При успехе `compose`
возвращает `CompositionResult.Composed(merged_shape)`; при отказе —
`CompositionResult.Rejected(violations)` со стабильными кодами из
канонического каталога 46 паттернов (`AP-001`..`AP-046`).

`compose` проверяет переданные архитектурные метаданные; он не
инспектирует тела реализаций, не доказывает поведенческое уточнение и не
устанавливает соответствие владения во время исполнения.

## 11. Перекрёстные ссылки {#11-cross-references}

- [Примитив Capability](./capability.md) — что протекает через
  композицию.
- [Примитив Lifecycle](./lifecycle.md) — дисциплина рангов, которую
  должна соблюдать композиция.
- [Примитив Foundation](./foundation.md) — метатеоретический профиль,
  который должна соблюдать композиция.
- [Примитив Stratum](./stratum.md) — страта логической допустимости,
  которую должна соблюдать композиция.
- [Примитив Boundary](./boundary.md) — дисциплина граничного трафика,
  через который проходит транзит композиции.
- [Shape](./shape.md) — агрегатный носитель.
- [Corpus](./corpus.md) — межмодульные инварианты и транзитивный
  обходчик смежных модулей.
- [Сопряжения](../adjunctions.md) — четыре канонические сопряжённые пары
  на графе рефакторинга.
- [Операционализация](../operationalisation.md) — полный каталог
  вспомогательных функций чистых данных и фиксаторов корректности.
- [Тесты перекрёстной фиксации сторон](../cross-side-pin.md) —
  дисциплина согласования.
- [Антипаттерн AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Антипаттерн AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Антипаттерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Антипаттерн AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
