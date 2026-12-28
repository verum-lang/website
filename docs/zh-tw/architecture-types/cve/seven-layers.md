---
sidebar_position: 5
title: "CVE — 七個層級（L0 .. L6）"
description: "相同的三個 CVE 問題在物件、證明、方法、基礎、形態、溝通與框架層級會給出不同的答案。七層分層結構組織了 Verum 的稽核閘道。"
slug: "/zh-tw/docs/architecture-types/cve/seven-layers"
locale: "zh-tw"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — 七個層級（L0 .. L6） {#cve-seven-layers-l0-l6}

## 文件 CVE 自我套用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[D]` 七層分層結構的定義（層級定義於此處；修訂則透過[架構修訂編年史](./architectural-revisions.md)進行）。

CVE 框架提出三個問題：*可構造？可驗證？可執行？* 在不同抽象層級對*同一個產物*提出這些問題，會得出不同的答案——而且必須將各層級明確區分，以避免範疇錯誤（category error）。

分層具有操作上的意義：某一層級的 CVE 閉包檢查會使用一組工具，另一層級則使用另一組工具。**混淆層級**是潛藏於*「斷言究竟位於哪一個層級」*之模糊地帶中的典型隱蔽缺陷來源。七層集合是一個**工作集（working set）**，它在每種操作工具所處理的產物型別之間提供了乾淨的區隔；較粗的分層會將不同工具類別混雜在同一層內，而較細的分層則會產生跨層重複。這項選擇是操作性的，而非教條；當系統性觀測顯示現有分層會產生跨層滲漏或工具重複時，層級數量的修訂會透過[架構修訂編年史](./architectural-revisions.md)加以登記。

Verum 將 CVE 的應用分層為**七個層級**，即 L0 至 L6。每一個稽核閘道皆針對特定層級運作；`verum audit --bundle` 負責編排已配置的閘道並記錄逐閘道的執行診斷資訊，同時不混淆各層級專屬的義務（請參閱下方 §9）。

本頁說明這七個層級、每個層級所問的問題，以及在哪個層級由哪個稽核閘道運作。

## 1. 七層一覽 {#1-the-seven-layers-at-a-glance}

| 層級 | CVE 問題的主體 | 發問範例 |
|---|---|---|
| **L0** | 物件本身 — 程式碼、值、定理陳述 | 「`add(2, 3) = 5` 是否滿足 C-V-E？」 |
| **L1** | 證明 — 證明項或證明憑證 | 「`add(2, 3) = 5` 的*證明*是否滿足 C-V-E？」 |
| **L2** | 證明方法 — 策略（tactic）／驗證方略 | 「所採用的*策略*是否滿足 C-V-E？」 |
| **L3** | 證明方法的基礎 — 後設理論 | 「ZFC + 2-不可達基數 是否滿足 C-V-E？」 |
| **L4** | 承載證明的架構形態 | 「該 cog 的 `Shape` 是否滿足 C-V-E？」 |
| **L5** | 將證明傳達給讀者的方式 | 「該稽核報告是否滿足 C-V-E？」 |
| **L6** | 框架本身 — 將 CVE 套用於 CVE | 「CVE 是否滿足 C-V-E？」 |

每一個稽核閘道皆有其所屬層級。未經正規化即將某閘道的判定與不同層級的閘道混合使用，是一種範疇錯誤。

## 2. L0 — 物件 {#2-l0-the-object}

**主體：** 攸關正確性的產物本身——函式主體、值、定理陳述或組態常數。

**C 問題：** 該產物是否有構造子——是否存在能產生它的程序？

**V 問題：** 該產物是否有檢查——是否存在能驗證它的程序？

**E 問題：** 該產物是否能化約為可執行程式碼？

**此層級的稽核閘道：** `verum check` 與 `verum verify` 運作於 L0。型別檢查器確認 C；形式驗證引擎檢查 V；AOT 編譯器確認 E。

**範例：** 一個位於付款處理 cog 中的 `@verify(formal)` 函式。L0 問的是：*這個函式是否具備可構造的定義、可形式檢查，且可進行 AOT 編譯？* 編譯器會回答這三個問題。

## 3. L1 — 證明 {#3-l1-the-proof}

**主體：** 不是產物本身，而是它的證明——證明項、證明憑證、核心消解見證。

**C 問題：** 該證明是否具有可構造的證明項？

**V 問題：** 該證明項是否可重新檢查？

**E 問題：** 該證明項是否化約為一個（通常為無操作 no-op 的）計算產物？

**此層級的稽核閘道：** `verum audit --kernel-recheck` 會走訪專案模組集中每一個可由核心重檢的項目，並針對可信基礎重新檢查其證明項。

**為何此層級有別於 L0：** 一個函式在 L0 上可能是正確的（函式主體正確），但卻未交付明確的證明（L1）。一個函式也可能擁有證明（L1 的 C 為正向），但核心並未將其重檢（L1 的 V 缺席）。

## 4. L2 — 證明方法 {#4-l2-the-proof-method}

**主體：** 證明是*如何*產生的——所使用的策略（tactic）、驗證後端或合成搜尋（synthesis search）。

**C 問題：** 該策略是否具有可構造性？

**V 問題：** 該策略的輸出是否能獨立於特定搜尋引擎而重新檢查？

**E 問題：** 該策略是否可執行？

**此層級的稽核閘道：** `verum audit --kernel-soundness` 檢查規則清單漂移，並在 `target/audit-reports/kernel-soundness/` 下為 **Coq**（`kernel_soundness.v`）與 **Lean 4**（`KernelSoundness.lean`）產出抽象規則模型檔案（另透過 `--external-prover-replay` 驅動外部證明器）；`verum smt-stats` 讀取由 `verum build` 持久化的工作階段路由遙測資料（`smt-stats.json`；`check` 與 `verify` 子指令目前尚未呼叫 `smt_stats::persist_stats`），並回報目標數、結果、匿名化的方略分派（`Single-engine routing`、`Parallel (thorough)`、`Cross-validated`）以及逐理論分類統計。

**為何此層級有別於 L1：** 即使原本產生證明的驗證後端（L2 的 E 為正向）已不再可用，證明憑證（L1）依然可以獨立重新檢查（L1 的 V 為正向）。若搜尋後端更換，L1 的判定不受影響，而 L2 的判定則會改變。

## 5. L3 — 後設理論 {#5-l3-the-meta-theory}

**主體：** 證明方法之所以健全所依賴的後設理論基礎——ZFC、ZFC + N 個不可達基數（inaccessibles）、HoTT 等。

**C 問題：** 該後設理論本身是構造性的（例如 CIC），還是古典的（例如 ZFC + LEM）？

**V 問題：** 該後設理論的一致性是否能從更強的系統中獲得證明？

**E 問題：** 該後設理論是否允許程式萃取？

**此層級的稽核閘道：** `verum audit --reflection-tower` 檢視四個具名的反射階段（`Base`、`StableUnderUniverseAscent`、`BoundedByOneInaccessible`、`AbsoluteBoundaryEmpty`）並發出結構性診斷資訊（`proof_status: "structural_only"`、`load_bearing: false`、零個證明消解——定理證明需要繫結陳述的重播）。`verum audit --framework-axioms` 則枚舉對外部語料庫的每一處 `@framework(...)` 引用。

**為何此層級有別於 L2：** 一個策略（L2）可能在內部使用排中律（LEM）；LEM 的健全性屬於 L3 的問題（後設理論是否接納它？），而非 L2 的問題（該策略是否能執行？）。

## 6. L4 — 架構形態 {#6-l4-the-architectural-shape}

**主體：** cog 的 `@arch_module(...)` 形態（Shape）——其權能、生命週期、基礎、層級（tier）、階層（stratum）與 CVE 宣告。

**C 問題：** 該 Shape 是否已獲得可構造的實現？

**V 問題：** 架構型別檢查器是否接納該 Shape 與主體相符？

**E 問題：** 該 Shape 在編譯時期是否能乾淨地擦除（erase），不殘留執行時期產物？

**此層級的稽核閘道：**

- `verum audit --arch-discharges` 分派 `audit.rs` 中的 20 個 ATS-V 核心內建原語（intrinsics）（對應 28 個條目的 `ARCH_CLAIMS` 名冊與包含 46 個模式的目錄 `AP-001`..`AP-046`）。
- `verum audit --arch-corpus` 與編譯器的 `phase_ats_v` 會針對整個專案中已標註的 cog，依據這套包含 46 個模式的目錄中已接線的子集進行檢查（逐 cog 宣告、推導出的權能、mount 邊界循環、對等基礎／生命週期檢查以及證明誠實性規則；尚未接線的核心謂詞仍透過 `arch_probe` 與核心測試來執行驗證）。
- `verum audit --counterfactual` 在 11 項指標基準上執行包含五個條目的反事實健全性測試電池。
- `verum audit --adjunctions` 驗證四個標準重構伴隨函子（refactoring adjunction）識別器。

**為何 L4 具獨特地位：** L4 是架構承諾與 cog 主體交會之處。通過 L4 結構性檢查可確認已宣告的形態與反模式述詞彼此一致——但它並不會消解 L0/L1 定理的證明義務，且 `verum audit --bundle` 會明確設定 `l4_load_bearing: false`（請參閱下方 §9）。

## 7. L5 — 溝通 {#7-l5-the-communication}

**主體：** 判定結果如何傳達給讀者——稽核 JSON 輸出、LSP 懸停文字、診斷訊息。

**C 問題：** 該報告是否可構造地產生？

**V 問題：** 該報告是否自洽（符合綱要驗證、欄位彼此交互參照）？

**E 問題：** 該報告在「可被下游工具解析」的意義下是否可執行？

**此層級的稽核閘道：** 每個稽核子指令皆會在 `target/audit-reports/` 下產出帶有版本的 JSON 報告；下游消費者則依據每份報告明確的 `schema_version` 與證明權威欄位進行分派處理。

**為何此層級重要：** 一個專案可能通過了 L4 檢查，卻產出不一致的稽核 JSON（遺漏欄位、丟失作用域限定詞）。L5 捕捉的是報告與綱要錯誤，而非物件層級的錯誤。

## 8. L6 — 框架本身 {#9-l6--the-frame-itself}

**主體：** 將 CVE 套用於 CVE。*CVE 框架本身是否滿足 C-V-E？*

**C 問題：** 此框架能否在程式碼中實現？（可以——Verum 的 `Lifecycle` 列舉、稽核分派器、閘道執行器。）

**V 問題：** 此框架是否允許重新檢查？（可以——跨端釘選測試檢查 `core/architecture/*.vr` 與 `crates/verum_kernel/src/arch*.rs` 之間的變體、符號與輔助函式對齊。）

**E 問題：** 此框架是否可執行？（可以——每一個稽核閘道皆為可執行的子指令。）

**此層級的治理：** L6 語域禁用原則作為稽核宣稱與編年史的表達審查準則，並在型別系統層級輔以 CVE 表達衛生區段（`AP-033`..`AP-040`）。`verum audit --bundle` 執行已配置的執行診斷（`l4_load_bearing: false`），但並不實作自動化的通用 L6 自我套用證明（請參閱[表達衛生 §3](./articulation-hygiene.md#3-the-l6-audit-gate)）。

## 9. L4 承重宣稱 {#9-the-l4-load-bearing-claim}

七個層級描述了各自獨立的義務；單憑行程成功結束（exit）並不能消解這些義務。`verum audit --bundle` 會發出繫結於該次執行的診斷資訊，並將 `l4_load_bearing` 設為 `false`。它既不會將遺留產物匯入作為當前證據，也不會證明關於所有語料庫層級的通用宣稱。證明的接納需要針對每一項義務提供精確的陳述、假設與經檢查的見證。請參閱[原生重播](../../tooling/native-proof-replay.md)。

## 10. 為何需要分層？ {#10-why-a-stratification-at-all}

一個自然的質疑是：*「如果每個層級都問相同的三個問題，為何不乾脆扁平化？」* 原因如下：

1. **不同層級有不同的判定結果。** 一個函式在 L0 上可能是健全的（函式主體正確），但在 L1 上卻缺乏經過重檢的證明憑證。扁平化會抹除這項區別。
2. **不同層級有不同的閘道。** 每個閘道的輸入與輸出皆具層級專屬特性。扁平化的框架將無法知道如何結合 `--kernel-recheck`（L1）與 `--arch-discharges`（L4）。
3. **不同層級有不同的責任歸屬。** L0 是開發者的責任；L1 是驗證器的責任；L3 是後設理論的責任；L6 是框架設計者的責任。扁平化會混淆責任歸屬。

如同導言所述及[架構修訂編年史之缺陷 6](./architectural-revisions.md#first-entry) 所記錄，七層分層是一個操作性的**工作集（working set）**而非教條：它讓這些工具類別與責任維持乾淨的分離，且當觀測到系統性的跨層滲漏或工具重複時，層級數量仍可透過編年史加以修訂。

## 11. 映射到通用 CVE 架構分層 {#11-mapping-to-the-universal-cve-architecture-stratification}

> **章節宣告。** `FormalAnchoring`：`CurryHowardLawvere` — 通用分層以 CHL 範疇論術語框定。`Substrate`：`AnalyticDecompositional`。`Lifecycle`：`[D]` 定義（定義此映射；而非定理）。

上述 Verum 七層是通用七層 CVE 架構分層的**操作性精煉（operational refinement）**。通用分層適用於每一個知識系統（數學理論、科學語料庫、法律系統、神經網路架構），依抽象層級區分七類物件：

| 通用 CVE 層級 | 物件類別 | 棲息於此的內容 |
|---|---|---|
| **CVE-L0 — 物件（Object）** | 具備主題內容的具體宣稱 | 定理、定義、附帶已檢查規格的可執行程式、具明確預測的物理模型、現行法律、權重固定的已訓練模型 |
| **CVE-L1 — 後設語言（Meta-language）** | *關於* L0 物件的宣稱 | 後設定理（哥德爾、塔斯基、勞維爾）、形式系統分類、不可能定理（no-go theorems）、演算法學習極限定理 |
| **CVE-L2 — 方法論（Methodological）** | 產生 L0/L1 的協定 | [七符號狀態分類法](./seven-symbols.md)、表達衛生、已宣告目的規範、程式碼審查協定、同儕審查標準 |
| **CVE-L3 — 後設方法論（Meta-methodological）** | 建構 L2 的規範 | 架構修訂程序、修訂編年史、針對尚未存在學科的前瞻性規格 |
| **CVE-L4 — 架構（Architectural）** | CVE 本身的形式錨定 | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure)、米田不變性（Yoneda-invariance）、平行領域錨定（自動機理論、控制理論、分散式協定、函式系統、制度設計） |
| **CVE-L5 — 結構（Structural）** | 語料庫層級的不變量 | 可再生性、反脆弱性、極小性、分層存取、作為語料庫屬性的稽核編年史 |
| **CVE-L6 — 反哲學（Anti-philosophical）** | 結構性語域禁止規範 | 本體論宣告、將傳統訴求作為正當理由、現象學訴求、權威訴求、詮釋性姿態（請參閱[表達衛生](./articulation-hygiene.md)） |

這兩種分層是同一條架構律的**相容精煉**：

| Verum 層級 | 其所運作於其中的通用 CVE 層級 | 關係 |
|---|---|---|
| Verum L0（物件 — 程式碼、值、定理陳述） | CVE-L0 | 具體宣稱的精煉 |
| Verum L1（證明項／憑證） | CVE-L0 | 具體宣稱的精煉（證明本身亦是一個物件） |
| Verum L2（證明方法 — 策略／驗證方略） | CVE-L2（方法論） | Verum 的策略即是一種方法論協定 |
| Verum L3（後設理論） | CVE-L4（架構） | 後設理論屬於形式錨定的一部分 |
| Verum L4（架構形態） | CVE-L4（架構） | 名稱相符：Verum 的形態即是架構律的操作化 |
| Verum L5（稽核報告） | CVE-L5（結構） | 該報告即是一個語料庫層級的結構產物 |
| Verum L6（框架本身） | CVE-L6（反哲學） | 名稱相符：CVE 對自身的自我套用 |

兩種分層在 L4 上皆對齊為*架構形態*層；逐閘道架構診斷會將 L4 形態檢查與 L0/L1 證明重播分開回報，而 `verum audit --bundle` 會保留 `l4_load_bearing: false`，確保診斷摘要永不與形式證明混淆。其他層級上的差異僅屬於呈現慣例，而非架構上的分歧。

對於大多數 Verum 工程工作而言，本地分層是操作上的慣用詞彙；對於跨領域的 CVE 架構工作（例如將 CVE 套用於非 Verum 知識系統）而言，通用映射則為標準依據。

## 12. ATS-V 自身的 L0..L7 子層級 — 釐清 {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V 使用*內部子層級* L0..L7（例如 L0 架構原語、L1 cog 層級標註、L2 跨 cog 檢查、L3 目錄模式等）來組織自身的實作。這些子層級*完全位於* CVE-L4 之內——它們是架構形態層在實作層級上的粒度劃分。

命名上的衝突透過前綴來消除歧義：

- 討論通用 CVE 框架時，加上 `CVE-Ln` 前綴：CVE-L0、CVE-L4、CVE-L6。
- 討論 Verum 的驗證堆疊（本頁的主要分層）時，加上 `Verum-Ln` 前綴：Verum-L0、Verum-L4（依名稱對應至 CVE-L4）。
- 討論 ATS-V 的內部組織（位於 Verum-L4 = CVE-L4 內的子層級）時，加上 `ATS-V-Ln` 前綴：ATS-V-L0、ATS-V-L4。

未加前綴而混用這些慣例的文件，屬於 L6 表達衛生檢查的候選對象——即 CVE 表達衛生（`CveAh`）區段中的 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)。

## 13. 交互參照 {#13-cross-references}

關係標記依[三軸 §5](./three-axes.md#5-cross-references) 所引入之慣例：

- *frame:* [CVE 概觀](./overview.md) — 通用 CVE 架構律。
- *frame:* [三軸](./three-axes.md) — 本分層所組織的 C/V/E 軸線。
- *refinement:* [七種組態](./seven-configurations.md) — 特化相同軸線的真值表。
- *refinement:* [七個標準符號](./seven-symbols.md) — 特化相同軸線的符號分類法。
- *specialisation:* [表達衛生](./articulation-hygiene.md) — 位於最頂層的 CVE-L6 語域禁用規範。
- *operationalisation:* [稽核協定](../audit-protocol.md) — 結合跨層診斷的閘道執行器。
