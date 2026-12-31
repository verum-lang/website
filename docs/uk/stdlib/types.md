---
sidebar_position: 46
title: "core.types — розширені примітиви системи типів"
description: "Поліморфні роди, кількісна теорія типів (QTT) та дворівнева теорія типів (2LTT) — дослідницький словник, на якому будуються шар верифікації та бібліотеки вищих родів."
status: partial
status_detail: "core-tests/types/poly_kinds є завершеним в інтерпретаторі; core-tests/types/qtt і core-tests/types/two_level мають часткове покриття в інтерпретаторі над поверхнями даних QTT і 2LTT; нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/uk/docs/stdlib/types"
---

# `core.types` — розширені примітиви системи типів {#core-types-advanced-type-system-primitives}

Цей модуль — користувацька поверхня розширеного апарату системи типів
компілятора. Він відкриває три ортогональні словники:

| Підмодуль | Теорія | Основне посилання |
|---|---|---|
| `core.types.poly_kinds` | Поліморфні роди + уніфікація родів | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Кількісна теорія типів (ресурсоорієнтована) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Дворівнева теорія типів (розділення фаз) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` також реекспортує добірні ключові типи й функції з усіх трьох
підмодулів на верхньому рівні (тож `mount core.types.{Kind, Quantity, Layer};`
працює безпосередньо) разом із короткими псевдонімами примітивів, що їх
вводить компілятор (`U8`, `I32`, `F64`, …).

Більшість прикладного коду ніколи не торкається цих модулів — це
словник, яким користуються розширення формальної верифікації,
ресурсоорієнтовані бібліотеки та автори макросів стадійного обчислення. Усі
інші залишаються на один рівень вище в `core.base.*`, де `Maybe`, `Result`,
`List`, `Iterator`, `Heap` і `Shared` уже надають ергономічний інтерфейс.

## Вибір підмодуля теорії типів {#choosing-a-type-theory-submodule}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Виведення протоколів вищих родів та уніфікація родів (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Кратність ресурсів на етапі компіляції, перевірки на лінійні витоки та аліасинг | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Розділення фаз між кубічними/HoTT фібрантними типами та строгими стадіями UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Повсякденні прикладні структури даних і володіння | [`core.base`](/uk/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Перевірені ядром сертифікати доведень і конструкції кубічної HoTT | [`core.proof`](/uk/docs/stdlib/proof), [`core.math`](/uk/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Швидкий старт {#quick-start}

Перевіряйте правила кратності ресурсів безпосередньо за допомогою `core.types.qtt`:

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

## Зв’язок із компілятором {#relationship-to-the-compiler}

Кожен підмодуль у `core.types.*` є **відображенням рівня вихідного коду**
відповідного модуля компілятора у `verum_types`, підтримуваним із паралельним
API, щоб користувацькі інструменти (бібліотеки макросів, типізовані DSL,
інфраструктура доведень) могли міркувати в точно тих самих алгебрах, яких
вимагає компілятор:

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

## `core.types.poly_kinds` — поліморфні роди {#core-types-polykinds-polymorphic-kinds}

Гіндлі — Мілнер на рівні родів: змінні родів, три конструктори родів
(`Type`, `Constraint`, `→`) та уніфікація родів першого порядку за Робінсоном
із перевіркою входження (occurs-check). Відображає `verum_types::poly_kinds`,
який виводить роди для оголошених користувачем узагальнених типів, протоколів
і параметрів вищих родів.

### Поверхня API {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // рід обмеження протоколу
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, квантифіковна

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

`Kind` реалізує `Clone`, `PartialEq`, `Eq`, `Display` і `Debug`.
`KindError` реалізує `PartialEq`, `Eq`, `Display` і `Debug`.

### Уніфікація {#unification}

У цьому модулі постачається повний уніфікатор першого порядку в стилі Робінсона,
що повертає `Result<KindSubst, KindError>` — `Result.Ok(subst)` із
найзагальнішою підстановкою, яка робить `a ≡ b`, або структуровану помилку
`KindError` (`Mismatch` чи `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Перевірка входження (occurs-check) виключає цикли на кшталт `α ~ * → α`, які інакше
розгорталися б у нескінченний рід. `kind_apply` обходить рід,
підставляючи кожну `KVar`, присутню в `s` (ідемпотентно, щойно підстановка
перебуває в нормальній формі), а `kind_compose(s1, s2)` обчислює `s2 ∘ s1`
(спершу застосувати `s1`, потім `s2`).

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

