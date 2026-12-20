---
sidebar_position: 9
title: パターン
description: "Verum ドキュメント: パターン。"
locale: "ja"
canonicalId: "language/patterns"
canonicalSha256: "f7fd6bc2353aa29c"
slug: "/ja/docs/language/patterns"
---

# パターン {#patterns}

パターンは `match` アーム、`let` 束縛、関数パラメータ、`if let`、`while let`、および `for` に現れます。

## 基本パターン {#simple-patterns}

| パターン | マッチ対象 |
|----------|------------|
| `42`, `"str"`, `true`, `'c'` | 完全一致するリテラル |
| `x`, `name` | 値を束縛 |
| `_` | 任意の値（束縛なし） |
| `..` | 残り（タプル / 配列 / レコード内） |
| `mut x` | 値を束縛し、ミュータブルとしてマーク |
| `ref x` | マッチした値をイミュータブルに借用 |
| `ref mut x` | マッチした値をミュータブルに借用 |

## バリアントのペイロードの借用 {#borrowing-variant-payloads}

元の値を検査する必要があるか変更する必要があるかに応じて、`match` への入力を選択してください。`&value` に対するマッチはそのペイロードをイミュータブルに借用し、`&mut value` に対するマッチはミュータブルに借用します。ミュータブルなペイロード束縛に対してメソッドを呼び出すと、そのバリアントがレコードのフィールドである場合も含め、元のペイロードが更新されます。

ペイロードへの参照を `match` の結果にすることもできます。その参照はパターンのスコープが終了した後も元の値を借用し続け、参照が生存している間は元のバリアントを置き換えることができません。継続に到達するすべてのアームがそれぞれの可能な借用元を提供し、関数から return するアームはそこには結果を提供しません。ローカル領域への参照を返しても、その領域のライフタイムは延長されません。

一部の借用は、それを囲むブロックが終了するまで保守的に保持されます。検査の後に続くコードで元の値を変更する必要がある場合は、所有値（owned result）を返すブロックを使用してください。

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

明示的な `ref mut` パターンは、個々のペイロードフィールドを借用します。これはタプルバリアントと名前付きフィールドバリアントのどちらでも機能します。参照を通じた代入は `*binding = value` で行います。

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` はローカル束縛を再代入可能にするだけであり、元のフィールドのミュータブル借用を要求するものではありません。変更を元の値に反映させる必要がある場合は、`ref mut` またはミュータブルなマッチ入力を使用してください。イミュータブル借用では変更できません。上記の例はインタプリタを通じて実行されます。

## タプルと配列 {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## レコード {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// フィールド省略記法も利用可能
let User { id, email, .. } = user;
```

## バリアント {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## 範囲 {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` は終端を含まず（半開区間）、`..=` は終端を含みます（閉区間）。

## Or パターン {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## And パターン {#and-patterns}

`&` は構成するすべてのパターンがマッチすることを要求します。束縛があっても、他の構成要素の制約が取り除かれるわけではありません。

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## ガード {#guards}

ガードは、パターンがマッチした後に評価される真偽値条件です。

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

条件付きのアームは、無条件のカバレッジを提供しません。通常のソースチェッカーは任意のガード式を自動的に証明するわけではないため、数学的に相補的な条件であっても、サポートされた証明パスによってカバレッジが独立して確立されない限り、無条件に網羅するアームが必要です。

## カバレッジ検査 {#coverage-checking}

コンパイラは、注釈付きの式および推論された式の両方において、真偽値、直和型、`Int`、および `Float` のカバレッジを検査します。`Int` の範囲は符号付き 64 ビット領域全体に対して検査され、包含的および排他的な端点が厳密に扱われます。例えば、次の分割ではワイルドカードは不要です。

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

整数に対する篩は、網羅しなければならない領域を絞り込むことができます。ソースチェッカーは、宣言された対象と整数リテラルの間の比較を、`&&`、`||`、`!` で組み合わせたもの（ネストされた篩を含む）として認識します。

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

