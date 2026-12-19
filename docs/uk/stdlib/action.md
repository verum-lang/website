---
sidebar_position: 25
title: "core.action — DC-бічні втілення Diakrisis"
description: "Залежнісно-орієнтована (DC) половина AC/OC-дуальності. Артикуляції, втілення, ε-примітиви, монади, людика та калібрувальна канонізація."
status: regression-only
slug: "/uk/docs/stdlib/action"
locale: "uk"
canonicalId: "stdlib/action"
canonicalSha256: "373cfe1cb9ba41ed"
---

# `core.action` — DC-бічні втілення Diakrisis {#core-action-the-dc-side-diakrisis-enactments}

Модуль `core.action` є **залежнісно-орієнтованою (DC)** половиною
AC/OC-дуальності Verum. Там, де `core.math` надає *об'єкти* —
артикуляції, теореми, математичні структури — `core.action`
надає *дії*: операційний запис того, *який ε-примітив було
активовано* для кожної артикуляції.

Обидві половини пов'язані теоремою Diakrisis 108.T (AC/OC-дуальність
Моріти): кожна артикуляція `α` має канонічне втілення `ε(α)`, і кожне
втілення несе єдину артикуляцію. Спряження α ⊣ ε реалізовано у Verum
через пару операторів `epsilon` / `alpha_of`, де тотожність одиниці
забезпечується ядром, а тотожність коодиниці засвідчується з точністю до
калібрувальної канонізації.

Концептуальний огляд див. у розділі
[Верифікація → actic-dual](../verification/actic-dual.md). Ця
сторінка документує фактичний інтерфейс стандартної бібліотеки.

## 1. Сім ε-примітивів {#1-the-seven-ε-primitives}

DC-сторона розрізняє сім канонічних ε-примітивів — операційних
дієслів, через які можна активувати артикуляцію:

```verum
public type Primitive is
    EpsilonMath        // сформулювати математичне твердження
  | EpsilonCompute     // виконати обчислення
  | EpsilonObserve     // зафіксувати спостереження
  | EpsilonProve       // побудувати доведення
  | EpsilonDecide      // прийняти рішення (алгоритмічне)
  | EpsilonTranslate   // відобразити між поданнями
  | EpsilonConstruct   // побудувати свідка
  | EpsilonClassify;   // розмістити об'єкт у таксономії
```

Кожен варіант має префікс `Epsilon`, і їх ВІСІМ —
`EpsilonClassify` легко пропустити під час написання вичерпного `match`.

Кожна дія в системі підіймається *рівно до одного* примітива. Ворота
аудиту `verum audit --epsilon` перелічують кожен маркер
`@enact(epsilon = ...)`, згрупований за примітивом — це DC-бічний
відповідник `--framework-axioms`.

## 2. Чотири базові типи {#2-the-four-core-types}

```verum
// Втілення — це ІМЕНОВАНА ПОСЛІДОВНІСТЬ примітивів із рангом
// активації та артикуляцією, яку вона розв'язує, — а не окремий
// примітив із сертифікатом.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

// Третє поле — `lineage`, а не `payload`.
public type Articulation is {
    framework: Text,                // напр. "lurie_htt"
    citation:  Text,                // напр. "HTT 6.2.2.7"
    lineage:   Text,
};

// Вісім ефектів, названих за МОНАДОЮ, яку позначає кожен із них.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` пов'язує `Articulation` (що саме стверджується) з
`Primitive` (як саме воно активується), а також з необов'язковим
сертифікатом верифікації та свідком калібрувально-канонічного класу
еквівалентності для тотожності коодиниці.

## 3. Протоколи монад — категорійна інфраструктура {#3-monad-protocols-the-categorical-infrastructure}

`core.action` містить невеликий набір протоколів монад, які
використовуються ε-примітивами для композиції:

```verum
public type Monad is protocol {
    type T<A>;
    fn pure<A>(x: A) -> Self.T<A>;
    fn bind<A, B>(m: Self.T<A>, f: fn(A) -> Self.T<B>) -> Self.T<B>;
};

public type StrongMonad is protocol extends Monad {
    fn strength<A, B>(a: A, m: Self.T<B>) -> Self.T<(A, B)>;
};

public type Commutative is protocol {};
```

А також монаду для кожного примітива в `core/action/monads/`:

| Файл | Монада | Що робить |
|------|--------|-----------|
| `monads/state.vr` | `State<S, A>` | передає стан типу `S` від одного обчислення до наступного та повертає значення типу `A` |
| `monads/writer.vr` | `WriterM<W>` | накопичує журнал уздовж ланцюжків втілень |
| `monads/reader.vr` | `ReaderM<R>` | протягує середовище крізь втілення |
| `monads/nondeterm.vr` | `Nondeterm<A>` | перелічує скінченні альтернативи по порядку |
| `monads/io.vr` | `IoM` | ефект вводу-виводу часу виконання |
| `monads/either.vr` | `EitherM<E>` | монада обробки помилок |

