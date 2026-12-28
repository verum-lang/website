---
sidebar_position: 1
title: "架構即型別 (ATS-V)"
description: "Verum 的架構型別系統 — 使架構本身成為具型別且由編譯器檢查的產物。包含八大原語、四十六種反模式與雙重受眾介面。"
slug: "/zh-tw/docs/architecture-types"
locale: "zh-tw"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# 架構即型別 (ATS-V) {#architecture-as-types-ats-v}

**Verum 架構型別系統（ATS-V）**是一套將架構意圖——*誰可以做什麼、跨越哪道邊界、遵循何種規範*——從純文字敘述提升至型別系統中的框架。架構圖只是某個時間點的截圖；ATS-V 的 `Shape` 則是隨程式碼一同演進、並由編譯器檢查的義務宣告。

本頁為概念入門指南，介紹八大原語、其組合規範、標準的 46 項反模式目錄，以及 ATS-V 所提供的雙重受眾介面（兼顧開發者人因工程與稽核員嚴謹度）。

## 快速入門 {#quick-start}

使用 `@arch_module(...)` 標註模組，接著從 CLI 檢視並檢查其架構形狀：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # 比對推論出的權能與 @arch_module 釘選宣告
verum arch check src/config_loader.vr              # 針對 @arch_module 執行反模式目錄檢查
verum arch explain [COG]                           # 人類可讀的 Shape 摘要（目前為預設 Shape 存根）
verum arch catalog                                 # 列出標準 ATS-V-AP-NNN 代碼
```

## 1. 漂移問題 {#1-the-drift-problem}

每個長期維護的系統都會帶有兩類架構產物：

- **地圖（map）** — 架構圖（C4 / UML / ArchiMate）、文字版 README、白板草圖。
- **領地（territory）** — 實際執行的程式碼：函式簽章、模組邊界、執行時期能力、已部署的二進位檔。

團隊交付程式碼的那一刻起，兩者就開始分歧。地圖落後於重構；重構破壞了地圖中明定的不變量；程式碼庫成為唯一的權威來源，但程式碼庫本身並不會說明*為何*它被塑造成目前的形狀。審查者必須從 grep、git blame 與口耳相傳的經驗中重建意圖。

ATS-V 透過**將地圖收斂進領地**來消除漂移。架構意圖以與一般型別相同的表層語法來表達——變體、記錄、協定、屬性——並由檢查 `Int + Int : Int` 的同一套編譯器來驗證。系統中只存在唯一的真實來源，那就是程式碼本身。

## 2. 八大架構原語 {#2-the-eight-architectural-primitives}

每個 ATS-V 註解皆由八個核心的單 cog 原語所建構（並搭配 CVE 證明與語料庫層級的介面），各自透過現有的 Verum 語法表達。它們皆未引入新的文法產生式：語言中既有的變體、記錄、屬性與協定即承載了全部語意。

| 原語 | 載體 | 所回答的問題 |
|------|------|--------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …`（變體） | 這個 cog 被允許*做*什麼？ |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }`（記錄） | 什麼跨越了 cog 的邊界，且須遵守何種規範？ |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | 哪些其他 cog 可合法與此 cog 組合？ |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …`（變體） | 此產物處於哪個成熟度階段？ |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …`（變體） | 證明語料庫棲息於哪個後設理論設定檔？ |
| **[Tier](./primitives/tier.md)** | `type Tier is …`（變體） | 這段程式碼在何處執行？ |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …`（變體） | 它位於哪個邏輯可容許階層（建構性 → 古典 → +反射 → 絕對）？ |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }`（核心 `Shape`） | 聚合載體 — 一個 `Shape` *就是*一組具型別的架構指紋。 |

一個 cog（編譯單元）透過其 `module …;` 陳述式上的 `@arch_module(...)` 屬性來宣告其 `Shape`。

### 精簡形式 {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

編譯器會將此視為一項義務。每項撰寫的宣告——*我需要這些能力、我為組合暴露那些能力、我維持這些邊界不變量、我在這個層級執行、我的證明語料庫奠基於此基礎*——皆會針對實際程式碼主體及周邊 cog 圖譜進行檢查。

### 生產級嚴格形式 {#production-grade-strict-form}

嚴格模式的生產級 cog 會在 `declarations:` 下提供完整的 CVE 閉包及 [CVE 原語](./primitives/cve.md)，並在 `@arch_module(...)` 屬性中使用標準 `Capability.<Variant>(...)` 建構子：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**關鍵欄位摘要**（深入說明請見 [primitives/overview](./primitives/overview.md)）：

| 欄位 | 型別 | 參考文件 |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | 單 cog 原語 | [foundation](./primitives/foundation.md)、[stratum](./primitives/stratum.md)、[lifecycle](./primitives/lifecycle.md)、[tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | 能力清單 + 邊界不變量 | [capability](./primitives/capability.md)、[boundary](./primitives/boundary.md) |
| `composes_with` | 組合圖邊 | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE 證明介面 | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`（或記錄 `cve_closure`） | 各軸向履行引用（嚴格模式必填） | [cve](./primitives/cve.md)、[audit-protocol](./audit-protocol.md) |
| `strict: Bool` | cog 是否強制要求完整的 CVE 閉包與 CVE-AH 欄位 | [audit-protocol](./audit-protocol.md) |

