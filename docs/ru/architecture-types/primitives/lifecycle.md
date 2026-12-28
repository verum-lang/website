---
sidebar_position: 5
title: "Lifecycle — 7-символьная таксономия CVE"
description: "Как Verum кодирует зрелость каждого архитектурного артефакта: девять вариантов, отображённых на семь канонических глифов CVE."
slug: "/ru/docs/architecture-types/primitives/lifecycle"
locale: "ru"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — 7-символьная таксономия CVE {#lifecycle-cve-7-symbol-taxonomy}

Каждый cog Verum объявляет своё поле `ModuleShape.lifecycle` (в ядре
`Shape.lifecycle`) — позицию артефакта в
[семисимвольной таксономии CVE](../cve/seven-symbols.md). Это объявление
считывается механизмом аудита, линтером, каталогом антипаттернов
компилятора и двухаудиторной поверхностью, формирующей представления
как для разработчиков, так и для аудиторов.

Эта страница является операционным справочником. Концептуальную историю
семи символов см. в разделе
[CVE — Constructive / Verifiable / Executable](../cve/overview.md);
каноническую таблицу глифов — в разделе
[CVE — семь канонических символов](../cve/seven-symbols.md). Настоящая
страница предполагает знакомство с обоими документами.

## 1. Вариант `Lifecycle` {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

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

Девять вариантов — семь из них соответствуют каноническим глифам CVE;
два (`Plan` и `Obsolete`) являются унаследованными вариантами ATS-V,
сохранёнными для обратной совместимости.

| Вариант | Глиф CVE (`lifecycle_cve_glyph`) | Тег (`lifecycle_tag`) | Ранг (`lifecycle_rank`) | Допустимо в зрелом корпусе? |
|---------|----------------------------------|-----------------------|-------------------------|-----------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | да (требует полного замыкания CVE) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | да |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | да |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | да |
| `Plan(target_completion)` | `"Plan"` (legacy) | `"plan"` | 3 | унаследованное значение по умолчанию без аннотации |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | ядро требует `@plan(...)` (`AP-034`, сейчас в компиляторе/CLI срабатывает безусловно) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | нет — запрещено при `strict: true` (`AP-035`; флаг корпуса не подключён) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | нет — цитирование вызывает `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, legacy) | `"obsolete"` | 0 | нет — заменить перед удалением |

## 2. Места объявления {#2-declaration-sites}

Cog объявляет `Lifecycle` один раз — в атрибуте `@arch_module(...)` на
своём операторе `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Два следствия:

1. **Один `Lifecycle` на cog.** `Lifecycle` — это утверждение уровня
   модуля, а не атрибут отдельной функции. Детализация верификации на
   уровне функций выражается через `@verify(strategy)` (лестницу
   верификации). (В `verum_kernel::arch_parse::parse_lifecycle` вариант
   `Hypothesis(...)` сейчас нормализуется к `ConfidenceLevel.Medium`,
   `Conditional(...)` нормализует список условий к пустому, а
   `Retracted(...)` нормализует `replacement` к `Maybe.None`; атрибут
   `@plan(...)` пока не разбирается в
   `DiagnosticContext.has_plan_attribute`.)
2. **Значения по умолчанию и строгость.** Когда `lifecycle` опущено в
   `@arch_module(...)`, `shape_default_for_unannotated()` устанавливает
   его в `Lifecycle.Plan("unspecified")`. Когда задано `strict: true`,
   парсер требует полного замыкания CVE (`cve_closure` или три плоских
   поля `cve_closure_*`), `AP-035` отклоняет `Lifecycle.Interpretation`,
   `AP-037` требует `declarations.purpose`, а для `Lifecycle.Theorem(...)`
   `AP-038` требует `declarations.substrate`.

## 3. Упорядочение жизненного цикла и дисциплина цитирования {#3-lifecycle-ordering-and-citation-discipline}

Частичный порядок на `Lifecycle` является *несущим* в архитектурном
проверщике.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
обеспечивает единственное строгое неравенство рангов для каждого прямого
цитирования:

> Cog с `Lifecycle` ранга `R` может цитировать только cog с `Lifecycle`
> ранга `≥ R` (нарушение срабатывает всякий раз, когда
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Упорядочение рангов:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Следствия частичного порядка рангов:

- Cog `[T]` `Theorem` (ранг 6) может цитировать cog `[T]` (ранг 6);
  цитирование любого cog со строго меньшим рангом (например, `[D]`/`[C]`
  с рангом 5, `[P]` с рангом 4 или `[H]` с рангом 2) вызывает `AP-009`.
- Cog `[D]` `Definition` или `[C]` `Conditional` (ранг 5) может
  цитировать `[T]` (6), `[D]` (5) или `[C]` (5), но не `[P]` (4), `Plan`
  (3), `[H]` (2), `[I]` (1) или `[✗]`/`[O]` (0).
- Cog `[P]` `Postulate` (ранг 4) может цитировать ранг `≥ 4`, и так
  далее вниз по порядку.

Частая ловушка — *транзитивная* регрессия жизненного цикла: cog `A`
(ранг 6) цитирует cog `B` (ранг 6), который в свою очередь цитирует
cog `C` (ранг 2 `[H]`). Прямое ребро `A → B` удовлетворяет `AP-009`, но
двухшаговая цепочка `A → B → C` вызывает
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
через `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Операционное руководство по вариантам {#4-variant-by-variant-operational-guide}

Для каждого варианта определена рекомендуемая дисциплина: *когда его
использовать*, *какие сопутствующие атрибуты добавлять* и *как переводить
его на более зрелую стадию*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Когда:** cog полностью доказан, его верификационные утверждения
разряжаются на объявленном уровне `VerifyStrategy`, и все три оси CVE
(Constructive, Verifiable, Executable) замкнуты.

**Сопутствующие атрибуты:** `@verify(certified)` (или другая сильная
стратегия) на публичных функциях, полное `cve_closure` (либо запись
`cve_closure: CveClosure { ... }`, либо плоские поля `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`) и опционально маркеры
`@framework(...)` для цитируемых внешних результатов. В **строгом
режиме** cog также обязан объявить:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — объявленные
  пороги, ограничивающие аудит
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  раскрытие когнитивного субстрата
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — требуется всякий раз,
  когда `Foundation` лежит **вне** шести профилей области CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Смысл оси E.** Теорема `[T]` требует E в смысле
**`StructuralReadiness`** согласно
[трём осям CVE §3.0](../cve/three-axes.md#three-senses). «Работает в
промышленной среде прямо сейчас» (`CurrentExecution`) и «работало в
прошлом» (`PostFactumChronicle`) — различные понятия; их смешивание со
структурной готовностью является коллизией регистров.

**Обеспечение соблюдения.** Объявление `Lifecycle.Theorem(...)` без
полностью замкнутой тройки CVE вызывает
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) на уровне
серьёзности `Error` в `verum_kernel::arch_anti_pattern` **независимо от
флага `strict`** (замыкание AT-2 `check_theorem_cve_required_v`).
Поскольку `CveIncomplete` классифицируется как невыполненное
обязательство (`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), обычная
компиляция выводит его как предупреждение с кодом `ATS-V-AP-010`, чтобы
долг по доказательствам не вызывал каскад ошибок в зависимых модулях,
тогда как `verum arch check --strict` и `verum audit` трактуют его как
блокирующую ошибку (а `strict: true` требует все три поля CVE на этапе
разбора). Именно поэтому заголовки стандартной библиотеки по умолчанию
используют `Lifecycle.Definition`: модуль, определяющий свою поверхность
без претензии на теорему, честно заявляет об этом и переходит к
`Theorem` вместе с замыканием CVE.

**Путь взросления:** отсутствует — `[T]` является терминальным статусом.
Чтобы *отозвать* `[T]`, выполните переход к
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Когда:** cog устанавливает *границу* — типы, записи онтологии
возможностей, конфигурационные константы. Доказываемой теоремы здесь
нет; сами определения и составляют содержание.

**Сопутствующие атрибуты:** `@derive(...)` для выведения протоколов,
`@repr(C)` для записей, участвующих в FFI.

**Путь взросления:** отсутствует — `Definition` является терминальным
статусом. Если граница обзаводится теоремами, требующими формальной
разрядки, перейдите к `Conditional` или `Theorem` вместе с полным
замыканием CVE.

**Пример:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Когда:** cog доказан *при перечисленных предположениях*. Вне этих
предположений утверждения cog не действуют. Полезно, когда
доказательства опираются на внешние инварианты (гарантии ОС, поведение
аппаратуры или явные предусловия протокола).

**Сопутствующие атрибуты:** `@verify(formal)` (или сильнее) на функциях,
разряжающих условные свойства.

**Путь взросления:** разрядить условия (перейти к `[T]`) или понизить
до `[H]`, если условия невыполнимы.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Примечание: `parse_lifecycle` сейчас принимает `Lifecycle.Conditional(...)`
и сохраняет пустой список условий в разобранном `Shape`.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Когда:** cog принят *без* внутреннего доказательства, на основании
внешнего цитирования: рецензируемой статьи, опубликованного корпуса
доказательств или аксиомы разрядки ядра.

**Сопутствующие атрибуты:** `@framework(name, "citation")` или
`@kernel_discharge("...")` на постулируемых аксиомах, чтобы
`verum audit --framework-axioms` и `verum audit --arch-discharges` их
перечисляли.

**Путь взросления:** как правило, терминальный. Чтобы интернализовать
постулат (заменить внешнее доверие внутренним доказательством),
переведите его в `[C]` или `[T]` и удалите цитирование аксиомы
фреймворка.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Когда:** запланированная работа, ещё не реализованная. Отличается от
`[P]` Postulate (которое несёт опору на внешнее цитирование). Также
используется как значение `lifecycle` по умолчанию в
`shape_default_for_unannotated()` (`Lifecycle.Plan("unspecified")`).

**Почему сохранено.** Существующие объявления
`@arch_module(lifecycle: Lifecycle.Plan(...))` продолжают поддерживаться
для обратной совместимости.

**Рекомендация по замене.** Новый код должен предпочитать
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` в паре с явным планом
взросления (учитывая, что `@plan(...)` пока не подключён к
`DiagnosticContext.has_plan_attribute`), `Postulate` для цитируемых
предположений и `Conditional` для условных доказательств.

**Обработка при аудите.** `Plan` несёт ранг `3` (выше `Hypothesis` с
рангом 2 и ниже `Postulate` с рангом 4), тег `"plan"` и глиф `"Plan"`.
Само по себе оно не вызывает ошибку, хотя cog более высокого ранга
(`Theorem`, `Definition`, `Conditional`, `Postulate`) не могут
цитировать cog со статусом `Plan` без срабатывания
`AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Когда:** гипотеза или активное проектирование, пока без доказательств
и тестов. В предикате ядра `check_hypothesis_without_maturation_plan`
cog `[H]` без `ctx.has_plan_attribute` вызывает
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` в строгом режиме, `Warning` в мягком). В текущем проходе
компилятора и CLI атрибут `@plan(...)` пока не разбирается в
`has_plan_attribute`, поэтому `AP-034` срабатывает на каждом cog с
`Lifecycle.Hypothesis` (а `parse_lifecycle` нормализует разобранный
уровень уверенности к `ConfidenceLevel.Medium`).

**Сопутствующие атрибуты:** `@plan(target: "...", milestones: [...])`
(соглашение документации до подключения к `has_plan_attribute`).

**Путь взросления:** по мере взросления cog переходит в:

- `Conditional(...)`, когда появляется доказательство при явных гипотезах,
- `Theorem(...)`, когда появляется безусловное доказательство с полным
  замыканием CVE, или
- `Retracted(...)`, если гипотеза отвергнута или опровергнута.

**Пример:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Когда:** cog записан при отсутствии всех трёх осей CVE и без плана
взросления. *Только переходный статус*. Зрелый корпус содержит ноль
записей `[I]` — каждая интерпретация должна либо вырасти до более
высокого статуса, либо быть удалена перед выпуском.

В режиме `strict: true` (или когда в проверках ядра установлен флаг
`ctx.in_mature_corpus` — `phase_ats_v` и `verum audit --arch-corpus`
сейчас оставляют `in_mature_corpus` равным `false`, поэтому на пути
компилятора и CLI срабатывание вызывает только `strict: true`)
объявление `Lifecycle.Interpretation(...)` вызывает
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), а функция `lifecycle_is_mature_corpus_forbidden` возвращает
`true` исключительно для `Interpretation`.

**Путь взросления:** доказать (`→ [T]` / `[C]`), понизить с планом
(`→ [H]` + `@plan(...)`) или удалить.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Когда:** артефакт намеренно отозван — опровергнут, признан устаревшим
или выведен из области применения. Запись сохраняется как *отрицательный
пример* в хронике аудита.

Цитирование cog `[✗]` из любого неотозванного жизненного цикла вызывает
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
на уровне серьёзности `Error` независимо от ранга цитирующего cog.
(Цитирование одного `[✗]` cog из другого `[✗]` cog разрешено для связи в
хронике.)

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Примечание: `parse_lifecycle` сейчас захватывает первый строковый аргумент
как `reason` и устанавливает `replacement` в `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Когда:** устарел и запланирован к удалению. Менее строгий, чем `[✗]`
Retracted: артефакт продолжает работать на время миграции вызывающих
сторон, а его цитирование не вызывает `AP-033` (хотя cog более высокого
ранга, цитирующие cog ранга 0 со статусом `Obsolete`, по-прежнему
вызывают `AP-009 LifecycleRegression`).

**Рекомендация по замене.** Новый код должен предпочитать
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` для явных отзывов
и `Lifecycle.Definition` для граничных модулей `[D]`.

## 5. Сводка проверок времени компиляции {#5-compile-time-checks-summary}

Архитектурный проверщик типов обеспечивает следующие проверки, связанные
с `Lifecycle`, в `verum_kernel::arch_anti_pattern` и
`verum_kernel::arch_parse`:

| Проверка | Код / ошибка | Когда срабатывает |
|----------|--------------|-------------------|
| Цитирующий cog имеет строго более высокий ранг, чем цитируемый cog | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | прямое цитирование |
| Транзитивная цепочка (`depth ≥ 2`) достигает cog более низкого ранга | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | транзитивный обход смежных модулей |
| `Lifecycle.Theorem(...)` без полного замыкания CVE (или `strict: true` без осей CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | объявление / arch-check |
| Активный cog цитирует отозванный cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | прямое цитирование |
| `[H]` `Hypothesis` без `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | место объявления (`@plan` не подключён, поэтому сейчас срабатывает на всех cog с `Hypothesis`) |
| `[I]` `Interpretation` при `strict: true` (или `in_mature_corpus` в ядре) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | место объявления (`strict: true` в компиляторе/CLI) |
| Строгий `[T]` `Theorem` без `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | место объявления |
| `[T]` `Theorem` под не-CHL основанием без `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | место объявления |

Все эти проверки выполняются статически во время компиляции или аудита с
нулевыми накладными расходами во время исполнения.

## 6. Перечисление на этапе аудита {#6-audit-time-enumeration}

Команда `verum audit --arch-corpus` обходит каждый аннотированный cog,
выполняет все 46 проверок антипаттернов по корпусу, печатает таблицу по
cog и записывает `target/audit-reports/arch-corpus.json` (где для
каждого cog фиксируются `lifecycle_tag`, `foundation`, `stratum`,
`mount_count` и `violations`):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Передайте `--format json`, чтобы вывести структурированный JSON напрямую
в stdout для последующего архивирования или запросов распределения
жизненных циклов.

## 7. Программный доступ {#7-programmatic-access}

Обе стороны предоставляют согласованные функции доступа к чистым данным,
закреплённые через [`cross-side-pin`](../cross-side-pin.md):

**Сторона Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — однотокенный тег
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — канонический глиф
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — целочисленный ранг `0..=6`,
  используемый в `AP-009` и `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` тогда и только тогда, когда это `Interpretation(_)`.

**Сторона ядра (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — единый источник истины,
  возвращающий `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` и
  `lifecycle.is_mature_corpus_forbidden()` — проекции поверх `meta()`.

## 8. Перекрёстные ссылки {#8-cross-references}

- [Обзор CVE](../cve/overview.md) — универсальная рамка корректности.
- [CVE — семь канонических символов](../cve/seven-symbols.md) —
  справочник глифов.
- [CVE — семь уровней](../cve/seven-layers.md) — место `Lifecycle` в
  поуровневом применении CVE.
- [Shape](./shape.md) — агрегатный носитель, одним из полей которого
  является `Lifecycle`.
- [Антипаттерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Антипаттерн AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Антипаттерн AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Антипаттерн AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Антипаттерн AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Антипаттерн AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
