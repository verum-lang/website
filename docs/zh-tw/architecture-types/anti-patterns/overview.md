---
sidebar_position: 1
title: "反模式目錄 — 總覽"
description: "ATS-V 跨五個頻帶偵測的 46 項標準架構缺陷：核心、本體論、MTAC、CVE 表述衛生與證明誠實性。"
slug: "/zh-tw/docs/architecture-types/anti-patterns"
locale: "zh-tw"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# 反模式目錄 — 總覽 {#anti-pattern-catalog-overview}

Verum 架構型別系統（Architectural Type System for Verum, ATS-V）維護一份**包含 46 項架構缺陷的標準目錄**，每一項皆註冊為在 `crates/verum_kernel/src/arch_anti_pattern.rs` 中檢查、並鏡像於 `core/architecture/anti_patterns.vr` 的謂詞（predicate）。本頁為該目錄建立索引、記錄證明誠實性頻帶（`AP-041` .. `AP-046`），並連結至各頻帶專屬的參考頁面。

封閉列舉 `AntiPatternCode` 是單一真實來源（single source of truth）；文件直接依循該目錄編寫。該目錄可透過 `verum audit --arch-discharges` *列舉*，且為*僅可附加*（append-only）：未來版本可附加新代碼，但既有代碼絕不會重新編號或重複使用。

## 診斷與修復 `AP-001` 違規 {#diagnose-and-fix-ap-001}

假設 `src/fetcher.vr` 開啟了一個對外（outbound）TCP 連線，卻未在其 `@arch_module` 的 `requires` 清單中宣告 `Capability.Network`：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **檢查模組：** 執行 `verum arch query --at src/fetcher.vr --json` 以比對本體推論出的權能介面與作者撰寫的 `@arch_module(...)` 釘選宣告之間的差異，或執行 `verum check` / `verum build`（`phase_ats_v`）以發出編譯期 `ATS-V-AP-NNN` 診斷資訊（`verum arch check src/fetcher.vr` 僅檢查 `@arch_module(...)` 屬性一致性，不進行本體權能推論）。
2. **閱讀診斷資訊：** ATS-V 會回報 **`AP-001` (`CapabilityEscalation`)**，因為推論出的本體使用了 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`，而該權能並未列於 `requires` 中。
3. **採取以下兩種方式之一修復：**
   - **授權該權能**：將 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` 加入 `requires: [...]`（若跨越網路邊界，則一併將 `BoundaryInvariant.AuthenticatedFirst` 加入 `preserves: [...]` 以避免 `AP-014`）。
   - **移除非預期的呼叫**（例如在測試中注入唯讀的 mock 上下文），使本體符合 `requires: []`。
4. **重新執行** `verum arch query --at src/fetcher.vr --json` 與 `verum check`（以及用於目錄／內建項自我檢查的 `verum audit --arch-discharges`），確認零違規。

## 1. 五個頻帶 {#1-the-four-bands}

這 46 個模式劃分為五個頻帶，對應 `verum_kernel::arch_anti_pattern::AntiPatternBand`：

| 頻帶 | 範圍 | 關注範疇 | 頁面 |
|---|---|---|---|
| **權能／組合核心**（`Core`） | AP-001 .. AP-010 | 權能紀律、組合代數、生命週期順序、基礎（foundation）漂移、語域（register）混用、交易／資源跨越邊界、CVE 封閉完整性 | [classical](./classical.md) |
| **邊界／生命週期／權能本體論**（`Base`） | AP-011 .. AP-026 | 階層（stratum）可採納性、邊界不變式、訊息宣告、身分驗證、`@deterministic` 紀律、線性／仿射／相關權能類型、持久化與時限合約、遞移生命週期、宣告與本體漂移、基礎與內容對齊 | [ontology](./articulation.md) |
| **模態時序架構演算**（`Mtac`） | AP-027 .. AP-032 | 時序穩定性、反事實脆弱性、重構伴隨（adjunctions）、泛性質（universal-property）唯一性、演化觸發可滿足性、米田（Yoneda）觀察者函子不變性 | [mtac](./mtac.md) |
| **CVE 表述衛生**（`CveAh`） | AP-033 .. AP-040 | 將 [CVE-architecture](../cve/overview.md) 原語落地實作：引用已撤回資料、缺乏成熟計畫的假說、成熟語料庫中的詮釋、觀察者冒充、無界稽核、隱式基底、過度延伸錨定、無算子與不動點的自指涉 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **證明誠實性與反獎勵駭客**（`ProofHonesty`） | AP-041 .. AP-046 | 將證明誠實性不變式落地實作：空洞合約、靜默的 `admit`/`sorry` 洩漏、裸 `bool` 見證欄位、缺少非空洞見證、未經認證的內建項目或公理、缺少語意負向對照 | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

