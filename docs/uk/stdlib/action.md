---
sidebar_position: 25
title: "core.action — DC-бічні втілення Diakrisis"
description: "Залежнісно-орієнтована (DC) половина AC/OC-дуальності: ε-примітиви, артикуляції, втілення, калібрувальна канонізація, монади Клейслі, обмежена людика та моніторинг когерентності."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх 9 підмодулів core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy та сім наборів монад: candidates, exception, nondeterm, probability, pure, quantum, writer); gauge і verify також мають підтвердження в нативному LLVM. monads/io та monads/reader_state залишаються заблокованими через обмеження ефектів для вказівників на функції."
slug: "/uk/docs/stdlib/action"
locale: "uk"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — DC-бічні втілення Diakrisis {#core-action-the-dc-side-diakrisis-enactments}

`core.action` — це **залежнісно-орієнтована (DC)** половина AC/OC-дуальності
Verum. Там, де [`core.math`](./math.md) визначає *об’єкти* — артикуляції,
теореми та математичні структури, — `core.action` визначає *дії*:
операційний запис того, які ε-примітиви було втілено, як втілення
компонуються та канонізуються з точністю до калібрування, як сімейства
монад Клейслі класифікують конкурентну когерентність і як обмежені
взаємодії людики розв’язують ортогональність.

- **Рівень:** Рівень 3 (`runtime`) у `core/rings.toml`.
- **Шлях монтування:** `core.action` (підмодулі `primitives`,
  `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`,
  `ludics_lazy` та `monads`).
- **Коли обирати `core.action` замість альтернатив:** використовуйте
  `core.action` для операційних записів втілення, калібрувальної
  еквівалентності, аудитів ε-примітивів, моделей законів монад Клейслі та
  усунення перерізів людики. Для впровадження залежностей у застосунках
  використовуйте [`core.context`](./context.md); для повсякденних
  контейнерів і обробки помилок — `List`, `Maybe` та `Result` із
  [`core.base`](./base.md).

Обидві половини AC/OC-дуальності пов’язані теоремою Diakrisis 108.T
(AC/OC-дуальність Моріти): кожна `Articulation` α має канонічне
синтаксичне самовтілення `epsilon(α)`, а кожне `Enactment` несе єдину
`Articulation`, що відновлюється через `alpha_of(e)`. Тотожність одиниці
`α ⊣ ε` виконується безпосередньо, а тотожність коодиниці засвідчується з
точністю до калібрувальної канонізації через `core.action.gauge`.

Концептуальне підґрунтя див. у
[Verification → actic-dual](../verification/actic-dual.md).

## Вибір підмодуля `core.action` {#choosing-an-action-submodule}

| Мета | Почніть із | Ключові типи та точки входу |
|---|---|---|
| Запис ε-примітивів, композиція втілень і перевірка калібрувальної когерентності | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Класифікація комутативності ефектів і законів монад Клейслі | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, конкретні моделі `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Перевірка ортогональності й усунення перерізів в обмеженій людиці Жирара | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Повсякденне DI у застосунках або обробка помилок (не записи Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Огляд модулів {#module-overview}

| Підмодуль | Роль |
| --- | --- |
| `core.action.primitives` | Вісім ε-примітивів (`Primitive`), канонічні текстові теги та шість предикатів класифікації |
| `core.action.articulation` | Записи `Articulation`, сирі конструктори Actic, структурна рівність і форматування |
| `core.action.enactments` | Композиція `Enactment` (`compose`, `enact_then`, `enact_par`), модальність активації, автопоез та оператори спряження `α ⊣ ε` |
| `core.action.gauge` | Калібрувальна канонізація (`canonicalise`), перевірка еквівалентності (`gauge_equivalent`) і предикати ідемпотентності |
| `core.action.verify` | Вердикти аудиту (`AuditVerdict`), пакетна перевірка `gauge_consistency` та потоковий `CoherenceMonitor` |
| `core.action.effects` | Протоколи монад Клейслі (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` і теореми комутативності |
| `core.action.ludics` | Протоколи людики Жирара (`Locus`, `Design`, `Dessein`), шлюзи обмеженого усунення перерізів і теореми ортогональності |
| `core.action.ludics_lazy` | Коіндуктивний `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` і тризначний `OrthogonalityVerdict` |
| `core.action.monads` | Конкретні сильні монади (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) із моделями законів першого порядку |

## Швидкий старт {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Засвідчити цикл спряження α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Скомпонувати примітивні втілення й канонізувати послідовні спостереження
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Відстежувати калібрувальну когерентність уздовж потоку втілень
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Примітиви та артикуляції {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC-сторона розпізнає вісім ε-примітивів — сім канонічних актичних
примітивів Diakrisis плюс `EpsilonClassify` для задач онтологічної
класифікації (перевірки поглинання, належності екземплярів і обходу
таксономій). Кожен варіант має префікс `Epsilon` і повинен оброблятися у
вичерпному `match`:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` реалізує `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(виводить канонічний ε-тег із `primitive_as_text`) і `Debug` (виводить ім’я
варіанта).

| Варіант | `primitive_as_text` | Предикат(и) класифікації, що повертають `true` | Роль |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Артикулювати математичне твердження |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Виконати обчислення |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Зафіксувати спостереження |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Побудувати доведення |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Виконати алгоритмічне рішення |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Відобразити між поданнями |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Побудувати явного свідка |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Класифікувати в межах онтології чи таксономії |

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Канонічний Unicode ε-тег (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` лише для `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` для `EpsilonConstruct`, `EpsilonMath` і `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` лише для `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` лише для `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` лише для `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` лише для `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Рівність через порівняння канонічних ε-тегів |

Шлюз аудиту CLI `verum audit --epsilon` перелічує кожен маркер
`@enact(epsilon = ...)`, згрупований за примітивом — DC-бічний відповідник
`--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` — це синтаксична проєкція часу виконання для аксіоми засади
або актичного примітива, яка поєднує назву засади, посилання (`citation`)
та родовід (`lineage`). Вона реалізує `Clone`, `PartialEq`, `Eq`, `Hash`,
`Display` (виводить `"<framework>:<lineage>"`) і `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Побудувати артикуляцію безпосередньо |
| `raw_actic_articulation` | `fn() -> Articulation` | Нейтральна актична артикуляція (`framework: "actic.raw"`, `lineage: "actic.raw"`) для голих втілень |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Сира актична артикуляція, чий `lineage` дорівнює `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Пополева структурна рівність за `framework`, `citation` і `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Виводить `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` тоді й лише тоді, коли `a.framework == "actic.raw"` |

## 2. Втілення та спряження α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` визначає `Enactment`, його оператори композиції та
активації, автопоетичне замикання та свідків спряження `α ⊣ ε`. `Enactment`
реалізує `Clone`, `PartialEq`, `Eq`, `Display` і `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Методи на `Enactment` {#methods-on-enactment}

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Кількість зафіксованих примітивів у `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Отримувач примітива за індексом із нуля; повертає `Maybe.None` поза межами |
| `activation_rank` | `fn(&self) -> Int` | Поточний ранг активації |

### Конструктори, композиція, активація та спряження {#constructors-composition-activation-and-adjunction}

| Елемент | Сигнатура | Семантика |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Одноетапне втілення рангу `0` з `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Порожнє втілення (`name: "id_ε"`, ранг `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Послідовна композиція (`"a ∘ b"`): конкатенує `steps`, бере `max` від `activation_rank` і розв’язує `articulation` за правилом поглинання нижче |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Псевдонім у написанні Diakrisis для `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Паралельна композиція (`"a ∥ b"`): наразі делегує кроки, ранг і артикуляцію до `compose`, зберігаючи паралельний семантичний намір у `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Збільшує `activation_rank` на `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Псевдонім для `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Додає `k` до `activation_rank`; повертає `e.clone()` без змін, коли `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Псевдонім для `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Мінімальний `activation_rank`, потрібний для автопоетичного замикання |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` тоді й лише тоді, коли `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Повертає калібрувальну нормальну форму `e`, коли виконується `is_autopoietic(e)`; інакше повертає `e` без змін |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Синтаксичне самовтілення `ε(α)` із порожніми `steps`, рангом `0` і `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Лівий спряжений оператор, що повертає `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Свідок одиниці/коодиниці: `true` тоді й лише тоді, коли `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Перевіряє `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Перевіряє, що `e` збігається з `epsilon(alpha_of(e))` за `activation_rank` і `articulation` |

**Поглинання артикуляцій у `compose` та `enact_par`:** якщо будь-який
операнд несе сиру актичну артикуляцію (`is_raw_actic`), перемагає
артикульований операнд. Якщо обидва операнди несуть рівні несирі
артикуляції, ця артикуляція зберігається. Якщо обидва несуть різні несирі
артикуляції, скомпоноване втілення скидається до `raw_actic_articulation()`,
сигналізуючи про невідповідність між артикуляціями.

## 3. Каталог монад Клейслі (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Монади Клейслі проти обчислювальних властивостей"}
Verum **не має** алгебричних ефектів; компілятор відстежує побічні ефекти
під час компіляції через **обчислювальні властивості** (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`). `core.action.effects` — це категорійний каталог
монад Клейслі з теореми Diakrisis 17.T1 та наслідку 17.C2, що класифікує
сімейства монад за тензорною комутативністю й ε-координатою для міркувань
`@verify(coherent)`.
:::

### Протоколи монад {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Типи та функції класифікатора часу виконання {#runtime-classifier-types-and-functions}

`EffectKind` перелічує вісім стандартних сімейств монад і реалізує
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` та `Debug`. `EffectEpsilon`
класифікує їхній структурний розряд ε-координати Diakrisis (`EpsZero`,
`EpsOmega` або `EpsOmegaPlusOne`).

| Варіант `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` для п’яти комутативних сімейств; `false` для `StateEffect`, `ExceptionEffect` та `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Структурний розряд ε-координати |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Рядкове подання Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Канонічна назва з великої літери для аудиту та виводу JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` тоді й лише тоді, коли і `k1`, і `k2` комутативні |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` тоді й лише тоді, коли кожен елемент задовольняє `is_commutative_effect` (порожній список повертає `true`) |

### Доведені теореми класифікації {#proved-classification-theorems}

Усі твердження класифікації для окремих сімейств і наслідок про попарну
конкурентну когерентність доведено структурно (`proof by auto`) відносно
`is_commutative_effect` і `effect_epsilon` та позначено
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: комутативна, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: комутативна, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: комутативна, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: комутативна, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: комутативна, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: некомутативна, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: некомутативна, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: некомутативна, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (симетричне `parallel_pair_coherent` для будь-якої комутативної пари)

## 4. Конкретні сильні монади (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` постачає конкретні типи даних, автономні комбінатори
Клейслі та розв’язні моделі законів першого порядку з доведеними теоремами
законів монад (`proof by auto`) для кожного сімейства монад у каталозі,
а також `Quantum<A>`.

### Довідник конкретних монад {#concrete-monad-reference}

| Підмодуль | Тип і подання | Комутативна / ν | Автономні комбінатори | Модель законів першого порядку та доведені теореми |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Так / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Так / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Коли `W` комутує / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Ні / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Так / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Цілочисельна алгебра базисних пунктів (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Лише до вимірювання / `ω` або `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Ні / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Так (мультимножина) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Модель потужності (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Ні / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Приклад: протягування стану за допомогою `State<S, A>` {#example-threading-state-with-state}

`state_run` повертає обчислене значення, а за ним кінцевий стан. У цьому
прикладі `state_modify` збільшує вхідне значення, а `state_bind` передає
оновлений стан до `state_get`. Виклик `value_and_state(18)` повертає
`(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Семантика позичання, клонування та впорядкування {#borrowing-cloning-and-ordering-semantics}

- `state_get` дублює вхідне значення через його реалізацію `Clone`. Клон
  може нести спільне посилання, яке вже зберігається в цьому значенні.
  Повернення посилання на вбудоване поле стану пережило б виклик і
  відхиляється. Якщо те саме локальне обчислення передати до `state_run`
  двічі, другий виклик може повідомити про можливий запис; для копійованого
  обчислення зв’яжіть його другу копію перед першим викликом.
- `nondeterm_map(m, f)` викликає `f` один раз на кожного кандидата й
  зберігає їхній порядок. `nondeterm_bind(m, f)` конкатенує альтернативи,
  повернуті кожним викликом, у тому самому порядку, а порожні альтернативи
  не додають значень. Обидві функції виводять тип викликаного об’єкта з
  іменованої функції або замикання. Посилання, повернуте зі входу чи
  захоплення, має пережити результат, у якому воно зберігається.
- `nondeterm_strength` і `prob_strength` позичають свій спільний вхід
  (`&A`) і викликають його реалізацію `Clone` для кожної альтернативи,
  зберігаючи порядок кандидатів і ймовірнісні ваги. Якщо клон позичає зі
  свого джерела, тримайте джерело живим під час використання результату.
- `prob_bind` перемножує кожну зовнішню вагу на вагу відповідного
  внутрішнього результату без злиття дублікатів значень. `prob_bernoulli(p)`
  обмежує `p` діапазоном `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` передає попередній вивід першим аргументом
  до `combine`, а вивід зворотного виклику — другим.

## 5. Людика та обмежене ліниве усунення перерізів {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` надає двочастинний шар **людики** (семантика доведень на
основі взаємодій Жирара), який споживає стратегія верифікації `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Поверхня протоколів (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Елемент | Сигнатура / Вид | Семантика |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Перевіряє додатний бюджет і полярність локуса в дизайні |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Кон’юнкція шлюзів усунення перерізів обох дизайнів |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Застосовує `cut_elim_admits_normal_form_at` до обох дизайнів |
| `cut_elim_normal_form_exists` | Доведена `theorem` | Додатний бюджет із `steps_used <= depth_budget` допускає редукцію |
| `cut_elim_commutes_with_composition` | Доведена `theorem` | Додатні бюджети компонуються адитивно, залишаючись допустимими |
| `orthogonal_iff_cut_succeeds` | Доведена `theorem` | Додатні лівий і правий бюджети імплікують `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | Доведена `theorem` | Дуальність полярності інволютивна |
| `ludics_lazy_evaluation_required` | Доведена `theorem` | Лінивий режим `cofix` виключає енергійне обчислення |

### Обмежене ліниве усунення перерізів (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Оскільки дизайни людики можуть розгалужуватися нескінченно,
`core.action.ludics_lazy` подає стратегії ліниво через траси спостережень і
свідки продуктивності з `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` реалізує `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) і
`Debug`. `OrthogonalityVerdict` реалізує `Clone`, `Copy`, `PartialEq`, `Eq`,
`Display` (`"orthogonal"`, `"non-orthogonal"`, `"depth-bound-reached"`) і
`Debug`.

| Елемент | Сигнатура | Семантика |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Побудувати лінивий дизайн людики |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Перевіряє захищеність `corec_calls` через `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Типова обмежена глибина редукції |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Усунення перерізів зі шлюзом продуктивності: негайно повертає `DepthExceeded`, якщо будь-який дизайн непродуктивний; інакше запускає `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Відображає `Normalised` на `Orthogonal`, `NotBisimilar` на `NonOrthogonal` і `DepthExceeded` на `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` для `Orthogonal` і `NonOrthogonal`; `false` для `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` лише для `DepthBoundReached` |

Доведені теореми (`proof by auto`) у `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
та `productivity_gate_necessary`.

## 6. Калібрувальна канонізація (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Канонізація замінює кожну послідовність суміжних кроків `EpsilonObserve`
одним спостереженням і зберігає порядок усіх інших примітивів. Порожнє
втілення стає тотожністю нульового рангу (`name: "id_ε"`) для своєї
вихідної артикуляції; непорожнє втілення зберігає свій ранг активації та
артикуляцію з `name: "ε_canonical"`.

`gauge_equivalent` порівнює ранги активації та впорядковані послідовності
примітивів двох канонічних форм. Зчитуйте ранг через `activation_rank()`,
довжину — через `step_count()`, а окремий примітив — через `step(index)`
(індекс із нуля; вихід за межі повертає `Maybe.None`).

| Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Звести `e` до його калібрувальної нормальної форми |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` тоді й лише тоді, коли `canonicalise(a)` і `canonicalise(b)` мають однаковий ранг і послідовність примітивів |
| `canonical_size` | `fn(e: Enactment) -> Int` | Кількість кроків у `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` тоді й лише тоді, коли `e` вже дорівнює своїй канонічній формі за рангом і послідовністю кроків |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Перевірка часу виконання того, що `canonicalise(canonicalise(e))` збігається з `canonicalise(e)` |

Шлюз аудиту `verum audit --round-trip` обходить повний цикл `α ⊣ ε`
кожної теореми і звітує про належність до класів калібрувально-канонічної
еквівалентності.

## 7. Вердикти аудиту та моніторинг когерентності (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` надає перевірку ε одного втілення, пакетні звіти про
калібрувальну узгодженість і потоковий `CoherenceMonitor`.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Виводить `"consistent"`, `"too-weak"`, `"too-strong"` або `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Канонізує `observed` і валідує проти `declared` (див. правила нижче) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Порівнює кожен запис у `observed` з канонізованим першим записом через `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Делегує до `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Створює порожній монітор із `representative: Maybe.None` та нульовими лічильниками |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Перше спостереження задає `representative` і повертає `true`; наступні спостереження збільшують `consistent` (`true`) або `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Робить знімок монітора у `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` тоді й лише тоді, коли `m.divergent == 0` (вакуумно `true`, коли порожній) |

**Правила, які перевіряє `verify_epsilon`:**

- `Primitive.EpsilonObserve`: повертає `AuditVerdict.TooWeak`, якщо будь-який
  крок у канонізованому втіленні є неспостережним; інакше `Consistent`.
- `Primitive.EpsilonProve`: повертає `AuditVerdict.TooStrong`, якщо жоден
  крок не задовольняє `is_proof_producing`; інакше `Consistent`.
- `Primitive.EpsilonConstruct`: повертає `AuditVerdict.TooStrong`, якщо
  канонізоване втілення непорожнє і не містить жодного кроку, що задовольняє
  `is_constructive`; інакше `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` та
  `EpsilonClassify`: повертають `AuditVerdict.Consistent`.

Ані `ConsistencyReport`, ані `CoherenceMonitor` не агрегують по кількох
примітивах: кожен обмежений одним `epsilon`, підраховує узгоджені та
розбіжні втілення як поля `Int` і зберігає лише перше канонізоване
втілення як `representative`.

:::tip{title="Уникнення колізій імен із verdict_as_text"}
`core.theory_interop.coord` також визначає публічну функцію з іменем
`verdict_as_text` для `TranslationVerdict`. Імпортуючи обидва модулі в
одному файлі, уточнюйте виклик (`core.action.verify.verdict_as_text`) або
імпортуйте лише потрібний варіант.
:::

## Поточні обмеження {#current-limitations}

- **Структурна паралельна композиція:** `enact_par` наразі об’єднує кроки
  та ранг активації так само, як і `compose`; окреме перемішування або
  калібрувальна канонізація числення процесів ще не реалізовані.
- **Конкретні носії монад:** `Quantum<A>` наразі обгортає непрозорий
  `state_tag: Text` і носій значення `A` замість комплексних векторів
  амплітуд гільбертового простору, гейтів чи примітивів фізичного
  вимірювання. `Probability<A>` моделює лише скінченний дискретний носій
  (без неперервних розподілів; для густин відносно опорної міри див.
  `core.math.giry`).
- **Моделі законів монад першого порядку:** доведені теореми законів монад
  у `core.action.monads.*` розвантажуються над розв’язними моделями-носіями
  першого порядку (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, маси в
  базисних пунктах, `QuantumState`, `ExcModel`, лічильники кандидатів,
  `IoTraceModel`), а не над екстенсіональною рівністю функцій вищих
  порядків.
- **Обмежена людика:** усунення перерізів і ортогональність у
  `core.action.ludics_lazy` працюють на трасах спостережень скінченної
  глибини, обмежених параметром `depth_bound`. `DepthExceeded` /
  `DepthBoundReached` повертається тоді, коли будь-який із дизайнів не
  проходить шлюз продуктивності (`!lazy_design_is_productive(...)`);
  продуктивні траси, які узгоджуються аж до `depth_bound`, повертають
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Статус {#status}

| Підмодуль | Статус | Набір відповідності |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` та `writer` проходять в інтерпретаторі; `io` та `reader_state` залишаються неперевіреними) |

## Див. також {#see-also}

- [Verification → actic-dual](../verification/actic-dual.md) — теорема про AC/OC-дуальність.
- [Verification → gradual-verification](../verification/gradual-verification.md) — стратегії верифікації `coherent_static`, `coherent_runtime` та `coherent`.
- [Verification → coherence](../verification/coherence.md) — операційні гарантії когерентності.
- [Tooling → CLI](../tooling/cli.md#audit-subcommands) — шлюзи аудиту `--epsilon`, `--round-trip` та `--coherent`.
- [Stdlib → math](./math.md) — OC-бічний супутник, на об’єкти якого спрямовані втілення.
- [Stdlib → theory interop](./theory-interop.md) — двосторонній міст `oc_dc_bridge` та координати MSFS.
