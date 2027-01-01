---
sidebar_position: 4
title: control
description: "Обмежені продовження — алгебра термів shift / reset."
status: partial
status_detail: "Тести відповідності в інтерпретаторі в core-tests/control/continuation охоплюють конструювання CcTerm, аналіз вільних змінних, підстановку без захоплення змінних, малокрокову редукцію, бюджетовану нормалізацію та альфа-еквівалентність. Загальне підняття shift крізь контекст обчислення та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/uk/docs/stdlib/control"
---

# `core.control` — Обмежені продовження {#core-control-delimited-continuations}

Алгебра термів і малокроковий редуктор для **обмежених продовжень** через `shift` і `reset`.

Модуль надає числення продовжень як структуру даних разом з аналізом вільних змінних, підстановкою без захоплення змінних, малокроковою редукцією, бюджетованою нормалізацією та α-еквівалентністю. Власні примітиви конкурентності Verum — `async fn`, генераторні функції (`fn*`) та драбина помилок `Result` — не використовують продовження першого класу; вони компілюються напряму. Натомість цей модуль дає вам спосіб **моделювати**, **доводити властивості** або **транслювати** код із мов, що використовують `shift`/`reset`: обробники ефектів OCaml, обмежений `call/cc` у Scheme, обмежені промпти (delimited prompts) у Racket, обчислювальні вирази F\# та системи алгебраїчних ефектів.

Використовуйте цей модуль, коли хочете:

- Вивчати числення обмежених продовжень операційно.
- Транслювати програму з обробниками ефектів у код Verum без `shift`/`reset` часу виконання.
- Верифікувати властивості програм із потоком керування вищого порядку.

## Вибір механізму керування потоком {#choosing-a-control-flow-mechanism}

| Потреба | Використовуйте | Чому |
|---|---|---|
| Відновлювані помилки та раннє повернення | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Компілюється напряму без виділення продовжень |
| Кооперативна конкурентність і структуроване скасування | `async fn` + `Nursery` ([`core.async`](./async.md)) | Пониження в скінченний автомат, інтегроване з виконавцем |
| Ліниві потоки із запитом елементів (pull) та співпрограми | Генераторні функції (`fn*`) + `Iterator` | Пряме пониження в скінченний автомат без захоплення в купі |
| Моделювання, доведення властивостей або трансляція числень `shift` / `reset` | `core.control.continuation` | AST `CcTerm` на чистому Verum, підстановка без захоплення змінних і бюджетований малокроковий редуктор |

## Структура модуля {#module-shape}

| Файл | Вміст |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, розумні конструктори, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` є відображенням рівня вихідного коду для аналітичного ядра компілятора `verum_types::continuation_calculus` і постачає як алгебру термів, так і виконуваний малокроковий редуктор на чистому Verum.

## Швидкий старт {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Редукція β-редексу всередині reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Одноразове захоплення shift: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Терми {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // атомарне значення
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — атомарне корисне навантаження. Поле `Text` є довільною міткою; числення є поліморфним щодо області значень.
- `Var`, `Lam`, `App` — звичайне ядро λ-числення.
- `Reset` — **обмежувач**. Обчислення `reset M` обчислює `M` повністю, і будь-який `shift` усередині `M` захоплює контекст до цієї межі.
- `Shift` — **захоплення продовження**. Усередині `reset` конструкція `shift k. M` захоплює навколишнє обчислення як `k` (значення продовження) та обчислює `M` зі зв’язаним `k`.

`CcTerm` реалізує `PartialEq`, `Eq`, `Display` і `Debug`. `PartialEq` / `Eq` перевіряють синтаксичну рівність (`λx. x` і `λy. y` вважаються нерівними); для α-еквівалентності використовуйте `cc_alpha_eq`.

### Форма полів {#field-shape}

Дочірні вузли `Lam`, `App`, `Reset` та `Shift` зберігаються в `Heap<T>`, оскільки `CcTerm` є рекурсивним. Непряме звернення через купу забезпечує представлення фіксованого розміру для необмеженого синтаксичного дерева.

## Розумні конструктори {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // атомарна константа
public fn cc_var(name: Text) -> CcTerm;                      // вільна змінна
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-абстракція
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // застосування
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Використовуйте розумні конструктори замість сирих літералів варіантів: усі поля варіантів `CcTerm` є приватними на рівні модуля в `core.control.continuation`, а розумні конструктори беруть на себе обгортання в `Heap<T>`.

## Предикати {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Терм є **значенням**, якщо він не може редукуватися далі сам по собі. У цьому численні значеннями є лише `Const` та `Lam`. Змінні, застосування, `reset` і `shift` не є значеннями.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Повертає `true`, якщо `name` входить у `t` вільно — тобто не зв’язане охопним `Lam` або `Shift` із тим самим іменем. Використовується внутрішньо підстановкою без захоплення змінних для визначення, коли потрібне α-перейменування.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Підстановка без захоплення змінних {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Підставляє `to` замість кожного **вільного** входження змінної з іменем `from` у `t`. Дотримується області видимості зв’язувачів — пропускає затінені підтерми під `Lam` або `Shift`, які перезв’язують `from`, та α-перейменовує будь-який зв’язувач, який захопив би вільну змінну терма `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Правила редукції {#reduction-rules}

Операційна семантика `shift`/`reset` із трьох правил:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (коли V є значенням)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-редукція** — це звичайне застосування функції.

**reset-value** означає: щойно обмежене підобчислення досягає значення, обмежувач знімається.

**shift-capture** — це визначальне правило. `E` є контекстом обчислення — усе, що розташоване строго зовні `shift`, але всередині `reset`. Захоплене продовження — це `λx. reset E[x]`: функція, яка при виклику з `x` підставляє `x` назад у прогалину в `E` і скидає (reset) результуюче обчислення так, щоб будь-який подальший `shift` усередині `E[x]` прив’язувався до *цього* `reset`, а не до зовнішнього. У `cc_step` правило безпосереднього промпта спрацьовує як `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Що робить `shift`/`reset` потужним {#what-makes-shift-reset-powerful}

Захоплене продовження є **значенням першого класу**:

- Його можна **викликати нуль разів** (перервати продовження).
- Його можна **викликати один раз** (звичайний випадок — поведінка на кшталт `yield`).
- Його можна **викликати багато разів** (недетермінований пошук, пошук із поверненням, співпрограми).

Майже кожна конструкція керування вищого порядку зводиться до одного з цих патернів.

## Кодування операторів керування {#encoding-control-operators}

Три наведені нижче патерни ілюструють стандартні кодування `shift`/`reset` в алгебрі термів. Зауважте, що малокроковий редуктор `cc_step` наразі активує захоплення `shift` лише безпосередньо під `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) із β-редукцією за назвою (call-by-name) на `App(Lam, arg)`, а не піднімає `shift` крізь довільний навколишній контекст обчислення `E[...]`.

