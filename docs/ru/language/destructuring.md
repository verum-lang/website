---
sidebar_position: 31
title: Деструктуризация
description: "Деструктуризация кортежей, массивов, записей и вложенных структур в `let`, присваивании и параметрах."
locale: "ru"
canonicalId: "language/destructuring"
canonicalSha256: "19196ffca1f33644"
slug: "/ru/docs/language/destructuring"
---

# Деструктуризация {#destructuring}

Verum допускает паттерны в левой части связываний `let`, присваиваний, составных присваиваний и параметров функций. Эта страница содержит полный справочник по грамматике и семантике; сами формы паттернов описаны на странице [Паттерны](/ru/docs/language/patterns).

Общее правило: везде, где допустимо имя связывания, допустим и структурный паттерн.

## Деструктуризация в `let` {#destructuring-let}

### Кортежи {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Игнорирование компонентов:
let (first, _, _, fourth) = four_tuple();

// Кортеж из одного элемента требует завершающей запятой:
let (a,) = (5,);
```

Деструктуризация именованного владеемого аффинного или линейного кортежа
(включая параметры функций, частичные шаблоны вида `let (key, _) = entry;` и
прозрачные псевдонимы типов) напрямую передаёт владение каждым связанным
компонентом без клонирования, а пропущенные компоненты освобождаются при выходе
из области видимости как на Уровне 0, так и в AOT Уровня 1:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // перемещает `first`; освобождает пропущенный второй элемент
    first
}
```

Неограниченные кортежи по-прежнему копируются обычным образом; попытка
переместить аффинный или линейный элемент через разыменованное заимствование
отклоняется.

### Массивы и срезы {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // отбросить остаток
let [.., last] = list;                      // взять только последний
let [a, b, .., y, z] = list;                // префикс и суффикс

// Точный размер — аннотация задаёт длину:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Проверка длины и инициализация"}
**Длина проверяется.** Паттерн, длина которого расходится с `[T; N]`, выдаёт `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Аннотация массива фиксированного размера сохраняет инициализатор, включая значения, возвращаемые вызовами функций.

Паттерн среза задаёт **нижнюю** границу, поэтому ошибкой является только превышение длины: `[first, ..]`, `[.., last]` и `[a, .., z]` для `[Int; 3]` допустимы, тогда как `[a, b, c, d, ..]` вызывает `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` может встречаться в паттерне **один раз**. `..tail` связывает оставшийся срез; одиночное `..` отбрасывает его.

### Записи {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // связать одноимённые поля
let Point { x, y, .. } = origin();           // взять два, отбросить z
let Point { x: px, y: py, .. } = origin();   // переименовать при связывании
```

Деструктуризация записи требует указать путь к типу:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Варианты {#variants}

Деструктуризация вариантов сочетает формы записей и кортежей:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev;                   // вариант-кортеж
let Event.Keypress { code, modifiers } = ev; // вариант-запись
let Event.Tick = ev;                         // единичный вариант
```

## Деструктурирующее присваивание {#destructuring-assignment}

Существующие связывания слева можно **переприсваивать** с помощью тех же паттернов:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // параллельный обмен

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // присваивание позициям массива
```

Деструктурирующее присваивание записи:

```verum
let mut cfg = Config.default();
Config { timeout, .. } = load_override();    // обновить поле timeout
```

### Составное присваивание с деструктуризацией {#compound-assignment-with-destructuring}

Составные операторы применяются покомпонентно:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Когда деструктуризация может не сработать — опровержимый паттерн — используйте `let else`, чтобы потребовать расходящуюся запасную ветвь:

```verum
let Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Блок `else` должен расходиться (return, continue, break, panic и т. д.)
```

После `let else` связывание находится в области видимости и имеет **суженный** тип: `user: User` (а не `Maybe<User>`).

## Цепочки `if let` {#if-let-chains}

Несколько опровержимых паттернов можно связывать в цепочку через `&&` в `if`/`while`:

```verum
if let Some(a) = ra
   && let Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Связывания накапливаются: `a` находится в области видимости при вычислении паттерна `b`, и оба доступны в теле. Ветка `else` не видит **ни одного** из них.

`while let` работает так же:

```verum
while let Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Деструктуризация в `for` {#destructuring-in-for}

Переменные цикла используют полную грамматику паттернов:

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

## Деструктуризация в параметрах функций {#destructuring-in-function-parameters}

Паттерном параметра может быть любой паттерн:

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn handle(Event.Keypress { code, .. }: &Event) {
    if code == 27 { exit_app(); }
}
```

Паттерны параметров должны быть **неопровержимыми** — они обязаны сопоставляться всегда. Опровержимый паттерн (например, вариант) на позиции параметра является ошибкой компиляции. Если нужна опровержимая форма, используйте `match` внутри тела.

## Остаток и пропуск {#rest-and-ignore}

| Конструкция | В кортежах/массивах | В записях |
|------------|-------------------|-------------------|
| `_` | игнорировать один слот | игнорировать одно поле |
| `..` | игнорировать середину | игнорировать остальные |
| `..name` | связать остаток как срез | — (недопустимо в записях) |

```verum
let [_, _, x, ..] = items;             // игнорировать первые два, связать третий
let [a, _, b, _, c] = five_slot();     // пропустить чётные слоты
let Point { x, .. } = pt;              // записи используют .. для пропуска
```

## Вложенные паттерны {#nested-patterns}

Паттерны вкладываются на произвольную глубину:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Деструктуризация, присваивание и `let else` поддерживают вложенные формы.

## Атрибуты на паттернах {#attributes-on-patterns}

Отдельные связывания в паттернах могут нести атрибуты — для подсказок оптимизатору или документирования:

```verum
fn process(@unused x: Int, @must_use result: &mut Out) { ... }

let @cold (fallback, recovery) = disaster_path();
```

## Грамматика {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## См. также {#see-also}

- **[Паттерны](/ru/docs/language/patterns)** — грамматика паттернов и ветви `match`.
- **[Активные паттерны](/ru/docs/language/active-patterns)** — пользовательские сопоставители паттернов.
- **[Синтаксис](/ru/docs/language/syntax)** — выражения и инструкции.
