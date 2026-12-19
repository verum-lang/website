---
sidebar_position: 5
title: "Lifecycle — 7-символьная таксономия CVE"
description: "Как Verum кодирует зрелость каждого архитектурного артефакта: девять вариантов, отображённых на семь канонических глифов CVE."
slug: "/ru/docs/architecture-types/primitives/lifecycle"
locale: "ru"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — 7-символьная таксономия CVE {#lifecycle-cve-7-symbol-taxonomy}

Каждый cog Verum объявляет своё поле `Shape.lifecycle` — позицию
артефакта в
[семисимвольной таксономии CVE](../cve/seven-symbols.md). Это
объявление считывается механизмом аудита, линтером, каталогом
антипаттернов компилятора и интерфейсной поверхностью для двух
аудиторий, формирующей представления как для разработчиков, так и
для аудиторов.

Эта страница представляет собой операционный справочник. За
концептуальной историей, стоящей за семью символами, обратитесь к
разделу [CVE — Constructive / Verifiable / Executable](../cve/overview.md);
за канонической таблицей глифов — к разделу
[CVE — семь канонических символов](../cve/seven-symbols.md). Настоящая
страница опирается на оба эти документа.

## 1. Вариант Lifecycle {#1-the-lifecycle-variant}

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

Девять вариантов — семь из них являются каноническими глифами CVE;
два (`Plan` и `Obsolete`) — унаследованные (legacy) варианты ATS-V,
сохранённые для обратной совместимости.

| Вариант | Глиф CVE | Ранг | Допустимо в зрелом корпусе? |
|---------|----------|------|-----------------------------|
| `Theorem(since)` | `[T]` | 6 | да |
| `Definition` | `[D]` | 5 | да |
| `Conditional(conditions)` | `[C]` | 5 | да |
| `Postulate(citation)` | `[P]` | 4 | да |
| `Plan(target_completion)` | (legacy) | 3 | не рекомендуется |
| `Hypothesis(confidence)` | `[H]` | 2 | только с `@plan(...)` |
| `Interpretation(reason)` | `[I]` | 1 | нет — отмечается в режиме `strict` |
| `Retracted(reason, repl)` | `[✗]` | 0 | нет — цитирование вызывает ошибку |
| `Obsolete(reason, repl)` | (legacy) | 0 | нет — заменить перед удалением |

## 2. Места объявления {#2-declaration-sites}

Cog объявляет `Lifecycle` ровно один раз — в атрибуте
`@arch_module(...)` на своём операторе `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

Два следствия:

1. **Один `Lifecycle` на cog.** `Lifecycle` не является атрибутом
   уровня отдельной функции. Детализация на уровне функций
   выражается через `@verify(strategy)` (лестницу верификации) и
   через макросы `@plan(...)` / `@retracted(...)`, оборачивающие
   объявления внутри в остальном зрелого cog.
2. **`Lifecycle` обязателен в cog с `strict: true`.** Cog,
   устанавливающий `strict: true`, *обязан* объявить `Lifecycle`.
   Поведение по умолчанию (когда `strict` опущен или равен `false`)
   трактует отсутствующий `Lifecycle` как
   `Lifecycle.Plan("unspecified")` — разрешительное значение по
   умолчанию, подходящее для текущей разработки.

## 3. Упорядочение жизненного цикла и дисциплина цитирования {#3-lifecycle-ordering-and-citation-discipline}

Частичный порядок (poset) на `Lifecycle` является *несущей опорой* в
системе типов. Антипаттерн
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
принудительно обеспечивает одно простое правило:

> Cog с `Lifecycle` ранга R может цитировать только cog с
> `Lifecycle` ранга ≥ R.

Иными словами: cog со статусом `[T]` (`Theorem`) может цитировать cog
со статусами `[T]`, `[D]`, `[C]`, `[P]` — но *не* `[H]`, `[I]`,
`[✗]`. Эта дисциплина гарантирует, что «зрелые артефакты зависят от
зрелых артефактов»; cog со статусом `[T]`, цитирующий гипотезу `[H]`,
на самом деле надёжен лишь настолько, насколько надёжна `[H]`, но
разработчик утверждает, будто это `[T]` — проверщик типов отвергает
такое несоответствие.

Распространённая ловушка: *транзитивная* регрессия жизненного цикла.
Cog `[T]` импортирует cog `[D]` (`Definition`), который, в свою
очередь, импортирует cog `[H]` (`Hypothesis`). Прямое отношение в
порядке (`[T] → [D]`, у обоих ранг ≥ 5), но транзитивная цепочка
выявляет, что `[T]` в конечном счёте опирается на `[H]`. Антипаттерн
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
обходит граф импорта и помечает такую цепочку.

## 4. Операционное руководство по вариантам {#4-variant-by-variant-operational-guide}

У каждого варианта есть рекомендуемая дисциплина: *когда его
использовать*, *какие дополнительные атрибуты добавлять* и *как
доводить его до зрелости*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Когда:** cog полностью доказан, каждая публичная функция снабжена
`@verify(certified)` (или строже), а корпус доказательств
перепроверен через доверенное ядро.

**Сопутствующие атрибуты:** `@verify(certified)` на каждой публичной
функции; опционально маркеры `@framework(...)` для цитируемых аксиом.
В **строгом режиме (`strict`)** cog ТАКЖЕ ОБЯЗАН объявить:

- `declarations.purpose: Some(Purpose { ... })` — объявленные
  пороги, ограничивающие аудит
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —
  раскрытие когнитивного субстрата
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —
  требуется только тогда, когда `Foundation` находится **вне**
  области CHL `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Смысл оси E.** Статус `[T]` (`Theorem`) требует E в смысле
**`StructuralReadiness`** согласно
[спецификации архитектуры CVE §2.3.0](../cve/three-axes.md#three-senses).
«Исполняется в промышленной среде прямо сейчас» и «исполнялся в
прошлом» — это смежные, но различные понятия; их смешение является
коллизией регистров.

**Принудительная проверка.** Объявление `Theorem(…)` без полностью
замкнутой тройки CVE является **ошибкой компиляции независимо от
флага `strict`** — [`AP-010
CveIncomplete`](../anti-patterns/classical.md#ap-010) срабатывает с
уровнем серьёзности Error, поскольку `[T]` представляет собой
безусловное обязательство CVE⁺. Именно поэтому собственные заголовки
стандартной библиотеки по умолчанию используют `Definition`: модуль,
который определяет свою поверхность и не заявляет доказательств,
говорит об этом прямо и повышается до `Postulate` / `Conditional` /
`Theorem` лишь вместе со свидетельствами, на которые указывает этот
статус.

**Путь к зрелости:** отсутствует — `[T]` является терминальным
статусом. Чтобы *отозвать* `[T]`, перейдите к
`Retracted("reason", Some(replacement))`.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Когда:** cog задаёт *границу* — типы, записи онтологии
возможностей, константы конфигурации. Здесь нет теоремы для
доказательства; сами определения И ЕСТЬ содержание.

**Сопутствующие атрибуты:** `@derive(...)` для выведения
протоколов, `@repr(C)` для записей, участвующих в FFI.

**Путь к зрелости:** отсутствует — `Definition` является
терминальным. Если граница нуждается в доказательстве (например,
выполнимости уточнений), cog переходит к `Theorem` после добавления
доказательств.

**Пример:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Когда:** cog полностью доказан *при перечисленных допущениях*.
За пределами этих допущений cog не определён. Полезно, когда
доказательство опирается на внешние инварианты (гарантии ОС,
поведение оборудования, криптографические стандарты).

**Сопутствующие атрибуты:** типичен `@verify(formal)`; маркеры
`@condition(...)` позволяют привязать отдельные условия к точкам
вызова.

**Путь к зрелости:** снять (разгрузить) условия и перейти к `[T]`
или понизить статус до `[H]`, если условия не могут быть выполнены.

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

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Когда:** cog принимается *без* внутреннего доказательства, на
основании внешней ссылки: рецензируемой статьи, опубликованного
корпуса доказательств или аксиомы разгрузки ядра.

**Сопутствующие атрибуты:** `@framework(name, "citation")` или
`@kernel_discharge` обязательны; аудиторский шлюз их перечисляет.

**Путь к зрелости:** обычно терминальный статус. Чтобы
«интернализовать» постулат (заменить внешнее доверие внутренним
доказательством), перейдите к `[C]` или `[T]` и удалите ссылку на
фреймворк.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Когда:** принятая в план работа, ещё не реализованная. Отличается
от постулата `[P]` (который подкреплён ссылкой на внешний источник).

**Почему сохранён.** Cog в существующем корпусе уже ссылаются на
записи жизненного цикла `Plan(...)`; удаление варианта сломало бы
эти ссылки. Сохранён как унаследованная форма в ожидании будущего
RFC, который объединит `Plan` с `Hypothesis(...)` и атрибутом
`@plan(...)`.

**Рекомендация по замене.** Новый код ДОЛЖЕН предпочитать
`Hypothesis(ConfidenceLevel.X)` вместе с `@plan(target: "...",
milestones: [...])` — то же самое намерение («запланировано, но не
реализовано»), выраженное через каноническую пару дозревания.

**Обработка при аудите.** Предупреждение линтера, не ошибка.
Аудиторский шлюз помечает объявления `Plan(...)` как «legacy» в
выводе пакета аудита, но не блокирует выпуск. Для cog с
документированным планом миграции существует покомпонентное
исключение `@suppress("legacy_lifecycle")`.

**Сопутствующие атрибуты:** `@plan(target: "...", milestones: [...])`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Когда:** гипотеза / проработка замысла. Cog находится в активной
проработке: без реализации, без доказательств и без тестов. ОБЯЗАН
нести план дозревания; гипотеза без атрибута `@plan(...)` вызывает
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Сопутствующие атрибуты:** `@plan(target: ..., milestones: [...])`.

**Путь к зрелости:** по мере созревания cog переходите к:

- `Conditional(...)`, как только появится доказательство при гипотезах, или
- `Theorem(...)`, как только появится безусловное доказательство, или
- `Retracted(...)`, если ставка не оправдалась.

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

**Когда:** cog был зафиксирован в тексте, но ещё не реализован, не
проверен и не извлечён. *Только переходный статус*. Зрелый корпус
содержит ноль записей `[I]` — каждая `Interpretation` должна либо
дозреть до более высокого статуса, либо быть удалена до выпуска
корпуса.

В режиме `strict: true` аннотация `Interpretation` вызывает
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Путь к зрелости:** перейдите в другой статус, как только артефакт
обретёт содержание по осям C, V или E.

**Зачем он вообще существует:** на этапе разведки некоторые
артефакты записываются ещё до реализации любого из C/V/E.
Наименование статуса `[I]` вместо «todo» или «draft» принуждает к
явному переходу вместо молчаливого протухания.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Когда:** артефакт был намеренно отозван — опровергнут, объявлен
устаревшим или исключён из области охвата. Запись сохраняется как
*отрицательный пример* в хронике аудита.

Цитирование cog со статусом `[✗]` порождает ошибку времени
компиляции
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

**Сопутствующие атрибуты:** `@retracted_as_of(date: "YYYY-MM-DD")`
опционально фиксирует дату отзыва для хронологии аудита.

**Пример:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Когда:** запланирован к удалению. *Менее* строгий, чем `[✗]`
(`Retracted`): артефакт всё ещё функционирует, но ожидается его
замена.

**Почему сохранён.** Стадия жизненного цикла для поэтапного
удаления действительно полезна: `Retracted` означает «не цитировать»,
`Obsolete` — «пока ещё можно вызывать, но в дальнейшем ссылайтесь на
замену». Существующие cog используют `Obsolete` для плавных путей
миграции, где одномоментно сломать вызывающую сторону в одном релизе
было бы непрактично. Сохранён в ожидании будущего RFC, который
объединит `Obsolete` с `Retracted` при помощи аннотации
`@migration_window(release: "...")`.

**Рекомендация по замене.** Новый код ДОЛЖЕН предпочитать
`Retracted(reason, Some(replacement))` для явных отзывов. Для путей
миграции, где артефакт должен оставаться вызываемым в течение одного
или нескольких циклов релиза до окончательного удаления, явно
задокументируйте окно миграции в поле `reason` и используйте
`Retracted(...)` с указателем на замену — большинство потребителей
прочитают `reason` и выполнят миграцию.

**Обработка при аудите.** Предупреждение линтера, не ошибка. Cog,
объявляющие `Obsolete(...)`, перечисляются в секции `legacy_status`
пакета аудита; аудиторский шлюз выдаёт предупреждение, но не
блокирует выпуск. Цитирование cog со статусом `Obsolete(...)`
разрешено во время компиляции (в отличие от `Retracted`, который
порождает `AP-033`).

## 5. Сводка проверок времени компиляции {#5-compile-time-checks-summary}

Компилятор Verum принудительно выполняет следующие проверки,
связанные с `Lifecycle`:

| Проверка | Антипаттерн | Когда срабатывает |
|----------|-------------|-------------------|
| Цитирующий cog имеет меньший ранг, чем цитируемый | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | прямое цитирование |
| Цепочка цитирования вскрывает звено с низким рангом | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | транзитивный обход |
| Цитирование cog со статусом `[✗]` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | прямое цитирование |
| Гипотеза `[H]` без `@plan` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | место объявления |
| Интерпретация `[I]` при `strict: true` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | место объявления |
| Отсутствует `Lifecycle` в cog с `strict: true` | `ATS-V-LIFECYCLE-MISSING` (ошибка объявления) | место объявления |
| Cog с `Lifecycle.Theorem`, чьё тело не содержит `@verify(...)` | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | место объявления |

Все эти проверки выдаются во *время компиляции*. Накладных расходов
во время выполнения нет.

## 6. Перечисление во время аудита {#6-audit-time-enumeration}

`verum audit --arch-corpus` перечисляет каждый аннотированный cog
вместе с его глифом CVE, рангом и графом цитирований. Вывод пригоден
для архивирования в хрониках аудита:

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

Значок «mature corpus» появляется, когда количество `[I]` равно нулю.
Ненулевое количество `[I]` в режиме `strict` приводит к сбою сборки;
в разрешающем режиме это подсказка.

## 7. Программный доступ {#7-programmatic-access}

Вариант `Lifecycle` предоставляет методы, используемые конвейером
аудита и инструментарием:

- `lifecycle.tag()` — возвращает стабильную однотокенную строку
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle.cve_glyph()` — возвращает канонический глиф в виде
  строки (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`,
  `"✗"`, `"O"`).
- `lifecycle.rank()` — возвращает целочисленный ранг, используемый
  `LifecycleRegression`.

Инструментам, потребляющим вывод аудита, следует предпочитать эти
аксессоры повторному выведению значений из тега варианта.

## 8. Перекрёстные ссылки {#8-cross-references}

- [Обзор CVE](../cve/overview.md) — универсальная рамка
  корректности.
- [CVE — семь канонических символов](../cve/seven-symbols.md) —
  справочник глифов.
- [CVE — семь уровней](../cve/seven-layers.md) — место `Lifecycle` в
  послойном применении CVE.
- [Shape](./shape.md) — агрегатный носитель, одним из полей которого
  является `Lifecycle`.
- [Антипаттерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Антипаттерн AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Антипаттерн AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Антипаттерн AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [Антипаттерн AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
