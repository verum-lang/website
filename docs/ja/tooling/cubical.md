---
sidebar_position: 22
title: キュビカル型理論 / HoTT カタログ
description: "Verum ドキュメント：キュビカル型理論 / HoTT カタログ。"
locale: "ja"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/ja/docs/tooling/cubical"
---

# `verum cubical` — キュビカル型理論 + HoTT プリミティブカタログ {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum は基礎論に関して中立です。古典論理、キュビカル型理論、ホモトピー型理論（HoTT）はすべて
コーパスごとのトグル設定のもとで共存します。このページでは、キュビカル／HoTT レイヤー向けの
**型付きプリミティブ一覧**を取り上げます。これらはカーネルが検査する基本構成要素であり、パス帰納法、
輸送（transport）、貼り合わせ（glue）、あるいは一価性（univalence）を必要とするときに証明から参照されます。

## クイックスタート {#quick-start}

実行可能なモジュール内で、`core.math.hott` から `HottPath<T>(x, x)` 型の
反射律の証拠項 `refl(x)` を構築します：

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## メンタルモデル {#mental-model}

キュビカル型理論は命題的等式を**型付きパス**で置き換えます。`A` における `x` と `y` の間のパスは
`Path A x y` 型を持つ型付きオブジェクトです。関数はパスに対して関手的に作用し（`ap`）、
パスは反転（`sym`）および合成（`trans`）が可能で、普遍的なエリミネータ（`J` / パス帰納法）により
パス上の任意の動機（motive）を反射的なケースへ帰着させることができます。

パスの上に、キュビカルレイヤーは次の要素を追加します：

- **輸送（Transport）**（`transp` / `coe` / `subst`） — 型の族（line of types）に沿って項を移動させます。
  計算上の基本プリミティブです。
- **合成（Composition）**（`hcomp` / `comp`） — 立方体を埋めます。パスを計算論的に振る舞い良くする
  Kan 線維構造（Kan-fibrancy）です。
- **貼り合わせ（Glue）**（`Glue` / `unglue`） — 面（face）に沿って部分的な型を貼り合わせます。
  これが**一価性を構成的にする**プリミティブです。
- **一価性（Univalence）**（`ua : Equiv A B → Path U A B`） — 同値な型同士は（宇宙 `U` において）等しいです。
  `Glue` から構成的に導出可能です。

Verum はこれらを単一の型付きカタログとして提供しており、IDE・ドキュメント・CI のすべてが同じデータを消費します。

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

カタログのすべてのエントリを 1 行の意味論サマリー付きで一覧表示します。
`--category` で概念グループによる絞り込みができます。有効な値は
`identity`、`path_ops`、`induction`、`transport`、`composition`、`glue`、`universe` です。

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

単一のプリミティブに関する構造化された詳細ドキュメント（シグネチャ、セマンティクス、標準例、
関与する計算規則、および安定したドキュメントアンカー）を表示します。

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

エイリアス：`transport` → `transp`、`ua` → `univalence`、`J` / `path_induction` → `j_rule`、
`coercion` → `coe` など。未知の名前を指定すると非ゼロの終了コードを返します。

### `rules` {#rules}

完全な計算規則インベントリ — カタログが文書化しているすべての簡約規則です。カタログには **32 個の標準規則**が記載されており、
恒等性（`path-refl`、`path-J`、`path-J-refl-elim`）、パス演算（`sym-sym-id`、`sym-refl`、`trans-assoc`、`ap-trans`、`apd-refl`）、
輸送（`transp-const`、`transp-fill`、`coe-uncurry`、`subst-refl`）、合成（`hcomp-id-when-empty-system`、`comp-collapses-to-hcomp`）、
貼り合わせ（`glue-on-true-face`、`glue-on-false-face`、`glue-equiv`、`unglue-glue`）、同値（`equiv-id`、`equiv-trans`、`equiv-sym`）、および
一価性（`ua-id`、`ua-trans`、`ua-sym`、`ua-unique`）を網羅しています。

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

`hcomp` / `comp` / `Glue` を駆動する境界条件である CCHM 面論理式（face formula）をパースおよび検証します。

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

