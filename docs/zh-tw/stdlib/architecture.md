---
sidebar_position: 4
title: "架構"
description: "ATS-V 架構型別系統程式庫 — 正準型別、46 項反模式目錄、MTAC、反事實推理、伴隨、米田等價、組合、語料庫與階段編排。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/zh-tw/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 架構型別系統 {#core-architecture-ats-v-architectural-type-system}

`core.architecture` 是**架構型別系統（Architectural Type System, ATS-V）**的 Verum 原生側介面。它透過 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨側釘選測試（pin test），鏡像反映 `crates/verum_kernel/src/arch*.rs` 中的核心側原語；只要兩側出現任何偏移，CI 就會立即失敗。

## 重用優於重新發明的紀律 {#reuse-over-invention-discipline}

ATS-V 擴充刻意「不」另立一套獨立的型別系統，而是重用現有的語言表層機制：

1. **單一具型別屬性** — `@arch_module(...)` — 由編譯器內部分派透過 `grammar/verum.ebnf` 中的通用 `identifier(args)` 形式加以辨識。
2. **本程式庫** — 鏡像反映核心側原語的 Verum 原生 `type X is variant_list` 與記錄宣告。
3. **每模組的核心卸載橋接（kernel-discharge bridges）**，宣告為 `@kernel_discharge(<intrinsic>)` 公理 — 每個架構子系統各一個，遵循與 `core.verify.separation_soundness` 及 `core.verify.codegen_soundness` 相同的模式。

零新增關鍵字；零新增文法產生式；一切都重用現有的屬性、公理與跨側釘選機制。

## 模組宣告與涵蓋範圍 {#module-declarations-and-coverage}

`core/` 底下的每個模組都必須帶有一個經剖析的 `@arch_module(...)` 宣告。`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_universal_arch_module_coverage_in_core` 閘道會檢查模組屬性，並透過架構屬性剖析器驗證其引數。僅在註解中包含屬性名稱並不算作宣告。此閘道僅會回報缺失或格式錯誤的宣告；它並不證明模組架構分析的功能正確性或完備性。

`Lifecycle.Definition` 標示的是定義，而非已證明的定理。切勿僅為了滿足涵蓋率而添加定理標籤、保留不變量或證明見證。請僅加入該模組實際提供的約束與證據。特別是，省略 `requires` 或 `exposes` 欄位不會施加任何人為撰寫的約束，而明確指定空清單則會將該介面約束為空。推斷值或預設值並不代表作者意圖的證據。

此具型別詞彙表與 `core.architecture.types` 共享。宣告仍必須結合編譯器已解析的操作、可用的分析輸入以及任何經獨立檢查的證據一併解讀。關於宣告、推斷相依性與證明義務各自扮演的角色，請參閱[推斷與釘選架構](../architecture-types/ats-v2-direction.md)。

## 模組名冊 {#module-roster}

| 檔案 | 提供內容 |
|---|---|
| `types.vr` | 正準原語 — `Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`ModuleShape`、`CapabilitySchema`，以及 CVE 架構規格型別（`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`Purpose`、`SelfReferenceWitness`） |
| `anti_patterns.vr` | 46 項模式目錄 — `AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`、純輔助函式，以及 20 個核心卸載橋接 |
| `mtac.vr` | 模態-時間架構演算（Modal-Temporal Architectural Calculus）— `TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness`，以及正準的五觀察者名冊 |
| `adjunction.vr` | 重構用伴隨分析器 — `CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `counterfactual.vr` | 非破壞性反事實推理 — `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `yoneda.vr` | 米田等價（Yoneda-equivalence）檢查器 — `ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |
| `phase.vr` | ATS-V 編譯階段編排器介面 — `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `corpus.vr` | 跨 cog 不變量 — `CorpusInvariant`、`CorpusViolation`、`CorpusReport`，以及 4 項基準檢查 |
| `composition.vr` | `A ⊗ B` 具型別組合 — `CompositionResult` 與結合律釘選 |
| `parse.vr` | `@arch_module(...)` 剖析器錯誤型別 — `ArchParseError`（5 個變體）與 13 欄位正準名冊釘選（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | 已註冊的自訂能力名稱（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `mod.vr` | 模組根目錄與重新匯出 |

## 正準原語（`types.vr`） {#canonical-primitives-types-vr}

下方每個變體都宣告於 `core/architecture/types.vr`。能力（capability）指定了一個 cog 可以在已標記資源上執行的操作。

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // 註冊於 capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // @arch_module 中的預設值
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 基礎層 — 大多數模組位於此層
    | LCls
    | LClsTop
    | LAbs;

// 九個生命週期階段；大多數攜帶一個理由 Text 或條件清單。
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

模組標頭可以描述定義而無須斷言證明。例如，Windows 錯誤碼模組宣告如下：

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## 反模式名冊（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

依五個區段組織的 46 個正準反模式，每個都帶有由 `anti_pattern_code_str` 傳回的穩定 `ATS-V-AP-NNN` 代碼字串：

