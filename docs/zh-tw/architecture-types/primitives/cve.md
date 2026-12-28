---
sidebar_position: 9
title: "CVE — Constructive / Verifiable / Executable 原語"
description: "ATS-V 的 CVE 面向：具備 K/V/E 門檻的 Purpose 宣告、ShapeDeclarations 載體、CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 分類器，以及帶有 FixpointClass 的 SelfReferenceWitness。cog 在 declarations: ShapeDeclarations { ... } 底下所能填入的每一個值。"
slug: "/zh-tw/docs/architecture-types/primitives/cve"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Constructive / Verifiable / Executable 原語 {#cve-constructive-verifiable-executable-primitives}

ATS-V 的八個 per-cog 原語（[Capability](./capability.md) … [Shape](./shape.md)）描述**一個 cog 做什麼**。本頁所描述的 **CVE 原語**則說明**該 cog 如何佐證其履行情況（discharge）** — 它主張什麼在建構上是*存在*的、什麼在驗證上是*已檢查*的，以及什麼在執行上是*就緒*的。

CVE 機制將架構意圖轉化為可稽核的義務。當一個 cog 宣告 `lifecycle: Lifecycle.Theorem("v1.0")` 時，它正在提出一項聲明；其 `CveClosure` 加上 `ShapeDeclarations` 記錄了履行引用（discharge citations）以及界定該聲明稽核範圍的 K / V / E 門檻。

本頁是 CVE 的**原語進入點** — 涵蓋 `core.architecture.types`（在 `verum_kernel::arch` 中鏡像對應）中的每一個變體、每一個智慧建構子（smart constructor），以及每一個門檻階梯。關於概念架構（七符號 Lifecycle 分類體系、七層稽核協定與三軸 CVE 閉包），請參閱 [`cve/`](../cve/overview.md) 子目錄。

## 1. 載體 — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

每個 `@arch_module(...)` 宣告都可包含頂層的 `declarations: ShapeDeclarations { ... }` 欄位。載體記錄如下：

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

五個欄位皆為 `Maybe<...>` — 在軟性模式（soft mode）下，每項 CVE 宣告皆為**選填**（`shape_declarations_empty()` 會以 `Maybe.None` 填入所有欄位）。處於早期 Lifecycle 階段（`Hypothesis`、`Postulate`）的 cog 可以省略 `declarations`；但在 `strict: true` 模式下，省略 `purpose` 會觸發 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)，而對於嚴格的 `[T]` `Theorem` cog，省略 `substrate` 則會觸發 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。

五個欄位對應五個不同的關注面向：

| 欄位 | 它所回答的問題 |
|---|---|
| `purpose`        | 這個 cog 的角色是什麼，以及終止其稽核的最低 K/V/E 門檻為何？ |
| `substrate`      | 該 cog 採用哪一種認知闡述模式 — 分析分解式（analytic-decompositional）、整體關聯式（holistic-relational）、行動中心式（action-centric）或傳統傳承式（tradition-transmitting）？ |
| `anchoring`      | 哪一種形式傳統支撐此三軸閉包 — Curry-Howard-Lawvere、自動機理論、控制理論、分散式協定、功能系統或制度設計？ |
| `e_sense`        | 適用哪一種「可執行（executable）」的意義 — 結構就緒（CVE-E 的標準意義）、當前執行，或事後編年史？ |
| `self_reference` | 若該 cog 呈現自我參考（self-referential）的形狀，是由哪一個算子 `T_X`、不動點 `Fix(T_X)` 與不動點定理（`Banach` / `Tarski` / `Adamek` / `Custom`）來履行它？ |

## 2. `Purpose` — 角色 + K/V/E 門檻 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` 是 cog 的**稽核終止契約（audit-termination contract）**。`role` 欄位是該 cog 角色的簡潔人類可讀標籤，而三個門檻欄位則陳述足以結束該角色稽核的最低 K / V / E 等級。在軟性模式下若省略，系統由 `purpose_default()` 提供 `role: "unspecified"` 與門檻 `(FullWitness, TypecheckPlusTests, StructurallyReady)`。

### 2.1 K 軸 — Constructive（可建構性） {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

判讀：就其角色而言，該製品必須具備何種程度的*建構性存在*？

| K 門檻 | 判讀 | 典型用途 |
|---|---|---|
| `FullWitness`            | 一個明確、可計算、無缺口的一級建構見證（first-class constructive witness）。 | 具形式化見證的定理級 cog |
| `TypedSchema`            | 具有帶型別參數的結構綱要（schema）即已足夠（例如受型別約束的泛型介面）。 | 大多數正式環境標準程式庫 cog |
| `ReferenceImplBounded`   | 限定於所聲明領域內的有界參考實作即已足夠。 | 早期階段或限定領域的 cog |

