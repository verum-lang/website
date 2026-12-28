---
sidebar_position: 10
title: "Corpus — 跨 cog 原語"
description: "ATS-V 的語料庫層面：CorpusInvariant 變體、@arch_corpus 宣告、遞移同儕走訪器（AP-019 / AP-024）與跨基礎橋接器。位於單一 cog Shape 之上一層的架構原語。"
slug: "/zh-tw/docs/architecture-types/primitives/corpus"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — 跨 cog 原語 {#corpus-cross-cog-primitives}

八個單一 cog 原語（[Capability](./capability.md)、[Boundary](./boundary.md)、[Composition](./composition.md)、[Lifecycle](./lifecycle.md)、[Foundation](./foundation.md)、[Tier](./tier.md)、[Stratum](./stratum.md)、[Shape](./shape.md)）描述了*單一 cog* 的架構意圖。然而有些架構缺陷並非單一 cog 的問題：它們僅在兩個或更多 cog 組合時才會顯現。**語料庫原語（corpus primitives）** 即是用於執行這類跨 cog 檢查的機制。

本頁補齊了原語目錄的最後一塊拼圖。當單一 cog 原語回答「*這個* cog 長什麼樣子？」時，語料庫原語回答的是「*整張 cog 圖*合在一起長什麼樣子？」

## 1. 為何需要獨立的原語 {#1-why-a-separate-primitive}

單一 cog 的 `@arch_module(...)` 檢查會在該 cog 自身的編譯期間觸發 — 檢查權能紀律、生命週期完整性，以及架構缺陷的 46 個模式目錄（`AP-001`..`AP-046`）。但單靠一個 cog 本身無法得知以下事情：

- 它的 `composes_with` 鏈是否形成了多跳循環。
- 它所宣稱的基礎是否與它能遞移到達的每一個 cog 都*一致*。
- 它 `requires` 的權能是否由語料庫中其他地方的某個 cog 所 *`exposes`*（或已註冊為外部權能）。
- 是否有相距兩跳以上的某個 cog 將生命週期退步至低於此 cog 所宣稱的等級。

上述每一項皆是整張組合圖的湧現性質（emergent property）。ATS-V 透過 `@arch_corpus(...)` 屬性結構描述與 `verum_kernel::arch_corpus::verify_corpus`（由核心測試以及透過 `arch_probe` 執行的 `verum audit --arch-discharges` 驅動測試）來建立這些性質的模型，並搭配全語料庫 CLI 走訪器 `verum audit --arch-corpus`。（目前 `parse_arch_corpus` 尚未有編譯器／CLI 呼叫端，且 `verum audit --arch-corpus` 是對已註記模組執行單一 cog 反模式引擎，而非直接呼叫 `verify_corpus`。）Verum 端表面位於 [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr)；核心端實作則位於 [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs)。

## 2. 四項標準語料庫不變量 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

名冊大小釘選為剛好 **4** 項（Verum 端由 `corpus_invariant_roster_size_invariant()` 強制執行，核心端由 `architectural_pin_4_invariants_in_canonical_list` 強制執行；參閱 [跨端釘選](../cross-side-pin.md)）。

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 邊的遞移閉包必須是一張有向無環圖（DAG）。這是語料庫層級而非單一 cog 層級的性質，因為循環偵測需要整張圖：cog `A` 宣告與 `B` 組合的本機資訊，並不包含 `B`（或 `B` 的遞移閉包）是否能回頭抵達 `A` 的資訊。

核心會從每個 cog 出發，對 `composes_with` 圖執行深度優先循環偵測（`check_no_circular_dependencies`），並回報一個 `CorpusViolation`，於 `affected_cogs` 中列出所有參與循環的 cog（涵蓋直接自循環與多跳環狀循環）。

**注意**：單一 cog 缺陷 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) 係針對所提供的 `composes_graph` 檢查個別 cog 是否參與循環；`NoCircularDependencies` 則將語料庫中所有循環的 cog 彙總為單一語料庫層級的報告。

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

語料庫中的每一對 cog `(A, B)` 都必須處於相容的基礎之上：

