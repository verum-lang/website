---
sidebar_position: 90
title: "操作化 — 純資料輔助函式與健全性釘選"
description: "ATS-V 方法論概念如何在 Verum 端以 `public fn` 公開：生命週期等級、階層可容許性、基礎理論包含關係、模態分類、觀察者名冊，以及在 CI 之前攔截偏移的健全性釘選規範。"
slug: "/zh-tw/docs/architecture-types/operationalisation"
locale: "zh-tw"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# 操作化 — 純資料輔助函式與健全性釘選 {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V 存在於三個層級：

1. **宣告式表層（Declarative surface）** — `@arch_module(...)`、`Capability`、
   `Lifecycle` 等……供 cog 用於標註自身的語法。
2. **操作化（Operationalisation）** — 位於 `.vr` 檔案中的 `public fn` 輔助函式，
   用於從表層型別計算具有方法論意義的屬性：`lifecycle_rank`、`tier_compatible_with`、
   `foundation_directly_subsumed_by` 等。
3. **核心釋放（Kernel-discharge）** — `@kernel_discharge(...)` 公理，
   用於處理宣告式表層無法在局部判定的不變量
   （權能流推論、函式主體層級分析、自動化形式驗證）。

本頁列舉第 2 層的表層介面與**健全性釘選（soundness pins）** —
即在 Verum 端攔截輔助函式自身之間發生偏移的函式。

## 1. 為何需要第三層 {#1-why-a-third-layer}

僅從表層型別即可判定的屬性 — 例如擁有九個分支的 match 運算式 `lifecycle_rank` —
不應隱藏在核心公理背後。將純資料運算隱藏在 FFI 之後會破壞三件事：

1. **可探索性（Discoverability）。** LSP 無法補全編輯器無法求值的欄位。
   `@arch_module(lifecycle: …)` 應能讓編輯器在行內計算等級。
2. **Verum 端證明。** 關於生命週期排序、基礎理論包含關係等的定理
   需要的是 Verum 述詞，而非 Rust 函式。
3. **跨端偏移（Cross-side drift）。** 若缺乏 Verum 端的對應實作，
   就無從比對檢查 — Rust 函式會悄悄成為唯一的事實來源。

操作化層解決了這個問題：輔助函式與其型別一同存在於 `.vr` 中；
cog 針對這些函式證明屬性；而跨端釘選測試則會比對兩端是否一致。

