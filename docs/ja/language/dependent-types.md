---
sidebar_position: 5
title: 依存型
description: "Verum ドキュメント: 依存型。"
locale: "ja"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/ja/docs/language/dependent-types"
---

# 依存型 {#dependent-types}

Verum は完全な依存型（値に依存する型）をサポートしています。実用的な応用例としては、長さで添字付けられた配列、証明付き API、およびキュービカル高次帰納的型（cubical higher-inductive types）があります。

:::caution{title="パス型のセクションは意図された表層構文であり、現時点で動作するものではありません"}

このページにある Σ 型、Π 型、および長さで添字付けられた配列の例は動作します。しかし、さらに下にある **path / HoTT** のブロックには、読者がすぐに直面する 2 つの問題があります。

**同梱のライブラリを読み込むと型チェッカで停止します。** `core/math/hott.vr` ではこの型を `Path` ではなく `HottPath` と呼んでいます。

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**宣言を自分で書き下すとコンパイルおよび実行できますが、何も検査されません。** `@builtin_*` 呼び出しは実際に `CubicalExtended` バイトコードに到達するため、この方法でビルドしたプログラムは値を生成します。ただし、生成される型はあらゆる型と単一化（unify）してしまいます。

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

このファイルは問題なく型チェックを通り、実行すると `x=nil` を出力します。`Int` が要求されている場所にパス型が受け入れられ、何も返さないのです。これはチェッカがこの形を見抜けないからではなく、同じ位置にある通常の型は拒否されます。

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — このブロックは反例であり、拒否されること自体が要点です。
```

この拒否が欠落するのは、特に `@builtin_path` を通じて宣言された型の場合であり、その原因はコード生成ではなく型チェッカにあります。`@builtin_*` は意味論が標準ライブラリの宣言箇所に置かれるオープンな名前空間であるため、型推論はその配下の任意の名前に対して*フレッシュな型変数*を割り当てます。その結果、その型変数は `Int` でも `Wrapped` でも、周囲のシグネチャが宣言しているあらゆる型と単一化してしまうのです。

以前これらの呼び出しに伴っていた `warning<E0410>: unknown meta-function` はなくなりましたが、それはもともと適切な診断ではありませんでした。パーサに、型チェッカと属性バリデータが備えているプレフィックス規則が欠けていたため、コンパイラが意図的に受け入れる名前を未知のメタ関数として報告してしまっていたのです。それに代わる診断は、ある名前を実装するものが何もない場合にのみ出力され、それが判明するコード生成フェーズから報告されます。

したがって、現在「値」は本物です — `@builtin_refl(x)` は `nil` にコンパイルされるのではなく、`CubicalExtended` のアームに到達します。しかし「型」は依然として上記のフレッシュな変数のままであり、そのため以下の例は本来通るべきでない箇所で型チェックを通過してしまいます。受け入れられることではなく、そこに書かれた保証を設計上の意図としてお読みください。
:::

## シグマ型（依存対） {#sigma-types-dependent-pairs}

```verum
// 長さが型の一部になっているベクタ。
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

`type ... is` の位置における `name: Type` という構文は依存束縛を導入します。2 番目以降の成分は、より前の名前を参照できます。

## パイ型（依存関数） {#pi-types-dependent-functions}