パーサは標準の Unicode 文法（`∧` / `∨` / `⊤` / `⊥`）および ASCII 代替記法（`/\` / `\/` / `top` / `bot` /
`and` / `or`）を受け付けます。優先順位は `∧` が `∨` より強く結合し、丸括弧で上書きできます。
定数は `0` / `1` / `⊤` / `⊥` / `top` / `bot` です。

JSON 出力にはパースされた AST、正規化された文字列表現、および自由変数が含まれ、立方体の境界構造を
プログラムから検査する必要がある IDE 統合で役立ちます。

## 17 の標準プリミティブ {#the-17-canonical-primitives}

### 恒等性（3） {#identity-3}

- **`path`** — 型付き等式。`Path A x y` は `A` における `x` から `y` へのパスの型です。
- **`path_over`** — 基底パス上の異種（heterogeneous）パス。依存関手性で用いられます。
- **`refl`** — 反射律。`refl A x : Path A x x`。

### パス演算（4） {#path-operations-4}

- **`sym`** — パスの対称性。対合的：`sym (sym p) ≡ p`。
- **`trans`** — パスの連結。結合的であり、左右の単位元は `refl` です。
- **`ap`** — パスに対する関手的作用。
- **`apd`** — パスに対する依存関手的作用。

### 帰納法（1） {#induction-1}

- **`j_rule`**（エイリアス：`j`、`path_induction`） — J 規則。
  パス帰納法であり、`refl` 上のエリミネータを基底ケースへ簡約します。

### 輸送（3） {#transport-3}

- **`transp`**（エイリアス：`transport`） — 型の族に沿った輸送。HoTT プリミティブです。
- **`coe`**（エイリアス：`coercion`） — パスを横切る強制変換（coerce）。`transp` として定義可能です。
- **`subst`** — パスに沿った代入。

### 合成（2） {#composition-2}

- **`hcomp`** — 同種合成（homogeneous composition）。Kan 線維性を駆動する CCHM プリミティブです。
- **`comp`** — 異種合成（heterogeneous composition）。変化する型の族に対する `hcomp` の一般化です。

### 貼り合わせ（2） {#glue-2}

- **`glue`** — 面に沿って部分的な型を貼り合わせます。一価性を実現するプリミティブです。
- **`unglue`** — `glue` 項のデストラクタ。

### 宇宙（2） {#universe-2}

- **`equiv`** — 型付き同値の型。
- **`univalence`**（エイリアス：`ua`） — `Equiv A B → Path U A B`。
  `Glue` から構成的に導出可能です。`ua-unique` は標準パスまでの同値性を強制します。

## 実装の境界 {#implementation-boundaries}

CLI はプリミティブカタログ、名前付き計算規則、および Unicode / ASCII 構文・優先順位・括弧・自由変数追跡を
備えた面論理式パーサを提供します。面をパースおよびレンダリングしただけではキュビカル証明の認証にはなりません。

ライブラリの利用者は `verum_verification::cubical` の `FaceFormula::lower_scoped` を使って、明示的な次元スコープを
検査し、カーネルの標準的な面代数へとローワリング（lowering）できます。未知の次元は簡約前に拒否されます。
正規化は 2 つの端点面と区間全体の区別を保持します。

名前付きカーネルは通常のパス輸送と依存パス形成をサポートしています。一般的な `CoreTerm::HComp`、任意の `CoreTerm::Glue`、および高次帰納的消去は、それぞれの完全な境界判断およびコヒーレンス判断が実装されるまで `verum_kernel::infer` によって拒否されます。一方、`verum_kernel::total_glue` は全被覆面（total faces）および有限の部分被覆（finite partial covers）に対する導出済み厳密同型 Glue 規則（`TotalGlue`、`PartialGlue`、`GlueCover`）を提供します。カタログの数学的規則は完全なキュビカル演算を記述するものであり、すべての演算が一般的に実装されていることを証明するものではありません。[キュビカル証明の境界](/ja/docs/verification/cubical-hott#computational-univalence) を参照してください。

## CI での利用 {#ci-usage}

下流のコンシューマを更新せずにプリミティブが追加・削除された場合に失敗するよう、カタログの形状を固定します：

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — 証明本体を駆動するコンビネータサーフェスです。
  キュビカルプリミティブはタクティックが操作するカーネルレベルの演算にあたります。
- **[検証 → cubical-hott](/ja/docs/verification/cubical-hott)**
  — 検証側の統合：キュビカルプリミティブが `@verify(formal)` にどのように関与するか。
- **[自動論文生成ツール](/ja/docs/tooling/auto-paper)** — 各プリミティブの `doc_anchor` は、
  レンダリングされた論文におけるフォーマット横断の安定したハイパーリンクに利用されます。
