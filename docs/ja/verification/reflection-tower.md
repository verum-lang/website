---
sidebar_position: 9
title: "リフレクションタワー — 構造診断"
description: "verum audit --reflection-tower を用いて宣言された宇宙フットプリントと有限リフレクションサンプルを検査し、検査済みの数学的証明と取り違えないようにします。"
slug: "/ja/docs/verification/reflection-tower"
locale: "ja"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# リフレクションタワー {#reflection-tower}

`verum audit --reflection-tower` は、宣言されたカーネル規則のフットプリント、4 つの名前付きリフレクションステージ記述子、および宇宙添字に対する有限のスカラーサンプルを検査します。整合性、メタ分類の安定化、基数境界、あるいは空の絶対層（absolute stratum）の証明をリプレイするものでは**ありません**。観測されたすべての構造診断が成り立つ場合であっても、その `proof_status` は常に `structural_only` であり、`load_bearing` は常に `false` になります。

:::caution{title="証明ゲートとしては常に非ゼロで終了します"}
この監査では数学的定理が一切リプレイされないため、`verum audit --reflection-tower` は `target/audit-reports/reflection-tower.json` を書き出した後にステータス `1` で終了します。肯定的な構造診断があったとしても、`structural_only` のレポートを通過する証明ゲートへ変換することはできません。
:::

この区別がレポートの使い方を決めます。このレポートはメタデータのドリフト、フットプリント上限違反、およびサンプリングされたスカラー計算におけるリグレッションを検出します。有限の添字集合から普遍定理を確立したり、文献参照を証明に変えたり、ゲーデルの不完全性定理を回避したりすることはできません。

## クイックスタート {#quick-start}

リフレクションタワーの各ステージで追跡される有界不動点安定性ウォーク（bounded fixed-point stability walk）をモデル化します。

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## コマンドの呼び出し {#command-invocation}

```bash
# 人間が読みやすい診断テーブル（JSON レポートも書き出します）
verum audit --reflection-tower

# 標準出力への機械可読なスキーマ v4 JSON（JSON レポートも書き出します）
verum audit --reflection-tower --format json
```

どちらのモードでも、プロジェクトマニフェストディレクトリからの相対パス `target/audit-reports/reflection-tower.json` に完全な `schema_version: 4` JSON ペイロードを書き出し、フォーマット済みレポートを標準出力に出力したうえで、そのレポートパスを指す診断とともに非ゼロ終了コードで終了します。

## 4 つのステージが記述する内容 {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` は、それぞれ歴史的な `MsfsCitation` タグおよびコーパスパスと対になった 4 つの名前付きステージ記述子を正規順に保持します:

| コンストラクタ | ステージ名 | ステージタグ | 引用タグ | 検査対象の構造データ | 確立されない事項 |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | 宣言された規則ごとの ZFC 公理と到達不能基数のフットプリント（`kernel_meta_soundness_holds()`）。 | カーネル規則がそれらの仮定から導出可能または意味論的に健全であること。 |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | ベースフットプリントフラグに加え、サンプリングされた添字記述子（`k ∈ {0, 1, 2, 3, 7, 42}`）と有限安定性ウォーク（`k ∈ 0..=10`）を再利用。 | すべての宇宙添字における安定化、または基礎となる理論の圏同値性。 |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | 7 規則レジストリ全体の `max_inaccessible_required()` を設定済み上限（`<= 3`）と比較。 | リフレクションタワー全体に対する相対無矛盾性定理。 |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | モデルの定数境界フラグ（`true`）と歴史的出典パスを記録。 | 元の言明を満たす数学的対象が存在しないこと。 |

`ConstructiveMetaStabilisationWitness`、`ConstructiveDischarge`、および `discharge` を含むフィールドのような歴史的 API 名は、コンシューマの互換性のために維持されています。それらの真偽値はスカラー観測値であり、モデルが名指す命題の住人（inhabitant）ではありません。権威ある `proof_status: "structural_only"` および `discharges: false` フィールドが、すべてのステージおよびサンプルエントリに明示的に付随します。

## サンプル添字と有限安定性ウォーク {#sampled-indices-and-finite-stability-walk}

`build_tower_report()` が `ReflectionTowerReport` を構築する際、6 つの再現可能な宇宙添字 `k ∈ {0, 1, 2, 3, 7, 42}` で `discharge_at_universe_index(k)` を評価します。

