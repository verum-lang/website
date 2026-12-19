---
sidebar_position: 90
title: "操作的実装 — 純粋データヘルパーと健全性ピン"
description: "ATS-V の方法論的概念を Verum 側の `public fn` として公開する仕組み（ライフサイクルランク、階層許容性、基礎包含関係、様相分類、観測者名簿）、および CI より前に乖離を検出する健全性ピンの規律について解説する。"
slug: "/ja/docs/architecture-types/operationalisation"
locale: "ja"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "9d5b223b7084f092"
---

# 操作的実装 — 純粋データヘルパーと健全性ピン {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V は次の 3 つの層から構成される。

1. **宣言的表面（Declarative surface）** — `@arch_module(...)`、`Capability`、`Lifecycle` など、cog が自身に注釈を付けるために用いる構文。
2. **操作的実装（Operationalisation）** — 表面型から方法論的に意味のある特性を計算する、`.vr` ファイル内の `public fn` ヘルパー（`lifecycle_rank`、`tier_compatible_with`、`foundation_directly_subsumed_by` など）。
3. **カーネル放電（Kernel-discharge）** — 宣言的表面だけでは局所的に決定できない不変条件（ケイパビリティフロー推論、本体レベルの解析、SMT）に対する `@kernel_discharge(...)` 公理。

このページでは、第 2 層のインターフェースと**健全性ピン（soundness pins）**（ヘルパー自身の間の乖離を検出する Verum 側の関数）を列挙する。

## 1. なぜ第 3 の層が必要か {#1-why-a-third-layer}

9 個のアームを持つ match 式である `lifecycle_rank` のように、表面型のみから決定可能な特性は、カーネル公理の背後に隠すべきではない。純粋データの計算を FFI の背後に隠すと、次の 3 つの問題が生じる。

1. **発見可能性（Discoverability）** — エディタが評価できないフィールドを LSP は補完できない。`@arch_module(lifecycle = …)` を書くことで、エディタがランクをインラインで計算できるようになるべきである。
2. **Verum 側の証明（Verum-side proofs）** — ライフサイクル順序や基礎包含関係などに関する定理には、Rust 関数ではなく Verum の述語が必要となる。
3. **クロスサイド乖離（Cross-side drift）** — Verum 側の対応物がなければ比較対象が存在せず、Rust 関数が暗黙のうちに唯一の真実の源となってしまう。

操作的実装層はこの問題を解決する。ヘルパーは型の隣の `.vr` 内に配置され、cog はそれらに対する特性を証明し、クロスサイドピンテストが両側を比較する。