### Допоміжні функції зручності {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — кожен листок є `KType` / `KConstraint`; жодної `KVar`
  ніде немає. Продуктова форма після завершення виведення.
- `kind_arity` — кількість рівнів `KArrow` на правому хребті.
  `Type` має арність 0; `Type → Type → Type` має арність 2.
- `apply_args` — ланцюгова уніфікація списку родів аргументів уздовж
  хребта стрілок із поверненням `Result.Ok(KindApplication { result, bindings })`
  або `Result.Err(KindError.OverApplication { .. })` / помилки уніфікації.
- `free_vars` — збирає дедупліковану множину `Set<Text>` усіх вільних імен
  `KVar` у `k`.

### Типові споживачі {#typical-consumers}

- **Протоколи вищих родів**: `type Functor is protocol { type F<_>; … };` —
  параметр типу `F<_>` виводиться з родом `* → *`.
- **Ієрархії протоколів** над конструкторами типів: наприклад, `Monad<M<_>>`,
  що розширює `Applicative<M<_>>`, вимагає обидва `M` з родом `* → *`.
- **Гетерогенні контейнери**: `HList` / `HMap` кодують свій
  список родів елементів на рівні родів та уніфікують роди кожного елемента проти
  `* → *`, коли контейнер відображає свої елементи.

## `core.types.qtt` — кількісна теорія типів {#core-types-qtt-quantitative-type-theory}

Кожне зв’язування несе *кількість* (quantity) — елемент півкільця ресурсів
`{0, 1, ω}`, розширеного обмеженими афінними лічильниками `AtMost { n }`
(стертий / лінійний / необмежений / щонайбільше `n`). Система типів
забезпечує ці лічильники під час компіляції, запобігаючи *витокам ресурсів*
(лінійне зв’язування використано нуль разів) та *порушенням аліасингу* (лінійне
зв’язування використано двічі).

### Поверхня API {#surface-1}

