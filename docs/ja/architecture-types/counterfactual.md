---
sidebar_position: 11
title: "反事実推論エンジン"
description: "アーキテクチャ Shape に対する非破壊的な「もし〜だったら？」推論——プリミティブの削除、Foundation の変更、Lifecycle の降格を行い、両シナリオでどの不変条件が成立するかを確認する。"
slug: "/ja/docs/architecture-types/counterfactual"
locale: "ja"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "ea7e2bebe345c0f6"
---

# 反事実推論エンジン {#counterfactual-reasoning-engine}

ATS-V には**非破壊的反事実評価器（non-destructive counterfactual evaluator）**が搭載されている。
これは、ソースコードを変更することなく、プロジェクトを再コンパイルすることなく、さらに実行中の監査を乱すことなく、*「アーキテクチャのプリミティブを 1 つ変更したら、このプロジェクトの不変条件はどうなるか？」*という問いに答える推論エンジンである。

このエンジンは監査パイプライン（`verum audit --counterfactual`）の一部であり、監査記録（audit chronicle）へのアーカイブに適した構造化レポートを生成する。レポートは設計上の意思決定を導く。*この不変条件は脆弱か？ Foundation 制約を削除すると健全性の説明が破綻するか？ `[H]` Hypothesis を `[T]` Theorem へ引き上げるとインポートグラフが安定するか？*

本ページでは、このエンジンのプリミティブ、扱う反事実の種類、およびレポートの読み方を解説する。

## 1. 動機となるユースケース {#1-the-motivating-use-cases}

このエンジンが答える 3 つの具体的な問いを示す。

### 1.1 *「この不変条件は脆弱か？」* {#1-1-is-this-invariant-fragile}

あるプロジェクトが「`Tier.Aot` の cog は `Tier.Interp` の cog をインポートしてはならない」といった不変条件を宣言しているとする。この不変条件は現在成立している。エンジニアは次の点を知りたい。*新しい Tier ブリッジを 1 つ導入して制約を緩和した場合でも、その緩和されたシナリオの下で不変条件は引き続き成立するか？*

エンジンはベースシナリオと反事実シナリオの両方で不変条件を評価し、結果を分類して報告する。

### 1.2 *「プリミティブを削除したらどうなるか？」* {#1-2-what-if-we-dropped-a-primitive}

Verum プロジェクトが非推奨のプリミティブ——たとえばレガシーな `Lifecycle.Plan` バリアント——の廃止を検討しているとする。削除する前に、エンジニアは次の点を知りたい。*現在 `Plan` の存在によって成立している不変条件はどれか？ それを削除すると下流で回帰が発生するか？*

エンジンは `Plan` が存在しないプロジェクトをシミュレートし、すべての不変条件を再評価して差分を報告する。

### 1.3 *「この監査は非自明（non-vacuous）か？」* {#1-3-is-the-audit-non-vacuous}

懐疑的なレビュアーは次のように疑問に思うだろう。*監査では 32 個のアンチパターンのうち 31 個が `ok` と報告されている——しかし、それらの `ok` 判定は本当に実質を反映しているのか、それとも恒真（トートロジー）なのか？*

エンジンは各アンチパターンに*違反する*ように設計された反事実シナリオを構築し、監査がその違反を報告することを確認する。恒真的に通過するだけの監査であれば、すべての反事実でも引き続き通過すると報告してしまうが、実質的な監査は各違反を正しく報告する。これが監査の*活性ピン（liveness pin）*である。

## 2. 4肢判定 {#2-the-four-arm-verdict}

すべての反事実評価に対して、エンジンは次の 4 つの判定のいずれかを出力する。

| 判定 | 意味 |
|---------|---------|
| **HoldsBoth** | ベースシナリオと反事実シナリオの両方で不変条件が成立する。✓ — 不変条件は*安定*している。 |
| **HoldsBaseOnly** | ベースでは成立するが、反事実では破綻する。✗ — 不変条件は*脆弱*である（変更されないプリミティブに依存している）。 |
| **HoldsVarOnly** | 反事実では成立するが、ベースでは成立しない。⚠ — 不変条件は*未実現の改善*である。変更によって何かが*修正*される。 |
| **HoldsNeither** | 両方のシナリオで不変条件が失敗する。✗✗ — 不変条件は*根本的に不安定*である。プロジェクトの主張が誤っている。 |

*安定な*プロジェクトでは、すべての反事実レポートが `HoldsBoth` になる。
`HoldsBaseOnly` の結果を含むプロジェクトには脆弱な不変条件が存在する。
エンジニアは各脆弱な不変条件を読み、その依存関係が意図的なもの（例：「はい、この不変条件は `Tier.Aot` を必要とする——それが設計の一部である」）なのか、偶発的なもの（依存関係を除去するようリファクタリングする）なのかを判断する。

