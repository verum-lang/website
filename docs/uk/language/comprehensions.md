---
sidebar_position: 26
title: "Вирази включення"
description: "Вирази включення для списків, потоків, відображень, множин і генераторів з уніфікованим синтаксисом клауз."
locale: "uk"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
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

```text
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

Лінивий синтаксис включення за запитом (pull-based; також підтримує явний `yield`, як у `stream[yield n for n in source]`). Вираз перевіряється з типом `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Поточні обмеження потокових включень stream[...]"}
У поточному перевірнику типів потокове включення `stream[...]` має узагальнений тип `Stream<T>`, для якого безпосередньо ще не підключені комбінатори `StreamExt` (`take`, `collect`, `next`, …) та реалізація `Iterator`:

- Виклик `.collect()`, `.take()` або `.next()` на значенні `stream[...]` відхиляється з помилкою `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Ітерація по значенню `stream[...]` за допомогою `for` відхиляється з помилкою `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Для робочих асинхронних потоків із комбінаторами (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …) створюйте конкретний потік за допомогою конструкторів із `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) та протоколів `Stream` / `StreamExt`.
:::

Потокові включення приймають будь-яке ітероване джерело або `Stream<T>`, наприклад рядки з тексту:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Див. [`stdlib/async`](/uk/docs/stdlib/async) для комбінаторів `Stream` та `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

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

:::caution{title="Клауза let має бути неспростовною — вона не фільтрує"}

Клауза `let` у виразі включення зв'язується один раз для кожного рядка й має
завжди збігатися. Запис спростовного кваліфікованого патерна варіанта на кшталт
`let Maybe.Some((_, domain)) = email.split_once(&"@")` відхиляється на етапі
компіляції з помилкою `error<E429>: a qualified variant pattern cannot bind in
a comprehension's 'let' clause — the clause binds once per row and must always
match`.

Спершу фільтруйте клаузою `if`, а потім зв'язуйте через `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` спершу фільтрує, потім `let` зв'язує знайдене значення.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Генератори — `gen{expr for ... }` {#generators-gen-expr-for}

Найлінивіша з контейнерних форм — без матеріалізації, без обв'язки потоків,
лише протокол ітератора. Вираз `gen{…}` обчислюється в `Generator<T>`;
функція може повертати його під цим конкретним іменем або приховати за
канонічним екзистенціальним синтаксисом типу повернення
`some I: Iterator<Item = T>` (граматика також приймає `implement Protocol`
та `impl Protocol` для статичних типів протоколів, тоді як `some` є
ідіоматичною екзистенціальною формою; див.
[Узагальнення → Екзистенціальні типи](/uk/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Споживайте генератор через протокол ітератора (або приховуйте його за
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Поточне обмеження виразів gen{...}"}
Хоча `core.async.generator.Generator<T>` реалізує `Iterator`, узагальнений тип
`Generator<T>`, виведений для виразу `gen{...}`, поки що не підключає
диспетчеризацію методів `Iterator` у перевірнику типів: виклик `.collect()` або
`.next()` дає `error<E400>`, а обхід циклом `for` дає `error<E405>`. Для
працездатних лінивих ітераторів використовуйте конструктори з
`core.async.generator` (`Generator.from_fn`, `generator_from_fn`,
`generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) або визначайте функцію-генератор (`fn*`).
:::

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

Потокові літерали приймаються парсером (`stream_literal_expr`) і мають
пониження до VBC, однак автономне виведення типів для потокових літералів
наразі потребує додаткового контексту типів. Для працездатних потоків
використовуйте конструктори з `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; див. [`stdlib/async`](/uk/docs/stdlib/async)).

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
