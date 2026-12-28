---
sidebar_position: 3
title: Верифікована структура даних
description: Реалізуйте відсортований список — і доведіть інваріант впорядкованості за допомогою SMT.
locale: "uk"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/uk/docs/tutorials/verified-data-structure"
---

# Верифікована структура даних {#a-verified-data-structure}

**Час: 60 хвилин. Передумови: [Типи-уточнення](/uk/docs/language/refinement-types),
[Поступова верифікація](/uk/docs/verification/gradual-verification).**

Ми побудуємо `SortedList<T>` — список, впорядкованість якого гарантована системою типів. Компілятор доводить, що кожна мутація зберігає інваріант.

## Швидкий старт {#quick-start}

Запустіть базовий інваріант відсортованої вставки безпосередньо у `fn main()`,
перш ніж додавати формальні SMT-доведення:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Налаштування проєкту {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Створіть файл `src/sorted_list.vr`, як показано нижче, а потім запустіть `verum verify`, щоб закрити зобов’язання `@verify(formal)` (Примітка: `List<T>` також має вбудований метод `is_sorted(&self)` для перевірок під час виконання; тут ми визначаємо чистий вільний предикат, щоб SMT-розв'язувач міг напряму відобразити його).

## 1. Тип {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Відсортований список із типом-уточненням: кожна операція зберігає
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Іменований предикат — може відображатися в SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

На цьому етапі `SortedList<T>` є уточненням `List<T>` — компілятор вимагає, щоб кожне значення цього типу задовольняло `is_sorted`.

## 2. Побудова {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Порожньо-істинно (vacuously true): порожній список не має суміжних пар.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Компілятор перевіряє обидві умови `ensures`. Порожні квантори доводяться миттєво.

## 3. Вставка {#3-insertion}

Складний випадок. Нам потрібно довести, що вставка в правильну позицію зберігає впорядкованість.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point повертає перший індекс i такий, що out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Що має довести розв'язувач**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT-бекенд виводить це з:

1. `pos` задовольняє `∀ j < pos. xs[j] < x` та `∀ j ≥ pos. xs[j] ≥ x`
   (відображене визначення `partition_point`).
2. Початковий `xs` є відсортованим (із вхідного типу).
3. Розбір випадків за `i`: єдиний нетривіальний випадок — коли `i = pos - 1`
   або `i = pos`, де новий елемент є суміжним.

## 4. Видалення {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

Передумова `0 <= index < xs.len()` робить індексування безпечним; розв'язувач доводить, що видалення одного елемента зберігає впорядкованість (будь-яка суміжна пара, що залишилася, уже була впорядкованою парою у вхідному списку).

## 5. Злиття {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Основну роботу виконують інваріанти. Кожен цикл несе індуктивні факти,
необхідні для збереження як `is_sorted(&out)`, так і `out.len() == i + j`:
1. Індекси циклу залишаються в межах (`0 <= i <= a.len()`, `0 <= j <= b.len()`),
   а після виходу з основного циклу щонайменше один вхід вичерпано (`i == a.len() || j == b.len()`).
2. Довжина виходу дорівнює сумі спожитих індексів (`out.len() == i + j`).
3. Вихід наразі є відсортованим.
4. Кожен елемент у виході ≤ кожного ще не спожитого елемента
   з `a` (і з `b`, доки в `b` ще можуть залишатися елементи).

Обидва хвостові цикли також повинні зберігати інваріанти довжини та верхньої межі —
без них розв'язувач не може довести `result.len() == a.len() + b.len()`
або показати, що кожен доданий у хвіст елемент залишається ≥ попереднього максимуму `out`.

## 6. Тести {#6-tests}

`verum test` знаходить функції верхнього рівня з `@test` та `@property` у файлах `.vr`
під `tests/`. Створіть `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Зверніть увагу, що `insert_preserves_sort_forall` генерує звичайний `List<Int>`
і сортує його перед викликом `insert`. Виконавець `@property` виводить
обмежені генератори автоматично для числових уточнень `Int` (наприклад,
`Int{ it >= 0 && it <= 100 }`), тоді як структурні предикати колекцій на кшталт
`is_sorted(self)` при розміщенні безпосередньо на параметрі відкочуються до
необмеженої генерації — конструювання дійсного `SortedList<Int>` зі
згенерованого `List<Int>` гарантує, що кожен випадок вибірки задовольняє
передумову й чисто стискається.

## 7. Запуск {#7-run}

Запустіть формальну верифікацію через `verum verify`, а модульні тести й
тести властивостей — через `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Типово `@property` запускає 256 згенерованих випадків (налаштовується через
`[test].proptest_cases` у `verum.toml` або `@property(runs = ...)`).

## Усунення проблем {#troubleshooting}

Якщо верифікація `merge` триває > 5 с, спробуйте:

- Підвищити рівень до `@verify(thorough)` спеціально для `merge` — це запускає змагання доступних адаптерів розв'язувача та пошук доведень на основі тактик; спеціалізоване виведення для кванторів в адаптері часто працює швидше на вкладених `forall`.
- Розділити інваріанти 4 і 5 на окремі допоміжні предикати, які називають властивість суміжності.
- Дозволити кешу доведень зберігатися між запусками (увімкнено за замовчуванням), і перше повільне збирання не повториться.

## Чого ви навчилися {#what-you-learned}

- `SortedList<T>` як уточнення `List<T>`.
- Відображені предикати — чисті функції, що стають визначеннями SMT.
- Післяумови `where ensures`.
- Інваріанти циклів: **кожен** індуктивний крок має бути явно виписаний.
- `decreases` для доведення завершення.
- SMT-розв'язувач доводить інваріанти; ви їх формулюєте.

## Далі {#next}

- **[Доведення](/uk/docs/verification/proofs)** — коли SMT недостатньо, напишіть терм доведення.
- **[Маршрутизація SMT](/uk/docs/verification/smt-routing)** — як адаптери розв'язувача вирішують, що саме відправляти на доведення.
- **[Патерни уточнень](/uk/docs/cookbook/refinements)** — поширені ідіоми.
