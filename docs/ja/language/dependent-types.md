---
sidebar_position: 5
title: 依存型
description: "Verum ドキュメント: 依存型。"
locale: "ja"
canonicalId: "language/dependent-types"
canonicalSha256: "da359e09c2b000bf"
slug: "/ja/docs/language/dependent-types"
---

# 依存型 {#dependent-types}

Verum は完全な依存型（値に依存する型）をサポートしています。実用的な応用例としては、長さで添字付けられた配列、証明付き API、およびキュービカル高次帰納的型（cubical higher-inductive types）があります。

:::note{title="標準ライブラリにおけるパス型の綴り"}
標準ライブラリは `core.math.hott` からキュービカルパス型を **`HottPath`** という名前でエクスポートしています（`refl`、`sym`、`trans`、および `transport` も同様です）。型チェッカはパス型を厳密に強制します — `HottPath<Int>(7, 7)` 値を `Int` 束縛に代入すると `error<E400>: Type mismatch` で失敗します。

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## シグマ型（依存対） {#sigma-types-dependent-pairs}

```verum
// 長さがシグマ対の第 1 成分として保持されるベクタ。
type Vec is n: Int, data: [Int; n];

// 固定長配列 `[Int; n]` にはインプレースの `.push` メソッドが存在しないため、
// 長さを変更する操作では新しい配列を裏付けとした新たなシグマ対を返すか、
// 長さの篩型を持つ動的な `List<Int>`（`List<Int> { self.len() == n }`）を使用します。
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

`type ... is` の位置における `name: Type` という構文は依存束縛を導入します。2 番目以降の成分は、より前の名前を参照できます。

## パイ型（依存関数） {#pi-types-dependent-functions}

```verum
// 戻り値型がコンパイル時の長さパラメータに依存する関数。
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// 利用側
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

固定長配列型 `[T; N]` では、レイアウトと境界を静的に確定させるためにコンパイル時の `meta N: USize` 長さパラメータが必要です。実行時に長さが決まる場合は、`List<T>{self.len() == n}` のような動的サイズのコレクション上で不変条件を表現してください。

### Π の 2 つの表層形式 {#the-two-surface-forms-of-π}

Verum では、依存関数を等価な 2 通りの方法で記述できます。どちらもカーネル内の同じコア依存関数型（`Π`）へとエラボレートされます。

**1. 値に依存する `fn` シグネチャ** — 日常的に使う形式です。

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `requires` / `ensures` 契約節** — 関係が複雑な場合や、入力と出力を明示的に関連付けたい場合に適しています。

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="明示的な Pi 表層構文はありません"}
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

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

標準ライブラリはこれらを `core.math.hott` にて `HottPath` という名前で提供しています — 上記の概念的なシグネチャでは読みやすさのために `Path` と表記しています。`@builtin_refl`、`@builtin_sym`、および `@builtin_transport` の組み込み関数は `CubicalExtended` VBC オペコード群へとローワリングされ、それぞれのパス等価性シグネチャに対して型検査されるため、`Int` のような無関係な型が期待される場所に `HottPath` を返したり束縛したりすると `error<E400>` で拒否されます。

## 区間型 {#interval-type}

組み込みのキュービカル区間は `core.math.hott` で `public type I is @builtin_interval;` として宣言されています（パスの定義域であり、端点 `i0` と `i1` および連続的なド・モルガン代数（De Morgan algebra）構造を持ちます）。その区間演算は `core.math.cubical` にあります。

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// ここで p(i0) = a かつ p(i1) = b
```

プリミティブ演算（`core.math.hott` / `core.math.cubical`）:
- `i0, i1` — 端点（`core.math.hott` / `core.math.cubical`）。
- `meet(i, j)` — 最小値（`core.math.cubical`、`@builtin_interval_meet` をラップ）。
- `join(i, j)` — 最大値（`core.math.cubical`、`@builtin_interval_join` をラップ）。
- `rev(i)` — 反転 `1 - i`（`core.math.cubical`、`@builtin_interval_rev` をラップ）。

## 高次帰納的型 {#higher-inductive-types}

高次帰納的型（HIT）を使うと、値だけでなく値の間の等価性である**パスコンストラクタ（path constructors）**を宣言できます。

`grammar/verum.ebnf` では簡潔な範囲端点形式（`= a..b`）が規定されており、`core/math/hott.vr` の `S1` と `Susp` で使用されています。

```verum
type S1 is
    | base
    | loop_path() = base..base;          // base から base へのパス

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