```verum
public type Quantity is
    | Zero                            // стертий (лише під час компіляції)
    | One                             // рівно один раз під час виконання
    | Many                            // необмежене повторне використання
    | AtMost { public n: Int{>= 0} }; // афінний (щонайбільше n використань)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Послідовна композиція (сума використань уздовж послідовності `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Мультиплікативна композиція (масштабування під λ-зв'язувачами).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Порядок підкількостей: Zero ≤ One ≤ AtMost(n) ≤ Many (для n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Алгебра:

| Операція | Нейтральний елемент | Поглинальний елемент | Примітка |
|---|---|---|---|
| `add_quantity` | `Zero` | `Many` | послідовний потік `let` (насичується на `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | масштабування під λ (`Many × Zero == Zero`) |
| `is_sub` | рефлексивна, антисиметрична, транзитивна | — | керує приведенням кількостей |

`normalize_quantity` згортає `AtMost { n: 0 }` до `Zero`, а `AtMost { n: m }`
для `m > QTT_SATURATION` — до `Many`, водночас зберігаючи відмінність між
`AtMost { n: 1 }` та `One` (оскільки `AtMost { n: 1 }` допускає нуль використань,
тоді як `One` вимагає рівно одне).

`add_quantity` — це послідовна композиція: коли зв’язування проходить крізь два
послідовні кроки, спостережуване використання підсумовується. `mul_quantity`
масштабує під зв’язувачем: якщо параметр використовується `outer` разів у тілі,
а зв’язане значення несе кількість `inner`, його ефективне використання на
кожне місце виклику становить `outer × inner`. Обидві операції насичуються до
`Many` на порозі `QTT_SATURATION` (`1 << 30`), тож уточнення `Int{>= 0}` на
`AtMost.n` ніколи не переповнюється.

### Відстеження використань {#usage-tracking}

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

`Quantity`, `UsageCount`, `TrackedBinding` і `QttViolation` реалізують
`PartialEq`, `Eq`, `Clone`, `Display` і `Debug` (`UsageCount` також реалізує
`Copy`). `UsageMap` навмисно не реалізує `Eq` і `Display`, оскільки ітерація
по записах мапи не має канонічного порядку — інспектуйте лічильники через
`usage_of`.

- `merge_sequential` поточково підсумовує лічильники використань уздовж
  послідовних інструкцій (`stmt1; stmt2`).
- `merge_branches_max` бере поточковий максимум уздовж альтернативних гілок
  потоку керування (`if`/`else`, гілки `match`).
- `check_binding` перевіряє одне зв’язування відносно спостереженої кількості;
  `check_usage` перевіряє `List<TrackedBinding>` цілої області видимості відносно
  `UsageMap`, повертаючи кожне порушення в порядку оголошення.

`check_binding` спершу нормалізує оголошену кількість, а потім застосовує:

| оголошено | спостережено | вердикт |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — стерте зв’язування потрапило в час виконання |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | будь-що | `None` |

`One` при `observed != 1` породжує два окремі порушення: нуль використань дає
`UnderUse`, а два чи більше — `OverUse` (яке несе спостережену кількість).

### Типові споживачі {#typical-consumers-1}

- **Файлові дескриптори, сокети, канали** — лінійні зв’язування запобігають
  використанню після закриття, подвійному закриттю та витоку без закриття.
- **Одноразові канали** (`oneshot.Sender`) — операція `send`
  споживає відправника з кількістю `One`.
- **Токени можливостей** — секрети, авторизація в межах сесії,
  криптографічні одноразові числа (nonce); кількість `Zero` робить токени,
  призначені лише для доведення, придатними для стирання після верифікації.

Дивіться [`language/linearity`](/uk/docs/language/linearity) щодо поверхневого
синтаксису, який будується на QTT (модифікатори типів `affine` і `linear`).

## `core.types.two_level` — розділення фаз у 2LTT {#core-types-twolevel-2ltt-phase-separation}

Воєводський та група Анненкова — Капріотті — Крауса — Саттлера стратифікують
універсуми на два шари:

- **Фібрантний (Fibrant)** — підтримує HoTT / кубічну теорію типів; UIP *не*
  виконується; шляхи є першокласними об’єктами.
- **Строгий (Strict)** — задовольняє принцип єдиності доведень тотожності (UIP);
  рівність є розв’язною; обчислення шляхів відсутнє.

Поверхня стандартної бібліотеки відображає `verum_types::two_level`, щоб
інструментарій міг моделювати шари універсумів і забезпечувати правило
одностороннього приведення.

### Поверхня API {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / кубічний — UIP не виконується
    | Strict;                         // UIP виконується — розв'язна рівність

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // зараження строгістю
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // згортка з нейтральним Fibrant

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

`Layer`, `StratifiedUniverse` і `LayerVerdict` реалізують `PartialEq`, `Eq`,
`Clone`, `Display` і `Debug`. `Layer` також реалізує `Copy` і `Ord`
(`Layer.Fibrant < Layer.Strict`, узгоджено з `layer_flows_to`).

### Два інваріанти {#the-two-invariants}

1. **Потік шарів** — `Fibrant ≼ Strict`. Фібрантний універсум приводиться
   *у* строгий універсум того самого рівня, але не навпаки.
   `universe_coerces_to` забезпечує це вимогою рівності рівнів
   (на межі шарів рівень не змінюється).
2. **Зараження строгістю** — якщо будь-яка компонента суми/добутку/Σ
   несе шар `Strict`, усе ціле несе `Strict`. `layer_mix`
   є комутативною й обчислює точну верхню межу у ґратці
   `Strict > Fibrant`; `layer_mix_all` згортає список шарів із нейтральним
   елементом `Layer.Fibrant`.

### Шлюз коректності {#soundness-gate}

`check_layer_flow(actual, expected)` повертає `LayerVerdict.LayerOk`
лише тоді, коли фактичний універсум може законно з’являтися там, де вимагається
`expected`. Обидва режими відмови виявляються окремо, щоб діагностика
розрізняла «неправильний рівень універсуму» (`LevelMismatch`) та «спробу
використати строгий тип там, де вимагався фібрантний» (`StrictInFibrant`).

### Типові споживачі {#typical-consumers-2}

- **Типи-уточнення** — предикати уточнень обчислюються у шарі `Strict`
  (індексна арифметика завершується й дотримується UIP). Фібрантні значення
  можна приводити в контексти `Strict` того самого рівня через
  `universe_coerces_to`, тоді як `check_layer_flow` утримує строго-специфічні
  рівності від просочування назад у фібрантні обчислення шляхів.
- **Кубічна стандартна бібліотека HoTT** (`core.math.hott`, `core.math.cubical`) —
  типи шляхів, `transport`, `hcomp` і `Glue` живуть у `Fibrant`; змішування
  типу `Strict` у фібрантне означення перехоплюється як `StrictInFibrant`.
- **Фази метапрограмування** — стадійні `@meta`-редукції працюють у `Strict`
  (розв’язна рівність часу компіляції), чітко відокремлено від фібрантного
  коду часу виконання або шляхово-поліморфного коду.

## Як ці три взаємодіють {#how-these-three-interact}

Ці три словники навмисно ортогональні:

| | Рід (Kind) | Кількість (Quantity) | Шар (Layer) |
|-|------------|----------------------|-------------|
| Що параметризує | Конструктори типів | Зв’язування | Універсуми |
| Приклади | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Коли перевіряється | Виведення типів | Обхід використань | Перевірка потоку універсумів |

Зв’язування може одночасно нести всі три анотації. Наприклад,
лінійний файловий дескриптор, що використовується у функції з типами-уточненнями
всередині фібрантного універсуму, має:

- Рід `*` (тип є звичайним типом рівня значень).
- Кількість `One` (дескриптор використовується рівно один раз — запис, потім закриття).
- Шар `Fibrant` (універсум охопної функції бере участь у
  гомотопічній структурі модуля).

Усі три перевірки є незалежними та комутують — компілятор запускає
спочатку виведення родів (воно визначає, чи коректно сформовані типи),
потім QTT-аналіз використань, а потім потік шарів. Помилка на
будь-якій фазі повідомляється як окрема діагностика.

## Коли звертатися сюди {#when-to-reach-here}

Майже ніколи з прикладного коду. Бібліотеки, яким потрібні:

- **Диспетчеризація протоколів вищих родів над родами, відмінними від `Type`** —
  наприклад, узагальнений `Traversable`, абстрагований над родом контейнера.
- **Відстеження лінійних ресурсів поза межами `affine`-типів** — наприклад,
  протокол із сесійними типами, де на кожен стан має бути надіслано рівно
  одне повідомлення.
- **Стадійні обчислення**, де значення часу компіляції мають інші шари
  універсумів, ніж фібрантні типи — наприклад, скомпільований регулярний вираз,
  подання часу компіляції якого живе у `Strict`, а інтерфейс часу виконання
  відокремлений потоком шарів.

…підключають ці модулі. Усі інші залишаються на один рівень вище в
`core.base.*`.

## Див. також {#see-also}

- [`language/dependent-types`](/uk/docs/language/dependent-types) — як
  Σ, Π та типи шляхів компонуються з цими примітивами.
- [`language/linearity`](/uk/docs/language/linearity) — поверхневий
  синтаксис, що споживає `core.types.qtt`.
- [`verification/cubical-hott`](/uk/docs/verification/cubical-hott) —
  DSL доведень у фібрантному шарі.
- [`language/meta/overview`](/uk/docs/language/meta/overview) —
  стадійне / дворівневе метапрограмування.