## 2. `core.architecture` 公開的輔助函式 {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | 符合人體工學的 `AfterDuration(d.as_millis())` 建構函式。 |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | 符合人體工學的 `AtUnixTime(unix_seconds)` 建構函式。 |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | 符合人體工學的 `Capability.TimeBound(...)` 建置器。 |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | 符合人體工學的 `Capability.Spawn(...)` 建置器。 |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | 符合人體工學的 `Capability.Persist(...)` 建置器。 |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | 符合人體工學的 `Capability.Network(...)` 建置器（共 6 個函式）。 |
| `tier_tag(t)`                          | `Tier → Text`                        | 用於稽核 JSON 的穩定單一權杖標籤。 |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | 呼叫端與被呼叫端的相容性 — 同一性、`MultiTier` 集合成員關係或明確橋接（`Check` 與可執行層級不相容）。 |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | 穩定的稽核標籤。 |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | 若且唯若 `s ≠ LAbs` 時為真（AFN-T α 邊界閉包）。 |
| `foundation_tag(f)`                    | `Foundation → Text`                  | 穩定的稽核標籤。 |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | 自反性加上標準包含關係：`Mltt → Cic`、`Hott → Cubical`。 |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | 穩定的稽核標籤。 |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | 單字元 CVE 符號（`H`、`P`、`D`、`C`、`T`、`I`、`✗`、`O`，以及舊版的 `Plan`）。 |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | 用於 `AP-009 LifecycleRegression` 的等級偏序集。 |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | 若且唯若生命週期為 `[I]` Interpretation（在成熟語料庫中禁止）時為真。 |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | §2.3.0 三種語意的穩定標籤（`structural_readiness` 為 E 的標準語意）。 |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | 若且唯若該語意為 CVE-E 的標準內容時為真（僅限 `StructuralReadiness`）。 |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | §1.5 認知基底變體的穩定標籤。 |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | ATS-V 標註的預設值：`AnalyticDecompositional`。 |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | §4.5 形式錨定變體的穩定標籤。 |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Verum 原生產物的預設值：`CurryHowardLawvere`。 |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | 已宣告 `Purpose` 中 K 閾值的穩定標籤。 |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | V 閾值的穩定標籤。 |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | E 閾值的穩定標籤（於 `StructuralReadiness` 語意下）。 |
| `purpose_default()`                    | `() → Purpose`                       | 預設的未指定目的；`[T]` 嚴格模式的 cog 應（SHOULD）覆寫此值。 |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | §20.4 架構缺陷種類的穩定標籤。 |
| `resolution_tag(r)`                    | `Resolution → Text`                  | §20.4 解決路徑的穩定標籤。 |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | 泛性質（universal-property）不動點類別的智慧建構函式。 |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | §16 不動點類別的穩定標籤（`banach` / `tarski` / `adamek` / `custom_fixpoint`）。 |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | 若且唯若為 `Banach`、`Tarski` 或 `Adamek` 時為真。 |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | 預設建構函式（僅供測試）；正式環境的 cog 應（SHOULD）提供具體的 `operator`/`fixed_point` 路徑。 |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | 空宣告記錄；預設值於稽核時填入。 |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — 存在於其中的 CVE 軸線數量。 |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | 若且唯若三條軸線皆存在時為真。 |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | 穩定標籤（`positive` / `partial` / `absent`）。 |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | 從 `CveAxisMode³` 到具生產力之 CVE 符號的完整 27 分支遷移映射。 |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | 穩定的稽核標籤。 |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Diakrisis ν 階梯上的嚴格順序（`Runtime=0` .. `Synthesize=8`）。 |
| `capability_tag(c)`                    | `Capability → Text`                  | 穩定的稽核標籤。 |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | 用於未解析 Custom 權能的保守架構（schema）。 |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | 供未標註 `@arch_module` 之 cog 使用的空洞 `ModuleShape`。 |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | 穩定的稽核標籤。 |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | 時間順序偏序；對於不可比較的成對時間點回傳 `false`。 |
| `decision_is_resolved(d)`          | `Decision → Bool`                | 若且唯若 `d.chosen` 為 `Maybe.Some(_)` 時為真。 |
| `observer_tag(o)`                  | `Observer → Text`                | 穩定的稽核標籤。 |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | 標準 5 觀察者名冊（`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`）。 |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | 穩定的稽核標籤。 |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | 若且唯若為 `Eventually` / `Always` / `Until` 時為真。 |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | 若且唯若為 `Necessity` / `Possibility` 時為真。 |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | 穩定的稽核標籤。 |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | `(forward_name, backward_name)` 成對名稱的鏡像相等性。 |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | 穩定的 RFC 代碼 `ATS-V-AP-NNN`。 |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | 標準簡稱。 |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | 用於執行期走訪的全部 46 個代碼（`AP-001`..`AP-046`）。 |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | 若且唯若 `c` 屬於證明誠實區段（`AP-041`..`AP-046`）時為真。 |
| `severity_tag(s)`                 | `Severity → Text`                | 穩定的稽核標籤。 |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | 供呼叫端提供之上下文使用的預設初始化函式。 |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | 若且唯若組合成功時為真。 |
| `composition_result_tag(r)`             | `CompositionResult → Text` | 穩定的稽核標籤（`composed` 或 `rejected`）。 |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | `Rejected` 結果中的違規數量。 |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | 穩定的稽核標籤。 |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | 標準簡稱。 |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | 四項基準不變量。 |
| `corpus_report_empty()`                | `() → CorpusReport`              | 空的初始累加器。 |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | 若且唯若 `r.violations` 為空時為真。 |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | 若且唯若無剖析錯誤且無違規時為真。 |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | 空的初始累加器。 |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | 若且唯若每個模組皆為承重（load-bearing）時為真。 |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | 所有模組的違規總和。 |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | 所有模組的剖析錯誤總和。 |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | 具有明確 `@arch_module(...)` 標註的模組數量。 |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | 若且唯若每個組合步驟皆成功時為真。 |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | 穩定的稽核標籤。 |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | `@arch_module(...)` 的 13 個釘選基礎欄位名稱。 |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | 釘選：基礎欄位名冊大小恰好為 13。 |