サンプリングされた各添字 `k` に対して:

1. `synthesize_witness(k)` は、`a_m_cls_is_meta_cls_holds = base_discharges()`、`b_pi_inf_inf_plus_1_equivalent = (k >= 1)`、および `b_universe_ascent_with_theory_idempotence = (k >= 1)` を持つ `ConstructiveMetaStabilisationWitness` を構築します。
2. `dispatch_intrinsic` は 2 つのスカラー診断、`kernel_truncate_to_level(k, 0)` と `kernel_straightening_equivalence(k)` を評価します。
3. `k = 0` のとき、`diagnostic_holds` は `base_discharges()` と等しくなります。`k >= 1` のとき、`diagnostic_holds` は証人フラグと双方の組み込み判定がいずれも成り立つことを要求します。

並行して、`walk_stability_up_to(10)` は添字 `k = 1..=10` を `k = 1` の記述子と比較し、その有限区間全体でスカラーフラグが不変に保たれているかを検査します。

## 埋め込まれた `base_footprint` サブブロック {#embedded-basefootprint-sub-block}

JSON レポートは `verum_kernel::zfc_self_recognition` から宣言された 7 規則の `KernelRuleId` フットプリントを `base_footprint` 配下に埋め込みます:

| 規則（`KernelRuleId`） | 宣言された ZFC 公理 | 宣言された到達不能基数 |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

7 つの規則すべての和集合は、9 個の ZFC 公理のうち 6 個（`Pairing`、`Union`、`Separation`、`Replacement`、`Foundation`、`PowerSet`）と 2 つの到達不能レベル（`κ_1`、`κ_2`）をカバーしており、`max_inaccessible_required: 2`（上限 `3` の範囲内）となります。

## プレーンテキスト出力の例 {#sample-plain-text-output}

`verum audit --reflection-tower` を実行すると、ステージ表、サンプリングされた数値観測、集計値、およびレポートパスが出力されます:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

サマリー行の意図的な分離に注目してください。4 つのステージと 6 つのサンプルはいずれも構造診断に対して `✓ yes` を報告していますが、`Stages discharged: 0/4` および `Constructive discharges held: 0/6` はリプレイされた証明がゼロであることを明示しています。

## JSON スキーマ（`schema_version: 4`） {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` は標準出力と `target/audit-reports/reflection-tower.json` の双方に次のスキーマを書き出します:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### スキーマフィールドリファレンス {#schema-field-reference}

| フィールド | 値 / 型 | 意味 |
|---|---|---|
| `schema_version` | `4` | 現在のレポートスキーマバージョン。 |
| `discipline` | `"reflection_structure_inspection"` | 監査の専門領域を識別する文字列。 |
| `proof_status` | `"structural_only"` | この監査では数学的証明は一切リプレイされていない。 |
| `load_bearing` | `false` | 構造診断は述べられた証明義務を解消しない。 |
| `structurally_consistent` | `bool` | 4 つのステージ診断がすべて成り立ち、6 つのサンプル添字がすべて成り立ち、かつ `walk_stability_up_to(10)` が乖離を報告しない場合に限り `true`。 |
| `structurally_positive_stage_count` | `0..=4` | `diagnostic_holds == true` となるステージ数。 |
| `structurally_positive_sample_count` | `0..=6` | `diagnostic_holds == true` となるサンプル添字数。 |
| `discharged_stage_count` | `0` | 証明解消済みステージ数。`structurally_positive_stage_count` の別名ではない。 |
| `constructive_discharged_count` | `0` | 証明解消済みサンプル数。`structurally_positive_sample_count` の別名ではない。 |
| `max_inaccessible_required` | `u32` | `KernelRuleId::full_list()` 全体で宣言された到達不能基数添字の最大値。 |
| `stages[]` | 4 オブジェクトの配列 | 各要素は `stage_name`、`stage_tag`、`msfs_citation`、`verum_corpus_path`、`diagnostic_holds`、`proof_status: "structural_only"`、`discharges: false` を持つ。 |
| `constructive_discharges_at_sampled_indices[]` | 6 オブジェクトの配列 | 添字ごと（`0, 1, 2, 3, 7, 42`）の証人フラグ、組み込み真偽値、`diagnostic_holds`、`proof_status: "structural_only"`、`discharges: false`。 |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | 宣言された 7 規則フットプリントの和集合が ZFC + 2 到達不能基数の範囲内に収まっているかどうか。 |
| `base_footprint.rules[]` | 7 オブジェクトの配列 | 規則ごとの ZFC 公理リスト、到達不能基数リスト、出典、上限チェック結果。 |