`Core` 與 `Base` 頻帶涵蓋可從單一 cog 形狀與跨 cog 對等圖（peer graph）判定的靜態架構缺陷。`Mtac` 頻帶涵蓋模態時序層面（非線性時間格、反事實對、重構伴隨、米田觀察者）。`CveAh` 頻帶強制執行 CVE 揭露與表述規則（宣告的 `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`SelfReferenceWitness`，以及 `[I]` / `[H]` / `[✗]` 生命週期衛生）。`ProofHonesty` 頻帶則防範空洞規格、未追蹤的承認（admissions）以及不可證偽的驗證宣稱。

## 2. 目錄一覽 {#2-the-catalog-at-a-glance}

| 代碼 | 名稱 | 頻帶 | 觸發條件 |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | 本體使用了未在作者撰寫的 `requires` 中宣告的權能 |
| AP-002 | CapabilityLeak | core | 線性／仿射權能被傳遞至其宣告作用域之外 |
| AP-003 | DependencyCycle | core | `composes_with` 圖包含循環 |
| AP-004 | TierMixing | core | 第 N 層（tier-N）cog 在沒有橋接器的情況下呼叫不相容的第 M 層（tier-M） |
| AP-005 | FoundationDrift | core | 在沒有橋接器的情況下組合具有不相容基礎（foundations）的 cogs |
| AP-006 | RegisterMixing | core | 證明／解除義務（discharge）引用了被禁止的語域（register） |
| AP-007 | TxStraddling | core | 仿射交易在沒有作用域保護下跨越 `await` 邊界存活 |
| AP-008 | ResourceStraddling | core | 線性資源（檔案控制代碼、資料庫連線）存活超過其作用域 |
| AP-009 | LifecycleRegression | core | 直接引用退化至嚴格較低的生命週期等級 |
| AP-010 | CveIncomplete | core | 嚴格模式或 `Lifecycle.Theorem` cog 缺少某個 CVE 封閉軸 |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog 宣告了 `MsfsStratum.LAbs`（違反 AFN-T α） |
| AP-012 | InvariantViolation | ontology | 未遵守 `preserves` 中宣告的 `BoundaryInvariant` |
| AP-013 | DanglingMessageType | ontology | 跨模組訊息型別未在 `messages_in` / `messages_out` 中宣告 |
| AP-014 | UnauthenticatedCrossing | ontology | 網路邊界缺少 `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | `@deterministic` 函式呼叫了非確定性原語 |
| AP-016 | CapabilityDuplication | ontology | 線性（`@quantity(1)`）權能被消耗超過一次 |
| AP-017 | OrphanCapability | ontology | 在 `requires` 中宣告了相關（relevant）權能但從未行使 |
| AP-018 | MissingHandoff | ontology | `composes_with` 中的對等端需要一個未列於 `exposes` 中的權能 |
| AP-019 | FoundationDowngrade | ontology | 在沒有橋接器的情況下將強基礎降級為較弱的基礎 |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` 在超過其宣告的 TTL 後仍被使用 |
| AP-021 | PersistenceMismatch | ontology | 為非持久性操作宣告了 `Capability.Persist` |
| AP-022 | CapabilityLaundering | ontology | 多跳（multi-hop）權限提升鏈（`chain_length >= 2`） |
| AP-023 | FoundationForgery | ontology | 宣告的基礎與所引用的 `@framework` 語料庫互相矛盾 |
| AP-024 | TransitiveLifecycleRegression | ontology | 多跳遞移引用觸及較低的生命週期等級 |
| AP-025 | DeclarationDrift | ontology | 宣告的 `@arch_module` 形狀偏離推論出的形狀（或 `consumes` 格式錯誤） |
| AP-026 | FoundationContentMismatch | ontology | 程式碼本體在沒有橋接器的情況下使用了來自外部基礎的建構子 |
| AP-027 | TemporalInconsistency | mtac | 基礎在各個取樣時間點之間發生漂移 |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` 省略了 `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | 宣告了重構卻缺少其逆伴隨（inverse adjoint）對應項 |
| AP-030 | UniversalPropertyViolation | mtac | 宣稱泛性質唯一性卻無 `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | 宣告的 `ArchEvolution` 具有空的或 `"never"` 的觸發條件 |
| AP-032 | YonedaInequivalentRefactor | mtac | 重構改變了標準觀察者投影或省略了標準觀察者 |
| AP-033 | RetractedCitationUse | cve-ah | 作用中的 cog 引用了 `[✗]` `Lifecycle.Retracted` 產物 |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` `Lifecycle.Hypothesis` cog 缺少 `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` 出現在嚴格模式或成熟語料庫中 |
| AP-036 | ObserverImpersonation | cve-ah | 觀察者角色與編年史散文中的斷言語域不符 |
| AP-037 | BoundlessAudit | cve-ah | 嚴格模式 cog 缺少宣告的 `Purpose` 終止準則 |
| AP-038 | ImplicitSubstrate | cve-ah | 嚴格 `[T]` `Lifecycle.Theorem` cog 缺少宣告的 `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | 位於非 CHL 基礎下的 `[T]` cog 缺少宣告的 `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 自指涉的 `Shape` 缺少宣告的 `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | 合約、定理或公理呈現空洞（`ensures true`）、複述假設（`requires == ensures`），或具有不可滿足的前提 |
| AP-042 | SilentAdmitLeak | proof-honesty | 證明目標透過 `admit` / `sorry` 結束，卻未記錄證明的不完整性 |
| AP-043 | BareBoolWitnessField | proof-honesty | 使用裸 `Bool` 見證欄位取代經證明核心檢查的證明項 |
| AP-044 | MissingNonVacuityWitness | proof-honesty | 規格或驗證閘門缺少非空洞（non-vacuity）可滿足性見證 |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | 未經認證的內建項目、內建函式或公理在未經核心重播下被宣稱為證明權威 |
| AP-046 | MissingNegativeControl | proof-honesty | 驗證宣稱或測試套件缺少證明可證偽性的語意負向對照 |

