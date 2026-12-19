---
sidebar_position: 26
title: "Вирази включення"
description: "Вирази включення для списків, потоків, відображень, множин і генераторів з уніфікованим синтаксисом клауз."
locale: "uk"
canonicalId: "language/comprehensions"
canonicalSha256: "d547a4f6fbc5f582"
slug: "/uk/docs/language/comprehensions"
---

# Вирази включення {#comprehensions}

У Verum є п'ять форм виразів включення, і всі вони використовують спільну
граматику клауз. Єдине, що відрізняється — це **контейнер**, тобто те,
що породжує вираз.

| Форма                             | Синтаксис                              | Тип результату |
|-----------------------------------|----------------------------------------|----------------|
| Включення для списку              | `[expr for p in iter …]`               | `List<T>`      |
| Включення для потоку              | `stream[expr for p in iter …]`         | `Stream<T>`    |
| Включення для відображення        | `{key: val for p in iter …}`           | `Map<K, V>`    |
| Включення для множини             | `set{expr for p in iter …}`            | `Set<T>`       |
| Вираз-генератор                   | `gen{expr for p in iter …}`            | екзистенціальний `Iterator<T>` (`some I: Iterator<Item = T>`) |

Граматика клауз є спільною:

```verum
for pattern in iterable         // отримання елементів
let pattern [: Type] = expr     // зв'язування проміжного значення
if condition                    // фільтрація
```

Після першого `for` можна з'єднувати будь-яку кількість клауз у будь-якому порядку.

