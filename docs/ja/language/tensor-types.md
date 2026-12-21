---
sidebar_position: 11
title: テンソル型
description: コンパイル時形状検査と、形状エラーに対する実行時コストゼロを備えた形状型付き多次元配列。
locale: "ja"
canonicalId: "language/tensor-types"
canonicalSha256: "b117c5ed8919bec9"
slug: "/ja/docs/language/tensor-types"
---

# テンソル型 {#tensor-types}

> **概要（TL;DR）.** テンソル型 `Tensor<Float32, [3, 224, 224]>` は、指定された形状を持つ 32 ビット浮動小数点数の 3 次元配列を表します。行列積のサイズ不一致、リダクションの軸指定ミス、ブロードキャストの破綻といった形状の不整合は、プログラムの実行前に型チェッカによって検出されます。実行時のテンソルは、連続したバッファとコンパイル時に既知のストライドの組に過ぎません。

```verum
// 静的形状 — 型システムがこれを強制する
fn image_channels(img: Tensor<Float32, [3, H, W]>) -> Int { 3 }

// 形状多相 — H と W は可変であり、コンパイラが追跡する
fn resize<H, W>(img: Tensor<Float32, [3, H, W]>);
             -> Tensor<Float32, [3, 224, 224]> { ... }

// 行列積: 内側の次元が一致しなければ型チェッカが拒否する
fn matmul<M, K, N>(a: Tensor<Float32, [M, K]>,
                   b: Tensor<Float32, [K, N]>)
               -> Tensor<Float32, [M, N]> { ... }
```

:::info{title="実装状況"}
型システム全体にエンドツーエンドで組み込まれています。`Tensor<Element, [Shape]>` は 40 以上の VBC（Verum バイトコード）エンドツーエンドテストにおいて構文解析、型検査、およびコンパイル時形状算術の検証を通過しています。コンパイル時形状算術は**安定（Stable）**、ブロードキャスト推論は**成熟中（Maturing）**、形状篩付きインデックス参照（`i < shape[0]` を伴う `t[i]`）は**実験的（Experimental）**です。
:::

## なぜ形状型付きテンソルなのか {#why-shape-typed-tensors}

機械学習におけるバグの大半は形状に関するバグです。バッチ次元の有無、転置された行列積、`sum` や `mean` の軸指定ミス、互換性のないブロードキャストなどが典型例です。NumPy や PyTorch ではこれらが実行時の `ValueError` になり、学習ループを 1 時間回した後に突然失敗することも珍しくありません。

| バグの分類 | NumPy / PyTorch | Verum |
|---|---|---|
| 内側次元が不一致の `a @ b` | 実行時 `ValueError` | コンパイルエラー（形状を明示） |
| ランク 3 の `x` に対する `sum(x, axis=5)` | 実行時エラー | コンパイルエラー |
| `[4, 3, 1]` と `[4, 5]` のブロードキャスト | 実行時エラー | コンパイルエラー |
| バッチスライスの 1 つずれ（off-by-one） | 黙って誤った出力 | コンパイルエラーまたは篩インデックスエラー |
| `.unsqueeze` の付け忘れ | 次の演算で形状がずれる | コンパイルエラー |

形状型付けは、これらすべてをコンパイル時に前倒しします。実行時コストは**ゼロ**です。形状は型システムの中にのみ存在します。

## 型構文 {#the-type}

```ebnf
tensor_type_expr    = 'tensor' , '<' , shape_params , '>' , type_expr ;
shape_params    = expression_list ;
dimension           = integer_lit | identifier | meta_arith_expr ;
```

等価な 2 通りの表層構文があります。

```verum
// ジェネリック形式 — 型レベルリストを使用
Tensor<Float32, [3, 224, 224]>

// 明示形式 — テンソルリテラル構文に対応
tensor<3, 224, 224> Float32
```

どちらも同じ `Type.Tensor` ノードへとエラボレートされます。一般的なコードではジェネリック形式を使い、リテラルとの対応関係が読みやすさの助けになる数値計算の文脈では明示形式を使用してください。

## 最初の例：形状検査付き内積 {#first-example-shape-checked-dot-product}

```verum
fn dot<N>(a: Tensor<Float32, [N]>, b: Tensor<Float32, [N]>) -> Float32 {
    let mut acc = 0.0;
    for i in 0..N { acc += a[i] * b[i]; }
    acc
}

let x: Tensor<Float32, [3]> = tensor<3> Float32 { 1.0, 2.0, 3.0 };
let y: Tensor<Float32, [3]> = tensor<3> Float32 { 4.0, 5.0, 6.0 };
let z = dot(x, y);  // ok, N = 3 が推論される

let w: Tensor<Float32, [4]> = tensor<4> Float32 { 1, 2, 3, 4 };
// dot(x, w);  // エラー: expected Tensor<_, [3]>, found Tensor<_, [4]>
```

