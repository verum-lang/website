---
sidebar_position: 91
title: "對抗性威脅建模——已封閉的攻擊向量"
description: "針對 ATS-V 架構型別系統的十個明確攻擊向量（5 個表面層 + 5 個 CVE-AH 區段）、將其封鎖的封閉公理，以及清單背後的對抗性威脅建模紀律。"
slug: "/zh-tw/docs/architecture-types/red-team"
locale: "zh-tw"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# 對抗性威脅建模——已封閉的攻擊向量 {#adversarial-threat-modelling-closed-attack-vectors}

一個僅能捕捉誠實錯誤的型別系統是必要但不充分的。撰寫 `@arch_module(...)` 宣告的對抗者會試探各種邊界：哪些檢查僅靠表面即可判定、哪些仰賴可信核心狀態，以及哪些會被靜默略過。本頁記錄針對 ATS-V 的十個規範性攻擊向量——五個針對規範表面層（AT-1..AT-5）與五個針對 [CVE 架構](./cve/overview.md)承載概念（AT-6..AT-10）——以及將其封鎖的封閉公理與用來列舉新向量的威脅建模紀律。

## 攻擊向量 AT-1 —— 權能本體偽造 {#attack-vector-at-1-capability-ontology-forgery}

**情境設定。** 一個惡意 cog 宣告了未經註冊的自訂權能：

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

在 `core.architecture.types` 中，自訂權能使用 `Capability.CustomCapability(Text)`，在可信核心側鏡像為帶有 `CapabilitySchema` 記錄（`description`、`transfers_privilege`、`subsumed_by`）的 `verum_kernel::arch::Capability::Custom { tag, schema }`。在剖析期間，`@arch_module(...)` 會將 `Capability.Custom("admin")`（以及任何未識別的權能運算式）剖析為帶有保守結構描述預設值（`transfers_privilege: false`）的 `verum_kernel::arch::Capability::Custom`。

**未封閉時為何有效。** 當來源提供自訂標籤時，可信核心剖析器會以保守預設值填入結構描述，但它並未針對註冊表驗證 `tag`。由於組合檢查 `B.requires ⊆ A.exposes` 是依標籤名稱比對自訂權能，下游要求相同未註冊 `"admin"` 標籤的 cog 將能毫無阻礙地完成組合，讓任意自訂權能名稱繞過本體審查。

**封閉措施。** `core.architecture.anti_patterns` 中的公理 `kernel_arch_capability_ontology_check`（由 `verum_kernel::arch_anti_pattern` 中的 `check_capability_ontology_v` 實作）要求每一個自訂權能標籤皆必須出現於 `core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`（或所提供的語料庫擴充註冊表）之中。未註冊的標籤在 ATS-V 階段無論 `strict` 為何，都會呈現為 `AP-001 CapabilityEscalation`（`ATS-V-AP-001`、`Severity.Error`）。

## 攻擊向量 AT-2 —— 缺少 CVE 的 Theorem {#attack-vector-at-2-theorem-without-cve}