## 3. プリミティブ型 — `ArchProposition` と `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

エンジンは 2 つのレベルで動作する。

### 3.1 `ArchProposition` — 記号的不変条件 {#3-1-archproposition-symbolic-invariants}

`ArchProposition` はアーキテクチャ不変条件の記号的形式である。正規バッテリーは次のような命題を網羅する。

- 「`[T]` Lifecycle を持つすべての cog は、`[T]/[D]/[C]` cog とのみ合成する」（ライフサイクル回帰）。
- 「どの cog もブリッジなしに Foundation を越えてインポートしない」（Foundation ドリフト）。
- 「すべてのフレームワーク公理が列挙されている」（公理インベントリの完全性）。
- 「すべてのコード生成パスは解除（discharge）されているか、公開済みの IOU を持つ」（コード生成の証明構成）。

命題はプロジェクト状態——アノテーションされたすべての cog の `Shape` の和集合と、cog 間グラフ——に対して評価される。

### 3.2 `ArchMetric` — 定量的ベースライン {#3-2-archmetric-quantitative-baseline}

`ArchMetric` はプロジェクト単位の数値ベースラインである。デフォルトバッテリーには 11 個のメトリクスが含まれる。

| メトリクス | 集計対象 |
|--------|----------------|
| `total_annotated_cogs` | `@arch_module(...)` を持つ cog |
| `theorem_cogs` | `Lifecycle.Theorem(...)` を持つ cog |
| `definition_cogs` | `Lifecycle.Definition` を持つ cog |
| `conditional_cogs` | `Lifecycle.Conditional(...)` を持つ cog |
| `postulate_cogs` | `Lifecycle.Postulate(...)` を持つ cog |
| `hypothesis_cogs` | `Lifecycle.Hypothesis(...)` を持つ cog |
| `interpretation_cogs` | `Lifecycle.Interpretation(...)` を持つ cog |
| `framework_axioms` | 個別の `@framework(...)` マーカー |
| `composes_with_edges` | 合成グラフ内の総エッジ数 |
| `cross_foundation_edges` | 非互換な Foundation を跨ぐエッジ |
| `boundary_invariant_count` | 個別の `BoundaryInvariant` 宣言 |

メトリクスは反事実の下での*差分（delta）*を表す。レポートには、いくつの cog の Lifecycle が変化するか、いくつのエッジが追加・削除されるか、いくつのフレームワーク公理が導入されるかが示される。

## 4. CounterfactualReport スキーマ {#4-the-counterfactualreport-schema}

すべての評価は `CounterfactualReport` を生成する。

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "generated_at": "2026-05-02T15:30:00Z",
  "scenario": {
    "base":          { "name": "current", "primitives_dropped": [], "primitives_added": [] },
    "counterfactual":{ "name": "without-Plan", "primitives_dropped": ["Lifecycle.Plan"] }
  },
  "propositions": [
    {
      "proposition": "lifecycle_regression_zero",
      "verdict": "HoldsBoth",
      "base_witness":         { "regressions": 0 },
      "counterfactual_witness":{ "regressions": 0 }
    },
    {
      "proposition": "no_legacy_plan_in_strict",
      "verdict": "HoldsBaseOnly",
      "base_witness":         { "violations": 0, "reason": "Plan exists" },
      "counterfactual_witness":{ "violations": 4, "offending_cogs": [...] }
    }
  ],
  "metrics": [
    {
      "metric": "total_annotated_cogs",
      "base":           267,
      "counterfactual": 263,
      "delta":          -4
    }
  ]
}
```

スキーマバージョン 1 が現行のスキーマであり、将来のスキーマバージョンでは前方互換性が維持される。

## 5. 空の不変条件の扱い {#5-empty-invariant-handling}

微妙だが重要な正確性に関する問いがある。*不変条件の集合が空の場合、エンジンは何を報告すべきか？* デフォルトポリシーは**「空の不変条件 → デフォルトで不安定」**である。空の不変条件集合は、エンジニアが何を真として成り立たせたいかを指定し忘れていることを示すため、`HoldsBoth` を報告することは空虚（vacuous）になってしまう。

このデフォルト動作はレポート上で `HoldsNeither` として現れる——両方のシナリオが空の不変条件チェックに失敗する。修正方法は、明示的な不変条件を宣言することである。このデフォルト設定により、無言の恒真判定を防ぐことができる。

## 6. 5エントリのデフォルトバッテリー {#6-the-five-entry-default-battery}

デフォルトの `--counterfactual` 呼び出しでは、4 つの `InvariantStatus` 分岐すべてをテストするよう設計された 5 エントリのバッテリーを実行する。

| # | バッテリー名 | 設計上の判定 |
|---|--------------|------------------|
| 1 | `lifecycle_regression_zero_base` | `HoldsBoth` (✓) |
| 2 | `legacy_plan_removal` | `HoldsBaseOnly`（脆弱） |
| 3 | `tier_bridge_introduction` | `HoldsVarOnly`（改善） |
| 4 | `empty_invariant_pin` | `HoldsNeither`（番兵） |
| 5 | `foundation_drift_recovery` | ブリッジ導入後に `HoldsBoth` |

すべての判定分岐が網羅されている。もしエンジンに 2 つの分岐を混同するバグがあれば、少なくとも 1 つのエントリの判定が変化するため、直ちに検出される。

## 7. `HoldsBaseOnly` レポートの読み方 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` は最も有益な判定分岐であり、脆弱な不変条件を特定する。典型的なワークフローは次の通りである。