## 3. 架構型別檢查 — 編譯器的職責 {#3-architectural-type-checking-what-the-compiler-does}

一般的型別檢查器會問：*流入此槽位的值是否具有正確的型別？* 架構型別檢查器則在上一層級提出相同的問題：*流入此組合槽位的 cog 是否具有正確的 Shape，且該 cog 主體是否維持在其宣告的能力限制內？*

此檢查是結構性的（structural），而非名目性的（nominal）：

- **主體 vs `requires`** — 基於列（row-based）的遞移能力推斷會從 cog 主體中已辨識的呼叫萃取出實際動用的能力，並比對顯式撰寫的 `requires` 清單（`AP-001 CapabilityEscalation`）。省略 `requires` 則不施加限制；`requires: []` 則將主體鎖定為零需求能力。
- **組合（`B.requires ⊆ A.exposes`）** — 若 cog A 的 `Shape.exposes` 包含 `Capability.Read(ResourceTag.Database("ledger"))`，且 cog B 的 `Shape.requires` 將其列出，結構組合檢查便會允許此交接；否則組合檢查會予以拒絕，並回報指向雙方 cog 名稱的穩定 RFC 代碼（`AP-018 MissingHandoff`、`AP-005 FoundationDrift` 等）。

您可使用 `verum arch query --at FILE [--json]` 直接檢視推斷介面與鎖定介面的差異，或透過 `verum arch check FILE [--strict]` 檢查單一檔案（請見 [ATS-V-2 推斷優先架構](./ats-v2-direction.md)）。

架構診斷訊息與一般型別錯誤共用同一套診斷基礎設施——相同的程式碼區間指標、相同的 LSP 整合、相同的 `verum check` 工作流程。架構不再是獨立的額外審查階段，而是編譯器本身的一部分。

ATS-V 階段（`phase_ats_v`）會在**每條會解析模組的路徑**上執行——無論是 `verum check`、`verum build`、`verum run`、單檔模式或專案模式——只要模組宣告一經建立即刻啟動。格式錯誤的 `@arch_module(...)` 本身就是編譯錯誤，絕不會靜默略過：未知欄位（`UnknownField`，並附帶拼字建議）、未知列舉值（`UnknownVariant`，例如不在 `{LFnd, LCls, LClsTop, LAbs}` 內的階層），或缺少必要引數，皆會精確指出解析器無法接受之處。完全未加註 `@arch_module(...)` 的模組則空真通過（vacuously passes）——註解屬於自願採用，但對已註解內容的裁決則絕不寬貸。

## 4. 四十六種反模式目錄 {#4-the-forty-six-anti-pattern-catalog}

