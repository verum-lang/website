---
sidebar_position: 3
title: eval
description: Алгебра термів Call-by-Push-Value — основи для побічних ефектів і стратегій обчислення.
status: regression-only
locale: "uk"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/uk/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Алгебра термів для **Call-by-Push-Value** (CBPV) — об'єднувального
формалізму Леві, що розташовується між викликом за значенням і викликом
за назвою. Цей модуль є інтерфейсом рівня користувача для ядра CBPV-аналізу
у [`verum_types.cbpv`](/uk/docs/architecture/crate-map); крейт Rust виконує
редукцію, а цей модуль Verum надає синтаксичну алгебру.

Використовуйте цей модуль, щоб:

- Вивчати CBPV як числення.
- Перекладати між програмами CBV і CBN.
- Будувати проміжні подання (IR), яким потрібна принципова обробка
  відкладених (thunked) / примусових (forced) обчислень.
- Верифікувати властивості перекладів, що відстежують побічні ефекти.

## Чому CBPV? {#why-cbpv}

CBPV розділяє синтаксис на **значення** (values) та **обчислення** (computations):

- **Значення** є чистим, придатним до копіювання і видалення. Функції, змінні,
  числові літерали, відкладені обчислення (thunks) — усе це значення.
- **Обчислення** є потенційно ефектною дією. Його **необхідно**
  послідовно виконати, щоб отримати значення; його не можна довільно дублювати.

Такий поділ дає побічним ефектам і стратегії обчислення чітке місце.
І виклик за значенням, і виклик за назвою кодуються в CBPV:

- CBV = «кожен аргумент — це обчислення `return V`».
- CBN = «кожен аргумент — це значення `thunk (return V)`».

CBPV є оптимальним проміжним поданням, коли важливо одночасно контролювати
й лінивість, і строгість, саме тому компілятор Verum використовує його для
аналізу функцій `pure`, пониження стадійного метакоду та верифікації
розділення `Async` / `IO`.

## Структура модуля {#module-shape}

| Файл       | Що всередині                                                                      |
|------------|-----------------------------------------------------------------------------------|
| `cbpv.vr`  | `CbpvKind`, `CbpvTerm`, розумні конструктори, предикат роду, предикат канонічності |

## Роди термів {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

Кожен терм CBPV має рівно один рід. Знання роду терма дає компілятору
змогу відхиляти безглузді конструкції на кшталт прямого примусового виконання
обчислення або повернення відкладеного значення як значення.

## Терми {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` — посилання на змінну (**значення**).
- `Lam` — функціональна абстракція (**обчислення**). На відміну від звичайного
  λ-числення, лямбда є обчисленням, а не значенням, оскільки її застосування
  запускає тіло.
- `Thunk` — призупинене обчислення, що зберігається як значення.
- `Return` — підняття значення до тривіального обчислення.
- `SeqTo` — послідовне зв'язування: виконати виробника, зв'язати повернуте
  ним значення, продовжити з тілом.
- `Force` — запустити відкладене обчислення (thunk).
- `App` — застосувати обчислення-функцію до аргументу-значення.

## Розумні конструктори {#smart-constructors}

Віддавайте перевагу їм замість сирих конструкторів варіантів — вони
обгортають дочірні вузли у `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## Предикати {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Повертає синтаксичний рід `t`. Ніколи не зазнає невдачі — кожен коректно
побудований терм має єдиний рід.

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Терм є **канонічним**, якщо він перебуває в нормальній формі: `Var`, `Lam`,
`Thunk` або `Return(V)`, де `V` саме є канонічним. Канонічні терми — це
значення, які спостерігач може інспектувати без подальшої редукції.

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Правила редукції {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

Ці три правила є повними для чистого CBPV. Побічні ефекти розширюють їх —
реальна реалізація додає правила для `IO`, `State` та подібних конструкцій;
чиста алгебра вище — це те, над чим працює перевіряльник `pure` у Verum.

## Поверхня підстановки та редукції {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` **уникає захоплення змінних**: спускаючись під
  зв'язувач, який захопив би вільну змінну замінюваного терма,
  зв'язувач α-перейменовується на свіже ім'я.
