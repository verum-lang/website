---
sidebar_position: 11
title: "反事実推論エンジン"
description: "アーキテクチャ Shape に対する非破壊的な「もし〜だったら？」推論 — 11 のベースラインメトリクスと 4 つの関係的 InvariantStatus 判定にわたり、ベース決定と代替決定を比較します。"
slug: "/ja/docs/architecture-types/counterfactual"
locale: "ja"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# 反事実推論エンジン {#counterfactual-reasoning-engine}

ATS-V には**非破壊的反事実評価器（non-destructive counterfactual evaluator）**が搭載されています。これは、ソースコードを変更せず、実装を切り替えず、実行中のビルドを乱すことなく、ベース決定と代替決定のそれぞれのもとで cog のアーキテクチャ形状を評価する推論エンジンです。

両方の決定は純粋なデータ（カーネル側では `Shape`、Verum 側では `ModuleShape`）のまま扱われます。このエンジンは `crates/verum_kernel/src/arch_counterfactual.rs` に実装され、`core/architecture/counterfactual.vr` にミラーリングされており、`target/audit-reports/counterfactual.json` を出力する監査ゲート `verum audit --counterfactual` によって実行されます。

本ページでは、このエンジンの 4 肢判定、正規の命題およびメトリクスカタログ、`CounterfactualReport` スキーマ、空の不変条件に関する健全性契約、およびデフォルトの監査バッテリーを解説します。

## 1. 動機となるユースケース {#1-the-motivating-use-cases}

このエンジンが答える 3 つの具体的なアーキテクチャ上の問いを示します。

### 1.1 *「この不変条件は脆弱か？」* {#1-1-is-this-invariant-fragile}

ある cog が `CounterfactualPair` の中で安定性不変条件を宣言しているとします。たとえば、あるバックエンド決定（`use_pgsql`）から代替決定（`use_sqlite`）へ切り替えた際に、基盤が変わらないこと（`FoundationStable`）および公開ケイパビリティが損なわれないこと（`PublicApiUnchanged`）を宣言するケースです。

エンジンは宣言されたすべての `ArchProposition` を `(base_shape, alt_shape)` の両方で評価し、各結果を 4 つの `InvariantStatus` アームのいずれかに分類したうえで、`overall_stable` が成り立つかどうかを報告します。

### 1.2 *「代替決定のもとでどのメトリクスが変化するか？」* {#1-2-what-metrics-shift-under-an-alternative-decision}

ストレージ、ネットワーク、またはフレームワークの変更に踏み切る前に、エンジニアは代替の形状を構築し、11 メトリクスのベースライン `ArchMetric` カタログ全体にわたってベース形状と比較します。エンジンは両方の形状に対して各メトリクスを射影し、すべての `diverges: true` エントリにフラグを立て、どちらの実装も実体化することなく `diverging_metric_count` を集計します。

### 1.3 *「反事実評価器自体は活性を保っているか？」* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

懐疑的なレビュアーは、反事実ゲートが異なる判定を暗黙のうちに単一の合格アームへ潰してしまわないかと疑問を持つかもしれません。`verum audit --counterfactual` ゲートは、4 つの `InvariantStatus` アーム（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）すべてを行使する 5 エントリの健全性バッテリーを実行します。カーネルエンジン内でアームの振り分けがドリフトした場合、少なくとも 1 つのエントリがそのピンに失敗し、ゲートは非ゼロで終了します。

## 2. 4 肢判定 {#2-the-four-arm-verdict}

`(base_shape, alt_shape)` にわたって評価されるすべての安定性不変条件について、エンジンは 4 つの `InvariantStatus` バリアントのいずれかを出力します。