## 證明誠實性與反獎勵駭客頻帶（AP-041 .. AP-046） {#proof-honesty-band-ap-041--ap-046}

模式 `AP-041` .. `AP-046` 跨規格、證明項與驗證閘門強制執行機器驗證的誠實性。這六項皆在 `arch-check` / `ats_v_phase` 分析期間以 `Error` 嚴重度觸發（亦見[證明誠實性稽核](../../verification/proof-honesty.md)）。

### AP-041 — VacuousContract {#ap-041}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.vacuous_contracts.is_empty()`。標記其後置條件為平凡真（`ensures true`、`x == x`、`x - x == 0`）、重複自身前置條件（`requires == ensures`），或假設了不可滿足之前置條件（`requires false`、`P && !P`）的合約、定理或公理。

**補救方式。** 以連結輸入、前置狀態與輸出的實質規格取代空洞子句，並驗證前置條件的可滿足性。

### AP-042 — SilentAdmitLeak {#ap-042}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.silent_admit_leaks.is_empty()`。標記透過 `admit` 或 `sorry` 解除證明義務、卻未在驗證結果或稽核介面中記錄證明不完整性的情況。

**補救方式。** 在不使用 `admit`/`sorry` 的情況下完成證明本體，或確保評估器以 `allow_admits = false` 執行並明確記錄未完成的目標。

### AP-043 — BareBoolWitnessField {#ap-043}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.bare_bool_witness_fields.is_empty()`。標記攜帶未經檢查之 `Bool` 旗標（例如 `has_universal_property: Bool`）來取代核心已驗證證明項的證明或範疇見證結構。

**補救方式。** 以具型別、可供證明核心檢查的證明項取代裸布林見證欄位，或明確將模組分類為 `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`。