### 2.2 V 軸 — Verifiable（可驗證性） {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

判讀：在 V 軸上須達到哪種驗證門檻才能結束稽核？

| V 門檻 | 判讀 | 典型用途 |
|---|---|---|
| `FullFormalProof`     | 在所選元理論中經核心檢查的機器證明，用以履行該 cog 的聲明。 | 密碼學原語、核心健全性 |
| `TypecheckPlusTests`  | Verum 的型別檢查器加上具有已宣告涵蓋率的具名測試套件。 | 大多數標準程式庫 cog |
| `NamedCertification`  | 通過具名的外部稽核或一致性測試套件（例如 FIPS 或 Common Criteria）。 | 合規等級的原語 |

### 2.3 E 軸 — Executable（可執行性） {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

判讀：該 cog 必須在（標準 `StructuralReadiness` 框架內的）何種可執行性意義下在 E 軸閉合？

| E 門檻 | 判讀 | 典型用途 |
|---|---|---|
| `StructurallyReady`  | 可部署於所宣告類別的任何環境中。 | 可移植的程式庫與正式環境 cog |
| `DeployedInOneEnv`   | 在單一特定目標環境中具備可部署性即已足夠。 | 綁定環境的服務與整合元件 |
| `FunctorialOnly`     | 範疇中的一個函子即已足夠；不需要獨立的執行期部署。 | 純數學或元理論 cog |

### 2.4 組合三個門檻 {#2-4-composing-the-three-thresholds}

三個門檻共同構成一個界定稽核範圍的 **(K, V, E) 三元組**。宣告 `Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }` 的 cog 承諾了最強的可移植履行保證。

常見組合方式：