- 若 `A.foundation == B.foundation`，則該對自然一致。
- 若 `A.foundation` 在標準包含關係 `Mltt → Cic` 與 `Hott → Cubical` 下直接被 `B.foundation` 包含（或反之），則該對無需橋接器即為一致。
- 否則，`check_foundation_consistency` 會回報一筆 `CorpusViolation`（它會跨語料庫形狀檢查相等性與直接涵攝關係，而不會查閱 `foundation_bridges` 或 `@framework(...)` 標記；明確的橋接器則是為人工與框架公理稽核記錄該邊界）。

若缺乏橋接器，在 `A` 的基礎中有效的精化條件可能在 `B` 的基礎中產生不相容的求值結果。直接同儕不相符會觸發 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)；多跳鏈則透過遞移同儕走訪器（§5）觸發 [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)。

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

語料庫中沒有任何 cog 可以宣告 `stratum: MsfsStratum.LAbs`。`LAbs` 是被 AFN-T α（MSFS 定理 5.1）排除的空絕對邊界 — 具生產力的 cog 永遠不可宣稱此階層。單一 cog 缺陷 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 會捕捉本機宣告；`NoLAbsClaim` 則是它在登錄檔中跨每個 cog 的語料庫閘道安全網鏡像。

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

對於語料庫中的每個 cog `A`，`A.requires` 的每一項都必須至少滿足下列其中之一：

- 語料庫中有某個 cog `B` 暴露了相符的權能（`B.exposes` 包含它）。
- 該權能是一個自訂權能，且其標籤出現於基準標準權能本體論 [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr) 中（`ATS_V_CANONICAL_CAPABILITIES`，7 個基準項目：`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`，其中 `config_admin` 與 `kernel_intrinsic` 設定了 `transfers_privilege: true`）。

若無閉包，語料庫即存在*未滿足的需求* — 某個 cog 請求了一項既無任何同儕 cog 對外暴露、也未在基準本體論中註冊為外部權能的權能。

## 3. 結構化診斷型別 {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

在 Rust 核心端（`verum_kernel::arch_corpus::CorpusViolation`），第一個欄位名為 `invariant: CorpusInvariant`。`CorpusReport` 則是彙總後的結果。空的 `violations` 串列代表語料庫通過了所有四項不變量：

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

`core.architecture.corpus` 中的配套純資料輔助函式包含 `corpus_invariant_tag`、`corpus_invariant_name`、`corpus_invariant_full_list`、`corpus_invariant_roster_size_invariant` 與 `corpus_report_empty`。在 CLI 上，`verum audit --arch-corpus` 會執行全語料庫的跨 cog 分析，並在發現違規時以非零結束碼退出。

## 4. 註記 — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` 用於註記單一 cog，而 `@arch_corpus(...)` 則是多 cog 執行檔或程式庫的根層級屬性結構描述。核心剖析器（`verum_kernel::arch_parse::parse_arch_corpus` — 目前由核心單元測試驅動驗證，尚未接線至編譯器或 CLI 驅動程式）會將兩個可選具名欄位剖析至 `verum_kernel::arch::ArchCorpusAttr`：

- **`invariants`** — `List<CorpusInvariant>`，選取要檢查的不變量（省略或傳入 `[]` 預設會啟用所有四項基準不變量）。
- **`foundation_bridges`** — 由二元素 `(peer_cog, framework_corpus_label)` 元組構成的串列，用於授權所指名同儕進行跨基礎組合。

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

傳入未辨識的欄位名稱給 `@arch_corpus(...)` 會產生 `ArchParseError.UnknownField`。當省略 `invariants` 時，預設會套用完整的 4 項標準不變量名冊。

## 5. 遞移同儕走訪器（AP-019 / AP-024） {#5-transitive-peer-walker-ap-019-ap-024}

46 個模式目錄中有兩項反模式執行**多跳（multi-hop）**語料庫分析 — 當長度 `≥ 2` 的 `composes_with` 鏈抵達違反述詞的 cog 時便會觸發，藉此補強單跳檢查 `AP-005` 與 `AP-009`：

