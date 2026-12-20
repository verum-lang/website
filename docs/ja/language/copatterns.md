---
sidebar_position: 29
title: 余パターンと余帰納
description: "観測による無限データ構造 — `cofix`、余パターン本体、および生産性。"
locale: "ja"
canonicalId: "language/copatterns"
canonicalSha256: "6a92e244d1a2946f"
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

:::warning{title="現在の実装では、この拒否は生産性チェックによるものではありません"}
生産的な定義と非生産的な定義のどちらも**同じ**診断メッセージを出力するため、現在の拒否は生産性チェックが働いた結果ではありません。

    cofix fn nats_from(n: Int) -> Stream<Int> { .head => n, .tail => ... }
      -> error: Type inference for expression kind 'copattern body'
                requires additional context.

    cofix fn bad() -> Stream<Int> { .head => bad().head(), .tail => bad() }
      -> まったく同じエラー

余パターン本体は現時点でまったく型チェックを通らないため、対照群も対象と同じように失敗します。したがって、このページの `bad()` に対する否定テストは誤った理由で通過してしまいます。パイプラインには `check_cofix_productivity` が存在し呼び出されてもいますが、型推論が先に停止するため到達しません。適合性仕様 `070_copattern_basic.vr` には `@expect: pass` が付いていますが、9 件のエラーを報告します。
:::

## 余帰納的プロトコル {#coinductive-protocols}

`cofix` 関数が応答する対象のプロトコルは通常のプロトコルです。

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

メソッドが同じプロトコル（または別の余帰納的型）を返す任意のプロトコルは、`cofix` のターゲットとして許容されます。

## 実践例：ハミング数 {#worked-example-hamming-numbers}

ハミング数列（2^i · 3^j · 5^k の形の数）は、余帰納的定義の教科書的な例です。

:::caution{title="この例は現在の環境ではコンパイルできません"}
これは現在の動作ではなく、この機能が意図する記述の形で書かれています。2 つの点が欠けており、いずれも確認済みです。

* 余パターン本体はまだ型推論に失敗します（上記の警告と同じ診断メッセージ）。したがって `hamming()` は型チェックを通りません。
* `merge3` と `map_stream` は `core/` のどこにも宣言されておらず、ここでは `.take(10)` も利用できません。このページの `Stream<T>` プロトコルが宣言しているのは `.head` と `.tail` のみで、それ以外は何も宣言していません。

  ```bash
  grep -rlE '\b(merge3|map_stream)\b' core/ --include='*.vr' | wc -l   # 0
  grep -n 'fn take' core/async/stream.vr                              # :211, :216
  ```

  単語境界 `\b` を付けているのには理由があります。付けないと最初のコマンドは `core/async/stream.vr` の `fn test_map_stream()` に対して **1** を返してしまいますが、これは関数名にその文字列が含まれているだけだからです。

  2 番目のコマンドは、一見すると動作しそうに読める理由を示しています。`core.async.stream` には別の非同期 `Stream` に対する `take` が実際に存在するためです。

定義の全体像としてお読みください。前のセクションで示した `.head`/`.tail` の走査部分が、現在実際に書ける範囲です。
:::

```verum
// コンパイル不可 — 上記の注意を参照してください。`merge3`、`map_stream`、`.take` は
// この `Stream` に対して宣言されておらず、余パターン本体の型推論も未実装です。
// そのままコピーして動かすスニペットではなく、定義の形を示すためのものです。
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = hamming().take(10).collect();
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
    if n == 0 { List.new() }
    else      { List.prepend(s.head(), take(s.tail(), n - 1)) }
}
```

`take` は通常の（帰納的な）関数であり、ストリームから有限の先頭部分を切り出します。余帰納的な値は帰納的再帰によって消費し、余帰納的再帰によって生成します。この 2 つが定義の同じ側で混在することはありません。

## 双模倣証明 {#bisimulation-proofs}

2 つのストリームが等しいことを証明するには、双模倣（bisimulation）が必要です。すなわち、`.head` が一致することと、2 つの `.tail` の間に双模倣が成り立つことを示します。検証器にはこれが実装されており、`verum_smt::coinductive::CoinductiveChecker` が形式検証器を通じてストリームの等価性を検証しますが、現在これは Rust 側からしか到達できません。表層のタクティクはまだ存在せず、`bisimulation` は `grammar/verum.ebnf` のどこにも現れません。以下のブロックは `expected proof step (have, show, suffices, let, obtain, …)` で拒否されます。

表層構文として意図されている形は次のとおりです。

```verum
// 未サポート: `bisimulation` は表層タクティクではありません — 上記参照
theorem nat_plus_zero(n: Int)
    ensures nats_from(n) == map_stream(|x| x + 0, nats_from(n))
{
    proof by bisimulation {
        head_step => by omega,
        tail_step => by induction,
    }
}
```

余帰納的な値の間のパス等価性と `cubical` タクティクについては、[verification/cubical-hott](/ja/docs/verification/cubical-hott) を参照してください。

## `cofix` と `async` {#cofix-and-async}

`cofix` は `async` と合成できます。非同期・余帰納的な関数は、観測が I/O を実行する `Stream` を生成します。

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [SensorBus]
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
- **[証明 DSL](/ja/docs/language/proof-dsl)** — `bisimulation` タクティク。
- **[verification/cubical-hott](/ja/docs/verification/cubical-hott)**。
