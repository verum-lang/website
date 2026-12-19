---
title: イテレータ
description: "Iterator プロトコル、遅延アダプタ、ターミネータ、およびクロージャパラメータに必要な * の数を決める参照規則。"
locale: "ja"
canonicalId: "language/iterators"
canonicalSha256: "25e2ddc420b9b2d3"
slug: "/ja/docs/language/iterators"
---

# イテレータ {#iterators}

イテレータとは、`next` に応答する任意の型です。

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

このページにある他のすべての機能 — 30 個ほどのアダプタ、20 個のターミネータ、`for` ループ、内包表記 — はすべてこの 1 つのメソッドの上に構築されています。これを実装した型は、プロトコルのデフォルトメソッドを通じて全体の API を自動的に獲得します。

## イテレータの取得 {#getting-one}

コレクションに対して `iter()` を呼び出すと、要素を**借用**するイテレータが生成されます。

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // &Int を生成 — xs は変更されない
```

このことは見た目以上に重要であり、クロージャが型チェックを通らない場合には、下の[参照](#references-and-how-many-stars)の節を読むのが解決への近道です。

## 遅延アダプタと先行評価メソッド {#lazy-adapters-vs-eager-methods}

Verum はその両方を提供しており、その違いは型に現れます。

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — まだ何も計算されていない
let b = xs.map(|x| x + 1);          // List<Int>   — 計算済み・割り当て済み
```

`xs.iter().map(f)` は元のイテレータとクロージャを保持する小さなレコードを構築します。要素にはまだ 1 つも触れていません。`xs.map(f)` はその場でリストを走査し、新しいリストを返します。

連鎖させる場合は遅延形式を選んでください — チェーン全体を 1 回のパスに融合し、中間割り当てを一切行いません。

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // 1 パス、中間の List なし
```

コンテナそのものが欲しく、融合すべきチェーンがない場合は先行評価形式を選んでください。`xs.map(f)` はその意図を明確に表し、アダプタを省きます。

チェーンは**ターミネータ**が値を要求するまで何も実行しません。`count`、`sum`、`fold`、`collect`、`any`、`for` がそれを駆動します。これらがなければ、チェーンは変数に置かれた単なる値のままです。

## 参照と `*` の数 {#references-and-how-many-stars}

`iter()` は `&T` を生成するため、`List<Int>` の場合 `Self.Item` は `&Int` になります。そこから 2 つの規則が導かれ、この 2 つだけで記述するすべての `*` が説明できます。

**算術演算は参照を透過して値を読み取ります。** `Self.Item` を受け取るクロージャには `&Int` が渡され、算術演算はその値を読み取ります。

```verum
xs.iter().map(|x| x + 1)      // x は &Int; x + 1 は 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**述語は要素への参照を受け取ります**。つまり 1 段階深くなります。`filter`、`any`、`all`、`find`、`position` は `fn(&Self.Item) -> Bool` として宣言されているため、パラメータは `&&Int` となり、比較には 2 つの `*` が必要です。

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | `*n` でも `n` でもない |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

覚えておくべき規則は次のとおりです。**変換クロージャは要素そのものを受け取り、述語クロージャはその参照を受け取ります。** 比較でエラーが出たら `*` を 1 つ足してください。それでもエラーが出るなら変換側なので 1 つ減らしてください。

値そのものが欲しい場面では明示的な `*` を常に書くことができ、式が複雑な場合は書く価値があります。

```verum
xs.iter().map(|x| *x * *x)    // |x| x * x と同じだが、読みやすい
```

**出力も同様に参照を透過します。** `match` から要素を取り出すと `&Int` が束縛され、f 文字列と明示的な `*` のどちらも背後のアドレスではなく値を読み取ります。

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

レコード要素の場合も同様です。束縛された `&Point` に対して `p.x` と書くとフィールドが読み取られ、`*` は不要です。

## アダプタ {#adapters}

各アダプタは新しい遅延イテレータを返します。これらはすべて互いに合成でき、任意のターミネータとも組み合わせられます。

