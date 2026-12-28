---
sidebar_position: 1
title: "八大架構原語"
description: "Capability、Boundary、Composition、Lifecycle、Foundation、Tier、Stratum、Shape——構成 ATS-V 的八個 Verum 原生原語。"
slug: "/zh-tw/docs/architecture-types/primitives"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# 架構原語 {#the-architectural-primitives}

Verum 架構型別系統（ATS-V）不引入任何外部概念。每一項架構宣告——權能（capability）、邊界（boundary）、生命週期（lifecycle）、組合紀律（composition discipline）——都以*現有的 Verum 語法*表達：變體（variant）、記錄（record）、屬性（attribute）、協定（protocol）。以下列出的原語構成了規範性詞彙表。

前八個（單一 cog 原語）描述單一 cog 的架構意圖。第九個（CVE）是 cog 用來證明其自身具建構性（Constructive）／可驗證性（Verifiable）／可執行性（Executable）履行的機制。第十個（Corpus）則涵蓋單一 cog 無法單獨證明的跨 cog 屬性。

本頁為導覽介紹。每個原語在表格中都連結到各自的深入說明文件；初次接觸 ATS-V 的讀者應依序閱讀本頁，再依照自身工作出現的順序研讀各篇深入文件。

## 1. 原語一覽 {#1-the-primitives-at-a-glance}

### 單一 cog 原語 {#per-cog-primitives}

