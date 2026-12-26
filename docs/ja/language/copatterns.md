---
sidebar_position: 29
title: 余パターンと余帰納
description: "観測による無限データ構造 — `cofix`、余パターン本体、および生産性。"
locale: "ja"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/ja/docs/language/copatterns"
---

# 余パターンと余帰納 {#copatterns-coinduction}

Verum のデータのほとんどは**帰納的（inductive）**です。コンストラクタによって構築され、パターンマッチによって消費されます。リストは `Nil | Cons(head, tail)` であり、ボトムアップで構築し、トップダウンで分解します。

余帰納的（coinductive）データはこれと正反対です。**観測（observation）によって構築され、1 ステップずつ消費され、潜在的に無限**です。`Stream<Int>` は有限の整数リストではなく、任意の自然数 *n* に対して「n 番目の要素は何か？」に答える約束そのものです。

これを表現するための Verum の構文が、**余パターン本体（copattern body）**を伴う `cofix` 関数修飾子です。

## 基本的な形 {#the-basic-shape}

対比のために、まず帰納的定義を示します。

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

次は余帰納的定義です。観測 `.head` と `.tail` によって定義される `Stream<T>` を見てみましょう。

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

各アームは 1 つの観測に応答します。値全体は*観測関数（observation function）*です。`.head` を尋ねれば `n` を返し、`.tail` を尋ねれば継続を返します。

生成されるストリームは遅延評価されます。観測が発火するまで一切の計算は行われません。`nats_from(0).tail().tail().head()` は、無限リストを構築することなく `2` に評価されます。

## 文法 {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

この本体構文は `cofix` が付された関数でのみ有効です。各アームは、プロトコルメソッドを参照する `.name` という**観測**と、その観測が発火したときに返す式を対にします。

## 生産性 {#productivity}

`cofix fn` が整定義（well-defined）であるためには、すべての観測が**進行（progress）**しなければなりません。すなわち、再帰する前に*何か*を生成する必要があります。生産性（productivity）チェックは構造的です。

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // 進行あり: 1 を返す
    .tail => ones(),            // 自身への末尾呼び出しだが、.head はすでに提供されている
}
```

ガードとなるコンストラクタなしに `.head` 内で再帰する定義は、拒否されることを意図しています。

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // 進行なし
    .tail => bad(),
}
```

これは帰納法の停止性チェックの双対です。帰納法は入力が小さくなることを要求し、余帰納法は出力が大きくなることを要求します。

:::warning{title="余パターンにおける型推論の制限"}
パーサーは余パターン本体を持つ `cofix` 関数を受理し、コンパイラには構造的な生産性チェック（`check_cofix_productivity`）が組み込まれていますが、`copattern body` 式の型推論は未完成であるため、生産性チェックが実行される前に生産的な定義と非生産的な定義の双方で `Type inference for expression kind 'copattern body' requires additional context` が報告されます。
:::

## 余帰納的プロトコルと型 {#coinductive-protocols}

`cofix` 関数が応答する対象のプロトコルは、通常のプロトコルとして宣言できます。

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

文法にはまた、観測によって型を直接宣言する（メソッドデストラクタまたはレコードフィールドとして宣言する）専用の `coinductive` および `codata` 型定義（`coinductive_def`）も用意されています。

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// レコード形式の表記（`codata` は文脈依存識別子）:
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

観測が同じ型（または別の余帰納的型）を返す任意のプロトコルまたは余帰納的型は、`cofix` のターゲットとして許容されます。

## 実践例：ハミング数 {#worked-example-hamming-numbers}

ハミング数列（2^i · 3^j · 5^k の形の数）は、余帰納的定義の教科書的な例です。

:::caution{title="余帰納的定義の例示"}
`merge3` および `map_stream` は `core/` のエクスポートではなくユーザー定義のストリームコンビネータです（`map_stream` と `take` は次のセクションで示します。`core.async.stream` は無関係な非同期 `Stream` を提供します）。また、余パターン本体には上記の型推論の制限があるため、この定義は実行可能なスニペットではなく余パターンの形状を示す例として扱ってください。
:::

```verum
// 余パターンの形状の例示（ユーザー定義の `merge3` と `map_stream` に依存し、
// 上記の余パターン型推論の制限を受けます）。
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## コンビネータ：`take`、`zip`、`map_stream` {#combinators-take-zip-mapstream}

余帰納的なライブラリは見慣れた形になります。

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` は通常の（帰納的な）関数であり、ストリームから有限の先頭部分を切り出します。余帰納的な値は帰納的再帰によって消費し、余帰納的再帰によって生成します。この 2 つが定義の同じ側で混在することはありません。

## 双模倣証明 {#bisimulation-proofs}

2 つのストリームが等しいことを証明するには、双模倣（bisimulation）が必要です。すなわち、`.head` が一致することと、2 つの `.tail` 観測の間に双模倣関係が成り立つことを示します。検証サブシステムには内部的な余帰納的双模倣チェック（`CoinductiveChecker`）が含まれていますが、`bisimulation` は `grammar/verum.ebnf` における表層タクティクではなく、Verum ソースに `proof by bisimulation` と記述すると証明ステップパーサーによって拒否されます。

パス等価性と `cubical` タクティクについては、[verification/cubical-hott](/ja/docs/verification/cubical-hott) を参照してください。

## `cofix` と `async` {#cofix-and-async}

`cofix` は `async` と合成できます。非同期・余帰納的な関数は、観測が I/O を実行する `Stream` を生成します。

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

各観測がバスからの読み取りを実行します。下層のバスが失敗するまで、このストリームは無限に続きます。

## ジェネレータ（`fn*`）との関係 {#relationship-with-generators-fn}

ジェネレータ（`fn*`）は、命令型側の対応物です。ジェネレータは `yield` を使って値を段階的に生成しますが、その実体は各 yield ポイントで呼び出し元に制御を返す**関数**です。これに対し、`cofix` 定義は**データ**であり、要求に応じて観測に応答するオブジェクトです。

| 機能                              | `fn* generator`        | `cofix` ストリーム    |
|-----------------------------------|------------------------|-----------------------|
| 形態                              | `yield` による命令型   | 観測ベース            |
| 必須プロトコル                    | `Iterator`             | ユーザー定義          |
| 自然な結果型                      | `Iterator<T>`          | 余帰納的型            |
| 双模倣証明                        | 間接的                 | `cofix` により直接的  |
| `async` との合成                  | 可                     | 可                    |

制御フローが中心となるプロデューサにはジェネレータを、データフローが中心となる無限値には `cofix` を使い分けてください。

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — **帰納的**な分解について。
- **[関数 → ジェネレータ](/ja/docs/language/functions#generator-functions)**。
- **[証明 DSL](/ja/docs/language/proof-dsl)** — 構造化証明と表層タクティク。
- **[verification/cubical-hott](/ja/docs/verification/cubical-hott)**。
