---
sidebar_position: 32
title: Квантори
description: "forall та exists — вирази із загальним та екзистенційним квантуванням."
locale: "uk"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/uk/docs/language/quantifiers"
---

# Квантори {#quantifiers}

Verum має **першокласні вирази з кванторами** — `forall` та `exists`, —
які можна використовувати всюди, де очікується вираз: усередині
типів-уточнень, у конструкціях `ensures` / `requires`, перевірках
`@verify` та твердженнях теорем. Вони **не є** примітивами часу
виконання; компілятор понижує їх до термів SMT для верифікатора.

## Три форми зв'язування {#the-three-binding-forms}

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

Граматика об'єднує три стилі:

### На основі типу — *множиною є тип* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Читається так: «для кожного цілого `x` виконується `x + 0 == x`», «існує
число з рухомою комою `y`, для якого `y² = 2`».

### На основі колекції — *множиною є значення* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Читається так: «кожен елемент `xs` є додатним», «у `users` є
адміністратор».

Вираз колекції має реалізувати `IntoIterator`, а тип її елементів
виводиться автоматично.

### Комбінований — *явний тип, явна область* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Корисно, коли тип області неоднозначний (узагальнення, літерали,
діапазони зрізів).

## Застереження — `where Q(x)` {#guards-where-q-x}

Необов'язкова умова `where` фільтрує область визначення:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Семантично `forall x in S where Q(x). P(x)` означає `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` означає `∃ x∈S. Q(x) ∧ P(x)`.

## Кілька зв'язувань {#multiple-binders}

Квантори приймають список зв'язувань через кому:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // список містить дублікат
```

Пізніші зв'язування можуть посилатися на попередні — вони вкладені
зліва направо:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // відсортований масив
```

Еквівалентно явному вкладенню `forall i. forall j. ...`.

## Де вони дозволені {#where-they-are-allowed}

### В уточненнях {#in-refinements}

Квантори в уточненні поля обмежують кожне значення:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Чому потрібні дужки та один рядок"}

`self[i]` усередині тіла квантора відхиляється з помилкою `unexpected
operator '=='`, тоді як `self[0] == 1` в уточненні без квантора та
`xs[i]` для параметра всередині квантора успішно розбираються. Наразі
працюють два варіанти запису: `(self)[i]` та `self.get(i)`. Крім того,
список зв'язувань має залишатися в одному рядку: `forall i in …,` із
`j in …` на наступному рядку відхиляється.

:::

:::caution{title="Уточнення з квантором для ТИПУ ще не розбирається парсером"}
І квантор сам по собі, і `where` самі по собі працюють добре —
парсер не приймає саме їх поєднання в позиції типу:

    type C is Int where value > 0;                        розбирається
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  розбирається
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` це дозволяє — `value_where_clause = 'where',
['value'], refinement_expr` та `refinement_expr = expression`, а
квантор є виразом. Отже, граматика та ця сторінка узгоджуються між
собою, а відстає саме парсер.

Поки парсер не буде оновлено, записуйте форму з квантором у `requires` /
`ensures` для функцій, що створюють або приймають це значення (розділ
нижче) — вона коректно розбирається та перевіряється.
:::

### У `requires` / `ensures` {#in-requires-ensures}

Передумови та постумови функцій:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### У `@verify` {#in-verify}

Перевірки специфікацій на базі SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### У теоремах та лемах {#in-theorems-and-lemmas}

DSL доведень використовує їх повсякденно — див.
[proof-dsl](/uk/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Шаблони як зв'язування {#patterns-as-binders}

Зв'язування є **шаблоном**, а не просто ідентифікатором, тому ви можете
застосовувати деструктуризацію:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Це працює тому, що конструкція зв'язування квантора використовує правило
`pattern` граматики.

## Роздільник `.` {#the-separator}

Тіло квантора починається з `.` (буквальної крапки). Вона завжди
обов'язкова — це робить розбір між списком зв'язувань і тілом
однозначним:

```verum
forall x: Int. x * 2 == x + x        // коректно
forall x: Int x * 2 == x + x         // помилка розбору — потрібна `.`
```

## Семантика та завершення {#semantics-and-termination}

Квантори — це **чиста логіка**: вони не мають моделі виконання у рантаймі.
Verum не намагається їх обчислювати — він їх перевіряє.

- Для **скінченної** колекції (форма з `in`) SMT-розв'язувач зазвичай
  розгортає квантор у кон'юнкцію або диз'юнкцію.
- Для **нескінченного** типу (наприклад, `Int`) верифікатор покладається на
  SMT-теорію (`QF_LIA`, `QF_NIA`, `QF_LRA`, масиви тощо) для доведення
  цілі.

Якщо маршрутизатор SMT не справляється, спробуйте перейти на
`@verify(thorough)` (паралельне портфоліо) або написати явне доведення
через [proof-dsl](/uk/docs/language/proof-dsl).

## Як писати квантори, які може розв'язати SMT-розв'язувач {#writing-quantifiers-that-the-smt-solver-can-solve}

Кілька практичних правил:

1. **Віддавайте перевагу обмеженим областям.** `forall i in 0..n. ...`
   майже завжди простіше, ніж `forall i: Int. (0 <= i && i < n) => ...`.
2. **Розгортайте вкладені квантори.** `forall i. exists j. P` складніше,
   ніж `exists j. forall i. P`, коли вибір не залежить від `i`.
   Змінюйте порядок, якщо математика це дозволяє.
3. **Використовуйте типи-уточнення для усунення кванторів.** Тип на
   кшталт `List<Int> { forall x in self. x > 0 }` переносить квантор на
   межу типу, даючи змогу опустити передумову в кожному місці виклику.
4. **Уникайте `exists` у постумовах.** `ensures` із `exists` — це
   **сколемізація**: розв'язувач повинен пред'явити свідка. Надавайте
   його за можливості.

## Шпаргалка з нотації {#notation-cheatsheet}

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

## Дивіться також {#see-also}

- **[Типи-уточнення](/uk/docs/language/refinement-types)**.
- **[DSL доведень](/uk/docs/language/proof-dsl)** — теореми, тактики.
- **[Залежні типи](/uk/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/uk/docs/verification/smt-routing)**.