サポートされていない述語は、より狭い領域を確立したり、反例を正当化したりしません。例えば、剰余制約では、カバレッジチェッカーがその許容値を確立できない場合、無条件のカバレッジが必要になります。範囲からいくつかの値を検査しても、範囲全体のカバレッジが確立されることはありません。

`Float` リテラルパターンは IEEE 等価性を使用します。`NaN` はどの浮動小数点リテラルとも等しくないため、フォールバックを含めてください。Or パターンはカバレッジの和を取り、And パターンはカバレッジの積を取ります。

確立された欠落ケースは `E0601` を生成します。条件付きアームによってカバレッジを確立できない場合、診断は **coverage is not established**（カバレッジが確立されていません）と報告し、未証明の候補を反例として提示することはありません。Studio と LSP はこの区別を保持します。

カバレッジ解析は、すべての複合パターンに対して完全なわけではありません。一部のネストされたレコード、配列、型テスト、およびビューパターンでは、カバレッジを確立できない場合に `W0601` が生成されます。この警告は全域性を保証するものではありません。実行時にどのアームもマッチしない場合、インタプリタは非網羅的マッチを報告し、最後のアームを無条件に実行することはありません。

## 型テスト {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` は、コンパイル時型 `T` の値にマッチし、束縛を絞り込むパターンです。これは真偽値述語としての式としても存在します。

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## 参照パターン {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // 参照外ししてから分配束縛
    &(ref a, _)  => ...,     // `a` を参照のまま保持
}
```

## アクティブパターン {#active-patterns}

アクティブパターンは、名前付きのユーザー定義マッチャです。2 つの形式があります。

### 全域（真偽値リターン） {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### 部分（`Maybe` リターン — 値を抽出） {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## 残り（Rest） {#rest}

`..` はフィールドや要素をスキップします。

```verum
let Point { x, .. } = p;              // 他のフィールドを無視
let [first, .., last] = xs;           // 先頭と末尾のみ（中間を無視）
match tuple { (a, _, _, d) => ..., }  // 位置ベース（タプル用）
```

## 網羅性 {#exhaustiveness}

`match` はデフォルトで網羅的です — それが設計上の意図です。**このセクションのトランスクリプトは、修正ではなく削除されました。背後にある主張が現在未解決の疑問であり、今日 2 つの独立した方法で確認されたためです：** 5 つのバリアントを持つ直和型に対して 1 つのバリアントのアームを省略し、ワイルドカードも置かずに `match` を書いたところ、`verum check` と `verum verify` の両方で検査しても、診断がまったく出ずにクリーンにコンパイル／検証が通りました — どちらのエントリポイントでもアーム欠落エラーは出ませんでした。これが解決されるまでは、アームを省略すると検出されるというこのページの具体的な記述には頼らないでください。

### 網羅性の判定方法 {#how-exhaustiveness-is-decided}

各アームはカバレッジ行列の 1 行になり、各列は検査対象（scrutinee）の 1 つの要素に対応します。アルゴリズムは次の 2 つの問いに答えます。

1. **すべての値に到達可能か？** — 検査対象型の各コンストラクタについて、それをカバーする行が存在するか確認します。欠落しているコンストラクタは `E0601` を生成します。
2. **すべてのアームが有用か？** — 後続の行が*有用（useful）*であるのは、先行するどの行にもマッチしないものにマッチする場合に限られます。冗長な行は `W0602 unreachable pattern` を生成します。

各パターン種別のカバレッジ扱い：

| パターン種別 | 扱い |
|--------------|------|
| ワイルドカード / 識別子 | すべてをカバー（解析を終了） |
| リテラル | ちょうど 1 つの値をカバー |
| バリアント / レコード / タプル | 再帰的：直積または直和の分解 |
| 範囲 | 区間演算 — 隙間と重複を検出 |
| Or | 選択肢の和集合 |
| And | 保守的な共通部分（いずれよりも制限が強い） |
| ガード | **保守的** — *失敗し得る*として扱う |
| アクティブ（`Bool`） | ガードと同様、保守的 |
| アクティブ（`Maybe<T>`） | `Some/None` と同様、コンストラクタマッチ |
| アクティブ（バリアント返し） | 戻り値バリアントに対する完全な網羅性検査 |
| 型テスト（`x is T`） | テスト対象の型のバリアントに対するカバレッジ |
| ストリーム | 空 / 単一 / 2 要素以上のケース |

### ガードは網羅性を証明しない（デフォルト） {#guards-never-prove-exhaustiveness-by-default}

ガードは偽と評価される可能性があるため、すべてのアームがガード付きである `match` は網羅的では**ありません**。

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` がカバーされていない — x == 0 のとき両方のガードが偽になる
}
```

ガードのないアーム（`0 => zero()` または `_ => other()`）を追加して `match` を閉じてください。

### SMT によるガード検証 {#guard-verification-with-smt}

`@verify(exhaustiveness)` を使用して、真偽値／算術ガードの SMT 検証をオプトインします。

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT が 3 つのガードで Int を分割することを証明
    }
}
```

