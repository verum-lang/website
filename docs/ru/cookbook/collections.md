---
title: Коллекции
description: List, Map, Set, Deque, BinaryHeap, BTreeMap — идиомы и рецепты для каждой операции.
locale: "ru"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/ru/docs/cookbook/collections"
---

# Коллекции {#collections}

Стандартные коллекции Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — используют единую
семантически честную схему именования. Коллекции реализуют
`IntoIterator`, `Clone`, `Debug`, `Eq` и `Default`, а также
предоставляют итераторы `.iter()` / `.iter_mut()`.

Нормативное описание API каждого типа см. в
[`stdlib/collections`](/ru/docs/stdlib/collections).

## Создание {#constructing}

```verum
// Пустые
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Литерал и явный конструктор
let xs = [1, 2, 3, 4, 5];                    // литерал списка
let ys = [0; 10];                             // 10 копий нуля
let zs = List.from([1, 2, 3]);               // явный конструктор из массива

// Из итератора
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Конструктор с заданной ёмкостью
let big: List<Int> = List.with_capacity(1024);

// Из диапазона
let r: List<Int> = (0..100).collect();
```

Аналогично для `Map`, `Set` и т. д.:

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

Формы вызовов ниже — выдержки из справочника API, а не самостоятельные программы.

```verum
xs[0]                                // паникует при выходе за границы
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // паникует при отсутствии ключа
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Предпочитайте `.get` оператору `[]`, если индекс или ключ может отсутствовать — `.get`
возвращает `Maybe` и элегантно прерывается через `?`.

### Значения Map и изменяемый доступ {#map-values-and-mutable-access}

`get` принимает ключ по значению. Его результат `Maybe<V>` не является заимствованием
хранилища таблицы, хотя ссылки внутри `V` по-прежнему могут указывать на другие
объекты. `get_mut` принимает заимствованный ключ и возвращает изменяемую ссылку
на существующую ячейку значения. Удерживайте это заимствование в пределах времени жизни таблицы
и завершайте его до вставок, удалений, очистки, изменения ёмкости или
другой перестройки таблицы. Синтаксис заимствования не гарантирует обнаружения
каждой инвалидированной ссылки.

Полный пример ниже противопоставляет скалярное значение, возвращаемое `get`,
записи через `get_mut`. Он работает в интерпретаторе; нативный AOT
и другие операции `Map` имеют отдельные
[ограничения поддержки](/ru/docs/stdlib/collections#map-support).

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

## Изменение {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); нарушает порядок

map.insert(key, value) -> Maybe<V>  // возвращает старое значение
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true, если вставлено впервые
set.remove(value) -> Bool           // true, если присутствовало
```

## API записей (entry API) {#the-entry-api}

**Entry API** — это форма, объявленная стандартной библиотекой для
паттерна «вставить или обновить»:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Один поиск вместо цепочки `.contains_key + .get + .insert`.

:::warning

