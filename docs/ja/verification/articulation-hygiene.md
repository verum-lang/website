---
sidebar_position: 18
title: "アーティキュレーション衛生（Articulation Hygiene）"
description: "Verum ドキュメント: アーティキュレーション衛生（Articulation Hygiene）。"
locale: "ja"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/ja/docs/verification/articulation-hygiene"
---

# アーティキュレーション衛生（Articulation Hygiene） {#articulation-hygiene}

> Verum におけるあらゆる "self-X" 表面構文は `(Φ, Φ^κ, t)` へと分解されます。ここで Φ は明示的な自己関手、Φ^κ はその κ 回反復、t は終対象または不動点対象です。この深さ証人により、パラドックスごとの個別対策を必要とせずに、コンパイル時に Yanofsky パラドックス図式を遮断します。

アーティキュレーション衛生（Articulation Hygiene）は、カーネルの [`K-Refine`](trusted-kernel.md) 深さ検査に対する表面構文側の相棒です。`K-Refine` が CoreTerm レベルで厳格な M 反復の深さ階層化を強制するのに対し、アーティキュレーション衛生は同じ規律を Verum の表面構文に引き上げます。すなわち、すべての再帰型、余再帰的観測、HIT パスセル、再帰関数、または `self` を伴うプロトコル本体に対して、明示的な自己関手 Φ と深さ証人 κ からなる `(Φ, κ, t)` 分解を持つことが要求されます。

このページは [VVA](../architecture/verification-pipeline.md) §13 の規範仕様です。

---

## クイックスタート {#quick-start}