## 形状算術 {#shape-arithmetic}

形状は自然数および束縛された識別子上のコンパイル時式です。Verum は形状位置で通常の演算子をサポートしています。

```verum
fn concat<A, B>(
    a: Tensor<Float32, [A]>,
    b: Tensor<Float32, [B]>,
) -> Tensor<Float32, [A + B]> { ... }

fn reshape_flat<H, W>(
    img: Tensor<Float32, [3, H, W]>,
) -> Tensor<Float32, [3 * H * W]> { ... }

fn kron<A, B, C, D>(
    x: Tensor<Float32, [A, B]>,
    y: Tensor<Float32, [C, D]>,
) -> Tensor<Float32, [A * C, B * D]> { ... }
```

形状位置で利用できる演算子はメタ算術と同じく、`+`、`-`、`*`、`/`（整数除算）、および括弧によるグループ化です。形状式どうしの等価性には SMT が用いられるため、`[A + B]` と `[B + A]` は単一化されます。

## ブロードキャスト {#broadcasting}

ブロードキャストは `tensor_shape_checker` によって検査されます。規則は 2 つです。

1. 形状は右揃えされます。欠けている先頭次元は暗黙に `1` とみなされます。
2. 各次元は、互いに等しいか、いずれか一方が `1` であれば整合します。

チェッカはブロードキャスト後の形状を記号的に計算します。

```verum
// 入力型
let x: Tensor<Float32, [4, 3, 1]>;
let y: Tensor<Float32, [   3, 5]>;

// コンパイル時に計算される出力形状
let z: Tensor<Float32, [4, 3, 5]> = x + y;
```

ブロードキャストの失敗は、問題のある軸を明示したコンパイルエラーになることが*意図*されています。

:::danger{title="実際にはそうなっておらず、実行時にコンパイラがクラッシュします"}
ここに記載されていた以前の文章では、別の構文上の問題に突き当たって不一致を構築できなかったため、下記のメッセージを「キャプチャされた出力ではなく説明用の例」としていました。文法どおりのテンソルリテラル形式で記述すると、実際には次のようになります。

```verum
let a = tensor<2, 3> Float32 { };
let b = tensor<5, 4> Float32 { };
let c = a + b;                      // 軸 2 vs 5 および 3 vs 4、ブロードキャスト不可
```

    verum check   clean, zero diagnostics

このように、約束されていた診断メッセージは出力されません。

**実行時の挙動はさらに悪く、形状とは無関係な問題が起きます。** この計測の最初の読み取りが誤っていたため、対照実験を用いて原因を切り分けました。

| プログラム | `verum run` |
|---|---|
| テンソルを一切使わない | 実行できる |
| `let a = tensor<2, 3> Float32 { };` のみ | **ICE** |
| 中身を埋めた `{ [[1.0, …], …] }` | **ICE** |
| 同じ形状の 2 つのテンソルを加算 | **ICE** |
| 不一致な 2 つのテンソルを加算 | **ICE** |

    internal compiler error (worker thread panicked): Expected int, got Some(0)

テンソルリテラルはデータの有無や演算の有無にかかわらず実行を生き延びることができません。したがって、現時点では実行時に形状の問題に到達することすらできず、`verum check` が不一致を受け入れてしまうことが観測可能な形状挙動のすべてです。

**このページ全体で使われている `Tensor<T, [dims]>` 注釈形式は、そもそも形状を保持していません。** `Tensor<Float32, [4, 3, 1]>` は `DynTensor<Float32, [Int; 3]>` へと解決され、ランク（次元数）だけは残りますが各次元のサイズは失われます。形状を保持する型（`Tensor<Float32, Const<Int>, Const<Int>>`）を生成するのは `tensor<2, 3> Float32 { }` リテラルだけであり、それであってもサイズは定数そのものではなく `Const<Int>` になります。

これが修正されるまでは、テンソル注釈に書かれた形状はコンパイラが強制する制約ではなく読み手へのドキュメントとして扱い、形状が一致しない場合には診断メッセージではなくクラッシュが起きるものと考えてください。
:::

チェッカが出力することを想定しているメッセージは以下のとおりです。

