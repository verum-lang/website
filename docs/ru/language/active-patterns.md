---
sidebar_position: 33
title: Активные паттерны
description: Пользовательские паттерны в стиле F# — тотальные, частичные и параметризованные.
locale: "ru"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/ru/docs/language/active-patterns"
---

# Активные паттерны {#active-patterns}

**Активный паттерн** — это определяемая пользователем ветвь сопоставления. Он выглядит и ощущается
как паттерн конструктора, но логика сопоставления представляет собой обычное тело функции —
а значит, сопоставление может вычислять, разбирать или проверять входное значение
перед тем, как решить, совпадает ли оно (и каким именно образом).

На этой странице описано:

- Как **объявить** активный паттерн (`pattern …`).
- Как **использовать** его в ветвях `match`.
- В чём разница между **тотальными** и **частичными** паттернами.
- Комбинаторы паттернов (`&`, `|`).

## Быстрый старт {#quick-start}

Запустите уже сейчас тотальный классификатор на основе типа-суммы, чтобы аккуратно моделировать пользовательские представления сопоставления на исполняемом Verum:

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

## Первый пример {#a-first-example}

Идиоматичный паттерн «чётные числа» в стиле F#:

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

Объявление `pattern Even(n: Int) -> Bool = n % 2 == 0;` читается так:
*«`Even` — это паттерн, который принимает `Int` и срабатывает, когда `n % 2 == 0`».*

В ветви сопоставления `Even()` не передаются аргументы в скобках, потому что
`n` само является объектом сопоставления. Пустые круглые скобки служат сигналом того, что
это **тотальный** паттерн — он всегда даёт ответ «да/нет» и
не извлекает вложенных значений.

## Грамматика объявления {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* параметры паттерна *)
pattern_params      = [ param , { ',' , param } ] ;  (* объект(ы) сопоставления *)
```

Категорию паттерна определяет его **тип результата**:

| Тип результата | Вид        | Значение                                                   |
|----------------|------------|------------------------------------------------------------|
| `Bool`         | Тотальный  | Совпадает ли объект сопоставления? Без извлечения данных.  |
| `Maybe<T>`     | Частичный  | Если объект совпадает, извлечь значение типа `T`.          |

## Тотальные паттерны {#total-patterns}

Возвращают `Bool`. Используйте их для проверки условия в виде паттерна:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

В сочетании с оператором конъюнкции паттернов `&` они образуют композицию:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` срабатывает, когда совпадают **оба** паттерна. В отличие от `|` (или-паттерна),
`&` не создаёт ветвления; он последовательно пропускает один и тот же объект сопоставления через
два условия.

## Параметризованные паттерны {#parameterised-patterns}

Паттерн может принимать **параметры паттерна** — значения, передаваемые в месте
сопоставления, — в дополнение к самому объекту сопоставления. Грамматика использует две
группы в круглых скобках:

```verum
//                     параметры паттерна     объект сопоставления
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**Первая** группа в скобках — это параметры паттерна;
**вторая** — объект сопоставления. Тотальные параметризованные паттерны
в ветвях сопоставления всегда используют двойные скобки: `InRange(0, 100)()`.

:::caution{title="Параметры паттерна разбираются парсером, но ещё не подключены к проверке типов"}

Парсер принимает параметризованный синтаксис с двумя группами скобок (`pattern Name(p: T)(subject: U)`),
но в настоящее время отбрасывает первую группу параметров при построении `PatternDecl`,
а `verum_types` регистрирует только параметры объекта сопоставления. Пока связывание
параметров не подключено к проверке и понижению, для параметризованных по значению
предикатов используйте непараметризованные тотальные/частичные активные паттерны
или ограничители `if` в ветвях `match`.

:::

## Частичные паттерны {#partial-patterns}

Паттерн, возвращающий `Maybe<T>`, является **частичным**: при совпадении он порождает
значение типа `T`, которое можно связать в ветви сопоставления:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Вторая пара скобок `(n)` содержит **связывающий паттерн** — обычный
паттерн, который связывает то, что извлёк частичный паттерн.

Параметризованные частичные паттерны работают точно так же:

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

Или компактная форма без параметров:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Использование паттернов во вложенных позициях {#using-patterns-in-nested-positions}

Активные паттерны допустимы **везде, где допустим любой паттерн** — не только
на верхнем уровне `match`:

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

Они сочетаются с деструктуризацией, `let else`, цепочками `if let` и
потоковыми паттернами.

## Взаимодействие с ограничителями {#interaction-with-guards}

Активные паттерны заменяют большинство случаев использования ограничителей `if` в ветвях `match`. Эти
две формы взаимозаменяемы, но несут разный смысл:

```verum
// Форма с ограничителем: условие ситуативно и локально для этой ветви.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Форма с активным паттерном: условие именовано, переиспользуемо и композиционно.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Отдавайте предпочтение активным паттернам, когда условие можно переиспользовать или оно встречается в
нескольких местах; для разовых проверок лучше подходят ограничители.

## Видимость {#visibility}

`public pattern` экспортируется как и любое другое объявление верхнего уровня. Приватные паттерны локальны для модуля. Активные паттерны всегда являются объявлениями верхнего уровня — блоки `implement` допускают функции, ассоциированные типы, константы и предложения доказательств, но не элементы `pattern` — поэтому паттерн, относящийся к обобщённому типу, объявляет свои собственные параметры типа:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Обобщённые паттерны {#generic-patterns}

Паттерны могут быть обобщёнными по типу объекта сопоставления:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Параметры типа объявляются с помощью обычного синтаксиса обобщений
(в угловых скобках).

## Полнота сопоставления {#exhaustiveness}

Активные паттерны **непрозрачны** для проверки полноты — компилятор
в общем случае не может доказать, что набор активных паттернов
покрывает все возможные случаи. Вы **обязаны** добавить ветвь по умолчанию `_ =>`, когда
активные паттерны являются единственными альтернативами:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // требуется, даже если Even и Odd логически покрывают Int
}
```

Тело `unreachable()` удаляется оптимизатором, если решатель может доказать полноту
ветвей внутри функции с `@verify(formal)` — см.
[DSL доказательств](/ru/docs/language/proof-dsl).

## Шпаргалка по объявлениям {#declaration-cheatsheet}

| Форма                                | Объявление                                                                | Использование при сопоставлении |
|--------------------------------------|---------------------------------------------------------------------------|---------------------------------|
| Тотальный, без параметров            | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                        |
| Тотальный, с параметрами             | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`             |
| Частичный, без параметров            | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`                    |
| Частичный, с параметрами             | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`            |
| Обобщённый частичный                 | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`                    |

## Грамматика {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* тотальный, без параметров *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* частичный, без параметров *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* с параметрами *)
```

## Смотрите также {#see-also}

- **[Паттерны](/ru/docs/language/patterns)** — полная грамматика паттернов.
- **[Деструктуризация](/ru/docs/language/destructuring)** — формы паттернов в связываниях.
- **[Тегированные литералы](/ru/docs/language/tagged-literals)** — `rx#"..."`, естественный
  вход для `RegexMatch`.
