---
sidebar_position: 24
title: Итераторы
description: "Протокол Iterator, ленивые адаптеры, терминаторы и правила работы со ссылками, определяющие, сколько звёздочек требуется параметру замыкания."
locale: "ru"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/ru/docs/language/iterators"
---

# Итераторы {#iterators}

Итератор — это любой тип, реализующий метод `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Всё остальное на этой странице — адаптеры, терминаторы, циклы `for`, включения — построено поверх этого единственного метода. Тип, реализующий его, получает весь интерфейс автоматически через методы по умолчанию протокола.

## Быстрый старт {#quick-start}

Управляйте шаговым итератором с состоянием, возвращающим `Maybe`, с помощью
`while let` наряду с заимствующим циклом `for` по `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Получение итератора {#getting-one}

Метод `iter()` на коллекции создаёт итератор, который **заимствует** элементы:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

Это важнее, чем кажется на первый взгляд, и раздел о [ссылках](#references-and-how-many-stars) ниже стоит прочитать первым, если замыкание не проходит проверку типов.

## Ленивые адаптеры против энергичных методов {#lazy-adapters-vs-eager-methods}

Verum предоставляет оба варианта, и различие видно по типу:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` создаёт небольшую запись с исходным итератором и замыканием. Ни один элемент ещё не прочитан. `xs.map(f)` сразу проходит по списку и возвращает новый.

Выбирайте ленивую форму, когда строите цепочку — она объединяет всю цепочку в один проход без промежуточных аллокаций:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Выбирайте энергичную форму, когда вам нужен сам контейнер и объединять нечего. `xs.map(f)` явно выражает это намерение и обходится без адаптера.

Цепочка ничего не делает, пока **терминатор** не запросит значение. `count`, `sum`, `fold`, `collect`, `any`, `for` — именно они приводят её в действие. Без терминатора цепочка остаётся просто значением в переменной.

## Ссылки и сколько нужно звёздочек {#references-and-how-many-stars}

`iter()` выдаёт `&T`, поэтому для `List<Int>` типом `Self.Item` будет `&Int`. Отсюда следуют два правила, которые вместе объясняют каждую `*` в коде:

**Арифметика видит сквозь ссылку.** Замыкание, принимающее `Self.Item`, получает `&Int`, и арифметика читает само значение:

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Предикаты принимают ссылку на элемент**, на один уровень глубже. `filter`, `any`, `all`, `find` и `position` объявлены как `fn(&Self.Item) -> Bool`. При вызове напрямую на `xs.iter()` типом `Self.Item` является `&Int`, поэтому их параметр имеет тип `&&Int`, и для сравнения нужны обе звёздочки (тогда как после `.map(|x| x + 1)` типом `Self.Item` становится владеемый `Int`, поэтому `.filter(|x| *x > 12)` требует только одной звёздочки):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | не `*n` и не `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Правило для запоминания: **замыкания-преобразования принимают элемент, замыкания-предикаты принимают ссылку на него.** Если сравнение не компилируется, добавьте звёздочку; если всё равно не компилируется — вы на стороне преобразования и нужно одну убрать.

Явная `*` всегда допустима там, где нужно значение, и помогает читаемости в плотных выражениях:

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**Вывод также видит сквозь ссылку.** Извлечение элемента в `match` связывает `&Int`, и как f-строка, так и явная `*` читают значение, а не адрес:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

То же верно и для записи: `p.x` на связанном `&Point` читает поле без звёздочки.

## Адаптеры {#adapters}

Каждый возвращает новый ленивый итератор. Все они комбинируются друг с другом и с любым терминатором.

| Адаптер | Выдаёт |
|---|---|
| `map(f)` | `f`, применённую к каждому элементу |
| `filter(p)` | элементы, для которых `p` истинен — `p` принимает `&Item` |
| `filter_map(f)` | элементы, для которых `f` вернула `Maybe.Some` |
| `flat_map(f)` / `flatten()` | каждый элемент преобразован в итератор и развёрнут |
| `take(n)` | первые `n` элементов |
| `skip(n)` | всё после первых `n` элементов |
| `take_while(p)` | элементы до первого отказа `p` |
| `skip_while(p)` | элементы начиная с первого отказа `p` |
| `step_by(n)` | каждый `n`-й элемент |
| `enumerate()` | пары `(index, item)` |
| `zip(other)` | пары, останавливаясь по более короткой стороне |
| `chain(other)` | сначала этот итератор, затем другой |
| `rev()` | в обратном порядке — требует `DoubleEndedIterator` |
| `peekable()` | добавляет `peek()` / `peek_mut()` для просмотра без извлечения |
| `inspect(f)` | элементы без изменений, вызывая `f` на каждом |
| `dedup()` | элементы со свёрнутыми подряд идущими дубликатами |
| `copied()` / `cloned()` | владеемые значения из итератора по `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Терминаторы {#terminators}

Каждый потребляет итератор и возвращает значение.

| Терминатор | Возвращает |
|---|---|
| `count()` | количество элементов (`Int`) |
| `sum()` / `product()` | сумму / произведение (`Self.Item`, без параметра типа; также есть `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | левую свёртку элементов с помощью `f` |
| `reduce(f)` | как `fold`, с первым элементом в качестве начального — `Maybe<Self.Item>` |
| `collect()` | контейнер, реализующий `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, с коротким замыканием |
| `find(p)` / `position(p)` | первое совпадение / его индекс — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | два контейнера — элементы, удовлетворяющие `p`, и остальные |
| `for_each(f)` | ничего; вызывает `f` для каждого элемента |

`collect` должен знать, какой контейнер строить. Аннотируйте связывание (`let doubled: List<Int> = ...collect();`) или укажите тип контейнера в вызове внутри выражения вроде `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` следует тому же правилу — два результирующих контейнера задаются аннотацией связывания:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Циклы `for` {#for-loops}

Цикл `for` связывает каждый элемент с объявленным типом `Item`. Для коллекции `IntoIterator.IntoIter` задаёт итератор, производящий эти элементы. В обобщённом коде вызывающая сторона должна обеспечить ограничения выбранной реализации. Например, перебор `BTreeMapIter<K, V>` требует `K: Ord` и выдаёт `(&K, &V)`.

Цикл по разделяемому срезу `&[T]` выдаёт `&T`, указывающие в исходное хранилище. Цикл по `&mut [T]` предоставляет доступ на запись к каждому слоту через `&mut T`. Досрочный выход из цикла сохраняет все элементы у их владельца. Если сам слот хранит ссылку, разделяемый цикл заимствует этот слот как `&&T`.

Для списка целых чисел итератор поддерживает арифметику над элементами.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Написание собственного итератора {#writing-your-own}

Реализуйте `next`, и остальная поверхность появится автоматически:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Тип, который также можно обходить с конца, реализует `DoubleEndedIterator`, расширяющий `Iterator` (`extends Iterator`) и добавляющий `next_back`. Именно этого требует `rev()`.

## Текущее ограничение {#current-limitation}

Вызов `rev()` **после** адаптера в настоящее время не сохраняет преобразование адаптера:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` на неадаптированном итераторе (или применённый **до** `map`) работает как ожидается:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Та же проблема затрагивает любой пользовательский `DoubleEndedIterator`, чей `next_back` вызывает метод в цепочке сразу на `self.iter.next_back()`. Связывание промежуточного результата с аннотированной локальной переменной служит надёжным обходным решением:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## См. также {#see-also}

- **[Выражения включения](/ru/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` и `gen{...}`.
- **[Функции-генераторы](/ru/docs/language/functions#generator-functions)** — `fn*` и `async fn*` с `yield`.
- **[`core.collections`](/ru/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` и методы итераторов коллекций.
