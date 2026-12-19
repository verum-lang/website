---
sidebar_position: 9
title: "Shape — агрегатный носитель"
description: "Запись Shape: агрегат всех архитектурных примитивов, которые объявляет cog. Чтение и запись форм Shape через @arch_module."
slug: "/ru/docs/architecture-types/primitives/shape"
locale: "ru"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape — агрегатный носитель {#shape-aggregate-carrier}

**Shape** в ATS-V — это агрегатный носитель: тип-запись, содержащий
*все* архитектурные примитивы, которые объявляет cog, упакованные в
единое типизированное значение. Именно Shape читает архитектурный
проверщик типов, именно его потребляют рубежи аудита, и именно о нём
рассуждает проектно-уровневая алгебра композиции.

Если вы читаете только один подробный разбор ATS-V, выберите этот,
чтобы собрать воедино остальные — он связывает все примитивы вместе.

## 1. Запись Shape {#1-the-shape-record}

Носитель в стандартной библиотеке — `core.architecture.types.ModuleShape`.
Компилятор использует `verum_kernel::arch::Shape`. Оба хранят признак
присутствия полей возможностей отдельно от сохранённых списков. Их
поля включают:

| Поле | Тип | Что переносит |
|------|-----|---------------|
| `exposes` | `List<Capability>` | Возможности, предоставляемые другим компонентам |
| `requires` | `List<Capability>` | Требуемые возможности, сопоставляемые с выведенным использованием в теле |
| `capability_fields` | `CapabilityFieldPresence` | Были ли `requires` и `exposes` явно написаны автором, включая пустые списки |
| `preserves` | `List<BoundaryInvariant>` | Инварианты Boundary, которые соблюдает cog |
| `consumes` | `List<Text>` | Возобновляемые / одноразовые ресурсы времени исполнения |
| `at_tier` | `Tier` | Размещение исполнения |
| `foundation` | `Foundation` | Метатеоретический профиль |
| `stratum` | `MsfsStratum` | Страта модулей MSFS |
| `cve_closure` | `CveClosure` | Сводка тройки C / V / E |
| `lifecycle` | `Lifecycle` | 7-символьный статус CVE |
| `composes_with` | `List<Text>` | Белый список композиции |
| `strict` | `Bool` | Применять ли антипаттерны строгого режима |

Восьмой примитив ATS-V — *Boundary* — не является отдельным полем
Shape; он *синтезируется* из `preserves` + сигнатур публичных функций
данного cog + общепроектного сетевого кодирования + `physical_layer`,
заданного по умолчанию из цели развёртывания.

## 2. Тройка CveClosure {#2-the-cveclosure-triple}

`Shape.cve_closure` суммирует позицию данного cog по осям CVE в виде
записи:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Три поля, каждое с типом `Maybe`:

- **`constructive`** — `Some(description)`, если cog поставляет
  конструктор, со свободным текстовым описанием; `None`, если cog
  является только описательным.
- **`verifiable_strategy`** — `Some(strategy)`, если содержимое cog
  допускает стратегию верификации из
  [лестницы верификации](../../verification/gradual-verification.md);
  в противном случае `None`.
- **`executable`** — `Some(extraction_command)`, если содержимое cog
  подлежит извлечению; `None`, если cog существует только на бумаге.

`CveClosure` *избыточна* по отношению к `Lifecycle` (который уже
кодирует состояние C/V/E), но предоставляет более детальную информацию
для отчётов аудита. Оба представления должны быть согласованы;
расхождение вызывает
[`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015).

## 3. Флаг strict {#3-the-strict-flag}

`Shape.strict: Bool` управляет тем, насколько строг архитектурный
проверщик типов. По умолчанию: `false`.

В режиме `strict: true`:

- `Lifecycle` обязателен. Cog без `lifecycle: ...` отклоняется.
- `Lifecycle.Interpretation` запрещён
  ([`AP-017`](../anti-patterns/articulation.md#ap-017)).
- Все предупреждения повышаются до ошибок.
- Подсказки вывода возможностей повышаются до обязательных объявлений.

`strict: true` — рекомендуемая настройка для производственных cog.
Зрелые кодовые базы включают строгий режим для каждого аннотированного
cog; дисциплина внедряется пошагово — включайте строгий режим для
одного cog за раз по мере его созревания.

## 4. Атрибут `@arch_module(...)` — полная поверхность {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

Каждое поле необязательно. Значения по умолчанию разумны:

| Поле | По умолчанию |
|------|--------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` (в нестрогом режиме) |
| `at_tier` | `Tier.Aot` |
| `exposes` | Ограничение опущено; сохранённый список пуст |
| `requires` | Ограничение опущено; сохранённый список пуст |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | (разрешительное умолчание — импорты разрешены) |
| `cve_closure` | все `None` |
| `strict` | `false` |

Парсер сохраняет сведения о том, присутствовало ли каждое поле
возможностей. Явное `requires: []` ограничивает требуемые возможности
пустым множеством; пропуск поля такого утверждения не делает. У
`exposes` есть собственный флаг присутствия. Носитель Verum
`ModuleShape` сохраняет оба флага в `capability_fields`; выведенный
список не превращается в авторское намерение.

Cog с полностью дефолтной `Shape` не несёт никакой архитектурной
информации сверх самого факта своего существования. Компилятор его
не отклоняет, но хроника аудита помечает его как `unannotated`, а
`verum audit --arch-coverage` сообщает о нём как о пробеле покрытия.

## 5. Как проверяется Shape {#5-how-the-shape-is-checked}

Архитектурный проверщик типов верифицирует `Shape` против тела cog
в пять фаз:

1. **Валидация полей.** Тип каждого поля проверяется независимо.
   Некорректные значения (`Foundation.UnknownProfile(...)` без
   библиографической ссылки) отклоняются.
2. **Тело против Shape.** Выведенные возможности тела сравниваются с
   явно объявленным ограничением `requires`. Возможность за пределами
   этого ограничения вызывает `AP-001`. Опущенное требование остаётся
   неограниченным. `exposes` описывает предоставляемую поверхность и
   не может расширять разрешения тела. Неразрешённые вызовы остаются
   видимыми; частичный результат не может доказать, что неиспользуемые
   объявленные возможности не нужны.
3. **Межкомпонентный граф.** Рёбра `composes_with` обходятся по всему
   проекту. Циклы вызывают `AP-003`. Нарушения порядка `Lifecycle`
   вызывают `AP-009` / `AP-026`. Несовместимость `Foundation` вызывает
   `AP-005`.
4. **Согласованность замыкания CVE.** `Lifecycle` и `CveClosure`
   перекрёстно проверяются на согласованность. Несовпадения вызывают
   `AP-015`.
5. **Проверки строгости.** Если `strict: true`, применяются правила
   из §3.

Каждая фаза выдаёт собственные диагностики со стабильными RFC-кодами.

## 6. Чтение форм Shape проекта {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` обходит каждый аннотированный cog и выводит
структурированный инвентарь:

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

Этот инвентарь пригоден для архивирования. Файл `arch-corpus.json`
конкретной ревизии становится частью хроники аудита.

## 7. Программный доступ {#7-programmatic-access}

Тип `verum_kernel::arch::Shape` предоставляет следующие методы доступа,
используемые конвейером аудита:

- `Shape::lifecycle.cve_glyph()` — канонический глиф CVE в виде `&str`.
- `Shape::lifecycle.tag()` — однотокенный тег Lifecycle.
- `Shape::lifecycle.rank()` — целочисленный ранг.
- `Shape::lifecycle.is_mature_corpus_forbidden()` — истинно тогда и
  только тогда, когда данный Lifecycle запрещён в зрелых корпусах
  (`Interpretation`).

Инструментарий, потребляющий отчёты аудита — IDE, боты ревью кода, —
должен использовать эти методы доступа вместо повторного вычисления
значений.

## 8. Стирание Shape {#8-shape-erasure}

`Shape` существует *только на этапе компиляции*. После завершения
фазы ATS-V компилятор стирает `Shape` и не порождает никаких метаданных
времени исполнения. Архитектурная информация *отсутствует* в рабочих
бинарных файлах.

Два исключения:

1. **`@embed_shape(...)`** — явно включаемый атрибут, который встраивает
   сериализованную форму `Shape` как константу в бинарный файл для
   интроспекции во время исполнения (редкий случай, используется для
   самоописывающихся сервисов).
2. **Передача возможностей (Capability handoffs)** — возможности,
   перетекающие через сетевые границы, сериализуются как часть сетевого
   формата; проверка времени исполнения на принимающей стороне
   обеспечивает соблюдение инварианта возможности. Это *не* сама
   `Shape`, а значение `Capability`.

По умолчанию выполняется полное стирание. Рабочие бинарные файлы не
становятся ни больше, ни медленнее, ни требовательнее к памяти по
сравнению с тем, какими они были бы без аннотаций ATS-V.

## 9. Перекрёстные ссылки {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — семь типизированных примитивов, которые
  агрегирует Shape.
- [Обзор CVE](../cve/overview.md) — базовая система координат тройки
  CveClosure.
- [Обзор антипаттернов](../anti-patterns/overview.md) — 32 паттерна,
  потребляющих формы Shape.
- [Протокол аудита](../audit-protocol.md) — исполнитель проверок.
- [Три ортогональные оси](../orthogonality.md) — возможность против
  вычислительного свойства против контекста.
