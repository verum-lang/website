---
sidebar_position: 46
title: "core.types — продвинутые примитивы системы типов"
description: "Полиморфные роды, количественная теория типов (QTT) и двухуровневая теория типов (2LTT) — исследовательский словарь, на котором строятся слой верификации и библиотеки с высшими родами."
status: partial
status_detail: "Набор core-tests/types/poly_kinds полностью покрыт в интерпретаторе; наборы core-tests/types/qtt и core-tests/types/two_level имеют частичное покрытие в интерпретаторе для поверхностей данных QTT и 2LTT; нативный паритет AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/ru/docs/stdlib/types"
---

# `core.types` — продвинутые примитивы системы типов {#core-types-advanced-type-system-primitives}

Этот модуль представляет собой пользовательский интерфейс продвинутого аппарата системы типов компилятора. Он предоставляет три ортогональных словаря:

| Подмодуль | Теория | Основная публикация |
|-----------|--------|---------------------|
| `core.types.poly_kinds` | Полиморфные роды + унификация родов | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Количественная теория типов (с учётом ресурсов) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Двухуровневая теория типов (разделение фаз) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` также реэкспортирует на верхнем уровне отобранные ключевые типы и функции из всех трёх подмодулей (поэтому `mount core.types.{Kind, Quantity, Layer};` работает напрямую), наряду с внедрёнными компилятором короткими псевдонимами примитивов (`U8`, `I32`, `F64`, …).

Большинство прикладного кода никогда не касается этих модулей — это словарь, на котором говорят расширения формальной верификации, библиотеки с контролем ресурсов и авторы многоэтапных макросов. Все остальные остаются на один уровень выше — в `core.base.*`, где `Maybe`, `Result`, `List`, `Iterator`, `Heap` и `Shared` уже обеспечивают эргономичный интерфейс.

## Выбор подмодуля теории типов {#choosing-a-type-theory-submodule}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Вывод протоколов высших родов и унификация родов (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Проверка множественности ресурсов, линейных утечек и алиасинга на этапе компиляции | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Разделение фаз между фибрантными типами кубической/HoTT и строгими этапами UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Повседневные прикладные структуры данных и владение | [`core.base`](/ru/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Проверяемые ядром сертификаты доказательств и конструкции кубической HoTT | [`core.proof`](/ru/docs/stdlib/proof), [`core.math`](/ru/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Быстрый старт {#quick-start}

Проверьте правила множественности ресурсов напрямую с помощью `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Связь с компилятором {#relationship-to-the-compiler}

Каждый подмодуль в `core.types.*` является **отражением на уровне исходного кода** соответствующего модуля компилятора в `verum_types`, поддерживаемым с параллельным API, чтобы пользовательский инструментарий (библиотеки макросов, типизированные DSL, каркасы доказательств) мог рассуждать ровно в тех же алгебрах, которые обеспечивает компилятор:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — полиморфные роды {#core-types-polykinds-polymorphic-kinds}

Система Хиндли — Милнера на уровне родов: переменные родов, три конструктора родов (`Type`, `Constraint`, `→`) и унификация родов первого порядка по Робинсону с проверкой вхождения (occurs-check). Отражает `verum_types::poly_kinds`, который выводит роды для объявленных пользователем обобщённых типов, протоколов и параметров высших родов.

### Интерфейс {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // род ограничения протокола
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, квантифицируемая

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` реализует `Clone`, `PartialEq`, `Eq`, `Display` и `Debug`. `KindError` реализует `PartialEq`, `Eq`, `Display` и `Debug`.

### Унификация {#unification}

В этот модуль входит полноценный унификатор первого порядка в стиле Робинсона, возвращающий `Result<KindSubst, KindError>` — `Result.Ok(subst)` с наиболее общей подстановкой, делающей `a ≡ b`, либо структурированную ошибку `KindError` (`Mismatch` или `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Проверка occurs-check отбрасывает циклы вроде `α ~ * → α`, которые иначе развернулись бы в бесконечный род. `kind_apply` обходит род, подставляя каждую переменную `KVar`, присутствующую в `s` (операция идемпотентна, как только подстановка приведена к нормальной форме), а `kind_compose(s1, s2)` вычисляет `s2 ∘ s1` (сначала применить `s1`, затем `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Вспомогательные функции {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — каждый лист является `KType` или `KConstraint`; нигде нет `KVar`. Целевая форма после завершения вывода.
- `kind_arity` — число уровней `KArrow` вдоль правого хребта. `Type` имеет арность 0; `Type → Type → Type` имеет арность 2.
- `apply_args` — последовательно унифицирует список родов аргументов вдоль стрелочного хребта, возвращая `Result.Ok(KindApplication { result, bindings })` либо `Result.Err(KindError.OverApplication { .. })` / ошибку унификации.
- `free_vars` — собирает дедуплицированное множество `Set<Text>` всех свободных имён `KVar` в `k`.

### Типичные потребители {#typical-consumers}

- **Протоколы высших родов**: `type Functor is protocol { type F<_>; … };` — параметр типа `F<_>` выводится с родом `* → *`.
- **Иерархии протоколов** над конструкторами типов: например, `Monad<M<_>>`, расширяющий `Applicative<M<_>>`, требует, чтобы оба `M` имели род `* → *`.
- **Гетерогенные контейнеры**: `HList` / `HMap` кодируют список родов своих элементов на уровне родов и унифицируют роды каждого элемента с `* → *`, когда контейнер отображает свои элементы.

## `core.types.qtt` — количественная теория типов {#core-types-qtt-quantitative-type-theory}

Каждое связывание несёт *количество* (quantity) — элемент полукольца ресурсов `{0, 1, ω}`, расширенного ограниченными аффинными счётчиками `AtMost { n }` (стёртое / линейное / неограниченное / не более `n`). Система типов контролирует эти счётчики на этапе компиляции, предотвращая *утечки ресурсов* (линейное связывание использовано ноль раз) и *нарушения алиасинга* (линейное связывание использовано дважды).

### Интерфейс {#surface-1}

```verum
public type Quantity is
    | Zero                            // стёрто (только на этапе компиляции)
    | One                             // ровно один раз во время выполнения
    | Many                            // неограниченное повторное использование
    | AtMost { public n: Int{>= 0} }; // аффинное (не более n использований)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Последовательная композиция (сумма использований вдоль цепочки `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Мультипликативная композиция (масштабирование под λ-связывателями).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Порядок подколичеств: Zero ≤ One ≤ AtMost(n) ≤ Many (для n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Алгебра:

| Операция | Нейтральный элемент | Поглощающий элемент | Примечание |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | последовательный поток `let` (насыщается на `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | масштабирование под λ (`Many × Zero == Zero`) |
| `is_sub` | рефлексивная, антисимметричная, транзитивная | — | управляет приведением количеств |

`normalize_quantity` сворачивает `AtMost { n: 0 }` в `Zero` и `AtMost { n: m }` при `m > QTT_SATURATION` в `Many`, сохраняя при этом отличие `AtMost { n: 1 }` от `One` (поскольку `AtMost { n: 1 }` допускает ноль использований, а `One` требует ровно одного).

`add_quantity` — операция последовательной композиции: когда связывание проходит через два последовательных шага, наблюдаемые использования суммируются. `mul_quantity` масштабирует под связывателем: если параметр используется `outer` раз в теле, а связанное значение несёт количество `inner`, его эффективное использование в каждой точке вызова равно `outer × inner`. Обе операции насыщаются до `Many` на пороге `QTT_SATURATION` (`1 << 30`), благодаря чему уточнение `Int{>= 0}` у `AtMost.n` никогда не переполняется.

### Отслеживание использований {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` и `QttViolation` реализуют `PartialEq`, `Eq`, `Clone`, `Display` и `Debug` (`UsageCount` также реализует `Copy`). `UsageMap` намеренно не реализует `Eq` и `Display`, поскольку обход записей отображения не имеет канонического порядка — проверяйте счётчики через `usage_of`.

- `merge_sequential` поточечно суммирует счётчики использований вдоль последовательных операторов (`stmt1; stmt2`).
- `merge_branches_max` берёт поточечный максимум по альтернативным ветвям потока управления (`if`/`else`, ветви `match`).
- `check_binding` проверяет одно связывание относительно наблюдаемого счётчика; `check_usage` проверяет весь `List<TrackedBinding>` области видимости по `UsageMap`, возвращая все нарушения в порядке объявления.

`check_binding` сначала нормализует объявленное количество, а затем применяет:

| объявлено | наблюдалось | вердикт |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — стёртое связывание попало во время выполнения |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | любое | `None` |

`One` при `observed != 1` порождает два различных нарушения: ноль использований даёт `UnderUse`, а два и более — `OverUse` (несущее наблюдаемый счётчик).

### Типичные потребители {#typical-consumers-1}

- **Дескрипторы файлов, сокеты, каналы** — линейные связывания предотвращают использование после закрытия, двойное закрытие и утечку без закрытия.
- **Одноразовые каналы** (`oneshot.Sender`) — операция `send` поглощает отправителя с количеством `One`.
- **Токены полномочий** — секреты, авторизация в рамках сеанса, криптографические nonce; количество `Zero` позволяет стирать токены, нужные только для доказательств, после верификации.

См. [`language/linearity`](/ru/docs/language/linearity) для поверхностного синтаксиса, строящегося на QTT (модификаторы типов `affine` и `linear`).

## `core.types.two_level` — разделение фаз 2LTT {#core-types-twolevel-2ltt-phase-separation}

Воеводский и группа Анненкова — Каприотти — Крауса — Заттлера стратифицируют универсумы на два слоя:

- **Fibrant** — поддерживает HoTT / кубическую теорию типов; UIP *не* выполняется; пути являются объектами первого класса.
- **Strict** — удовлетворяет принципу единственности доказательств тождества (UIP); равенство разрешимо; нет вычислений на путях.

Интерфейс стандартной библиотеки отражает `verum_types::two_level`, позволяя инструментарию моделировать слои универсумов и обеспечивать соблюдение одностороннего правила приведения.

### Интерфейс {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / кубическая — UIP не выполняется
    | Strict;                         // UIP выполняется — разрешимое равенство

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // заражение строгостью
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // свёртка с нейтральным Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` и `LayerVerdict` реализуют `PartialEq`, `Eq`, `Clone`, `Display` и `Debug`. `Layer` также реализует `Copy` и `Ord` (`Layer.Fibrant < Layer.Strict`, что соответствует `layer_flows_to`).

### Два инварианта {#the-two-invariants}

1. **Перетекание слоёв** — `Fibrant ≼ Strict`. Фибрантный универсум приводится *в* строгий универсум того же уровня, но не наоборот. `universe_coerces_to` обеспечивает это требованием равенства уровней (на границе слоя уровень не меняется).
2. **Заражение строгостью** — если любая компонента суммы/произведения/Σ несёт слой `Strict`, всё целое несёт `Strict`. `layer_mix` коммутативна и вычисляет точную верхнюю грань в решётке `Strict > Fibrant`; `layer_mix_all` сворачивает список слоёв с нейтральным элементом `Layer.Fibrant`.

### Шлюз корректности {#soundness-gate}

`check_layer_flow(actual, expected)` возвращает `LayerVerdict.LayerOk` только тогда, когда фактический универсум может легально появляться там, где требуется `expected`. Два режима отказа разделены, чтобы диагностика различала «неверный уровень универсума» (`LevelMismatch`) и «попытку использовать строгий тип там, где требовался фибрантный» (`StrictInFibrant`).

### Типичные потребители {#typical-consumers-2}

- **Типы-уточнения** — предикаты уточнения вычисляются в слое `Strict` (индексная арифметика завершается и соблюдает UIP). Фибрантные значения могут приводиться в контексты `Strict` того же уровня через `universe_coerces_to`, тогда как `check_layer_flow` не даёт равенствам строгого слоя просачиваться обратно в фибрантные вычисления над путями.
- **Кубическая стандартная библиотека HoTT** (`core.math.hott`, `core.math.cubical`) — типы путей, `transport`, `hcomp` и `Glue` живут в `Fibrant`; примешивание типа из `Strict` в фибрантное определение перехватывается как `StrictInFibrant`.
- **Фазы метапрограммирования** — поэтапные редукции `@meta` выполняются в `Strict` (разрешимое равенство времени компиляции), чётко отделённые от фибрантного кода времени выполнения или кода, полиморфного по путям.

## Как эти три механизма взаимодействуют {#how-these-three-interact}

Эти три словаря намеренно ортогональны:

| | Род (`Kind`) | Количество (`Quantity`) | Слой (`Layer`) |
|-|------|----------|-------|
| Что параметризует | Конструкторы типов | Связывания | Универсумы |
| Примеры | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Когда проверяется | Вывод типов | Обход использований | Проверка перетекания универсумов |

Одно связывание может одновременно нести все три аннотации. Например, линейный файловый дескриптор, используемый в функции с типом-уточнением внутри фибрантного универсума, имеет:

- Род `*` (тип является обычным типом уровня значений).
- Количество `One` (дескриптор используется ровно один раз — запись, затем закрытие).
- Слой `Fibrant` (универсум объемлющей функции участвует в гомотопической структуре модуля).

Эти три проверки независимы и коммутируют — компилятор сначала запускает вывод родов (он определяет, корректно ли сформированы типы), затем анализ использований QTT, затем проверку перетекания слоёв. Ошибка на любой фазе выдаётся как отдельная диагностика.

## Когда сюда обращаться {#when-to-reach-here}

Из прикладного кода — почти никогда. Эти модули подключают библиотеки, которым нужны:

- **Диспетчеризация протоколов высших родов по родам, отличным от `Type`** — например, обобщённый `Traversable`, абстрагированный по роду контейнера.
- **Отслеживание линейных ресурсов за пределами типов `affine`** — например, протокол с сеансовыми типами, где в каждом состоянии должно быть отправлено ровно одно сообщение.
- **Многоэтапные вычисления**, где значения времени компиляции имеют слои универсумов, отличные от фибрантных типов — например, скомпилированное регулярное выражение, чьё представление времени компиляции живёт в `Strict`, а интерфейс времени выполнения отделён перетеканием слоёв.

Все остальные остаются на один уровень выше в `core.base.*`.

## См. также {#see-also}

- [`language/dependent-types`](/ru/docs/language/dependent-types) — как Σ, Π и типы путей композируются с этими примитивами.
- [`language/linearity`](/ru/docs/language/linearity) — поверхностный синтаксис, использующий `core.types.qtt`.
- [`verification/cubical-hott`](/ru/docs/verification/cubical-hott) — предметно-ориентированный язык доказательств фибрантного слоя.
- [`language/meta/overview`](/ru/docs/language/meta/overview) — многоэтапное / двухуровневое метапрограммирование.
