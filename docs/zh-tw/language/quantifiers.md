---
sidebar_position: 32
title: "量詞"
description: "forall 與 exists —— 全稱與存在量詞表達式。"
locale: "zh-tw"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/zh-tw/docs/language/quantifiers"
---

# 量詞 {#quantifiers}

Verum 具備**一級量詞表達式（first-class quantifier expressions）**——`forall` 與 `exists`——可用於任何預期表達式的位置：精化（refinement）內部、`ensures` / `requires` 子句、`@verify` 檢查，以及定理陳述之中。它們**並非**執行時期原語；編譯器會將其降階為供驗證器使用的 SMT 項。

## 三種繫結形式 {#the-three-binding-forms}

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

此語法統一了三種風格：

### 基於型別 —— *集合即型別* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

讀作：「對每一個整數 `x`，`x + 0 == x`」、「存在一個浮點數 `y` 滿足 `y² = 2`」。

### 基於集合 —— *集合即值* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

讀作：「`xs` 的每一個元素皆為正數」、「`users` 中存在管理員」。

集合表達式必須實作 `IntoIterator`，且其項目型別會自動推論。

### 混合形式 —— *明確型別、明確定義域* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

當定義域的型別不明確時（例如泛型、字面值、切片範圍）相當實用。

## 守衛條件 —— `where Q(x)` {#guards-where-q-x}

可選的 `where` 子句會過濾定義域：

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

在語意上，`forall x in S where Q(x). P(x)` 等同於 `∀ x∈S. Q(x) ⇒ P(x)`；`exists x in S where Q(x). P(x)` 等同於 `∃ x∈S. Q(x) ∧ P(x)`。

## 多重繫結子 {#multiple-binders}

量詞接受以逗號分隔的繫結清單：

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // list has a duplicate
```

後方的繫結子可以參考前方的繫結子——它們是由左至右巢狀排列的：

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sorted array
```

這等同於明確的巢狀寫法 `forall i. forall j. ...`。

## 允許使用的位置 {#where-they-are-allowed}

### 在精化中 {#in-refinements}

欄位精化上的量詞會約束每一個值：

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="為何需要括號，以及為何必須寫在同一行"}

量詞主體內的 `self[i]` 會被拒絕——出現 `unexpected operator '=='`——然而沒有量詞的精化中的 `self[0] == 1`，以及量詞內針對參數的 `xs[i]` 皆可正常解析。`(self)[i]` 與 `self.get(i)` 是目前可運作的兩種寫法。此外，繫結子清單必須寫在同一行：`forall i in …,` 後若將 `j in …` 換到下一行則會被拒絕。

:::

:::caution{title="型別上的量詞精化目前尚未支援解析"}
量詞本身沒有問題，`where` 也沒有問題——解析器目前無法處理的是兩者在型別位置上的組合：

    type C is Int where value > 0;                        parses
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  parses
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` 允許此寫法——`value_where_clause = 'where', ['value'], refinement_expr` 且 `refinement_expr = expression`，而量詞正是一種表達式。因此文法與本頁說明一致，是解析器尚未跟上。

在解析器支援之前，請將量詞形式寫在建構或取用該值的函式之 `requires` / `ensures` 中（如下一節所示），該寫法可正常解析並受檢查。
:::

### 在 `requires` / `ensures` 中 {#in-requires-ensures}

函式的前置條件與後置條件：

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

由 SMT 支援的規格檢查：

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### 在定理與引理中 {#in-theorems-and-lemmas}

證明 DSL 經常使用量詞——請參閱 [proof-dsl](/zh-tw/docs/language/proof-dsl)：

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## 以模式作為繫結子 {#patterns-as-binders}

繫結子是**模式（pattern）**而不僅僅是識別字，因此你可以進行解構：

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

這之所以可行，是因為量詞繫結子句使用了文法中的 `pattern` 產生式。

## `.` 分隔符號 {#the-separator}

量詞的主體由 `.`（字面上的句點）引出。它永遠是必填的——這讓繫結子清單與主體之間的解析保持無歧義：

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // parse error — need `.`
```

## 語意與終止性 {#semantics-and-termination}

量詞屬於**純邏輯（pure logic）**：它們沒有執行時期執行模型。Verum 不會嘗試對其求值——而是進行檢查。

- 針對**有限**集合（`in` 形式），SMT 求解器通常會將量詞展開為合取（conjunction）或析取（disjunction）。
- 針對**無限**型別（例如 `Int`），驗證器會依賴 SMT 理論（`QF_LIA`、`QF_NIA`、`QF_LRA`、陣列等）來消解目標。

若 SMT 路由器放棄求解，請考慮改用 `@verify(thorough)`（並行組合策略），或透過 [proof-dsl](/zh-tw/docs/language/proof-dsl) 撰寫明確證明。

## 撰寫 SMT 求解器可解的量詞 {#writing-quantifiers-that-the-smt-solver-can-solve}

以下為幾項經驗法則：

1. **優先使用有界定義域。** `forall i in 0..n. ...` 幾乎總是比 `forall i: Int. (0 <= i && i < n) => ...` 更容易求解。
2. **展開巢狀量詞。** 當選擇與 `i` 無關時，`forall i. exists j. P` 比 `exists j. forall i. P` 更難求解。若數學上允許，請重新排列順序。
3. **使用精化型別省略量詞。** 像 `List<Int> { forall x in self. x > 0 }` 這樣的型別會將量詞推至型別邊界，使每個呼叫點都能省略前置條件。
4. **避免在後置條件中使用 `exists`。** 帶有 `exists` 的 `ensures` 會觸發 **Skolem 化（skolemisation）**——求解器必須構造一個見證（witness）。請盡可能直接提供該見證。

## 符號速查表 {#notation-cheatsheet}

| ∀ / ∃ 形式                     | Verum 語法                               |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## 延伸閱讀 {#see-also}

- **[精化型別](/zh-tw/docs/language/refinement-types)**。
- **[證明 DSL](/zh-tw/docs/language/proof-dsl)** —— 定理、策略（tactic）。
- **[相依型別](/zh-tw/docs/language/dependent-types)** —— Π/Σ。
- **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)**。