## 2. `core.architecture` が公開するヘルパー {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `tier_tag(t)`                          | `Tier → Text`                        | 監査 JSON 用の安定した単一トークンタグ。 |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | 呼び出し元と呼び出し先の互換性 — 同一性、MultiTier 集合メンバーシップ、または明示的なブリッジ。 |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | 安定した監査タグ。 |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | `s ≠ LAbs` の場合に限り真（AFN-T α 境界閉包）。 |
| `foundation_tag(f)`                    | `Foundation → Text`                  | 安定した監査タグ。 |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | 反射的および正準包含関係：`Mltt → Cic`、`Hott → Cubical`。 |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | 安定した監査タグ。 |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | 1 文字の CVE グリフ（`H`、`P`、`D`、`C`、`T`、`I`、`✗`、`O`、およびレガシーの `Plan`）。 |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | AP-009 LifecycleRegression 用のランク半順序集合。 |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | ライフサイクルが `[I]` Interpretation（成熟コーパスで禁止）の場合に限り真。 |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | §2.3.0 の 3 つの意味に対する安定タグ（`structural_readiness` が E の正準）。 |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | 意味が CVE-E の正準内容である場合に限り真（`StructuralReadiness` のみ）。 |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | §1.5 基盤バリアント用の安定タグ。 |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | ATS-V 注釈のデフォルト：`AnalyticDecompositional`。 |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | §4.5 アンカリングバリアント用の安定タグ。 |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Verum ネイティブ成果物のデフォルト：`CurryHowardLawvere`。 |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | 宣言された `Purpose` 内の K 閾値用の安定タグ。 |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | V 閾値用の安定タグ。 |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | E 閾値用の安定タグ（`StructuralReadiness` の意味において）。 |
| `purpose_default()`                    | `() → Purpose`                       | デフォルトの未指定目的。`[T]` 厳格モードの cog は上書きすべきである（SHOULD）。 |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | §20.4 アーキテクチャ欠陥種別用の安定タグ。 |
| `resolution_tag(r)`                    | `Resolution → Text`                  | §20.4 解決パス用の安定タグ。 |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | §16 不動点クラス用の安定タグ（`banach` / `tarski` / `adamek` / `custom_fixpoint`）。 |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | デフォルトコンストラクタ（テスト専用）。本番の cog は具体的な `operator`/`fixed_point` パスを指定すべきである（SHOULD）。 |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | 空の宣言レコード。デフォルトは監査時に補完される。 |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — 存在する CVE 軸の数。 |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | 3 つの軸すべてが存在する場合に限り真。 |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | 安定した監査タグ。 |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Diakrisis ν ラダー上の狭義順序（Runtime=0 .. Synthesize=8）。 |
| `capability_tag(c)`                    | `Capability → Text`                  | 安定した監査タグ。 |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | 未解決の Custom ケイパビリティに対する保守的なスキーマ。 |
| `shape_default_for_unannotated()`      | `() → Shape`                         | `@arch_module` を持たない cog 用の空虚な（Vacuous）Shape。 |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | 安定した監査タグ。 |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | 時系列の半順序。比較不能なペアに対しては `false`。 |
| `decision_is_resolved(d)`          | `Decision → Bool`                | `d.chosen` が `Some(_)` である場合に限り真。 |
| `observer_tag(o)`                  | `Observer → Text`                | 安定した監査タグ。 |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | 正準の 5 観測者名簿（EndUser / PeerCog / Stakeholder / Auditor / Adversary）。 |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | 安定した監査タグ。 |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Eventually / Always / Until の場合に限り真。 |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Necessity / Possibility の場合に限り真。 |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | 安定した監査タグ。 |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | (forward, backward) 名前ペアの鏡像等価性。 |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | 安定した RFC コード `ATS-V-AP-NNN`。 |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | 正準の短縮名。 |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | 実行時走査用の全 32 コード。 |
| `severity_tag(s)`                 | `Severity → Text`                | 安定した監査タグ。 |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | 呼び出し側が提供するコンテキストのデフォルト初期化。 |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | 合成が成功した場合に限り真。 |
| `composition_result_tag(r)`             | `CompositionResult → Text` | 安定した監査タグ（`composed` または `rejected`）。 |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Rejected 結果に含まれる違反の数。 |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | 安定した監査タグ。 |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | 正準の短縮名。 |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | 4 つの基本不変条件。 |
| `corpus_report_empty()`                | `() → CorpusReport`              | 空の初期アキュムレータ。 |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | `r.violations` が空である場合に限り真。 |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | パースエラーがなく、かつ違反もない場合に限り真。 |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | 空の初期アキュムレータ。 |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | すべてのモジュールが負荷支持（load-bearing）である場合に限り真。 |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | すべてのモジュールにわたる違反数の合計。 |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | すべてのモジュールにわたるパースエラー数の合計。 |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | 明示的な `@arch_module(...)` を持つモジュール数。 |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | すべての合成ステップが成功した場合に限り真。 |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | 安定した監査タグ。 |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | パーサが認識する 13 個のフィールド名。 |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | ピン：名簿のサイズは厳密に 13 である。 |

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | 安定した監査タグ（12 アーム）。 |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | 内部ペイロードを漏らさずにシリアライズするための安定したアームタグ。 |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | 安定した監査タグ（4 アーム）。 |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | アームが `HoldsBoth`（唯一の安定アーム）である場合に限り真。 |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| 集約安定性 — 空リストは `false` を返す（証拠不在による安定性の拒否）。 |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | `diverges == true` であるエントリを計数する。 |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | 安定した監査タグ（5 アーム）。 |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | 安定した監査タグ。 |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | 安定した監査タグ（4 アーム）。 |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | `Accepted` アームである場合に限り真。 |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | すべての保持カバレッジエントリが `held_before ∧ held_after ∧ preserved_actual` を満たす場合に限り真。 |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | すべての獲得カバレッジエントリが `¬held_before ∧ held_after ∧ gained_actual` を満たす場合に限り真。 |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | すべてのステップが受理され、かつチェーンが空でない場合に限り真。 |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| ヘルパー | 型 | 目的 |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Shape 射影用の安定した観測者種別タグ。 |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | 安定した監査タグ。 |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | すべてのエントリが `Agree` である場合に限り真。 |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | `YonedaVerdict.disagreement_count` のミラー。 |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | Verdict.equivalent は空でなく、かつすべての一致項目が同意する場合に限り健全。AT-3 閉包にはさらに正準の 5 観測者名簿全体が必要となる。 |

