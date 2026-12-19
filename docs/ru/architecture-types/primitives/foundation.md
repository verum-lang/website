---
sidebar_position: 6
title: "Foundation — метатеоретический профиль"
description: "Примитив Foundation: ZFC-2-inacc, HoTT, Cubical, CIC, MLTT, EFF, пользовательский профиль — каждый cog объявляет фундаментальный профиль, на который опирается его корпус доказательств."
slug: "/ru/docs/architecture-types/primitives/foundation"
locale: "ru"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — метатеоретический профиль {#foundation-meta-theoretic-profile}

**Основание** (`Foundation`) в ATS-V — это метатеоретический профиль, на который опирается корпус доказательств cog. Механизм верификации Verum допускает несколько оснований, и не каждая их пара автоматически совместима: композиция двух cog с противоречащими основаниями без явного функтора-моста вызывает [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Примитив `Foundation` отвечает на вопрос *«в какой математической вселенной живёт корпус доказательств этого cog?»* и перечисляется командой `verum audit --framework-axioms`.

## 1. Варианты Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (имя, ссылка на источник)
```

Шесть канонических профилей плюс пользовательский аварийный выход.

| Foundation | Расшифровка | Типичное применение |
|------------|-------------|---------------------|
| **ZfcTwoInacc** | Теория множеств Цермело — Френкеля + 2 сильно недостижимых кардинала | Вариант по умолчанию. Правила ядра Verum корректны в этом профиле. |
| **Hott** | Гомотопическая теория типов (Унивалентные основания) | Высшие индуктивные типы, эквивалентности как равенство. |
| **Cubical** | Кубическая теория типов | Вычислительная интерпретация типов путей HoTT. |
| **Cic** | Исчисление индуктивных конструкций (Calculus of Inductive Constructions) | Основание Coq. |
| **Mltt** | Теория типов Мартина-Лёфа | Интуиционистское ядро зависимой теории типов. |
| **Eff** | Теория типов с эффектами | Основание, ориентированное на теорию эффектов. |
| **CustomFoundation(name, citation)** | Проектно-специфичное | Когда каноническая шестёрка не отражает требования. |

## 2. Вариант по умолчанию — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Когда `@arch_module(...)` не указывает основание, компилятор по умолчанию выбирает `Foundation.ZfcTwoInacc`. Это основание, в рамках которого:

- Доказана корректность правил ядра Verum.
- Интерпретируема иерархия вселенных доверенного ядра (trusted-base kernel).
- Разгружается уровень `REF^2` башни рефлексии.

Таким образом, проект, не объявляющий основание явно, живёт в ZFC + 2-inacc. Большая часть промышленного кода остаётся именно здесь.

## 3. Таблица совместимости оснований {#3-foundation-compatibility-table}

Verum признаёт небольшой набор пар оснований совместимыми без явного моста:

| Из | В | Ссылка на источник |
|----|---|--------------------|
| `Cic` | `ZfcTwoInacc` | Стандартная теоретико-множественная интерпретация |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | (то же — двунаправленно) |

Все остальные пары требуют явного атрибута `@bridge_foundation(...)`, цитирующего соответствующую теорему об интерпретации.

## 4. Атрибут `@bridge_foundation(...)` {#4-the-bridgefoundation-attribute}

Когда два cog с несовместимыми основаниями должны объединяться в композицию, связующий cog объявляет мост явно:

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

Этот мост:

- Снимает архитектурный запрет (`AP-005 FoundationDrift` больше не срабатывает для композиций через этот мост).
- Добавляет цитату в реестр аксиом фреймворка проекта (её выводит `verum audit --framework-axioms`).
- Становится несущим — корректность проекта теперь опирается на процитированную теорему об интерпретации.

## 5. Почему основания важны — последствия для корректности {#5-why-foundations-matter-soundness-consequences}

Наивный вопрос: *«почему бы просто не допустить все основания повсеместно?»* На это есть две причины:

### 5.1 Разные основания имеют разные теоремы {#5-1-different-foundations-have-different-theorems}

Аксиома унивалентности Воеводского является теоремой в HoTT, но *недопустима* в обычной MLTT. Cog, чьё доказательство опирается на унивалентность, нельзя корректно объединять в композицию с cog, отвергающим унивалентность — если только нет моста, делающего процитированный результат доказуемым в принимающем основании.

Примитив `Foundation` предотвращает молчаливую композицию, которая иначе позволила бы теореме, верной лишь в HoTT, просочиться в корпус доказательств на базе MLTT.

### 5.2 Разные основания имеют разные иерархии *вселенных* {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc предоставляет последовательность вселенных `U_0 ⊆ U_1 ⊆ U_2`, моделируемых недостижимыми кардиналами. У CIC собственная иерархия вселенных, которая *не* интерпретируется напрямую в обычной ZFC. Смешивание типов вселенных между основаниями без моста приводит к незаметно ошибочным проверкам уровней вселенных.

Проверка примитива `Foundation` на этапе компиляции защищает от такого дрейфа.

## 6. Интеграция с `verum audit --framework-axioms` {#6-the-verum-audit-framework-axioms-integration}

Объявление `Foundation` каждого cog перечисляется аудитом аксиом фреймворка. Вывод группируется по основаниям:

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

Этот реестр делает *полную* границу доверия проекта машиночитаемой: каждое объявленное основание, каждый процитированный мост и каждая специфичная для основания аксиома перечислены явно.

## 7. Пользовательские основания {#7-custom-foundations}

Проекты с требованиями к основаниям, выходящими за рамки канонической шестёрки, используют `CustomFoundation(name, citation)`:

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

Пользовательские основания:

- В обязательном порядке несут *цитату* (ссылку на источник) — без опубликованного источника основание недопустимо.
- Являются *непрозрачными* для таблицы совместимости — каждая композиция с не-пользовательским основанием требует явного моста.
- Перечисляются отдельно в `--framework-axioms`.

## 8. Взаимодействие Foundation и CVE Lifecycle {#8-foundation-and-cve-lifecycle-interaction}

Тонкое взаимодействие: максимально сильный жизненный цикл CVE (`Lifecycle`), который может объявить cog, ограничен его основанием (`Foundation`). В частности:

- Cog со статусом `[T]` (`Theorem`) при каноническом основании полностью является несущим.
- Cog со статусом `[T]` (`Theorem`) при `CustomFoundation` требует, чтобы процитированный источник допускал теорему; в противном случае самым сильным допустимым статусом является `[P]` (`Postulate`).

Это ограничение проверяется проверкой L4 в `verum audit --bundle`: cog, чей `Lifecycle` превышает силу, допускаемую его `Foundation`, отмечается как [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023).

## 9. Развёрнутый пример — проект с несколькими основаниями {#9-worked-example-multi-foundation-project}

Наукоёмкий проект сочетает промышленный код на базе ZFC с исследованиями на базе HoTT:

```verum
// Промышленный cog — на базе ZFC
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Исследовательский cog — на базе HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog-мост — явная интерпретация
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

Хроника аудита в этом случае перечислит:

- 256 cog под `ZfcTwoInacc`.
- 8 cog под `Hott`.
- 1 явный мост между ними.
- Процитированную теорему об интерпретации (Voevodsky 2014) как аксиому фреймворка.

Композиция корректно типизирована на архитектурном уровне; мост выступает несущим допущением.

## 10. Перекрёстные ссылки {#10-cross-references}

- [Примитив Lifecycle](./lifecycle.md) — 7-символьная таксономия CVE, взаимодействующая с `Foundation`.
- [Shape](./shape.md) — агрегатный носитель.
- [Антипаттерн AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Антипаттерн AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Верификация → аксиомы фреймворка](../../verification/framework-axioms.md) — полный механизм инвентаризации.
- [Верификация → башня рефлексии](../../verification/reflection-tower.md) — метатеоретическая иерархия, в которой участвует `Foundation`.