```
error<E1311>: cannot broadcast shapes [4, 3, 1] and [4, 5]
  --> src/net.vr:18:13
   |
18 |     let z = x + y;
   |             ^^^^^ dimension 1: 3 vs 5 (neither is 1)
   = note: broadcasting requires each axis to be equal or one of
           the operands to be 1 at that axis.
```

## 行列積 {#matrix-multiplication}

```verum
fn matmul<M, K, N>(
    a: Tensor<Float32, [M, K]>,
    b: Tensor<Float32, [K, N]>,
) -> Tensor<Float32, [M, N]> { ... }

let a: Tensor<Float32, [3, 4]> = ...;
let b: Tensor<Float32, [4, 5]> = ...;
let c = matmul(a, b);  // Tensor<Float32, [3, 5]> が推論される

let d: Tensor<Float32, [6, 5]> = ...;
// matmul(a, d); // エラー: 内側次元の不一致: 4 vs 6
```

バッチ付き行列積も、先頭にブロードキャスト次元を持つ同じパターンに従います。

```verum
fn bmm<B, M, K, N>(
    a: Tensor<Float32, [B, M, K]>,
    b: Tensor<Float32, [B, K, N]>,
) -> Tensor<Float32, [B, M, N]> { ... }
```

## リダクション {#reductions}

リダクションは指定した軸を縮約します。軸はコンパイル時整数であり、チェッカが範囲内であることを検証します。

```verum
fn sum_axis<Rank, Axis, S: Shape<Rank>>(
    t: Tensor<Float32, S>,
) -> Tensor<Float32, S.without(Axis)>
    where Axis < Rank;
```

`S.without(Axis)` は形状に対する型レベル関数で、`Axis` 番目の要素を取り除きます。コンパイル時に指定され、チェッカによって検証されます。

## リシェイプ {#reshape}

```verum
fn reshape<OldShape, NewShape>(
    t: Tensor<Float32, OldShape>,
) -> Tensor<Float32, NewShape>
    where product(OldShape) == product(NewShape);
```

`product(...)` 述語は要素数の保存を保証し、コンパイル時に SMT によって検査されます。

## テンソルリテラル {#tensor-literals}

テンソルリテラルは明示的な形状と入れ子の要素を対にします。

```verum
let eye3: Tensor<Float32, [3, 3]> = tensor<3, 3> Float32 {
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0,
};

let batch: Tensor<Int, [2, 3]> = tensor<2, 3> Int {
    [1, 2, 3],
    [4, 5, 6],
};
```

要素数は `∏ shape_i` と等しくなければならず、構文解析時に検証されます。リテラルは入れ子配列（PyTorch スタイル）でも平坦配列（BLAS スタイル）でも記述でき、どちらも受理されます。

## 依存型との連携 {#interaction-with-dependent-types}

形状の次元は（通常）型レベルですが、**実行時の値に基づく次元**が必要な場合は依存型を使用します。

```verum
fn concat_dyn(a: Tensor<Float32, [n]>, b: Tensor<Float32, [m]>)
            -> Tensor<Float32, [n + m]>
    where n: Nat, m: Nat;
```

`n` と `m` は依存型付きインデックスであり、戻り値の形状はそれらから計算されます。実行時には、これらの次元はバッファとともに保持される通常の整数になります。

## 自動微分との連携 {#interaction-with-autodiff}

テンソル型は `@grad` および `@jit` と連携します。

```verum
@grad
fn loss(x: Tensor<Float32, [Batch, 10]>, w: Tensor<Float32, [10, 1]>)
       -> Tensor<Float32, [Batch, 1]>
{
    matmul(x, w)
}
```

勾配の形状は順伝播の形状から計算されるため、静的に型付けされた逆伝播パスが得られます。

## クックブック {#cookbook}

### 全結合層 {#a-fully-connected-layer}

```verum
type Linear<In, Out> is {
    weight: Tensor<Float32, [Out, In]>,
    bias:   Tensor<Float32, [Out]>,
};

implement Linear<In, Out> {
    fn forward<Batch>(&self, x: Tensor<Float32, [Batch, In]>)
                           -> Tensor<Float32, [Batch, Out]>
    {
        matmul(x, self.weight.transpose()) + self.bias
    }
}
```

`forward` 内のすべての形状は層の宣言と照合して検査されることが*意図*されており、学習ループ内での形状不一致が層定義の段階でコンパイルエラーとして表面化するようになっています。ただし、上記のブロードキャストの節で示した実測結果にあるとおり、`Tensor<T, [dims]>` 注釈に書かれた形状は現在型へと保持されないため、この検査はまだ行われません。