| 判定 | 診断タグ | 意味 |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | 命題がベース形状と代替形状の両方で成立します。反事実的安定性（`is_stable() == true`）を満たす**唯一**のアームです。 |
| **`HoldsBaseOnly`** | `holds_base_only` | 命題はベース形状でのみ成立し、代替形状では破綻します — 入れ替えに対してアーキテクチャが脆弱であることを示します。 |
| **`HoldsAltOnly`** | `holds_alt_only` | 命題は代替形状でのみ成立し、ベース形状では成立しません — 切り替えによってその性質が導入されるため、安定ではなく決定依存です。 |
| **`HoldsNeither`** | `holds_neither` | 命題が両方の形状で失敗するか、関係的不変条件（`FoundationStable` / `PublicApiUnchanged`）がベースと代替の間で乖離しています。 |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

安定性は厳密に関係的です。`overall_stable` が `true` となるのは、`invariant_evaluations` が空でなく、かつ**すべて**のエントリが `HoldsBoth` と評価された場合のみです。`core/architecture/counterfactual.vr` の健全性ピン `invariant_status_uniqueness_pin()`（`crates/verum_kernel/src/arch_counterfactual.rs` の `architectural_pin_only_holds_both_is_stable` でミラーリング）は、`HoldsBoth` が唯一の安定アームであることを強制します。

## 3. プリミティブ型 — `ArchProposition` と `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