ソルバは、ガードの論理和が検査対象型をカバーすることを証明（または反証）します。証明できないケースは、黙ってパスするのではなく、`W0603 match with all guarded patterns (may fail)` にフォールバックします。

### バリアントを返すアクティブパターン {#variant-returning-active-patterns}

*直和型*を返すカスタムアクティブパターンを使うと、ユーザー定義のマッチに見えてもコンパイラが網羅性を証明できます。

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // 網羅性が証明済み — ワイルドカード不要
}
```

### 範囲の重複検出 {#range-overlap-detection}

重複する範囲は `W0606` を発生させ、コンパイラは分割案を提案します。

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### エラーおよび警告コード {#error-and-warning-codes}

| コード | 重大度 | 意味 |
|--------|--------|------|
| E0601 | エラー | 非網羅的なパターンマッチ |
| W0602 | 警告 | 到達不能なパターン |
| W0603 | 警告 | すべてのアームがガード付き — マッチが失敗する可能性あり |
| E0604 | エラー | 検査対象の型に対して不正なパターン |
| W0605 | 警告 | 具象型に対する `is T`（冗長） |
| W0606 | 警告 | 重複する範囲パターン |
| W0607 | 警告 | 先行アームによって完全にカバーされた範囲 |

### 設定オプション {#configuration-knobs}

網羅性チェッカーは 4 つの設定サーフェスを公開しています。ドキュメント化された各フィールドはコンシューマによってすべて尊重されます（機能しないダミー設定はありません）。ユーザー向けの契約は「フィールドを設定すれば違いが観測できる」ことです。メインの `ExhaustivenessConfig` と依存パターン版のバリアントは同じ出力セマンティクスを共有しており、`warn_all_guarded` や `max_witnesses` を切り替えると、オーケストレータがどちらのチェッカーを経由させても同一の観測可能な効果を生じます。

#### `ExhaustivenessConfig`（メインパス） {#exhaustivenessconfig-main-path}

| フィールド | デフォルト | 制御対象 |
|------------|------------|----------|
| `max_witnesses` | `3` | 標準／篩対応チェックがリストを埋めた後、未カバーケースの列挙を切り詰めます。`0` は「無制限」を意味し、正の値は濃度が爆発する検査対象型において診断サイズを抑えるために列挙数を制限します。 |
| `check_redundancy` | `true` | 行列に対する冗長性パスを切り替えます。 |
| `warn_all_guarded` | `true` | 空でない match のすべてのパターンにガードが付いている場合、結果の `warnings` リストに W0603 `AllGuarded` 警告を出力します。 |
| `use_refinement` | `true` | 篩型（`Int{x: x > 0}` など）を、不可能なケースを排除する篩対応解析へルーティングします。 |
| `use_smt_guards` | `false` | SMT バックエンドによるガード検証パスのマスタースイッチ。このパスには `guard_verifier` が `Some` であることも必要です（呼び出し元は `verum_smt::exhaustiveness_backend::SmtGuardVerifier` から注入します）。 |
| `solver_timeout_ms` | `100` | 形式ガード検証の実行時に `SmtGuardConfig.timeout_ms` へ転送されます。 |
| `guard_verifier` | `None` | オプショナルで注入される `&dyn GuardVerifier`。トレイトは `verum_types` に、具象アダプタ実装は `verum_smt` に存在します。 |

#### `CacheConfig` {#cacheconfig}

| フィールド | デフォルト | 制御対象 |
|------------|------------|----------|
| `max_entries` | `10_000` | LRU 方式の退避トリガ。 |
| `max_age` | `5 min` | 再計算までのエントリごとの有効期限。 |
| `enable_structural_cache` | `true` | マスタースイッチ。`false` の場合、`get` は常にミスし `put` は何もしません — 正しさの検証やキャッシュ不変条件のデバッグに有用です。 |
| `track_type_definitions` | `true` | キャッシュキーに型定義のハッシュを含めることで、型の再定義時に依存エントリを無効化します。 |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| フィールド | デフォルト | 制御対象 |
|------------|------------|----------|
| `max_witnesses` | `3` | 列挙される未カバーケース数の上限。 |
| `check_redundancy` | `true` | 行列に対する冗長性パスを切り替えます。 |
| `warn_all_guarded` | `true` | すべてのパターンにガードが付いている場合、W0603 `AllGuarded` 診断を出力します。`warn_all_guarded_enabled()` を通じて参照されます。 |
| `use_smt_for_guards` | `false` | `use_smt_for_guards_enabled()` を通じて参照されます。チェッカーを `SmtGuardVerifier`（`verum_smt` 由来）でラップする下流オーケストレータは、match を網羅的と宣言する前にガード付きパターンを SMT に渡すかどうかを判断するためにこれを参照します。 |
| `track_index_refinements` | `true` | フェーズ 4（パターンごとのインデックス篩の計算）。 |

#### `SmtGuardConfig`（`verum_types` インターフェース、`verum_smt` 実装） {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| フィールド | デフォルト | 制御対象 |
|------------|------------|----------|
| `timeout_ms` | `100` | アクティブなソルバアダプタに転送されるクエリごとのタイムアウト。 |
| `max_guards` | `10` | ガード数がこれを超えると SMT 解析をスキップし、`skipped: true` とともに構文のみの判定にフォールバックします。 |
| `extract_witnesses` | `true` | SAT 反例を `SmtWitness` エントリとして出力するかどうか。 |
| `detect_redundancy` | `true` | カバレッジと並行して冗長性パスを実行するかどうか。 |

## 証人生成 {#witness-generation}

すべての非網羅的な match に対して、コンパイラは単に「不完全」と伝えるだけでなく、カバーされていない値の*具体的な*例（証人）を生成するように設計されています。上で述べたとおり、現在の直接テストでは網羅性検査自体が発火しなかったため、このセクションの証人フォーマット例も、現在動作していない検査の出力を表示し続けるのではなく、もう一方の例とともに削除されています。

IDE は LSP を通じてこの証人をリアルタイムに表示します。

## パフォーマンス {#performance}

有用性（usefulness）アルゴリズムは通常 O(n²) であり、LRU キャッシュを通じて match 式間でメモ化されます。目標予算：一般的な match で 10 ms 未満、多数の or パターンを含む深くネストされたもので 100 ms 未満。

## 反駁不能パターン {#irrefutable-patterns}

`let` および関数パラメータでは、パターンはその型のすべての値にマッチしなければなりません（反駁不能 / irrefutable）。`Point { x, y }` は反駁不能です（レコードには形状が 1 つしかありません）。一方、`Shape.Circle { .. }` はそうではありません（複数のバリアントのうちの 1 つであるためです）。

## 関連項目 {#see-also}

- **[関数](/ja/docs/language/functions)** — 網羅性が `ensures` や全域性とどのように相互作用するか。
- **[篩型](/ja/docs/language/refinement-types)** — ガードパターンによる束縛の絞り込み。
- **[依存型](/ja/docs/language/dependent-types)** — 長さおよび形状インデックス付きパターンマッチ。
- **[クックブック → 篩パターン](/ja/docs/cookbook/refinements)**。