`core.architecture.parse.ArchParseError` 公開了 5 個標準 Verum 錯誤變體（`UnknownField`、`InvalidValue`、`MissingRequired`、`UnknownVariant`、`NotAnArchModuleAttribute`），並實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`（而 `verum_kernel::arch_parse::ArchParseError` 則額外加入第 6 個僅供核心使用的 `DuplicateDeclaration` 變體，用於重複的宣告或欄位）。

除了 13 個釘選的基礎欄位名稱（`exposes`、`requires`、`preserves`、
`consumes`、`at_tier`、`foundation`、`stratum`、`lifecycle`、
`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、
`composes_with`、`strict`）之外，`verum_kernel::arch_parse::parse_arch_module`
亦接受記錄欄位 `declarations`（`ShapeDeclarations`）與 `cve_closure`
（`CveClosure`，等價於三個扁平的 `cve_closure_*` 欄位）。

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | 穩定的稽核標籤（12 個分支）。 |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | 用於序列化的穩定分支標籤，不洩漏內部酬載。 |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | 穩定的稽核標籤（4 個分支）。 |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | 若且唯若分支為 `HoldsBoth` 時為真 — 唯一的穩定分支。 |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| 彙總穩定性 — 空串列會回傳 `false`（拒絕從證據缺乏推論出穩定性）。 |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | 計算 `diverges == true` 的項目數。 |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | 穩定的稽核標籤（5 個分支）。 |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | 穩定的稽核標籤。 |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | 穩定的稽核標籤（4 個分支）。 |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | 若且唯若為 `Accepted` 分支時為真。 |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | 若且唯若每個保留覆蓋項目皆滿足 `held_before ∧ held_after ∧ preserved_actual` 時為真。 |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | 若且唯若每個新增覆蓋項目皆滿足 `¬held_before ∧ held_after ∧ gained_actual` 時為真。 |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | 若且唯若每個步驟皆被接受且重構鏈非空時為真。 |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| 輔助函式 | 型別 | 用途 |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | 用於 Shape 投影的穩定觀察者種類標籤。 |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | 穩定的稽核標籤。 |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | 若且唯若每個項目皆為 `Agree` 時為真。 |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | `YonedaVerdict.disagreement_count` 的鏡像。 |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | 若且唯若非空且所有觀察皆為一致時，`verdict.equivalent` 才健全。AT-3 閉包另要求完整的標準 5 觀察者名冊。 |

## 3. 健全性釘選 {#3-soundness-pins}

**健全性釘選（soundness pin）**是一個 Verum 端函式，用於斷言
輔助函式的非平凡屬性，且該屬性僅需從輔助函式本身即可推導得出。
釘選作為可執行的規格 — 若輔助函式的實作偏離其合約，它們會明確失敗；
同時它們也構成更強大的 Verum 層級證明的自然基礎。

### 3.1 `core.architecture.types` 中的釘選 {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// CVE 架構規格原語（AP-033..AP-040 閉包）
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — 僅限 StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — 三個閾值皆已設定
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom 彼此相異
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — 標準智慧建構函式
public fn seven_configurations_closure_exhaustive() -> Bool; // 27 格 CveAxisMode³ 閉包
```

每個函式在正確的實作上都會求值為 `true`；跨端釘選測試會執行它們。

### 3.2 `core.architecture.mtac` 中的釘選 {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 `core.architecture.anti_patterns` / `corpus` / `parse` 中的釘選 {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 個基礎 + 8 個 CVE-AH + 6 個證明誠實)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 `core.architecture.counterfactual` / `adjunction` / `yoneda` 中的釘選 {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth 唯一穩定
public fn empty_invariants_unstable_pin() -> Bool;        // 空串列 => 不穩定

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted 唯一成功
public fn empty_chain_rejected_pin() -> Bool;             // 空鏈被拒絕

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // 空 => 不等價
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree 互斥
```

