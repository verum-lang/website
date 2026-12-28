---
sidebar_position: 6
title: "CVE — 表述衛生（L6）"
description: "保護 CVE 框架免於反哲學陷阱的紀律：語域禁令、自套用稽核，以及對框架自身進行檢查的 L6 層。"
slug: "/zh-tw/docs/architecture-types/cve/articulation-hygiene"
locale: "zh-tw"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — 表述衛生（L6） {#cve-articulation-hygiene-l6}

## 文件的 CVE 自套用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`：`[T]` L6 自我存續定理（套用於自身的框架滿足三項語域禁令 — 見下方 §4）。`self_reference` 欄位不為 `None`，因為本頁所記載的正是對本頁進行稽核的檢查本身。

CVE 框架具備遞迴自套用性：它向*自身*提出與其他所有產出物相同的三個問題。正是此遞迴套用賦予了框架承重地位 — 一個無法以自身詞彙表述自身的框架，依建構而言，其表達力弱於它聲稱要分類的產出物。

**表述衛生（articulation hygiene）**是保護自套用免於一組規模不大但廣為人知的哲學陷阱之紀律。這套衛生紀律運作於 CVE 層級 **L6** — 亦即以框架對框架自身進行檢查的層級。

本頁記載各項語域禁令、自套用稽核，以及 Verum 如何揭露違規情形。

## 1. 為何需要表述紀律？ {#1-why-an-articulation-discipline}

CVE 框架是一門後設學科（meta-discipline）。它適用於：

- 一般程式碼（L0），
- 證明項（L1），
- 證明方法（L2），
- 後設理論（L3），
- 架構構型（L4），
- 稽核報告（L5），
- 框架自身（L6）。

在 L6 層級，框架被套用*於*框架自身。此遞迴容許來自語言哲學的數個知名反模式出現：

- **無算子自指（Self-reference without operator）。** 未指定斷言所在的*語域（register）*，便逕自斷言「這句話是可建構的」。
- **語域衝突（Register collision）。** 在單一斷言中混用物件層級與後設層級的詞彙。
- **無根全稱（Ungrounded universality）。** 未指定全稱量化所適用的層級，便斷言「每個主張皆為 C 型別化的（C-typed）」。

這些陷阱十分隱微。它們在開發期間不會以明顯錯誤的形式浮現，而是會以*稽核編年史中的邏輯不一致*之形式顯現。表述衛生正是在此之前攔截它們。

## 2. 語域禁令紀律 {#2-the-register-prohibition-discipline}

Verum 的表述衛生在 L6 層級強制執行三項語域禁令：

### 2.1 禁令 1 — 禁止無算子自指 {#2-1-prohibition-1-no-self-reference-without-operator}

稽核編年史中的每一項 CVE 陳述皆必須明確指定其所適用的層級。形如「此產出物為 C-V-E」的陳述，僅當層級明確時才可容許：

- 有效：「在 CVE-L0，`add(2, 3) = 5` 為 C-V-E。」
- 有效：「在 CVE-L4，`payment.checkout` 的 `Shape` 為 C-V-E。」
- 無效：「X 為 C-V-E。」（哪一層？物件？證明？框架？）

語域混用與觀察者／語域不匹配會在型別系統層級由 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 與 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) 攔截，而缺乏明確算子見證的自指構型則會觸發 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)。

### 2.2 禁令 2 — 禁止混用物件層級與後設層級 {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

在單一斷言之內，所有詞項必須棲居於同一層級。將 L0 詞彙與 L4 詞彙結合的句子屬於語域衝突：

- 有效：「函式 `f`（L0）具有精化型別 `Int { self > 0 }`。」
- 有效：「cog `payment.checkout`（L4）具有 `Lifecycle` `Theorem`。」
- 無效：「函式 `f` 具有 `Lifecycle` `Theorem`。」 — `f` 屬於 L0；`Lifecycle` 屬於 L4。此陳述構成語域衝突。

### 2.3 禁令 3 — 禁止無根全稱 {#2-3-prohibition-3-no-ungrounded-universality}

全稱量化（∀、「每個」、「總是」）必須指定其所遍歷的層級：

- 有效：「每個帶註記的 cog（L4）皆攜帶一個 `Lifecycle`。」
- 有效：「每個核心規則（L1/L2）在 MSFS 反思塔的 `BoundedByOneInaccessible` 階段（L3）皆可容許。」
- 無效：「每個主張皆為 C 型別化的。」（在什麼層級上？僅限 L0？還是所有層級？）