## 解釈の実例 {#worked-interpretation-examples}

### 1. CI で構造的整合性と証明解消を区別する {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

`target/audit-reports/reflection-tower.json` を検査する CI パイプラインでは、構造的健全性と証明権限を別個のフィールドから読み取る必要があります:

- `structurally_consistent == true` かつ `base_footprint.declared_footprint_within_ceiling == true` は、宣言された 7 規則のフットプリントが `ZFC + 2·κ` 以内に収まり、上限比較 `max_inaccessible_required <= 3` が成り立ち、6 つのサンプル添字と `0..=10` の安定性ウォークが内部的に整合していることを確認します。
- `proof_status == "structural_only"`、`load_bearing == false`、および `discharged_stage_count == 0` は、証明受理ゲートに対して終了コード `1` が期待どおりの結果であること（このコマンドの実行によってリフレクション定理は一切証明されていないこと）を確認します。

### 2. フットプリント上限違反または組み込み回帰の診断 {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

`structurally_consistent` が `false` になった場合は、レポートを上から順に確認します:

1. `base_footprint.declared_footprint_within_ceiling` と `base_footprint.rules[]` の各規則エントリを確認します。新たに追加された規則が `ZFC + 2·κ` の上限を超えると、`REF^0`（`base_discharges()`）と `REF^≥1` が `diagnostic_holds: false` に反転します。
2. `max_inaccessible_required` を確認します。`3` を超えると `REF^ω`（`omega_bounded_discharges()`）が `diagnostic_holds: false` に反転します。
3. `constructive_discharges_at_sampled_indices[]` で `kernel_truncate_to_level_holds: false` または `kernel_straightening_equivalence_holds: false` が発生していないか確認します。これらはフットプリント違反ではなく、`verum_kernel::intrinsic_dispatch` の変更を示しています。

### 3. なぜ `k = 0` で `b_* = false` なのに `diagnostic_holds = true` になるのか {#3-why-k-0-has-b-false-while-diagnosticholds-true}

`k = 0` では、記述子の規約上、正の添字分岐が `k >= 1` の場合にのみ有効化されるため、構造上 `b_pi_inf_inf_plus_1_equivalent` と `b_universe_ascent_with_theory_idempotence` の証人フラグが `false` になります。それでも `base_discharges()` が成り立つ場合、`k = 0` の行は `diagnostic_holds: true` を報告します。

## 信頼境界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` は、監査集約処理（`verum audit --bundle` など）が肯定的な構造診断を解消済み証明へと昇格させてしまうのを防ぎます。無関係な言明に対して受理されたネイティブ証明書があっても、残りのこれらのリフレクション義務を解消することはできません。

名指しされた数学的主張のいずれかを確立するには、その正確な形式的言明、すべての仮定、およびその言明に対して検査された証明項を提供してください。ネイティブ証明ルートは `verum_proof` 内の代入および正規化チェッカーを使用して閉じた判断をリプレイします。ソースレベルの認証には、選択されたソース宣言の忠実なエラボレーションも必要です。どちらのルートも、リフレクションモデルのフラグから外部メタ定理を導出することはありません。

診断モデルは `crates/verum_kernel/src/reflection_tower.rs` にあり（`crates/verum_kernel/src/zfc_self_recognition.rs` を利用）、CLI のシリアライズ、レポート出力、終了動作は `crates/verum_cli/src/commands/audit.rs` に実装されています。

## 関連ドキュメント {#related-documentation}

- [証明の誠実性監査](./proof-honesty.md): 証明本体の形状と証拠の一覧。
- [証明のエクスポート](./proof-export.md): ソースとの対応関係と証明書の境界。
- [信頼カーネル](./trusted-kernel.md): レイヤー C の 7 規則フットプリントレジストリとメタ健全性述語。
- [カーネルモジュールマップ](./kernel-module-map.md): 各種検証および監査サーフェス。
- [監査プロトコル](../architecture-types/audit-protocol.md): ゲートごとのレポートの解釈。
