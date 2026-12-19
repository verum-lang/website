---
sidebar_position: 6
title: "Foundation — メタ理論プロファイル"
description: "Foundation プリミティブ：ZFC-2-inacc、HoTT、Cubical、CIC、MLTT、EFF、カスタム — 各 cog は自身の証明コーパスが依拠する基盤プロファイルを宣言します。"
slug: "/ja/docs/architecture-types/primitives/foundation"
locale: "ja"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — メタ理論プロファイル {#foundation-meta-theoretic-profile}

ATS-V における **foundation（基盤）** とは、cog の証明コーパスが依拠するメタ理論プロファイルを指します。Verum の検証機構は複数の基盤を許容しますが、すべてのペアが自動的に互換性を持つわけではありません。明示的な関手ブリッジ（functor-bridge）なしに互いに矛盾する基盤を持つ 2 つの cog を合成すると、[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) が発火します。

Foundation プリミティブは「*この cog の証明コーパスはどの数学的宇宙の下で生きているのか？*」という問いに答え、`verum audit --framework-axioms` によって列挙可能です。

## 1. Foundation バリアント {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (名称, 出典)
```

6 つの標準プロファイルに加え、カスタム用のエスケープハッチが用意されています。

| Foundation | 解釈 | 典型的な用途 |
|------------|---------|-------------|
| **ZfcTwoInacc** | Zermelo-Fraenkel 集合論 + 2 つの強到達不能基数 | デフォルト。Verum のカーネル規則はこのプロファイルの下で健全です。 |
| **Hott** | ホモトピー型理論（一価基盤 / Univalent Foundations） | 高次帰納型、同値としての等号。 |
| **Cubical** | キュービカル型理論 | HoTT のパス型の計算的解釈。 |
| **Cic** | Calculus of Inductive Constructions | Coq の基盤。 |
| **Mltt** | Martin-Löf 型理論 | 依存型理論の直観主義的核心。 |
| **Eff** | エフェクト付き型理論（Effectful type theory） | algebraic-effects スタイルの基盤。 |
| **CustomFoundation(name, citation)** | プロジェクト固有 | 標準の 6 つで要件を捉えられない場合。 |

## 2. デフォルト — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

`@arch_module(...)` が基盤を指定しない場合、コンパイラはデフォルトで `Foundation.ZfcTwoInacc` を適用します。これは以下の性質が成り立つ基盤です。

- Verum のカーネル規則の健全性が証明されている。
- 信頼基盤（trusted-base）カーネルの宇宙階層が解釈可能である。
- リフレクションタワーの REF^2 レベルが解除される。

したがって、基盤を宣言しないプロジェクトは ZFC + 2-inacc の中で動作します。ほとんどのプロダクションコードはここに留まります。

## 3. Foundation 互換性テーブル {#3-foundation-compatibility-table}

Verum は、明示的なブリッジなしで互換とみなせる少数の基盤ペアを認識します。

| 変換元（From） | 変換先（To） | 出典 |
|------|-----|----------|
| `Cic` | `ZfcTwoInacc` | 標準的な集合論的解釈 |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | （同上 — 双方向） |

これ以外のすべてのペアでは、関連する解釈定理を引用した明示的な `@bridge_foundation(...)` 属性が必要です。

## 4. `@bridge_foundation(...)` 属性 {#4-the-bridgefoundation-attribute}

互換性のない基盤にある 2 つの cog を合成する必要がある場合、橋渡しを行う cog がブリッジを明示的に宣言します。

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

このブリッジには以下の効果があります。

- アーキテクチャ上の禁止を解除します（このブリッジを介した合成では `AP-005 FoundationDrift` が発火しなくなります）。
- プロジェクトのフレームワーク公理インベントリにその出典を追加します（`verum audit --framework-axioms` がこれを報告します）。
- 不可欠な前提（load-bearing）となります — プロジェクトの健全性は引用された解釈定理に依拠することになります。

## 5. なぜ基盤が重要か — 健全性への帰結 {#5-why-foundations-matter-soundness-consequences}

素朴な疑問として、「*なぜすべての基盤を無条件に許容しないのか？*」というものがあります。理由は 2 つあります。

### 5.1 基盤が異なれば定理も異なる {#5-1-different-foundations-have-different-theorems}

Voevodsky の一価性公理（univalence axiom）は HoTT の定理ですが、素朴な MLTT では許容*されません*。一価性に依拠する証明を持つ cog を、一価性を拒否する cog と健全に合成することはできません — 受け取り側の基盤でその引用結果が証明可能であることを保証するブリッジがない限り不可能です。

Foundation プリミティブは、HoTT 専用の定理が MLTT を基盤とする証明コーパスへ流入してしまうような暗黙の合成を防ぎます。

### 5.2 基盤が異なれば*宇宙*階層も異なる {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc は到達不能基数によってモデル化される宇宙の列 `U_0 ⊆ U_1 ⊆ U_2` を提供します。一方 CIC には独自の宇宙階層があり、素朴な ZFC へ直接解釈することは*できません*。ブリッジなしに異なる基盤間で宇宙型を混在させると、宇宙レベル検査が暗黙のうちに誤った結果を生むことになります。

Foundation プリミティブのコンパイル時検査はこのドリフトを防ぎます。

## 6. `verum audit --framework-axioms` との統合 {#6-the-verum-audit-framework-axioms-integration}

すべての cog の Foundation 宣言はフレームワーク公理監査によって列挙されます。出力は基盤ごとにグループ化されます。

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

このインベントリにより、プロジェクトの*完全な*信頼境界（trust boundary）が機械可読になります。宣言されたすべての基盤、引用されたすべてのブリッジ、基盤固有のすべての公理が列挙されます。

## 7. カスタム基盤 {#7-custom-foundations}

標準の 6 つ以外の基盤要件を持つプロジェクトでは `CustomFoundation(name, citation)` を使用します。

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

カスタム基盤には以下の性質があります。

- *出典（citation）* の付与が必須です — 公表された出典がなければ、その基盤は許容されません。
- 互換性テーブルに対して*不透明（opaque）*です — 非カスタム基盤とのあらゆる合成には明示的なブリッジが必要です。
- `--framework-axioms` において個別に列挙されます。

## 8. Foundation と CVE Lifecycle の相互作用 {#8-foundation-and-cve-lifecycle-interaction}

繊細な相互作用として、cog が宣言できる最強の CVE Lifecycle はその Foundation によって制限されます。具体的には次のとおりです。

- 標準の基盤の下にある `[T]` Theorem の cog は完全に load-bearing（根拠として有効）です。
- `CustomFoundation` の下にある `[T]` Theorem の cog は、その出典が定理を許容している必要があります。そうでなければ、許容される最強のステータスは `[P]` Postulate となります。

この制約は `verum audit --bundle` の L4 チェックによって強制されます。Foundation が許容する強度を超える Lifecycle を宣言した cog には [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) のフラグが立てられます。

## 9. 実例 — マルチ基盤プロジェクト {#9-worked-example-multi-foundation-project}

研究色の強いプロジェクトで、ZFC 基盤のプロダクションコードと HoTT 基盤の研究コードを混在させる例です。

```verum
// プロダクション cog — ZFC 基盤
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 研究用 cog — HoTT 基盤
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// ブリッジ cog — 明示的な解釈
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

すると監査クロニクルは次のように列挙します。

- `ZfcTwoInacc` の下に 256 個の cog。
- `Hott` の下に 8 個の cog。
- 両者間の明示的なブリッジ 1 つ。
- フレームワーク公理として、引用された解釈定理（Voevodsky 2014）。

この合成はアーキテクチャ層で適切に型付けされており、ブリッジが load-bearing な前提となります。

## 10. 相互参照 {#10-cross-references}

- [Lifecycle プリミティブ](./lifecycle.md) — Foundation と相互作用する CVE 7 シンボル分類体系。
- [Shape](./shape.md) — 集約キャリア。
- [アンチパターン AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005)。
- [アンチパターン AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023)。
- [Verification → フレームワーク公理](../../verification/framework-axioms.md) — 完全なインベントリ機構。
- [Verification → リフレクションタワー](../../verification/reflection-tower.md) — Foundation が関与するメタ理論的階層。