現行のパーサ（`verum_fast_parser`）は `HottPath<C>(a, b)` を反映した**型注釈形式**も受け付けます（`core/math/hott.vr` の `Pushout` で使用されています）。

```verum
type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

どちらの形式もバリアント上の同じ `PathConstructor` メタデータへとローワリングされ、どちらもコンストラクタ上のユニット、タプル、およびレコードペイロードをサポートします。バリアント名は Verum のキーワード空間（`loop`、`merid` など）から取ることもできます — バリアントコンストラクタは独自の名前空間に属するため、予約済み識別子と衝突することはありません。

HIT に対するパターンマッチでは、点コンストラクタとパスコンストラクタの両方を処理しなければなりません（コンパイラによって整合性が検査されます）。

## 一価性（計算的） {#univalence-computational}

Verum のキュービカル正規化器は**計算的一価性（computational univalence）**を実装しています — 型間の同値性はそれらの間のパスとなり、そのパスに沿った輸送は演算的に振る舞います。

`ua` は Verum の公理（正準な一価性公理）として要請されており、`core/math/hott.vr` に置かれています。

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

これはメタ組み込み関数ではなく公理であるため、`ua` の使用はいずれも下流の信頼境界ツールから可視になります。具体的な同値性が得られれば、次のように輸送できます。

```verum
// 同値性に沿って値を輸送できる:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// そしてキュービカル正規化器が輸送の挙動を計算する —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — そのため実行時プロキシは存在せず、同値性は
// verum_types::cubical と verum_smt::cubical_tactic のキュービカル簡約規則によって計算的に消去される。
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
- **HoTT スタイルの推論**: 商型、局所化、および同値関係のもとで表現された代数的構造。

## 使うべきでないとき {#when-not-to}

- 通常の CRUD コード。通常は篩型で十分です。
- Verum を初めて読むとき。まずは篩型から始め、理由ができた段階で依存型に進んでください。

## テンソル — 静的および実行時シェイプ {#tensors-shape-in-the-type}

Verum は、コンパイル時のシェイプ追跡と実行時シェイプの N 次元テンソル計算を 3 つのサーフェスに分離しています。

1. **言語レベルの CPU テンソルリテラル**（`tensor<D1, D2> Float32 { ... }`）— 具体的な各次元の大きさ（extent）をコンパイラが直接追跡し、実行前にブロードキャストの不一致を検出します（**[テンソル型](/ja/docs/language/tensor-types)** を参照）。
2. **コンパイル時シェイプの配列および行列**（`[T; N]`、ならびに `core.math.linalg` の `StaticVector<T, N>` と `StaticMatrix<T, M, N>`）— 次元は `meta` パラメータ（`N: meta USize`）であり、ユーザーコードでは `Shape: meta [USize]` でパラメータ化された静的シェイプのラッパーを構築できます。
3. **実行時シェイプの N 次元テンソル**（`core.math.tensor`）— `public type Tensor<T> is DynTensor<T>;` は単一の要素型パラメータを取り、動的にシェイプを検証する自由関数群（`matmul`、`transpose`、`permute`、`softmax`、`reshape`）を公開します。

`core.math.tensor.Tensor<T>` に対するスケール付きドット積アテンションカーネルは、これらの実行時シェイプの自由関数を使用します。

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // シェイプ [B, H, L, D]
    k: &Tensor<Float>,   // シェイプ [B, H, L, D]
    v: &Tensor<Float>,   // シェイプ [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // 最終軸に対する softmax
    matmul(&probs, v)                            // [B, H, L, D]
}
```

カスタムのランク N ラッパーをまたいでシェイプ不変条件を静的に検査したい場合は、正規の `name: meta Type` 構文でラッパー型をパラメータ化し、`where meta` 制約を付与します。

```verum
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## 実践例 — シェイプ安全な行列 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

シェイプの誤りは実行時の `DimensionError` ではなく型の不一致になります。`core.math.tensor` の実行時シェイプ `DynTensor<T>` / `Tensor<T>` と併せて、`core.math.linalg` の `StaticMatrix<T, M, N>` については、**[クックブック → シェイプ安全テンソル](/ja/docs/cookbook/shape-safe)** を参照してください。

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