- `cbpv_step` повертає терм назад в обох гілках
  (`Stepped` / `Normal`), тому ітерація не потребує `Clone` —
  ADT містить дочірні вузли `Heap<CbpvTerm>`, і володіння протягується
  крізь цикл.
- `cbpv_normalise(t, gas)` доводить малокроковий редуктор до
  нерухомої точки з жорстким бюджетом кроків. Повертає
  `(final_term, steps_used)`; `steps_used < gas` означає, що нормальної
  форми досягнуто, `steps_used == gas` означає, що бюджет
  вичерпано на нескінченній редукції (наприклад, `ω = thunk (force x)`).
- `cbpv_alpha_eq` порівнює два терми з точністю до узгодженого перейменування
  зв'язаних змінних через контексти перейменування з відстеженням глибини
  (підхід на кшталт індексів де Брейна).

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Розібраний приклад — кодування CBV проти CBN {#worked-example-cbv-vs-cbn-encoding}

Розглянемо вираз `(λx. x + x) (1 + 2)`.

### Кодування CBV (аргумент є `return V`) {#cbv-encoding-argument-is-a-return-v}

```verum
// Початково: (λx. x + x) (1 + 2)
// CBV:       (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* закодований 1 + 2 */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

Аргумент **обчислюється першим**, потім зв'язується, потім передається у
функцію.

### Кодування CBN (аргумент є `thunk (return V)`) {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN:    (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — використовує x двічі, перезапускає */
);

let program = cbpv_app(fn_, arg);
```

За CBN аргумент призупинений; кожне використання `x` у тілі функції
повторно примушує (force) thunk — робота `1 + 2` виконується двічі.

CBPV робить обидві форми синтаксично явними. Компілятор може обрати
будь-яке з кодувань — або аналіз може вирішити, яке швидше для конкретного виклику.

## Використання компілятором Verum {#use-by-the-verum-compiler}

Компілятор відображає конструкції рівня користувача в CBPV для верифікації:

- тіло `pure fn` → чисте обчислення CBPV.
- тіло `async fn` → обчислення CBPV із побічними ефектами `IO`/`Async`.
- `@const expr` → обчислення CBPV, що обчислюється під час компіляції.
- `yield` генератора `fn*` → `SeqTo` у CBPV зі зв'язувачем, який можна відновити.

Саме відображення не експонується як користувацький API — цей модуль є *алгеброю
термів*, яку породжують ці переклади.

## Обмеження {#limitations}

Модуль навмисно мінімальний:

- Немає редуктора — використовуйте `cbpv_is_canonical` + зіставлення зі зразком,
  щоб керувати покроковим редуктором, якщо він вам потрібен.
- Немає суджень типізації — призначене використання відбувається після
  перевірки типів (ядро на Rust уже перевіряє роди).
- Немає шару ефектів — Verum відстежує побічні ефекти за допомогою
  ОБЧИСЛЮВАЛЬНИХ ВЛАСТИВОСТЕЙ, виведених із коду, а не через оператори CBPV
  і не через систему ефектів.

## Зв'язок із `core.control` {#relationship-to-core-control}

Обидва модулі надають алгебри термів для досліджень потоку керування:

| Модуль             | Числення                                       |
|--------------------|------------------------------------------------|
| `core.control`     | Обмежені продовження (shift/reset).            |
| `core.eval`        | Call-by-push-value (CBPV).                     |

Вони **ортогональні** — кожен підходить для різного класу семантичних
досліджень. CBPV є канонічним середовищем для монадичної семантики та
аналізу ефектів; shift/reset — канонічним середовищем для виразного
керування (співпрограми, пошук із поверненням, обробники).

## Див. також {#see-also}

- **[`stdlib/control`](/uk/docs/stdlib/control)** — обмежені
  продовження.
- **[Функції → модифікатори](/uk/docs/language/functions#function-modifiers)**
  — `pure` використовує чистий фрагмент CBPV.
- **[Архітектура → конвеєр компіляції](/uk/docs/architecture/compilation-pipeline)**
  — де CBPV розташовується в пониженні.
- Стаття: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