| 反模式 | 述詞（深度 ≥ 2） | 解析器 |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` 且兩者互不直接包含 | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 沿鏈存在 `peer.lifecycle.rank() < start.lifecycle.rank()` | `resolve_transitive_lifecycle_regressions` |

共用的圖論原語位於 [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)，是一個暴露 `for_each_transitive_peer` 的深度優先走訪器：

| 參數 | 角色 |
|-----------|------|
| `start`    | 起始 cog 名稱（`&str`）。 |
| `registry` | cog 形狀登錄檔（`&BTreeMap<String, Shape>`），以名稱為鍵。 |
| `visit`    | 針對每個可到達的同儕呼叫一次的回呼函式，回傳 `ControlFlow<()>`。 |

走訪器會針對深度 `≥ 1` 的每個可到達 cog 發出 `PeerVisit { path, shape }`（不會發出 `start` 本身），其中 `path` 記錄從 `start` 到所走訪 cog（含兩端）的鏈。各個反模式解析器會依據 `visit.depth() >= 2` 進行篩選（等價於 `path.len() >= 3`，因為深度 1 已由 `AP-005` 與 `AP-009` 涵蓋）。

### 5.1 為何採用共用走訪器 {#5-1-why-a-shared-walker}

將深度優先搜尋（DFS）走訪、循環去重與深度邊界限制整合進單一核心模組，可防止多跳檢查之間產生分歧：

- **一致的循環語意** — 每個遞移檢查器皆共用相同的已走訪集合（visited-set）去重邏輯。
- **共用的深度上限** — 單一 `MAX_TRANSITIVE_DEPTH` 常數限制所有遞移走訪。
- **單一重用點** — 額外的多跳檢查（例如多跳 `AP-022 CapabilityLaundering` 分析）皆建基於 `for_each_transitive_peer` 之上，無需重複撰寫 DFS 邏輯。

### 5.2 循環防護 {#5-2-cycle-prevention}

`composes_with` 圖應為無環圖（`AP-003` 與 `NoCircularDependencies` 會強制執行無環性）。然而在 `AP-003` 尚未觸發或登錄檔僅部分填充時，走訪器仍會防範循環：每個已走訪的 cog 名稱會記錄於 `BTreeSet<String>` 中，重新走訪任何已見過的 cog 時會立即短路返回。

### 5.3 深度上限 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` 會在對抗性或退化圖上限制遞迴深度。當 `path.len() >= MAX_TRANSITIVE_DEPTH` 時，走訪器會停止沿該分支繼續向下走訪，並接續其餘部分的走訪而不發出更深層的造訪。

## 6. 跨基礎橋接器 — `@framework(...)` {#6-cross-foundation-bridges-framework}

當語料庫混用彼此不具備標準包含關係的基礎時（例如 `Foundation.ZfcTwoInacc` 與 `Foundation.Cic`），橋接引用會透過 `@framework(bridge_corpus, "...")` 記錄在橋接宣告上，而跨層級轉移則使用專用的 `@bridge_tier(from: ..., to: ...)` 屬性：

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| 屬性／變體 | 卸載／標記對象 | 備註 |
|---|---|---|
| `@framework(bridge_corpus, "...")` | 基礎橋接引用 | 由 `verum audit --framework-axioms` 列舉；指名所引用的詮釋函子，而不於核心中重新證明（不會抑制 `AP-005` / `FoundationConsistency`） |
| `@arch_corpus(foundation_bridges: [...])` | 語料庫層級 `(peer_cog, corpus_label)` 橋接串列 | 由 `verum_kernel::arch_parse::parse_arch_corpus` 剖析（已經核心單元測試；尚未接線至編譯器／CLI 檢查） |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | 跨層級呼叫註記 | 由 `verum_kernel::arch_parse::parse_bridge_tier` 剖析（`check_tier_mixing` 尚未查閱） |
| `@framework(ats_v, "...")` | ATS-V 核心卸載引用 | 記錄核心端的卸載合約 |