| cog 類型 | 典型 (K, V, E) |
|---|---|
| 標準程式庫正式環境 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 綁定環境的服務 | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 密碼學原語 | `(FullWitness, FullFormalProof, StructurallyReady)` |
| 純理論 cog       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| 探索性 cog       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — 解釋風格 {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

四種標準基底。CVE 本身運作於 `AnalyticDecompositional` 之下；其他替代基底在各自適當的有效領域中具有同等地位，而自我揭露所使用的基底是 CVE 運作規範的一部分：

| 基底 | 判讀 | 稽核焦點 |
|---|---|---|
| `AnalyticDecompositional` | 將製品分解為各自獨立的 K / V / E 投影，並將其判定結果組裝起來。 | 型別結構、分解紀律（CVE 預設值） |
| `HolisticRelational`      | 將製品評估為關係網路中不可分解的節點。 | 跨 cog 組合、觀察者一致性 |
| `ActionCentric`           | 行動本身即是主要物件（工藝精通度、執行效能）。 | 權能紀律、可觀察的執行期行為 |
| `TraditionTransmitting`   | 透過跨譜系的跨世代複製來維持身分識別。 | 引用紀律、譜系對齊 |

預設輔助函式：

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

在嚴格模式下，未宣告 `substrate` 的 `[T]` `Lifecycle.Theorem` cog 會觸發 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。

## 4. `FormalAnchoring` — 證明論基礎 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

七個變體（六種具名傳統加上一個開放式擴充出口）。每個變體皆指明錨定該 cog 之 K / V / E 閉包的形式化三域對應體系（tri-register）：

| 錨定 | 三域對應體系裝置 |
|---|---|
| `CurryHowardLawvere`   | 邏輯 ↔ 型別 ↔ 範疇 — 數學與軟體工程製品的標準錨定 |
| `AutomataTheory`       | 文法 ↔ 自動機 ↔ 語言 — 形式語言與解析器 |
| `ControlTheory`        | 狀態方程式 ↔ 轉移函式 ↔ 實現（realisations） — 動力系統 |
| `DistributedProtocols` | 規格 ↔ 執行模型 ↔ 可觀察軌跡 — 分散式系統 |
| `FunctionalSystems`    | 傳入綜合 ↔ 行動程式 ↔ 結果接收器 — 行為與認知生理系統 |
| `InstitutionalDesign`  | 規範結構 ↔ 決策程序 ↔ 穩定實踐 — 社會與治理制度 |
| `CustomAnchoring(name)`| 在六種具名傳統之外由使用者註冊的錨定 |

預設值：

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

當 `[T]` `Lifecycle.Theorem` cog 使用六種 CHL 領域設定檔（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）以外的 `Foundation` 卻未宣告 `anchoring` 時，會觸發 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（嚴格模式下為 `Error`，軟性模式下為 `Warning`）。請注意，`@arch_module(declarations: ShapeDeclarations { anchoring: ... })` 會直接透過 serde 名稱解析這六個單元變體。

## 5. `ExecutabilitySense` — 「可執行」的意義 {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

用以消除 CVE-E 軸歧義的三種意義（參見 [CVE 三軸 §3.0](../cve/three-axes.md#three-senses)）：

| 意義 | 判讀 |
|---|---|
| `StructuralReadiness`  | 該製品允許一種可部署於合適環境的工作表示形式。CVE-E 的**唯一標準意義**。 |
| `CurrentExecution`     | 該製品在宣告當下正於正式環境中運行。強於 E，但並不等價於結構上的可重新部署性。 |
| `PostFactumChronicle`  | 過去執行所累積的歷史紀錄（屬於反脆弱編年史的材料，而非 CVE-E 的證據）。 |

輔助函式 `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`（由 `executability_sense_canonical_unique()` 鎖定）僅對 `StructuralReadiness` 回傳 `true`。

## 6. `SelfReferenceWitness` — 不動點履行 {#6-selfreferencewitness-fixed-point-discharge}

當一個 cog 的 `ModuleShape` 呈現自我參考模式時 — 例如其自身的模組路徑出現在 `composes_with` 中，或其自身路徑出現在 `exposes` 或 `requires` 的權能目標中 — 該 cog 必須宣告一個 `SelfReferenceWitness`，指明用以履行該遞迴的算子 `T_X`、不動點 `Fix(T_X)` 與不動點定理類別：

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

三個子分類器編碼了泛性質三元組（universal-property triple）`(category, endomorphism_class, theorem)`：

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` 提供了四個與 `verum_kernel::arch::FixpointClass` 鏡像對應的智慧建構子：

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

在 `@arch_module(declarations: ShapeDeclarations { self_reference: ... })` 內部，`verum_kernel::arch_parse::parse_fixpoint_class` 接受這四個智慧建構子呼叫（例如 `fixpoint_class: fixpoint_class_banach()`）。

### 6.1 三個標準定理 {#6-1-the-three-canonical-theorems}

| 範疇 | 自同態 | 定理 | 智慧建構子 | 使用時機 |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | 度量空間中的壓縮自同態（唯一收斂不動點） |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | 完備格上的單調算子（最小 / 最大不動點） |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | 餘完備範疇上的連續自函子（初始代數不動點） |

對於自訂不動點定理（`fixpoint_class_custom_fixpoint("...")`），請將該引用搭配 `@framework(...)` 使用，使 `verum audit --framework-axioms` 能列舉所引用的依據。（請注意，當 `ctx.self_module_path` 非空時，`check_self_reference_without_operator` 本身僅檢查 `d.self_reference.is_some()` — 它不會檢查算子 cog 的生命週期，也不會自動交叉檢查 `@framework(...)`。）

### 6.2 非自我參考的 cog {#6-2-non-self-referential-cogs}

非自我參考的 cog 保留 `self_reference: Maybe.None`。在 `verum_kernel::arch_anti_pattern` 中，每當 `ctx.self_module_path` 非空且出現在 `composes_with` 或 `exposes` / `requires` 的權能目標中、同時 `self_reference` 為 `Maybe.None` 時，[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) 就會觸發（嚴格模式下為 `Error`，軟性模式下為 `Warning`）。（`ctx.self_module_path` 目前由核心測試與 `arch_probe` 驅動驗證；`phase_ats_v`、`verum arch check` 與 `verum audit --arch-corpus` 尚未填入此欄位。）

## 7. `CveAxisMode` — 單軸存在旗標 {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` 模擬了橫跨 3³ = 27 格組態空間 `CveAxisMode³` 的三種單軸賦值。全函式（total）的 27 分支輔助函式 `seven_configurations_closure_witness(c, v, e) -> Text`（由 `seven_configurations_closure_exhaustive()` 鎖定）會將每一格對應至其標準的生產性 CVE 符號（`"[T]"`、`"[D]"`、`"[C]"`、`"[P]"`、`"[H]"` 或 `"[I]"`；而 `"[✗]"` Retracted 則是位於 `CveAxisMode³` 之外的撤回元狀態）。

## 8. `CveClosure` — 雙重形式記錄 {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三個 CVE 軸的履行三元組（discharge triple）：

| 欄位 | 承載內容 |
|---|---|
| `constructive`          | 產生建構見證的函式或建構子路徑 |
| `verifiable_strategy`   | 取自嚴格排序九階 `VerifyStrategy` 階梯的策略：`Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | 展示該見證的可執行進入點或建置 / 稽核指令 |

在 `@arch_module(...)` 內部，`verum_kernel::arch_parse::parse_arch_module` 同時接受記錄寫法 `cve_closure: CveClosure { ... }` 以及三個平面欄位 `cve_closure_C`、`cve_closure_V_strategy` 與 `cve_closure_E`。輔助函式 `cve_closure_degree(cve) -> Int`（0..=3）與 `cve_closure_is_fully_closed(cve) -> Bool` 可直接檢查閉包的完整度。關於驗證階梯語意，請參閱[漸進式驗證](../../verification/gradual-verification.md)。

## 9. 讀寫 CVE — 完整範例 {#9-reading-and-writing-cve-full-example}

一個同時宣告 `cve_closure` 與完整 `ShapeDeclarations` 的登錄檔處理器（registry handler）cog：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

解讀此宣告：

- 該 cog 帶有完整的 `cve_closure`（`constructive`、`verifiable_strategy`、`executable`），滿足 `AP-010` 與嚴格解析要求。
- 其 `purpose` 承諾採用 `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` 門檻，滿足 `AP-037`。
- 其 `substrate` 為 `ActionCentric`，滿足 `AP-038`。
- 其 `anchoring` 為 `DistributedProtocols`，指明了協定軌跡驗證規範。
- 其 `e_sense` 為標準的 `StructuralReadiness`。
- 其 `self_reference` 見證指明了算子 cog、不動點 cog 與 `fixpoint_class_banach()`，滿足 `AP-040`（`d.self_reference.is_some()`）。

## 10. 穩定診斷標籤與輔助函式 {#10-stable-diagnostic-tags-and-helpers}

每個 CVE 原語都在 `core.architecture.types`（在核心端則於 `verum_kernel::arch` 中鏡像對應）隨附純資料標籤與建構子輔助函式：

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

每一個標籤字串都透過 [`cross-side-pin`](../cross-side-pin.md) 進行跨端對齊的釘選測試（pin-tested）。

## 11. 預設值 — 省略 CVE 時的行為 {#11-defaults-what-happens-when-cve-is-omitted}

宣告 `@arch_module(...)` 卻未提供 `declarations:` 欄位的 cog 會取得 `declarations: Maybe.None`。在稽核時期，預設值與嚴格模式規則如下：

| 欄位 | 省略時的預設值 | 嚴格模式 / 檢查行為 |
|---|---|---|
| `purpose`        | `Maybe.None`（後備值 `purpose_default()`：`FullWitness` / `TypecheckPlusTests` / `StructurallyReady`） | `strict: true` 下未提供 `purpose` 會觸發 `AP-037 BoundlessAudit`（`Error`） |
| `substrate`      | `Maybe.None`（預設為 `AnalyticDecompositional`） | `strict: true` + `Lifecycle.Theorem` 未提供 `substrate` 會觸發 `AP-038 ImplicitSubstrate`（`Error`） |
| `anchoring`      | `Maybe.None`（預設為 `CurryHowardLawvere`） | 非 CHL 基礎下的 `Lifecycle.Theorem` 未提供 `anchoring` 會觸發 `AP-039 AnchoringOverextension`（嚴格模式下為 `Error`，軟性模式下為 `Warning`）；請注意目前 `parse_foundation` 僅接受 6 種 CHL 基礎，因此 `AP-039` 是以程式化方式觸發驗證 |
| `e_sense`        | `Maybe.None`（標準預設值 `StructuralReadiness`） | 非標準意義會由 `executability_sense_is_canonical_e` 與 CVE-E 加以區分 |
| `self_reference` | `Maybe.None`（非自我參考） | 當提供 `ctx.self_module_path` 時，自我參考形狀卻無見證會觸發 `AP-040 SelfReferenceWithoutOperator`（嚴格模式下為 `Error`，軟性模式下為 `Warning`；尚未接線至編譯器／CLI） |

## 12. 自我套用 — CVE 機制為自身定型 {#12-self-application-the-cve-machinery-types-itself}

如同每個 ATS-V 原語，CVE 機制也為自身定型：[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 宣告了 `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — 定義 `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`ExecutabilitySense`、`SelfReferenceWitness` 與 `ShapeDeclarations` 的 cog 本身，也由同一套架構型別檢查器進行檢查。

關於 ATS-V 如何註記其自身實作，請參閱[自我套用](../self-application.md)。

## 13. 交叉參考 {#13-cross-reference}

- [CVE 七符號 Lifecycle 分類體系](../cve/seven-symbols.md)
- [CVE 七層稽核協定](../cve/seven-layers.md)
- [CVE 七種組態](../cve/seven-configurations.md)
- [CVE 三軸閉包](../cve/three-axes.md)
- [闡述衛生 — `FixpointClass` 深度解析](../cve/articulation-hygiene.md)
- [架構修訂編年史](../cve/architectural-revisions.md)
- [稽核協定 — 終止條件與閘門](../audit-protocol.md)
- [自我套用](../self-application.md)
- [跨端釘選測試](../cross-side-pin.md)
