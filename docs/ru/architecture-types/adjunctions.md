---
sidebar_position: 12
title: "Архитектурные сопряжения"
description: "Четыре канонических сопряжения, распознаваемых анализатором в архитектурных рефакторингах: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/ru/docs/architecture-types/adjunctions"
locale: "ru"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Архитектурные сопряжения {#architectural-adjunctions}

**Сопряжение** (adjunction) в архитектурном смысле — это пара функторов
рефакторинга `(F, G)` с `F: Old → New` ⊣ `G: New → Old`: прямое
преобразование в паре с его обратным аналогом и явным свидетельством того,
какие утверждения сохраняются и какие приобретаются. Анализатор сопряжений
ATS-V распознаёт четыре канонические пары по формам модуля «до» и «после»
(а также объявленные пользователем пользовательские сопряжения) и проверяет
заявления о сохранении и приобретении относительно обеих форм.

Анализатор реализован на стороне ядра в
`crates/verum_kernel/src/arch_adjunction.rs` с зеркалом данных на стороне Verum
в `core/architecture/adjunction.vr` и задействуется шлюзом аудита
`verum audit --adjunctions`.

## 1. Четыре канонических сопряжения {#1-the-four-canonical-adjunctions}

| Левое сопряжение (`Forward`) | Правое сопряжение (`Backward`) | Распознаватель дельты формы (в направлении `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` при неизменных `foundation` и `stratum` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Когда `direction` равно `RefactoringDirection.Backward`, классификатор меняет
местами `(before_shape, after_shape)` перед запуском распознавателей, благодаря
чему обе ветви сопряжённой пары отображаются в один и тот же вариант
`CanonicalAdjunction`. Распознаватели проверяются в порядке приоритета:
`StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`, `SpecialiseGeneralise`
и, наконец, `CustomAdjunction(name)`, если ни одна из четырёх канонических дельт
не совпала.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Покрытие сохранения и приобретения {#2-preservation-and-gain-coverage}

Каждый `Refactoring` связывает значения `ModuleShape` «до» и «после» со
свидетельством `AdjunctionWitness` (из `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Для каждого рефакторинга `analyze_refactoring` выполняет четыре проверки:

1. **Классификация** — инспектирует дельту форм «до» и «после», чтобы выбрать
   `CanonicalAdjunction` (или пользовательский тег).
2. **Верификация сопряжённой пары** — проверяет структурное зеркальное равенство
   `(forward_name, backward_name)` с помощью `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Несоответствие даёт `AdjunctionVerdict.BrokenAdjointPair`.
3. **Покрытие сохранения (`PreservedCoverage`)** — проверяет каждое
   `ArchProposition` в `witness.preserved` относительно `before_shape` и
   `after_shape`:
   - `FoundationStable` требует `before.foundation == after.foundation`.
   - `PublicApiUnchanged` требует `before.exposes == after.exposes`.
   - `HasCapability` и пользовательские утверждения требуют выполнения утверждения
     в обеих формах (`held_before && held_after`).
   Если любое заявленное сохраняемое утверждение нарушается, вердикт равен
   `AdjunctionVerdict.PreservationFailure`.
4. **Покрытие приобретения (`GainedCoverage`)** — проверяет каждое
   `ArchProposition` в `witness.gained`, требуя `!held_before && held_after`.
   Если любое заявленное приобретение уже выполнялось до перехода или не выполняется
   после него, вердикт равен `AdjunctionVerdict.GainClaimFailure`.

Когда все проверки проходят успешно, вердикт равен `AdjunctionVerdict.Accepted`
с пустым списком `diagnostics`.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Сопряжение Inline / Extract отслеживает уменьшение степени композиции:

- **Inline** (`Forward`) — поглощает вспомогательные коги в вызывающий модуль,
  так что `after.composes_with` сокращается
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — выносит логику во вспомогательные коги, так что
  `composes_with` снова расширяется до списка выделенных партнёров.

**Типовое свидетельство**: `forward_name: "inline"`, `backward_name: "extract"`,
с `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Разобранный пример**:

```verum
// ДО — вызывающий модуль компонуется с my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// ПОСЛЕ — вспомогательный модуль встроен в my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Поскольку `composes_with` сократился с одного партнёра до нуля, в то время как
`foundation` и `exposes` остались неизменными, анализатор классифицирует переход
как `InlineExtract` (`inline_extract`) и возвращает `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Сопряжение Specialise / Generalise отслеживает сужение интерфейса при
стабильных фундаменте и страте:

- **Specialise** (`Forward`) — сохраняет или сужает `exposes`
  (`after.exposes.len() <= before.exposes.len()`), пока `foundation` и
  `stratum` остаются неизменными (а счётчики `preserves` / `composes_with` не
  активируют распознаватель с более высоким приоритетом).
- **Generalise** (`Backward`) — расширяет `exposes` обратно к более общей
  поверхности возможностей при тех же `foundation` и `stratum`.

Поскольку `SpecialiseGeneralise` идёт в приоритете классификатора после
`StrengthenWeaken`, `DecomposeCompose` и `InlineExtract`, переход, который также
меняет `preserves` или `composes_with`, классифицируется по более специфичной
структурной дельте.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Сопряжение Decompose / Compose отслеживает разделение и объединение модулей:

- **Decompose** (`Forward`) — разбивает ког на подкоги так, что
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — объединяет подкоги обратно, обращая рост
  степени композиции.

При прогоне ветви `Backward` (Compose) классификатор меняет местами
`(before_shape, after_shape)` перед проверкой дельты формы, поэтому и
разделение, и обратное ему объединение классифицируются как `DecomposeCompose`
(`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Сопряжение Strengthen / Weaken отслеживает объявленные инварианты границ в
`ModuleShape.preserves`:

- **Strengthen** (`Forward`) — добавляет одну или несколько записей
  `BoundaryInvariant` в `preserves` (`after.preserves.len() > before.preserves.len()`,
  например добавление `BoundaryInvariant.AllOrNothing` или
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — удаляет объявленные инварианты из `preserves`.

`StrengthenWeaken` имеет наивысший приоритет в `classify_refactoring`.
Как и остальные три канонические пары, оно оценивается через тот же
четырёхэлементный `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): ослабление формы при заявлении
несохранённого утверждения в `witness.preserved` даёт `PreservationFailure`.

## 7. Вывод шлюза аудита {#7-the-audit-gate-output}

Команда `verum audit --adjunctions` запускает шестипозиционную батарею
верификации, охватывающую каждый из четырёх канонических распознавателей
(`inline_extract`, `specialise_generalise`, `decompose_compose`,
`strengthen_weaken`), отрицательный контроль (`preservation_failure_pin`, где
`foundation` дрейфует от `ZfcTwoInacc` к `Hott` при `FoundationStable` и ДОЛЖЕН
дать `preservation_failure`) и фиксацию композиции двухшаговой цепочки
(`chain_composition`). Она записывает `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Команда завершается успешно (`load_bearing: true`) тогда и только тогда, когда
каждая фиксация в батарее совпадает с ожидаемой канонической классификацией или
вердиктом, включая отрицательный контроль `preservation_failure_pin`. Если
какая-либо фиксация не проходит, команда завершается с ненулевым кодом выхода.

## 8. Цепочки сопряжений {#8-adjunction-chains}

Сопряжения компонуются последовательно: если `F ⊣ G` и `F' ⊣ G'`, то
`(F ∘ F') ⊣ (G' ∘ G)`. Многошаговая последовательность представляется типом
`RefactoringChain` и анализируется функцией `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

Поле `chain_accepted` равно `true` тогда и только тогда, когда `step_analyses`
**не пусто** и вердикт каждого шага равен `AdjunctionVerdict.Accepted`. Пустые
цепочки отклоняются (`empty_chain_rejected_pin`), чтобы отсутствие шагов не
могло пройти проверку как допустимая цепочка.

## 9. Почему это важно {#9-why-this-matters}

Превращение рефакторингов в явные типизированные преобразования делает
архитектурные изменения проверяемыми артефактами:

1. **Заявления о сохранении проверяются относительно форм.** Рефакторинг,
   заявляющий `FoundationStable` или `PublicApiUnchanged` при одновременном
   дрейфе `foundation` или поверхности `exposes` модуля, завершается с
   `PreservationFailure`.
2. **Заявления о приобретении не могут быть пустыми.** Рефакторинг, заявляющий
   приобретение возможности (`HasCapability`), проходит проверку только в том
   случае, если возможность отсутствовала «до» и присутствует «после»; иначе он
   завершается с `GainClaimFailure`.
3. **Односторонние изменения отмечаются.** Рефакторинги, объявленные без
   парного сопряжённого аналога, всплывают как
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Перекрёстные ссылки {#10-cross-references}

- [Контрфактуальное рассуждение](./counterfactual.md) — неразрушающая оценка
  архитектурных утверждений на альтернативных формах.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` и
  модально-темпоральные примитивы, общие с анализатором сопряжений.
- [Протокол аудита](./audit-protocol.md) — исполнитель шлюза `--adjunctions`.
- [Обзор антипаттернов](./anti-patterns/overview.md) — каталог из 46 паттернов,
  включая `AP-029 MissedAdjoint`.