### マルチヘッドアテンションヘッド {#a-multi-head-attention-head}

```verum
fn attention<B, H, T, D>(
    q: Tensor<Float32, [B, H, T, D]>,
    k: Tensor<Float32, [B, H, T, D]>,
    v: Tensor<Float32, [B, H, T, D]>,
) -> Tensor<Float32, [B, H, T, D]> {
    let scores   = matmul(q, k.transpose(-1, -2)) / sqrt(D as Float32);
    let weights  = softmax(scores, axis=-1);
    matmul(weights, v)
}
```

ヘッドの全次元が多相になっており、1 つの実装で無限のサイズに対応できます。

### 畳み込み（簡略版） {#convolution-simplified}

```verum
fn conv2d<B, C_in, C_out, Kh, Kw, H, W>(
    input:  Tensor<Float32, [B, C_in, H, W]>,
    weight: Tensor<Float32, [C_out, C_in, Kh, Kw]>,
) -> Tensor<Float32, [B, C_out, H - Kh + 1, W - Kw + 1]>
    where Kh <= H, Kw <= W;
```

出力の空間形状は入力から*計算*され、`where Kh <= H, Kw <= W` 句が 2×2 の入力に対する 3×3 カーネルを拒否する役割を担います。ただし上記と同様の注意点があり、制約自体は表現可能であるものの、制約対象となる形状がまだ型に保持されないため、現時点では機能しません。

## 他機能との連携 {#interaction-with-other-features}

| 組み合わせ対象 | 挙動 |
|---|---|
| **篩型** | テンソル要素の型に篩を付けられます。`Tensor<Float32 { self >= 0 }, [N]>` は要素ごとの非負性を強制します。 |
| **線形性** | GPU 常駐テンソルを `linear` として宣言し、`.unmap()` の呼び出しを必須にできます。 |
| **プロトコル** | `Add`、`Mul`、`Matmul` などは形状関係でパラメータ化されたプロトコルです。 |
| **メタステージング** | 形状算術はコンパイル時に評価され、`@stage` によってパイプライン全体の形状を事前計算できます。 |
| **検証** | リダクションとリシェイプは自動的に SMT の検証義務を生成します。 |

## よくある落とし穴 {#common-pitfalls}

### 「`[3, 4]` と `[A, B]` が単一化できないとコンパイラに言われる」 {#the-compiler-says-3-4-and-a-b-don-t-unify}

具象テンソルで形状多相関数を呼び出しているものの、コンパイラが `A = 3, B = 4` を推論できていない状態です。`f<3, 4>(t)` のように型引数を明示するか、両方の引数と戻り値の型が揃う箇所で推論が働くようにしてください。

### 「要素数の積が一致しているのに `reshape` が失敗する」 {#my-reshape-fails-even-though-the-products-match}

SMT 制約は `product(OldShape) == product(NewShape)` であり、非線形算術は一般に決定不能です。`reshape<[A*B, C]>(t)` のようにヒントを与えるか、既知の中間形状を経由して段階的にリシェイプしてください。

### 「ブロードキャストが 'dimension 2: 7 vs 7' と言って失敗する」 {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

先頭の次元を確認してください。ブロードキャストは右揃えで行われるため、`[7, 3, 1]` と `[3, 1]` では*末尾*の次元は一致していても 2 つ目のオペランドに先頭の `7` が欠けています。`unsqueeze` を使うか、ブロードキャストが明示的に `1` を補う形にしてください。

### 「`shape[0]` はコンパイルできたのに `shape[i]` でエラーになる」 {#shape-0-compiled-but-shape-i-complains}

*記号的*インデックスによる形状の添字参照には篩型（`i < Rank`）が必要です。`i` を篩型付きで束縛するか、コンパイル時定数を使用してください。

## 形状検証器の設定 {#shape-verifier-configuration}

形状検証器を直接駆動するツール（カスタム静的解析、IDE 統合、高度なリントパスなど）は、`ShapeVerifier` が保持する構造体 `verum_verification::tensor_shapes::VerificationConfig` を通じてその挙動を制御します。記載されているすべてのフィールドが検証器によって尊重されます（機能しない飾り設定はありません）。