無根全稱是三者中最隱微的一項：無根陳述在每個層級上*也許*都為真，但因為量化範圍未定義，稽核無法以機械化方式驗證它。

## 3. L6 稽核閘門 {#3-the-l6-audit-gate}

這些是針對稽核主張的審查準則。目前的 `verum audit --bundle` 並未對所有診斷、引用與報告欄位實作通用的 L6 自套用檢查；它會發出帶有 `l4_load_bearing: false` 的執行診斷，這絕不可被呈現為「所有表述規則皆已檢查完畢」的證明。參見[稽核協定](../audit-protocol.md)。

CVE 表述衛生區段（`AP-033`..`AP-040`）中的結構化型別層級謂詞實作於 `crates/verum_kernel/src/arch_anti_pattern.rs`。在編譯器的 ATS-V 階段（`phase_ats_v`）中，`AP-033`、`AP-035`（透過 `strict: true`）、`AP-037` 與 `AP-038` 已直接針對已解析的 `@arch_module` 形態完成接線；`has_plan_attribute`（`AP-034`）、`in_mature_corpus`（`AP-035` 語料庫旗標）、`observer_role_register_mismatches`（`AP-036`）與 `self_module_path`（`AP-040`）目前尚未由 `phase_ats_v` 填入（且 `parse_foundation` 僅接受六種 CHL 基礎，因此 `AP-039` 目前是透過程式化核心上下文與單元／探針測試來執行驗證）。

## 4. 自套用 — 框架是否得以存續？ {#4-self-application-does-the-frame-survive}

表述衛生的決定性測試，在於當 CVE 框架套用於自身時，是否*滿足*上述三項語域禁令。答案是**肯定的** — 這是出於設計的本質。

框架的自套用：

- *「CVE 框架是否可建構？」* — 是，在 CVE-L6 層級。本框架已具體實作為 Verum 型別與稽核分派器。
- *「CVE 框架是否可驗證？」* — 是，在 CVE-L6 層級。CVE 圖符對規則的清單是可列舉且經稽核的。
- *「CVE 框架是否可執行？」* — 是，在 CVE-L6 層級。每個稽核閘門皆為可運行的子指令。

每個回答都指定了其層級（CVE-L6）。每個回答的詞彙都停留在 L6 內部。全稱量化亦奠基於該特定層級。

因此，本框架在自身的表述衛生檢驗下*得以存續*。正是這個性質使 CVE 適合作為基礎，而不僅僅是一項慣例。

## 5. 為何這些禁令是必要的 {#5-why-the-prohibitions-are-necessary}

一個自然的質疑是：*「既然框架只要審慎套用就能存續，為何還要明確揭示這些禁令？」*

答案是：這些禁令保護的不是框架的*預期*用法，而是框架的*非預期*用法。採用 CVE 的程式碼庫可能會產出散文違反衛生紀律的稽核報告。若缺乏 L6 審查準則，語域違規就會靜默滲入稽核編年史中。

因此，這些禁令是*稽核編年史的品質準則* — 類似於型別檢查器作為原始碼的品質閘門。兩者皆能防止靜默錯誤的產出物進入正式環境。

## 6. 常見的 L6 語域禁令觸發情境 {#6-common-l6-register-prohibition-triggers}

有三種模式最常違反 L6 審查準則：

**觸發情境 1。** 使用物件層級詞彙描述架構概念的診斷訊息：

- 無效：「此*函式（function）*具有 `Lifecycle` `Theorem`。」
- 有效：「此 *cog* 具有 `Lifecycle` `Theorem`。」

**觸發情境 2。** 跨層級彙總卻未指定層級的稽核摘要：

- 無效：「可建構產出物總計：1024。」
- 有效：「CVE-L0 可建構產出物總計：1024。CVE-L4 可建構產出物總計：64。」

**觸發情境 3。** 提升（lift）某項結果卻未記錄層級轉換的框架引用：

- 無效：「依 `@framework(joux_2009, "Theorem 4.2")` 引用。」
- 有效：「依 `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")` 引用。」（該引用指明了在*哪個層級*屬於*何種*定理）

上述每種觸發情境在編年史審查與診斷訊息撰寫期間皆可機械化修正。

## 7. L6 ↔ CVE-AH 的連結 {#7-the-l6-cve-ah-connection}