`@framework(...)` 標記會以透明方式記錄可信邊界，讓稽核人員（或位於 [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 下的外部證明產物）能透過 `verum audit --framework-axioms` 與 `verum audit --foundation-profiles` 審查每一項跨基礎承諾。

## 7. 使語料庫閉合的單一 cog 紀律 {#7-per-cog-discipline-that-closes-the-corpus}

數項單一 cog 的 ATS-V 註記雖然宣告的是單一 cog 的事實，但對語料庫檢查而言卻是承重（load-bearing）關鍵：

| 單一 cog 宣告 | 消耗該宣告的語料庫閉包 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` 圖邊與遞移同儕走訪器 |
| `foundation: F` | `FoundationConsistency` 成對檢查與 `AP-019` |
| `stratum: S` | `NoLAbsClaim` 篩選器（拒絕 `LAbs`） |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` 生產者／消費者配對 |
| `lifecycle: L` | `AP-024` 遞移生命週期退步鏈分析 |

這正是 ATS-V 的槓桿效應所在：每一項單一 cog 宣稱皆直接饋入語料庫層級的不變量。個別 cog 僅宣告其本機的 `ModuleShape`；語料庫檢查器則從登錄檔推導出跨 cog 性質。

## 8. 與 @arch_module 組合 {#8-composition-with-archmodule}

多 cog 語料庫中的每個 cog 透過 `@arch_module(...)` 宣告其單一 cog 意圖；語料庫根目錄則透過 `@arch_corpus(...)` 宣告跨 cog 紀律。兩者*透過彙總*進行組合：

```verum
// 單一 cog（語料庫中的每個 cog 皆有一份）
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// 語料庫根目錄（每個執行檔／程式庫一份）
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

在編譯期間，ATS-V 階段會針對每個模組執行 `verum_kernel::arch_phase::run_arch_phase_one_with(...)`，產生帶有穩定 `ATS-V-AP-NNN` 代碼的 `AntiPatternViolation` 診斷訊息。在核心語料庫層級，`verum_kernel::arch_corpus::verify_corpus(...)`（由 `verum audit --arch-discharges` 底下的 `arch_probe` 以及核心單元測試驅動驗證）會對形狀登錄檔評估所有四項 `CorpusInvariant` 檢查，並發出帶有不變量標籤（`"no_circular_dependencies"`、`"foundation_consistency"`、`"no_l_abs_claim"` 或 `"capability_closure"`）的結構化 `CorpusViolation` 記錄。

## 9. 稽核套件整合 {#9-audit-bundle-integration}

單一 cog 與跨 cog 檢查皆透過 `verum audit` 呈現：

- **`verum audit --arch-corpus`** 會走訪每個帶有註記的 `.vr` 檔案，將已解析的 `mount` 邊彙總至 `composes_graph`，連同已掛載同儕、同儕層級／基礎／生命週期與遞移同儕解析執行反模式檢查器（不會呼叫 `verify_corpus`，也不會填入尚未接線的主體走訪欄位），並寫出 `target/audit-reports/arch-corpus.json`。
- **`verum audit --arch-discharges`** 會分派 20 個 ATS-V 核心卸載內建函式（包含透過 `arch_probe` 執行 `verify_corpus` 的 `kernel_arch_corpus_verify`），並寫出 `target/audit-reports/arch-discharges.json`。
- **`verum audit --bundle`** 會執行稽核閘道套件，並在 `target/audit-reports/bundle.json` 中記錄與該次執行綁定的診斷資訊。

一份無誤的 `CorpusReport`（`corpus_report_is_load_bearing(r) == true`）以及 `verum audit --arch-corpus` 零違規，即確立了受檢查的跨 cog 架構性質。

## 10. 自我套用 — 語料庫自我型別檢查 {#10-self-application-the-corpus-types-itself}

`core.architecture.corpus` 這個 cog *本身*即宣告了 `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`。包含語料庫檢查器的語料庫，正是由語料庫檢查器本身進行檢查。這便是[自我套用](../self-application.md)紀律：ATS-V 使用提供給使用者程式碼的同一套機制，對自身的實作進行型別檢查。這四項標準不變量同樣適用於 `core.architecture.corpus`，就如同適用於任何使用者 cog 一樣：

- **`NoCircularDependencies`** — `core.architecture.corpus` 不會與任何會遞移重新匯入它自身的對象組合。
- **`FoundationConsistency`** — `core.architecture.corpus` 的每個遞移同儕皆使用 `ZfcTwoInacc`。
- **`NoLAbsClaim`** — `core.architecture.corpus` 宣告 `LFnd`，而非 `LAbs`。
- **`CapabilityClosure`** — `core.architecture.corpus` 不需要任何未產生的權能。

## 11. 交叉參考 {#11-cross-reference}

- [反模式目錄總覽](../anti-patterns/overview.md)
- [Capability 原語 — AT-1 本體論](./capability.md)
- [跨端釘選測試](../cross-side-pin.md)
- [運作化表面](../operationalisation.md)
- [自我套用](../self-application.md)
- [對抗式威脅模型化](../red-team.md)
