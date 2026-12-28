---
sidebar_position: 33
title: Активні патерни
description: "Користувацькі патерни у стилі F# — тотальні, часткові та параметризовані."
locale: "uk"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/uk/docs/language/active-patterns"
---

# Активні патерни {#active-patterns}

**Активний патерн** — це визначена користувачем гілка зіставлення. Він має вигляд
і поведінку патерна конструктора, але логіка зіставлення є звичайним тілом
функції — а отже, зіставляч може обчислювати, розбирати або перевіряти вхідне
значення перед тим, як вирішити, чи (і як саме) воно збігається.

На цій сторінці описано:

- Як **оголосити** активний патерн (`pattern …`).
- Як **використовувати** його у гілках `match`.
- Різницю між **тотальними** та **частковими** патернами.
- Комбінатори патернів (`&`, `|`).

## Швидкий старт {#quick-start}

Запустіть тотальний класифікатор на основі типу-суми вже сьогодні, щоб чисто моделювати користувацькі подання патернів у виконуваному коді Verum:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Перший приклад {#a-first-example}

Ідіоматичний для F# патерн «парних чисел»:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

Оголошення `pattern Even(n: Int) -> Bool = n % 2 == 0;` читається так:
*«`Even` — це патерн, що приймає `Int` і спрацьовує, коли `n % 2 == 0`».*

У гілці зіставлення `Even()` не містить аргументів у дужках, оскільки
`n` є самим об'єктом зіставлення. Порожні дужки сигналізують, що
це **тотальний** патерн — він завжди приймає рішення «так/ні» і
не видобуває підзначень.

## Граматика оголошення {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* параметри для патерна *)
pattern_params      = [ param , { ',' , param } ] ;  (* об'єкт(и) зіставлення *)
```

**Тип результату** патерна визначає його категорію:

| Тип результату | Вид        | Значення                                        |
|----------------|------------|-------------------------------------------------|
| `Bool`         | Тотальний  | Чи збігається об'єкт? Без видобування значень.  |
| `Maybe<T>`     | Частковий  | Якщо об'єкт збігається, видобути значення `T`.  |

## Тотальні патерни {#total-patterns}

Повертають `Bool`. Використовуються для перевірки умови як патерна:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

У поєднанні з логічним «І» для патернів `&` вони легко комбінуються:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` спрацьовує тоді, коли збігаються **обидва** патерни. На відміну від `|` (патерн АБО),
`&` не створює розгалуження; він пропускає той самий об'єкт послідовно через
дві умови.

## Параметризовані патерни {#parameterised-patterns}

Патерн може приймати **параметри патерна** — значення, передані у точці
зіставлення — на додачу до самого об'єкта зіставлення. Граматика використовує
дві групи в круглих дужках:

```verum
//                      параметри патерна    об'єкт зіставлення
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**Перша** група в дужках — це параметри патерна;
**друга** — об'єкт зіставлення. Тотальні параметризовані патерни
завжди використовують подвійні дужки в гілках зіставлення: `InRange(0, 100)()`.

:::caution{title="Параметри патерна розбираються парсером, але ще не підключені до перевірки типів"}

Парсер приймає двогруповий параметризований синтаксис (`pattern Name(p: T)(subject: U)`),
але наразі відкидає першу групу параметрів під час побудови `PatternDecl`,
а `verum_types` реєструє лише параметри об'єкта зіставлення. Доки зв'язування
параметрів не буде проведене крізь перевірку та зниження, використовуйте непараметризовані
тотальні або часткові активні патерни чи `if`-обмежувачі у `match` для предикатів,
параметризованих значеннями.

:::

## Часткові патерни {#partial-patterns}

Патерн, що повертає `Maybe<T>`, є **частковим**: у разі збігу він видає
значення `T`, яке гілка зіставлення може зв'язати:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Другі дужки `(n)` містять **патерн зв'язування** — звичайний
патерн, що зв'язує те, що видобув частковий патерн.

Параметризовані часткові патерни працюють так само:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Або лаконічна форма без параметрів:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Використання патернів у вкладених позиціях {#using-patterns-in-nested-positions}

Активні патерни можуть з'являтися **усюди, де допускається патерн** — не лише
на верхньому рівні `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Вони поєднуються з деструктуризацією, `let else`, ланцюжками `if let` та
потоковими патернами.

## Взаємодія з обмежувачами (guards) {#interaction-with-guards}

Активні патерни замінюють більшість випадків використання `if`-обмежувачів у гілках `match`.
Обидві форми взаємозамінні, але передають різний задум:

```verum
// Форма з обмежувачем: умова ситуативна, локальна для цієї гілки.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Форма активного патерна: умова іменована, багаторазова, композиційна.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Надавайте перевагу активним патернам, коли умова придатна для повторного
використання або зустрічається в кількох місцях; для одноразових перевірок
використовуйте обмежувачі.

## Видимість {#visibility}

`public pattern` експортується так само, як і будь-який інший елемент верхнього
рівня. Приватні патерни є локальними для модуля. Активні патерни завжди є
оголошеннями верхнього рівня — блоки `implement` допускають функції,
асоційовані типи, константи та клаузи доведення, але не елементи `pattern` —
тому патерн, прив'язаний до узагальненого типу, оголошує власні параметри типу:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Узагальнені патерни {#generic-patterns}

Патерни можуть бути узагальненими за типом свого об'єкта зіставлення:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Параметри типу оголошуються за допомогою звичайного синтаксису узагальнень
(кутових дужок).

## Вичерпність {#exhaustiveness}

Активні патерни є **непрозорими** для перевірки вичерпності — компілятор
у загальному випадку не може довести, що набір активних патернів
покриває всі випадки. Ви **повинні** додати запасну гілку `_ =>`, коли
активні патерни є єдиними альтернативами:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // необхідно, навіть якщо Even і Odd логічно покривають Int
}
```

Тіло `unreachable()` оптимізується і видаляється, якщо розв'язувач може довести
повноту гілок у межах функції з `@verify(formal)` — див.
[DSL доведень](/uk/docs/language/proof-dsl).

## Шпаргалка з оголошень {#declaration-cheatsheet}

| Форма | Оголошення | Використання в `match` |
|---------------------------------------|---------------------------------------------------------------------------|----------------------|
| Тотальний, без параметрів | `pattern Even(n: Int) -> Bool = n % 2 == 0;` | `Even()` |
| Тотальний, з параметрами | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()` |
| Частковий, без параметрів | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();` | `Parse()(n)` |
| Частковий, з параметрами | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| Узагальнений частковий | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();` | `First()(h)` |

## Граматика {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* тотальний, без параметрів *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* частковий, без параметрів *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* з параметрами *)
```

## Див. також {#see-also}

- **[Патерни](/uk/docs/language/patterns)** — повна граматика патернів.
- **[Деструктуризація](/uk/docs/language/destructuring)** — форми патернів у зв'язуваннях.
- **[Теговані літерали](/uk/docs/language/tagged-literals)** — `rx#"..."`, природний
  вхідний аргумент для `RegexMatch`.
