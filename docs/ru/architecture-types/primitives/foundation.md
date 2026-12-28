---
sidebar_position: 6
title: "Foundation — метатеоретический профиль"
description: "Примитив Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff и CustomFoundation — каждый cog объявляет фундаментальный профиль, на который опирается его корпус доказательств."
slug: "/ru/docs/architecture-types/primitives/foundation"
locale: "ru"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — метатеоретический профиль {#foundation-meta-theoretic-profile}

**Основание** (`Foundation`) в ATS-V — это метатеоретический профиль, на
который опирается корпус доказательств cog. Механизм верификации Verum
допускает несколько оснований, и не каждая пара автоматически совместима:
композиция двух cog с противоречащими основаниями без явного
функтора-моста вызывает
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Примитив `Foundation` отвечает на вопрос *«в какой математической
вселенной живёт корпус доказательств этого cog?»*. Межфундаментные
цитирования и профили оснований поддаются аудиту через
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` и `verum audit --arch-corpus`.

## 1. Вариант `Foundation` {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (имя, корпус фреймворка)
```

Шесть канонических профилей плюс пользовательский запасной выход
(зеркально отражённый на стороне ядра как
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

| Foundation | Тег (`foundation_tag`) | Прочтение | Типичное применение |
|------------|------------------------|-----------|---------------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Теория множеств Цермело — Френкеля + 2 сильно недостижимых кардинала | Вариант по умолчанию. Правила ядра Verum корректны в этом профиле. |
| **`Hott`** | `"hott"` | Гомотопическая теория типов (Унивалентные основания) | Высшие индуктивные типы, эквивалентности как равенство. |
| **`Cubical`** | `"cubical"` | Кубическая теория типов | Вычислительная интерпретация типов путей HoTT. |
| **`Cic`** | `"cic"` | Исчисление индуктивных конструкций (Calculus of Inductive Constructions) | Зависимая индуктивная теория типов в стиле Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Теория типов Мартина-Лёфа | Интуиционистское ядро зависимой теории типов. |
| **`Eff`** | `"eff"` | Эффективный топос (Effective Topos) | Топос реализуемости Хайланда (конструктивная семантика реализуемости). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Специфично для проекта | Пользовательское основание со ссылкой на зарегистрированный корпус фреймворка. |

## 2. Вариант по умолчанию — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Когда `@arch_module(...)` не указывает основание, компилятор по умолчанию
выбирает `Foundation.ZfcTwoInacc`. Это основание, в рамках которого:

- Доказана корректность правил ядра Verum.
- Интерпретируема иерархия вселенных доверенного ядра.
- Разряжаются конечные диагностики рефлексии башни рефлексии.

### Соглашение об использовании тегов {#tag-usage-convention}

Тип-вариант `Foundation` имеет семь конструкторов, тогда как
`ZfcTwoInacc` является стандартным тегом по всей `core/` — включая
`core/math/hott.vr` и `core/math/cubical.vr`. Эти модули *экспонируют*
примитивы HoTT и кубической теории типов, но их собственный исходный код
`.vr` реализован в стандартной метатеории ZFC языка Verum.

Не-ZFC канонические варианты (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
зарезервированы для cog, чья собственная семантика `.vr` требует аксиом
соответствующего основания для корректности. В
`verum_kernel::arch_anti_pattern` заявление основания, противоречащего
цитируемым аксиомам, соответствует
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(в настоящее время проверяется в тестах и пробах ядра; поле
`foundation_forgeries` пока не заполняется в `phase_ats_v` или
`verum audit --arch-corpus`).

## 3. Таблица совместимости оснований {#3-foundation-compatibility-table}

Функция `foundation_directly_subsumed_by(src, target)` (зеркально
отражающая `verum_kernel::arch::Foundation::directly_subsumed_by`)
признаёт без явного моста только тождество и два асимметричных
канонических включения:

| `src` | `target` | Обоснование |
|-------|----------|-------------|
| `F` | `F` (любое каноническое `F`) | Тождество (рефлексивность) |
| `Mltt` | `Cic` | CIC поглощает теорию типов Мартина-Лёфа (MLTT + индуктивные семейства) |
| `Hott` | `Cubical` | Кубическая теория типов поглощает книжную HoTT |

Функция `foundation_directly_subsumed_by` намеренно **асимметрична**:
`foundation_directly_subsumed_by(Cic, Mltt)` возвращает `false`, и
`foundation_directly_subsumed_by(Cubical, Hott)` возвращает `false`
(зафиксировано тестом `foundation_canonical_inclusions_hold()` в
`core.architecture.types`).

При композиции двух cog `A` и `B` функции `check_foundation_drift`
(`AP-005`), `compose(A, B)` и `CorpusInvariant.FoundationConsistency`
принимают пару тогда и только тогда, когда `A.foundation == B.foundation`
либо выполняется прямое поглощение в любую сторону (`Mltt ↔ Cic`,
`Hott ↔ Cubical`). Все межпарадигмальные пары — такие как
`ZfcTwoInacc ↔ Hott`, `ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt` или
любая пара с участием `CustomFoundation` — требуют явного функтора-моста.

## 4. Мосты между основаниями — `@framework(bridge_corpus, ...)` и `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Когда два cog в несовместимых основаниях должны компоноваться, ATS-V
документирует межфундаментный шов через две атрибутные поверхности:

1. **Маркер цитирования на связующей аксиоме или теореме** через
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Объявление моста на уровне корпуса** через
   `@arch_corpus(foundation_bridges: [...])` (разбирается функцией
   `verum_kernel::arch_parse::parse_arch_corpus`, у которой в настоящее
   время нет вызовов в компиляторе и CLI за пределами модульных тестов
   ядра):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Примечание о текущей схеме подключения проверщика:

- `@framework(bridge_corpus, "...")` отображается в
  `verum audit --framework-axioms` и
  `verum audit --foundation-profiles` как часть машиночитаемой
  доверенной границы проекта, делая теорему интерпретации явной для
  аудиторов.
- Ни `check_foundation_drift` (`AP-005`), ни
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  сегодня не подавляют несовместимые пары оснований на основе
  `foundation_bridges` или `@framework(bridge_corpus, ...)`;
  автоматическое подавление с учётом мостов пока не подключено в
  компилятор или CLI.

## 5. Почему основания важны — последствия для корректности {#5-why-foundations-matter-soundness-consequences}

Две причины, по которым ATS-V отслеживает основания явно, а не допускает
произвольную межфундаментную композицию:

### 5.1 Разные основания имеют несовместимые аксиомы {#5-1-different-foundations-have-incompatible-axioms}

Аксиома унивалентности Воеводского верна в `Hott` и `Cubical`, но
несовместима с UIP (единственностью доказательств равенства) в
классических системах `MlttUip` / `Cic`. Композиция cog, зависящего от
унивалентности, с cog, зависящим от UIP, без изоляции или явного моста
выводит противоречие.

Примитив `Foundation` предотвращает негласную межпарадигмальную
композицию, перехватывая прямые рёбра через
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) и
многошаговые цепочки (`depth ≥ 2`) через
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Разные основания имеют разные иерархии вселенных {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` моделирует вселенные через два сильно недостижимых
кардинала (`κ₁ < κ₂`), тогда как `Cic`, `Mltt` и `Hott` несут
различные дисциплины кумулятивности и полиморфизма по вселенным.
Смешивание предположений о вселенных между основаниями без явной
интерпретации приводит к некорректным рассуждениям об уровнях вселенных.

## 6. Аудит оснований и цитирований фреймворков {#6-auditing-foundations-and-framework-citations}

Четыре флага `verum audit` инспектируют фундаментальную поверхность проекта:

- **`verum audit --framework-axioms`** — перечисляет каждый маркер
  `@framework(name, "citation")`, прикреплённый к объявлениям `axiom`,
  `theorem`, `lemma` и `corollary`, с группировкой по имени фреймворка:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — классифицирует каждое
  цитирование `@framework(...)` в его базовое логическое основание
  (`FoundationProfile` в `verum_kernel::foundation_profile`), печатает
  счётчики по основаниям и неразрешённые имена фреймворков, отмечает
  несовместимые пары (например, UIP ⊥ унивалентность) и записывает
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — сверяет различные
  цитированные имена фреймворков с известной матрицей несовместимостей
  и завершается с ненулевым кодом при конфликтах.
- **`verum audit --arch-corpus`** — сообщает тег объявленного
  `@arch_module(foundation: ...)` для каждого аннотированного cog
  вместе с межмодульными нарушениями `AP-005` / `AP-019` в файле
  `target/audit-reports/arch-corpus.json`.

## 7. Пользовательские основания {#7-custom-foundations}

Проекты, которым требуется основание вне шести канонических профилей,
конструируют `Foundation.CustomFoundation(name, framework_corpus)` на
стороне Verum (зеркально отражая
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Пользовательские основания:

- Несут человекочитаемое имя `name` и цитирование `framework_corpus`, а
  функция `foundation_tag` выдаёт для них тег `"custom"`.
- **Непрозрачны** для `foundation_directly_subsumed_by` — каждая
  композиция с другим основанием требует явного моста.
- Вызывают [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  в паре с `Lifecycle.Theorem(...)` без явного поля
  `declarations.anchoring` (поскольку пользовательские основания лежат
  вне шести профилей области CHL).

**Ограничение парсера:** `verum_kernel::arch_parse::parse_foundation`
принимает в `@arch_module(foundation: ...)` шесть канонических простых
вариантов (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`).
Cog, работающие под пользовательским основанием, цитируют свой внешний
корпус через `@framework(<corpus>, "<citation>")` наряду с программным
значением `Foundation.CustomFoundation(...)`.

## 8. Антипаттерны оснований {#8-foundation-anti-patterns}

Четыре антипаттерна обеспечивают дисциплину оснований на уровне
объявлений, тел и межмодульных графов:

| Антипаттерн | Область | Условие срабатывания |
|-------------|---------|----------------------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Прямая композиция | Композиция двух cog, чьи основания не равны и не связаны прямым поглощением (`Mltt → Cic`, `Hott → Cubical`), без моста |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Многошаговая (`depth ≥ 2`) | Транзитивная цепочка `composes_with` достигает несовместимого основания без моста |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Объявление ↔ цитирование | Объявленное `Shape.foundation` противоречит цитируемым аксиомам фреймворка (предикат ядра проверяется тестами и пробами; поле `foundation_forgeries` пока не подключено в компиляторе и CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Объявление ↔ тело | Тело цитирует конструкции из чужого основания, не поглощаемого напрямую `Shape.foundation` |

Кроме того, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
требует от любого cog `[T]` `Theorem` вне шести оснований области CHL
явного объявления `declarations.anchoring`.

## 9. Разобранный пример — многофундаментный проект {#9-worked-example-multi-foundation-project}

Проект, объединяющий промышленный cog на базе ZFC, исследовательский cog
на базе HoTT и явный мост на уровне корпуса:

```verum
// Промышленный cog — на базе ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Исследовательский cog — на базе HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog-мост — явное цитирование фреймворка
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` перечисляет объявленное основание каждого
cog (отмечая несоединённых мостом межфундаментных смежных модулей через
`AP-005` / `AP-019`), тогда как `verum audit --framework-axioms` и
`verum audit --foundation-profiles` выводят несущее цитирование
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
разбирается функцией `verum_kernel::arch_parse::parse_arch_corpus` в
тестах ядра и пока не подключено для подавления `AP-005` в CLI.)

## 10. Перекрёстные ссылки {#10-cross-references}

- [Примитив Lifecycle](./lifecycle.md) — 7-символьная таксономия CVE,
  компонующаяся вместе с `Foundation`.
- [Примитив Stratum](./stratum.md) — страта логической допустимости в
  паре с `Foundation`.
- [Shape](./shape.md) — агрегатный носитель.
- [Антипаттерн AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Антипаттерн AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Антипаттерн AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Антипаттерн AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Верификация → аксиомы фреймворков](../../verification/framework-axioms.md)
  — механизм цитирования и инвентаризации `@framework(...)`.
- [Верификация → башня рефлексии](../../verification/reflection-tower.md)
  — метатеоретическая иерархия, в которой участвует `Foundation`.
