---
sidebar_position: 3
title: Верифікована структура даних
description: Реалізуйте відсортований список — і доведіть інваріант впорядкованості за допомогою SMT.
locale: "uk"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/uk/docs/tutorials/verified-data-structure"
---

# Верифікована структура даних {#a-verified-data-structure}

**Час: 60 хвилин. Передумови: [Типи-уточнення](/uk/docs/language/refinement-types),
[Поступова верифікація](/uk/docs/verification/gradual-verification).**

Ми побудуємо `SortedList<T>` — список, впорядкованість якого гарантована системою типів. Компілятор доводить, що кожна мутація зберігає інваріант.

## 1. Тип {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Відсортований список із типом-уточненням: кожна операція зберігає
/// `xs[i] <= xs[i+1]`.
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Іменований предикат — може відображатися в SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

На цьому етапі `SortedList<T>` є уточненням `List<T>` — компілятор вимагає, щоб кожне значення цього типу задовольняло `is_sorted`.

## 2. Побудова {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Порожньо-істинно (vacuously true): порожній список не має суміжних пар.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Компілятор перевіряє обидві умови `ensures`. Порожні квантори доводяться миттєво — перше доведення займає в розв'язувача ~8 мс.

## 3. Вставка {#3-insertion}

Складний випадок. Нам потрібно довести, що вставка в правильну позицію зберігає впорядкованість.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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

Передумова `0 <= index < xs.len()` робить індексування безпечним; розв'язувач доводить, що видалення одного елемента зберігає впорядкованість (будь-яка суміжна пара, що залишилася, уже була впорядкованою парою у вхідному списку).

## 5. Злиття {#5-merge}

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

Основну роботу виконують інваріанти. Кожен рядок кодує:
1. Індекси циклу перебувають у межах.
2. Довжина виходу дорівнює сумі спожитих індексів.
3. Вихід наразі є відсортованим.
4. Кожен елемент у виході ≤ кожного ще не спожитого елемента з `a`.
5. Те саме для `b`.

За наявності всіх п'яти інваріантів розв'язувач може довести післяумову. Без (4) і (5) — не зможе, оскільки додавання останнього елемента залишило б недоведену суміжність.

## 6. Тести {#6-tests}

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

Тести властивостей особливо цінні для коду з типами-уточненнями — вони перевіряють доведення розв'язувача на випадкових вхідних даних.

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
