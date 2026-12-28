---
title: "Колекції"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — ідіоми та рецепти для кожної операції."
locale: "uk"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/uk/docs/cookbook/collections"
---

# Колекції {#collections}

Стандартні колекції Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — мають узгоджену
семантично чесну схему іменування. Колекції реалізують
`IntoIterator`, `Clone`, `Debug`, `Eq` та `Default`, а також надають
ітератори `.iter()` / `.iter_mut()`.

Нормативний опис API кожного типу дивіться в
[`stdlib/collections`](/uk/docs/stdlib/collections).

## Створення {#constructing}

```verum
// Порожній
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Літерал та явний конструктор
let xs = [1, 2, 3, 4, 5];                    // списковий літерал
let ys = [0; 10];                             // 10 копій 0
let zs = List.from([1, 2, 3]);               // явний конструктор із масиву

// З ітератора
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Конструктор із місткістю
let big: List<Int> = List.with_capacity(1024);

// Із діапазону
let r: List<Int> = (0..100).collect();
```

Аналогічно для `Map`, `Set` тощо:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Доступ {#access}

Форми викликів нижче — це уривки довідника API, а не самостійні програми.

```verum
xs[0]                                // панікує при виході за межі (OOB)
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // панікує, якщо ключ відсутній
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Віддавайте перевагу `.get` перед `[]`, коли індекс або ключ може бути відсутнім — `.get`
повертає `Maybe` і лаконічно переривається через `?`.

### Значення Map і змінний доступ {#map-values-and-mutable-access}

`get` приймає ключ за значенням. Його результат `Maybe<V>` не є запозиченням
сховища мапи, хоча посилання всередині `V` усе одно можуть створювати
псевдоніми інших об’єктів. `get_mut` приймає запозичений ключ і повертає
змінне посилання на наявну комірку значення. Утримуйте це запозичення в
межах часу життя мапи та завершуйте його до вставок, видалень, очищення,
зміни місткості чи іншої перебудови таблиці. Синтаксис запозичення не
гарантує виявлення кожного інвалідованого посилання.

Повний приклад нижче зіставляє скалярне значення, повернуте `get`, із
записом через `get_mut`. Він виконується під інтерпретатором; нативний AOT
та інші операції Map мають окремі
[обмеження підтримки](/uk/docs/stdlib/collections#map-support).

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## Модифікація {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); змінює порядок

map.insert(key, value) -> Maybe<V>  // повертає старе значення
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true, якщо щойно вставлено
set.remove(value) -> Bool           // true, якщо елемент був присутній
```

## API записів (entry API) {#the-entry-api}

**API записів (entry API)** — це форма, яку стандартна бібліотека оголошує
для операції «вставити або оновити»:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Один пошук замість зв’язки `.contains_key + .get + .insert`.

:::warning

**Відоме обмеження:** реалізація entry API в інтерпретаторі є неповною.
Вона може давати збій як на заповнених мапах, так і на порожніх.
Інтерпретатор використовує окреме представлення записів `Map`, яке вихідні
методи на кшталт `entry`, `get_key_value` та `remove_entry` не можуть
надійно читати. Наведені тут фрагменти з entry описують оголошений API;
вони не є підтримуваними рецептами. Поточні межі бекенда дивіться у
[Підтримка Map](/uk/docs/stdlib/collections#map-support).

Базові операції пошуку й оновлення обробляються шляхом виконання (runtime)
інтерпретатора; успішний пошук не означає валідацію entry API.

Використовуйте явний пошук із подальшою вставкою:

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

Це коштує повторного пошуку, але обходить неповний entry API.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Зіставлення зі зразком на записі:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Ітерація {#iteration}

Кожна колекція підтримує ітерацію:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - власний T (поглинає xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // власні (K, V) (поглинає map)
```

Для Map `iter_mut` та `values_mut` повертають запозичені значення, тоді як
`drain` видаляє записи й повертає власні пари `(K, V)`. Завершуйте роботу
ітераторів та активних запозичень перед зміною структури таблиці. Обмеження
ітераторів дивіться у [Підтримка Map](/uk/docs/stdlib/collections#map-support).

### Стек комбінаторів {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Групування є методом `List`, а не адаптером ітератора:
// `into_group_map` не існує. `group_by` повертає `Map<K, List<T>>` напряму,
// тож підрахунок — це `len()` для кожної групи.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Підрахунок {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Тут використовується entry API, тому діє те саме обмеження інтерпретатора,
що й у розділі [API записів (entry API)](#the-entry-api) вище; натомість
використовуйте `get_or` + `insert` усередині `fold`.

Або за допомогою генератора (comprehension):

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Дивіться [language/comprehensions](/uk/docs/language/comprehensions).)

## Групування {#grouping}

```verum
// `List.group_by(&self, key_fn)` — на самому списку, і вона вже
// повертає мапу. `into_group_map_by` не існує.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` містить дві вільні функції `group_by` окрім цього методу,
і вони відрізняються тим, що повертають: функція в `map.vr` приймає ітератор
і повертає `Map<K, List<T>>`, а функція в `list.vr` приймає `&List` і повертає
`List<(K, List<T>)>` — асоціативний список, а не мапу. Обирайте за потрібним
типом результату.

Або вручну:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Те саме обмеження, що й у [API записів (entry API)](#the-entry-api).
Прочитайте групу через `get_or`, додайте елемент через `push`, а потім
запишіть назад через `insert`.

## Сортування {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // стабільне, на місці
xs.sort_unstable();                   // швидше, нестабільне
xs.sort_by(|a, b| a.cmp(b));          // власний компаратор
xs.sort_by_key(|x| key(x));           // T → K

// Створити новий відсортований список:
let ys = xs.sorted();                 // клонування + сортування

// BTreeMap/BTreeSet уже впорядковані — ітерація за порядком ключів.
for (k, v) in &btree_map { ... }
```

### Топ-K {#top-k}

Для K найбільших елементів `BinaryHeap` працює за O(n log k), а не O(n log n):

```verum
// `BinaryHeap` уже постачається з `top_k` і `bottom_k`; це їхня
// форма, збережена тому, що її написання показує обгортку `Reverse`.
// У реальному коді використовуйте `heap.top_k(k)`.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` перетворює max-купу на min-купу. `BinaryHeap` (типово max) +
`Reverse` — це ідіоматичний підхід для топ-K.

## Дедуплікація {#deduplication}

```verum
// Зберігає порядок першої появи:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Невпорядковані унікальні елементи (гешований Set не зберігає порядок):
let unique: Set<Int> = xs.iter().cloned().collect();

// У відсортованому порядку:
xs.sort();
xs.dedup();                           // видалити послідовні дублікати

// За ключем:
xs.dedup_by_key(|x| x.id);
```

## Ковзні вікна та фрагменти {#sliding-windows-and-chunks}

На `List<T>` методи `windows` і `chunks` повертають нетерплячий (eager)
`List<List<T>>` (вимагаючи `T: Clone`). На зрізах (`&[T]`) вони повертають
ліниві ітератори `Windows<T>` і `Chunks<T>`, які видають `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Операції над множинами {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Усі чотири повертають `Set<T>` одразу — будуються негайно, а не як ліниве представлення.
// Тут немає ітератора для `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — початок і кінець {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // циклічний зсув
d.rotate_right(3);
```

## BTreeMap — упорядкована мапа {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Обмежений зріз через упорядковану ітерацію (BTreeMap.range очікує RangeBounds<K>,
// який вбудовані типи Range ще не реалізують):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 та 2
}
```

Використовуйте `BTreeMap`, коли вам потрібна **впорядкована ітерація** або
обхід відсортованих ключів (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (гешована) швидша для звичайного пошуку за ключем, але не підтримує порядок.

## Місткість і повторне виділення пам’яті {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // гарантувати місце ще для 500 елементів
xs.shrink_to_fit();                   // стиснути невикористану пам'ять
xs.shrink_to(100);                    // стиснути щонайменше до 100

let cap = xs.capacity();
let n = xs.len();
```

Попереднє виділення пам’яті дозволяє уникнути накладних витрат на повторне
гешування або перерозширення, коли кінцевий розмір відомий заздалегідь.

## Нотатки про розміщення в пам’яті {#memory-layout-notes}

Згідно з принципом [семантичної чесності](/uk/docs/foundations/semantic-honesty):

- `List<T>` може бути суцільним буфером, кільцевим буфером або rope —
  це обирається оптимізацією за профілем виконання (PGO). Не покладайтеся
  на конкретну внутрішню структуру.
- `Map<K, V>` може бути Swiss-table, B-деревом або ідеальним гешем.
- `Set<T>` під капотом є `Map<T, ()>`.
- `Deque<T>` та `BinaryHeap<T>` закріплюють свою реалізацію самою назвою.

Клауза `with [...]` — це **звуження повноважень (capability attenuation)**:
вона обмежує те, для чого значення можна використовувати (`Read`, `Write`,
`Network`, `FileSystem` або ваше власне повноваження), а не спосіб його
розміщення в пам’яті:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Для **конкретного** розміщення в пам’яті у семантичних типів немає жодного
перемикача. Для байто-орієнтованого FFI використовуйте
[упаковану конструкцію байтового буфера](../language/types.md#byte-buffers-and-ffi):
сам по собі тип на кшталт `[Byte; 64]` не визначає структуру розміщення
довільного повернутого значення. `@repr(C)` фіксує порядок полів запису
для FFI. Підтримуване
[перетворення масиву в список при поверненні](../language/types.md#returning-an-array-as-a-list)
виділяє сховище списку й копіює елементи; його результат не гарантує
суцільного сирого масиву байтів.

## Підводні камені {#pitfalls}

### `xs.remove(i)` має складність O(n) {#xs-remove-i-is-o-n}

Зсуває кожен наступний елемент. Для видалення за O(1), що не зберігає
порядок, використовуйте `.swap_remove(i)`.

### `map[key]` панікує за відсутності ключа {#map-key-panics-on-missing}

У виробничому коді використовуйте `.get(key)` та `match`/`?` замість
`map[key]`.

### Інвалідація ітераторів {#iterator-invalidation}

Зміна `List`/`Map` інвалідує запозичення в цю колекцію:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ПОМИЛКА КОМПІЛЯЦІЇ: &xs активне
```

Виведіть запозичення з області видимості або реструктуруйте код.

### Не викликайте `clone()` на колекції лише для читання {#don-t-clone-a-collection-to-read}

```verum
// Неправильно — клонує всю колекцію:
for x in xs.clone() { ... }

// Правильно:
for x in &xs { ... }
```

## Дивіться також {#see-also}

- **[`stdlib/collections`](/uk/docs/stdlib/collections)** — нормативний
  довідник API.
- **[`stdlib/base`](/uk/docs/stdlib/base)** — `Iterator`, адаптери.
- **[language/types](/uk/docs/language/types)** — типи колекцій у
  граматиці типів.
- **[Генератори (Comprehensions)](/uk/docs/language/comprehensions)** —
  генератори списків/мап/множин.
- **[Узагальнення (Generics)](/uk/docs/language/generics)** —
  параметризація за типами елементів колекції.