```verum
// 戻り値型が引数に依存する関数。
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// 利用側
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π 型は篩型から自然に導かれます。戻り値型 `[T; n]` は型レベルの数値ではなく、*値* `n` に依存します。

### Π の 2 つの表層形式 {#the-two-surface-forms-of-π}

Verum では、依存関数を等価な 2 通りの方法で記述できます。どちらもカーネル内の同じコア依存関数型（`Π`）へとエラボレートされます。どちらもここに記載する前にコンパイルを確認しています。

**1. 値に依存する `fn` シグネチャ** — 日常的に使う形式です。

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `where` / `ensures` 節** — 関係が複雑な場合や、証明のために別の名前を付けたい場合に適しています。

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="明示的な `Pi` 表層構文はありません"}
`Π` は依存関数型に対するカーネル側の名称であり、ユーザーコードに記述するものではありません。`type ReplicateOf<T> is Pi (n: Int) . [T; n];` はパースエラーになり、パーサは `.` の位置で停止します。上記の 2 つの形式のいずれかで依存関数自体を記述し、エラボレーションに任せてください。

以下で説明する暗黙バインダの表記も同様です。`Pi { k: K } (m: Map<K, V>) . Maybe<V>` もパースできません。暗黙パラメータは関数自身のジェネリックパラメータに記述します。`verum-source-pi-id/1` でエラボレートされる定理シグネチャでは、高階の依存法則仮定をメタ専用のランク 2 関数型 `fn<i: meta X>() -> E(...)` として記述し、明示的な項適用 `law(j)` で具体化することもでき、ネイティブリプレイでは `forall i: X. ...` と一致します。
:::

### 暗黙パラメータ {#implicit-parameters}

波括弧で書かれた Π バインダは**暗黙（implicit）**であり、Agda や Lean が扱うのと同様に、呼び出し箇所での推論によって補完されます。

Verum ではそのバインダは関数自身のジェネリックパラメータリストであり、それを記述するための独立した `Pi` 表記はありません。

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

呼び出し側は `lookup(my_map)` と記述するだけで、コンパイラが引数から `K` と `V` を合成します。呼び出し箇所を煩雑にすべきでない、証明に関連する添字には暗黙パラメータを使用してください。

### Π の宇宙 {#universe-of-a-π}

Π 型はデフォルトで `max(u_domain, u_codomain)` に属します。ここで各宇宙はバインダと本体の宇宙です。本体が `Prop` に属する場合、Π 全体も `Prop` に属します — これが命題を非可述的（impredicative）にする `imax` 規則です。詳細については[宇宙](./universes.md)を参照してください。

### 篩型との関係 {#relationship-to-refinement-types}

篩型 `T { P(self) }` は、まさに `P(x) : Prop` を伴う Σ 型（依存対）`Σ (x: T) . P(x)` です。その双対である関数の*出力*に対する篩型は、まさに Π 型 `Π (x: A) . { y: B | Q(x, y) }` です。ここではどちらも Verum の構文ではなく数学的表記で記述しています。篩型と依存型は、**1 つの機構に対する 2 つの構文**です。

## 型レベル計算 {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // 形状は型レベルで検査される
    ...
}
```

互換性のない形状で `mul` を呼び出すと、実行時パニックではなくコンパイルエラーになります。

## パス型（キュービカル） {#path-types-cubical}

`Path<A>(a, b)` は、`a` と `b` が `A` の要素として等しいことの証明です。Verum ではパス型は計算的な意味を持ちます — 等価性の証明は、それに沿って輸送（transport）できる*データ*です。

