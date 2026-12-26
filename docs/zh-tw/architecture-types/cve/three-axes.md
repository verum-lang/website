---
sidebar_position: 2
title: "CVE — 三軸（C / V / E）"
description: "可構造（Constructive）／可驗證（Verifiable）／可執行（Executable）：其組合產生 CVE 七符號分類法的三個獨立維度。"
slug: "/zh-tw/docs/architecture-types/cve/three-axes"
locale: "zh-tw"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — 三軸（C / V / E） {#cve-three-axes-c-v-e}

## 文件 CVE 自我套用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[D]` 定義（定義三個軸線；而非待證明的定理）。§4 中的獨立性證明則為 `[T]` 定理（真值表的每一個格點皆存在見證）。

「可構造／可驗證／可執行」（Constructive / Verifiable / Executable）框架的成敗，取決於其三個軸線的**獨立性**。若有任何一個軸線可由另一個軸線推導而出，整個框架就會塌縮為二維網格；七個標準狀態也會隨之塌縮為四個。因此，獨立性並非美學考量——它是使整個框架得以承重（load-bearing）的結構性屬性。

本頁精確記錄每一個軸線，給出涵蓋「存在／部分／缺席」全範圍的範例，並透過在每一個有意義的組合上展示具體產物來證明三軸的獨立性。

## 1. 軸線一 — 可構造性（C） {#1-axis-1-constructive-c}

當存在一個能產生見證（witness）——無論是值、證明項（proof term）或計算物件——的程序，且語言能將該見證作為一等實體（first-class entity）加以操作時，該宣稱即為**可構造的（constructive）**。

### 1.1 可構造性的範圍 {#1-1-range-of-constructiveness}

| 模式 | 意義 | Verum 語法表面 |
|------|------|----------------|
| **存在（Present）** | 構造子已在語言中實現；見證是可計算的。 | `fn id<T>(x: T) -> T { x }` — 多型恆等函式即為構造子。 |
| **部分（Partial）** | 構造子已被表述；見證型別存在，但未給出任何實例（inhabitant）。 | `type Halts is (Program);`（無構造子） |
| **缺席（Absent）** | 連部分的構造子都沒有；該宣稱純屬描述性。 | 「這個問題很難。」 |

### 1.2 為何可構造性重要 {#1-2-why-constructiveness-matters}

以古典歸謬法（reductio）證成卻未給出見證的定理，雖然*為真*，卻*不具可構造性*。在驗證的脈絡下，這項區別具有實質後果：

- `∃ x. P(x)` 的可構造性證明，讓程式能實際*使用*該見證——萃取它、交付它、執行它。
- 非構造性的證明只告訴程式見證存在，卻不提供取得它的方法。

Verum 的 `verum extract` 與程式萃取設計正是依賴於可構造性（`verum extract` 目前會依據 `@extract` / `@extract_witness` / `@extract_contract` 屬性輸出各目標的原始碼鷹架——`.vr`、`.ml`、`.lean`、`.v`——而非執行完整的已展開證明項萃取）。僅包含古典證明內容的 `[T]` 定理仍屬於後設理論層面，而不會化約為可執行的程式碼。

### 1.3 可構造性與證明相關性 {#1-3-constructiveness-vs-proof-relevance}

可構造性並*不等同於*「命題即型別（propositions-as-types）」規範下的證明相關性（proof-relevance）。一個命題相關的證明仍可能是古典的（在內部使用排中律 LEM）；一個可構造的證明也可能是命題無關的（建構於 `Prop` 而非 `Set`/`Type` 中）。

Verum 獨立地承載這兩種區別：

- 可構造性位於 C 軸上。
- 證明相關性位於宇宙層級規範（`Type` 對 `Prop`）中。

兩條軸線在萃取階段交互作用：可構造且相關的證明能乾淨地萃取；非構造且無關的證明則完全無法萃取。完整萃取矩陣請參閱[驗證 → 程式萃取](../../verification/program-extraction.md)。

## 2. 軸線二 — 可驗證性（V） {#2-axis-2-verifiable-v}

當存在一個有效程序——型別檢查器、核心、證明憑證重播（proof-certificate replay）或決策程序——在給定候選見證時能判定它是否滿足該宣稱，則該宣稱即為**可驗證的（verifiable）**。

### 2.1 可驗證性的範圍 {#2-1-range-of-verifiability}

| 模式 | 意義 | Verum 語法表面 |
|------|------|----------------|
| **存在（Present）** | 演算法檢查，在有限時間內完成。 | `Int { self > 0 }` — 自動化驗證引擎會判定其實例。 |
| **條件性（Conditional）** | 僅在所列假設成立下才有效。 | 「在終止輸入上停機」 — 條件式檢查。 |
| **外部（External）** | 將檢查委派給可信外部基礎。 | `[P]` 公設引用已發表的定理。 |
| **缺席（Absent）** | 連部分的檢查都沒有；無程序可供驗證。 | 未經程序驗證即斷言的宣稱。 |

### 2.2 可驗證性是稽核的基底 {#2-2-verifiability-is-the-audit-substrate}

可驗證性之所以重要，是因為宣稱的*稽核*仰賴於重新執行驗證器。一個可構造但不可驗證的宣稱固然*有用*（見證確實存在），卻*無法稽核*——第三方若不從頭重新推導該見證，便無法加以確認。

這正是 Verum 的 `[T]` 定理狀態同時要求 C 與 V 的原因：定理必須是可構造證明的，*並且*該證明必須能由程序重新檢查——通常是由可信核心（trusted kernel）重播證明憑證。

### 2.3 驗證器階層 {#2-3-the-verifier-hierarchy}

`core.architecture.types` 中 Verum 的 `VerifyStrategy` 階梯（包含九個嚴格排序的策略；完整的 `@verify(...)` 語法階梯請參閱[驗證 → 漸進式驗證](../../verification/gradual-verification.md)）精確地對應著 V 的階層：

- `runtime` — 可驗證性即「斷言在執行時期執行」；最弱的 V。
- `static` — 資料流層級的檢查；僅限型別層級。
- `fast` — 有界自動化消解（discharge）。
- `formal` — 完整自動化消解；交付程式碼常用的典型 V。
- `proof` — 經核心檢查的策略（tactic）證明。
- `thorough` / `reliable` / `certified` / `synthesize` — 漸進增強的 V（其中 `certified` 更進一步加入憑證具體化與核心重檢）。

一個宣稱的*最強 V*，是指能接納它的最強策略。Verum 會回報每個產物所記錄的最強策略——能通過 `formal` 的宣稱就會依此記錄，不會被靜默降級為 `runtime`。

## 3. 軸線三 — 可執行性（E） {#3-axis-3-executable-e}

當構造子在不喪失宣稱所斷言屬性的前提下，能化約為可執行的機器碼——位元組碼、原生碼或 GPU 核心——該宣稱即為**可執行的（executable）**。

### 3.0 可執行性的三種意義 {#three-senses}

日常用語中的「可執行」帶有數種在操作上截然不同的意義。混用這些意義是產生模糊判斷的典型來源，並會掩蓋產物的真實狀態。CVE-E 軸線建立在其中**單一**的意義之上，且必須將其與鄰近概念區分開來。Verum 的 `ExecutabilitySense` 列舉（`core.architecture.types.ExecutabilitySense`）公開了這三種意義；健全性釘選（soundness pin）`executability_sense_canonical_unique`（`core/architecture/types.vr`）則強制規定其中有且僅有一項（`StructuralReadiness`）能錨定 CVE-E。

| 意義 | 操作含義 | 是否為 CVE-E 的標準意義？ |
|-------|----------|--------------------------|
| **`StructuralReadiness`** | 產物具備一個可部署於所宣告類別之任何環境中的運作表示。此處的就緒性是**產物本身的屬性**，而非當下正在執行的事實。 | 是 — 這正是 E 軸的內涵。 |
| **`CurrentExecution`** | 產物於此刻正在正式環境中執行：程式於正式環境中運行、法律正在法院適用、模型正在提供推論服務。 | 更強；刻畫了完整的 L0 成熟度（即[七個標準符號](./seven-symbols.md)意義下的 `[T]` 定理），但並非 E 軸。 |
| **`PostFactumChronicle`** | 累積的過往執行歷史：執行日誌、產物的歷史軌跡。 | 屬於反脆弱編年史的材料（參閱[概觀 §1.2 侵蝕](./overview.md#three-erosions)與[架構修訂編年史](./architectural-revisions.md)），並非 E 軸。 |

**典型的混用情形。** *「產物是可執行的，因為它曾經執行過」*（第三種意義篡奪了第一種意義）；*「產物是可執行的，因為它此刻正在運行」*（第二種意義篡奪了第一種意義，儘管當下的運行未必意味著具備重新部署的結構就緒性）；*「產物是可執行的，因為原則上它可以執行」*——若未確認結構就緒性，這僅是毫無實質內容的修辭。

針對 E 軸的 CVE 稽核永遠檢查**第一種**意義：依據產物的描述，是否能夠在不仰賴外部不可驗證資源的情況下，於適當環境中建構或部署一個可運作的表示。這正是標準表述中的「可運作表示（working representation）」。

此標準性是具承重力的：`[T]` 定理要求的是**結構就緒性**，而非「當下正在執行」或「過去曾執行過」。引用過往執行作為 E 的證據，是觸發 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) 語域衝突的典型入口——一份讀起來像是「可執行」，但該產物實際上卻無法重新部署的稽核報告。

Verum 輔助函式 `executability_sense_is_canonical_e`（對應於核心方法 `verum_kernel::arch::ExecutabilitySense::is_canonical_e`）確認在其三個構造子中，只有 `StructuralReadiness` 屬於標準的 E：

| 構造子 | `is_canonical_e()` |
|--------|:-----------------:|
| `StructuralReadiness` | `true` |
| `CurrentExecution` | `false` |
| `PostFactumChronicle` | `false` |

```verum
// Verum 端 — 必要時明確宣告所採用的意義
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 可執行性的範圍 {#3-1-range-of-executability}

| 模式 | 意義 | Verum 語法表面 |
|------|------|----------------|
| **存在（Present）** | 構造子可萃取為以原生速度執行的可運作產物（達到同等效能基準）。 | 帶有 `@extract(verum)` 的 `@verify(formal)` 函式。 |
| **平庸（Trivial）** | 可執行性不構成問題；該宣稱是定義或邊界。 | `type X is …;` 宣告。 |
| **缺席（Absent）** | 構造子存在於後設理論中，但無法化約為可執行程式碼。 | 許多證明中使用選擇公理（AC）的古典數學定理。 |

### 3.2 可執行性讓驗證落地 {#3-2-executability-lands-verification}

可執行性讓驗證真正*落地於正式環境*。一個無法化約為可執行程式碼的證明憑證，只會永遠留在證明語料庫中，卻永遠不會影響正在運行的程式。Verum 積極偏好 C、V、E 皆為正向的證明，因為只有這些才能真正交付。

這也是為何 Verum 的[程式萃取管線](../../verification/program-extraction.md)是一等子系統而非附屬功能：萃取的設計目的正是讓 E 軸得以運作（`verum extract` 目前從 `@extract` 屬性輸出各目標的 `.vr`、`.ml`、`.lean` 與 `.v` 原始碼鷹架，而完整的已展開證明項降階則另行處理）。

### 3.3 可執行性與效率 {#3-3-executability-vs-efficiency}

可執行性是二元的（程式能跑嗎？能／否）。效率則與之正交——跑得慢的程式依然是 E 正向的。Verum 透過[驗證 → 效能](../../verification/performance.md)閘道將效能作為獨立的關注點加以追蹤。

## 4. 獨立性證明 {#4-demonstrating-the-independence}

這三條軸線的獨立性，可透過在每一個具代表性的組合上展示具體產物來證明。

| C | V | E | 符號 | 實務範例 |
|---|---|---|------|----------|
| 存在 | 存在 | 存在 | `[T]` 定理 | 帶有萃取的 `@verify(certified)` 函式。 |
| 存在 | 平庸 | 存在 | `[D]` 定義 | `type DatabaseUrl is Text { … };`。 |
| 條件 | 條件 | 條件 | `[C]` 條件式 | 僅在 POSIX 主機上成立的核心結果。 |
| 存在 | 外部 | 存在 | `[P]` 公設 | Joux 2009 下界，僅引用而未內部化。 |
| 部分 | 缺席 | 缺席 | `[H]` 假說 | 附有 `@plan(...)` 屬性、尚未證明的設計構想。 |
| 缺席 | 缺席 | 缺席 | `[I]` 詮釋 | 等待實現的純散文存根。 |
| 存在 | 存在 | 缺席 | （罕見） | 收錄於語料庫中但未經萃取的紙筆證明。 |
| 缺席 | 存在 | 存在 | （罕見） | 沒有見證的可計算檢查——例如執行時期斷言。 |
| 存在 | 缺席 | 存在 | （罕見） | 能執行但沒有規格的程式碼——典型的「TODO：之後再證明」。 |

這些「罕見」列確實存在於實務中，但並不常見。七個標準符號涵蓋了*常見的*具生產力組合；罕見的組合雖存在於實際專案中，但通常會在專案的生命週期內遷移為七個標準符號之一。

檢驗獨立性的簡單方法：*舉出兩個在兩條軸線上相同、但在第三條軸線上相異的產物。* 三條軸線皆滿足此條件，因此三者彼此獨立。

## 5. 交互參照 {#5-cross-references}

每條交互參照均附有斜體**關係標記**：
*frame*（本頁所特化之標準陳述）、
*specialisation*（本頁內容之更具體特例）、
*refinement*（在不改變範圍的前提下補充細節）、
*instantiation*（本頁內容之具體應用）、
*operationalisation*（將本頁內容機制化），或
*pin*（跨端不變量測試）。

- *frame:* [CVE 概觀](./overview.md) — 通用 CVE 架構律，包含[認知基底揭露](./overview.md#substrate-disclosure)與[形式錨定邊界](./overview.md#anchoring-disclosure)。
- *specialisation:* [七種組態](./seven-configurations.md) — 在 C/V/E 上產生七個具生產力格點的真值表。
- *specialisation:* [七個標準符號](./seven-symbols.md) — 源自 C/V/E 軸線的符號分類法。
- *refinement:* [七個層級](./seven-layers.md) — 同一三軸的分層應用。
- *refinement:* [表達衛生](./articulation-hygiene.md) — CVE-L6 自我套用與 CVE-AH 區段反模式。
- *frame:* [架構修訂編年史](./architectural-revisions.md) — 規範軸線本身演進的 L4 編年史。
- *operationalisation:* [Lifecycle 原語](../primitives/lifecycle.md) — 承載七個符號的 ATS-V 原語。
- *operationalisation:* [稽核協定](../audit-protocol.md) — 透過已宣告的 `Purpose` 達成終止（參閱[概觀 §4.3](./overview.md#purpose-disclosure)）。