### AP-044 — MissingNonVacuityWitness {#ap-044}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`。標記缺乏非空洞見證（用以證明其前提可共同滿足）的規格、前置條件或驗證閘門。

**補救方式。** 提供具體模型或可滿足性見證，展示所述前置條件至少允許一個有效實例（inhabitant）。

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`。標記在未經與陳述綁定的核心驗證或重播下，即被依賴作為證明權威的內建項目、核心內建函式（intrinsics）或框架公理。

**補救方式。** 透過 `verum_kernel::verify_full` 重播證明項，或將該相依性明確記錄為未驗證引用，而非 `verum_kernel::intrinsic_dispatch::Evidence::Computed`。

### AP-046 — MissingNegativeControl {#ap-046}

**嚴重度：** error · **階段：** arch-check · **頻帶：** proof-honesty

**謂詞。** `DiagnosticContext.missing_negative_controls.is_empty()`。標記缺少語意負向對照（用以證明系統會拒絕無效或空洞輸入）的驗證宣稱、反模式檢查器或測試套件。

**補救方式。** 將正向對照與一個具證偽能力的反例測試配對，斷言檢查器會拒絕無效或空洞的輸入。

## 3. 反模式的解剖結構 {#3-the-anatomy-of-an-anti-pattern}

目錄中的每一筆條目皆具有相同結構。每一個模式都是精化層級的謂詞，而每一個診斷都是結構化的反例。

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

有三項性質扮演承重（load-bearing）角色：

1. **RFC 代碼是穩定的。** `ATS-V-AP-001` 永遠識別 `CapabilityEscalation`。取用稽核報告的工具程式可將該代碼作為永久識別碼使用。
2. **謂詞是公開發布的。** `check_all_anti_patterns` 所呼叫的每一項檢查，皆對應至 `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` 中的已註冊條目。
3. **每個模式皆具有可執行的探針（probe）。** `verum_kernel::arch_probe` 將每個代碼與違規反例（正向對照）及乾淨的預設基準（負向對照）配對，防止檢查器被靜默移除或無差別觸發。

## 4. 嚴重度等級 {#4-severity-levels}

`Severity` 定義三個診斷等級：

- **Error** — 以編譯器／稽核錯誤回報的硬性違規。
- **Warning** — 由編譯器與 `verum audit` 呈現的非阻斷性診斷。用於軟性模式升級（當 `strict: false` 時的 `AP-001`、`AP-034`、`AP-039`、`AP-040`）以及建議性檢查（`AP-017`、`AP-021`、`AP-025`、`AP-028`、`AP-029`、`AP-031`）。
- **Hint** — 定義於 `Severity` 中，用於低優先權建議（`Error | Warning | Hint`）。

嚴重度的選擇在 `verum_kernel::arch_anti_pattern` 的各個 `check_*` 函式中編碼。當設定 `@arch_module(strict: true)` 時，有四項檢查（`AP-001`、`AP-034`、`AP-039`、`AP-040`）會從 `Warning` 升級為 `Error`。`AP-010`（`CveIncomplete`）另透過 `verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()` 被歸類為未履行的義務：一般編譯會以相同的穩定代碼將其呈現為警告，使尚欠的證明債務不會連鎖影響相依模組；而 `verum arch check --strict` 與 `verum audit` 則將其視為導致失敗的錯誤。

## 5. 階段 {#5-phases}

模式會跨三個架構檢查階段觸發：

- **arch-check** — 在 `phase_ats_v`（`verum_compiler::pipeline::ats_v_phase`，於每個模組透過 `on_module_parsed` 解析完成後、程式碼生成／執行前呼叫）期間逐個 cog 執行。核心權能／CVE 檢查、本體論檢查、局部 CVE-AH 檢查與證明誠實性檢查皆在此階段觸發。
- **post-arch** — 遍歷跨 cog 對等註冊表與遞移相依圖（`AP-003`、`AP-005`、`AP-009`、`AP-012`、`AP-018`、`AP-019`、`AP-022`、`AP-023`、`AP-024`、`AP-033`、`AP-036`）。
- **bundle** — 於稽核時期執行，當 `verum audit --bundle` 運用專案層級的模態時序輸入時觸發（透過 `verum_kernel::arch_anti_pattern::DiagnosticContext` 欄位 `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property`、`declared_evolutions` 與 `yoneda_observer_diff` 觸發 `AP-027` .. `AP-032`）。

## 6. 明確橋接與見證（無靜默抑制） {#6-suppressions-and-exceptions}

ATS-V 沒有全域抑制旗標，也沒有 `@allow(...)` 逃生艙口；架構缺陷在編譯器與稽核輸出中始終保持可觀察狀態。當某項跨越或結構模式屬於刻意設計時，作者應宣告對應的具型別橋接器或見證，而非將診斷靜音：

- **跨基礎組合**（`AP-005`、`AP-019`、`AP-023`、`AP-026`）——透過 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 宣告橋接器。
- **跨層呼叫**（`AP-004`）——宣告 `@bridge_tier(from: Tier.X, to: Tier.Y)`，或在 `at_tier: Tier.MultiTier([...])` 中列出允許的層級。
- **刻意的自指涉**（`AP-040`）——在 `@arch_module(declarations: ShapeDeclarations { ... })` 中提供 `SelfReferenceWitness`。
- **漸進式導入** — 在讓 cog 達到合規的過程中省略 `strict: true`，使嚴格升級檢查（`AP-001`、`AP-034`、`AP-039`、`AP-040`）發出警告而非錯誤。

## 7. 目錄成長 {#7-catalog-growth}

目錄為僅可附加（append-only）：

- 新模式會附加於下一個未使用的 RFC 代碼（`ATS-V-AP-NNN`）。
- 既有代碼絕不會被重複使用；移除或棄用某個模式需要至少兩個次要版本的棄用週期。
- 新增代碼時，必須在同一筆變更中同步更新 `verum_kernel::arch_anti_pattern::AntiPatternCode`、其 `check_*` 函式、它在 `verum_kernel::arch_probe` 中的探針、`core/architecture/anti_patterns.vr`，以及跨側對齊測試 `crates/verum_kernel/tests/k_arch_v_alignment.rs`。

## 8. 稽核閘門 {#8-the-audit-gate}

`verum audit --arch-discharges` 會分派 ATS-V 核心解除內建函式、列舉 `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`，並寫出 `target/audit-reports/arch-discharges.json`：

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

傳入 `--format json` 可將 JSON 報告直接印出至標準輸出（stdout）。若列出的任何核心內建函式分派失敗，該指令會以非零狀態碼結束。

## 9. 預設嚴重度一覽 {#9-default-severity-at-a-glance}

在 `strict: true` 模式下，`crates/verum_kernel/src/arch_anti_pattern.rs` 中的 46 個 `check_*` 函式分布如下：

| 嚴重度 | 數量 | 模式 |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010`（core）、`AP-011`..`AP-016`、`AP-018`..`AP-020`、`AP-022`..`AP-024`、`AP-026`（ontology）、`AP-027`、`AP-030`、`AP-032`（mtac）、`AP-033`..`AP-040`（cve-ah）、`AP-041`..`AP-046`（proof-honesty） |
| Warning | 6 | `AP-017`（`OrphanCapability`）、`AP-021`（`PersistenceMismatch`）、`AP-025`（`DeclarationDrift`，但 AT-5 格式錯誤的 `consumes` 會發出 `Error`）、`AP-028`（`CounterfactualBrittleness`）、`AP-029`（`MissedAdjoint`）、`AP-031`（`PhantomEvolution`） |
| Hint | 0 | `Severity.Hint` 定義於列舉中；46 項預設檢查皆不發出 `Hint` |

