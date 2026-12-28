---
sidebar_position: 3
title: Верифицированная структура данных
description: Реализуйте отсортированный список — и докажите инвариант сортировки с помощью SMT.
locale: "ru"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/ru/docs/tutorials/verified-data-structure"
---

# Верифицированная структура данных {#a-verified-data-structure}

**Время: 60 минут. Предварительные требования: [Типы-уточнения](/ru/docs/language/refinement-types),
[Постепенная верификация](/ru/docs/verification/gradual-verification).**

Мы построим `SortedList<T>` — список, для которого система типов гарантирует
упорядоченность. Компилятор доказывает, что каждое изменение сохраняет этот инвариант.

## Быстрый старт {#quick-start}

Запустите базовый инвариант сортированной вставки напрямую в `fn main()`,
прежде чем добавлять формальные доказательства SMT:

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

## Настройка проекта {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Создайте файл `src/sorted_list.vr`, как показано ниже, затем запустите `verum verify` для закрытия обязательств `@verify(formal)` (примечание: `List<T>` также предоставляет встроенный метод `is_sorted(&self)` для проверок во время выполнения; здесь мы определяем чистую свободную функцию-предикат, чтобы SMT-решатель мог отразить её напрямую).

## 1. Тип {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Отсортированный список с типом-уточнением: каждая операция сохраняет
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Именованный предикат — отражаемый (reflectable) в SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

С этого момента `SortedList<T>` является уточнением типа `List<T>` —
компилятор требует, чтобы каждое значение этого типа удовлетворяло `is_sorted`.

## 2. Конструирование {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Истинно по пустоте: в пустом списке нет соседних пар.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Компилятор проверяет оба условия `ensures`. Кванторы над пустым множеством
доказываются мгновенно.

## 3. Вставка {#3-insertion}

Сложный случай. Нам нужно доказать, что вставка в правильную
позицию сохраняет отсортированность.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point возвращает первый индекс i, такой что out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Что решателю необходимо доказать**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT-бэкенд выводит это из следующего:

1. `pos` удовлетворяет `∀ j < pos. xs[j] < x` и `∀ j ≥ pos. xs[j] ≥ x`
   (отражённое определение `partition_point`).
2. Исходный список `xs` отсортирован (следует из типа входного параметра).
3. Разбор случаев по `i`: единственный нетривиальный случай — когда `i = pos - 1`
   или `i = pos`, где новый элемент оказывается соседним.

## 4. Удаление {#4-removal}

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

Предусловие `0 <= index < xs.len()` делает индексацию безопасной;
решатель доказывает, что удаление одного элемента сохраняет отсортированность
(любая оставшаяся соседняя пара уже была упорядоченной парой во входном списке).

## 5. Слияние {#5-merge}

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

Вся основная работа приходится на инварианты. Каждый цикл несёт
индуктивные факты, необходимые для сохранения как `is_sorted(&out)`, так и
`out.len() == i + j`:
1. Индексы цикла остаются в допустимых границах (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`), и после выхода из основного цикла хотя бы один
   входной список исчерпан (`i == a.len() || j == b.len()`).
2. Длина выходного списка равна сумме пройденных индексов (`out.len() == i + j`).
3. Выходной список отсортирован на текущем шаге.
4. Каждый элемент выходного списка ≤ любого ещё не обработанного элемента
   из `a` (и из `b`, пока в `b` ещё могут оставаться элементы).

Оба хвостовых цикла также обязаны сохранять инварианты длины и верхней
границы — без них решатель не сможет закрыть
`result.len() == a.len() + b.len()` или доказать, что каждый добавленный
элемент хвоста остаётся ≥ предыдущего максимума в `out`.

## 6. Тесты {#6-tests}

`verum test` автоматически находит функции верхнего уровня `@test` и
`@property` в файлах `.vr` каталога `tests/`. Создайте
`tests/sorted_list_test.vr`:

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

Обратите внимание, что `insert_preserves_sort_forall` генерирует обычный
`List<Int>` и сортирует его перед вызовом `insert`. Исполнитель `@property`
автоматически выводит ограниченные генераторы для числовых уточнений `Int`
(таких как `Int{ it >= 0 && it <= 100 }`), тогда как структурные предикаты
коллекций вроде `is_sorted(self)` при размещении непосредственно на параметре
откатываются к неограниченной генерации — конструирование корректного
`SortedList<Int>` из сгенерированного `List<Int>` гарантирует, что каждый
тестовый пример удовлетворяет предусловию и чисто минимизируется (shrinks).

## 7. Запуск {#7-run}

Запустите формальную верификацию через `verum verify`, а модульные и
property-тесты — через `verum test`:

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

По умолчанию `@property` запускает 256 сгенерированных случаев (настраивается
через `[test].proptest_cases` в `verum.toml` или `@property(runs = ...)`).

## Устранение неполадок {#troubleshooting}

Если верификация `merge` занимает более 5 секунд, попробуйте:

- Повысить уровень до `@verify(thorough)` именно на `merge` — это запускает
  состязание доступных адаптеров решателя и поиск доказательства на основе тактик; специализированные
  алгоритмы работы с кванторами часто быстрее на вложенных `forall`.
- Вынести инварианты 4 и 5 в отдельные вспомогательные предикаты,
  дающие имя свойству соседства.
- Оставить включённым кэш доказательств между запусками (включён по умолчанию),
  и первая долгая сборка больше не повторится.

## Что вы изучили {#what-you-learned}

- `SortedList<T>` как уточнение `List<T>`.
- Отражённые предикаты — чистые функции, становящиеся SMT-определениями.
- Постусловия `where ensures`.
- Инварианты циклов: **каждый** шаг индукции должен быть выписан явно.
- `decreases` для доказательства завершения.
- SMT-решатель доказывает инварианты; вы их формулируете.

## Что дальше {#next}

- **[Доказательства](/ru/docs/verification/proofs)** — когда одного SMT недостаточно,
  напишите терм доказательства.
- **[Маршрутизация SMT](/ru/docs/verification/smt-routing)** — как адаптеры решателей
  определяют, что и куда отправлять.
- **[Паттерны уточнений](/ru/docs/cookbook/refinements)** — распространённые
  идиомы.