### `yield` (одноразове захоплення) {#yield-one-shot-capture}

Терм, що використовує `shift` безпосередньо під `reset`, викликає `k` один раз, щоб поновитися з виданим значенням:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

За `cc_normalise(producer, 100)` змінна `k` зв’язується з `λx. reset x`, і терм чисто редукується до `cc_const("yield-value")`.

### Обробка винятків (нульове захоплення) {#exception-handling-zero-shot-capture}

Переривний `shift` ігнорує захоплене продовження `k`:

```verum
// reset (shift k. "error!")   (тіло ігнорує k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Оскільки `k` не використовується, захоплене продовження відкидається, і `cc_normalise(with_exception, 100)` редукується безпосередньо до `cc_const("error!")`.

### Недетермінований вибір (багаторазове захоплення) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Продовження `k` викликається двічі всередині тіла `shift`, редукуючи обидві гілки (`k "left"` і `k "right"`) в аргументи `pair`.

## Чому Verum постачає це як бібліотеку, а не мовну конструкцію {#why-verum-ships-this-as-a-library-not-a-language-feature}

Дизайн Verum обирає **невеликий, спеціалізований** набір механізмів керування:

- `async fn` для призупинення (розцукровується у скінченний автомат, без продовжень).
- `fn*` / `async fn*` для генераторів (протокол ітератора, без продовжень).
- `Result<T, E>` + `?` для відновлюваних помилок (сумарні типи, без розкручування стека).
- `panic` + `recover` для розкручування (у межах задачі; без захоплення продовження).

Такий стек має **нульову вартість**, **сумісний із C** та **верифіковний**. Обмежені продовження першого класу додали б витрати часу виконання — копіювання стека викликів при захопленні — та тягар для верифікації. Надаючи числення як чисту алгебру термів і редуктор, Verum дозволяє вам міркувати про програми на основі продовжень, водночас зберігаючи середовище виконання мови передбачуваним.

## Рушій редукції {#reduction-engine}

Три правила редукції постачаються у вигляді малокрокового редуктора разом з аналізом вільних змінних, підстановкою та α-еквівалентністю:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` також реалізує `PartialEq`, `Eq`, `Display` і `Debug`.

- `cc_step` застосовує β-редукцію на верхівці `App`, правила значення та безпосереднього `Shift` усередині `Reset`, а також редукує під конгруентностями (під головою й аргументом `App`, під тілом `Reset`). `Shift` поза будь-яким `Reset` застрягає — це відповідає операційній семантиці обмеженого керування.
- Захоплене продовження у правилі безпосереднього `shift` реіфікується як `λx. reset x` зі свіжим `x` (обраним так, щоб не затінити вільну змінну всередині `body`).
- `cc_normalise(t, gas)` запускає редукцію до нерухомої точки з жорстким бюджетом кроків, повертаючи `(final, steps_used)`. `steps_used < gas` гарантує, що нормальної форми досягнуто (досягнення нормальної форми на самому кроці `gas` повертає `steps_used == gas`).
- `cc_alpha_eq` порівнює терми з точністю до узгодженого перейменування зв’язувачів `Lam` / `Shift` за допомогою паралельного обходу з відстеженням областей видимості, подібно до [`cbpv_alpha_eq`](/uk/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Статус {#status}

| Файл | Статус | Набір відповідності |
| --- | --- | --- |
| `mod.vr` | **partial** | — (парасолькові реекспорти) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Див. також {#see-also}

- **[Асинхронність і конкурентність](/uk/docs/language/async-concurrency)** — обраний Verum підхід до призупинення.
- **[`stdlib/eval`](/uk/docs/stdlib/eval)** — алгебра термів Call-by-Push-Value та малокроковий редуктор.
- **[`stdlib/logic`](/uk/docs/stdlib/logic)** — логіка рівня типів, ортогональна цій алгебрі керування.
- Стаття: *A Monadic Framework for Delimited Continuations* (Dybvig, Peyton Jones, Sabry).
