---
sidebar_position: 32
title: 量化子
description: "forall と exists — 全称量化式および存在量化式。"
locale: "ja"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/ja/docs/language/quantifiers"
---

# 量化子 {#quantifiers}

Verum は**第一級の量化子式（first-class quantifier expressions）**として `forall` と `exists` を備えており、式が期待されるあらゆる場所（篩型、 `ensures` / `requires` 句、 `@verify` チェック、定理文の中など）で使用できます。これらはランタイムプリミティブでは**なく**、コンパイラによって検証器向けの SMT 項へとローワリングされます。

## 3つの束縛形式 {#the-three-binding-forms}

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

この文法は3つのスタイルを統一的に扱います。

### 型ベース — *集合が型である場合* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

意味は「すべての整数 `x` について `x + 0 == x`」「`y² = 2` を満たす浮動小数点数 `y` が存在する」となります。

### コレクションベース — *集合が値である場合* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

意味は「`xs` のすべての要素が正である」「`users` の中に管理者が存在する」となります。

コレクション式は `IntoIterator` を実装している必要があり、要素型は推論されます。

### 複合形式 — *明示的な型、明示的な定義域* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

定義域の型が曖昧な場合（ジェネリクス、リテラル、スライス範囲など）に有用です。

## ガード — `where Q(x)` {#guards-where-q-x}

省略可能な `where` 句によって定義域をフィルタリングできます。

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

意味論的には、`forall x in S where Q(x). P(x)` は `∀ x∈S. Q(x) ⇒ P(x)` に、`exists x in S where Q(x). P(x)` は `∃ x∈S. Q(x) ∧ P(x)` に対応します。

## 複数の束縛 {#multiple-binders}

量化子はカンマ区切りの束縛リストを取ります。

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // リストに重複がある
```

後続の束縛は先行する束縛を参照できます。これらは左から右へとネストされます。

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // ソート済み配列
```

これは明示的にネストした `forall i. forall j. ...` と等価です。

## 記述が許可される場所 {#where-they-are-allowed}

### 篩型の中 {#in-refinements}

フィールドの篩型にある量化子はすべての値を制約します。

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="なぜ括弧と1行表記が必要なのか"}

量化子本体内の `self[i]` は拒否されます（`unexpected operator '=='`）が、量化子のない篩型内の `self[0] == 1` や、量化子内のパラメータに対する `xs[i]` はどちらもパースされます。現在動作する表記は `(self)[i]` と `self.get(i)` の2つです。また、束縛リストは1行に収める必要があります。`forall i in …,` の次の行に `j in …` を書くと拒否されます。

:::

:::caution{title="型に対する量化された篩型はまだパースできない"}
量化子自体は問題なく、`where` も問題ありませんが、
型定義の位置でこの2つを組み合わせた形式はまだパーサが受け付けません。

    type C is Int where value > 0;                        パース可能
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  パース可能
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` ではこれを許可しています — `value_where_clause = 'where', ['value'], refinement_expr` かつ `refinement_expr = expression` であり、量化子は式だからです。したがって文法と本ページの記述は一致しており、パーサ側の対応が追いついていない状態です。

パーサが対応するまでの間は、次のセクションで示すように、その値を構築または消費する関数の `requires` / `ensures` に量化形式を記述してください。そちらはパースされ、検証も実行されます。
:::

### `requires` / `ensures` の中 {#in-requires-ensures}

関数の事前条件および事後条件で使用します。

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### `@verify` の中 {#in-verify}

SMT を用いた仕様チェックで使用します。

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### 定理と補題の中 {#in-theorems-and-lemmas}

証明 DSL では日常的に使用されます — [proof-dsl](/ja/docs/language/proof-dsl) を参照してください。

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## 束縛としてのパターン {#patterns-as-binders}

束縛は単なる識別子ではなく**パターン**であるため、構造分解（destructure）を行えます。

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

これは量化子束縛句が文法の `pattern` 生成規則を使用しているため機能します。

## `.` 区切り文字 {#the-separator}

量化子の本体は `.`（リテラルのドット）で導入されます。束縛リストと本体の間のパースの曖昧さを防ぐため、常に必須です。

```verum
forall x: Int. x * 2 == x + x        // OK
forall x: Int x * 2 == x + x         // パースエラー — `.` が必要
```

## 意味論と停止性 {#semantics-and-termination}

量化子は**純粋な論理式**であり、ランタイムの実行モデルを持ちません。Verum はこれらを実行時に評価しようとはせず、静的検証によって検査します。

- **有限の**コレクション（`in` 形式）に対しては、SMT ソルバは通常、量化子を連言（論理積）または選言（論理和）に展開します。
- **無限の**型（`Int` など）に対しては、検証器は SMT 理論（`QF_LIA`、`QF_NIA`、`QF_LRA`、配列理論など）に依拠してゴールを証明（discharge）します。

SMT ルータが証明を諦める場合は、`@verify(thorough)`（並列ポートフォリオ）に切り替えるか、[proof-dsl](/ja/docs/language/proof-dsl) を用いて明示的な証明を書くことを検討してください。

## SMT ソルバが解ける量化子の書き方 {#writing-quantifiers-that-the-smt-solver-can-solve}

経験則をいくつか挙げます。

1. **有界な定義域を優先する。** `forall i in 0..n. ...` は、ほぼ常に `forall i: Int. (0 <= i && i < n) => ...` よりも容易に解けます。
2. **ネストした量化子を展開・並べ替える。** 選択が `i` に依存しない場合、`forall i. exists j. P` よりも `exists j. forall i. P` の方が扱いやすくなります。数学的に許容されるなら順序を入れ替えてください。
3. **篩型を使って量化子を省略する。** `List<Int> { forall x in self. x > 0 }` のような型を使うと量化子を型境界に押し出すことができ、すべての呼び出し側で事前条件を省けます。
4. **事後条件での `exists` を避ける。** `exists` を含む `ensures` は**スコーレム化（skolemisation）**を必要とし、ソルバは証人（witness）を生成しなければなりません。可能な場合は明示的な証人を提供してください。

## 記法チートシート {#notation-cheatsheet}

| ∀ / ∃ の形式                     | Verum の構文                             |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## 関連項目 {#see-also}

- **[篩型](/ja/docs/language/refinement-types)**
- **[証明 DSL](/ja/docs/language/proof-dsl)** — 定理、タクティク。
- **[依存型](/ja/docs/language/dependent-types)** — Π/Σ 型。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)**
