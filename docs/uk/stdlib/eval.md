---
sidebar_position: 3
title: eval
description: "Алгебра термів Call-by-Push-Value — основи для обчислювальних властивостей і стратегій обчислення."
status: partial
status_detail: "Тести відповідності в інтерпретаторі в core-tests/eval/cbpv охоплюють алгебру CbpvTerm, класифікацію родів, предикат канонічного значення, підстановку без захоплення змінних, малокрокову редукцію, бюджетовану нормалізацію та альфа-еквівалентність. Паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/uk/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Алгебра термів і малокроковий редуктор для **Call-by-Push-Value** (CBPV) —
об’єднувального формалізму Леві, що розташовується між викликом за значенням і
викликом за назвою. Цей модуль є користувацьким відображенням ядра CBPV-аналізу
у [`verum_types::cbpv`](/uk/docs/architecture/crate-map), постачаючи синтаксичну
алгебру, класифікацію синтаксичних категорій, підстановку без захоплення змінних,
малокрокову редукцію, бюджетовану нормалізацію та α-еквівалентність на чистому
Verum.

Використовуйте цей модуль, щоб:

- Вивчати CBPV як числення.
- Перекладати між програмами CBV і CBN.
- Будувати проміжні подання (IR), яким потрібна принципова обробка
  відкладених (thunked) / примусових (forced) обчислень.
- Верифікувати властивості перекладів стратегій обчислення.

## Чому CBPV? {#why-cbpv}

CBPV розділяє синтаксис на **значення** (values) та **обчислення** (computations):

- **Значення** є чистим, придатним до копіювання і видалення — змінні, лямбди
  та відкладені обчислення (thunks).
- **Обчислення** є потенційно дією з побічними ефектами. Його **необхідно**
  послідовно виконати, щоб отримати значення; його не можна довільно дублювати.

Такий поділ дає стратегії обчислення чітке місце. І виклик за значенням, і
виклик за назвою кодуються в CBPV:

- CBV = спочатку обчислити аргументи через `SeqTo`, потім передати значення.
- CBN = призупинити аргументи як значення `thunk (return V)` та запускати їх
  через `force` у кожній точці використання.

CBPV є оптимальним проміжним поданням, коли потрібно одночасно міркувати і про
лінивість, і про строгість — саме тому компілятор Verum використовує його для
аналізу функцій `pure`, пониження стадійного метакоду та перевірки розділення
`Async` / `IO`.

## Вибір моделі обчислення {#choosing-an-evaluation-model}

| Модель | Подання в `core.eval.cbpv` | Типове застосування |
|---|---|---|
| **Call-by-value (CBV)** | Послідовне обчислення аргументів через `SeqTo`, потім передавання термів `CbpvKind.Value` | Семантика енергійного обчислення та строге пониження IR |
| **Call-by-name (CBN)** | Призупинення аргументів через `Thunk(Return(V))` і `Force` у кожній точці використання | Семантика лінивого обчислення та доведення нестрогих перекладів |
| **Call-by-push-value (CBPV)** | Явне розділення `CbpvKind.Value` і `CbpvKind.Computation` | Уніфікований аналіз поєднання строгості й лінивості, чистоти та стадійного виконання |
| **Обмежені продовження** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Моделювання обробників ефектів та числень потоку керування вищого порядку |

## Структура модуля {#module-shape}