## 3. 健全性ピン {#3-soundness-pins}

**健全性ピン（soundness pin）** とは、ヘルパーのみから導出可能な、ヘルパーに関する非自明な特性を表明する Verum 側の関数である。ピンは実行可能な仕様として機能し、ヘルパーの実装がその契約から乖離すると明確に失敗するため、より強力な Verum レベルの証明の自然な基盤となる。

### 3.1 `core.architecture.types` 内のピン {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool
public fn stratum_l_abs_unique_inadmissible() -> Bool
public fn foundation_canonical_inclusions_hold() -> Bool
public fn tier_check_runs_nothing() -> Bool
// CVE-architecture 仕様プリミティブ（AP-033..AP-040 閉包）
public fn executability_sense_canonical_unique() -> Bool   // §2.3.0 — StructuralReadiness のみ
public fn cognitive_substrate_default_is_analytic() -> Bool // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool             // §14.6 — 3 つの閾値すべてが設定済み
public fn fixpoint_class_tags_distinct() -> Bool            // §16   — Banach/Tarski/Adamek/Custom が互いに異なる
```

正しい実装ではそれぞれが `true` に評価され、クロスサイドピンテストがこれらを検証する。

### 3.2 `core.architecture.mtac` 内のピン {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool
public fn modal_temporal_disjoint() -> Bool
public fn time_counterfactual_branches_isolated() -> Bool
public fn adjunction_mirror_symmetry() -> Bool
```

### 3.3 `core.architecture.anti_patterns` / `corpus` / `parse` 内のピン {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool   // 40（基本 32 + CVE-AH 帯域 8）
public fn corpus_invariant_roster_size_invariant() -> Bool  // 4
public fn arch_module_field_count_invariant() -> Bool    // 13
```

### 3.4 `core.architecture.counterfactual` / `adjunction` / `yoneda` 内のピン {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool      // HoldsBoth が一意に安定
public fn empty_invariants_unstable_pin() -> Bool        // 空リスト ⇒ 不安定

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool    // Accepted が一意な成功
public fn empty_chain_rejected_pin() -> Bool             // 空チェーンは拒否

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool  // 空 ⇒ ¬equivalent
public fn agreement_status_disjoint_pin() -> Bool        // Agree / Disagree が互いに異なる
```

## 4. クロスサイド整合性保証 {#4-cross-side-alignment-guarantee}