上述檢查只是基礎；在其之上，ATS-V 建構了一套涵蓋**四十六種**架構缺陷的標準目錄，每一項皆作為謂詞註冊於 `verum_kernel::arch_anti_pattern`，並映射至 `core.architecture.anti_patterns`。該目錄分為五個群組：

- **能力 / 組合核心群組（`AP-001` .. `AP-010`）** — 能力權限提升、能力洩漏、相依性循環、層級混用、基礎漂移、暫存器／語域混用、交易／資源跨界、生命週期倒退、CVE 閉包完整性。請見[古典反模式](./anti-patterns/classical.md)。

- **邊界 / 生命週期 / 能力本體群組（`AP-011` .. `AP-026`）** — 階層可容許性、邊界不變量、懸空訊息型別、未經驗證的網路跨越、`@deterministic` 規範、線性／相關能力屬性、遺失交接、基礎降級、持久化與時限契約、能力洗白、遞移生命週期、宣告與主體漂移、基礎與內容對齊。請見[邊界 / 生命週期 / 能力本體反模式](./anti-patterns/articulation.md)。

- **模態時序群組（`AP-027` .. `AP-032`）** — 時序不一致、反事實脆弱性、遺漏伴隨、泛性質違反、幽靈演化、非米田（Yoneda）等價重構。請見[模態時序反模式](./anti-patterns/mtac.md)與 [MTAC 原語集](./mtac.md)。

- **CVE 表達衛生群組（`AP-033` .. `AP-040`）** — 將 [CVE 架構](./cve/overview.md)中的關鍵承載概念具體落實：使用已撤回引用、缺乏成熟計畫的假設、成熟語料庫中的詮釋、觀察者冒充、無界稽核、隱式基底、錨定過度延伸、缺乏算子與不動點的自我參照。請見[CVE 表達衛生群組](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)。

- **證明誠實與反獎賞駭客群組（`AP-041` .. `AP-046`）** — 空真契約（`ensures true`、`requires == ensures`、不可滿足的前提）、靜默的 `admit`/`sorry` 洩漏、裸露的 `Bool` 見證欄位、缺少非空真見證、未經驗證的內建函式或公理，以及缺少語意負面控制組。請見[證明誠實群組](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046)。

每項反模式皆公開以下資訊：

1. **穩定的 RFC 代碼**（`ATS-V-AP-NNN`） — 即使文字說明改寫，代碼亦永不變更。
2. **檢查謂詞** — 觸發該模式的形式化條件。
3. **可執行探針（probe）** — 在 `verum_kernel::arch_probe` 中，將最小合成 `Shape` + `DiagnosticContext` 反例與乾淨基準組配對。
4. **修復配方** — 解決該缺陷的具體程式碼轉換方式。

完整目錄可透過 `verum audit --arch-discharges` 與 `verum arch catalog` 列舉，因此屬於語料庫外部介面的一部分，而非編譯器的私有細節。

## 5. CVE 對齊 — 建構性 / 可驗證性 / 可執行性 {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-V 的 `Lifecycle` 原語承載了 **CVE 七符號標準分類法**：

| 符號 | 變體 | 建構性 (Constructive) | 可驗證性 (Verifiable) | 可執行性 (Executable) |
|------|------|-------------------------|-----------------------|-----------------------|
| `[T]` | `Theorem(since)` | 是 | 是 | 是 |
| `[D]` | `Definition` | 是 | 平凡（trivial） | 是 |
| `[C]` | `Conditional(conds)` | 條件式 | 條件式 | 條件式 |
| `[P]` | `Postulate(citation)` | 是 | 外部 | 是 |
| `[H]` | `Hypothesis(confidence)` | 部分 | 缺席 | 缺席 |
| `[I]` | `Interpretation(reason)` | 缺席 | 缺席 | 缺席 |
| `[✗]` | `Retracted(reason, repl)` | 不適用（已撤回） | — | — |