**情境設定。** 一個 cog 宣告如下：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // 寬鬆模式
    // 省略 cve_closure_C、cve_closure_V_strategy、cve_closure_E
)
module honest_looking.cog;
```

`[T]` Theorem 狀態向每一位審查者與每一個引用此 cog 的其他 cog 傳達了「已完全證明、具承載力」的訊號（`AP-009` 將 `Theorem` 視為最高等級，這代表低等級的 cog 可以安全地相依於它）。

**未封閉時為何有效。** 基礎的 `AP-010 CveIncomplete` 檢查僅在 `strict: true` 時發出硬性錯誤。在寬鬆模式下，缺少 CVE 軸否則只會保留為警告並讓建置通過。忽略寬鬆模式警告的審查者會看到一筆綠燈建置，其中帶有一個三個 CVE 軸——建構性見證、可驗證策略與可執行產物——皆缺席的 `[T]` 宣稱。

**封閉措施。** 公理 `kernel_arch_theorem_cve_required`（由 `check_theorem_cve_required_v` 實作）針對任何缺少完整 CVE 封閉三元組（`closure_degree < 3`）的 `Lifecycle.Theorem(...)` 宣告，無論 `strict` 旗標為何，皆將 `AP-010 CveIncomplete` 提升至 `Severity.Error`。語意約束——`Theorem` 隱含完整的 CVE+ 封閉——凌駕於嚴格性切換旗標之上。

## 攻擊向量 AT-3 —— Yoneda 等價性偽造 {#attack-vector-at-3-yoneda-equivalence-forgery}

**情境設定。** 一個 cog 提交一份 Yoneda 裁決（verdict），僅憑單一精心挑選的一致性結果即宣稱兩個形狀等價：

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

`Auditor` 觀察者會投影完整形狀，因此其一致性在結構上很強——然而經過挑選的單一觀察者清單依然省略了來自其他觀察者（`EndUser`、`PeerCog`、`Stakeholder`、`Adversary`）的獨立檢查。

**未封閉時為何有效。** `YonedaVerdict` 記錄允許任意長度的 `ObserverAgreement` 項目清單。空清單會產生 `equivalent: false`（由 `yoneda_verdict_equivalent_predicate` 強制執行），但帶有 `equivalent: true` 的單元素清單在結構上仍然型別正確。

**封閉措施。** 公理 `kernel_arch_yoneda_canonical_roster_complete`（由 `check_yoneda_canonical_roster_complete_v` 實作）要求每一項宣稱等價的裁決都必須涵蓋完整的規範五觀察者名單（`end_user`、`peer_cog`、`stakeholder`、`auditor`、`adversary`）。不完整的名單會呈現為 `AP-032 YonedaInequivalentRefactor`（`ATS-V-AP-032`、`Severity.Error`）。這與 `core.architecture.mtac` 中的 `observer_full_canonical_roster()` 相輔相成。

## 攻擊向量 AT-4 —— 組合路徑遍歷 {#attack-vector-at-4-composition-path-traversal}

**情境設定。** 一個 cog 宣告如下：

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` 欄位在形狀記錄中的型別為 `List<Text>`，未設路徑語法限制。對抗者提供類似路徑遍歷（path-traversal）的字串，試探解析過程是否會逸出預期的模組階層。

**未封閉時為何可能有效。** ATS-V 本身將 `composes_with` 視為不透明的模組名稱，並針對已解析的形狀檢查組合性。路徑解析發生在模組載入器之中，位於架構型別邊界之外。

**封閉狀態。** 超出 ATS-V 本身的範疇。模組解析與路徑遍歷強化屬於模組載入器（`verum_modules`）的職責。ATS-V 階段僅將 `composes_with` 中的每一項視為待查詢的名稱；將查詢限制在模組圖內則是載入器的責任。此處予以記錄以確保威脅模型的完整性。

## 攻擊向量 AT-5 —— `consumes` 欄位注入 {#attack-vector-at-5-consumes-field-injection}

**情境設定。** 一個 cog 宣告如下：

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` 欄位承載資源消耗項目。下游的燃料（gas）計費與稽核取用端預期的是結構化的 `<resource>/<N> <unit>` 項目，而非任意字串。

**未封閉時為何有效。** 若未對 `List<Text>` 項目強制執行格式檢查，`arch_parse` 會接受任何字串常值並將其傳遞至下游。

**封閉措施。** 公理 `kernel_arch_consumes_format_check`（由 `check_consumes_format_v` 實作）要求每一項目皆必須符合 `<resource_kind>/<positive_integer> <unit>`，其中 `<positive_integer>` 為不含前導零的嚴格正十進位整數，且 `<unit>` 屬於封閉集合 `{bytes, ops, ms, ns}`。違反格式將在任何下游取用端處理該值之前，於 ATS-V 階段呈現為 `AP-025 DeclarationDrift`（`ATS-V-AP-025`、`Severity.Error`）。

## 攻擊向量 AT-6 —— 已撤回引用的洗白 {#attack-vector-at-6-retracted-citation-laundering}

**情境設定。** 一個惡意 cog 引用了 `[✗] Retracted` 程式庫程式碼：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // 宣告為 Retracted
)
module evil.payment;
```