Verum 側のヘルパーは、`verum_kernel::arch::*` における Rust 側の計算をミラーリングする。乖離が生じるとアーキテクチャ型検査器が破綻するため、[`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md) がバリアント数、タグ文字列、ヘルパーの存在といった両側をピン留めし、いかなる相違に対しても CI を失敗させる。

## 5. なぜヘルパーは純粋データなのか {#5-why-the-helpers-are-pure-data}

ある特性が*純粋データ上で決定可能（decidable on pure data）*であるとは、その評価に入力の値のみを必要とし、カーネル状態、FFI、SMT ソルバ、および入力自身を超えた AST 走査を一切必要としないことを意味する。上記のヘルパーはすべてこれを満たす。

- `lifecycle_rank` はバリアント上でマッチする — 9 アーム、定数時間。
- `stratum_is_admissible` はバリアント上でマッチする — 4 アーム。
- `foundation_directly_subsumed_by` はペア上でマッチする — 有限の場合分け。
- `tier_compatible_with` も本質的に同じ形状であり、有界な内部の `tier_list_contains` 走査を伴う。
- `cve_closure_degree` は 3 フィールドのレコード上で `Some` 判別子を計数する。
- `time_point_precedes` はペア上でマッチする — 分岐する未来は明示的に比較不能となる。

純粋データでは*ない*ものは次の通りである。

- **ケイパビリティフロー推論（Capability-flow inference）** — 関数本体が実際に使用するケイパビリティ集合の決定には、型付き AST の走査が必要となる。これはカーネル内に留まる（AP-001 CapabilityEscalation）。
- **境界不変条件の検証（Boundary invariant verification）** — cog の実際のメッセージパッシングコードが宣言された不変条件を保持しているかどうかは本体レベルの特性であり、Shape レベルの特性ではない。
- **合成グラフの循環検出（Composition graph cycle detection）** — 単一の Shape ではなく、モジュールグラフ全体のビューが必要となる。

これらは `@kernel_discharge(...)` 公理のまま維持される。規律は明確である。表面型のみから決定可能*であれば* `public fn` とし、そうでなければカーネル放電公理のままとする。

## 6. 補助的な型付き属性 {#6-auxiliary-typed-attributes}

`@arch_module(...)` に加えて、ATS-V 表面構文には主要なキャリアを補完する 4 つの補助的な型付き属性が用意されており、焦点の絞られた直交的な注釈を提供する。4 つすべてが同じ汎用的な `attribute_args = named_arg_list` 文法形式を使用するため、新しい文法生成規則は導入されていない。カーネルパーサは `arch_parse.rs` 内の専用関数を通じて属性名ごとにディスパッチする。

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

注釈された関数に対して AP-004 TierMixing 禁止を解除する。ブリッジはティア間遷移のコストをなくすわけではなく、それが意図的であることを宣言するに留まる。ランタイムは呼び出し箇所に適切な遷移（Aot からの Interp 呼び出し、Aot からの GPU 起動など）を挿入し、監査クロニクルはレビューのためにすべてのブリッジを記録する。

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ()
```

カーネル側の型は `verum_kernel::arch::BridgeTier` であり、パーサは `verum_kernel::arch_parse::parse_bridge_tier` である。無操作ブリッジ（`from == to`）はパース可能だが、アーキテクチャ型検査器によって警告される。

### 6.2 `@deterministic` {#6-2-deterministic}

引数なしのマーカー属性であり、関数が実行環境・ホスト・クロックドメインを跨いでも同一入力に対して同一出力を生成しなければならないことを宣言する。AP-015 DeterministicViolation によって消費され、マークされた関数内で非決定的プリミティブ（Random、SystemTime、FilesystemMtime、ネットワーク）を呼び出すと違反が発生する。

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32
```

決定性は、リプレイ検証および DST テストの基礎である。

### 6.3 `@mtac_decision { point, by_observer, proposition, modality }` {#6-3-mtacdecision-point-byobserver-proposition-modality}

型付きの様相時間アーキテクチャ計算（Modal-Temporal Architectural Calculus）の主張を関数または cog に付与する。各 MtacDecision は、日付付き、観測者証人付き、様相型付きのアーキテクチャ的コミットメントであり、MTAC コーパスにおける履歴記録の単位となる。

```verum
@mtac_decision {
    point: TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality: ModalAssertion.Necessity,
}
public fn checkout_payment(amount: Money) -> Result<...>
```

4 つのフィールドはすべて必須であり、いずれかが欠けると `ArchParseError::MissingRequired` が発生する。ATS-V フェーズは、MTAC アンチパターン検査（AP-027 TemporalInconsistency、AP-028 CounterfactualBrittleness、AP-031 PhantomEvolution）のためにこの主張を記録する。

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

cog を横断する不変条件のためのスコープ属性である。`@arch_module(...)` が単一の cog の Shape を記述するのに対し、`@arch_corpus(...)` はコーパス全体にわたって成立する特性を記述する。

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

両フィールドは省略可能であり、省略された場合はそれぞれ「正準の 4 要素名簿を使用」および「宣言されたブリッジなし」がデフォルトとなる。`foundation_bridges` 宣言は、指定されたペアに対する AP-005 FoundationDrift を抑制する。

## 7. Foundation タグ — 使用規約 {#7-foundation-tag-usage-convention}

`Foundation` 列挙型には 7 つの要素があるが、コーパス全体で実際に使用されているのは 1 つ（`ZfcTwoInacc`）のみである。これは**見落としではなく**、他の要素にはメタ理論によって定義された明確な役割が存在する。

| タグ | 使用場面 |
|---|---|
| `Foundation.ZfcTwoInacc` | **デフォルト。** cog の `.vr` ソースが Verum の標準メタ理論（ZFC + 2 つの強到達不可能基数）で実装されている場合。現在のすべての `core/` cog はこのタグを使用する。これには HoTT / cubical プリミティブを*公開*しているが実装自体は ZFC で行われている `core/math/hott.vr` や `core/math/cubical.vr` も含まれる。 |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **予約済み。** `.vr` ソースの*意味論*自体が健全であるために指定の基礎を必要とする将来の cog 向け。すなわち、(a) その基礎固有の構文要素（公理としてではなく定義的等値としての単値性など）を使用し、かつ (b) 基礎自身の公理に真理値が依存する篩述語を持つ cog である。現在のコーパスにはそのような cog は存在しない。これらのバリアントは包含グラフ（`foundation_directly_subsumed_by`）および将来の拡張性のために保持されている。 |
| `Foundation.CustomFoundation(name, framework_corpus)` | `@framework(corpus, ...)` 登録機構を通じて許可されたユーザー定義の基礎向け。 |

**アーキテクチャピン（AP-023 FoundationForgery）**：`.vr` ソースが実際には ZFC で実装されているにもかかわらず、cog に `Foundation.Hott`（または ZfcTwoInacc 以外の任意のバリアント）のタグを付けること自体が欠陥となる。その場合、アーキテクチャ型検査器は AP-023（宣言された基礎が引用された公理と一致しない）を報告する。

したがって、`Foundation.ZfcTwoInacc` タグは実装が ZFC 健全であるため `core/math/hott.vr`（および関連モジュール）に正しく適用される。下流の cog が `@framework(hott, "...")` 注釈を通じて HoTT 公理を*引用*してもその事実は変わらず、信頼境界監査用の引用メタデータが追加されるのみである。

## 8. 移行ノート — `Tier::TierCheck` → `Tier::Check` {#8-migration-note-tier-tiercheck-tier-check}

初期のドラフトでは `core.architecture.types.Tier` が `TierCheck` という名前のバリアントを公開していた。`verum_kernel::arch_parse` のカーネル側パーサは裸の名前 `Check` のみを受け付ける（Rust 列挙型の `Tier::Check` バリアントと一致する）。そのため `@arch_module(at_tier = Tier.TierCheck)` と書かれたコードは一切コンパイルできず、パーサは `UnknownVariant{kind: "Tier", value: "TierCheck"}` を送出していた。

このバリアントはパーサと一致するよう `Tier.Check` に改名された。現在、クロスサイドピンテストは両側が同一の識別子を使用していることを表明する。`Tier.TierCheck` を参照する既存コードがある場合は `Tier.Check` に変更する必要がある。
