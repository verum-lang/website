---
sidebar_position: 26
title: 内包表記
description: "統一された節構文によるリスト・ストリーム・マップ・セット・ジェネレータの内包表記。"
locale: "ja"
canonicalId: "language/comprehensions"
canonicalSha256: "d547a4f6fbc5f582"
slug: "/ja/docs/language/comprehensions"
---

# 内包表記 {#comprehensions}

Verum には 5 種類の内包表記があり、すべて同じ節（clause）文法を共有しています。異なるのは**コンテナ** — 式が何を生成するか — だけです。

| 形式                              | 構文                                   | 結果の型            |
|-----------------------------------|----------------------------------------|---------------------|
| リスト内包表記                    | `[expr for p in iter …]`               | `List<T>`           |
| ストリーム内包表記                | `stream[expr for p in iter …]`         | `Stream<T>`         |
| マップ内包表記                    | `{key: val for p in iter …}`           | `Map<K, V>`         |
| セット内包表記                    | `set{expr for p in iter …}`            | `Set<T>`            |
| ジェネレータ式                    | `gen{expr for p in iter …}`            | 存在型 `Iterator<T>`（`some I: Iterator<Item = T>`） |

節文法は共通です。

```verum
for pattern in iterable         // 要素を取り出す
let pattern [: Type] = expr     // 中間値を束縛する
if condition                    // フィルタリングする
```

最初の `for` の後には、任意の数の節を任意の順序で連鎖させることができます。

先行評価されるリスト、固定長配列、マップ、またはセットは参照を格納できます。各参照はそれが指すストレージのライフタイムを保持し、`let` 節で新しい名前を付けた場合も同様です。呼び出し元が入力スライスを生存させている間、関数はその入力スライスへの参照を返すことができます。ローカル変数または反復ごとの値への参照は、その所有者がスコープを抜けたときに期限切れになります。

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## リスト — `[expr for ... ]` {#lists-expr-for}

リスト内包表記は先行評価（eager）されます。デフォルトの結果は `List<T>` です。期待される型が固定長配列である場合、フィルタなしの 1 つの半開区間がその正確な長さを確立できます。たとえば、`let sequence: [Int; 3] = [i for i in 1..4];` は 1、2、3 を格納します。`N` が同じ定数パラメータであるとき、範囲 `0..N` も `[T; N]` に適合します。実行時の境界やフィルタは配列長を確立できません。

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

コンパイラは式の型を単一化して要素型を決定します。推論に失敗する場合は、ターゲットの束縛に型注釈を付けて曖昧さを解消してください。

## ストリーム — `stream[expr for ...]` {#streams-stream-expr-for}

遅延評価・プル型です。必要に応じて要素を生成する `Stream<T>` を返します。入力が無限である場合や巨大な場合に使用します。

```verum
// 有界なソースと `collect()` — 現在動作するのはこれらです。
let primes = stream[n for n in 2..100 if is_prime(n)];
let found: List<Int> = primes.collect();       // -> List<Int>
```

:::caution{title="`stream[...]` における 3 つの制限"}
**コンビネータがない。** `primes.take(10)` は `no method named 'take' found for type 'Stream<Int>'` で拒否されるため、非有界なソース（`stream[n for n in 2..]`）を有限のプレフィックスに切り詰めることができず、消費手段がまったくありません。代わりに上記のように範囲を有界にしてください。

**ガードはインラインで記述する必要がある。** 自由関数を呼び出す `stream[n for n in 2..100 if even(n)]` は、実行時に `Type mismatch in call_closure: expected closure, got non-pointer` で失敗します。インラインで `if n % 2 == 0` と書けば正しく動作し、また*リスト*内包表記 `[n for n in 2..100 if even(n)]` は関数を受け付けます。これはストリームのローワリング固有の問題です。

**`collect()` には束縛への型注釈が必要。** `let got = s.collect();` は完全に決定されていないとして拒否されます。`let got: List<Int> =` のように記述してください。
:::