依據 CVE，引用方 cog 為 `[T]` Theorem，而被引用的 cog 則為帶有已記錄撤回原因的 `[✗]` Retracted。

**未封閉時為何有效。** `AP-009 LifecycleRegression` 通常會在等級退化時觸發（`[✗]` 的等級為 0），這可能會誘導作者將引用方 cog 降級至較低的生命週期等級（例如 `[H]`）來消弭等級落差，而非移除對已撤回模組的相依性。

**封閉措施。** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)（核心履行公理 `kernel_arch_retracted_citation_check`，由 `check_retracted_citation_use` 實作）會檢查 `cited_lifecycles`，每當任何非撤回狀態的 cog 引用了 `Lifecycle.Retracted(...)` cog 時，無論引用方 cog 自身的等級為何，皆以 `Severity.Error` 拒絕。診斷訊息會點名被引用的已撤回 cog，並指示移除或遷移至其所宣告的替代方案（僅有另一個 `Lifecycle.Retracted(...)` cog 才可連結至已撤回的編年記錄項目）。

## 攻擊向量 AT-7 —— 將 Hypothesis 作為靜默的 CVE 違反者 {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**情境設定。** 一個研究用 cog 在沒有成熟度計畫的情況下宣告 `[H]`：

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // 無 @plan(...) 屬性
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

下游 cog 引用了 `my_app.experimental.zk_proof`。`AP-009 LifecycleRegression` 會拒絕 `[T]` 引用 `[H]`，但作者仍可在未曾提供邁向可驗證產物之成熟路徑的情況下，將 `[H]` 傳播至下游模組。

**未封閉時為何有效。** 依據 [CVE 七符號分類法](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` Hypothesis 承載了通往明確成熟度路徑的**結構性承諾**。在沒有 `@plan(...)` 的情況下，該 cog 在運作上實際是 `[I]` Interpretation（CVE 違反者），但在語法上卻偽裝成 `[H]`。

**封閉措施。** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)（核心履行公理 `kernel_arch_hypothesis_plan_check`，由 `check_hypothesis_without_maturation_plan` 實作）會針對 `DiagnosticContext.has_plan_attribute` 檢查每一個 `Lifecycle.Hypothesis(...)` cog，於 `strict: true` 時發出 `Severity.Error`、於 `strict: false` 時發出 `Severity.Warning`，要求明確附上 `@plan(...)` 屬性或明確降級為 `Lifecycle.Interpretation("...")`。

## 攻擊向量 AT-8 —— 稽核無限打磨 {#attack-vector-at-8-audit-infinite-polish}

**情境設定。** 一個 cog 宣告 `strict: true` 以叫用嚴格稽核閘門，卻未宣告 `Purpose`：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations 省略 (Maybe.None)
)
module my_app.scratch;
```

在沒有宣告終止準則的情況下，接連進行的稽核回合沒有判斷該 cog 何時準備就緒可以結束的有界目標。

**未封閉時為何有效。** 依據在[稽核協定 §0](./audit-protocol.md#purpose-termination) 中落實的 [CVE 稽核終止紀律](./cve/overview.md#purpose-disclosure)，未宣告 `Purpose` 的稽核缺乏停機準則，將會退化為漫無止境的批評。

**封閉措施。** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)（核心履行公理 `kernel_arch_boundless_audit_check`，由 `check_boundless_audit` 實作）在嚴格模式下會對任何 `declarations` 或 `declarations.purpose` 為 `Maybe.None` 的 `ModuleShape`（可信核心 `Shape`）發出 `Severity.Error`。修正方式要求宣告 `Purpose { role, k_min, v_min, e_min }`，使稽核在達到所設定的 K/V/E 門檻時即行終止。

## 攻擊向量 AT-9 —— 通用基底偽裝 {#attack-vector-at-9-universal-substrate-disguise}

**情境設定。** 一個 cog 在嚴格模式下宣稱架構定律地位，卻未揭露其運作所在的認知基底（cognitive substrate）：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate 省略
)
module my_app.universal_law;
```

若無明確的基底揭露，嚴格的 `[T]` 宣稱會將自身呈現為普遍適用於各種領域——包含 CVE 的分析分解模式（analytic-decompositional mode）原本不適用的領域。

**未封閉時為何有效。** 依據 [CVE 認知基底揭露](./cve/overview.md#substrate-disclosure)，省略 `substrate` 會隱藏該宣稱受評估時的運作模式，導致跨語域的誤用。

**封閉措施。** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（核心履行公理 `kernel_arch_implicit_substrate_check`，由 `check_implicit_substrate` 實作）會對每一個 `declarations.substrate` 為 `Maybe.None` 的嚴格模式 `Lifecycle.Theorem(...)` cog 發出 `Severity.Error`。明確宣告 `CognitiveSubstrate` 能將該宣稱約束至其陳述的運作模式。

## 攻擊向量 AT-10 —— 錨定過度延伸 {#attack-vector-at-10-anchoring-overextension}

**情境設定。** 一個 cog 將非 CHL 領域（例如制度治理程序）在一個自訂、非 CHL 基礎下形式化為 `[T]` Theorem，卻未宣告其平行的 `FormalAnchoring`：

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // 未宣告 FormalAnchoring
    s
}
```

