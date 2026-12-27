---
sidebar_position: 24
title: イテレータ
description: "Iterator プロトコル、遅延アダプタ、終端操作、そしてクロージャ引数に必要な * の数を決める参照ルール。"
locale: "ja"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/ja/docs/language/iterators"
---

# イテレータ {#iterators}

イテレータとは `next` に応答する任意の型です。

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

このページにある他の機能 — アダプタ、終端操作、`for` ループ、内包表記 — はすべてこの 1 つのメソッドの上に構築されています。`next` を実装するだけで、プロトコルのデフォルトメソッドを通じてすべての機能が自動的に手に入ります。

## クイックスタート {#quick-start}

`&List<Int>` 上の借用 `for` ループとあわせて、`Maybe` を返す状態付きステッパーを `while let` で駆動します:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## イテレータを取得する {#getting-one}

コレクションの `iter()` は要素を**借用する**イテレータを返します。

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

これは見た目以上に重要であり、クロージャが型チェックを通らないときに最初に読むべきなのは下の[参照ルール](#references-and-how-many-stars)です。

## 遅延アダプタと先行評価メソッド {#lazy-adapters-vs-eager-methods}

Verum は両方を提供しており、違いは型に表れます。

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` は元のイテレータとクロージャを保持する小さなレコードを作るだけで、要素にはまだ触れません。`xs.map(f)` は直ちにリストを走査して新しいリストを返します。

処理を連結するときは遅延版を使います。チェーン全体が 1 回のパスに融合され、中間のアロケーションが発生しません。

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

コンテナそのものが欲しく、融合すべきチェーンがないときは先行評価版を使います。`xs.map(f)` は意図を明確に示し、アダプタを省きます。

チェーンは**終端操作**が値を要求するまで何も実行しません。`count`、`sum`、`fold`、`collect`、`any`、`for` などが駆動します。これらがなければ、チェーンは変数に置かれただけの値です。

## 参照と `*` の数 {#references-and-how-many-stars}

`iter()` は `&T` を生成するため、`List<Int>` では `Self.Item` が `&Int` になります。ここから 2 つのルールが導かれ、書くべきすべての `*` が説明できます。

**算術演算は参照を透過します。** `Self.Item` を受け取るクロージャには `&Int` が渡され、算術演算がその値を読み取ります。

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**述語は要素への参照を受け取ります**（1 段深い参照）。`filter`、`any`、`all`、`find`、`position` は `fn(&Self.Item) -> Bool` として宣言されています。`xs.iter()` 上で直接呼び出すと `Self.Item` が `&Int` なので引数は `&&Int` になり、比較には 2 つの `*` が必要です（一方、`.map(|x| x + 1)` の後では `Self.Item` が所有された `Int` になるため、`.filter(|x| *x > 12)` は `*` が 1 つで済みます）。

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | `*n` でも `n` でもない |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

覚えておくルールはシンプルです：**変換クロージャは要素そのものを、述語クロージャは要素への参照を受け取る。** 比較でエラーが出たら `*` を 1 つ足し、それでもエラーなら変換側なので 1 つ外します。

値が欲しい場所では明示的な `*` を常に書けます。式が込み入っているときは書く価値があります。

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**出力も参照を透過します。** `match` で取り出した要素は `&Int` に束縛され、f-string も明示的な `*` もアドレスではなく中の値を読み取ります。

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

レコード要素でも同様です。束縛された `&Point` に対する `p.x` は `*` なしでフィールドを読み取ります。

## アダプタ {#adapters}

それぞれ新しい遅延イテレータを返します。すべて互いに合成でき、どの終端操作とも組み合わせられます。

| アダプタ | 生成する要素 |
|---|---|
| `map(f)` | 各要素に `f` を適用した結果 |
| `filter(p)` | `p` を満たす要素 — `p` は `&Item` を受け取る |
| `filter_map(f)` | `f` が `Maybe.Some` を返した要素 |
| `flat_map(f)` / `flatten()` | 各要素をイテレータへ変換して平坦化 |
| `take(n)` | 先頭 `n` 個 |
| `skip(n)` | 先頭 `n` 個を除いた残りすべて |
| `take_while(p)` | `p` が最初に偽になるまでの要素 |
| `skip_while(p)` | `p` が最初に偽になった以降の要素 |
| `step_by(n)` | `n` 個ごとの要素 |
| `enumerate()` | `(index, item)` のペア |
| `zip(other)` | 短い方で止まるペア |
| `chain(other)` | このイテレータの後に `other` を連結 |
| `rev()` | 逆順 — `DoubleEndedIterator` が必要 |
| `peekable()` | 消費せずに先読みする `peek()` / `peek_mut()` を追加 |
| `inspect(f)` | 各要素で `f` を呼びつつ要素をそのまま通過 |
| `dedup()` | 連続する重複をまとめた要素 |
| `copied()` / `cloned()` | `&T` のイテレータから所有値を取り出す |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## 終端操作 {#terminators}

それぞれイテレータを消費して 1 つの値を返します。

| 終端操作 | 戻り値 |
|---|---|
| `count()` | 要素数（`Int`） |
| `sum()` / `product()` | 合計 / 総積（`Self.Item`、型引数不要；`sum_by(f)` / `product_by(f)` もあり） |
| `fold(init, f)` | 要素に対して `f` を左から畳み込んだ結果 |
| `reduce(f)` | 先頭要素を初期値とする `fold` — `Maybe<Self.Item>` |
| `collect()` | `FromIterator<Self.Item>` を実装するコンテナ |
| `any(p)` / `all(p)` | 短絡評価の `Bool` |
| `find(p)` / `position(p)` | 最初の一致要素 / そのインデックス — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 2 つのコンテナ — `p` を満たす要素と残り |
| `for_each(f)` | なし；各要素に `f` を適用 |

`collect` には構築するコンテナ型を伝える必要があります。束縛に型注釈を付けるか（`let doubled: List<Int> = ...collect();`）、`print(...)` のような式コンテキストで呼び出し側に型引数を指定します。

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` も同じルールに従い、2 つの結果コンテナ型を束縛の型注釈で指定します。

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for` ループ {#for-loops}

`for` ループは各要素を宣言された `Item` 型で束縛します。コレクションでは `IntoIterator.IntoIter` がその要素を生成するイテレータを指定します。ジェネリックコードでは呼び出し側が選択された実装の境界を満たす必要があります。たとえば `BTreeMapIter<K, V>` の反復には `K: Ord` が必要で、`(&K, &V)` を生成します。

共有スライス `&[T]` のループは元の領域を指す `&T` を生成します。`&mut [T]` のループは `&mut T` を通じて各スロットへの書き込みアクセスを与えます。ループを途中で抜けても所有者内の全要素が保持されます。スロット自体が参照を保持している場合、共有ループはそのスロットを `&&T` として借用します。

整数リストでは、イテレータの要素に対してそのまま算術演算を行えます。

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 独自イテレータの実装 {#writing-your-own}

`next` を実装すれば、残りの機能は自動的に利用可能になります。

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

末尾からも走査できる型は、`Iterator` を拡張して `next_back` を追加する `DoubleEndedIterator` を実装します。これが `rev()` の要件です。

## 現在の制限事項 {#current-limitation}

アダプタの**後**に `rev()` を適用すると、現在そのアダプタの変換が引き継がれません。

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

アダプタを介さないイテレータへの `rev()`（あるいは `map` の**前**に適用した `rev()`）は期待どおり動作します。

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

同じ現象は、内部イテレータの `next_back()` にメソッドを直接チェーンするユーザー定義の `DoubleEndedIterator` にも影響します。中間結果を型注釈付きローカル変数へ束縛することで確実に回避できます。

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## 関連項目 {#see-also}

- **[内包表記](/ja/docs/language/comprehensions)** — `[expr for x in xs if cond]`、`map{...}`、`set{...}`、および `gen{...}`。
- **[ジェネレータ関数](/ja/docs/language/functions#generator-functions)** — `yield` を用いる `fn*` と `async fn*`。
- **[`core.collections`](/ja/docs/stdlib/collections)** — `List`、`Deque`、`Map`、`Set`、およびコレクションイテレータメソッド。
