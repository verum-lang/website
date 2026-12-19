---
title: "シェイプ安全な依存型付き配列"
description: "行列やテンソルのシェイプを型として表現し、不一致のある乗算をコンパイルエラーとして検出します。"
locale: "ja"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/ja/docs/cookbook/shape-safe"
---

# シェイプ安全な配列 {#shape-safe-arrays}

依存型を使うと、配列のシェイプ（次元・形状）をコンパイル時にエンコードできます。代表的な例が、実行時チェックなしで非互換なシェイプの行列乗算を拒否する実装です。

### 静的行列型 {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// コンパイル時にシェイプが既知である M × N の T 型行列。
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

Verum の `Tensor<T, Shape>` はすでに型情報としてシェイプを保持しています。`Matrix` はそれをより扱いやすくしたエイリアスにすぎません。

### 構築 {#construction}

```verum
let a: Matrix<2, 3, Float> = Tensor.from_slice<Float, [2, 3]>(&[
    1.0, 2.0, 3.0,
    4.0, 5.0, 6.0,
]);

let b: Matrix<3, 2, Float> = Tensor.from_slice<Float, [3, 2]>(&[
    7.0,  8.0,
    9.0, 10.0,
    11.0, 12.0,
]);
```

### シェイプ推論を伴う乗算 {#multiplication-with-shape-inference}

```verum
/// 行列乗算: (M × K) × (K × N) -> (M × N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // 標準ライブラリのテンソル演算。シェイプはコンパイル時に証明される
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

`matmul(&a, &a)` を呼び出してみると、コンパイル時のシェイプ不一致エラーとして拒否されることが期待されます。なお、このページに掲載していたエラー出力例は修正ではなく削除しました。というのも、サイト内の他の箇所で確認されたすべての `error[V####]: ... --> file:line:col` 形式のトランスクリプトが実際には捏造された形式であったためです（実際の `verum verify` の出力は生の反例を伴う関数単位のレポートであり、ソース位置にアンカーされた診断メッセージではありません — 実測例は [ツール → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください）。この具体例についても、その問題が判明する前に独立した再現確認が行われていませんでした。

このエラーは **コンパイル時** に発生するため、テストを書く必要はありません。

### シェイプ次元に対する篩 {#refinement-on-shape-dimensions}

```verum
/// サイズ N の正方行列。
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // シェイプは [N, N] であり、LU 分解で安全に処理できる。
    m.det()
}
```

### シェイプ制約を伴うブロードキャスト {#broadcasting-with-shape-constraints}

```verum
/// ブロードキャストを用いた要素ごとの加算。
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // 行ベクトル
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

`broadcast<shape![M, N]>()` 呼び出しはコンパイラにターゲットシェイプを伝えます。元のシェイプをそれにブロードキャストできない場合、コンパイルエラーになります。

### 連結 {#concatenation}

```verum
/// 2 つの行列を行方向に積み上げる。
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` は型レベル算術であり、コンパイラは単相化（monomorphisation）時にこれを解決します。

### 必要な場合の動的シェイプ {#dynamic-shapes-when-you-need-them}

```verum
/// 同じ関数を動的シェイプで実装したもの。非互換な場合は実行時に失敗する。
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

ファイルから読み込んだテンソルなど、実行時までシェイプが分からない場合は `DynTensor<T>` を使用します。静的テンソルとも自由に混在でき、`tensor.to_dyn()` と `tensor.try_reshape_static<Shape>()` で相互に変換できます。

### 関数シグネチャにおける依存型 {#dependent-type-in-function-signature}

```verum
/// 長さ n のゼロベクトルを返す（n は呼び出し側で決定される）。
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### よくあるパターン {#common-patterns}

| 用途 | 書き方 |
|---|---|
| 固定長ベクトル | `Tensor<T, shape![N]>` |
| 固定サイズ行列 | `Matrix<M, N, T>`（上記のエイリアス） |
| バッチ付き行列 | `Tensor<T, shape![B, M, N]>` |
| 実行時シェイプ | `DynTensor<T>` |
| シェイプ多相 | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### 関連項目 {#see-also}

- **[math → tensor](/ja/docs/stdlib/math#layer-4-tensor-system)**
- **[依存型](/ja/docs/language/dependent-types)** — 基盤となる型システムの機能。
- **[小規模 NN チュートリアル](/ja/docs/tutorials/small-nn)** — 学習におけるシェイプ型付きテンソルの実践的な使用例。