六個內建的 CHL 基礎（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）棲息於 Curry-Howard-Lawvere 錨定（邏輯 ↔ 型別 ↔ 範疇）。錨定於 CHL 之外的領域——例如 `InstitutionalDesign`、`ControlTheory`、`AutomataTheory` 或 `DistributedProtocols`——具有截然不同的形式錨定邊界。

**未封閉時為何有效。** 依據 [CVE 形式錨定邊界](./cve/overview.md#anchoring-disclosure)，方法論式 CVE 適用於領域建立形式錨定之前，而錨定形式 CVE 則適用於建立之後。若無明確的 `FormalAnchoring`，自訂的非 CHL `[T]` 產物便會在未指明其錨定傳統的情況下，靜默地宣稱錨定形式語意。

**封閉措施。** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)（核心履行公理 `kernel_arch_anchoring_overextension_check`，由 `check_anchoring_overextension` 實作）會在 `declarations.anchoring` 為 `Maybe.None` 時，對任何基礎位於六個內建 CHL 變體（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）之外的 `Lifecycle.Theorem(...)` 形狀——亦即 `Foundation.CustomFoundation(...)`——觸發警告或錯誤（`strict: true` 時為 `Severity.Error`，`strict: false` 時為 `Severity.Warning`）。請注意，`verum_kernel::arch_parse::parse_foundation` 目前在 `@arch_module(...)` 上僅剖析六個內建 CHL 變體；每當 `verum_kernel::arch::Foundation::Custom` 形狀進入核心反模式檢查時，`AP-039` 皆會強制執行此邊界。

## 如何新增向量 {#how-new-vectors-get-added}

`core.architecture.anti_patterns` 中的規範清單涵蓋 46 種反模式（`AP-001..AP-046`），包含自我指涉封閉（`AP-040 SelfReferenceWithoutOperator`）與證明誠實性區段（`AP-041..AP-046`）。當滿足以下條件時，新的威脅向量即會加入清單：

1. 審查者或研究人員展示出一條目前檢查尚未涵蓋的偽造、繞過或權限提升路徑。
2. 迴歸測試證明該路徑在未修補的建置上會失守。
3. 在 `core.architecture.anti_patterns` 中新增帶有穩定名稱（`kernel_arch_*_check`）的封閉公理，並在向量代碼（`AT-N`）下建立交叉參考。
4. 可信核心在 `verum_kernel::arch_anti_pattern` 中實作該檢查，並註冊內建函式分派橋接。
5. 跨側釘選測試（`crates/verum_kernel/tests/k_arch_v_alignment.rs`）擴充以涵蓋新的公理與反模式代碼。

## 交叉參考 {#cross-reference}

- [反模式清單總覽](./anti-patterns/overview.md)
- [可操作化介面](./operationalisation.md)
- [權能本體](./primitives/capability.md)