- **AP-001..010** — 能力與組合核心（例如 `CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`LifecycleRegression`）。
- **AP-011..026** — 邊界、生命週期與能力本體擴充（例如 `AbsoluteBoundaryAttempt`、`FoundationDowngrade`、`DeclarationDrift`）。
- **AP-027..032** — MTAC 模態-時間分支（例如 `TemporalInconsistency`、`CounterfactualBrittleness`、`YonedaInequivalentRefactor`）。
- **AP-033..040** — CVE 闡述衛生區段（例如 `RetractedCitationUse`、`BoundlessAudit`、`SelfReferenceWithoutOperator`）。
- **AP-041..046** — 證明誠實性與反獎勵駭客（anti-reward-hacking）區段（`VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl`）。

每個 `AntiPatternViolation` 攜帶 `code`、`severity`、`summary`、`human_message` 與 `auto_fix_suggestion: Maybe<Text>`，而 `DiagnosticContext` 則提供 `cog_name` 與 `parent_module`。

```verum
public type Severity is
    | Error     // 強制錯誤 — 嚴格稽核時失敗
    | Warning   // 非阻斷性 — 軟性模式預設值
    | Hint;     // 建議性改進
```

## 模態-時間架構演算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC 使用 `TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair` 與 `AdjunctionWitness` 將架構形狀的時間與決策分支演化形式化：

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## 反事實推理（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

針對架構指標進行非破壞性的「如果……會怎樣」分析：「如果我們選擇了替代決策，這次重構是否仍會保留不變量 X？」。兩個決策都保持為具型別形狀；引擎會在不變動來源登錄檔的情況下計算比較指標。

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

當且僅當 `invariant_evaluations` 非空且每項評估的狀態皆為 `InvariantStatus.HoldsBoth` 時，`overall_stable` 成立。

## 伴隨分析器（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

將架構重構模型化為伴隨函子對 `F: Old → New ⊣ G: New → Old`，辨識四種正準伴隨（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）以及 `CustomAdjunction(Text)`。分析會產生帶有判定 `Accepted`、`BrokenAdjointPair`、`PreservationFailure` 或 `GainClaimFailure` 的 `AdjunctionAnalysis`，並透過 `RefactoringChain` / `ChainAnalysis` 組合多個序列。

## 米田等價檢查器（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` 是一個摘要記錄，彙整橫跨正準五觀察者名冊（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）的觀察者一致性：

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

當且僅當 `agreements` 非空且每位正準觀察者皆投射出 `AgreementStatus.Agree` 時，兩個架構形狀才具備米田等價性。請直接檢視 `agreements` 以查看每位觀察者的基準與替代 `ShapeObservation`，並找出任何持異議的觀察者；`disagreement_count` 會彙總 `Disagree` 項目的數量。

## 組合（`composition.vr`） {#composition-composition-vr}

具型別的 `A ⊗ B` 組合會產生 `CompositionResult`（`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`），且對於每一組兩兩相容的三元組都受限於結合律釘選 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`。

## 語料庫不變量（`corpus.vr`） {#corpus-invariants-corpus-vr}

跨 cog 不變量是橫跨整個相依圖而非單一模組成立的性質。四項正準的 `CorpusInvariant` 檢查為：

- `NoCircularDependencies` — 組合圖在所有 cog 之間皆為無環。
- `FoundationConsistency` — 所有 cog 共用相同的基礎（foundation），或者跨基礎的配對宣告了明確的 `@framework(bridge_corpus, ...)`。
- `NoLAbsClaim` — 沒有任何 cog 宣告 `MsfsStratum.LAbs`。
- `CapabilityClosure` — 每個所需能力都由生產者 cog 公開，或在 `capability_ontology` 中以 `transfers_privilege: true` 註冊。

每個 `CorpusViolation` 攜帶 `kind`、`summary`、`human_message` 與 `affected_cogs`。

## 階段編排器（`phase.vr`） {#phase-orchestrator-phase-vr}

`core.architecture.phase` 鏡像反映 `verum_kernel::arch_phase`，後者執行於型別推斷與 VBC（Verum 位元組碼）程式碼產生之間（接線於 `crates/verum_compiler/src/pipeline/ats_v_phase.rs`）。Verum 側介面公開了 `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`、純承載（load-bearing）與聚合輔助函式（`module_arch_result_is_load_bearing`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`composition_verification_is_load_bearing`），以及由 `verum_kernel::arch_phase::run_arch_phase` 支援的 `@kernel_discharge("kernel_arch_phase_orchestrator")` 橋接。

## 狀態 {#status}

| 檔案 | 狀態 |
|---|---|
| `mod.vr` | **未文件化** — 模組根目錄與重新匯出 |
| `types.vr` | **未驗證** — 正準原語 — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **未驗證** — 46 項模式目錄與橋接 — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **未驗證** — MTAC 原語與輔助函式 — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **未驗證** — 反事實指標與報告 — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **未驗證** — 分析器與重構鏈 — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **未驗證** — 檢查器與觀察者名冊 — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **僅限迴歸測試** — `⊗` 組合與結合律釘選 — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **僅限迴歸測試** — 4 項基準不變量 — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **僅限迴歸測試** — 編排器介面 — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **僅限迴歸測試** — 剖析器錯誤與 13 欄位名冊釘選 — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **未驗證** — 自訂能力登錄檔 — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## 跨側對齊 {#cross-side-alignment}

核心側原語位於 `crates/verum_kernel/src/arch*.rs`。`crates/verum_kernel/tests/k_arch_v_alignment.rs` 是跨側釘選測試：任何偏移（其中一側新增變體、另一側重新命名欄位，或嚴重性層級不匹配）都會在合併前使 CI 失敗。

這遵循與 `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` 相同的對齊紀律——核心側為單一正準事實來源、程式庫側為 Verum 原生投影，並由釘選測試在發生偏移時失敗。
