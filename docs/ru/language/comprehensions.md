---
sidebar_position: 26
title: Выражения включения
description: Выражения включения для списков, потоков, отображений, множеств и генераторов с единым синтаксисом клауз.
locale: "ru"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/ru/docs/language/comprehensions"
---

# Выражения включения {#comprehensions}

В Verum существует пять форм выражений включения, и все они используют одну
и ту же грамматику клауз. Различается только **контейнер** — то, что
возвращает выражение.

| Форма                             | Синтаксис                              | Тип результата      |
|-----------------------------------|----------------------------------------|---------------------|
| Включение списка                  | `[expr for p in iter …]`               | `List<T>`           |
| Потоковое включение               | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Включение отображения             | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Включение множества               | `set{expr for p in iter …}`            | `Set<T>`            |
| Выражение-генератор               | `gen{expr for p in iter …}`            | экзистенциальный `Iterator<T>` (`some I: Iterator<Item = T>`) |

Грамматика клауз у них общая:

```text
for pattern in iterable         // извлечение элементов
let pattern [: Type] = expr     // связывание промежуточного значения
if condition                    // фильтрация
```

После первого `for` можно объединять в цепочку любое количество клауз в любом порядке.

Энергичный список, массив фиксированной длины, отображение или множество могут хранить ссылки. Каждая ссылка сохраняет время жизни того хранилища, на которое она указывает, в том числе когда клауза `let` даёт ей новое имя. Функция может возвращать ссылки во входной срез, пока вызывающий код сохраняет этот срез живым. Ссылка на локальную переменную или на значение отдельной итерации становится недействительной, когда её владелец выходит из области видимости.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Списки — `[expr for ... ]` {#lists-expr-for}

Включение списка вычисляется энергично. По умолчанию его результатом является `List<T>`. Если ожидаемым типом выступает массив фиксированной длины, то один нефильтрованный полуоткрытый диапазон может задать его точную длину. Например, `let sequence: [Int; 3] = [i for i in 1..4];` сохраняет значения 1, 2 и 3. Диапазон `0..N` также соответствует типу `[T; N]`, когда `N` — тот же самый константный параметр. Граница времени выполнения или фильтр не позволяют определить длину массива.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Компилятор унифицирует тип выражения, чтобы определить тип элемента;
если вывод типов не справляется, добавьте аннотацию типа к целевому
связыванию для устранения неоднозначности.

## Потоки — `stream[expr for ...]` {#streams-stream-expr-for}

Ленивый синтаксис включения по запросу (pull-модель; также допускается явный `yield`, как в `stream[yield n for n in source]`). Выражение проверяется с типом `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Текущие ограничения потоковых включений stream[...]"}
В текущем проверщике типов потоковое включение `stream[...]` имеет обобщённый тип `Stream<T>`, для которого напрямую ещё не подключены комбинаторы `StreamExt` (`take`, `collect`, `next`, …) и реализация `Iterator`:

- Вызов `.collect()`, `.take()` или `.next()` на значении `stream[...]` отклоняется с ошибкой `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Итерация по значению `stream[...]` с помощью `for` отклоняется с ошибкой `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Для рабочих асинхронных потоков с комбинаторами (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …) создавайте конкретный поток с помощью конструкторов из `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) и протоколов `Stream` / `StreamExt`.
:::

Потоковые включения принимают любой итерируемый источник или `Stream<T>`, например строки текста:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Смотрите [`stdlib/async`](/ru/docs/stdlib/async) для ознакомления с
комбинаторами `Stream` и `StreamExt` (`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Отображения — `{key: val for ... }` {#maps-key-val-for}

Создаёт `Map<K, V>`. Отличается от литерала отображения наличием
ключевого слова `for` после выражения значения.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Меняем ключи и значения местами:
let inverse = {v: k for (k, v) in original};
```

Сначала вычисляется выражение ключа, затем значение; дублирующиеся ключи
обрабатываются согласно задокументированному поведению отображения (см.
[`stdlib/collections`](/ru/docs/stdlib/collections)).

## Множества — `set{expr for ... }` {#sets-set-expr-for}

Префикс `set` устраняет неоднозначность с блоком и литералом отображения.
Создаёт `Set<T>`.

```verum
// `split_once` возвращает `Maybe<(Text, Text)>` — две половины по обе стороны
// от разделителя. Метода `Text.after_at` не существует.
//
// Клауза — это `if <expression>`, `let <pattern> = <expression>` или ещё один
// `for` (грамматика: `comprehension_clause`). Конструкции `if let` нет: проверка
// и связывание — это две отдельные клаузы именно в таком порядке.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Клауза let должна быть неопровержимой — она не фильтрует"}

Клауза `let` в выражении включения связывается один раз на элемент и должна
совпадать всегда. Использование опровержимого квалифицированного паттерна
варианта вроде `let Maybe.Some((_, domain)) = email.split_once(&"@")`
отклоняется на этапе компиляции с ошибкой `error<E429>: a qualified variant
pattern cannot bind in a comprehension's 'let' clause — the clause binds once
per row and must always match`.

Сначала фильтруйте с помощью клаузы `if`, а затем связывайте через `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` сначала фильтрует, затем `let` связывает найденное значение.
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

## Генераторы — `gen{expr for ... }` {#generators-gen-expr-for}

Самая ленивая из контейнерных форм — без материализации и без потоковой
обвязки, только протокол итератора. Выражение `gen{…}` вычисляется в
`Generator<T>`; функция может возвращать его под этим конкретным именем
либо скрывать за каноническим экзистенциальным типом возвращаемого значения
`some I: Iterator<Item = T>` (грамматика также допускает `implement Protocol`
и `impl Protocol` для статических типов протокола, но идиоматической
экзистенциальной формой является `some`; см.
[Обобщения → Экзистенциальные типы](/ru/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Потребляйте генератор через протокол итератора (или скрывайте его за
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Текущее ограничение выражений gen{...}"}
Хотя `core.async.generator.Generator<T>` реализует `Iterator`, обобщённый тип
`Generator<T>`, выводимый для выражения `gen{...}`, пока не связывает
диспетчеризацию методов `Iterator` в проверщике типов: вызов `.collect()` или
`.next()` выдаёт `error<E400>`, а обход циклом `for` выдаёт `error<E405>`.
Для работающих ленивых итераторов используйте конструкторы из
`core.async.generator` (`Generator.from_fn`, `generator_from_fn`,
`generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) или определяйте функцию-генератор (`fn*`).
:::