| Файл | Вміст |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, розумні конструктори, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Швидкий старт {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) редукується за один крок до return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Послідовне зв’язування: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Роди термів {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Кожен терм CBPV має єдину синтаксичну категорію (`CbpvKind.Value` або
`CbpvKind.Computation`). `CbpvKind` реалізує `PartialEq`, `Eq`, `Display` і
`Debug`.

## Терми {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

В уніфікованому кодуванні `core.eval.cbpv` обидві синтаксичні категорії
поділяють один алгебраїчний тип даних, який класифікується через `cbpv_kind_of`:

- `Var` — посилання на змінну (**значення**).
- `Lam` — лямбда-**значення**, тілом якого є обчислення.
- `Thunk` — призупинене обчислення, запаковане як **значення**.
- `Return` — підняття значення до тривіального **обчислення**.
- `SeqTo` — **обчислення** послідовної композиції: виконати виробника, зв’язати
  повернуте ним значення з `binder`, продовжити з `body`.
- `Force` — **обчислення**, що запускає відкладене обчислення (thunk).
- `App` — **обчислення**, що застосовує функціональний терм до аргументу-значення.

`CbpvTerm` реалізує `PartialEq`, `Eq`, `Display` і `Debug`. `PartialEq` / `Eq`
перевіряють синтаксичну рівність; для α-еквівалентності використовуйте
`cbpv_alpha_eq`.

## Розумні конструктори {#smart-constructors}

Віддавайте перевагу їм замість сирих конструкторів варіантів — вони обгортають
дочірні вузли у `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Предикати {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Повертає синтаксичну категорію `t`. Ніколи не зазнає невдачі — кожен коректно
побудований терм має єдиний рід (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Повертає `true`, якщо `t` є **канонічним значенням** — конкретно `Lam` або
`Thunk` (не неінстанційована змінна `Var` і не вузол обчислення на кшталт
`Return`, `SeqTo`, `Force` чи `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Правила редукції {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Ці три правила є повними для чистого CBPV. `cbpv_step` застосовує їх на
верхньому рівні та під конгруентностями (під `Force`, під виробником `SeqTo`,
під операндами `App` та під `Return`).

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

`CbpvStep` реалізує `PartialEq`, `Eq`, `Display` і `Debug`.

- `cbpv_occurs_free` перевіряє, чи входить `name` вільно в `t` (не зв’язане
  охопним `Lam.param` або `SeqTo.binder`).
- `cbpv_substitute` **уникає захоплення змінних**: спускаючись під зв’язувач,
  який захопив би вільну змінну замінюваного терма, зв’язувач α-перейменовується
  на свіже ім’я.
- `cbpv_step` повертає терм назад в обох гілках (`Stepped` / `Normal`), тому
  ітерація не потребує клонування — ADT містить дочірні вузли `Heap<CbpvTerm>`,
  і володіння протягується крізь цикл.
- `cbpv_normalise(t, gas)` доводить малокроковий редуктор до нерухомої точки з
  жорстким бюджетом кроків. Повертає `(final_term, steps_used)`;
  `steps_used < gas` означає, що нормальної форми досягнуто, `steps_used == gas`
  означає, що бюджет вичерпано на нескінченній редукції (наприклад,
  `ω = thunk (force x)`).
- `cbpv_alpha_eq` порівнює два терми з точністю до узгодженого перейменування
  зв’язаних змінних за допомогою паралельного стека областей видимості.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Розібраний приклад — кодування CBV проти CBN {#worked-example-cbv-vs-cbn-encoding}

Розглянемо застосування функції `f` до обчислення-аргументу `arg`.

### Кодування CBV (спершу обчислити `arg` через `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Виробник аргументу виконується **першим**, зв’язує повернуте значення з `y`, а
потім передає `y` у `fn_val`.

### Кодування CBN (призупинити `arg` як `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

За CBN аргумент призупинений як thunk; кожен `cbpv_force` для `x` усередині
тіла функції знову запускає призупинене обчислення.

CBPV робить обидві форми синтаксично явними, щоб аналізи могли однаково
інспектувати й перетворювати строге та ліниве обчислення.

## Використання компілятором Verum {#use-by-the-verum-compiler}

Компілятор відображає конструкції рівня користувача в CBPV у `verum_types::cbpv`
для аналізу порядку обчислення:

- тіло `pure fn` → чисте обчислення CBPV.
- тіло `async fn` → обчислення CBPV з обчислювальними властивостями `IO`/`Async`.
- вирази `@const` → обчислення CBPV, що обчислюються під час компіляції.
- `yield` генератора `fn*` → `SeqTo` у CBPV зі зв’язувачем, який можна відновити.

Внутрішнє пониження компілятора не експонується як користувацький API — цей
модуль надає відповідну алгебру термів і редуктор у просторі користувача.

## Обмеження {#limitations}

Модуль навмисно сфокусований:

- Немає статичного перевіряльника суджень родів і типів — `cbpv_kind_of`
  класифікує окремі вузли, тоді як повна верифікація родів і типів міститься в
  `verum_types::cbpv`.
- Немає шару алгебраїчних ефектів — Verum відстежує побічні дії за допомогою
  **обчислювальних властивостей**, виведених із коду, а не через оператори
  ефектів CBPV і не через систему алгебраїчних ефектів.

## Зв’язок із `core.control` {#relationship-to-core-control}

Обидва модулі надають алгебри термів і малокрокові редуктори для досліджень
потоку керування та обчислення:

| Модуль | Числення |
|---|---|
| `core.control` | Обмежені продовження (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Вони **ортогональні** — кожен підходить для різного класу семантичних
досліджень. CBPV є канонічним середовищем для монадичної семантики та аналізу
порядку обчислення; `shift`/`reset` — канонічним середовищем для виразного
обмеженого керування (співпрограми, пошук із поверненням, обробники).

## Статус {#status}

| Файл | Статус | Набір відповідності |
| --- | --- | --- |
| `mod.vr` | **partial** | — (парасолькові реекспорти) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Див. також {#see-also}

- **[`stdlib/control`](/uk/docs/stdlib/control)** — обмежені
  продовження.
- **[Функції → модифікатори](/uk/docs/language/functions#function-modifiers)**
  — `pure` використовує чистий фрагмент CBPV.
- **[Архітектура → конвеєр компіляції](/uk/docs/architecture/compilation-pipeline)**
  — де CBPV розташовується в пониженні.
- Стаття: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