**Известное ограничение:** в интерпретаторе entry API реализован не полностью.
Он может давать сбой как на заполненных таблицах, так и на пустых. Интерпретатор
использует отдельное представление записей `Map`, которое исходные методы вроде
`entry`, `get_key_value` и `remove_entry` не могут надёжно читать.
Приведённые здесь фрагменты с `entry` описывают объявленный API; они не являются
поддерживаемыми рецептами. См. [поддержку Map](/ru/docs/stdlib/collections#map-support) для
актуальной границы бэкенда.

Базовые операции поиска и обновления обрабатываются путём времени выполнения
интерпретатора; успешный поиск не означает работоспособность entry API.

Используйте явный поиск с последующей вставкой:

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

Это стоит второго поиска и позволяет обойти неполный entry API.

:::

```verum
// or_insert, or_insert_with, or_default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// and_modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Сопоставление с образцом по записи:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Итерация {#iteration}

Каждая коллекция поддерживает итерацию:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - владеемый T (потребляет xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // владеемые (K, V) (потребляет map)
```

Для `Map` методы `iter_mut` и `values_mut` возвращают заимствованные значения, тогда как
`drain` удаляет элементы и возвращает владеемые пары `(K, V)`. Завершайте итераторы
и активные заимствования до изменения структуры таблицы. См.
[поддержку Map](/ru/docs/stdlib/collections#map-support) для ограничений итераторов.

### Стек комбинаторов {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Группировка — это метод самого `List`, а не адаптер итератора:
// метода `into_group_map` нет. `group_by` возвращает `Map<K, List<T>>` напрямую,
// поэтому подсчёт сводится к `len()` по каждой группе.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Подсчёт {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Здесь используется entry API, поэтому действует то же ограничение интерпретатора,
что и в разделе [API записей (entry API)](#the-entry-api) выше; используйте
вместо него `get_or` + `insert` внутри `fold`.

Либо через списковое включение (comprehension):

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(См. [language/comprehensions](/ru/docs/language/comprehensions).)

## Группировка {#grouping}

```verum
// `List.group_by(&self, key_fn)` — метод самого списка, и он сразу
// возвращает отображение. `into_group_map_by` не существует.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

В `core.collections` помимо этого метода есть две свободные функции `group_by`,
и они различаются возвращаемым типом: та, что в `map.vr`, принимает
итератор и возвращает `Map<K, List<T>>`, а та, что в `list.vr`, принимает
`&List` и возвращает `List<(K, List<T>)>` — ассоциативный список, а не
таблицу. Выбирайте по нужному типу результата.

Или вручную:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

То же ограничение, что и в разделе [API записей (entry API)](#the-entry-api). Прочитайте группу через `get_or`, вызовите `push`, затем вставьте её обратно через `insert`.

## Сортировка {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // стабильная, на месте
xs.sort_unstable();                   // быстрее, нестабильная
xs.sort_by(|a, b| a.cmp(b));          // пользовательский компаратор
xs.sort_by_key(|x| key(x));           // T → K

// Создать новый отсортированный список:
let ys = xs.sorted();                 // clone + sort

// BTreeMap/BTreeSet уже упорядочены — итерация идёт по порядку ключей.
for (k, v) in &btree_map { ... }
```

### Топ-K {#top-k}

Для K наибольших элементов `BinaryHeap` работает за O(n log k), а не за O(n log n):

```verum
// `BinaryHeap` уже предоставляет `top_k` и `bottom_k`; ниже показана их
// внутренняя схема, оставленная для понимания обёртки `Reverse`.
// В реальном коде используйте `heap.top_k(k)`.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` превращает max-кучу в min-кучу. `BinaryHeap` (по умолчанию
max-куча) + `Reverse` — идиоматичный способ найти топ-K.

## Дедупликация {#deduplication}

```verum
// С сохранением порядка первого появления:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Неупорядоченные уникальные элементы (хэш-множество Set не сохраняет порядок):
let unique: Set<Int> = xs.iter().cloned().collect();

// В отсортированном порядке:
xs.sort();
xs.dedup();                           // удаляет подряд идущие дубликаты

// По ключу:
xs.dedup_by_key(|x| x.id);
```

## Скользящие окна и чанки {#sliding-windows-and-chunks}

У `List<T>` методы `windows` и `chunks` возвращают энергично вычисляемый
`List<List<T>>` (требуется `T: Clone`). У срезов (`&[T]`) они возвращают
ленивые итераторы `Windows<T>` и `Chunks<T>`, выдающие `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Операции над множествами {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Все четыре возвращают готовый `Set<T>` — строятся энергично, без ленивого представления.
// Здесь нет итератора, к которому нужно дописывать `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — начало и конец {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // циклический сдвиг влево
d.rotate_right(3);                    // циклический сдвиг вправо
```

## BTreeMap — упорядоченная карта {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Ограниченный срез через упорядоченную итерацию (BTreeMap.range ожидает RangeBounds<K>,
// который встроенные типы Range пока не реализуют):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 и 2
}
```

Используйте `BTreeMap`, когда вам нужна **упорядоченная итерация** или обход
отсортированных ключей (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (хэш-таблица) быстрее для обычного поиска по ключу, но не сохраняет
порядок.

## Ёмкость и перераспределение памяти {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // гарантировать место ещё для 500 элементов
xs.shrink_to_fit();                   // освободить неиспользуемую память
xs.shrink_to(100);                    // сжать минимум до 100

let cap = xs.capacity();
let n = xs.len();
```

Предварительное выделение памяти позволяет избежать лишнего рехэширования и роста буфера,
когда итоговый размер известен заранее.

## Заметки о размещении в памяти {#memory-layout-notes}

Согласно принципу [семантической честности](/ru/docs/foundations/semantic-honesty):

- `List<T>` может быть непрерывным буфером, кольцевым буфером или rope —
  выбор делается при профильно-управляемой оптимизации. Не полагайтесь на конкретное
  размещение в памяти.
- `Map<K, V>` может быть Swiss-table, B-деревом или идеальной хэш-таблицей.
- `Set<T>` внутри устроен как `Map<T, ()>`.
- `Deque<T>` и `BinaryHeap<T>` фиксируют свою реализацию самим названием.

Оговорка `with [...]` означает ограничение **возможностей (capabilities)** — она сужает
разрешённые операции над значением (`Read`, `Write`, `Network`, `FileSystem` или
объявленная вами возможность), а не способ его размещения в памяти:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Для **конкретного** размещения в памяти у семантических типов нет переключателей. Используйте
[конструкцию упакованного байтового буфера](../language/types.md#byte-buffers-and-ffi)
для байт-ориентированного FFI: сам по себе тип вроде `[Byte; 64]` не гарантирует
схему хранения произвольного возвращаемого значения. `@repr(C)` фиксирует
порядок полей записи для FFI. Поддерживаемое
[преобразование массива в список при возврате](../language/types.md#returning-an-array-as-a-list)
выделяет память для списка и копирует элементы; его результат не гарантирует
непрерывного расположения сырых байтов.

## Подводные камни {#pitfalls}

### `xs.remove(i)` имеет сложность O(n) {#xs-remove-i-is-o-n}

Сдвигает все последующие элементы. Для удаления за O(1) без сохранения
порядка используйте `.swap_remove(i)`.

### `map[key]` паникует при отсутствии ключа {#map-key-panics-on-missing}

Используйте `.get(key)` и `match`/`?` вместо `map[key]` в продакшен-коде.

### Инвалидация итераторов {#iterator-invalidation}

Изменение `List`/`Map` делает недействительными заимствования в эту коллекцию:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ОШИБКА КОМПИЛЯЦИИ: ссылка &xs активна
```

Вынесите заимствование за пределы области видимости или перестройте код.

### Не вызывайте `clone()` у коллекции ради чтения {#don-t-clone-a-collection-to-read}

```verum
// Неверно — клонирует всю коллекцию:
for x in xs.clone() { ... }

// Верно:
for x in &xs { ... }
```

## См. также {#see-also}

- **[`stdlib/collections`](/ru/docs/stdlib/collections)** — нормативный
  справочник API.
- **[`stdlib/base`](/ru/docs/stdlib/base)** — `Iterator`, адаптеры.
- **[language/types](/ru/docs/language/types)** — типы коллекций в
  грамматике типов.
- **[Списковые включения](/ru/docs/language/comprehensions)** — включения для списков, отображений и множеств.
- **[Обобщения](/ru/docs/language/generics)** — параметризация по типам
  элементов коллекций.