独立した階層を生の整数に潰すのではなく、概念的な境界を保つために異なる名前付きラッパー型を使用します：

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. 原則 (NO-19) {#1-principle-no-19}

衛生原則は単一の書換え法則です：

> **NO-19.** 再帰的に自身を参照する Verum のあらゆる表面形式（`Self`、`This`、`Same`、`Own`、コンストラクタ引数内の型自身の名前、`@recursive` / `@corecursive` マーカー、HIT のパスセルバリアント、meta 内のクォート構文）は、次の 3 つ組 `(Φ, Φ^κ, t)` に還元可能でなければなりません：
>
> - **Φ** は台圏上の*明示的な*自己関手であること；
> - **Φ^κ** は確定した順序数 κ（1、ω、ω^op、…）によるその κ 回反復であること；
> - **t** はその反復によって到達される*名前付きの*終対象または不動点対象であること。

この 3 つ組は*深さ証人（depth witness）*です。`(Φ, κ, t)` が存在することは、自己参照が確定回数の M 反復ステップを経由していることを意味し、カーネルは `dp(self) ≥ dp(carrier) + 1` を強制するようなあらゆる再帰的利用を拒否できます。これはまさに [Yanofsky 2003](https://arxiv.org/abs/math/0305282) が普遍的パラドックス図式に必要であると示した不等式であり、これを表面構文で遮断することで、Russell、Curry、Cantor、Burali-Forti、Tarski、Lawvere、Girard、Gödel 型対角線論法、Löb、Grelling–Nelson をすべて一挙に封じます。

ここで Verum は両極端の中間に位置します：

- **Coq / Lean / Agda**：帰納的コンストラクタに対する厳格な正値性検査（strict positivity check）によって非可述性（impredicativity）を禁止し、残る問題を個別にパッチ当てします（Coq の `Set` 非可述-Prop トグル、Lean の商公理健全性証明、Agda の `--without-K`）。各システムは*異なる*パラドックス遮断機構の集合を内部化しています。
- **Haskell / OCaml**：パラドックスをまったく遮断しません（`forall a. a` に値が存在すれば System F は Russell 型付けを許容し、健全性はランタイムに委ねられます）。

Verum の立場：単一の規則（`K-Refine` と、その表面構文への持ち上げとしてのアーティキュレーション衛生）がすべてのパラドックス図式を同時に閉じ、実装コストは §13.2 分解表のサイズである 8 行に抑えられます。

---

## 2. 衛生表 (§13.2) {#2-the-hygiene-table-13-2}

| 表面形式 | 分解 `(Φ, κ, t)` |
|---|---|
| `Self`（プロトコル本体内） | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| ミュータブル `&mut self` | `(Id_via_write, 1, current)` |
| 帰納型 `type T is Base \| Rec(T)` における `Rec(...)` | `(T_succ, ω, least_fp)` |
| 余帰納型 `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| `Loop() = Base..Base` を持つ HIT `S1` | `(loop_action, ω, base)` |
| クォート `quote { expr }`（meta） | `(Meta_lift, 1, expr_ast)` |

**3 つ組の読み方。** 各 3 つ組は、その表面形式が `t` に `Φ` を κ 回反復適用したものを表すと読みます。

- `(Id, 1, receiver_object)` — 自明な分解：プロトコル本体内の `self` は、恒等関手を 1 回適用した後のレシーバです。
- `(T_succ, ω, least_fp)` — 帰納型は `Base` から ω 回反復して到達される*後者関手（successor functor）* `T_succ(X) = Base + Rec(X)` の最小不動点です。
- `(T_prod_A, ω^op, greatest_fp)` — 余帰納型は `T_prod_A(X) = A × X` の（ω^op = 逆極限構成による）*最大*不動点です。
- `(loop_action, ω, base)` — HIT パスセルバリアント `Loop() = Base..Base` は、ω 回反復後のループ `Loop : base = base` の作用を表します。
- `(Meta_lift, 1, expr_ast)` — meta システムにおける式のクォートは、構文から AST への昇格関手 `Meta_lift` の 1 回適用です。

この分解は 2 つの場面で重要です。**ドキュメントとしては**、読者が各構文要素の圏論的構造を理解するのに役立ちます。**コンパイラ規律としては**、カーネルが `K-Refine` の `dp` 計算へ代入できる確定した κ を与えます。

---

## 3. コンパイラによる強制 {#3-compiler-enforcement}

衛生検査は 2 つのレイヤーに分かれて段階的に適用されます。すなわち、コーパスのプロファイルを可視化する*レポーター*と、分解不可能な自己参照をコンパイル時エラーにする拘束力のある*カーネルパス*です。

### 3.1 監査レポーター {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # CI 向け
```

レポーターは現在のプロジェクトマニフェストディレクトリ配下のすべての `.vr` ファイルを走査し（位置パス引数は受け付けません）、型宣言および関数宣言を検査して §13.2 の表に従って各自己参照的な表面形式を分類します。これは拘束力を持たず、作成者がレビューできるようにコーパスの衛生プロファイルを可視化することを目的としています。

認識される表面構文：

| 検出される表面構文 | 衛生クラス | 分解 |
|---|---|---|
| `type T is Base \| Rec(T)`（パス自己参照） | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)`（ジェネリック自己参照） | `inductive` | 同上 |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base`（パスセルバリアント） | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)`（ニュータイプ本体） | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

再帰ウォーカーは意図的に保守的です。`TypeKind::{Path, Generic, Tuple, Array, Slice, Function, Reference, DependentApp, PathType}` の内部を再帰的に探索して任意のネストされた型位置における再帰を検出しますが、型エイリアスは辿りません。この方向での保守性（偽陰性）は許容されますが、逆方向（過剰なフラグ付け）は有効なコードを遮断してしまいます。

**出力例：**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

JSON 出力も同じデータを `schema_version: 1` 付きで出力し、CI で決定論的に消費できるようになっています。

### 3.2 厳格な衛生ゲート {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

厳格なゲートは、衛生検査を助言的レポートから拘束力のある CI 失敗へと昇格させます。プロジェクトマニフェストディレクトリ配下のすべての `.vr` ファイルを走査し、関数本体を検査します：

1. `self` レシーバパラメータを持つメソッド（`self` や `Self.Item`、`&mut self` などの関連射影が囲む宣言によって正当に束縛されている箇所）は許可されます。
2. 自由関数は、式のツリー全体にわたり生の分解されていない `self` 出現がないか再帰的に検査されます。
3. 自由関数本体内のあらゆる生の `self` はコード `E_HYGIENE_UNFACTORED_SELF` で報告され、`verum audit --hygiene-strict` は非ゼロで終了します。

CI で厳格な衛生検査が有効になっている場合、分解されていない `self` 参照はビルドを機械的に失敗させます。`--hygiene` は帰納型、余帰納型、HIT、ニュータイプ、再帰、および余再帰サーフェスにわたる対の助言的プロファイルを提供します。

---

## 4. 具体例 {#4-worked-examples}

### 4.1 `Nat` — 規範的な帰納型 {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

レポーター分類：`inductive`、分解 `(T_succ, ω, least_fp)`。後者関手 `T_succ(X) = 1 + X` は `Zero` から ω 回反復したところに最小不動点を持ちます — これは Maybe モナドの始代数としての ℕ のよく知られた構成です。

`K-Refine` の観点では、`dp(Nat) = 1`（コンストラクタの宇宙より 1 つ上の M 反復ステップ）であるため、`Nat` 上の任意の述語は `dp(P) < 2` — すなわち `P` が宇宙 ≤ 1 に属することを満たさなければなりません。`Nat.eq` のような述語は宇宙 0 に属し不等式を満たしますが、対角述語 `λ n. ¬(P_n n)`（Russell 流）は `dp(P)` をしきい値を超えて押し上げるため拒否されます。

### 4.2 `Stream<A>` — 規範的な余帰納型 {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

レポーター分類：`coinductive`、分解 `(T_prod, ω^op, greatest_fp)`。関手 `T_prod_A(X) = A × X` は逆極限として最大不動点を持ちます — これは帰納型の場合の圏論的双対です。生産性（各観測ステップが停止すること）は `K-Refine` の余再帰側の側面です。

### 4.3 `S1` — 円（HIT） {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

レポーター分類：`higher-inductive`、分解 `(path_action, ω, base)`。パスセルバリアント `Loop() = Base..Base` は台空間におけるループの作用を表します — これこそが HIT を通常の帰納型から区別するホモトピー論的内容です。分解の κ = ω は、ループ作用の任意回の反復が許容されることを示しています（ホモトピーにおいて `Loop ∘ Loop ∘ Loop = Loop`）。

### 4.4 `@recursive` および `@corecursive` 関数 {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` は `(unfold_f, ω, fix_f)` へと分解されます — 不動点までの関数の明示的な展開です。`@corecursive` は双対的に `(corec_g, ω^op, fix_g)` へと分解されます。この属性はレポーターが分類する表面マーカーであり、カーネルパスはさらに本体内部の停止性／生産性を検査します。