| アダプタ | 生成する要素 |
|---|---|
| `map(f)` | 各要素に `f` を適用した結果 |
| `filter(p)` | `p` が真となる要素 — `p` は `&Item` を受け取る |
| `filter_map(f)` | `f` が `Some` を返した要素 |
| `take(n)` | 先頭の `n` 個 |
| `skip(n)` | 先頭の `n` 個を除いた残りのすべて |
| `take_while(p)` | `p` が最初に偽になるまでの要素 |
| `skip_while(p)` | `p` が最初に偽になった以降の要素 |
| `step_by(n)` | `n` 個ごとの要素 |
| `enumerate()` | `(index, item)` のペア |
| `zip(other)` | 短い方の終端で止まるペア |
| `chain(other)` | このイテレータの後に `other` を続けた要素 |
| `rev()` | 末尾から先頭へ逆順 — `DoubleEndedIterator` が必要 |
| `peekable()` | 消費せずに先読みする `peek()` を追加 |
| `inspect(f)` | 各要素に対して `f` を呼び出しつつ要素をそのまま渡す |
| `dedup()` | 連続する重複を取り除いた要素 |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // 2 つの長さの最小値
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## ターミネータ {#terminators}

各ターミネータはイテレータを消費し、1 つの値を生成します。

| ターミネータ | 戻り値 |
|---|---|
| `count()` | 要素数 |
| `sum()` / `product()` | 合計 / 総積 |
| `fold(init, f)` | 要素に対して左から `f` を畳み込んだ結果 |
| `reduce(f)` | 先頭要素を初期値とする `fold` — `Maybe` |
| `collect()` | コンテナ。束縛に型注釈を付けるか `collect<List<Int>>()` と書く |
| `any(p)` / `all(p)` | 短絡評価を行う `Bool` |
| `find(p)` / `position(p)` | 最初の一致要素 / そのインデックス — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 2 つのコンテナ — `p` が成り立つ要素と残りの要素 |
| `for_each(f)` | 戻り値なし。各要素に対して `f` を呼び出す |

`collect` は何を構築すべきかを知る必要があります。束縛に型注釈を付けるか、呼び出し箇所で型を指定してください。

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` も同じ規則に従います — 結果の 2 つのコンテナは束縛の型注釈で指定します。

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for` ループ {#for-loops}

`for` ループは、宣言された `Item` 型で各要素を束縛します。コレクションに対しては、`IntoIterator.IntoIter` がそれらの要素を生成するイテレータを指定します。ジェネリックコードでは、呼び出し側が選択された実装の境界を満たしている必要があります。たとえば、`BTreeMapIter<K, V>` の反復には `K: Ord` が必要であり、`(&K, &V)` を生成します。

共有スライス `&[T]` に対するループは、元のストレージを指す `&T` を生成します。`&mut [T]` に対するループは、`&mut T` を通じて各スロットへの書き込みアクセスを与えます。ループを途中で抜けても、すべての要素は所有者の中に保持されます。スロット自体が参照を保持している場合、共有ループはそのスロットを `&&T` として借用します。

整数のリストに対しては、イテレータは要素に対する算術演算をサポートします。

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 独自イテレータの実装 {#writing-your-own}

`next` を実装すれば、残りの API 全体が利用可能になります。

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

末尾から走査することもできる型は `DoubleEndedIterator` を実装します。これは `extends Iterator` であり `next_back` を追加します。`rev()` が要求するのはこのプロトコルです。

## 現在の制限事項 {#current-limitation}

アダプタの**後**に適用された `rev()` は、現在そのアダプタの変換を引き継ぎません。

```verum
xs.iter().map(|x| x + 1).rev()   // 17, 15, 10 を生成 — map が失われる
```

アダプタを挟まないイテレータに対する `rev()` は正しく動作します。

```verum
xs.iter().rev().collect<List<Int>>()          // [17, 15, 10]
```

同じ現象は、内部イテレータの `next_back()` にメソッドを連鎖させるユーザー定義の `DoubleEndedIterator` にも影響します。中間結果を型注釈付きのローカル変数に束縛することが確実な回避策になります。

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```