1. エンジニアが `verum audit --counterfactual` を実行し、
   `HoldsBaseOnly` エントリに気づく。
2. エントリの `counterfactual_witness` には、反事実の下で失敗する cog やエッジが一覧表示されている。
3. エンジニアは次の問いを立てる。*この依存関係は意図的なものか？*
   - **はい** — その不変条件は変更されないプリミティブにアーキテクチャ上結びついている。命題のアノテーションにその依存関係を文書化する。
   - **いいえ** — 依存関係を除去するようリファクタリングし、再実行する。
4. 再実行すると、そのエントリは `HoldsBoth` を報告するようになる。

この規律により、「アーキテクチャが安定していることを願う」状態から、「すべての脆弱性について、意図的な脆弱性がどれであるかの文書化を伴う明示的なレポートを持つ」状態へと変わる。

## 8. カスタム反事実シナリオ {#8-custom-counterfactual-scenarios}

デフォルトのバッテリーは網羅的ではない。カスタムシナリオは `verum.toml` で宣言できる。

```toml
[ats_v.counterfactual.scenarios.demote-research]
description = "research cog が [T] ステータスを失った場合はどうなるか？"
primitives_dropped = []
primitives_modified = [
    { cog = "research.*", lifecycle = "Lifecycle.Hypothesis(Medium)" }
]
invariants = [
    "no_research_cited_from_production",
    "production_audit_remains_load_bearing"
]
```

カスタムシナリオはデフォルトバッテリーと並行して実行される。統合されたレポートは単一のバンドルとしてアーカイブされる。

## 9. ディスパッチテーブル — 不変条件述語 {#9-the-dispatch-table-invariant-predicates}

エンジンが評価するすべての命題は**ディスパッチテーブル**——命題名から述語関数への静的マッピング——に登録されている。

| 命題 | 述語 |
|-------------|-----------|
| `lifecycle_regression_zero` | すべての合成エッジを走査し、ランク違反を数える |
| `no_legacy_plan_in_strict` | `strict: true` を持つすべての cog を走査し、`Plan(...)` を数える |
| `tier_bridge_present_for_mixing` | すべての Tier.Aot ↔ Tier.Interp エッジを走査し、bridge 属性を確認する |
| `framework_axiom_inventory_complete` | `@framework(...)` マーカーを列挙し、監査側のロスターと一致するか確認する |
| `codegen_attestation_no_orphans` | コード生成パスを列挙し、すべてのエントリが Discharged または AdmittedWithIou を持つか確認する |
| `kernel_v0_roster_filesystem_match` | kernel_v0 マニフェストを走査し、ファイルシステムを確認する |
| `differential_kernel_zero_disagreements` | 正規証明書に対して diff-kernel を実行する |

ディスパッチテーブル自体も 1 つのアーキテクチャ成果物である——命題を追加するには、述語を追加し、テーブルに登録し、それをテストするバッテリーエントリを追加する必要がある。その後、監査記録に新しい命題の判定が記録される。

## 10. 相互参照 {#10-cross-references}

- [アンチパターン概要](./anti-patterns/overview.md) ——命題が表現するアーキテクチャ欠陥のカタログ。
- [随伴（Adjunctions）](./adjunctions.md) ——*回復可能な*反事実的移動を認識する関連エンジン。
- [MTAC](./mtac.md) ——反事実推論における観測者の役割を形式化する様相時間語彙。
- [監査プロトコル](./audit-protocol.md) ——ゲートランナー。
- [検証 → 健全性ゲート](../verification/soundness-gates.md) ——述語レベルの形式化。