```verum
// 反射律: すべての値は自分自身とパス等価である。
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// 対称律: パスを反転する。
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// パスに沿った輸送: 等しいある型から別の型へ値を移す。
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

上記の `@builtin_refl` と同様に、`@builtin_sym` と `@builtin_transport` は `warning<E0410>` を出さずに `CubicalExtended` バイトコードアームに到達しますが、型推論は現在 `@builtin_*` 呼び出しに新しい型変数を割り当てるため、このブロックは型強制されるパス等価性ではなく意図された表層構文として扱ってください。

標準ライブラリはこれらを `core/math/hott.vr` にて `HottPath` という名前で提供しています — ここでは読みやすさのために `Path` と表記しているため、このブロックからではなくライブラリから名前をコピーしてください。右辺の `@builtin_*` 組み込み関数は、`verum_vbc::codegen::expressions::try_compile_builtin` の各アームによって、実際にコンパイラ内で `CubicalExtended` VBC（Verum バイトコード）オペコード群に結び付けられています。

まだ整っていないのはそれらの「型」であり、その理由は単に「アームがない」ということよりも具体的です。型推論には `builtin_` プレフィックス全体に対する専用のアームがあり、そのアームが返すのは*フレッシュな型変数*です。その名前の真の型はコンパイラ内部のテーブルではなく標準ライブラリの宣言箇所に置かれているため、双方向型検査がその変数を周囲のシグネチャが宣言する型と単一化する設計になっています。フレッシュな変数はあらゆる型と単一化するため、本体がシグネチャと矛盾することなくそのまま通ってしまいます — それによって何が起きるかは、このページ冒頭の囲みを参照してください。

## 区間型 {#interval-type}

区間 `I` はパスの定義域です。`I` は 2 つの端点 `i0, i1` と連続的な構造を持ちます。

```verum
type PathLike<A> is fn(i: I) -> A;
// ここで p(i0) = a かつ p(i1) = b
```

プリミティブ演算:
- `i0, i1` — 端点。
- `meet(i, j)` — 最小値。
- `join(i, j)` — 最大値。
- `rev(i)` — 反転（`1 - i`）。

## 高次帰納的型 {#higher-inductive-types}

高次帰納的型（HIT）を使うと、値だけでなく値の間の等価性である**パスコンストラクタ（path constructors）**を宣言できます。

Verum では、パスコンストラクタの端点メタデータについて 2 つの等価な表記を受け付けます。範囲形式は簡潔です。

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // Base から Base へのパス

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**型注釈形式**は数学的な `Path<C>(a, b)` の表現を反映しており、`core/math/hott.vr` 全体で使われている表記です。

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

どちらの形式もバリアント上の同じ `PathConstructor` メタデータへとローワリングされ、どちらもコンストラクタ上のユニット、タプル、およびレコードペイロードをサポートします。バリアント名は Verum のキーワード空間（`loop`、`merid` など）から取ることもできます — バリアントコンストラクタは独自の名前空間に属するため、予約済み識別子と衝突することはありません。

HIT に対するパターンマッチでは、点コンストラクタとパスコンストラクタの両方を処理しなければなりません（コンパイラによって整合性が検査されます）。

## 一価性（計算的） {#univalence-computational}

Verum のキュービカル正規化器は**計算的一価性（computational univalence）**を実装しています — 型間の同値性はそれらの間のパスとなり、そのパスに沿った輸送は演算的に振る舞います。

`ua` は Verum の公理（正準な一価性公理）として要請されており、`core/math/hott.vr` に置かれています。

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

これはメタ組み込み関数ではなく公理であるため、`ua` の使用はいずれも下流の信頼境界ツールから可視になります。具体的な同値性が得られれば、次のように輸送できます。

```verum
// 同値性に沿って値を輸送できる:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// そしてキュービカル正規化器が輸送の挙動を計算する —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — そのため実行時プロキシは存在せず、同値性は
// verum_smt.cubical_tactic のキュービカル簡約規則によって計算的に消去される。
```

## 証明の消去 {#proof-erasure}

依存型の機構は、VBC（Verum バイトコード）コード生成フェーズで**消去**されます。パス値、一価性の適用、および輸送は、バイトコード上ではノーオペレーション（no-op）または恒等演算になります。コストモデルは次のとおりです。

- 型レベル計算: コンパイル時のみ。
- 証明項: 最適化器が除去する恒等関数にコンパイルされます。
- 依存パターンマッチ: 通常のマッチと同じコードになります。

## 依存型を使うべきとき {#when-to-reach-for-dependent-types}

- **形状が重要な配列演算**: 行列積、テンソルのリシェイプ、静的ブロードキャスト。
- **プロトコル不変条件**: 「このステートマシンは、次のリクエストを受け付ける前に `Idle` に戻る」。
- **ゼロコスト検証**: 型に長さを持つ `Vec` により、境界チェックが一切不要になります。
- **HoTT スタイルの推論**: 商型、局所化、同値性として表現されたエフェクトハンドラ。

## 使うべきでないとき {#when-not-to}

- 通常の CRUD コード。通常は篩型で十分です。
- Verum を初めて読むとき。まずは篩型から始め、理由ができた段階で依存型に進んでください。

## テンソル — 型の中のシェイプ {#tensors-shape-in-the-type}

標準ライブラリの `Tensor<T: Numeric, meta Shape: [USize]>` は、依存型の実用的な適用例です。シェイプはコンパイル時のサイズリストであり、コンパイラがすべての演算をそれに対して検査します。

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // バッチ
    const H: USize,          // ヘッド
    const L: USize,          // 系列長
    const D: USize,          // ヘッドあたりの次元
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // 最終次元に対する softmax
    matmul(&probs, v)
}
```