ストリーム内包表記はストリームを生成するメソッドと合成できます。

```verum
// `|> .method(args)` は実際の構文（文法: `pipe_method_call`）ですが、
// `byte_stream` や `utf8_chunks` は存在しません — リーダーはテキストから直接、
// あるいは `BufRead` プロトコル由来の `lines()` を持つバッファ付きリーダーから行を取得します。
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

`Stream` コンビネータ（`take`、`filter`、`map`、`chunk`、`throttle`、…）については [`stdlib/async`](/ja/docs/stdlib/async) を参照してください。

## マップ — `{key: val for ... }` {#maps-key-val-for}

`Map<K, V>` を生成します。値式の直後に続く `for` キーワードによって、マップリテラルと区別されます。

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// キーと値を入れ替える:
let inverse = {v: k for (k, v) in original};
```

キー式が先に評価され、次に値式が評価されます。重複キーはマップのドキュメント化された動作に従います（[`stdlib/collections`](/ja/docs/stdlib/collections) を参照）。

## セット — `set{expr for ... }` {#sets-set-expr-for}

前置された `set` によってブロックやマップリテラルと区別されます。`Set<T>` を生成します。

```verum
// `split_once` は `Maybe<(Text, Text)>` — 区切り文字の左右両側 — を返します。
// `Text.after_at` というメソッドはありません。
//
// 節は `if <expression>`、`let <pattern> = <expression>`、または別の `for` です
// （文法: `comprehension_clause`）。`if let` は存在しないため、ガードと束縛は
// この順序で 2 つの節として記述します。
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="`let` 節はフィルタリングを行わない"}

`let Maybe.Some((_, domain)) = email.split_once(&"@")` はパースに成功します — `let` 節はパターンを受け付けるためです — しかしパターンにマッチ**しない**行も破棄されずに生成されてしまいます。フィルタリングには `if` 節を、束縛には `let` 節を使用してください。

```verum
fn main() {
    let addresses = ["a@x.test", "b@y.test", "no-at-sign"];

    // `let` のみ — `@` のない行も残る。
    let unfiltered = set{
        domain
        for email in addresses
        let Maybe.Some((_, domain)) = email.split_once(&"@")
    };

    // 先に `if`、次に束縛 — `@` のない行は除外される。
    let filtered = set{
        pair.1
        for email in addresses
        if email.split_once(&"@") is Maybe.Some(_)
        let pair = email.split_once(&"@").unwrap()
    };

    print(unfiltered.len());   // 3
    print(filtered.len());     // 2
}
```

`verum run` で確認済み: `3` の後に `2` が出力されます。
:::

## ジェネレータ — `gen{expr for ... }` {#generators-gen-expr-for}

コンテナ形式の中で最も遅延評価（lazy）なものです — 実体化もストリームの配管もなく、イテレータプロトコルだけを使用します。`gen{…}` 式は `Generator<T>` へ評価されます。関数はその具象名で返すことも、存在型 `some I: Iterator<Item = T>` の背後に隠蔽することもできます。Verum には戻り値位置の `impl Trait` のような糖衣構文はなく、`some` が正規のキーワードです（[ジェネリクス → 存在型](/ja/docs/language/generics#existential-types) を参照）。

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

ジェネレータは他のイテレータと同様に消費します — `for` で駆動するか、`.collect()` で実体化します。

```verum
let g = gen{ i * i for i in 0..5 };
let squares: List<Int> = g.collect();   // [0, 1, 4, 9, 16]
```

パーサ上の注意点が 1 つあります。反復対象の位置に直接書いた場合（`for v in gen{…}`）、`{` がループ本体として読み取られます。まずジェネレータを `let` に束縛するか、丸括弧で `(gen{…})` のように囲んでください。これは `if` 条件内のレコードリテラルと同じ曖昧さ解消ルールです。

ジェネレータ式は、名前付きのイテレータ型を定義せずにイテレータを返す最も簡単な方法です。`yield` ポイントを持つステートフルなイテレータには、代わりにジェネレータ関数（`fn*`）を定義してください。**[関数におけるジェネレータ](/ja/docs/language/functions#generator-functions)** を参照してください。

## 節の詳細 {#clauses-in-detail}

### `for` 節 {#for-clause}

リスト内包表記は `for` ループと同じイテレータと要素型を使用します。借用されたリストを反復すると各要素が貸し出されるため、呼び出し元がリストを保持したまま、式でフィールドを検査することができます。

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

複数の `for` 節はネストされます（最も左が最も外側）。

```verum
[(a, b)
    for a in xs
    for b in ys]       // xs × ys の直積
```

### `let` 節 {#let-clause}

中間値を束縛します — 本体や後続の節での値の再計算を避けられます。

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if` 節 {#if-clause}

フィルタリングを行います。先行するすべての `for` / `let` 節がスコープに入った後に実行されます。

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // 半径 r の円板
```

## ストリームリテラル {#stream-literals}

内包表記だけでなく、ストリームには一般的な形状のための**リテラル**構文があります。

```verum
let fives  = stream[5, 5, 5, ...];       // 5 の無限サイクル
let nats   = stream[0, 1, 2, ...];       // パターン検出: 0, 1, 2, 3, ...
let counts = stream[0..];                // 無限に増加する範囲
let lazy_r = stream[0..100];             // 遅延評価 [0, 100)
let inc    = stream[0..=100];            // 遅延評価 [0, 100]
```

ストリームリテラルは [`stdlib/async`](/ja/docs/stdlib/async) のコンストラクタへ脱糖されます。これらは純粋に `Stream.from_iter` や `Stream.range` などのための簡便記法です。

## ストリームパターン {#stream-patterns}

ストリームリテラルと内包表記の対になる機能が、ストリームのプレフィックスに対する**パターンマッチング**です。

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` は残りのストリームを捕捉する識別子です（依然として遅延評価のままです）。`stream[...all]` は消費せずにストリーム全体を束縛します。

ストリームパターンは要素を**遅延的（lazily）**に消費します。`stream[a, b, ...rest]` はちょうど 2 つの値だけを取り出し、`rest` は後続の反復のために残されます。

## 脱糖（仕組みに興味がある方向け） {#desugaring-for-the-curious}

内包表記は、基盤となるイテレータプロトコル上のネストされた呼び出しと等価です。たとえば次の式は:

```verum
[f(x) for x in xs if p(x)]
```

次のように脱糖されます:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

コンパイラは、`Stream`、`Map`、`Set`、および存在型 `some I: Iterator` のような非リストコンテナに対してはネストされた形式を直接出力します。中間の `List` が割り当てられることはありません。

## 使い分けの指針 {#when-to-choose-which}

| 必要なもの                                               | 使用する形式            |
|----------------------------------------------------------|-------------------------|
| 今すぐ使えるメモリ内コレクション                         | **リスト内包表記**      |
| 無限またはコストの高い入力                               | **ストリーム内包表記**  |
| 計算されたキーで索引付けされたルックアップ構造           | **マップ内包表記**      |
| 重複排除                                                 | **セット内包表記**      |
| 別のコンビネータへ渡すイテレータ                         | **ジェネレータ式**      |

## 文法 {#grammar}

[文法リファレンス](/ja/docs/reference/grammar-ebnf) より:

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — `for` / `let` 節での分配束縛。
- **[関数 → ジェネレータ](/ja/docs/language/functions#generator-functions)** — `fn*` 形式。
- **[`stdlib/async`](/ja/docs/stdlib/async)** — `Stream` API。
- **[`stdlib/collections`](/ja/docs/stdlib/collections)** — `List`、`Map`、`Set`。
