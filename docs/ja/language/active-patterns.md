---
sidebar_position: 33
title: アクティブパターン
description: "F# スタイルのユーザー定義パターン — 全域・部分・パラメータ化パターン。"
locale: "ja"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/ja/docs/language/active-patterns"
---

# アクティブパターン {#active-patterns}

**アクティブパターン**とは、ユーザーが定義できる `match` アームです。コンストラクタパターンのような見た目と使い心地を持ちますが、マッチのロジックは通常の関数本体として記述されます。つまり、マッチャは入力にマッチするかどうか（およびどのようにマッチするか）を決定する前に、計算やパース、検査を行うことができます。

このページでは以下を解説します。

- アクティブパターンの**宣言**方法（`pattern …`）。
- `match` アームでの**使用**方法。
- **全域（total）**パターンと**部分（partial）**パターンの違い。
- パターンコンビネータ（`&`、`|`）。

## クイックスタート {#quick-start}

今すぐ全域の直和型分類器を実行して、実行可能な Verum で独自のパターンビューを簡潔にモデル化してみましょう。

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## 最初の例 {#a-first-example}

F# でおなじみの「偶数」パターンです。

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

宣言 `pattern Even(n: Int) -> Bool = n % 2 == 0;` は次のように読めます。
*「`Even` は `Int` を受け取り、`n % 2 == 0` のときにマッチするパターンである。」*

`match` アームでは、`n` 自体がマッチ対象であるため、`Even()` の括弧内には引数を書きません。空の括弧は、これが**全域**パターン — 常に「はい / いいえ」の判定を下し、部分値を抽出しないパターン — であることを示す目印です。

## 宣言の文法 {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* パターン自体のパラメータ *)
pattern_params      = [ param , { ',' , param } ] ;  (* マッチ対象 *)
```

パターンの**戻り値型**によってカテゴリが決まります。

| 戻り値型     | 種別    | 意味                                         |
|--------------|---------|----------------------------------------------|
| `Bool`       | 全域    | 対象がマッチするかどうか。抽出は行わない。   |
| `Maybe<T>`   | 部分    | 対象がマッチした場合、`T` を 1 つ抽出する。  |

## 全域パターン {#total-patterns}

`Bool` を返します。条件をパターンとして検査するために使用します。

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

パターンの AND 結合 `&` と組み合わせることで、パターンを合成できます。

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` は**両方**のパターンがマッチするときにマッチします。`|`（OR パターン）とは異なり、`&` は分岐を導入せず、同じマッチ対象を 2 つの条件に順に通します。

## パラメータ化パターン {#parameterised-patterns}

パターンには、マッチ対象に加えて、マッチ箇所で渡される値である**パターンパラメータ**を持たせることができます。文法では 2 つの丸括弧グループを使用します。

```verum
//                     パターンパラメータ        マッチ対象
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**1 つ目**の丸括弧グループがパターンパラメータで、**2 つ目**がマッチ対象です。全域のパラメータ化パターンは、`match` アームで常に二重の括弧 `InRange(0, 100)()` を使います。

:::caution{title="パターンパラメータはパースされますが、型検査にはまだ接続されていません"}

パーサは 2 グループのパラメータ化構文（`pattern Name(p: T)(subject: U)`）を受け付けますが、現在は `PatternDecl` の構築時に 1 つ目のパラメータグループを破棄しており、`verum_types` はマッチ対象のパラメータのみを登録します。パラメータ束縛が型検査とローワリングを通して接続されるまでは、値でパラメータ化された述語にはパラメータなしの全域／部分アクティブパターンまたは `match` の `if` ガードを使用してください。

:::

## 部分パターン {#partial-patterns}

`Maybe<T>` を返すパターンは**部分**パターンです。マッチすると `T` を生成し、`match` アームでそれを束縛できます。

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

2 つ目の括弧 `(n)` には**束縛パターン** — 部分パターンが抽出した値を受け取る通常のパターン — を記述します。

パラメータ化部分パターンも同じように動作します。

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

あるいは、パラメータなしの簡潔な形式も書けます。

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## ネストされた位置でのパターン使用 {#using-patterns-in-nested-positions}

アクティブパターンは、`match` のトップレベルだけでなく、**パターンを書ける場所ならどこにでも**記述できます。

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

分配束縛、`let else`、`if let` チェーン、ストリームパターンと自然に組み合わせることができます。

## ガードとの相互作用 {#interaction-with-guards}

アクティブパターンは、`match` アームにおける `if` ガードのほとんどの用途を置き換えます。両者は相互に書き換え可能ですが、意図が異なります。

```verum
// ガード形式: 条件がその場限りで、このアームに局所的。
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// アクティブパターン形式: 条件に名前が付き、再利用・合成が可能。
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

条件を再利用する場合や複数箇所に現れる場合はアクティブパターンを、一度きりの検査にはガードを使うとよいでしょう。

## 可視性 {#visibility}

`public pattern` は他のトップレベル要素と同様にエクスポートされます。非公開パターンはモジュール内に限定されます。アクティブパターンは常にトップレベル宣言であり — `implement` ブロックが許容するのは関数、関連型、定数、証明節であって `pattern` 項目ではないため — ジェネリック型にスコープされたパターンは自身の型パラメータを直接宣言します。

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## ジェネリックパターン {#generic-patterns}

パターンは、マッチ対象の型に対してジェネリックにできます。

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

型パラメータは通常のジェネリック構文（山括弧）で宣言します。

## 網羅性 {#exhaustiveness}

アクティブパターンは網羅性チェッカに対して**不透明（opaque）**です。コンパイラは一般には、アクティブパターンの集合がすべてのケースをカバーしていることを証明できません。アクティブパターンのみが選択肢となる場合は、包括的な `_ =>` アームを**必ず**含める必要があります。

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // Even と Odd が論理的に Int を網羅していても必須
}
```

`@verify(formal)` 関数内でソルバがアームの完全性を証明できる場合、`unreachable()` の本体は最適化によって除去されます。詳しくは [証明 DSL](/ja/docs/language/proof-dsl) を参照してください。

## 宣言チートシート {#declaration-cheatsheet}

| 形式                                 | 宣言                                                                      | マッチ箇所での使用例 |
|--------------------------------------|---------------------------------------------------------------------------|----------------------|
| 全域・パラメータなし                 | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`             |
| 全域・パラメータあり                 | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`  |
| 部分・パラメータなし                 | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`         |
| 部分・パラメータあり                 | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| ジェネリック部分                     | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`         |

## 文法 {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* 全域・パラメータなし *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* 部分・パラメータなし *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* パラメータあり *)
```

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — パターン文法の全体像。
- **[分配束縛](/ja/docs/language/destructuring)** — 束縛におけるパターン形式。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `RegexMatch` の自然な入力となる `rx#"..."`。