Замечание о парсере: непосредственно в позиции итерируемого объекта
(`for v in gen{…}`) символ `{` воспринимается как начало тела цикла —
предварительно свяжите генератор через `let` или заключите его в скобки
`(gen{…})`. Это то же самое правило разрешения неоднозначности, что и для
литералов записей в условиях `if`.

Выражение-генератор — простейший способ вернуть итератор, не объявляя
именованный тип итератора. Для итераторов с сохранением состояния — содержащих
точки `yield` — объявляйте вместо этого функцию-генератор (`fn*`). См.
**[Генераторы в функциях](/ru/docs/language/functions#generator-functions)**.

## Клаузы в деталях {#clauses-in-detail}

### Клауза `for` {#for-clause}

Включение списка использует тот же итератор и тип элементов, что и цикл `for`. Итерация по заимствованному списку предоставляет доступ к каждому элементу по ссылке, поэтому выражение может обращаться к его полям, пока вызывающий код сохраняет владение списком.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Несколько клауз `for` образуют вложенные циклы (крайняя слева — самая внешняя):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Декартово произведение xs × ys
```

### Клауза `let` {#let-clause}

Связывает промежуточное значение — позволяет избежать повторного вычисления
в теле выражения и последующих клаузах:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Клауза `if` {#if-clause}

Выполняет фильтрацию. Запускается после того, как все предшествующие
клаузы `for`/`let` попадают в область видимости:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // круг радиуса r
```

## Потоковые литералы {#stream-literals}

Помимо выражений включения, для потоков предусмотрен **литеральный**
синтаксис для распространённых форм:

```verum
let fives  = stream[5, 5, 5, ...];       // бесконечный цикл из 5
let nats   = stream[0, 1, 2, ...];       // распознанная закономерность: 0, 1, 2, 3, ...
let counts = stream[0..];                // бесконечный возрастающий диапазон
let lazy_r = stream[0..100];             // ленивый полуинтервал [0, 100)
let inc    = stream[0..=100];            // ленивый отрезок [0, 100]
```

Потоковые литералы принимаются парсером (`stream_literal_expr`) и имеют
понижение в VBC, но самостоятельный вывод типов для потоковых литералов в
настоящее время требует дополнительного контекста типов. Для работающих
потоков используйте конструкторы из `core.async.stream` (`iter`,
`stream_once`, `stream_empty`, `stream_repeat`, `stream_repeat_n`,
`stream_from_fn`, `stream_unfold`, `interval`; см.
[`stdlib/async`](/ru/docs/stdlib/async)).

## Потоковые паттерны {#stream-patterns}

Дополнением к потоковым литералам и включениям служит **сопоставление
с образцом** по префиксам потока:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` — идентификатор, захватывающий оставшуюся часть потока
(по-прежнему ленивую). `stream[...all]` связывает весь поток без его
потребления.

Потоковые паттерны потребляют элементы **лениво**: `stream[a, b, ...rest]`
извлекает ровно два значения и оставляет `rest` доступным для дальнейшей
итерации.

## Десахаризация (для любознательных) {#desugaring-for-the-curious}

Выражение включения эквивалентно вложенным вызовам на нижележащем
протоколе итератора. Например:

```verum
[f(x) for x in xs if p(x)]
```

десахаризуется в:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Для несписочных контейнеров (`Stream`, `Map`, `Set` и экзистенциального
`some I: Iterator`) компилятор порождает вложенную форму напрямую.
Промежуточный `List` при этом не выделяется.

## Когда что выбирать {#when-to-choose-which}

| Если вам нужно                                           | Используйте              |
|----------------------------------------------------------|--------------------------|
| Готовая коллекция в памяти прямо сейчас                  | **включение списка**     |
| Бесконечные или ресурсоёмкие входные данные              | **потоковое включение**  |
| Структура для поиска по вычисляемым ключам               | **включение отображения**|
| Удаление дубликатов                                      | **включение множества**  |
| Итератор для передачи другому комбинатору                | **выражение-генератор**  |

## Грамматика {#grammar}

Из [справочника по грамматике](/ru/docs/reference/grammar-ebnf):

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

## Смотрите также {#see-also}

- **[Паттерны](/ru/docs/language/patterns)** — деструктуризация в клаузах `for`/`let`.
- **[Функции → генераторы](/ru/docs/language/functions#generator-functions)** — форма `fn*`.
- **[`stdlib/async`](/ru/docs/stdlib/async)** — API `Stream`.
- **[`stdlib/collections`](/ru/docs/stdlib/collections)** — `List`, `Map`, `Set`.
