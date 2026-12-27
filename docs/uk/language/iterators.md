---
sidebar_position: 24
title: "Ітератори"
description: "Протокол Iterator, ліниві адаптери, термінатори та правила посилань, які визначають, скільки зірочок потрібно параметру замикання."
locale: "uk"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/uk/docs/language/iterators"
---

# Ітератори {#iterators}

Ітератор — це будь-який тип, що реалізує метод `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Усе інше на цій сторінці — адаптери, термінатори, цикли `for`, генератори — побудоване на цьому єдиному методі. Тип, який реалізує його, отримує всю поверхню безкоштовно через стандартні методи протоколу.

## Швидкий старт {#quick-start}

Керуйте кроковим ітератором зі станом, що повертає `Maybe`, за допомогою `while let` разом із циклом
`for` із запозиченням по `&List<Int>`:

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

## Отримання ітератора {#getting-one}

`iter()` на колекції створює ітератор, який **позичає** елементи:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

Це важливіше, ніж здається спочатку, і розділ про [посилання](#references-and-how-many-stars) нижче варто прочитати першим, якщо замикання не проходить перевірку типів.

## Ліниві адаптери проти негайних методів {#lazy-adapters-vs-eager-methods}

Verum надає обидва варіанти, і різницю видно за типом:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` створює невеликий запис із вихідним ітератором і замиканням. Жодного елемента ще не оброблено. `xs.map(f)` одразу проходить по списку та повертає новий.

Обирайте ліниву форму, коли будуєте ланцюжок — вона об’єднує весь ланцюжок в один прохід без проміжних алокацій:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Обирайте негайну форму, коли потрібен сам контейнер і об’єднувати нічого. `xs.map(f)` чітко виражає цей намір і пропускає адаптер.

Ланцюжок нічого не виконує, доки **термінатор** не запитає значення. `count`, `sum`, `fold`, `collect`, `any`, `for` — саме вони приводять його в дію. Без термінатора ланцюжок лишається просто значенням у змінній.

## Посилання та скільки потрібно зірочок {#references-and-how-many-stars}

`iter()` видає `&T`, тому для `List<Int>` типом `Self.Item` буде `&Int`. Звідси випливають два правила, які разом пояснюють кожну `*` у коді:

**Арифметика бачить крізь посилання.** Замикання, що приймає `Self.Item`, отримує `&Int`, і арифметика читає значення:

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Предикати приймають посилання на елемент**, на один рівень глибше. `filter`, `any`, `all`, `find` і `position` оголошені як `fn(&Self.Item) -> Bool`. За прямого виклику на `xs.iter()` типом `Self.Item` є `&Int`, тож їхній параметр має тип `&&Int` і порівняння потребує обох зірочок (тоді як після `.map(|x| x + 1)` типом `Self.Item` стає власний `Int`, тому `.filter(|x| *x > 12)` потребує лише однієї зірочки):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | не `*n` і не `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Правило для запам’ятовування: **замикання-перетворення приймають елемент, замикання-предикати приймають посилання на нього.** Якщо порівняння викликає помилку, додайте зірочку; якщо помилка лишається — ви на боці перетворення і варто одну прибрати.

Явна `*` завжди дозволена там, де потрібне значення, і робить щільні вирази читабельнішими:

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**Виведення також бачить крізь посилання.** Отримання елемента в `match` зв’язує `&Int`, і як f-рядок, так і явна `*` читають значення, а не адресу:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Те саме стосується записів: `p.x` на зв’язаному `&Point` читає поле без зірочки.

## Адаптери {#adapters}

Кожен повертає новий лінивий ітератор. Усі вони комбінуються між собою та з будь-яким термінатором.

| Адаптер | Повертає |
|---|---|
| `map(f)` | `f`, застосовану до кожного елемента |
| `filter(p)` | елементи, для яких `p` істинний — `p` приймає `&Item` |
| `filter_map(f)` | елементи, для яких `f` повернула `Maybe.Some` |
| `flat_map(f)` / `flatten()` | кожен елемент перетворений на ітератор і розгорнутий |
| `take(n)` | перші `n` елементів |
| `skip(n)` | усе після перших `n` елементів |
| `take_while(p)` | елементи до першої хибності `p` |
| `skip_while(p)` | елементи починаючи з першої хибності `p` |
| `step_by(n)` | кожен `n`-й елемент |
| `enumerate()` | пари `(index, item)` |
| `zip(other)` | пари, зупиняючись на коротшому боці |
| `chain(other)` | спершу цей ітератор, потім інший |
| `rev()` | у зворотному порядку — потребує `DoubleEndedIterator` |
| `peekable()` | додає `peek()` / `peek_mut()` для перегляду без споживання |
| `inspect(f)` | елементи без змін із викликом `f` для кожного |
| `dedup()` | елементи зі згорнутими сусідніми дублікатами |
| `copied()` / `cloned()` | власні значення з ітератора по `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Термінатори {#terminators}

Кожен споживає ітератор і повертає значення.

| Термінатор | Повертає |
|---|---|
| `count()` | кількість елементів (`Int`) |
| `sum()` / `product()` | суму / добуток (`Self.Item`, без параметра типу; також є `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | ліве згортання елементів за допомогою `f` |
| `reduce(f)` | як `fold`, із першим елементом як початковим — `Maybe<Self.Item>` |
| `collect()` | контейнер, що реалізує `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, із коротким замиканням |
| `find(p)` / `position(p)` | перший збіг / його індекс — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | два контейнери — елементи, для яких `p` істинний, та решта |
| `for_each(f)` | нічого; викликає `f` для кожного елемента |

`collect` має знати, який контейнер будувати. Анотуйте зв’язування (`let doubled: List<Int> = ...collect();`) або вкажіть тип контейнера у виклику в контексті виразу на кшталт `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` дотримується того самого правила — обидва результуючі контейнери задаються анотацією зв’язування:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Цикли `for` {#for-loops}

Цикл `for` зв’язує кожен елемент з оголошеним типом `Item`. Для колекції `IntoIterator.IntoIter` називає ітератор, що виробляє ці елементи. В узагальненому коді викликач має забезпечити обмеження обраної реалізації. Наприклад, ітерація по `BTreeMapIter<K, V>` потребує `K: Ord` і видає `(&K, &V)`.

Цикл по спільному зрізу `&[T]` видає `&T`, що вказують на початкове сховище. Цикл по `&mut [T]` надає доступ на запис до кожного слота через `&mut T`. Достроковий вихід із циклу зберігає кожен елемент у його власника. Якщо сам слот містить посилання, спільний цикл позичає цей слот як `&&T`.

Для списку цілих чисел ітератор підтримує арифметику над елементами.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Написання власного ітератора {#writing-your-own}

Реалізуйте `next`, і решта поверхні з’явиться автоматично:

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

Тип, який також можна обходити з кінця, реалізує `DoubleEndedIterator`, що розширює `Iterator` (`extends Iterator`) і додає `next_back`. Саме цього вимагає `rev()`.

## Поточне обмеження {#current-limitation}

Застосування `rev()` **після** адаптера наразі не зберігає перетворення адаптера:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` на неадаптованому ітераторі (або застосований **до** `map`) працює очікувано:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Та сама форма стосується будь-якого користувацького `DoubleEndedIterator`, чий `next_back` ланцюжково викликає метод безпосередньо на `self.iter.next_back()`. Зв’язування проміжного результату з анотованою локальною змінною є надійним обхідним шляхом:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Дивіться також {#see-also}

- **[Вирази включення](/uk/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` та `gen{...}`.
- **[Функції-генератори](/uk/docs/language/functions#generator-functions)** — `fn*` та `async fn*` із `yield`.
- **[`core.collections`](/uk/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` та ітераторні методи колекцій.