エンジンは 2 つの正規列挙型と、`core.architecture.mtac`（`crates/verum_kernel/src/arch_mtac.rs`）の入力レコード `CounterfactualPair` 上で動作します。

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — 記号的不変条件 {#3-1-archproposition-symbolic-invariants}

`ArchProposition`（`core/architecture/mtac.vr` および `crates/verum_kernel/src/arch_mtac.rs` で宣言）には 4 つの正規バリアントがあります。

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`**（タグ `"has_capability"`、カーネル側 `HasCapability { capability_tag }`）：`shape.exposes` または `shape.requires` 内のいずれかのケイパビリティが `capability_tag(c)` / `c.tag()` を介して `capability_tag` と一致するかを検査します。両方の形状で独立に評価されるため、4 つの `InvariantStatus` アームすべてを生成し得ます。
- **`FoundationStable`**（タグ `"foundation_stable"`）：ペア全体に対する関係的検査です。`base_shape.foundation == alt_shape.foundation` のとき `HoldsBoth`、それ以外のとき `HoldsNeither` を返します。
- **`PublicApiUnchanged`**（タグ `"public_api_unchanged"`）：ペア全体に対する関係的検査です。`base_shape.exposes == alt_shape.exposes` のとき `HoldsBoth`、それ以外のとき `HoldsNeither` を返します。
- **`CustomProposition(description)`**（タグ `"custom"`、カーネル側 `Custom { name }`）：組み込みのカーネル評価器を持たない拡張用アームです。`proposition_holds` は保守的に `false`（`HoldsNeither`）を返します。

### 3.2 `ArchMetric` — 定量的ベースライン {#3-2-archmetric-quantitative-baseline}

`ArchMetric` は、`Shape` / `ModuleShape` から数値またはカテゴリ値の測定結果を `MetricValue`（Verum 側では `IntegerMetric(Int)` / `FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`、カーネル側では `Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`）へ射影します。

呼び出し元が空のメトリクススライスを `evaluate_counterfactual` に渡すと、エンジンは正規の **11 メトリクスのベースライン**（`ArchMetric::baseline_set()`）を実行します。

| バリアント | 診断タグ | `Shape` / `ModuleShape` からの射影元 |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `exposes` + `requires` 全体における `Capability.Read` エントリ数 |
| `WriteCapabilityCount` | `write_capability_count` | `exposes` + `requires` 全体における `Capability.Write` エントリ数 |
| `NetworkCapabilityCount` | `network_capability_count` | `exposes` + `requires` 全体における `Capability.Network` エントリ数 |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`、`LCls = 1`、`LClsTop = 2`、`LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()`（`0..=3`） |
| `StrictModeFlag` | `strict_mode_flag` | `shape.strict` が `true` のとき `1`、それ以外は `0` |

12 番目の拡張バリアントである `CustomMetric(Text)`（カーネル側 `Custom { name }`、タグ `"custom"`）は、セルフホスト解析向けの拡張フックとして `UnknownMetric` / `MetricValue::Unknown` へ射影されます。

各 `MetricComparison` は `MetricValue::equivalent` を用いて `base` と `alt` を比較し、`diverges: !base.equivalent(&alt)` を設定します。

## 4. `CounterfactualReport` スキーマ {#4-the-counterfactualreport-schema}

`evaluate_counterfactual` の各呼び出しは `CounterfactualReport`（`core/architecture/counterfactual.vr` および `crates/verum_kernel/src/arch_counterfactual.rs`）を返します。

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

`schema_version: 1` でシリアライズされた `CounterfactualReport` は次の JSON レイアウトを持ちます（ここでは、アノテーションのない形状と `Capability.Read(ResourceTag.Logger)` を公開する形状を比較しています）。

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

CLI コマンド `verum audit --counterfactual` は、`schema_version: 1`、`kernel_version`、`discipline: "ats_v_counterfactual_reasoning"`、`load_bearing`、`baseline_metric_count: 11`、`battery_size: 5`、および `entries`（バッテリーケースごとに `entry`、`pair_name`、`base_decision`、`alt_decision`、`expected_status`、`observed_statuses`、`diverging_metric_count`、`overall_stable`、`metric_comparisons`、`invariant_evaluations`、`pin_ok`、`schema_version` を保持するオブジェクト）を含む外側のレポートエンベロープを `target/audit-reports/counterfactual.json` に書き出します。

## 5. 空の不変条件の扱い {#5-empty-invariant-handling}

`pair.stability_invariants` が空の場合、エンジンは `invariant_evaluations: []` とともに **`overall_stable: false`** を設定し、証拠の不在から肯定的な安定性判定を合成することを拒否します。

両サイドがこの契約を強制します。

- カーネル側（`crates/verum_kernel/src/arch_counterfactual.rs`）：`overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())` と定義され、`report_no_invariants_is_unstable_by_default` によってピン留めされています。
- Verum 側（`core/architecture/counterfactual.vr`）：`report_overall_stable_predicate(&report)` は `r.invariant_evaluations.len() == 0` のとき `false` を返し、`empty_invariants_unstable_pin()` によってピン留めされています。
- アンチパターンカタログ：`stability_invariants` リストが空の `CounterfactualPair` を提出すると、[`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028) が発火します。

## 6. 5 エントリのデフォルトバッテリー {#6-the-five-entry-default-battery}

`verum audit --counterfactual`（`crates/verum_cli/src/commands/audit.rs`）は、すべての `InvariantStatus` アームをピン留めするため、11 メトリクスのベースライン（`ArchMetric::baseline_set()`）に対して 5 エントリの合成バッテリーを実行します。

| # | バッテリーエントリ | `pair_name` | 不変条件 | 期待されるステータス |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged`（base == alt） | `holds_both`（`HoldsBoth`） |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable`（`ZfcTwoInacc` 対 `Hott`） | `holds_neither`（`HoldsNeither`） |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged`（空の `exposes` 対 `Read(Logger)`） | `holds_neither`（`HoldsNeither`） |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")`（空 対 `Read(Logger)`） | `holds_alt_only`（`HoldsAltOnly`） |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")`（`Read(Logger)` 対 空） | `holds_base_only`（`HoldsBaseOnly`） |

4 つの `InvariantStatus` アームすべてが行使されます。各エントリは、エンジンが観測したステータスが `expected_status` と一致することを検証し（`pin_ok: true`）、バッテリー内のすべてのエントリがピンに合格した場合にのみ `load_bearing` が `true` になります。

## 7. `HoldsBaseOnly` レポートの読み方 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly`（およびその対称な対応物である `HoldsAltOnly`）は、あるアーキテクチャ上の性質がどの決定を選択したかに依存していることを示します。

1. `CounterfactualReport` の `invariant_evaluations` を確認し、どの `ArchProposition` が `HoldsBaseOnly` または `HoldsAltOnly` を返したか（それによって `overall_stable` が `false` になったか）を特定します。
2. `metric_comparisons` のうち `diverges: true` のエントリと `diverging_metric_count` を確認し、`base_decision` と `alt_decision` の間でどのケイパビリティ数、境界不変条件、合成次数、階層（stratum）、CVE 次数、または厳格モードフラグが変化したかを正確に把握します。
3. その依存関係が意図的なものかどうかを判断します。
   - **意図的** — そのケイパビリティや API サーフェスが本質的に片方の分岐に属する場合は、その決定をアーキテクチャ記録に明示したままにします。
   - **偶発的** — 代替形状を揃える（または公開・要求ケイパビリティのサーフェスを絞り込む）ように修正し、宣言されたすべての安定性不変条件が `HoldsBoth` を報告するまで再評価します。

## 8. カスタム反事実シナリオ {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` は組み込みの 5 エントリの健全性バッテリーを実行するものであり、`verum.toml` からカスタムシナリオテーブルを読み込む機能はありません。カスタムの反事実比較は、カーネルエンジンに対してプログラム的に構築するか、Verum 側のデータミラーで表現します。

- **単一ペア（カーネル）：** `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)` — `metrics` に `&[]` を渡すと、11 のベースラインメトリクスすべてが自動的に評価されます。
- **複数代替案のバッチ評価（カーネル）：** `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)` — 1 つのベース形状を `(alt_name, alt_shape)` ペアのスライスに対して評価し、代替案ごとに `pair_name` を `"{pair_name}::{alt_name}"` 形式で整形した `CounterfactualReport` を返します。
- **Verum 側の解析サーフェス：** `core.architecture.counterfactual` は、`ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`、純粋データ述語（`report_overall_stable_predicate`、`report_diverging_metric_count_predicate`）、および `@kernel_discharge("kernel_arch_counterfactual_engine")` ブリッジ公理 `kernel_arch_counterfactual_engine` を公開しています。

## 9. ディスパッチテーブル — 不変条件述語 {#9-the-dispatch-table-invariant-predicates}

`crates/verum_kernel/src/arch_counterfactual.rs` における不変条件評価は、`evaluate_invariant` 内で 4 つの `ArchProposition` バリアントに対して静的にディスパッチします（形状ごとの述語には `proposition_holds` を使用）。

| `ArchProposition` バリアント | `evaluate_invariant` における評価規則 | 起こり得る `InvariantStatus` 結果 |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | 等しければ `HoldsBoth`、異なれば `HoldsNeither` |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | 等しければ `HoldsBoth`、異なれば `HoldsNeither` |
| `HasCapability(tag)` | `proposition_holds` が各形状の `exposes ∪ requires` で `c.tag() == tag` を検査 | 4 つのアームすべて（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`） |
| `CustomProposition(_)` | 組み込み評価器なし（両形状とも `proposition_holds` が `false` を返す） | `HoldsNeither` |

Verum 側では、`core/architecture/counterfactual.vr` が対応する純粋データ用のタグ関数および健全性ヘルパーを提供しており、そのうち 7 つが `crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_counterfactual_helpers_present` によって直接ピン留めされています。

- `arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`
- `invariant_status_is_stable`、`report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`、`empty_invariants_unstable_pin`

（これら 7 つのピン留めされたヘルパーと並んで、`report_diverging_metric_count_predicate` も `core/architecture/counterfactual.vr` で定義されています。）

## 10. 相互参照 {#10-cross-references}

- [アンチパターン概要](./anti-patterns/overview.md) — `AP-028 CounterfactualBrittleness` を含む全 46 パターンのカタログ。
- [随伴（Adjunctions）](./adjunctions.md) — 可逆なアーキテクチャリファクタリング（`F ⊣ G`）を分類する対の解析器。
- [MTAC](./mtac.md) — `CounterfactualPair`、`Decision`、および `ArchProposition` を定義する様相時間語彙。
- [監査プロトコル](./audit-protocol.md) — ゲートランナーおよび `verum audit --counterfactual` の統合。
- [検証 → 健全性ゲート](../verification/soundness-gates.md) — 各監査ゲートにわたる述語レベルの形式化。
