---
sidebar_position: 32
title: 量词
description: "forall 与 exists —— 全称量化表达式与存在量化表达式。"
locale: "zh"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/zh/docs/language/quantifiers"
---

# 量词 {#quantifiers}

Verum 拥有**一等公民量词表达式（first-class quantifier expressions）**——`forall` 与
`exists`——可用于任何期望表达式的位置：精化类型内部、
`ensures` / `requires` 子句、`@verify` 检查以及定理
语句中。它们**并非**运行时原语；编译器会将其
降级为供验证器使用的 SMT 项。

## 三种绑定形式 {#the-three-binding-forms}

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

该语法统一了三种书写风格：

### 基于类型 —— *集合即类型* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

读作：“对于任意整数 `x`，`x + 0 == x`”、“存在浮点数 `y`
满足 `y² = 2`”。

### 基于集合 —— *集合即值* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

读作：“`xs` 中的每一个元素都是正数”、“`users` 中存在一个
管理员”。

集合表达式必须实现 `IntoIterator`，其元素类型
会自动推导。

### 组合形式 —— *显式类型，显式作用域* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

当作用域的类型存在歧义（泛型、字面量、
切片范围）时非常有用。

## 守卫条件 —— `where Q(x)` {#guards-where-q-x}

可选的 `where` 子句用于过滤作用域：

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

在语义上，`forall x in S where Q(x). P(x)` 等价于 `∀ x∈S. Q(x) ⇒ P(x)`；
`exists x in S where Q(x). P(x)` 等价于 `∃ x∈S. Q(x) ∧ P(x)`。

## 多重绑定 {#multiple-binders}

量词接受以逗号分隔的绑定列表：

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // 列表中存在重复元素
```

后面的绑定可以引用前面的绑定——它们按从左到右的顺序
嵌套：

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // 有序数组
```

等价于显式嵌套 `forall i. forall j. ...`。

## 允许出现的位置 {#where-they-are-allowed}

### 在精化类型中 {#in-refinements}

字段精化中的量词会约束每一个值：

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="为何需要括号，以及为何必须写在一行"}

量词体内部的 `self[i]` 会被拒绝——报错 `unexpected operator
'=='`——而不含定量词的精化中的 `self[0] == 1`，以及量词内部
参数的 `xs[i]` 均可正常解析。`(self)[i]` 与
`self.get(i)` 是目前可行的两种写法。此外，绑定列表必须保持在
同一行：若将 `forall i in …,` 与 `j in …` 分行书写，会被拒绝。

:::

:::caution{title="类型位置上的量化精化目前尚无法解析"}
量词本身没问题，`where` 也没问题——
只是两者组合出现在类型位置时，解析器尚不支持：

    type C is Int where value > 0;                        可解析
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  可解析
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` 允许这种写法——`value_where_clause = 'where',
['value'], refinement_expr` 且 `refinement_expr = expression`，而
量词正是表达式。因此文法与本页描述是一致的，
只是解析器尚未跟进。

在解析器补齐之前，请将量化形式写在构造或消费该值的函数上的
`requires` / `ensures` 中——如下一节所示，那里可以正常解析并接受检查。
:::

### 在 `requires` / `ensures` 中 {#in-requires-ensures}

函数的前置与后置条件：

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### 在 `@verify` 中 {#in-verify}

由 SMT 支持的规约检查：

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### 在定理与引理中 {#in-theorems-and-lemmas}

证明 DSL 经常使用量词——参见
[proof-dsl](/zh/docs/language/proof-dsl)：

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## 以模式作为绑定器 {#patterns-as-binders}

绑定器是一个**模式（pattern）**，而不仅仅是标识符，因此你可以进行
解构：

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

之所以可行，是因为量词绑定子句使用了文法中的 `pattern`
产生式。

## `.` 分隔符 {#the-separator}

量词的主体由 `.`（字面点号）引出。它始终是必需的——
这样能消除绑定列表与主体之间的解析歧义：

```verum
forall x: Int. x * 2 == x + x        // 正确
forall x: Int x * 2 == x + x         // 解析错误 —— 需要 `.`
```

## 语义与终止性 {#semantics-and-termination}

量词是**纯逻辑**的：它们没有运行时执行模型。
Verum 不会尝试对它们求值——而是对其进行检查。

- 对于**有限**集合（`in` 形式），SMT 求解器通常会将
  量词展开为合取或析取。
- 对于**无限**类型（例如 `Int`），验证器会依赖
  SMT 理论（`QF_LIA`、`QF_NIA`、`QF_LRA`、数组等）来消解
  目标。

如果 SMT 路由器放弃求解，可考虑切换至 `@verify(thorough)`
（并行组合策略），或通过 [proof-dsl](/zh/docs/language/proof-dsl)
编写显式证明。

## 编写 SMT 求解器能够求解的量词 {#writing-quantifiers-that-the-smt-solver-can-solve}

几点经验法则：

1. **优先使用有界域。** `forall i in 0..n. ...` 几乎总是比
   `forall i: Int. (0 <= i && i < n) => ...` 更容易求解。
2. **展开嵌套量词。** 当选择独立于 `i` 时，`forall i. exists j. P`
   比 `exists j. forall i. P` 更难求解。如果数学上允许，请调整顺序。
3. **利用精化类型省略量词。** 像 `List<Int> { forall x in self. x > 0 }`
   这样的类型将量词推至类型边界，从而让每个调用点都能省去前置条件。
4. **避免在后置条件中使用 `exists`。** 带有 `exists` 的 `ensures`
   会触发**斯科伦化（skolemisation）**——求解器必须构造一个见证。
   请尽可能直接提供见证。

## 记号速查表 {#notation-cheatsheet}

| ∀ / ∃ 形式                     | Verum 语法                               |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## 另请参阅 {#see-also}

- **[精化类型](/zh/docs/language/refinement-types)**。
- **[证明 DSL](/zh/docs/language/proof-dsl)** —— 定理、策略。
- **[依赖类型](/zh/docs/language/dependent-types)** —— Π/Σ 类型。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)**。
