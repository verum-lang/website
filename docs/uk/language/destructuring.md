---
sidebar_position: 31
title: Деструктуризація
description: Деструктуризація кортежів, масивів, записів та вкладених структур у let, присвоюванні та параметрах.
locale: "uk"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/uk/docs/language/destructuring"
---

# Деструктуризація {#destructuring}

Verum дозволяє використовувати зразки з лівого боку зв'язувань `let`, присвоювань, складених присвоювань і параметрів функцій. Ця сторінка є повним довідником граматики та семантики; щодо самих форм зразків див. [Зразки (Patterns)](/uk/docs/language/patterns).

Спільна властивість: усюди, де допустиме ім'я зв'язування, допустимий і структурний зразок.

## Швидкий старт {#quick-start}

Деструктуризуйте кортежі, масиви фіксованого розміру за допомогою `..`, варіанти через `let ... else` та
іменовані записи в одній самодостатній програмі:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Деструктуризувальний `let` {#destructuring-let}

### Кортежі {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ігнорування компонентів:
let (first, _, _, fourth) = four_tuple();

// Одноелементний кортеж потребує кінцевої коми:
let (a,) = (5,);
```

Деструктуризація іменованого власного афінного або лінійного кортежа
(включно з параметрами функцій, частковими шаблонами на кшталт
`let (key, _) = entry;` і прозорими псевдонімами типів) напряму передає
володіння кожним зв'язаним компонентом без клонування, а пропущені компоненти
звільняються під час виходу з області видимості як на Рівні 0, так і в AOT
Рівня 1:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // переміщує `first`; звільняє пропущений другий елемент
    first
}
```

Необмежені кортежі й надалі копіюються звичайним чином; спроба перемістити
афінний або лінійний елемент через розіменоване запозичення відхиляється.

### Масиви та зрізи {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // відкинути решту
let [.., last] = list;                      // взяти лише останній
let [a, b, .., y, z] = list;                // префікс і суфікс

// Точний розмір — анотація задає довжину:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Перевірка довжини та ініціалізація"}
**Довжина перевіряється.** Зразок, довжина якого не збігається з `[T; N]`, видає `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Анотація масиву фіксованого розміру зберігає ініціалізатор, включно зі значеннями, повернутими з викликів функцій.

Зразок зрізу є **нижньою** межею, тому помилкою є лише перевищення довжини: `[first, ..]`, `[.., last]` та `[a, .., z]` для `[Int; 3]` є коректними, тоді як `[a, b, c, d, ..]` видає `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` може з'являтися в одному зразку **лише раз**. `..tail` зв'язує решту зрізу; саме по собі `..` відкидає її.

### Записи {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // зв'язати однойменні поля
let Point { x, y, .. } = origin();           // узяти два, відкинути z
let Point { x: px, y: py, .. } = origin();   // перейменувати під час зв'язування
```

Деструктуризація запису вимагає вказати шлях до типу:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Варіанти {#variants}

Деструктуризація варіантів поєднує форми записів і кортежів. Оскільки
багатоваріантний сумарний тип є **спростовним (refutable)**, звичайний `let`
відхиляється — використовуйте `let ... else`, `if let` або `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // спростовний кортежний варіант

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Звичайний `let` є допустимим лише для неспростовного одноваріантного типу.

## Деструктуризувальне присвоювання {#destructuring-assignment}

Наявним зв'язуванням зліва можна **переприсвоювати** значення тими самими зразками:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // паралельний обмін

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // присвоювання за позиціями масиву
```

Деструктуризувальне присвоювання для запису переприсвоює наявні змінні,
названі в зразку:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // переприсвоює локальну `timeout`
cfg.timeout = timeout;
```

### Складене присвоювання з деструктуризацією {#compound-assignment-with-destructuring}

Складені оператори застосовуються покомпонентно:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Коли деструктуризація може не спрацювати — спростовний зразок (refutable pattern) — використовуйте `let else`, щоб забезпечити дивергентну альтернативу:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Блок `else` має розходитися (return, continue, break, panic тощо)
```

Після `let else` зв'язування перебуває в області видимості й має **звужений** тип: `user: User` (а не `Maybe<User>`).

Тимчасові досліджувані значення в `let ... else` залишаються у власності протягом усього зіставлення й коректно знищуються, якщо виконання переходить у розбіжний блок `else` (зокрема під час розкрутки стека). Коли зразок `let ... else` витягує вкладені власницькі, афінні, з деструктором `Drop` або узагальнені поля з тимчасового значення, що завершує життя, чи з афінного/лінійного об'єкта (наприклад, корисне навантаження варіанта всередині афінного запису), володіння передається локальним зв'язуванням один раз без подвійного знищення та недопустимого клонування, а всі невідповідні чи пропущені сусідні поля знищуються один раз при виході з області видимості як на рівні 0, так і в нативному AOT рівня 1.

## Ланцюжки `if-let` {#if-let-chains}

Кілька спростовних зразків можна об'єднати в ланцюжок через `&&` в `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Зв'язування накопичуються: `a` перебуває в області видимості під час обчислення зразка для `b`, а обидва доступні в тілі. Гілка `else` не бачить **жодного** з них.

`while let` працює так само:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Деструктуризація в `for` {#destructuring-in-for}

Змінні циклу використовують повну граматику зразків:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Деструктуризація в параметрах функцій {#destructuring-in-function-parameters}

Зразком параметра може бути будь-який **неспростовний** зразок (кортежі,
записи, масиви фіксованого розміру):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Відхилено — варіант багатоваріантного сумарного типу є спростовним:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Зразки в параметрах мають бути **неспростовними** — вони повинні завжди зіставлятися.
Спростовний зразок (наприклад, варіант багатоваріантного сумарного типу) у
позиції параметра є помилкою компіляції. Використовуйте `match` усередині тіла,
коли потрібна спростовна форма.

## Решта та ігнорування {#rest-and-ignore}

| Конструкція | У кортежах/масивах | У записах |
|-------------|--------------------|-----------|
| `_`         | ігнорувати одну позицію | ігнорувати одне поле |
| `..`        | ігнорувати середину | ігнорувати решту полів |
| `..name`    | зв'язати решту як зріз | — (недопустимо в записах) |

```verum
let [_, _, x, ..] = items;             // ігнорувати перші два, зв'язати третій
let [a, _, b, _, c] = five_slot();     // пропустити парні позиції
let Point { x, .. } = pt;              // записи використовують .. для пропуску
```

## Вкладені зразки {#nested-patterns}

Зразки вкладаються на довільну глибину:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Деструктуризація, присвоювання та `let else` підтримують вкладені форми.

## Атрибути на зразках {#attributes-on-patterns}

Зразки параметрів функцій можуть мати допустимі для параметрів атрибути,
як-от `@unused`, `@noescape` або `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Атрибути, націлені на функції чи типи, такі як `@must_use` і `@cold`,
прикріплюються до оголошення функції або типу, а не до окремих параметрів
(`W0401`) чи зв'язувань `let` (інструкції `let` не приймають атрибутів між
`let` і зразком).

## Граматика {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* кортеж *)
                     | '[' , expression_list , ']'           (* масив *)
                     | path , '{' , field_expr_list , '}'    (* запис *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Див. також {#see-also}

- **[Зразки (Patterns)](/uk/docs/language/patterns)** — граматика зразків і гілки `match`.
- **[Активні зразки](/uk/docs/language/active-patterns)** — визначені користувачем зіставлення зі зразком.
- **[Синтаксис](/uk/docs/language/syntax)** — вирази та інструкції.
