---
sidebar_position: 32
title: Кванторы
description: "forall и exists — выражения с кванторами всеобщности и существования."
locale: "ru"
canonicalId: "language/quantifiers"
canonicalSha256: "a112f7ea48f5bb48"
slug: "/ru/docs/language/quantifiers"
---

# Кванторы {#quantifiers}

В Verum есть **полноправные выражения с кванторами** — `forall` и
`exists` — которые можно использовать везде, где ожидается выражение: внутри
уточнений, в предложениях `ensures` / `requires`, в проверках `@verify` и в
утверждениях теорем. Они **не являются** примитивами времени выполнения;
компилятор понижает их до SMT-термов для верификатора.

## Быстрый старт {#quick-start}

Объедините теорему о целых числах с квантором всеобщности и ограниченный предикат над коллекцией в одном запускаемом модуле:

```verum
/// Bounded universal check over a concrete list paired with a universally quantified theorem.
theorem all_nonneg_squares(n: Int)
    requires n >= -1000 && n <= 1000
    ensures n * n >= 0
{
    proof by auto
}

fn all_positive(xs: &List<Int>) -> Bool {
    for x in xs {
        if *x <= 0 { return false; }
    }
    true
}

fn main() {
    let xs = [2, 5, 9, 12];
    assert(all_positive(&xs));
    print(f"quantifiers check ok: all {xs.len()} elements positive");
}
```

## Три формы связывания {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

Грамматика объединяет три стиля:

### На основе типа — *множество задаётся типом* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Читается: «для каждого целого `x`, `x + 0 == x`», «существует число с
плавающей точкой `y`, для которого `y² = 2`».

### На основе коллекции — *множество задаётся значением* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Читается: «каждый элемент `xs` положителен», «в `users` есть
администратор».

Выражение коллекции должно реализовывать `IntoIterator`, а тип его элементов
выводится автоматически.

### Комбинированная форма — *явный тип, явная область* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Полезна, когда тип области значений неоднозначен (обобщения, литералы,
диапазоны срезов).

## Ограничители — `where Q(x)` {#guards-where-q-x}

Необязательное предложение `where` фильтрует область значений:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Семантически `forall x in S where Q(x). P(x)` означает `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` означает `∃ x∈S. Q(x) ∧ P(x)`.

## Несколько связываний {#multiple-binders}

Кванторы принимают список связываний, разделённых запятыми:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // в списке есть дубликат
```

Последующие связывания могут ссылаться на предыдущие — они вложены слева
направо:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // отсортированный массив
```

Эквивалентно явной вложенности `forall i. forall j. ...`.

## Где они разрешены {#where-they-are-allowed}

### В типах-уточнениях {#in-refinements}

Кванторы в уточнении `where` для типа ограничивают каждое значение этого типа напрямую, включая индексирование `self[i]` и многострочные списки связываний:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len() - 1. self[i] <= self[i + 1];

type UniqueIds is List<Int>
    where forall i in 0..self.len(),
                 j in 0..self.len()
                 where i != j. self[i] != self[j];
```

### В `requires` / `ensures` {#in-requires-ensures}

Пред- и постусловия функций:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### В `@verify` {#in-verify}

Проверки спецификаций на базе SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### В теоремах и леммах {#in-theorems-and-lemmas}

DSL доказательств регулярно использует их — см.
[proof-dsl](/ru/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Паттерны в роли связываний {#patterns-as-binders}

Связыванием выступает **паттерн**, а не только идентификатор, поэтому доступна
деструктуризация:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Это работает, потому что предложение связывания квантора использует
продукцию `pattern` из грамматики.

## Разделитель `.` {#the-separator}

Тело квантора предваряется точкой `.` (буквальным символом точки). Она
всегда обязательна — это устраняет неоднозначность разбора между списком
связываний и телом:

```verum
forall x: Int. x * 2 == x + x        // корректно
forall x: Int x * 2 == x + x         // ошибка разбора — нужна `.`
```

## Семантика и завершение работы {#semantics-and-termination}

Кванторы — это **чистая логика**: у них нет модели исполнения во время
выполнения. Verum не пытается их вычислять — он их проверяет.

- Для **конечной** коллекции (форма с `in`) SMT-решатель обычно развёртывает
  квантор в конъюнкцию или дизъюнкцию.
- Для **бесконечного** типа (например, `Int`) верификатор опирается на
  SMT-теорию (`QF_LIA`, `QF_NIA`, `QF_LRA`, массивы и т. д.) для доказательства
  цели.

Если SMT-маршрутизатор сдаётся, рассмотрите переход на `@verify(thorough)`
(параллельный портфель решателей) или напишите явное доказательство с помощью
[proof-dsl](/ru/docs/language/proof-dsl).

## Написание кванторов, решаемых SMT-решателем {#writing-quantifiers-that-the-smt-solver-can-solve}

Несколько практических правил:

1. **Предпочитайте ограниченные области.** `forall i in 0..n. ...` почти
   всегда проще для решателя, чем `forall i: Int. (0 <= i && i < n) => ...`.
2. **Упрощайте вложенные кванторы.** `forall i. exists j. P` сложнее, чем
   `exists j. forall i. P`, когда выбор не зависит от `i`. Меняйте порядок,
   если позволяет математика.
3. **Используйте типы-уточнения, чтобы опускать кванторы.** Тип вида
   `List<Int> { forall x in self. x > 0 }` переносит квантор на границу типа,
   позволяя каждому месту вызова опустить предусловие.
4. **Избегайте `exists` в постусловиях.** Условие `ensures` с `exists`
   вызывает **сколемизацию** — решатель обязан предъявить свидетель. По
   возможности предоставляйте его явно.

## Шпаргалка по нотации {#notation-cheatsheet}

| Форма ∀ / ∃                    | Синтаксис Verum                          |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## См. также {#see-also}

- **[Типы-уточнения](/ru/docs/language/refinement-types)**.
- **[DSL доказательств](/ru/docs/language/proof-dsl)** — теоремы, тактики.
- **[Зависимые типы](/ru/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/ru/docs/verification/smt-routing)**.
