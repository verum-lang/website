---
sidebar_position: 6
title: "kernel_v0 — Verum のブートストラップメタ理論"
description: "Verum 側のブートストラップ規則記述、そのマニフェスト、および監査ポリシーと実行可能なセルフホスト型チェッカーとの境界。"
slug: "/ja/docs/verification/kernel-v0"
locale: "ja"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — Verum のブートストラップメタ理論 {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` は、ホスト実装における信頼基盤証明項チェッカーの **Verum 言語版**ミラーです。`core/verify/kernel_v0/` に配置されており、ブートストラップマニフェストとその監査で使用される、人間が監査可能な 10 規則の規則記述を備えています。この存在は、他のすべてのカーネル規則やセルフホスト型の検査実装を確立するものではありません。

アーキテクチャ上の目標は、検証可能なブートストラップ連鎖を持つ実行可能な Verum チェッカーです。現在のレジストリスロットは Rust ラッパーであり、直接チェッカーを呼び出した後に規則マニフェストとポリシーを検査します。セルフホスティングには、追加の実装とコンパイル信頼の論証が必要です。

階層化された 3 規則ティアアーキテクチャについては[信頼カーネル](./trusted-kernel.md)を参照してください。第 3 のアルゴリズムスロットとしての `kernel_v0` を含む 3 カーネル差分テストについては[3 カーネルアーキテクチャ](./two-kernel-architecture.md)を参照してください。

## クイックスタート {#quick-start}

カーネル信頼境界のもとで簡潔に検査される最小限の順序保存補題を検証します：

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. アーキテクチャの全体像 {#1-the-architectural-picture}

```text
Verum 側の規則記述 → ブートストラップマニフェストと引用
                                           ↓
.vproof → 直接 Certificate::verify → マニフェスト / ポリシー検査
                                           ↓
                              kernel_v0 レジストリスロットの判定
```

マニフェストは規則を「構造的に解消済み（structurally discharged）」「フレームワークに帰属（attributed to a framework）」「未解決義務あり（carrying an outstanding obligation）」に分類します。未解決 IOU リストが空であることは、その分類の性質にすぎません。引用されたすべての結果がローカル証明としてリプレイされたことや、リストから実装の健全性が従うことを意味するものではありません。

## 2. 10 個の最小規則 {#2-the-10-minimal-rules}

| 規則 | ファイル | ステータス | 説明 |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | コンテキスト内の変数参照：`Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — レベル式（`Concrete`/`Var`/`Succ`/`Max`）に対して多相な宇宙階層化 |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π 型形成：`U(max(n,m))` における `(A:U(n)) → (B:U(m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ 導入：束縛子のもとでの本体の型が Π 型を与える |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | 適用除去と代入 |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β 簡約 `(λx.M) N ⤳ M[N/x]` は型を保存する |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | `x ∉ FV(f)` のときの η 同値 `λx.(f x) ≡ f` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | 部分型付け（宇宙の累積性） |
| K-FwAx | `rules/k_fwax.vr` | Proved | 基礎理論認識公理の受理（Prop のみ） |
| K-Pos | `rules/k_pos.vr` | Proved | 正値性検査（Berardi 1998 — 非正値 ⇒ ⊥） |

10 規則のブートストラップマニフェストは独自の `DischargeStatus` を使用しています。4 つの規則を構造的に解消済み、6 つの規則を `DischargedByFramework` として分類しています。このラベルは引用を記録するものです。独立したカーネル規則スキーマインベントリでは、未検証の引用に対して `UnverifiedFrameworkReference` を使用し、欠落しているモデル判断を明示的に追跡しています。[フレームワーク公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)を参照してください。

監査ゲート `verum audit --kernel-v0-roster` はマニフェストを走査し、すべての規則に対応する `.vr` ファイルが存在することを確認します。マニフェストとファイルシステムの間のドリフトはビルド失敗となります。

## 3. 信頼基盤 — 監査者が読むもの {#3-trust-base-what-the-auditor-reads}

信頼基盤は、監査者が最初から最後まで通読できるほど小さく保たれています。

| コンポーネント | 信頼への寄与 |
|---|---|
| `proof_checker` モジュール | 拡張 CoC チェッカー（宇宙多相を備えた Π/Σ/Id、1 階添字付き帰納型、および透過的な局所定義） — 17 規則、双方向の `infer` + `check` |
| `kernel_v0/` Verum ソース | 人間が監査可能な 10 規則ミラー。規則ごとに 1 ファイルと健全性補題 |
| マニフェスト検証器 | 構造的型検査 + マニフェスト監査清浄性 + メタ健全性フットプリント + 規則ごとの厳密組み込みディスパッチ |

Verum 側の記述により、判断と義務を言語内で検査できるようになります。完全なセルフホスティングを主張するには、さらにチェッカーの実行、コンパイラを通じた保存性、および明示的なブートストラップ信頼連鎖が必要です。実装言語を変更するだけでは、これらの義務は解消されません。

## 4. 差分カーネルにおける役割 {#4-the-differential-kernel-role}

`kernel_v0` は `verum audit --differential-kernel` における**第 3 のスロット**です。

| スロット | 実装 | ステータス |
|------|----------------|--------|
| 1 | `proof_checker`（Algorithm A — 双方向 + WHNF） | 有効（active） |
| 2 | `proof_checker_nbe`（Algorithm B — NbE） | 有効（active） |
| 3 | `KernelV0Kernel`（Algorithm C — Verum ソースの `kernel_v0/` マニフェストを消費するマニフェスト駆動検証器） | 有効（active） |

差分ゲートの不変条件は強固です。すべての証明書が選択されたレジストリスロット間で比較されます。第 3 スロットは第 1 スロットに依存するため、不一致が生じた場合は項検査とポリシー結果の両方を検査する必要があります。

## 5. ファイルレイアウト {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← アーキテクチャ概要
├── mod.vr                    ← モジュール集約
├── core_term.vr              ← CoreTerm 帰納型（proof_checker::Term をミラー）
├── context.vr                ← Context（ド・ブラウン添字付き型スタック）
├── judgment.vr               ← Γ ⊢ t : T 判断（well-typedness）
├── soundness.vr              ← トップレベル健全性補題
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← 補題概要
    ├── mod.vr                ← 補題集約
    ├── beta.vr               ← β 合流性（ニューマンの補題）
    ├── eta.vr                ← η 合流性
    ├── sub.vr                ← 部分型付けの反射律 / 推移律
    ├── subst.vr              ← 代入補題
    └── cartesian.vr          ← コンテキストのデカルト閉性
```

すべてのファイルは、人間が直接読める Verum ソースコードです。

## 6. 規則ごとの詳細記述 — `K-Var` の具体例 {#6-per-rule-verbosity-k-var-worked-example}

代表的なファイル（`rules/k_var.vr`）には以下が含まれています。

- 判断：整形式なコンテキストに対する `Γ ⊢ Var(n) : Γ[n]`。
- Verum エンコーディング `introduce_var`（`judgment.vr` で定義され、`rules/k_var.vr` から再エクスポート）。`Maybe<Derivation>` を返し、参照に成功した場合は変数導出を、そうでなければ `None` を返します。
- 算術的なインデックス境界の健全性定理 `k_var_sound`（`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`）。`@verify(formal)` および `@kernel_discharge("kernel_var_strict")` で注釈され、`proof by auto;` によって解消（discharge）されます。

10 個の規則ファイルはすべて同じ構造（判断 + エンコーディング + 補題 + 解消または admit）を持っています。監査者は外部依存なしでファイルを最初から最後まで通読できます。

## 7. ブートストラップロスターの読み方 {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` は、各マニフェストエントリの規則名、補題シンボル、ソースファイル、およびブートストラップステータスを一覧表示します。`discharged_by_framework` に分類された行には、ローカル補題パス、フレームワーク識別子、およびアップストリームの引用も含まれます。この監査はソースファイルに対してロスターを検査します。引用された証明およびそれとブートストラップ規則との対応関係の検査には、別途の証拠が必要です。

## 8. なぜ Verum 側の独立したミラーを持つのか {#8-why-a-separate-verum-side-mirror}

このミラーは、意図された判断、その依存関係、およびソースレベルでの表現を公開します。これによりマニフェストのドリフト検査が可能になり、将来的な実行可能 Verum チェッカーのためのインターフェースが提供されます。

既存の差分ゲートは直接アルゴリズムと NbE アルゴリズムを比較します。そのブートストラップスロットは、直接アルゴリズムの判定を再利用しつつミラーのマニフェストに対する検査を追加します。これは明確な境界を持つ有用な監査インフラストラクチャであり、第 2 の実装がすでに Verum で実行されていることの証拠ではありません。

## 9. 相互参照 {#9-cross-references}

- [信頼カーネル](./trusted-kernel.md) — 3 層規則アーキテクチャ。
- [3 カーネルアーキテクチャ](./two-kernel-architecture.md) — `kernel_v0` が第 3 のアルゴリズムスロット（Algorithm C）として登録されている差分レイヤー。
- [リフレクションタワー](./reflection-tower.md) — カーネルの上位に位置するメタ健全性レイヤー。
- [健全性ゲート](./soundness-gates.md) — 述語レベルの形式化。
- [監査プロトコル](../architecture-types/audit-protocol.md) — `--kernel-v0-roster` および `--soundness-iou` ゲート。
