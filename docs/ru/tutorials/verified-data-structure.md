---
sidebar_position: 3
title: Верифицированная структура данных
description: Реализуйте отсортированный список — и докажите инвариант сортировки с помощью SMT.
locale: "ru"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/ru/docs/tutorials/verified-data-structure"
---

# Верифицированная структура данных {#a-verified-data-structure}

**Время: 60 минут. Предварительные требования: [Типы-уточнения](/ru/docs/language/refinement-types),
[Постепенная верификация](/ru/docs/verification/gradual-verification).**

Мы построим `SortedList<T>` — список, для которого система типов гарантирует
упорядоченность. Компилятор доказывает, что каждое изменение сохраняет этот инвариант.

## 1. Тип {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Отсортированный список с типом-уточнением: каждая операция сохраняет
/// `xs[i] <= xs[i+1]`.
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Именованный предикат — отражаемый (reflectable) в SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

С этого момента `SortedList<T>` является уточнением типа `List<T>` —
компилятор требует, чтобы каждое значение этого типа удовлетворяло `is_sorted`.

## 2. Конструирование {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Истинно по пустоте: в пустом списке нет соседних пар.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Компилятор проверяет оба условия `ensures`. Кванторы над пустым множеством
доказываются мгновенно — первое доказательство занимает у решателя ~8 мс.

## 3. Вставка {#3-insertion}

Сложный случай. Нам нужно доказать, что вставка в правильную
позицию сохраняет отсортированность.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Вся основная работа приходится на инварианты. Каждая строка задаёт:
1. Индексы цикла находятся в допустимых границах.
2. Длина выходного списка равна сумме пройденных индексов.
3. Выходной список отсортирован на текущем шаге.
4. Каждый элемент выходного списка ≤ любого ещё не обработанного элемента
   из `a`.
5. То же самое для `b`.

Имея все пять инвариантов, решатель способен закрыть постусловие.
Без (4) и (5) он не сможет этого сделать — финальная вставка элементов оставила бы
отношение соседства недоказанным.

## 6. Тесты {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Тесты свойств особенно ценны для кода с типами-уточнениями —
они проверяют доказательства решателя на случайных входных данных.

## 7. Запуск {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal/smt-backend,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal/smt-backend,   9 ms)
   [verify] SortedList.merge       ✓ (formal/smt-backend, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