`state_run` повертає обчислене значення, за яким іде кінцевий стан. У цьому прикладі `state_modify` збільшує вхідне значення, а `state_bind` передає оновлений стан до `state_get`. Виклик `value_and_state(18)` повертає `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` дублює вхідне значення через його реалізацію `Clone`. Клон може містити спільне посилання, яке вже зберігалося в цьому значенні. Повернення посилання на вбудоване поле стану пережило б виклик і відхиляється. Якщо те саме локальне обчислення передати до `state_run` двічі, другий виклик може повідомити про можливий запис. Для копійовного обчислення зв'яжіть його другу копію перед першим викликом.

`nondeterm_map(m, f)` викликає `f` по одному разу для кожного кандидата та зберігає їхній порядок.
`nondeterm_bind(m, f)` конкатенує альтернативи, повернуті кожним викликом, у
тому самому порядку. Порожні альтернативи не додають жодних значень. Обидві функції
виводять тип викликуваного об'єкта з іменованої функції або замикання. Посилання,
повернуте з входу або захоплення, має пережити результат, який його зберігає.

`nondeterm_strength` і `prob_strength` запозичують свій спільний вхід і викликають
його реалізацію `Clone` для кожної альтернативи. Альтернативи зберігають
свій порядок, а кожна ймовірність зберігає свою вагу. Якщо клон містить
посилання на своє джерело, підтримуйте джерело живим під час використання результату.
`prob_bind` перемножує кожну зовнішню вагу на вагу відповідного
внутрішнього результату. `writer_bind` поєднує попередній вивід із виводом
функції зворотного виклику саме в такому порядку.

## 4. Людика — інтерактивна структура доведень {#4-ludics-interactive-proof-structure}

`core.action` надає шар **людики** (інтерактивної теорії доведень
Жирара), який представляє *ігри* як об'єкти першого класу:

```verum
public type Locus is protocol { ... };
public type Design is protocol { ... };
public type Dessein is protocol {};

// Два локуси та сайти корекурсії, які обходить перевірка продуктивності.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Три пов'язані вердикти:

| Вердикт | Значення |
|---------|----------|
| `CutElimVerdict` | чи завершується елімінація перерізу на цьому дизайні? |
| `OrthogonalityVerdict` | чи є дизайн ортогональним до свого дуального? |
| `AuditVerdict` | чи дотримується дизайн інваріанта аудиту? |

Шар людики використовується стратегією верифікації `coherent`
([поступова верифікація](../verification/gradual-verification.md))
для розпізнавання двонаправлених α/ε-ігор.

## 5. Калібрувальна канонізація — свідок коодиниці {#5-gauge-canonicalisation-the-counit-witness}

Канонізація замінює кожну серію послідовних кроків `EpsilonObserve`
одним спостереженням і зберігає порядок інших примітивів.
Порожнє втілення стає тотожністю нульового рангу для своєї вихідної
артикуляції. Непорожнє втілення зберігає свій ранг і артикуляцію.

`gauge_equivalent` порівнює ранги активації та впорядковані послідовності
примітивів двох канонічних форм. Читайте ранг через `activation_rank()`,
довжину через `step_count()`, а окремий примітив через `step(index)`.
Індекси починаються з нуля. Індекс поза межами послідовності повертає `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Ворота аудиту `verum audit --round-trip` обходять цикл α ⊣ ε кожної теореми
та звітують про належність до калібрувально-канонічного класу еквівалентності.

## 6. ConsistencyReport + CoherenceMonitor {#6-consistencyreport-coherencemonitor}

Ще два типи даних формують *інтерфейс аудиту* DC-сторони:

```verum
// Обидва обмежені ОДНИМ epsilon та підраховують, а не збирають.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // перше узгоджене втілення
    consistent:     Int,
    divergent:      Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
```

Жоден із типів не агрегує дані за кількома примітивами: звіт стосується одного
ε, названого у власному полі `epsilon`, а лічильники мають тип `Int`, а не
є списками підсумків за примітивами чи фреймворками. Списку `gauge_violations`
немає — розбіжність збільшує `divergent_count`, а збережене втілення є
полем `representative`, першим узгодженим втіленням, за яким оцінювалися решта.

## 7. Перехресні посилання {#7-cross-references}

- [Верифікація → actic-dual](../verification/actic-dual.md) —
  теорема дуальності.
- [Верифікація → gradual-verification](../verification/gradual-verification.md)
  — стратегії `coherent_static` / `coherent_runtime` / `coherent`,
  які використовують `core.action`.
- [Інструментарій → CLI](../tooling/cli.md#audit-subcommands) —
  ворота аудиту `--epsilon` і `--coherent`.
- [Верифікація → coherence](../verification/coherence.md) —
  шар операційної узгодженості.
- [Стандартна бібліотека → math](./math.md) — AC-бічний супутник
  (*об'єкти*, на які спрямовані втілення).
