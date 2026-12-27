---
sidebar_position: 11
title: テンソル型
description: CPU 向けのテンソルリテラル、形状推論、要素ごとの演算でのエラー検出を説明します。
locale: "ja"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/ja/docs/language/tensor-types"
---

# テンソル型 {#tensor-types}

CPU で 2 行 3 列のテンソルを作るには、値の前に `tensor<2,3> Float32` と書きます。

## なぜ形状型付きテンソルなのか {#why-shape-typed-tensors}

コンパイラは `let` の束縛を通じて形状を追跡し、軸のサイズが合わない式を指摘します。

## 型構文 {#the-type}

形状 `[2,3]` のランクは 2 です。リテラルには最大 8 軸を指定できます。`Float32`、`Float64`、`Float` から両方のオペランドに共通の要素型を選びます。

## 最初の例：形状検査付き内積 {#first-example-shape-checked-dot-product}

各行に重みを掛けます。2 行目の先頭の線形インデックスは 3 です。積の合計が `4 + 10 + 18 = 32` と一致すれば、プログラムは 0 を返します。

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## テンソル演算クイックリファレンス {#tensor-ops-reference}

| 演算 | 形状規則 | 例 | 不一致時の診断 |
|---|---|---|---|
| 要素ごとの `+`、`-`、`*`、`/` | 右揃えブロードキャスト。サイズ `1` は拡張される | `[2,3] * [3] → [2,3]` | 1 より大きい互換性のない次元サイズに対して `E405` |
| 行列積 | 内側の次元を縮約 | `[2,3] × [3,4] → [2,4]` | 実行前に形状不一致を検出 |
| 軸リダクション | 縮約した軸を削除 | `[2,3] → [2]` | ランク範囲外の軸指定 |
| リシェイプ | 総要素数を保持 | `[2,3] → [6]` | 要素数不一致 |
| ゼロ埋めリテラル | 空の `{}` は全要素を `0.0` で初期化 | `tensor<2,3> Float32 {}` | ランク &gt; 8 は拒否される |

## 形状算術 {#shape-arithmetic}

各軸のサイズの積が要素数です。`[2,3]` と `[3,2]` はどちらも 6 要素ですが、軸のサイズが異なります。

## ブロードキャスト {#broadcasting}

`+`、`-`、`*`、`/` では軸を右から揃えます。左側の足りない軸はサイズ 1 とみなします。サイズが等しければそのまま使い、1 なら相手のサイズまで広げます。両方が 1 より大きく異なると実行前に `E405` が出ます。

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## 行列積 {#matrix-multiplication}

行列積では軸を一つ縮約します。例の `*` は対応する要素を掛け、両軸を保ちます。

```text
[2,3] × [3,4] → [2,4]
```

## リダクション {#reductions}

行ごとの合計は二つの値になります。例では 2 行目の三つの積だけを読みます。

```text
[2,3] → [2]
```

## リシェイプ {#reshape}

形状の変更は要素数を保ちます。軸のサイズを入れ替えても行列は転置されません。

```text
[2,3] → [6]
```

## テンソルリテラル {#tensor-literals}

`1.0` のように浮動小数点数を明示します。空の初期化子を使うと全要素がゼロになります。

```text
tensor<2,3> Float32 {}
```

## 依存型との連携 {#interaction-with-dependent-types}

形状推論は具体的なサイズから始まります。記号を含む等式には別の証明が必要です。

## 自動微分との連携 {#interaction-with-autodiff}

勾配の形状は個別に確認してください。合計すると軸の選択ミスが見えなくなる場合があります。

## クックブック {#cookbook}

次の形状でバイアスやマスクの適用範囲を確認できます。

### 全結合層 {#a-fully-connected-layer}

出力列ごとのバイアスを四つのサンプルに加えます。

```text
[4,3] + [3] → [4,3]
```

### マルチヘッドアテンションヘッド {#a-multi-head-attention-head}

すべてのバッチとヘッドで正方形のマスクを共有します。

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### 畳み込み（簡略版） {#convolution-simplified}

チャネルが空間軸より前にある場合は、チャネルごとにバイアスを用意し、空間軸のサイズを 1 にします。

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## 他機能との連携 {#interaction-with-other-features}

`let` で中間結果に名前を付けると、問題の演算を特定できます。

## よくある落とし穴 {#common-pitfalls}

### 「`[3, 4]` と `[A, B]` が単一化できないとコンパイラに言われる」 {#the-compiler-says-3-4-and-a-b-don-t-unify}

リテラルに具体的なサイズを指定し、各オペランドを確認します。

### 「要素数の積が一致しているのに `reshape` が失敗する」 {#my-reshape-fails-even-though-the-products-match}

データの配置と軸の順序も確認します。

### 「ブロードキャストが 'dimension 2: 7 vs 7' と言って失敗する」 {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

すべての軸を比較します。末尾のサイズは同じでも先頭は異なります。

```text
[2,7] + [3,7] → E405
```

### 「`shape[0]` はコンパイルできたのに `shape[i]` でエラーになる」 {#shape-0-compiled-but-shape-i-complains}

計算したインデックスが 0 以上かつランク未満であることを確認します。

## 形状検証器の設定 {#shape-verifier-configuration}

例を `tensor_example.vr` に保存し、`verum check tensor_example.vr` を実行します。重みを `tensor<2> Float32 { 1.0, 2.0 }` に変えると `E405` が出ます。

## 実装状況 {#implementation-status}

この検査の対象は CPU 向けリテラルと要素ごとの式です。型注釈や動的テンソルには別の規則があります。

## よくある質問（FAQ） {#faq}

**行ごとに重みを付けるには？** `[2,1]` を使います。`[2]` では 3 列の軸に揃ってしまいます。

## 関連項目 {#see-also}

- [型](./types.md)
- [篩型](./refinement-types.md)
- [依存型](./dependent-types.md)
- [小規模ニューラルネットチュートリアル](../tutorials/small-nn.md)
- [文法リファレンス — 型](../reference/grammar-ebnf.md#2-7-types)