L6 的表述衛生透過四個承重反模式與 CVE 表述衛生區段（CVE-AH）相連結：

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — 觀察者角色與斷言內容的語域不匹配。不同於 MTAC 的 [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)：`AP-029` 針對架構決策觸發（宣稱某項重構卻未給出其逆伴隨）；`AP-036` 則針對觀察者語域與斷言內容互相牴觸的稽核編年史散文觸發。
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — 嚴格模式下未宣告 `CognitiveSubstrate` 的 `[T]` cog。基質的自我揭露屬於 L6 衛生的一部分；參見[概觀 §4.1 基質揭露](./overview.md#substrate-disclosure)。
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — 在非 CHL 基礎（`CustomFoundation`）下卻未宣告 `FormalAnchoring` 的 `[T]` cog。架構律唯獨在平行錨定被明確具名時，才得以跨領域延伸；參見[概觀 §4.2 形式錨定邊界](./overview.md#anchoring-disclosure)。
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — 未宣告 `SelfReferenceWitness` 的自指 `Shape` 模式。將下方[自指紀律](#self-reference-spec)（「永不 self-X，總是算子＋不動點」）操作化，並關閉架構修訂的開放不變量 **R4**。

整體而言，L6 編年史審查規則涵蓋散文層級的語域衝突，而 `AP-036`、`AP-038`、`AP-039` 與 `AP-040` 則負責攔截型別系統層級的語域衝突與缺乏見證的自指建構。

## 8. 自指：作為型別層級紀律的算子＋不動點 {#self-reference-spec}

> **章節宣告。**
> `FormalAnchoring`：`CurryHowardLawvere` — Banach／Tarski／Adamek 皆位於 CHL 錨定之內（範疇論不動點定理）。`Substrate`：`AnalyticDecompositional`。`Lifecycle`：`[T]` 架構律定理（透過 [`AP-040`](../anti-patterns/articulation.md#ap-040) 操作化）。

表述衛生原則是 CVE 閉包性對**自指建構（self-referential constructs）**的特化，於 CVE-L4（架構律）層級陳述，並透過 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) 於 CVE-L0 層級操作化：

> **原則（CVE-L4）。** 對於在 CVE-L0 獲接納的每一個自指建構 $X$，該建構的同一性並非「$X$ 即 $X$」的赤裸斷言，而是某個在 CVE-L4 引用之不動點定理下、明確具名算子 $\mathcal{T}_X$ 的不動點 $\mathrm{Fix}(\mathcal{T}_X)$。

CVE 分解如下：

| 軸向 | 實現 |
|---|---|
| **C** | 算子 $\mathcal{T}_X$ 係**建構性地（constructively）**給出 — 對引數施加的明確轉換規則 |
| **V** | 不動點的存在性係透過不動點定理**證明（proved）**：壓縮算子採用 Banach、單調算子採用 Tarski–Knaster、餘完備範疇上的連續函子採用 Adamek |
| **E** | 不動點係**可計算的（computed）** — 疊代 $x_{n+1} = \mathcal{T}_X(x_n)$、$x = \lim x_n$ 本身即為一個程式 |

此原則適用於所有出現自指的領域：

| 領域 | self-X 形式 | 表述衛生 |
|---|---|---|
| 數學 | 「所有不包含自身的集合所組成的集合」 | 在該點存在且唯一的範疇中的算子＋不動點 |
| 軟體工程 | 自我修改程式碼 | 型別安全的後設程式設計環境；先建構轉換算子，再找出穩定點 |
| 法律體系 | 規範自身修憲程序的憲法 | 形式修憲程序（算子）＋歷經修憲疊代仍存續的穩定憲法作為不動點 |
| AI 架構 | 自我修改的訓練流程 | 後設學習算子＋歷經後設訓練仍存續的穩定架構作為不動點 |
| 組織結構 | 自我重組的組織 | 形式重組程序（算子）＋作為穩定結構的不動點 |

表述衛生技術是對不可行定理家族（Russell、Gödel、Tarski、Lawvere 及其推廣）的**建構性繞道（constructive bypass）**。這些定理證明：在一個完備系統中，任何「self-X」表述都會導致悖論。表述衛生提供了一種操作性方式來處理自指建構，而**不會**落入悖論：以合適範疇中的算子與其不動點取代「self-X」。此技術不僅適用於數學，也適用於任何存在此類不可行定理類比物的領域（透過可計算性理論之於軟體系統、透過完全自我驗證不可行定理之於法律體系等）。

操作性解讀為：**在 CVE-L0（物件層級），自指主張唯獨在重新表述為 CVE-L4 不動點類別定理下某個明確具名算子的不動點時，方為可容許。** 任何缺少明確 `SelfReferenceWitness` 的 CVE-L0 自指 `Shape` 宣告，在操作上與 Russell 悖論建構無異；「X 即 X」的赤裸斷言（或其 CVE-L0 類比物 — 在 `composes_with` 中引用自身的 cog、以 cog 自身 holon 為目標的能力、批准自身修憲程序的憲法）皆會觸發 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)（嚴格模式下為 `Error`，否則為 `Warning`）。

Verum 透過兩個一等型別與一個專用反模式將此紀律操作化。

### 8.1 兩個一等型別 {#8-1-the-two-new-types}

#### 通用性質分類器 {#fixpoint-class-universal}

從範疇論觀點來看，一個不動點定理斷言：對於選定的範疇 $\mathcal{C}$ 與選定的自同態類別 $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$，每個 $\mathcal{T} \in \mathcal{E}$ 皆存在一個不動點 $\mathrm{Fix}(\mathcal{T})$ — 且在適用情況下，該不動點為唯一。因此，不動點見證的型別由三元組 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ 索引：

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Verum 端的 `FixpointClass`（`core.architecture.types.FixpointClass`，在 `verum_kernel::arch::FixpointClass` 中鏡像對應）直接棲居於此通用分類器中：它是記錄型別 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$，其中每個分量皆為獨立列舉：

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

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

三項具名定理 — Banach、Tarski–Knaster、Adamek — 由**智慧建構子（smart constructors）**產生，釘選其標準 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ 三元組：

| 智慧建構子 | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | 唯一性 |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | 唯一 |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | 保證存在；唯一性具條件限制 |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | 在標準同構意義下唯一（始代數，initial-algebra） |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | 依所引用定理為準 |

透過呼叫 `fixpoint_class_banach()`（對應核心端的 `verum_kernel::arch::FixpointClass::banach()`）即可符合人體工學地建構見證，同時將範疇與自同態類別公開為可查詢的一等欄位，而非將其隱藏在扁平標籤之內。

此三元組是**開放的**：其他具名定理（Knaster–Tarski 格論變體、有向完備偏序集 dcpo 上的 Kleene 不動點、緊緻凸集上連續自映射的 Brouwer 定理、代數拓撲映射的 Lefschetz 定理等）皆可透過攜帶 `@framework(...)` 引用的 `fixpoint_class_custom_fixpoint(citation)` 納入，並藉由 `verum audit --framework-axioms` 列舉。當專案的框架登錄檔加入新的不動點定理時，此通用分類器無須修改任何列舉即可擴充。

跨端對等性：每個智慧建構子與每個分量列舉變體皆由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_fixpoint_class_four_canonical` 進行釘選測試。

**`SelfReferenceWitness`**（`core.architecture.types.SelfReferenceWitness`）將算子＋不動點配對連同所引用的不動點類別封裝起來：

```verum
public type SelfReferenceWitness is {
    operator: Text,        // 指向實作 T_X 之 cog 的路徑
    fixed_point: Text,     // 指向實作 Fix(T_X) 之 cog 的路徑
    fixpoint_class: FixpointClass,
};
```

該見證位於 `ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`（`core.architecture.types.ShapeDeclarations`），與 `purpose`、`substrate`、`anchoring` 及 `e_sense` 並列。`crates/verum_kernel/src/arch_anti_pattern.rs` 中對應 `AP-040` 的謂詞 `check_self_reference_without_operator` 強制要求任何其 `Shape` 展現 self-X 模式的 cog 皆須攜帶非 `None` 的見證。

### 8.2 偵測規則（AP-040） {#8-2-the-detection-rule-ap-040}

在 `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`（由核心單元測試與 `arch_probe` 執行驗證；`ctx.self_module_path` 尚未由 `phase_ats_v` 或 `verum audit --arch-corpus` 填入）中，當 `self_path` 非空且以下至少一項條件成立時，cog 的 `Shape` 即展現 **self-X 模式**：

1. 該 cog 自身的模組路徑（`self_path`）出現在 `composes_with` 中（最常見的變體）。
2. `exposes` 或 `requires` 中的某個 `Capability.Read` 或 `Capability.Write` 條目，其目標資源標籤字串包含 `self_path`（例如在 `synarc.governance.constitution` cog 中出現 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`）。
3. `exposes` 或 `requires` 中的某個 `Capability.CustomCapability(tag)`，其標籤包含 `self_path`（例如 `synarc:holon/<self>`）。

當存在 self-X 模式時，除非 `Shape.declarations.self_reference` 攜帶明確見證，否則 `AP-040` 將觸發（嚴格模式下為 `Error`，否則為 `Warning`）。

### 8.3 實作範例 — 憲法修訂 cog {#8-3-worked-example-a-constitution-amendment-cog}

**未附見證（提供 `self_module_path` 時觸發 AP-040）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // 自我參照（SELF）
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // 省略 declarations：嚴格模式會觸發 AP-037/AP-038，且在檢查
    // self_module_path 時 AP-040 會拒絕缺乏見證的自我參照
)
module synarc.governance.constitution;
```

該 cog 在 `composes_with` 中引用了自身（Russell 悖論構型：「憲法由憲法所組成」）。在 `check_self_reference_without_operator` 下，嚴格模式會以 `Error` 嚴重度拒絕此宣告。

**附帶見證（獲 AP-037、AP-038 與 AP-040 接納）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // 自我參照（SELF），已具見證
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

此見證將赤裸的 self-X 重新表述為：*憲法是修訂算子在 Banach 定理下的唯一不動點*。由於 `self_reference` 存在，`AP-040` 接納此 cog；任何透過 `fixpoint_class_custom_fixpoint(citation)` 提供的自訂不動點定理皆會配對一個 `@framework(...)` 標記，使 `verum audit --framework-axioms` 得以列舉所引用的基礎。

### 8.4 套用於既有鏈（chain）功能的紀律 {#8-4-the-discipline-applied-to-existing-chain-features}

數個外觀類似自指的鏈（chain）層級概念，皆已表述為算子＋不動點。以下路徑命名的是 **chain** 專案中的模組，而非 Verum 編譯器／標準程式庫樹中的模組 — 它們皆不會解析於 `core/` 或 `crates/` 之下，僅作為外部說明範例：

| 概念 | 算子 | 不動點 | 類別 |
|---|---|---|---|
| 驗證者集合輪替（§A2.6） | `synarc.consensus.rotation_operator` | 活躍驗證者集合 | `fixpoint_class_tarski()`（權益加權格上的單調算子） |
| Holon 共歸納受衛性（§L6） | `synarc.cognition.holon_operator` | 深度 N 的自相似 holon | `fixpoint_class_adamek()`（餘代數上的連續函子） |
| Diakrisis 標準表述（§A1.1） | `core.math.diakrisis.canonicalize` | 唯一標準形式 | `fixpoint_class_banach()`（Bures 度量上的壓縮算子） |
| 稽核套件自套用（§L4） | `chain.audit.self_audit` | `[T]` 狀態稽核 cog | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

上述每一項皆為合法的自指，因為該 cog 明確宣告了算子與不動點。`AP-040` 則會攔截展現自指卻未宣告見證的 cog。

## 9. 紀律的實踐 — 編年史審查範例 {#8-the-discipline-applied-a-real-example}

以下為 L6 審查編年史散文的簡短實作範例。假設一份稽核編年史紀錄包含：

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

依據禁令 3 進行審查會標記出*無根全稱* — 究竟是針對哪些情境？所有可能情境、五項預設測試組，還是自訂配對？

改寫為具明確範疇的陳述：

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

界定範疇後的陳述明確指出了確切的條目與裁決分支，使稽核人員能直接對照 `target/audit-reports/counterfactual.json` 驗證該主張。

## 10. 交叉參考 {#9-cross-references}

依[三軸向 §5](./three-axes.md#5-cross-references)引入的關係標記慣例：

- *框架（frame）：* [CVE 概觀](./overview.md) — 通用 CVE 架構律（本頁操作化 L6）。
- *框架（frame）：* [三軸向](./three-axes.md) — 本頁稽核其 L6 自套用的 C/V/E 軸向。
- *框架（frame）：* [七層架構](./seven-layers.md) — L6 在分層架構中所處的位置。
- *操作化（operationalisation）：* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 與 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — 針對語域衝突的型別系統對應機制。
- *操作化（operationalisation）：* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — 基質自我揭露（參見[概觀 §4.1](./overview.md#substrate-disclosure)）。
- *操作化（operationalisation）：* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — 形式錨定邊界（參見[概觀 §4.2](./overview.md#anchoring-disclosure)）。
- *操作化（operationalisation）：* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — 自指的算子＋不動點紀律（參見[上方 §8](#self-reference-spec)）。
- *操作化（operationalisation）：* [稽核協定](../audit-protocol.md) — 閘門執行器與 `--bundle` 診斷的適用範圍。