---

## 5. 他システムとの関係 {#5-relation-to-other-systems}

| システム | Yanofsky パラドックス図式の遮断方法 |
|---|---|
| Coq | `Inductive` に対する厳格な正値性検査；非可述 `Prop` トグル；公理ごとの健全性レビュー（整礎再帰のための `Acc`）。 |
| Lean 4 | 厳格な正値性；カーネルに組み込まれた商公理健全性；非可述 `Type` なし。 |
| Agda | `--without-K` フラグ；正値性チェッカー；非可述性なし；オプトインとしての sized types。 |
| Idris 2 | 量的型理論（Quantitative Type Theory）；全体性チェッカーが非生産的な余再帰を拒否。 |
| F* | SMT 解決を伴う篩部分型；組み込みの HIT サポートなし。 |
| Verum（本システム） | 単一のカーネル規則 `K-Refine`（`dp(P) < dp(A) + 1`）＋ その表面持ち上げとしてのアーティキュレーション衛生。§13.2 の表は自己参照的な表面形式の*完全な*列挙であり、あらゆる形式がカーネルの深さ検査へ代入可能な 3 つ組へ対応付けられます。 |

Verum が取るトレードオフは*網羅的な幅より一様性（uniformity over breadth）*です。単一の規則ですべてのパラドックス形状を覆う代わりに、すべての自己参照的構文要素に §13.2 のエントリを持つことを要求します。新しい自己参照的構文要素が表面構文として適法になるには、衛生表の拡張が必要です。