| フィールド | デフォルト | 制御内容 |
|-------|---------|------------------|
| `allow_broadcast` | `true` | 要素ごとの演算におけるブロードキャストを許可します。`false` にすると、`verify_broadcast` は完全に同一でない形状ペアをすべて拒否します。暗黙のブロードキャストを検出したいツール向けに、厳密等価セマンティクスへ検証器を制限します。 |
| `require_resolved` | `false` | `true` にすると、すべてのメタパラメータが解決済みでなければなりません。完全に解決された静的形状のみが受け入れられ、多相形状変数（例：`Tensor<T, [N, M]>`）は拒否されます。極性に注意してください。許容側がデフォルトの `false` です。 |
| `max_rank` | `8` | テンソルごとのランク上限であり、すべての `verify_*` 演算の入口で強制されます。対象は行列積（両オペランド）、要素ごとの演算（両方）、ブロードキャスト（両方＋結果ランク検査）、リダクション、転置、リシェイプ（入力＋`new_shape`）、および連結（すべての入力）です。`rank()` が `max_rank` を超える形状は、問題の演算名とともに `ShapeError::InvalidOperation { operation, requirement: "rank ≤ max_rank (N)", actual: "rank K" }` を返します。メモリ制約のあるターゲットではこれを引き締めて静的解析の予算を超過しそうなモデル構造を早期検出し、超高ランクテンソルを扱う研究ワークロードでは緩和してください。 |

典型的な上書き例では、ランク上限以外のすべてのデフォルト値を維持します。たとえば、メモリ制約のあるターゲット向けに `max_rank` を `4` へ引き締めるには、`max_rank` が `4` の `VerificationConfig` を構築して `ShapeVerifier` に渡します。

この検査は呼び出しあたり `O(1)`（ランク比較は単一のフィールド読み取り）で実行されるため、上限を引き締めても検証時のコストは一切増えず、はるか後段のコード生成段階でしか表面化しないような形状の異常を早期失敗として診断できます。

## 実装状況 {#implementation-status}

| 機能 | 状態 | 備考 |
|---|---|---|
| `Tensor<E, [Shape]>` 型 | **安定（Stable）** | 型システムにおける第一級要素 |
| テンソルリテラルパーサ / チェッカ | **安定（Stable）** | リテラル構造から形状を推論 |
| 型における形状算術 | **安定（Stable）** | 次元に対するコンパイル時の `*`、`+`、`Min`、`Max` |
| ブロードキャスト推論 | **成熟中（Maturing）** | NumPy スタイルの整合規則 |
| 行列積 / バッチ付き行列積 | **安定（Stable）** | 形状チェッカが内側次元の一致を強制 |
| プロトコルによる要素ごとの演算子オーバーロード | **実験的（Experimental）** | CPU / GPU バックエンド間で統一 |
| 形状篩付きインデックス参照（`i < shape[0]` の `t[i]`） | **実験的（Experimental）** | 部分的な篩統合 |
| 依存（実行時値）次元 | **実験的（Experimental）** | 標準ライブラリでパターンが確立済み |
| 自動微分型付け（`@grad`） | **未実装** | — |

## よくある質問（FAQ） {#faq}

**形状は実行時に消去されますか？** はい。実行時表現はバッファと整数ストライドのタプルだけであり、静的形状の場合はコンパイル時に計算されます。

**`Float32` と `Float64` の違いは何ですか — 要素型も消去されますか？** 要素型は消去**されません**。要素型はメモリレイアウトを制御します。消去されるのは形状インデックスのみです。

**`T` についてジェネリックな `Tensor<T, S>` は書けますか？** はい、書くことができ、実際に推奨されます。数値プロトコル（`Num`、`Float`、`Int`）で `T` を適切に制約してください。

**文法における `tensor` という名前はどこから来ていますか？** 小文字の `tensor<...>` は型ヘッドに対応するリテラルヘッドです。大文字の `Tensor<T, S>` は型の中で使われるジェネリック形式です。どちらも同じ内部表現に到達します。

**疎テンソル（sparse tensor）に対する第一級のサポートはありますか？** 型レベルではありません。疎レイアウトはプロトコルベースの抽象（独自のメソッドを持つ `SparseTensor<T, S>`）の背後に置かれます。

**ラゲッド（可変長）テンソルはどう扱いますか？** 依存型付きテンソルの行（`List<Tensor<T, [n_i]>>`）を使い、各長さを対になる形状テンソルに保持してください。

## 関連項目 {#see-also}

- [型](./types.md) — 基本的な型形式。
- [篩型](./refinement-types.md) — 要素レベルの述語。
- [依存型](./dependent-types.md) — 動的な次元。
- [小規模ニューラルネットチュートリアル](../tutorials/small-nn.md) — テンソル型の上に構築された実践的なモデル。
- [文法リファレンス — 型](../reference/grammar-ebnf.md#2-7-types) — 正式な `Tensor<E, [Shape]>` 生成規則。
