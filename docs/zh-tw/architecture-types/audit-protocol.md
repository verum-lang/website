---
sidebar_position: 13
title: "稽核協定 — 執行各閘門"
description: "如何執行、解讀與封存架構稽核閘門。包含套組聚合器、各閘門語意，以及雙重裁決介面。"
slug: "/zh-tw/docs/architecture-types/audit-protocol"
locale: "zh-tw"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# 稽核協定 — 執行各閘門 {#audit-protocol-running-the-gates}

ATS-V 的編譯期機制會發出診斷；**稽核協定（audit protocol）**則是將這些診斷轉換為可供簽核存檔報告的執行期工作流程。此協定圍繞單一 CLI 介面（`verum audit ...`）運作，具備一組可組合為頂層**套組聚合器（bundle aggregator）**的閘門。

本頁說明：

1. 稽核閘門目錄及每個閘門驗證的內容。
2. 套組聚合器及其證據的適用範圍。
3. 如何解讀 JSON 輸出、將其封存，並整合至 CI。
4. 雙重裁決介面（面向開發者的摘要＋面向稽核員的細節）。

## 0. 透過宣告 Purpose 實現終止性 {#purpose-termination}

樸素的稽核沒有內建的終止準則：每次檢查都可能發現可精進之處，使協定漂移至無止盡的打磨。依 [CVE — 透過宣告 Purpose 終止稽核](./cve/overview.md#purpose-disclosure)所述，稽核會相對於每個產物的**宣告目的（declared purpose）**封閉——亦即該產物建構所服務的角色，並於 K/V/E 軸上設定明確門檻。

Verum 端的 `Shape.declarations.purpose: Maybe<Purpose>` 承載此項宣告：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

當每個產物的組態皆滿足其宣告的門檻時，稽核即告**完成**。對沒有宣告 `Purpose` 的 Shape 執行嚴格模式呼叫，是典型的 [`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037) 語域衝突：稽核缺乏終止準則而退化為永無止境的批判。

**每一輪稽核的四項功能**（依 [CVE — 透過宣告 Purpose 終止稽核](./cve/overview.md#purpose-disclosure)）：

1. **區分（Differentiating）** — 判定產物在哪些軸向上已封閉、在哪些軸向上尚未封閉。
2. **目標導向（Goal-directing）** — 將觀察到的組態與宣告的門檻進行比較。
3. **轉譯（Translating）** — 將觀察到的缺陷轉換為三種行動之一：補充（行動 A）、降級（行動 B）、刪除（行動 C）。
4. **終止（Terminating）** — 發出「稽核完成」或「需要下一輪」的裁決。

第四項功能正是區分稽核與永恆批判的關鍵。若缺少明確的終止功能，前三項便只會空轉。

## 1. 稽核閘門目錄 — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` 將每個閘門公開為旗標。閘門旗標透過互斥的 `if / else if` 鏈分派（每次呼叫執行一個閘門；僅 `--format`、`--backend`、`--strict`、`--docker`、`--no-coord`、`--details` 與 `--direct-only` 等修飾旗標可與閘門搭配使用）。目錄將其閘門組織為八個頻帶：

### 1.1 核心健全性頻帶 {#1-1-kernel-soundness-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--kernel-rules` | 可信基底推論規則清單（每條規則一列，附引用來源） | stdout (`--format plain\|json`) |
| `--kernel-recheck` | 針對可信基底重新檢查專案中的每一個定理 | stdout (`--format plain\|json`) |
| `--kernel-soundness` | 抽象規則清冊、各後端涵蓋率與 Lean / Coq 綱要檔案 | `kernel-soundness/`（多檔案） |
| `--trust-extension-report` | 依規則快照，將每條核心規則依解除／引用狀態分類 | `trust-extension/report.json` |
| `--external-prover-replay` | 透過 Lake（Lean 4）、`coqc`（Coq/Rocq）與 Isabelle 執行核心健全性綱要目錄；支援 `--backend` 與 `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | 針對標準測試組進行逐憑證 Rust ↔ Lean `ReferenceChecker` 一致性檢查 | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | `kernel_v0` Verum 自託管資訊清單與檔案系統之比對 | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | 核心內建函式註冊表——每一個 `kernel_*` 分派條目 | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | 內建函式證據清冊；結構狀態與零筆證明解除 | `kernel-discharged-axioms.json` |
| `--differential-kernel` | 三槽位核心一致性（`proof_checker`、`proof_checker_nbe`、`kernel_v0`） | `differential-kernel.json` |
| `--differential-kernel-fuzz` | 針對核心註冊表的變異性質模糊測試器（fuzzer） | `differential-kernel-fuzz.json` |
| `--reflection-tower` | 已宣告的足跡與有限反射診斷，無定理重播 | `reflection-tower.json` |
| `--codegen-attestation` | 逐 Pass 程式碼生成核心解除狀態（6 個程式碼生成 Pass） | `codegen-attestation.json` |

### 1.2 ATS-V（架構型別）頻帶 {#1-2-ats-v-architectural-types-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--arch-discharges` | 46 模式反模式目錄與 20 個 ATS-V 核心內建函式 | `arch-discharges.json` |
| `--arch-coverage` | 註記密度＋遺漏 Shape 報告 | `arch-coverage.json` |
| `--arch-corpus` | 依 Lifecycle 分類的已註記 cogs 清冊 | `arch-corpus.json` |
| `--counterfactual` | 針對 Shapes 的非破壞性情境測試組（battery） | `counterfactual.json` |
| `--adjunctions` | 架構伴隨偵測（4 個標準對） | `adjunctions.json` |
| `--yoneda` | 依規格 §20.7 實作的米田等價檢查器 | `yoneda.json` |

### 1.3 框架公理＋引用頻帶 {#1-3-framework-axiom-citation-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--framework-axioms` | 引用名冊——每一個 `@framework(name, "...")` 標記 | stdout (`--format plain\|json`) |
| `--framework-conflicts` | 偵測其證明彼此不相容的引用對 | stdout (`--format plain\|json`) |
| `--framework-soundness` | 語料庫端引用中繼資料分類器；參考引用並不認證證明 | stdout (`--format plain\|json`) |
| `--foundation-profiles` | 逐 cog 基礎概況清冊（ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom） | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 標記列舉 | stdout (`--format plain\|json`) |
| `--soundness-iou` | 依類別劃分的未解析規則，分別統計承認（admissions）、未驗證參考、不支援操作與遺漏模型判定 | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | 用於下游定理影響分析的套用圖（apply-graph）遍歷器 | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | 相依性解析，以及單獨回報的未驗證定理義務 | `apply-graph.json` |
| `--bridge-discharge` | 透過 `verum_kernel::dispatch_intrinsic` 重播證明本體中的 `apply kernel_*_strict(...)` 呼叫點 | `bridge-discharge.json` |
| `--bridge-admits` | 橋接標記承認及其引用 IOU | stdout (`--format plain\|json`) |

### 1.4 衛生＋連貫性頻帶 {#1-4-hygiene-coherence-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--hygiene` | 表述衛生檢查：每個 self-X 皆分解為 `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | 遍歷頂層自由函式並拒絕未分解的原始 `self` 出現（`E_HYGIENE_UNFACTORED_SELF`） | stdout (`--format plain\|json`) |
| `--coord` | 每個 cog 的 MSFS 座標列舉（Foundation × Stratum） | stdout (`--format plain\|json`) |
| `--coord-consistency` | 跨 cog MSFS 座標一致性（所引用座標之上確界閘門） | stdout (`--format plain\|json`) |
| `--no-coord` | 搭配無參數 `verum audit` 使用的修飾旗標，略過預設的逐定理座標稽核 | 無參數 `verum audit` 的修飾旗標 |
| `--coherent` | 操作連貫性：α/ε 雙向憑證裁決 | stdout (`--format plain\|json`) |
| `--epsilon` | ε 側實施（enactment）稽核（Diakrisis 108.T 對偶性） | stdout (`--format plain\|json`) |
| `--proof-honesty` | 跨 9 個類別的語法證明本體分類（無證明重播）；與 `verum_verification::contract_honesty`（`ARH-001..004`）配對 | stdout (`--format plain\|json`) |

### 1.5 跨格式＋匯出頻帶 {#1-5-cross-format-export-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC 對偶性往返狀態分類（`Decidable` / `SemiDecidable` / `Undecidable`） | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | 逐定理 Coq（`.v`）與 Lean 4（`.lean`）輸出並以 `coqc` / `lean` 檢查（支援 `--docker`） | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | 跨必要外部後端（`Coq`、`Lean4`、`Dedukti`）的跨格式 CI 硬閘門 | stdout (`--format plain\|json`) |
| `--owl2-classify` | 語料庫的 OWL 2 FS 本體論分類圖 | stdout (`--format plain\|json`) |

### 1.6 機械化與涵蓋率頻帶 {#16-roadmap-coverage-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--htt-roadmap` | Lurie Higher Topos Theory 機械化涵蓋率（`verum_kernel::mechanisation_roadmap`） | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Adámek–Rosický (1994) 局部可呈現與可存取範疇機械化涵蓋率 | stdout (`--format plain\|json`) |
| `--manifest-coverage` | `Verum.toml` 資訊清單欄位接線狀態（`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`） | `manifest-coverage.json` |
| `--mls-coverage` | 多層級安全性（MLS）分類拓撲（受分類函式／參數、`@declassify` 邊界、匯入端上下文） | `mls-coverage.json` |
| `--verify-ladder` | 逐 cog 驗證策略階梯列舉 | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | 驗證階梯上的 ν-序數單調性檢查 | stdout (`--format plain\|json`) |

### 1.7 工具端頻帶 {#1-7-tooling-side-band}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--proof-term-library` | 標準證明項範例清冊 | `proof-term-library.json` |
| `--signatures` | 跨格式往返來源簽章稽核 | `signatures.json` |
| `--attribute-registry` | 編譯器屬性登錄表匯出（`name`、`category`、`doc`） | `attribute-registry.json`（搭配 `--format json`） |
| `--stdlib-layers` | 內嵌標準程式庫分層分類（`runtime` / `proof` / `meta`） | `stdlib-layers.{md,json}` |
| `--proof-archive` | 內嵌 VBC 證明封存檔定理收據與完整性稽核 | `proof-archive.{md,json}` |
| `--docker` | `--cross-format-roundtrip` 的容器後端修飾旗標（於標準映像檔中執行 `coqc` / `lean`） | `--cross-format-roundtrip` 的修飾旗標 |

### 1.8 聚合器 {#1-8-aggregator}

| 旗標 | 驗證內容 | 輸出 |
|------|----------|--------|
| `--bundle` | 目前閘門執行診斷，附帶執行階段與執行檔身分識別；不含整體證明宣稱 | `bundle.json` |

即使輸入未曾變更，與執行綁定的收據（receipts）仍具有各自獨立的呼叫身分識別。決定性的語意結果並不會使兩次執行成為同一次執行。

## 2. 套組聚合器 {#2-the-bundle-aggregator}

`verum audit --bundle` 協調已組態的稽核閘門，並在全新的執行 ID 與執行檔雜湊值下記錄其執行結果。它不會匯入舊有的報告檔案，因為那些檔案的輸入與呼叫未經綁定。`checks_passed` 回報已組態閘門的執行情況；`l4_load_bearing` 為 false。套組（bundle）並非證明證據，也不是對儲存庫中每一個定理的隱式重播。關於精確執行（exact-run）的證明收據，請參閱[原生重播](../tooling/native-proof-replay.md)。

成功的意義因各閘門而異。相依性解析、中繼資料一致性、有限診斷樣本以及憑證重播分別回答不同的問題。在其中一項取得正面結果，並不能解除另一項中未驗證的義務。`verum_kernel::verdict::VerificationVerdict::StructuralOnly` 在裁決聚合期間保留這項區分。

對於證明採納（proof-admission）工作流程，請封存確切的原始碼陳述、其明確假設、精化（elaboration）收據以及原生憑證結果。綠燈的架構稽核，或是針對產生鷹架（scaffold）所進行的成功外部編譯，皆無法取代上述產物。

## 3. 逐閘門語意 {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — 目錄閘門 {#3-1-arch-discharges-the-catalog-gate}

分派 20 個 ATS-V 核心解除內建函式（8 個基礎、4 個表面、4 個操作引擎與 4 個對抗性封閉內建函式），並連同穩定的 RFC 代碼與文件 URL 列舉 [46 模式目錄](./anti-patterns/overview.md)（`AP-001`..`AP-046`）中的所有 46 個條目，寫入 `target/audit-reports/arch-discharges.json`。若列出的任何內建函式分派失敗，此閘門將以非零結束碼結束。

逐 cog 的反模式檢查會在編譯期間於 `phase_ats_v` 中執行，並在 `--arch-corpus` 下跨越整個語料庫執行。ATS-V **沒有**抑制屬性，也沒有全域抑制覆寫：蓄意的跨界必須透過具型別的橋接或見證來宣告（請參閱[顯式橋接與見證](./anti-patterns/overview.md#6-suppressions-and-exceptions)）。

### 3.2 `--counterfactual` — 非破壞性情境測試組 {#3-2-counterfactual-non-destructive-scenario-battery}

反事實閘門會執行一組合成測試組，涵蓋每個標準 [`ArchProposition`](./mtac.md) 與[11 項指標基準 `ArchMetric` 集合](./counterfactual.md) 的笛卡兒積。每個測試項目提問：

> *給定此 Shape，若我們改變其中一個原語，該不變式是否依然成立？*

CLI 閘門會執行一個固定的 5 項目釘選測試組，刻意測試全部四種 `InvariantStatus` 結果（項目 1 為 `HoldsBoth`、項目 2 與 3 為 `HoldsNeither`、項目 4 為 `HoldsAltOnly`、項目 5 為 `HoldsBaseOnly`），且當且僅當每個項目皆符合其 `expected_status`（`pin_ok: true`）時才通過（`load_bearing: true`）。

輸出 JSON 會攜帶每個測試項目實際觀測到與預期的 `InvariantStatus`（四個分支：`HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` / `HoldsNeither`），讓稽核員無需重新執行閘門即可確認全部四個分支皆保持有效運作。

### 3.3 `--differential-kernel` — 三槽位核心一致性 {#3-3-differential-kernel-two-kernel-agreement}

透過 **3 槽位**的 `verum_kernel::kernel_registry::KernelRegistry::default()` 註冊表執行標準憑證測試組：

1. **`proof_checker`**（演算法 A）—— 採用顯式替換與 WHNF 的雙向型別檢查（`verum_proof::proof_checker`，於 `verum_kernel::proof_checker` 重新匯出），即 LCF 風格的可信基底。
2. **`proof_checker_nbe`**（演算法 B）—— 採用閉包與層級索引引述（level-indexed quote）的獨立求值即正規化實作（`verum_proof::proof_checker_nbe`，於 `verum_kernel::proof_checker_nbe` 重新匯出）。
3. **`kernel_v0`**（槽位 C）—— 圍繞演算法 A 的啟動（bootstrap）中繼資料一致性包裝器（`verum_kernel::kernel_registry::KernelV0Kernel`），負責檢查憑證接納狀態加上資訊清單潔淨度、有界基礎足跡與嚴格內建函式分派（並非獨立的項檢查實作）。

對於每張憑證，閘門會發出 `verum_kernel::kernel_registry::AgreementVerdict`：

- `Unanimous`（JSON 標籤 `"unanimous_accept"`）—— 所有已註冊的核心皆接納該憑證。
- `UnanimousReject`（JSON 標籤 `"unanimous_reject"`）—— 所有已註冊的核心皆拒絕（預期的負向對照）。
- `Disagreement`（JSON 標籤 `"disagreement"`）—— 各核心意見不一致，並列出 `accepting` 與 `rejecting` 核心名稱（使閘門失敗；表示存在檢查器分歧缺陷）。
- `Incomplete`（JSON 標籤 `"incomplete"`）—— 某個檢查器在操作上未能完成，或實際執行的不同核心少於兩個。

一致性僅關乎所提供的憑證。它並不代表每個原始碼定理皆已經過精化與檢查，也不構成對檢查器自身健全性的證明。任何不一致都會使稽核失敗。

### 3.4 `--differential-kernel-fuzz` — 變異性質模糊測試 {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

疊加於 `--differential-kernel` 之上。取得標準憑證名冊，套用 11 種變體的變異文法（宇宙層級提升、子項互換、繫結器改寫、應用注入等），並將每個變異體送入每個核心執行。性質不變式為：每個變異體在各核心間皆須產生一致同意的結果。任何不一致即為核心缺陷。

測試活動為有界執行（預設 500 次迭代，使用決定性的 xorshift64* 種子），因此不一致的情況可跨次執行重現。

### 3.5 `--reflection-tower` — 結構診斷 {#3-5-reflection-tower-structural-diagnostics}

檢查模型中四個具名階段：`Base`、`StableUnderUniverseAscent`、`BoundedByOneInaccessible` 與 `AbsoluteBoundaryEmpty`。其資料由宣告的規則足跡、有限見證樣本與引用組成。

該報告攜帶 `proof_status: "structural_only"` 與 `load_bearing: false`。正向階段與樣本計數仍會作為診斷資訊提供；兩項證明解除計數皆為零。由於未重播所指名數學義務的任何證明，該指令會回傳非零結束碼。

比較宣告的基數索引並不能建立一致性界限。檢查有限多個宇宙索引並不能建立全稱穩定性。完整的欄位合約請參閱[反射塔](../verification/reflection-tower.md)。

### 3.6 `--codegen-attestation` — 逐 Pass 解除狀態 {#3-6-codegen-attestation-per-pass-discharge-status}

Verum 的程式碼生成管線是一系列 Pass 的鏈條（VBC 降階、SSA 建構、暫存器配置、線性掃描暫存器配置、LLVM 輸出、機器碼輸出）。每個 Pass 都有公開的健全性不變式（例如：「暫存器配置保留程式語意」）。程式碼生成認證閘門依 Pass 回報：

- `Discharged` — 該不變式在 Verum 內部已有公開的證明。
- `DischargedByFramework` — 該不變式由已註冊框架中被引用的上游證明 `(lemma_path, framework, citation)` 所解決。
- `AdmittedWithIou` — 該不變式以具名但尚未解決的 IOU 予以承認，並引用已發表的外部文獻（CompCert、Vellvm、CompCertELF 等）及相符的 `core/verify/codegen_soundness/<tag>.vr` 宣告。
- `NotYetAttested` — 該不變式僅透過程式碼審查信任，並無記錄在案的認證。

`verum_kernel::codegen_attestation::manifest()` 中的全部六個 Pass 目前皆帶有附文獻引用與相符 `.vr` 宣告的 `AdmittedWithIou`；隨著模擬證明逐步完成機械化，個別條目將推進至 `DischargedByFramework` 或 `Discharged`。

### 3.7 `--framework-axioms` — 引用名冊 {#3-7-framework-axioms-citation-roster}

遍歷公理、定理與引理上的每一個 `@framework(name, "citation")` 標記；依框架分組；並輸出結構化清冊。這*正是*專案的外部信任邊界。

閱讀該清冊的稽核員應能依引用逐一列舉專案證明健全性所依賴的外部語料庫究竟有哪些。基礎與引用之間的不匹配會由 [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)（宣告的基礎與所引用的 `@framework` 語料庫矛盾）與 [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)（程式碼本體在未經橋接的情況下使用來自外部基礎的構造）捕捉，而 `--coord-consistency` 則會標記缺少 `@framework(...)` 引用的已驗證定理。

### 3.8 `--kernel-soundness` — 外部規則模型 {#3-8-kernel-soundness-external-rule-models}

於 `target/audit-reports/kernel-soundness/` 下輸出規則模型檔案。這些模型及其假設必須經過單獨審查。外部輔助工具接受產生的定義或公理化，並不證明它忠實代表了 Verum 的實作或原始碼定理。此稽核與公開的 `verum export` 指令不同，後者會拒絕不支援的外部定理匯出。請參閱[證明匯出](../verification/proof-export.md)。

## 4. JSON 綱要 {#4-json-schema}

綱要版本屬於個別報告型別。取用端必須依據報告種類及其支援的版本進行分派，切勿假設所有稽核指令共用單一綱要。

| 報告 | 版本 | 證明權威欄位 |
|---|---|---|
| `--proof-honesty` | `3` | 跨九個證明本體類別的語法分類（`crates/verum_cli/src/commands/audit/proof_honesty.rs`）；無證明重播結果。規格誠實性（`ARH-001` 空的／預設為 `true` 的命題、`ARH-002` 空洞後置條件／套套邏輯、`ARH-003` 複述假設 `ensures ⊆ requires`、`ARH-004` 互相矛盾的前置條件）另外於 `crates/verum_verification/src/contract_honesty.rs` 中透過深度有界遍歷（`MAX_ANALYSIS_DEPTH = 256`）強制執行。 |
| `--kernel-discharged-axioms` | `3` | `proof_status`、`citation_count`、`discharge_count`、`evidence_breakdown`。 |
| `--kernel-soundness` | `2` | `backend_models` 計數抽象型別推導綱要（typing-schema derivations）。`external_replay` 為 `not_run`。 |
| `--external-prover-replay` | `2` | `execution_passes`、`schema_elaboration_complete`、`axiom_dependencies` 與 `implementation_correspondence`。 |
| `--trust-extension-report` | `2` | 規則分類、未解析的引用與原因。 |
| `--soundness-iou` | `3` | 每種未解析規則各自獨立的總計與資料列。 |
| `--reflection-tower` | `4` | `proof_status`、`load_bearing`、`structurally_consistent`、正向診斷計數與單獨的零解除計數。 |

套用圖報告會將每個定理的 `dependencies_resolved` 與 `proof_status` 及 `unverified_theorems` 總數分開揭露。未知的綱要需要明確的配接器（adapter）；切勿靜默地將遺漏的證明狀態解讀為成功認證。

對於內建函式報告，`computed`、`cited` 與 `needs_structural_args` 描述證據來源。對於反射報告，`diagnostic_holds` 描述一項觀察結果，而 `discharges: false` 則述明其證明限制。請在儀表板與封存資料中保留這些區分。

## 5. CI 整合 {#5-ci-integration}

典型的 CI 管線會在每個 PR 以及主分支的頂端執行 `verum audit --bundle`：

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

值得建立的兩項實務模式：

1. **封存主分支上的每一份 bundle.json。** `bundle.json` 檔案構成專案的*稽核編年史*——按時間順序記錄每個修訂版的裁決結果。稽核員檢閱的是整份編年史，而不只是最新快照。
2. **跨 PR 比對各閘門裁決的差異。** 一個將 `arch-discharges` 從 `ok` 翻轉為 `violations` 的 PR，比單純的違規絕對數量更具資訊價值。CI 應將差異變化（deltas）呈現在介面上。

## 6. 雙重裁決介面 {#6-the-dual-verdict-surface}

純文字輸出提供簡潔的開發者摘要；JSON 則保留詳細觀察結果以供審查與封存。兩者皆須保留結果的適用範圍。使用者介面絕不可僅因所有診斷旗標皆為正向，便將 `structural_only` 轉化為已驗證徽章。

## 7. 「承重（load-bearing）」的意義 {#7-what-load-bearing-means}

請依據產生該報告的合約來解讀 `load_bearing`。架構一致性檢查並非對專案中每一個定理的證明。一次成功的原生重播是在其宣告的假設下建立特定的形式化判定；原始碼對應性則是原始碼層級認證的另一項獨立組成部分。

內建函式、反射與套用圖稽核並不攜帶其所指名數學義務所需的證明項。它們的結構性觀察依然有用，但無法透過套組摘要、引用或對不同陳述的成功檢查而獲得證明權威。

## 8. 活性釘選 — 稽核的稽核 {#8-liveness-pins-the-audit-s-audit}

一個自然的問題是：*「我怎麼知道稽核閘門不是靜默放行？」* Verum 的答案是**活性釘選（liveness pins）**——專為使閘門*失敗*而設計的合成輸入。每個閘門都附帶至少一個活性釘選：

- `verum_kernel` 單元測試套件（`crates/verum_kernel/src/kernel_registry.rs`）在真實核心旁釘選了一個合成的 `AlwaysAcceptKernel`，使 `KernelRegistry::verify_all` 中任何靜默接受退化都會導致 CI 失敗（而 CLI `--differential-kernel` 閘門則以三個真實槽位 `proof_checker`、`proof_checker_nbe` 與 `kernel_v0` 執行 `KernelRegistry::default()`）。

這些負向對照能在受測案例中偵測靜默接受與損壞的診斷。它們強化了測試證據，但並不構成對檢查器健全性的證明，也不會認證未經測試的語料庫宣告。

## 9. 對抗性診斷內建函式 {#9-adversarial-diagnostic-intrinsics}

內建函式註冊表包含針對 ATS-V 宣告式介面攻擊模式的檢查。其結果為結構性診斷，而非對所註記公理宣告的證明。完整攻擊目錄請參閱[對抗性威脅建模](./red-team.md)：

| 內建函式 | 模式 | 診斷目的 |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | 每一個 `Capability.CustomCapability(tag)` 在通過 ATS-V 階段之前，其 `tag` 都必須先完成註冊。阻擋偽造高權限權能的注入。 |
| `kernel_arch_theorem_cve_required`                 | AT-2   | 不論 `strict` 旗標為何，`Lifecycle.Theorem(...)` 皆要求完整的 CVE 封閉——Theorem 狀態在語意上即蘊含 CVE+。 |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | 僅當 `agreements` 清單涵蓋完整的標準 5 名冊時，米田等價裁決才具約束力。阻擋單一觀察者的捏造。 |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` 欄位條目必須符合 `<resource>/<positive_int> <unit>`。格式違規會呈現為 AP-025 DeclarationDrift。 |

AT-4（`composes_with` 解析中的組合路徑遍歷）委派給模組載入器處理；為求完整，亦記錄於[對抗性威脅建模](./red-team.md)中。

這些名稱皆具有 Verum 宣告與對應的 `dispatch_intrinsic` 分支。跨側對齊檢查（包含 `crates/verum_kernel/tests/k_arch_v_alignment.rs`）能偵測這些註冊表之間的漂移。對齊本身並不提供所註記定理的證明：其陳述、前提與證明項仍需要實際驗證。

## 10. 遞移對等解析層 {#10-the-transitive-peer-resolution-layer}

大多數 ATS-V 檢查皆為*局部*檢查——它們針對單一 cog 自身的本體檢查其宣告的形狀。有兩項檢查在*跨 cog* 層級運作：AP-019 `FoundationDowngrade` 與 AP-024 `TransitiveLifecycleRegression`。兩者皆會遍歷 `composes_with` 圖，但該遍歷在兩方面與局部檢查不同：

1. **圖是漸進式建構的。** 每個 cog 經過剖析的 `@arch_module(...)` 形狀會在編譯時註冊，建立工作階段作用域的對等註冊表。當解析器執行時尚未註冊的對等端會被靜默略過（不產生誤報）。單一 Pass 架構得以保留。
2. **遍歷具備深度感知能力。** 直接的單跳（one-hop）漂移已由標準的對等解析檢查捕捉。遞移層會走得*更深*——僅限深度 `≥ 2`——因此產生截然不同的診斷類別。

### 10.1 遞移遍歷器 {#10-1-the-transitive-walker}

深度優先遍歷器從起始 cog 開始疊代對等圖，走訪每一個可達的 cog，並具備循環防範與 **32** 跳的深度保險絲（足以涵蓋所有觀察到的真實世界圖結構）。每次走訪皆攜帶經過的 `path`、所走訪 cog 的 `shape` 以及目前的 `depth`；呼叫端以 `depth ≥ 2` 過濾以隔離遞移類別。

兩個策略配接器使用此遍歷器：

- `resolve_transitive_lifecycle_regressions` — 回報任何其 `Lifecycle.rank()` 嚴格**小於**起始 cog 的可達對等端（`Theorem(6) > ... > Retracted(0)`），並呈現 `(intermediate, terminal, regressed_lifecycle)` 元組。
- `resolve_transitive_foundation_downgrades` — 回報任何其 `foundation` 與起始 cog 之基礎不同且彼此互不涵攝（mutually non-subsumed）的可達對等端，並呈現 `(peer, peer_foundation, self_foundation)` 元組。

兩個配接器皆為對等註冊表快照上的*純函式*——可重複執行、具決定性且具冪等性（idempotent）。

### 10.2 接線至稽核管線 {#10-2-wiring-into-the-audit-pipeline}

每個 cog 的 ATS-V 階段皆會針對工作階段對等註冊表呼叫這兩個配接器，填入兩個新的診斷上下文欄位。常規的 AP-019 與 AP-024 發射器隨後會將這些結果與直接邊的發現一併取用，使單一 cog 的稽核報告同時包含立即違規與遞移違規。

逐屬性快速路徑（當沒有可用的對等註冊表時使用）會將這些欄位留空：跨 cog 斷言僅在解析前先對對等圖建立快照的註冊表感知進入點（registry-aware entry point）中支援。

### 10.3 驗證此層 {#10-3-verifying-the-layer}

跨側釘選測試套件包含四個專屬於此層的釘選項目；完整合約請參閱[跨側釘選測試 §7](./cross-side-pin#7-transitive-peer-walker-pins)。

請注意，`verum audit --arch-discharges` 會分派 20 個靜態 `arch_intrinsics` 並直接列舉 `AntiPatternCode::full_list()`，而不會遍歷逐 cog 圖；遞移生命週期與基礎解析會透過 `verum_kernel::arch_transitive` 在具備工作階段感知能力的編譯階段（`phase_ats_v`）期間執行，而 `verum audit --arch-corpus` 則針對經過剖析的語料庫回報逐 cog 違規摘要（`{"code", "name", "summary"}`）。

### 10.4 重用遍歷器 {#10-4-reusing-the-walker}

需要深度感知遍歷的跨 cog 反模式可共用此遍歷器，使循環防範與 32 跳深度界限在整個稽核目錄中保持一致：

- AP-018 `MissingHandoff` — 檢查直接邊中是否有 `exposes` 所遺漏的必要對等端權能；跨中間 cogs 的遞移權能交接不在其直接邊檢查範圍內。
- AP-022 `CapabilityLaundering` — 在權限鏈上執行自身的多跳遍歷，而非共用遞移對等遍歷器。

僅需要*第一筆*違規的配接器可提早短路（short-circuit）中止遍歷——對於高扇出（high-fanout）對等圖而言，這是一項實用的最佳化。

## 11. 交叉參考 {#11-cross-references}

- [反模式總覽](./anti-patterns/overview.md)——`--arch-discharges` 閘門所取用的 46 模式目錄。
- [對抗性威脅建模](./red-team.md)——AT-1..AT-10 攻擊向量及其封閉的詳細闡述。
- [跨側釘選測試](./cross-side-pin.md)——防止解除目錄發生漂移的核心 ↔ Verum 對齊紀律。
- [可操作化介面](./operationalisation.md)——稽核報告所引用的純資料輔助函式。
- [反事實推理](./counterfactual.md)——`--counterfactual` 閘門的底層引擎。
- [伴隨（Adjunctions）](./adjunctions.md)——`--adjunctions` 閘門的辨識器。
- [驗證 → 健全性閘門](../verification/soundness-gates.md)——每個閘門的謂詞層級形式化。
- [驗證 → 可信核心](../verification/trusted-kernel.md)——kernel-recheck 與 differential-kernel 閘門據以驗證的可信基底。
- [工具 → CLI](../tooling/cli.md)——完整的 `verum audit` CLI 介面。