當 `strict: false` 時，四項嚴格模式錯誤（`AP-001`、`AP-034`、`AP-039`、`AP-040`）會柔化為 `Warning`，而 `AP-010`（`CveIncomplete`）僅於 `lifecycle` 為 `Lifecycle.Theorem(...)` 時觸發（透過 AT-2 封閉檢查）。

## 10. Verum 端介面 {#10-verum-side-surface}

46 模式目錄在 Verum 端公開為 `core.architecture.anti_patterns` 中的一級和型別（sum type）：

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 more variants
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // all 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum cogs 可疊代 `anti_pattern_full_roster()` 以建構執行期遍歷。名冊大小由 `crates/verum_kernel/tests/k_arch_v_alignment.rs`（`pin_anti_pattern_code_count_canonical`）以及 `verum_kernel::arch_probe` 中的可執行探針釘選（`every_roster_code_has_a_probe` 會拒絕任何無法證偽的名冊條目）。

伴隨型別如下：

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` 攜帶雙受眾負載——同時包含人類可讀的說明與機器可讀的 RFC 代碼——並由 ATS-V 階段呈現為結構化的編譯器診斷。

## 11. 實作狀態 {#11-implementation-status}

標準 46 模式名冊中的每一個代碼，在 `crates/verum_kernel/src/arch_anti_pattern.rs` 中皆有對應的 `pub fn check_*` 實作：

| AP 代碼 | 檢查函式 | 頻帶 |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

每項檢查皆回傳 `Option<AntiPatternViolation>`——`None` 表示謂詞成立（無違規），而 `Some(v)` 則攜帶結構化診斷。`check_all_anti_patterns` 會執行全部 46 個檢查器加上四項對抗性封閉檢查，並聚合所有違規結果。對齊測試 `crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function` 會驗證 `AntiPatternCode` 中的每一個變體皆具有對應的 `pub fn check_*` 實作。

## 12. 模式如何解除 {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 引用會呼叫 `verum_kernel::arch_probe` 中對應於該模式的探針。核心會針對執行中的驅動程式 `check_all_anti_patterns`，搭配兩項對照來執行該模式的標準反例：

- 違規反例必須以該模式的代碼回報，使遭刪除、未接線或空洞的檢查失敗（`CheckerSilent`）；
- 乾淨的基準（`verum_kernel::arch::Shape::default_for_unannotated()` 搭配空的 `verum_kernel::arch_anti_pattern::DiagnosticContext`）必須保持靜默，使無差別觸發的檢查失敗（`CheckerIndiscriminate`）。

因此，所有 46 個模式皆為可獨立證偽的診斷探針。該裁決區分了*計算所得的*診斷檢查與形式化證明重播——關於證據種類的記錄與稽核方式，請參閱[證明誠實性](/zh-tw/docs/verification/proof-honesty#evidence-not-just-a-count)。

### 對抗性封閉公理 {#adversarial-closure-axioms}

除了 46 個宣告式模式之外，`core.architecture.anti_patterns` 還宣告了核心解除公理，用於封閉針對宣告式介面已知的攻擊向量：

- `kernel_arch_capability_ontology_check`（AT-1）——針對 `Capability.CustomCapability(Text)`（`core/architecture/types.vr`）進行註冊表驗證。
- `kernel_arch_theorem_cve_required`（AT-2）——不論 `strict` 設定為何，`Lifecycle.Theorem(...)` 皆要求完整的 CVE 封閉。
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3）——米田等價裁決必須涵蓋全部五個標準觀察者。
- `kernel_arch_consumes_format_check`（AT-5）——`consumes` 條目必須符合 `<resource>/<positive_int> <unit>`。

CVE 表述衛生頻帶（`AP-033` .. `AP-040`）公開了個別的解除端點：`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check` 與 `kernel_arch_self_reference_check`。

攻擊向量分析請參閱[對抗性威脅建模](../red-team.md)。

## 13. 交叉參考 {#13-cross-references}

- [權能／組合核心（AP-001 .. AP-010）](./classical.md)
- [邊界／生命週期／權能本體論＋CVE 表述衛生（AP-011 .. AP-026 + AP-033 .. AP-040）](./articulation.md)
- [模態時序反模式（AP-027 .. AP-032）](./mtac.md)
- [完整模式索引（AP-001 .. AP-046）](./coherence.md)
- [證明誠實性稽核](../../verification/proof-honesty.md)——語法證明本體稽核與證據分類。
- [稽核協定](../audit-protocol.md)——執行各閘門。
- [對抗性威脅建模](../red-team.md)——攻擊向量及其封閉公理。
- [可操作化介面](../operationalisation.md)——純資料輔助函式目錄，包含反模式可列舉介面。
- [跨側釘選測試](../cross-side-pin.md)——釘選 46 模式名冊的核心 ↔ Verum 對齊紀律。
- [三個正交軸](../orthogonality.md)——為何 `AP-001` 捕捉的缺陷類別不同於計算屬性系統。