## 4. 跨端對齊保證 {#4-cross-side-alignment-guarantee}

Verum 端輔助函式鏡像 `verum_kernel::arch::*` 中的 Rust 端運算。
偏移會破壞架構型別檢查器，因此 [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
會釘選兩端 — 變體數量、標籤字串、輔助函式存在性 — 並在出現任何分歧時使 CI 失敗。

## 5. 為何輔助函式是純資料 {#5-why-the-helpers-are-pure-data}

若某個屬性的求值僅需要輸入的值 — 不需核心狀態、不需 FFI、
不需驗證求解器、不需超越輸入本身的 AST 走訪 — 則稱該屬性為*在純資料上可判定*。
上述所有輔助函式皆滿足此條件：

- `lifecycle_rank` 針對變體進行比對 — 9 個分支，常數時間。
- `stratum_is_admissible` 針對變體進行比對 — 4 個分支。
- `foundation_directly_subsumed_by` 針對成對值進行比對 —
  有限情況分析。
- `tier_compatible_with` 本質上是相同的形式，搭配有界的內部
  `tier_list_contains` 走訪。
- `cve_closure_degree` 計算三欄位記錄上的 `Maybe.Some` 判別子數量。
- `time_point_precedes` 針對成對值進行比對 — 分支未來
  明確視為不可比較。

哪些*不是*純資料：

- **權能流推論（Capability-flow inference）。** 判定函式主體實際行使的權能集合，
  需要走訪已型別化的 AST。這部分保留在核心與 ATS-V 編譯器階段
  （`AP-001 CapabilityEscalation`）。
- **邊界不變量驗證。** Cog 的實際訊息傳遞程式碼是否保留所宣告的不變量，
  屬於函式主體層級的屬性，而非 Shape 層級的屬性。
- **組合圖循環偵測。** 需要完整的模組圖視圖，而非單一 Shape。

這些仍維持為 `@kernel_discharge(...)` 公理。準則是：
*若*屬性可僅從表層型別判定，它就成為 `public fn`；
否則，它就保留為核心釋放公理。

## 6. 輔助型別化屬性 {#6-auxiliary-typed-attributes}

除了 `@arch_module(...)` 之外，`verum_kernel::arch_parse` 還附帶四個
輔助型別化屬性的剖析器，以聚焦且正交的標註來補充主載體。
這四者皆使用標準的 Verum 屬性文法（`@name` 或搭配 `named_arg_list` 的 `@name(...)`） —
並未引入新的文法產生式。

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

為受標註的函式解除 `AP-004 TierMixing` 禁令。橋接不會消除跨層級轉換的成本；
它只是宣告該轉換為有意為之，讓稽核編年史能記錄每一次跨層級轉換以供審查。

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

核心端型別為 `verum_kernel::arch::BridgeTier`；剖析器為
`verum_kernel::arch_parse::parse_bridge_tier`。無作用橋接
（`from == to`）雖可剖析，但會被架構檢查器標記。

### 6.2 `@deterministic` {#6-2-deterministic}

一個標記屬性（無引數），宣告函式在跨執行、跨主機與跨時鐘域的情況下，
對相同的輸入必須產生相同的輸出。由 `AP-015 DeterministicViolation` 取用：
在標記函式內部呼叫非決定性原語（`Random`、系統時鐘、檔案系統中繼資料、網路）
將會引發此違規。

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

由 `verum_kernel::arch_parse::parse_deterministic` 剖析
（傳入引數會以 `ArchParseError.InvalidValue` 拒絕）。
決定性是重播驗證與決定性模擬測試的基礎。

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

透過 `verum_kernel::arch_parse::parse_mtac_decision`，將型別化的
模態-時間架構微積分（Modal-Temporal Architectural Calculus）主張附加至函式或 cog。
每個 `MtacDecisionAttr` 都是一項具時間索引、由觀察者見證且具模態型別的架構承諾。

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

四個欄位皆為必填；缺少任一欄位會引發 `ArchParseError.MissingRequired`。
此屬性剖析器接受無參數的變體拼寫（`TimePoint.Now`、全部五種標準
`Observer` 變體、`ArchProposition.FoundationStable` / `PublicApiUnchanged`，
以及全部六種 MAL 模態 `Necessity`、`Possibility`、`Eventually`、`Always`、
`Until`、`Counterfactual` / `CounterfactualImpl`）。

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

用於跨 cog 不變量的作用域屬性，由 `verum_kernel::arch_parse::parse_arch_corpus` 剖析。
`@arch_module(...)` 描述單一 cog 的 Shape，而 `@arch_corpus(...)`
則描述在整個語料庫上成立的屬性。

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

兩個欄位皆為選填；缺少欄位時會預設為標準 4 項名冊且無已宣告的橋接。
`foundation_bridges` 宣告會授權為所指名的配對進行跨基礎理論組合
（防止 `AP-005 FoundationDrift`）。

## 7. 基礎理論標籤 — 使用慣例 {#7-foundation-tag-usage-convention}

`Foundation` 列舉擁有七個成員，其中 `ZfcTwoInacc` 是整個標準程式庫語料庫中的
現行預設值。其餘變體則具備由後設理論所定義的精確角色：

| 標籤 | 使用時機 |
|---|---|
| `Foundation.ZfcTwoInacc` | **預設值。** Cog 的 `.vr` 原始碼是在 Verum 的標準後設理論（ZFC + 2 個強不可達基數）中實作。標準程式庫 cog 皆使用此標籤，包含 `core/math/hott.vr` 與 `core/math/cubical.vr`，它們雖然公開了 HoTT/cubical 原語，但本身是在 ZFC 中實作的。 |
| `Foundation.Hott`、`.Cubical`、`.Mltt`、`.Cic`、`.Eff` | **保留值。** 用於其 `.vr` 原始碼語意需要所指名基礎理論才能健全的 cog — 亦即滿足以下條件的 cog：(a) 使用該基礎理論特有的構造（例如將單價性作為定義相等而非公理），且 (b) 具有其真值取決於該基礎理論自身公理的精化述詞。保留供包含關係圖（`foundation_directly_subsumed_by`）與多基礎理論擴充性使用。 |
| `Foundation.CustomFoundation(name, framework_corpus)` | 用於透過 `@framework(corpus, ...)` 註冊機制納入的使用者定義基礎理論。 |

**架構釘選（`AP-023 FoundationForgery`）**：當 `.vr` 原始碼實際上是在 ZFC 中實作時，
卻為 cog 標上 `Foundation.Hott`（或任何非 `ZfcTwoInacc` 的變體）標籤，這本身就是一項缺陷。
當所宣告的基礎理論與引用的公理不符時，架構檢查器會引發 `AP-023`。

因此 `Foundation.ZfcTwoInacc` 標籤正確地適用於 `core/math/hott.vr`（及其相關模組），
因為其實作在 ZFC 下是健全的；下游 cog 透過 `@framework(hott, "...")` 標註
來引用 HoTT 公理並不會改變這一點 — 它們是為可信邊界稽核新增引用中繼資料。

## 8. 變體命名說明 — `Tier.Check` {#8-variant-naming-note-tier-check}

`core.architecture.types.Tier` 與 `verum_kernel::arch::Tier` 兩者皆將
僅進行型別檢查的執行層級命名為 `Check`（而非 `TierCheck`）。
核心剖析器 `verum_kernel::arch_parse::parse_tier` 在 `@arch_module(at_tier: Tier.Check)`
中接受 `Tier.Check`，並會以 `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`
拒絕 `Tier.TierCheck`。跨端對齊測試 `pin_tier_variants_aligned` 強制要求兩端皆保留識別字 `Check`。
