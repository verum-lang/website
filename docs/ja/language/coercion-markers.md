---
sidebar_position: 35
title: 強制変換マーカー
description: "型がコンパイラの型間強制変換へオプトインする方法と、コンテナを決してオプトインさせてはならない理由。"
locale: "ja"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/ja/docs/language/coercion-markers"
---

# 強制変換マーカー {#coercion-markers}

Verum の単一化器（unifier）は、ユーザーの型が別の型の代わりに使用できるかどうかを**推測しません**。型は、`core/base/coercion.vr` のマーカープロトコルを実装することで明示的にオプトインします。マーカーはメソッドも実行時コストも持たない空のプロトコルであり、強制変換の接点がコンパイラ内部に埋め込まれたテーブルではなく、**読んで確認できる宣言**になるように設計されています。

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd は Int の代わりに使用できるようになる

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

マーカーは標準ライブラリの型だけでなく、ユーザー定義型でも機能します。

## クイックスタート {#quick-start}

`implement IntCoercible for CustomFd {}` を使って、独自のニュータイプ（`CustomFd`）を整数への強制変換に明示的にオプトインします:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## マーカー一覧 {#the-markers}

| マーカー | 実装によって得られること | 実装すべき対象 |
|----------|--------------------------|----------------|
| `IntCoercible` | その型が `Int` と双方向に単一化される。 | 実行時表現そのものが整数**である**ニュータイプ: `FileDesc`、`Port`、`Duration`（ナノ秒）、`MachPort`、`VmAddress`。 |
| `SizedNumeric` | サイズ付き数値型同士が相互に強制変換される（`USize` ↔ `UInt64`、`Int32` ↔ `Int64`、`Duration` ↔ `Int64`）。 | `Duration` や `Instant` のようなサイズ付き数値スカラーラッパー。ユーザーコードで必要になることは稀。 |
| `TensorLike` | 算術演算で `Float ↔ Tensor<Float>` となり、`tensor + 1.0` にリフトが不要になる。 | テンソル形状の値: `DynTensor`、`Vector`。 |
| `RangeLike` | その型が `(start, end)` タプルと単一化され、スライス記法と合成できる。 | 区間形状を表す型: `Range`、`RangeInclusive`。 |
| `ArrayCoercible` | 配列リテラル（`[1, 2, 3]`）が使用箇所でその型と単一化される。 | シーケンスコンテナ: `List`、`Deque`。 |
| `BytewiseFfi` | FFI 向けに `[Byte]` / `[UInt8]` と単一化される。 | メモリ内レイアウトがパック済み C 構造体のバイトミラー**である**型: `Sockaddr`、`SockaddrIn`。`SocketStream` のような高レベルラッパーには絶対に使わない。 |

`ArrayCoercible` は型の互換性を確立するものです。これを実装しても、コンテナの実行時変換が提供されたり、既存の値の格納形式が変わったりするわけではありません。サポートされている[配列からリストへの戻り値変換](./types.md#returning-an-array-as-a-list)は、関数またはクロージャの戻り境界で割り当てとコピーを行います。他の使用箇所では、それぞれ固有の変換サポートが必要です。

`Indexable` も `core/base/coercion.vr` に存在しますが、これは**宣言的なマーカーにすぎず**、単一化器はこれを読み取りません。実装してもコンパイラの強制変換挙動は一切発生しません。添字アクセス（`xs[i]`）はこれなしでも動作します。

## マーカーを実装すべきでない場面 {#when-not-to-implement}

| シナリオ | 推奨される対応 | 理由 |
|---|---|---|
| 誤った混同を防ぎたいドメインラッパー（`UserId` と `OrderId` など） | `IntCoercible` を実装**しない** | `Int` に縮退させず、型レベルの区別を維持するため |
| 高レベルなネットワークまたは I/O ハンドル（`TcpStream`、`File`） | `BytewiseFfi` を実装**しない** | `[Byte]` と単一化できるのは、フラットなパック済み C 構造体のバイトミラーのみ |
| 実行時変換を必要とするジェネリックコンテナ | `ArrayCoercible` ではなく `From` / `Into` を実装する | マーカーは単一化を導くものであり、実行時変換ロジックを自動生成しないため |

## 重要なルール {#the-rule-that-matters}

> マーカーは、強制変換先の型そのもの**である**型にのみ実装すること。

`IntCoercible` は「この型の値は `Int` が宣言された場所で使用でき、その逆も可能である」ことを意味します。これはファイル記述子については真ですが、`Maybe`、`List`、あるいはレンジについては真ではありません — それらは要素を*含む*ものであり、整数そのものではないからです。

この区別は単なるスタイルの問題ではありません。コンテナにマーカーを付けると、その型のあらゆる値に対して型チェックが無効化され、失敗は静かに発生します。

```verum
// もし Maybe<T> が IntCoercible だったとしたら:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // 受理される — 実際には何も変換されない
print(z + 1);          // 実行のたびに異なる巨大な数値が出力される
```

`z` は `Maybe` の生の表現を保持しており、`z + 1` はポインタに 1 を加算してしまいます。パニックも警告も出ず、終了ステータスも 0 になります。このコードを*実行する*だけのテストは通過してしまい、出力を確認するテストだけがこれを検出できます。

リストに対する `let y: Int = xs;` や、コンストラクタ引数（`Maybe<Int>` が期待されている場所で `Maybe.Some(xs.first())` が `Maybe<Maybe<Int>>` を構築してしまう場合）でも同じ構造の問題が起きます。

これら 3 つはすべて型チェッカーによって拒否されます：

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## インデックスアクセスに強制変換は不要 {#indexing-does-not-need-a-coercion}

よくある誤りは、「`xs[i]` がサイズ付き整数を返すのだから、コンテナが `Int` と強制変換されなければならない」と考えてしまうことです。それは成り立ちません。インデックス式が生成するのは**要素**であり、要素が `USize` のときの `slice[i] + 1` のような要素対 `Int` の拡幅は、すでに要素型上の `IntCoercible` と `SizedNumeric` がカバーしています。コンテナ自体が比較に入ることは一切ありません。

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // 要素であり、コンテナの強制変換は関与しない
let n: Int = xs.len();
for i in 0..3 { ... }    // レンジも同様
```

## マーカーチェックリスト {#marker-checklist}

`implement <Marker> for MyType {}` を追加する前に、次の点を確認してください。

1. **実行時表現が同じものであるか？** `Int` を包むニュータイプは `IntCoercible` の資格がありますが、他のフィールドと一緒に `Int` を保持するレコードには資格がありません。
2. **使用箇所で実行時変換が必要か？** マーカー単体では変換を提供しません。コンパイラまたは具象メソッドがその使用箇所で必要な変換を供給するかどうかを確認してください。型の互換性だけでは不十分です。
3. **メソッドの方が明確ではないか？** `fd.as_int()` は呼び出し 1 回分のコストで済み、誤って適用される心配がありません。強制変換が同一性ではなく利便性のためのものである場合は、メソッドの使用を優先してください。

## 関連項目 {#see-also}

- [型](./types.md) — 宣言形式、ニュータイプ、エイリアス
- [ジェネリクス](./generics.md) — 型パラメータの単一化の仕組み
- [FFI](./ffi.md) — `BytewiseFfi` とバイトバッファ境界