重要な部分はすべて*型検査*されます。

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — 次元の不一致は実行時の `DimensionError` ではなくコンパイルエラーになります。
- `transpose<Perm>` は `where meta Perm.is_permutation_of(0..ndim)` を伴います。
- `softmax<_, _, Dim>` は `where meta Dim < ndim` を伴います。
- `reshape<NewShape>` は `where meta Shape.product() == NewShape.product()` を伴います。

この同じ `Tensor` 型が、CPU SIMD、GPU（MLIR）、および自動微分（`@differentiable`）のコードパスになります。実行時シェイプへ落とすことは明示的であり、`DynTensor<T>` と境界での `try_static<Shape>() -> Maybe<Tensor<T, Shape>>` 変換を用います。

## 実践例 — シェイプ安全な行列 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // コンパイルエラー: 4 != 3
}
```

シェイプの誤りは実行時の `DimensionError` ではなく型の不一致になります。このパターンを一般化した標準ライブラリの `Tensor<Dims, T>` については、**[クックブック → シェイプ安全テンソル](/ja/docs/cookbook/shape-safe)** を参照してください。

## 信頼カーネルとの関係 {#relation-to-the-trusted-kernel}

Π、Σ、Path、反射的な `Transport`、および帰納的除去にはそれぞれ `verum_kernel` 内に専用の型付け規則があり（一方、名前付き `HComp` と `Glue` は現在 `UnsupportedCubical` で拒否されます）、ポータブルな `verum-native/1` 証明書リプレイは `verum_proof` に存在します。依存型の証明は、ドメイン／コドメイン構造をそのまま保持した `CoreTerm` 値として信頼カーネルに到達するため、信頼カーネルの App 規則は捕捉回避的（capture-avoiding）に引数をコドメインへ代入し、Path 規則はキャリアに対して端点の型を検査します。

信頼カーネルは**唯一の**信頼されたチェッカです — キュービカル NbE 評価器、依存エラボレータ、あるいはタクティクのバグによって偽の定理が受け入れられることはなく、有効な証明項の構築に失敗するか、信頼カーネルのゲートで失敗するだけです。

型付け規則の完全な一覧については、**[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** を参照してください。

## 関連項目 {#see-also}

- **[キュービカル & HoTT](/ja/docs/verification/cubical-hott)** — キュービカル機能のより詳細な解説。
- **[証明](/ja/docs/verification/proofs)** — theorem / lemma / proof DSL。
- **[フレームワーク公理](/ja/docs/verification/framework-axioms)** — 外部の数学（Lurie HTT ∞-topos の結果、Connes 再構成など）からの依存的結果を公理化し、階層化されたコーパスを監査可能に保つ方法。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** — LCF スタイルの検査ループ、ポータブルな `verum-native/1` リプレイ、およびカーネル規則の境界。
- **[クックブック → シェイプ安全テンソル](/ja/docs/cookbook/shape-safe)**
- **[クックブック → calc 証明](/ja/docs/cookbook/calc-proofs)** — `Path` と証明 DSL を使った等式証明の記述。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — 依存型と SMT 検証済み不変条件の融合。
