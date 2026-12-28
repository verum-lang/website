---
sidebar_position: 7
title: "CVE — 架構修訂編年史"
description: "§20.4 自套用編年史 — CVE 架構規範如何在批判下演進、缺陷如何登錄，以及修訂如何依範疇落實於 L4 或 L2。"
slug: "/zh-tw/docs/architecture-types/cve/architectural-revisions"
locale: "zh-tw"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — 架構修訂編年史 {#cve-architectural-revisions-chronicle}

## 文件的 CVE 自套用 {#document-cve-declarations}

本頁依建構即具 L4 自套用性質：它記載了 CVE-L4
架構律演進的程序，而該程序正作用於本文件自身。

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // 每筆缺陷記錄皆具備 §3 結構綱要
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`：`[T]` 定理（本編年史自身的 §1 證明了該編年史產出物的 CVE 閉包性 — 見下方
§1）。`self_reference` 宣告不為 `Maybe.None`，因為本文件**正是**該算子作用於自身的不動點。

缺乏明確修訂機制的 CVE-L4
架構律，會隨著其所處知識系統的演進速度而淪為教條。為防止僵化，CVE 架構在 CVE-L4
層級設有一套**明確修訂程序**，與 CVE-L5
的稽核編年史對稱（參見[七層架構](./seven-layers.md)），但作用對象為架構律本身。缺陷會針對架構登錄、依種類分類，並在適當層級獲得解決：

- **L4 修訂（L4-revision）** — 修改架構律本身（改寫章節、新增釐清用的原語、重述各軸向）。
- **L2 精煉（L2-refinement）** —
  在不觸動架構律的前提下精煉應用的方法論層（新增反模式檢查、核心消解、跨端釘選，或細化某軸向的領域特定準則）。

本頁說明該編年史的結構、在 Verum 端將其操作化的 `ArchitecturalDefect`
記錄、首次修訂時的自套用實例（先前架構的七項缺陷，全數於 L4 解決 — 見下方 §4），以及第二次修訂（將 §16
表述衛生操作化為具型別的宣告屬性，從而關閉[開放不變量 4](#open-invariant-4) — 見下方 §7）。

## 1. 作為 CVE 閉包產出物的編年史 {#1-the-chronicle-as-a-cve-closed-artefact}

架構修訂編年史自身亦受 CVE 閉包性約束：

- **K（可建構，Constructive）** — 記錄格式已有完整規範（見下方 §3），並在 Verum 端的
  `ArchitecturalDefect` 記錄中鏡像對應。
- **V（可驗證，Verifiable）** — 每筆登錄的修訂皆須通過架構律自我稽核的三項承重準則驗證：
  1. **生產力（Productivity）。** 套用該原則是否能產出通過 CVE 稽核的產出物？若依 CVE
     建構的語料庫能系統性地交付 `[T]` 成熟度產出物，則該原則展現了生產力；若宣稱遵循 CVE 的系統充斥 `[I]`
     違規者，則代表該原則並未被真正套用，或規範得不夠精確。
  2. **批判下的反脆弱性（Antifragility under critique）。**
     記錄於本編年史中的一系列獨立稽核與反駁嘗試，必須使架構不是維持不變，就是在不摧毀承重核心的情況下獲得精煉。若每一次批判都會摧毀實質部分，則該原則並不穩定。
  3. **分層極小性（Minimality of stratification）。**
     七個層級與三個軸向必須能在不發生跨層滲漏的前提下清楚區分產出物。若缺陷系統性地無法定位到單一層級，則代表該原則包含冗餘或缺失的分類。
- **E（可執行，Executable）** — 解決程序可透過 L3 後設方法論分派執行：歸類為 L4
  修訂的缺陷會修改架構律；歸類為 L2 精煉的缺陷則修改方法論層而不觸動 L4。Verum 端的
  [`AntiPatternCode` 名冊](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)（`core.architecture.anti_patterns.AntiPatternCode`）與
  [`ArchitecturalDefect` 記錄](#defect-record)（`core.architecture.types.ArchitecturalDefect`）使此程序可由機器處理。

這完成了架構律的遞迴閉環：它的演進由其自身治理，無須訴諸外部權威。

架構律的驗證屬於與物件層級定理驗證不同的層級。物件層級主張（定理、程式、法規）須接受完整的 CVE⁺ 閉包檢驗；而架構律 —
亦即其他產出物的閉包性**所據以衡量的**律則 — 所受的是**操作性驗證（operational
verification）**，而非形式驗證：即上述準則 1–3。這並非豁免或漏洞，而是架構在其自身層級（L4）上的正確**自我定位（self-localisation）**。在 L4
內部適用的是不同的成熟度準則：操作生產力、工具不變性，以及生成成熟系統的能力。CVE 架構滿足這些準則。

此類操作性驗證在架構律中十分典型（例如 ISO/IEC/IEEE 15288
係透過工業實務而非定理來驗證）。未來在足夠豐富之後設範疇（meta-category）中，將 CVE 形式化為 L0
定理是有可能的（即關於知識產出物範疇之間態射的範疇論陳述）。此等形式化會在更豐富的系統中將 CVE 從 L4 提升至
L0，同時不撤銷它在原系統中的 L4 角色。這正是典型模式：一個系統的後設主張會成為更豐富系統中的物件。

## 2. 缺陷種類分類 {#defect-kinds}

每筆登錄的缺陷皆屬於四個標準種類之一（`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`）：

| 種類 | 變體 | 語意 |
|---|---|---|
| **誤拒（False rejection）** | `DefectKind.FalseRejection` | 原則系統性地拒絕實務已證明成熟且耐久的產出物。這顯示原則的謂詞過於嚴苛。 |
| **誤納（False acceptance）** | `DefectKind.FalseAcceptance` | 原則系統性地將事後證明不穩定的產出物接納為成熟狀態。這顯示原則的謂詞過於寬鬆。 |
| **跨層滲漏（Inter-layer leak）** | `DefectKind.InterLayerLeak` | 無法定位在七層分層架構中單一層級的缺陷 — 顯示目前的分層過粗、過細或劃分不當。 |
| **其他（Other）** | `DefectKind.OtherDefect(reason)` | 落在上述三種標準種類之外的缺陷；附帶自由格式說明以利分流研判。 |

缺陷種類決定了處置路徑。誤拒與誤納缺陷通常於 L4
解決（謂詞有誤）；跨層滲漏缺陷通常於 L2
解決（方法論層對層級邊界的解讀有誤），但若分層本身需要修訂，亦可能升級至 L4。

## 3. `ArchitecturalDefect` 記錄 {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // 簡短識別名稱
    arch_version: Text,          // 所針對提報的架構版本
    submitted_on: Text,          // 絕對日期（ISO 格式）
    submitter: Text,             // 提報者識別碼
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // 指向展示該缺陷之具體產出物的指標
    application_context: Text,   // 缺陷顯現的領域與任務
    observed_result: Text,       // 實際發生的結果
    expected_result: Text,       // 原應正確的結果
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Rust 端的鏡像型別為 `verum_kernel::arch::ArchitecturalDefect`，由
`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的
`pin_architectural_defect_format` 釘選。

## 4. 首筆編年史條目 — 自套用 {#first-entry}

本架構的修訂程序最初即套用於架構自身。針對先前版本（v0.3）共登錄了七項缺陷，並經由本編年史解決，從而產生
v0.4。第一項缺陷以完整記錄形式呈現以示範規範；其餘六項則以簡明形式呈現（各案例中對應上述 §3 的完整記錄欄位皆可自簡明敘述中還原）。

### 缺陷 1 — E 軸語意模糊 {#defect-1-semantic-blur-on-the-e-axis}

**記錄（CVE-L4）。**

| 欄位 | 值 |
|---|---|
| **簡短名稱** | E 軸語意模糊 |
| **架構版本** | v0.3 |
| **種類** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **見證產出物** | 先前版本的 §2.3；未區分三種含義即逕行使用的「可運作表示（working representation）」一語 |
| **應用上下文** | 對曾有執行歷史、但目前不具備重新部署所需結構就緒度的程式進行 CVE 稽核 |
| **觀察結果** | 產出物僅憑過去曾經執行即獲得「E-closed」狀態，然而其現行形態並不具備可部署性 — 形式上的 E 軸未能反映實際的操作狀態 |
| **預期結果** | E 軸要求的是**部署所需的結構就緒度（structural readiness for deployment）**，有別於當下執行的事實與過去使用歷程的編年紀錄 |
| **建議處置** | `Resolution.L4Revision` — 引入明確的三義區分，固定以 `StructuralReadiness` 作為 E 的標準解讀 |
| **落實修訂** | 新增區分 `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle` 的章節；將此區分貫徹至原則陳述、判定規則、稽核記錄格式與主要結論；於兩端新增 `ExecutabilitySense` 型別；以健全性釘選 `executability_sense_canonical_unique` 強制單一標準解讀；確保稽核時三種含義不會被靜默混淆 |

**操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 中提供含三個變體的
  [`ExecutabilitySense`](./three-axes.md#three-senses) 列舉；
- 在 `core/architecture/types.vr` 中設置健全性釘選
  `executability_sense_canonical_unique`；
- 在 `core/architecture/types.vr` 中設置
  `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` 欄位；
- 稽核記錄格式明確攜帶 `e_sense`。

### 缺陷 2 — 缺乏稽核終止準則 {#defect-2-audit-termination-missing}

**記錄（CVE-L4）。**

**種類。** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` —
缺少一項操作要素。

**見證。** 先前版本 §3.3 的判定規則規定了對有缺陷產出物應採取的行動（補充、降級、刪除），卻未規定何時應關閉稽核程序本身。

**觀察。** CVE 稽核陷入無止境的重複打磨而沒有停機點 — 即反模式*無界稽核（boundless audit）*。

**處置。** `Resolution.L4Revision` —
透過[已宣告目的（declared purpose）引入明確的稽核終止準則](./overview.md#purpose-disclosure)：當產出物的組態滿足其
`Purpose` 中宣告的門檻時，稽核即告結束。稽核記錄格式新增 `Purpose` 與 `audit_complete?`
欄位；判定規則釐清當目的已獲滿足時，前述三項行動皆不適用（即[第四種處置](./seven-configurations.md#deciding-rule)：維持原狀保留）。

**操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 與
  `crates/verum_kernel/src/arch.rs` 中新增
  `Purpose`、`CveThresholdK`、`CveThresholdV` 與 `CveThresholdE` 型別；
- 在 `core/architecture/types.vr` 中設置 `ShapeDeclarations.purpose: Maybe<Purpose>`
  欄位；
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  對任何未宣告 `Purpose` 的 `strict: true` cog 以 `Error` 嚴重度觸發 — 對應
  `crates/verum_kernel/src/arch_anti_pattern.rs` 中的 `check_boundless_audit`
  謂詞（目前檢查 `d.purpose.is_some()`；`k_min`/`v_min`/`e_min`
  會被解析並儲存於 `ShapeDeclarations` 上，供下游稽核消費者使用）。

### 缺陷 3 — 隱含的認知與方法論普遍主義 {#defect-3-implicit-cognitive-methodological-universalism}

**記錄（CVE-L4）。**

**種類。** `DefectKind.FalseRejection` —
該原則系統性地拒絕了位於分析性可表述範圍之外領域的成熟產出物（大師的活生生經驗、獨具風格的表達、整體關聯式實務）。

**見證。** 先前版本 §1 未宣告自身的認知基質；它將自身呈現為無界域限制的普遍中立裝置。

**觀察。** 位於不可表述技藝領域的產出物被形式歸類為 `[I]`
違規者，儘管它們在自身的基質中已然成熟（屬於與 CVE 的分析分解式不同的成熟度判定模式）。

**處置。** `Resolution.L4Revision` —
明確宣告[分析分解式基質（analytic-decompositional substrate）](./overview.md#substrate-disclosure)；肯定替代基質的平等地位；將
CVE 區域界定為每個產出物的*可表述輪廓（articulable contour）*；明確劃出
[CVE 區域與 CVE 區域之外](./overview.md#cve-zone)的邊界。

**操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 與
  `crates/verum_kernel/src/arch.rs`
  中新增具備四個變體（`AnalyticDecompositional`、`HolisticRelational`、`ActionCentric`、`TraditionTransmitting`）的
  `CognitiveSubstrate` 型別；
- 在 `core/architecture/types.vr` 中設置
  `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` 欄位；
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  對嚴格模式下未宣告基質的 `[T]` cog 以 `Error` 嚴重度觸發 — 對應
  `crates/verum_kernel/src/arch_anti_pattern.rs` 中的
  `check_implicit_substrate` 謂詞。

### 缺陷 4 — Curry-Howard-Lawvere 過度外推 {#defect-4-curry-howard-lawvere-over-extrapolation}

**記錄（CVE-L4）。**

**種類。** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`。

**見證。** 先前版本 §4 的標題為「形式基礎（Formal base）」（而非「錨定」）；它暗示 CHL 是 CVE
的普遍錨定，而非數個平行錨定中最為成熟的一個。

**觀察。** 尚未具備 CHL 形式化的領域（控制理論、分散式協定、制度設計）靜默繼承了它們並不滿足的 CHL
語意；它們各自領域特有的錨定則未獲承認。

**處置。** `Resolution.L4Revision` — 將 §4 更名為「形式錨定（Formal
anchoring）」；新增包含平行領域錨定（自動機理論、控制理論、分散式協定、函式系統、制度設計）的 §4.5；區分*方法論性
CVE*（形式錨定之前）與*已錨定形式化 CVE*（形式錨定之後）。

**操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 與
  `crates/verum_kernel/src/arch.rs` 中新增具備七個變體的 `FormalAnchoring`
  型別；
- 在 `core/architecture/types.vr` 中設置
  `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` 欄位；
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  對任何在非 CHL 基礎（`CustomFoundation`）下卻未宣告錨定的 `[T]` cog 觸發（嚴格模式下為
  `Error`，否則為 `Warning`） — 對應
  `crates/verum_kernel/src/arch_anti_pattern.rs` 中的
  `check_anchoring_overextension` 謂詞。

### 缺陷 5 — 文化特定譜系 {#defect-5-culturally-particular-lineage}

**記錄（CVE-L4）。**

**種類。** `DefectKind.FalseRejection` — 未引用嚴格知識工作的平行成熟傳統。

**見證。** 先前版本 §19 列出了五條西方基礎脈絡，卻未宣告其文化地域性。

**觀察。** 平行的傳統（古典印度正理論 Nyāya、中世紀伊斯蘭教義學與法理學 kalām/uṣūl
al-fiqh、中國律典編纂、經由中觀學派與陳那—法稱體系的佛教概念分析、希臘化時代三段論）在譜系中被靜默省略，彷彿不存在或位階較低。

**處置。** `Resolution.L4Revision` — 將此選擇定位為對*當前形式化就緒度*的事實陳述（即 CHL
得以結晶成形的西方數學工程脈絡），而非價值偏好；將[平行傳統](./overview.md#lineage-boundary)登錄為開放研究方向；**不**宣稱西方傳統的唯一性；歡迎平行錨定在其形式化成熟時納入。

**操作化（CVE-L0）。**

- [譜系邊界章節](./overview.md#lineage-boundary)記載了此選擇與開放方向；
- `FormalAnchoring.CustomAnchoring(name)` 變體（位於
  `core/architecture/types.vr`，並在
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`
  中鏡像對應）支援由使用者登錄來自任何傳統的錨定。

### 缺陷 6 — 分層教條化 {#defect-6-stratification-dogma}

**記錄（CVE-L4）。**

**種類。** `DefectKind.OtherDefect("operational choice presented as necessity")`。

**見證。** 先前版本 §6 將七層稱為「極小集合（the minimal set）」，暗示這是唯一正確的分層架構。

**觀察。** 更粗或更細的分層架構未經檢視即遭排除；修訂層數並未被視為可容許的選項。

**處置。** `Resolution.L4Revision` — 將七層重新表述為**工作集合（working
set）**，並明確保留當系統性觀察顯示存在跨層滲漏或工具重複時，透過本編年史加以修訂的可能性。明確指出此選擇屬於操作性選擇，而非教條。

**操作化（CVE-L0）。**

- [七層架構導論](./seven-layers.md)將分層架構界定為工作集合；
- 本編年史是確有必要時修訂層數的標準機制。

### 缺陷 7 — 對未來實務規範的預測性過度投入 {#defect-7-predictive-over-investment-in-future-practices-specification}

**記錄（CVE-L4）。**

**種類。** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`。

**見證。** 先前版本 §21 使用了直陳語氣（「AGI X 將需要 CVE 閉包 Y」），將 CVE 的有效性綁定於特定情境的實現。

**觀察。** 對未來實務的討論被解讀為預測；若某個情境未能實現，CVE 的適用性便看似隨之動搖。

**處置。** `Resolution.L4Revision` — 將 §21 改寫為**條件語氣（conditional
mood）**：「若領域 X 出現，其 CVE 閉包要求
Y」。該規範因此維持為關於尚未存在之學科*將會需要什麼*的方法論 L3 陳述，而非對該學科必將存在的預測。

**操作化（CVE-L0）。** 於型別系統層級無對應項目 —
條件語氣紀律屬於規範的撰寫慣例，而非針對使用者程式碼的可檢查謂詞。追蹤於下方 §7 的[開放不變量 6](#finding-r6)。

### 首次修訂的總結裁決 {#summary-verdict-of-the-first-revision}

全數七項缺陷皆於 **L4（架構修訂）**解決 —
它們涉及架構律本身，而非架構律在任何特定領域中的應用方法論。**承重核心** — K/V/E
三元組閉包、七層分層架構、稽核協定與狀態分類法 — 則維持不變。本次修訂**擴展了文件的明確自我覺察**：

- 自身的認知基質（分析分解式）；
- 形式錨定的邊界（CHL 為代表性定名，同時承認平行錨定）；
- 譜系的文化地域性（將西方數學工程脈絡定位為事實陳述而非偏好）；
- 分層架構的操作性（七層作為工作集合）；
- 稽核的終止準則（已宣告目的）；
- 前瞻性規範的條件語氣地位。

核心並未被拆解重組。這是架構修訂編年史運作於架構自身材料上的**首次公開展示** — 從「作為描述的 L4
自套用」跨向「作為可觀察行動的 L4 自套用」。

這七項缺陷修復在 Verum 端的操作化位於兩個層級：

- **型別系統層** — 位於 `core/architecture/types.vr`（並在
  `crates/verum_kernel/src/arch.rs`
  中鏡像對應）的型別：`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`CveThresholdK`、`CveThresholdV`、`CveThresholdE`、`Purpose`、`ArchitecturalDefect`、`DefectKind`、`Resolution`。
- **反模式層** — 標準 46 項反模式名冊中涵蓋目的、基質與錨定揭露的條目
  `AP-037`、`AP-038`、`AP-039`（`AP-033`..`AP-036`
  涵蓋引用、假設、詮釋與觀察者冒充衛生，而 `AP-040` 則於下方 §7 關閉開放不變量 4）。

## 5. 新缺陷如何登錄 {#5-how-a-new-defect-gets-registered}

該程序對應規範 §20.4：

1. **觀察（Observe）。**
   審查者或外部研究人員提出一個案例，展示架構原則如何（a）系統性地拒絕實務已證明成熟的產出物、（b）將事後證明不穩定的產出物接納為成熟狀態，或（c）產生目前分層架構無法解決的跨層滲漏。
2. **記錄（Document）。** 填寫 `ArchitecturalDefect`
   記錄，載明見證產出物、應用上下文、觀察結果與預期結果。
3. **分流研判（Triage）。** L3 後設方法論審查將缺陷分類：問題究竟在於架構律本身（需要 L4
   修訂），抑或在於其應用的方法論（L2 精煉即足）？由 `proposed_resolution` 欄位記載此裁決。
4. **解決（Resolve）。** L4 修訂落實於架構文件的新公開版本；L2
   精煉則在不觸動規範本文的前提下，落實於方法論層（本網站下的 `architecture-types/*.md` 文件、`verum_kernel` 的
   `check_*` 謂詞等）。
5. **釘選（Pin）。** 每項處置皆須以跨端釘選測試（核心 ↔ Verum）加以釘選，防止架構文本與操作實作之間發生靜默漂移。

## 6. 自套用 — 編年史自身的編年史 {#6-self-application-the-chronicle-s-chronicle}

架構修訂編年史自身亦是受制於演進的架構產出物。跨端測試
[`pin_architectural_defect_format`](../cross-side-pin.md)
會驗證標準格式在跨版本間維持穩定；格式本身可於 L4 進行修訂，但僅能透過已記錄的編年史條目為之。

這完成了遞迴閉環：架構的演進機制透過自身演進，具備成文程序，且無須外部權威。由此湧現的性質是**批判下的反脆弱性（antifragility
under critique）** —
每一份公開稽核、每一次對抗性攻擊分析、每一次外部審查，都會回饋至編年史中，強化架構而非取而代之。

## 7. 開放不變量與已知限制 {#7-open-invariants}

架構修訂程序針對一組持續追蹤的**開放不變量（open invariants）**運作 —
即與現行表述並列記錄的明確限制與已解決發現，每項皆附帶其具體處置結果。

### 開放不變量 1 — `[P]` 公設（Postulate）軸 V 措辭 {#open-invariant-1}

規範 §3.5 將 `[P]` 描述為「C 獲接納、V 缺席、E 獲接納」，而操作層解讀（鏡像於
`Lifecycle.Postulate(citation)` / `verum_kernel::arch::Lifecycle::Postulate`，並呈現於
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation)）則將
V 軸視為**委派給外部可信基礎（external trusted base）**，而非缺席。兩種解讀在操作上一致 —
引用（citation）**即為**外部 V — 僅措辭在「內部缺席」與「外部提供」之間有所不同。**處置：**文件統一採用「外部
V」；操作語意毫無歧義。

### 開放不變量 2 — 定義的 E 軸「平庸可執行（trivially executable）」 {#open-invariant-2}

規範 §3.5 將 `[D]` 描述為「E 存在」；`seven-symbols.md`
將此呈現為「在平庸意義下可執行 — 定義化約至其自身」。兩者等價：定義的 E 見證即為該型別本身。**處置：**規範與實作之間一致；無缺陷。

### 開放不變量 3 — 普遍宣稱措辭與基質有界區域 {#open-invariant-3}

規範 §22 宣告 CVE 為「知識工程的普遍架構律」；規範 §1.5 則將 CVE
區域界定於分析分解式基質。**處置：**規範 §22 中的「普遍」解讀為「適用於每個容許明確表述的產出物」；依建構而言，不可表述的技藝位於
CVE 區域之外。此邊界已透過
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
操作化，並藉由[基質揭露](./overview.md#substrate-disclosure)公開聲明。無缺陷；邊界劃定明確。

### 開放不變量 4 — 表述衛生自指紀律（已解決） {#open-invariant-4}

**背景：** 規範 §16 將「永不 self-X，總是算子＋不動點」形式化為表述衛生規則。最初僅由
`AP-006 RegisterMixing` 與 `AP-036 ObserverImpersonation`
涵蓋語域衝突，尚無專門檢查會在自指 `Shape` 省略算子見證時觸發。

**處置：** 開放不變量 4 已由橫跨兩端的一等型別與專用反模式關閉：

1. **`FixpointClass`** — 不動點定理的通用性質分類器，即記錄
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$，包含三個組成列舉（`FixpointCategory`、`EndomorphismClass`、`FixpointTheorem`）與四個智慧建構子（`fixpoint_class_banach`、`fixpoint_class_tarski`、`fixpoint_class_adamek`、`fixpoint_class_custom_fixpoint`）。見[表述衛生 §8.1](./articulation-hygiene.md#fixpoint-class-universal)。
2. **`SelfReferenceWitness`** — 記錄
   `{ operator, fixed_point, fixpoint_class }`，將算子＋不動點配對封裝為一等宣告屬性。
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — 將該見證與 `purpose`、`substrate`、`anchoring` 及 `e_sense` 並列封裝。
4. **`AP-040 SelfReferenceWithoutOperator`** — 核心謂詞（`check_self_reference_without_operator`），當提供 `ctx.self_module_path` 且 cog 的 `Shape` 展現 self-X 模式（`composes_with` 中的 `self_path`、`exposes`/`requires` 中的 `Read`/`Write` 資源標籤或 `CustomCapability` 標籤）而 `declarations.self_reference` 為 `Maybe.None` 時觸發（嚴格模式下為 `Error`，否則為 `Warning`）。（當 `ctx.self_module_path` 為空時，該謂詞回傳 `None`；在 `phase_ats_v`、`verum arch check` 與 `verum audit --arch-corpus` 中接線 `self_module_path` 的工作與核心謂詞及探針分開追蹤。）
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   位於 `core/architecture/anti_patterns.vr` 的核心消解橋接。

此關閉將 §16 從非正式審查協定提升為核心目錄與探針套件中具型別的 L4 架構屬性。參見：

- [`AP-040` 條目](../anti-patterns/articulation.md#ap-040) —
  謂詞、偵測範圍與修復配方。
- [表述衛生 §8](./articulation-hygiene.md#self-reference-spec) —
  算子＋不動點紀律與詳解範例。
- 核心端：`verum_kernel::arch::{FixpointClass, SelfReferenceWitness}`
  與 `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`。
- 跨端釘選：`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的
  `pin_fixpoint_class_four_canonical` 與
  `pin_self_reference_witness_format`。

### 開放不變量 5 — 缺乏明確謂詞的 L5 可再生成性（regenerability） {#open-invariant-5}

規範 §6.6 將「可再生成性（regenerability）」（語料庫可從原語＋推論規則還原）列為 L5
的承重性質。`verum audit --bundle`
會發出執行診斷（`l4_load_bearing: false`），但不會針對**整體語料庫可再生成性**評估謂詞。**處置：**
延後處理。將可再生成性轉換為可執行謂詞必須先無歧義地規範原語集合與推論規則；該項維持以 `ArchitecturalDefect`
追蹤，其 `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
且 `proposed_resolution: Resolution.L2Refinement`。

### 開放不變量 6 — 條件語氣情境慣例 {#finding-r6}

規範 §21 依上述缺陷 7 採用條件語氣（「若領域 X 出現，其 CVE 閉包要求
Y」）。編譯器不會對散文文件強制執行文法語氣；作者若撰寫直陳語氣的預測，僅違反規範撰寫慣例，而不會觸發反模式。**處置：**
有意為之。§21 的條件語氣紀律屬於規範的編輯慣例，而非針對使用者程式碼的可檢查架構謂詞。

這六個項目構成架構的**開放不變量面（open invariant
surface）**。成熟的知識系統皆會維護一套明確記錄攻擊、缺陷與回應的編年史 —
它們一致體現同一個原則：**固定針對產出物所受批判以及對批判所作回應的歷史**。

## 8. 交叉參考 {#8-cross-references}

依[三軸向 §5](./three-axes.md#5-cross-references)引入的關係標記慣例：

- *框架（frame）：* [CVE 概觀](./overview.md) — 通用 CVE 架構律（本頁記錄其演進編年史）。
- *精煉（refinement）：* [表述衛生](./articulation-hygiene.md) — CVE-AH
  區段所操作化的 L6 語域禁令紀律。
- *操作化（operationalisation）：*
  [反模式目錄 — CVE 表述衛生區段](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — 實作架構承重原語的八項具體反模式（引用衛生、假設成熟化、成熟語料庫中的詮釋、觀察者冒充、無界稽核、隱含基質、錨定過度延伸、無算子＋不動點的自指）。
- *操作化（operationalisation）：*
  [對抗性威脅建模 — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — 針對 CVE-AH 原語的攻擊向量封閉防禦。
- *釘選（pin）：* [跨端釘選紀律](../cross-side-pin.md) — 使規範、Verum
  介面與核心實作維持對齊的不變量。