CVE 是 Verum 套用於每一個命題（而非僅限於架構）的*通用正確性框架*。函式主體是 CVE 型別化的：*它是否帶有建構子 (C)、是否允許檢查 (V)、是否可規約為可執行程式碼 (E)？* 定理陳述也是 CVE 型別化的。架構 Shape 亦是 CVE 型別化的。這七個符號構成跨切面的分類法，使稽核員能依符號精確列舉哪些槽位已趨成熟（`[T]`/`[D]`），哪些仍欠缺履行證明（`[H]`/`[I]`）。

完整的 CVE 框架——三軸向、七組態、七層級 L0..L6——記錄於以下文件：

- [CVE — 三軸向](./cve/three-axes.md) — 作為正交維度的建構性、可驗證性與可執行性。
- [CVE — 七組態](./cve/seven-configurations.md) — 涵蓋三軸向的真值表及各儲存格的意義。
- [CVE — 七符號](./cve/seven-symbols.md) — 用於 Lifecycle、稽核報告與雙重受眾介面的標準符號分類法。
- [CVE — 七層級](./cve/seven-layers.md) — 從 L0（物件）至 L6（反哲學空談），以及為何 ATS-V 的內部子層 L0..L7 僅棲息於 CVE-L4。
- [表達衛生](./cve/articulation-hygiene.md) — CVE-L6 的語域禁止規範。

## 6. 三個正交軸 — 能力、屬性與上下文 {#6-three-orthogonal-axes-capability-property-context}

Verum 帶有三個常被混淆的獨立維度。ATS-V 使這種正交性變得明確且可檢查。