Енергійний список, фіксований масив, відображення або множина можуть зберігати
посилання. Кожне посилання зберігає час життя сховища, на яке воно посилається,
зокрема й тоді, коли клауза `let` дає йому нове ім'я. Функція може повертати
посилання у вхідний зріз, доки викликач тримає цей зріз живим. Посилання на
локальну змінну або на значення окремої ітерації втрачає чинність, щойно його
власник виходить з області видимості.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Списки — `[expr for ... ]` {#lists-expr-for}

Спискове включення обчислюється енергійно. Типовим результатом є `List<T>`.
Коли очікуваним типом є фіксований масив, один напіввідкритий діапазон без фільтрів
може задати його точну довжину. Наприклад, `let sequence: [Int; 3] = [i for i in 1..4];`
зберігає `1`, `2` і `3`. Діапазон `0..N` також узгоджується з `[T; N]`, коли `N` —
той самий константний параметр. Межа часу виконання або фільтр не можуть встановити
довжину масиву.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Компілятор уніфікує тип виразу, щоб визначити тип елемента; анотуйте
цільове зв'язування для усунення неоднозначності, якщо виведення типів не вдається.

## Потоки — `stream[expr for ...]` {#streams-stream-expr-for}

Лінивий, за запитом (pull-based). Повертає `Stream<T>`, який видає елементи
на вимогу. Використовуйте, коли вхідні дані нескінченні або великі.

```verum
// ОБМЕЖЕНЕ джерело та `collect()` — саме це працює сьогодні.
let primes = stream[n for n in 2..100 if is_prime(n)];
let found: List<Int> = primes.collect();       // -> List<Int>
```

:::caution{title="Три обмеження для `stream[...]`"}
**Без комбінаторів.** `primes.take(10)` відхиляється з помилкою `no method named
'take' found for type 'Stream<Int>'`, тож НЕОБМЕЖЕНЕ джерело —
`stream[n for n in 2..]` — неможливо обрізати до скінченного префікса, і воно
взагалі не має споживача. Натомість обмежуйте діапазон, як показано вище.

**Обмежувач має бути ВБУДОВАНИМ (INLINE).** `stream[n for n in 2..100 if even(n)]`,
який викликає вільну функцію, падає під час виконання з помилкою `Type mismatch in
call_closure: expected closure, got non-pointer`. Записаний вбудовано —
`if n % 2 == 0` — він дає правильну відповідь, а *спискове* включення
`[n for n in 2..100 if even(n)]` приймає функцію без проблем. Це стосується
саме пониження потоків.

**`collect()` потребує анотації типу зв'язування.** `let got = s.collect();`
відхиляється як не повністю визначений. Пишіть `let got: List<Int> =`.
:::

Потокові включення поєднуються з методами, що породжують потоки:

```verum
// `|> .method(args)` — реальний синтаксис (граматика: `pipe_method_call`), але
// `byte_stream` та `utf8_chunks` не існують — читач отримує рядки або з
// тексту, або з буферизованого читача, чий метод `lines()` походить із
// протоколу `BufRead`.
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Див. [`stdlib/async`](/uk/docs/stdlib/async) для комбінаторів `Stream`
(`take`, `filter`, `map`, `chunk`, `throttle`, …).

## Відображення — `{key: val for ... }` {#maps-key-val-for}

Створює `Map<K, V>`. Відрізняється від літерала відображення завдяки
ключовому слову `for` після виразу значення.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Поміняти місцями ключі/значення:
let inverse = {v: k for (k, v) in original};
```

Спочатку обчислюється вираз ключа, потім — значення; повторювані ключі
підпорядковуються задокументованій поведінці відображення (див.
[`stdlib/collections`](/uk/docs/stdlib/collections)).

## Множини — `set{expr for ... }` {#sets-set-expr-for}

Префікс `set` усуває неоднозначність із блоком та літералом відображення.
Створює `Set<T>`.

```verum
// `split_once` повертає `Maybe<(Text, Text)>` — половинки обабіч
// роздільника. Методу `Text.after_at` немає.
//
// Клауза — це `if <expression>`, `let <pattern> = <expression>` або ще один
// `for` (граматика: `comprehension_clause`). Конструкції `if let` тут немає:
// обмежувач і зв'язування — це дві клаузи саме в такому порядку.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Клауза `let` не фільтрує"}

`let Maybe.Some((_, domain)) = email.split_once(&"@")` розбирається — клауза
`let` приймає патерн — але рядок, чий патерн НЕ збігається, усе одно
породжується, а не відкидається. Фільтруйте клаузою `if`; зв'язуйте
клаузою `let`.

```verum
fn main() {
    let addresses = ["a@x.test", "b@y.test", "no-at-sign"];

    // Лише `let` — рядок без `@` зберігається.
    let unfiltered = set{
        domain
        for email in addresses
        let Maybe.Some((_, domain)) = email.split_once(&"@")
    };

    // Спочатку `if`, потім зв'язування — рядок без `@` відкидається.
    let filtered = set{
        pair.1
        for email in addresses
        if email.split_once(&"@") is Maybe.Some(_)
        let pair = email.split_once(&"@").unwrap()
    };

    print(unfiltered.len());   // 3
    print(filtered.len());     // 2
}
```

Перевірено через `verum run`: `3`, потім `2`.
:::

## Генератори — `gen{expr for ... }` {#generators-gen-expr-for}

Найлінивіша з контейнерних форм — без матеріалізації, без обв'язки потоків,
лише протокол ітератора. Вираз `gen{…}` обчислюється в `Generator<T>`;
функція може повертати його під цим конкретним іменем або приховати за
екзистенціальним `some I: Iterator<Item = T>` — у Verum немає цукру
`impl Trait` у позиції повернення, реальним ключовим словом є `some` (див.
[Узагальнення → Екзистенціальні типи](/uk/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Споживайте генератор як будь-який ітератор — проходьте його через `for`
або матеріалізуйте через `.collect()`:

```verum
let g = gen{ i * i for i in 0..5 };
let squares: List<Int> = g.collect();   // [0, 1, 4, 9, 16]
```

Одне зауваження щодо парсера: безпосередньо в позиції ітерованого об'єкта
(`for v in gen{…}`) символ `{` читається як початок тіла циклу — спершу
зв'яжіть генератор через `let` або візьміть у дужки `(gen{…})`. Це те саме
правило усунення неоднозначності, що й для літералів записів в умовах `if`.

Вираз-генератор — найпростіший спосіб повернути ітератор, не оголошуючи
іменований тип ітератора. Для ітераторів зі станом — тих, що мають точки
`yield` — натомість визначайте функцію-генератор (`fn*`). Див.
**[Генератори у функціях](/uk/docs/language/functions#generator-functions)**.

## Клаузи детально {#clauses-in-detail}

### Клауза `for` {#for-clause}

Спискове включення використовує той самий ітератор і тип елемента, що й цикл
`for`. Ітерація запозиченим списком позичає кожен елемент, тож вираз може
перевіряти його поля, поки викликач зберігає список у себе.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Кілька клауз `for` вкладаються (найлівіша — найзовнішня):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Декартів добуток xs × ys
```

### Клауза `let` {#let-clause}

Зв'язує проміжне значення — дає змогу уникнути повторного обчислення в тілі
та наступних клаузах:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Клауза `if` {#if-clause}

Фільтрує. Виконується після того, як усі попередні клаузи `for`/`let`
перебувають в області видимості:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // круг радіуса r
```

## Потокові літерали {#stream-literals}

Окрім виразів включення, потоки мають **літеральний** синтаксис для типових форм:

```verum
let fives  = stream[5, 5, 5, ...];       // нескінченний цикл із 5
let nats   = stream[0, 1, 2, ...];       // виявлений патерн: 0, 1, 2, 3, ...
let counts = stream[0..];                // нескінченний висхідний діапазон
let lazy_r = stream[0..100];             // лінивий [0, 100)
let inc    = stream[0..=100];            // лінивий [0, 100]
```

Потокові літерали розгортаються у виклики конструкторів зі [`stdlib/async`](/uk/docs/stdlib/async);
вони є суто зручним записом для `Stream.from_iter`, `Stream.range` та подібних.

## Потокові патерни {#stream-patterns}

Парним механізмом до потокових літералів і включень є **зіставлення з патерном**
на префіксах потоку:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` — це ідентифікатор, який захоплює решту потоку (все ще
ліниву). `stream[...all]` зв'язує весь потік без споживання.

Потокові патерни споживають елементи **ліниво**: `stream[a, b, ...rest]`
витягує рівно два значення й залишає `rest` доступним для подальшої ітерації.

## Розгортання синтаксичного цукру (для допитливих) {#desugaring-for-the-curious}

Вираз включення еквівалентний вкладеним викликам на базовому протоколі
ітератора. Наприклад:

```verum
[f(x) for x in xs if p(x)]
```

розгортається у:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Компілятор генерує вкладену форму безпосередньо для неспискових
контейнерів: `Stream`, `Map`, `Set` та екзистенціального
`some I: Iterator`. Проміжний `List` не виділяється.

## Коли що обирати {#when-to-choose-which}

| Якщо вам потрібно                                        | Використовуйте            |
|----------------------------------------------------------|---------------------------|
| Колекція в пам'яті просто зараз                          | **спискове включення**    |
| Нескінченні або дорогі вхідні дані                       | **потокове включення**    |
| Структура пошуку за обчисленими ключами                  | **включення відображення**|
| Дедуплікація                                             | **включення множини**     |
| Ітератор для передавання іншому комбінатору              | **вираз-генератор**       |

## Граматика {#grammar}

Із [довідника граматики](/uk/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Див. також {#see-also}

- **[Патерни](/uk/docs/language/patterns)** — деструктуризація в клаузах `for`/`let`.
- **[Функції → генератори](/uk/docs/language/functions#generator-functions)** — форма `fn*`.
- **[`stdlib/async`](/uk/docs/stdlib/async)** — API `Stream`.
- **[`stdlib/collections`](/uk/docs/stdlib/collections)** — `List`, `Map`, `Set`.