| # | 原語 | Verum 語法介面 | 它回答的問題 | 深入說明 |
|---|------|----------------|--------------|----------|
| 1 | **Capability** | `type Capability is …`（變體） | 這個 cog 被允許*做*什麼？ | [詳細說明](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }`（記錄） | 什麼跨越了 cog 的邊界，以及如何跨越？ | [詳細說明](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | 這個 cog 與哪些同儕 cog 組合？ | [詳細說明](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …`（變體） | 此產物處於哪個 CVE 階段？ | [詳細說明](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …`（變體） | 哪個後設理論設定檔承載證明語料庫？ | [詳細說明](./foundation.md) |
| 6 | **Tier** | `type Tier is …`（變體） | 這段程式碼在何處執行？ | [詳細說明](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …`（變體） | 它佔據哪個邏輯可允許性階層？ | [詳細說明](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }`（核心 `Shape`） | 聚合載體——`ModuleShape` *即是*架構指紋。 | [詳細說明](./shape.md) |

### 履行證明原語 {#discharge-attestation-primitive}

| # | 原語 | Verum 語法介面 | 它回答的問題 | 深入說明 |
|---|------|----------------|--------------|----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog 如何證明其建構性／可驗證性／可執行性履行？ | [詳細說明](./cve.md) |

### 跨 cog 原語 {#cross-cog-primitive}

| # | 原語 | Verum 語法介面 | 它回答的問題 | 深入說明 |
|---|------|----------------|--------------|----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *整個 cog 圖譜*合在一起呈現什麼樣貌？ | [詳細說明](./corpus.md) |

## 2. 聚合體——`Shape` {#2-the-aggregate-shape}

每個 cog 都透過 `@arch_module(...)` 屬性宣告其架構意圖。編譯器會將此屬性讀取至核心載體 `verum_kernel::arch::Shape`，並在標準程式庫中鏡像為 `core.architecture.types.ModuleShape`——這是一個包含 13 個欄位的記錄型別，結合了單一 cog 原語、明確撰寫的權能存在旗標、CVE 封閉三元組、選用的 CVE 宣告以及嚴格性旗標：

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` 是 cog 的架構型別。兩個具備相容形狀的 cog 可在 `A ⊗ B` 下直接組合；若兩個 cog 的基礎設定檔（Foundation）或執行層級（Tier）不一致，則需要明確的橋接（請參閱[組合](./composition.md)）。

## 3. `@arch_module` 如何對應至 `Shape` {#3-how-archmodule-reads-onto-shape}

此註解接受任意順序的具名引數——在寬鬆模式下每個欄位皆為選填，預設為 `shape_default_for_unannotated()`。最精簡的註解如下：

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

……這會產生一個省略 `exposes` / `requires` 約束（`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`）、預設為 `Tier.MultiTier([Tier.Interp, Tier.Aot])`、`Foundation.ZfcTwoInacc`（預設值）、`MsfsStratum.LFnd`、`strict: false` 及 `declarations: Maybe.None` 的形狀。

完整的嚴格模式 `Theorem` 宣告則會提供 CVE 封閉三元組與 `ShapeDeclarations`：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

編譯器會在剖析期間個別驗證每個欄位，接著針對 cog 主體與同儕註冊表檢查該形狀。在 `requires` 中宣告主體並未行使的權能屬於保守做法（當呼叫圖封閉時，`verum arch query` 會將其呈現為 `dead_rights`，而相關權能則會由 `AP-017 OrphanCapability` 發出警告）；反之——主體在未撰寫於 `requires` 清單的情況下行駛了已識別的權能——則會觸發 [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)。

## 4. 「不新增語法」的紀律 {#4-the-discipline-of-no-new-grammar}

每個原語都使用以下三種既有 Verum 語法形式之一：

- **變體型別**（`type X is A | B(T) | …`）承載列舉：
  `Capability`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`BoundaryInvariant`、`WireEncoding` 等。
- **記錄型別**（`type X is { … }`）承載聚合資料：`Boundary`、`ModuleShape`、`CveClosure`、`ShapeDeclarations`、`Purpose`。
- **屬性**（`@arch_module(...)`、`@arch_corpus(...)`、`@bridge_tier(...)`、`@deterministic`、`@mtac_decision(...)`、`@framework(...)`、`@verify(...)`）承載附掛於宣告上的註解。

語言中沒有 `architecture` 關鍵字，沒有 `capability` 關鍵字，也沒有專用於架構 cog 的特殊 `module …` 宣告形式。這項紀律極為*嚴格*：任何需要新增語法產生式的擴充，都意味著該原語並不屬於規範集合。

這種設計帶來三項回報：

1. **工具鏈重用。** LSP、格式化工具、剖析器、型別檢查器以及巨集展開器都能以零特例語法規則處理 ATS-V 程式碼。
2. **遷移人體工學。** 程式碼庫可以漸進式採用 ATS-V——一次標註一個 cog——無須切換旗標日、無須分割剖析器版本，也無須升級語言伺服器。
3. **自我套用。** ATS-V 自身的 `core.architecture.types` cog 即是以 `@arch_module(...)` 標註。驗證應用程式程式碼的型別檢查器，同時也驗證 ATS-V 自身的原語。不存在任何特權逃生門。

## 5. 無需前導背景即可閱讀原語 {#5-reading-primitives-without-context}

每個原語的深入說明頁皆自成一格。您可以直接閱讀 [capability](./capability.md)，而無須先閱讀 [boundary](./boundary.md)。深入說明中的交叉參考全數指向本分類內的其他文件與相關的 `core/` 標準程式庫型別——絕不指向內部規格。

先前未曾接觸過架構型別系統的讀者，依循以下順序閱讀將獲得最大效益：

1. **[Lifecycle](./lifecycle.md)** —— CVE 七符號分類法。Lifecycle 是最簡單的原語，也是程式碼審查中最常接觸到的部分。
2. **[Capability](./capability.md)** —— 一級「權限」型別。權能是架構權限的基本單位，並在組合過程中守恆。
3. **[Shape](./shape.md)** —— 聚合體。一旦熟悉 Lifecycle 與 Capability，`ModuleShape` 的其餘欄位便一目瞭然。
4. **[Foundation](./foundation.md)** —— 後設理論設定檔。對於混合多種證明語料庫的團隊尤其重要。
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —— 執行配置層級與邏輯可允許性定位。多數 cog 使用預設值（`MultiTier([Interp, Aot])` 或 `Aot`、`LFnd`）；這些原語主要在跨層級橋接與證明語料庫分層時顯得關鍵。
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —— 跨 cog 通訊流量的紀律。多數 cog 使用合理的預設值；在多 cog 專案中，這些原語會成為核心支柱。

## 6. 以實例展現紀律 {#6-the-discipline-by-example}

一個小型實作範例能展示各原語如何彼此扣合。
假設我們有一個付款結算 cog，其架構意圖為：

- 屬於*定理級（Theorem-class）*產物（具關鍵承載力，具備完整的 CVE 封閉與明確宣告的 `Purpose` / `CognitiveSubstrate`）。
- 需要總帳資料庫讀取、結算寫入、對詐欺偵測器的出站 gRPC，以及記錄器／組態讀取，同時對上游呼叫端提供結算持久化能力。
- 與 `payment.fraud` 和 `payment.audit` 組合。
- 在 ZFC + 2-inacc 基礎與 `LFnd` 階層中，於 AOT Tier 1 執行。

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

ATS-V 階段會將這段宣告解讀為八項彼此扣合的義務：

1. **Lifecycle** —— 宣告 `[T]` Theorem；完整 CVE 封閉為強制要求（`AP-010`），且在嚴格模式下必須提供 `Purpose`（`AP-037`）與 `CognitiveSubstrate`（`AP-038`）。
2. **Foundation** —— 證明語料庫使用 `ZfcTwoInacc`；若跨引用 HoTT 或 Cubical，則必須透過函子橋接（functor-bridge）（`AP-005`、`AP-026`）。
3. **Stratum** —— 定錨於 `LFnd`；宣告 `LAbs` 將無條件遭拒（`AP-011 AbsoluteBoundaryAttempt`）。
4. **Tier** —— 主體目標為 AOT Tier 1；不相容的同儕層級會觸發 `AP-004 TierMixing`（`verum_kernel::arch_parse` 中已存在 `@bridge_tier(...)` 剖析器，但 `check_tier_mixing` 尚未查閱 `@bridge_tier` 來抑制不匹配）。
5. **Capability `requires`** —— 釘選主體可行使的權能（總帳讀取、結算寫入、出站 gRPC、記錄器、組態）。主體若行使 `requires` 之外任何已識別的權能，將觸發 `AP-001 CapabilityEscalation`。
6. **Capability `exposes`** —— 宣告提供給組合對等方的介面（`B.requires ⊆ A.exposes`，由 `verum_kernel::arch_composition` 與核心探針中的 `AP-018 MissingHandoff` 強制執行；尚未接線至 `phase_ats_v`）；它不會放寬主體自身的權限。
7. **Boundary 不變量** —— 宣告全有或全無語意、驗證優先處理以及遵守背壓（`AP-012 InvariantViolation` 與 `AP-014 UnauthenticatedCrossing` 位於 `verum_kernel::arch_anti_pattern`，目前透過 `arch_probe`／單元測試進行驗證，而非在 `phase_ats_v` 中透過走訪函式主體來填入）。
8. **Composition** —— 宣告連向 `payment.fraud` 與 `payment.audit` 的出向同儕邊，供檢查同儕生命週期排序（`AP-009` / `AP-024`）以及同儕基礎設定檔相容性（`AP-005` / `AP-019`）；循環偵測（`AP-003`）則於 `verum audit --arch-corpus` 中針對已解析的 `mount` 邊執行（尚未於 `phase_ats_v` 中自 `composes_with` 接線）。

這些義務存在於型別系統之中。ATS-V 階段會連同一般型別錯誤一併為每項違規發出穩定的 `ATS-V-AP-NNN` 診斷訊息。

## 7. 每個原語如何接駁至系統其餘部分 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| 原語 | 連接至…… |
|------|----------|
| **Capability** | 計算屬性系統（`PropertySet`）、上下文系統（`using [...]`）、基於列（row-based）的權能推斷（`verum arch query`），以及[三個正交軸](../orthogonality.md)。 |
| **Boundary** | 線路編碼（`core.encoding`）、背壓控制（`core.runtime`）與身分驗證（`core.security`）。 |
| **Composition** | 模組系統（`mount`）、`core.architecture.composition`，以及 cog 套件相依性（`verum package`）。 |
| **Lifecycle** | CVE（[七個符號](../cve/seven-symbols.md)）、稽核報告與證明語料庫成熟度演進。 |
| **Foundation** | 框架公理清單（`verum audit --framework-axioms`）、基礎設定檔分類（`verum audit --foundation-profiles`）與證明匯出。 |
| **Tier** | VBC（Verum 位元組碼）+ LLVM AOT + GPU 管線；`verum run --interp` 與 `--aot`。 |
| **Stratum** | 邏輯可允許性（`AP-011`）與 [MSFS 座標](../../verification/msfs-coord.md)紀律。 |
| **Shape** | 聚合載體——由 `verum arch check`、`verum arch query`、`verum inspect` 與所有 ATS-V 稽核閘門使用。 |

每一項連結都記錄在對應的深入說明文件之中。

## 8. ATS-V 註解*並非*什麼 {#8-what-ats-v-annotation-is-not}

以下幾點釐清可避免常見的誤解。

- **`@arch_module(...)` 並非執行期權限系統。** 它是一種*型別*——針對主體與同儕圖譜進行檢查的靜態架構規格。執行期的相依性接線則是[上下文系統](../../language/context-system.md)的職責。
- **`ModuleShape` 在每次呼叫時沒有執行期表示。** 編譯器在編譯期靜態檢查 `Shape`，執行期分派額外負擔為零。針對無原始碼的供應鏈稽核，AOT 二進位檔會內嵌唯讀的 `VERUM_SHAPE_MANIFEST_v1` JSON 清單，可透過 `verum inspect <binary> [--json]` 讀取。
- **過度宣告 `requires` 屬於保守做法，而非權限提升錯誤。** *宣告不足*（主體使用了未列入已撰寫 `requires` 清單的 X）才會觸發 `AP-001`。一旦呼叫圖封閉，過度宣告而未使用的項目會在 `verum arch query` 中顯示為 `dead_rights`（且相關未使用的權能會透過 `AP-017` 發出警告）。
- **`requires: []` 與省略 `requires` 並不相同。** 明確的空清單會將主體約束為零個必要權能（`capability_fields.requires == true`）；省略 `requires` 則讓主體維持不受約束狀態（`capability_fields.requires == false`）。相較之下，`composes_with: []` 僅單純表示未宣告任何出向組合對等方。

## 9. 交叉參考 {#9-cross-references}

- [Capability —— 一級可能性](./capability.md)
- [Boundary —— 型別化的跨 cog 流量](./boundary.md)
- [Composition —— cog 組合代數](./composition.md)
- [Lifecycle —— CVE 七符號分類法](./lifecycle.md)
- [Foundation —— 後設理論設定檔](./foundation.md)
- [Tier —— 執行配置層級](./tier.md)
- [Stratum —— 邏輯可允許性階層](./stratum.md)
- [Shape —— 聚合載體](./shape.md)
- [CVE —— 建構性／可驗證性／可執行性原語](./cve.md)
- [Corpus —— 跨 cog 原語](./corpus.md)
- [三個正交軸](../orthogonality.md) —— 權能（capability）vs 計算屬性（property）vs 上下文（context）。
- [反模式總覽](../anti-patterns/overview.md) —— ATS-V 跨五個區段偵測的四十六種規範性缺陷（`AP-001`..`AP-046`）。
- [稽核協定](../audit-protocol.md) —— 如何執行取用 Shape 的稽核閘門。