---

## 6. コードベース内の参照箇所 {#6-where-to-look-in-the-codebase}

| サーフェス | ソース |
|---|---|
| レポーター — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_with_format`） |
| 厳格ゲート — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_strict_with_format`）、`crates/verum_cli/src/commands/audit_gate.rs` 経由でゲート |
| `E_HYGIENE_UNFACTORED_SELF` 診断 | `crates/verum_cli/src/commands/audit.rs` |
| 表面形式リグレッションスイート | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| カーネル側プリミティブ | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. 実装サーフェス — カーネル側プリミティブ {#7-implementation-surface-the-kernel-side-primitives}

アーティキュレーション衛生規律は 3 つのカーネルモジュールに実装されています（[kernel-module-map](./kernel-module-map.md) に一覧があります）：

| モジュール | 役割 |
|---|---|
| `verum_kernel::factorisation` | `FactorisationSystem` と `Factorisation` データ型、決定可能述語 `is_orthogonal`、アルゴリズム的構築器 `factorise`、`build_epi_mono_factorisation`（HTT 5.2.8.4）、`build_n_truncation_factorisation`（HTT 5.2.8.16）、`build_localisation_factorisation`（HTT 5.2.7.5）、`factorisation_uniqueness`、`closure_under_composition` |
| `verum_kernel::depth` | 有限 M 反復深さ用の `m_depth(term)`（Diakrisis T-2f*）；順序数値をとる様相深さ用の `m_depth_omega(term) -> OrdinalDepth`（Theorem 136.T 超限階層化）；`md^ω(P) < md^ω(A) + 1` に基づき篩型形成を制御するカーネル規則エントリポイント `check_refine_omega` |
| `verum_kernel::truncation` | HIT パスセル分解 `(loop_action, ω, base)` で使用される n-切断 `τ_{≤n}`（Lurie HTT 5.5.6） |

§1 の `(Φ, κ, t)` 3 つ組は次のように直接対応します：
- `Φ` ↔ `FactorisationSystem.left_class_name` / `Factorisation.left_factor` クラス生成子、
- `κ` ↔ `OrdinalDepth` カントール標準形（Cantor-normal-form）の値、
- `t` ↔ `truncation::Truncation` レコード（`level: Ordinal` を保持）。

CLI の `verum audit --hygiene` および `--hygiene-strict` パスはプロジェクト宣言に対する AST ウォーカーであり、分解されていない生の `self` 参照を `E_HYGIENE_UNFACTORED_SELF` で拒否します（カーネル内の `verum_kernel::{factorisation, depth, truncation}` プリミティブとは独立しています）。

## 8. 関連資料 {#8-further-reading}

- [カーネルモジュールマップ](./kernel-module-map.md) — この規律で使用されるカーネルモジュールの完全な一覧。
- [信頼カーネル](./trusted-kernel.md) — `K-Refine` 規則とそのメタ理論。
- [Cubical / HoTT 入門](./cubical-hott.md) — `(loop_action, ω, base)` 分解の元となる HIT パスセル。
- [フレームワーク公理](./framework-axioms.md) — 公理に紐付いたサーフェスが衛生検査とどう相互作用するか。
- [リフレクションタワー](./reflection-tower.md) — 衛生規律がその下に置かれる MSFS ベースのメタ健全性レイヤー。
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