| 軸向 | 載體 | 階段 | 成本 | 所追蹤的對象 |
|------|------|------|------|--------------|
| **能力（Capability）** | `@arch_module(requires: …, exposes: …)`、`Capability` 列舉 | 編譯時期架構層 | 0 ns | 該 cog 被*允許*做什麼 |
| **屬性（Property）** | `PropertySet`（`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …） | 編譯時期於函式型別上 | 0 ns | 該函式*主體*實際上做了什麼 |
| **上下文（Context）** | `using [Database, Logger, Clock]` | 執行時期依賴注入（DI） | ~5–30 ns 查詢 | 該函式*此刻*需要哪些提供者 |

這三者可自由組合。一個函式可同時：

- 屬於受 `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]` 限制的 cog（在架構上允許開啟對外 TCP 連線）。
- 帶有計算屬性 `{Async, Fallible, IO}`（其主體實際上執行可能失敗的非同步 I/O）。
- 要求執行時期上下文 `using [Logger, MetricsSink]`（呼叫端必須 `provide` 這些相依性）。

每一種錯誤皆歸屬於各自的層級：

- 主體動用了未列入該 cog 所撰寫 `requires` 清單中的已辨識能力，會觸發 [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001)。
- `pure fn` 呼叫 `{IO}` 或 `{Mutates}` 操作，會在計算屬性檢查時失敗（`E503`）。
- 呼叫端在沒有外圍 `provide` 的情況下呼叫 `using [...]` 函式，會在上下文檢查時失敗（`E600`）。

完整討論請參閱[三個正交軸](./orthogonality.md)。

## 7. 雙重受眾介面 {#7-the-dual-audience-surface}

ATS-V 同時擁有兩類受眾，且其產生的每項產物皆會同時為兩者呈現：

**開發者介面** — 精簡、符合人因工程、可選用。

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

註解只需數秒即可閱讀完畢。當主體相符時，編譯器不會發出任何診斷訊息；開發者無須重複填寫任何已可從程式碼推斷出的資訊。

**稽核員介面** — 詳盡、機器可讀、強制存在。

```bash
$ verum arch query --at src/checkout.vr --json # 推斷能力列與鎖定能力列比較
$ verum audit --arch-discharges                # 46 種反模式 + 核心架構內建函式
$ verum audit --counterfactual                 # 若更換一項決策會發生什麼變化？
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3 插槽檢查：替換 + NbE + kernel_v0 策略包裝器
$ verum audit --reflection-tower               # 結構反射診斷（structural_only；無定理重播）
$ verum audit --bundle                         # 目前關卡執行診斷；不提出彙總證明宣告
```

稽核員可看到穩定的 RFC 代碼、引用出處、遞移證明圖相依性以及框架公理清單——而這一切都不需要開發者手動維護。同一份原始碼會產生這兩種檢視。

詳細配置請見[雙重受眾介面](./dual-audience.md)；稽核關卡目錄收錄於[稽核協定](./audit-protocol.md)。

## 8. 靜態檢查之外 — 模態與反事實推理 {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V 不僅是一套靜態形狀檢查器。它內建三個針對架構圖進行運算的推理引擎：

- **[模態時序架構演算 (MTAC)](./mtac.md)** — 提供探討架構決策*何時*制定（`TimePoint`：`Past`、`Now`、`Future`、`Counterfactual`）、*由誰*觀察，以及在*何種模態*下成立的原語。六種模態架構邏輯算子（`Necessity` □、`Possibility` ◇、`Eventually` ◇F、`Always` □G、`Until` U、`CounterfactualImpl` ⇨）可與五種標準米田觀察者（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）組合使用。

- **[反事實推理引擎](./counterfactual.md)** — 一個非破壞性的求值器，用於回答關於架構圖的*「如果……會怎樣？」*問題。替換一項決策、變更 Foundation 或修改一組能力——引擎會回報哪些不變量在兩種情境下皆成立（`HoldsBoth` — 穩定）、僅於基準組成立（`HoldsBaseOnly` — 退化）、僅於替代組成立（`HoldsAltOnly` — 改善），或兩者皆不成立（`HoldsNeither` — 不穩定）。反事實報告是一等產物；它帶有結構描述版本的 JSON 形式，適合長期保存於稽核編年史中。

- **[伴隨分析器（Adjunction analyzer）](./adjunctions.md)** — 辨識設計圖譜中的四種標準伴隨關係（`Inline ⊣ Extract`、`Specialise ⊣ Generalise`、`Decompose ⊣ Compose`、`Strengthen ⊣ Weaken`，以及 `CustomAdjunction`）。每個實例皆附帶一份保留／增益清單，說明在該操作下哪些不變量受到保留、又新增了哪些義務。

## 9. 自我應用 — ATS-V 為自身定型 {#9-self-application-ats-v-types-itself}

依據*不引入外來概念（no-foreign-concepts）*原則，ATS-V 本身就是一個 Verum cog：`core.architecture.types` 宣告了自己的 `@arch_module(...)` 註解。`Capability`、`Boundary`、`Lifecycle`、`ModuleShape` 等型別定義皆位於由同一套型別檢查器所驗證的 `.vr` 檔案中。系統中不存在特權後門。若 ATS-V 型別系統拒絕某個 Shape，這條規則同樣適用於屬於它自身實作的 Shape。

這不僅止於美學追求。自我應用正是檢驗 ATS-V 原語是否完備的*試金石*。若某個原語連 ATS-V 自身都需要、卻無法在自己的介面上表達，依其建構原理，該原語便不屬於標準集合。

形式化自我證明請參閱[自我應用](./self-application.md)。

## 10. 本節內容導覽 {#10-what-this-section-contains}

本分類從這篇概覽出發，展開為下列專題文件。每篇皆自成一格——您可從任一篇開始閱讀，並沿著內部交叉參考回溯其他文件。

```text
architecture-types/
├── index.md                         （本頁）
│
├── primitives/
│   ├── overview.md                  · 原語總覽
│   ├── capability.md                · 一等可能性
│   ├── boundary.md                  · 跨 cog 型別化流量規範
│   ├── composition.md               · cog 組合代數
│   ├── lifecycle.md                 · CVE 七符號分類法
│   ├── foundation.md                · 後設理論設定檔
│   ├── tier.md                      · 執行位置配置
│   ├── stratum.md                   · 邏輯可容許階層
│   ├── shape.md                     · 聚合載體
│   ├── cve.md                       · CVE 證明宣告
│   └── corpus.md                    · 跨 cog 語料庫不變量
│
├── cve/
│   ├── overview.md                  · 通用正確性框架
│   ├── three-axes.md                · C / V / E 維度
│   ├── seven-configurations.md      · 真值表語意
│   ├── seven-symbols.md             · 標準符號分類法
│   ├── seven-layers.md              · L0 .. L6 分層結構
│   ├── articulation-hygiene.md      · CVE-L6 自我應用規範
│   └── architectural-revisions.md   · L4 修訂編年史
│
├── anti-patterns/
│   ├── overview.md                  · 46 項反模式目錄 + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · 完整模式索引 AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · 能力 / 屬性 / 上下文 — 三軸正交
├── mtac.md                          · 模態時序架構演算
├── counterfactual.md                · 反事實推理引擎
├── adjunctions.md                   · 標準架構伴隨關係
├── audit-protocol.md                · 語料庫稽核工作流程
├── dual-audience.md                 · 開發者介面 vs 稽核員介面
├── self-application.md              · 由 ATS-V 自我註解的 ATS-V
├── operationalisation.md            · 純資料輔助函式與健全性鎖定
├── ats-v2-direction.md              · 推斷優先架構與 verum arch query
├── red-team.md                      · 對抗性威脅建模 — 攻擊向量與閉合
└── cross-side-pin.md                · 核心 ↔ Verum 對齊規範
```

Verum 端的 `core/architecture/` 程式庫包含十一個由 `mod.vr` 重新匯出的子模組檔案，用以呈現可操作的 ATS-V 層級：`types.vr`、`capability_ontology.vr`、`anti_patterns.vr`、`mtac.vr`、`counterfactual.vr`、`adjunction.vr`、`yoneda.vr`、`composition.vr`、`corpus.vr`、`phase.vr` 與 `parse.vr`。每個檔案皆提供其型別、輔助函式，以及連向核心端對應實作（`crates/verum_kernel/src/arch*.rs`）的 `@kernel_discharge(...)` 公理橋接。完整目錄請見[操作化](./operationalisation.md)，使雙端保持嚴密同步的對齊保證請見[跨端鎖定](./cross-side-pin.md)。

初次接觸架構型別的讀者建議依循路徑：**[primitives/overview](./primitives/overview.md) → [lifecycle](./primitives/lifecycle.md) → [anti-patterns/overview](./anti-patterns/overview.md) → [orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**。來自驗證工程背景的讀者則可優先閱讀：**[CVE/overview](./cve/overview.md) → [primitives/foundation](./primitives/foundation.md) → [mtac](./mtac.md) → [counterfactual](./counterfactual.md)**。

## 11. ATS-V 在 Verum 整體架構中的定位 {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V 是 Verum 所具備的三個交會型別系統維度之一：

- **值型別系統** — 具備精化型別、相依型別、線性型別與列多型的 Hindley-Milner 系統。記錄於 [語言 → 型別](/zh-tw/docs/language/types)。
- **驗證階梯** — 從 `runtime` 到 `certified` 與 `synthesize` 的有序語意策略（在 `core.architecture.types` 中包含九個有序的 `VerifyStrategy` 等級，以及十三個 `@verify(...)` 文法關鍵字）。記錄於[驗證](/zh-tw/docs/category/verification)。
- **架構型別系統** — 即*本分類*所涵蓋的內容。

這三個維度共用同一套編譯器、同一套診斷基礎設施與同一道可信邊界。驗證機制中的缺陷無法使 ATS-V 失去健全性；架構檢查器中的缺陷亦無法將偽造定理注入證明語料庫。這種正交性是結構性的，而不僅是風格上的設計。

將三者串聯起來的高層次願景，請參閱[哲學 → 原則](/zh-tw/docs/foundations/principles)。
