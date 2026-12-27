---
sidebar_position: 8
title: "證明語料庫"
description: "大型證明語料庫如何在 Verum 上組織結構 — 目錄配置、分層、狀態追蹤與發布關卡 CI。"
locale: "zh-tw"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/zh-tw/docs/verification/proof-corpora"
---

# 證明語料庫 {#proof-corpora}

Verum 的驗證基礎設施——分層的 `@verify(...)` 分派、
`@framework(name, "citation")` 公理歸屬標記、LCF 風格的
`verum_kernel`、`verum audit --framework-axioms`、
`verum audit --proof-honesty` 以及 `verum check-proof`——
正是為支援**任何**大型證明語料庫而設計。

本頁說明 Verum 上的證明語料庫呈現何種樣貌：其 cog 目錄配置、
依信任層級將定理分層的方式、CI 中強制執行的稽核清單，
以及讓每項可信假設與憑證皆可重播的發布工作流程。

## 快速開始 {#quick-start}

執行一個包含基礎引理與衍生定理並一起驗證的極簡分層語料庫檔案：

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## 什麼是證明語料庫 {#what-a-proof-corpus-is}

證明語料庫是一個外部專案——即 Verum 套件登錄庫中的一個 cog——
它具備以下特徵：

1. 宣告一組涵蓋特定數學或科學領域的 `theorem`、`lemma`、
   `corollary` 與 `axiom` 項目。
2. 透過 `@framework(name, …)` 標籤為宣告分層，使得可信邊界可藉由
   `verum audit --framework-axioms` 列舉，並透過
   `verum audit --framework-conflicts` 檢查彼此之間的一致性。
3. 針對發布關卡定理選擇啟用 `@verify(certified)` 策略，並針對內部
   引理使用較低階的策略（`fast` / `static` / `formal` /
   `proof` / `thorough`）。
4. 透過可信核心（`verum check-proof`）重播原生證明憑證
   （`verum-native/1`、`.vproof`），讓每項獲准引入的假設與
   原始碼對應關係皆明確可見。

語料庫並非標準程式庫的擴充——它是 Verum 的*消費端*。
Verum 標準程式庫提供基礎原語（`core.math`、
`core.theory_interop`、`core.proof.tactics`、`core.verify`）；
語料庫則將它們組裝成特定學科領域的定理程式庫。

## 典型目錄配置 {#typical-layout}

Verum 證明語料庫是一個遵守額外組織慣例的標準 cog：

- `Verum.toml`，包含研究設定檔清單（逾時時間、
  `[verify]` 預設值與具名設定檔、允許的框架公理集合）；
- `src/` 拆分為分層子目錄，從基礎一路推進至愈來愈分層的內容。
  物理或範疇理論語料庫常用的典型層級名稱包括：
    - **foundations** — 語料庫的原子型別、不變量、
      平衡方程式；
    - **combinatorial** — 支撐分析層的計數或有限結構
      內容；
    - **analytical** — 指數、漸近性質、收斂性（Banach 或
      更強條件）；
    - **statistical** — 熵、度量、資訊理論相關內容；
    - **categorical** — Grothendieck 景（site）、凝聚模態
      （cohesive modalities）、∞-topos 閉包（條件式框架）；
    - **hott** — 類 Lawvere 定點之自我指涉、路徑值定理、
      HoTT 專屬的等式推理；
    - **core_theorems** — 整個語料庫所圍繞組織的核心頂層
      成果；
    - **fundamental_closures** — 供下游消費端引用的發布關卡級
      指標性定理；
- `tests/` 目錄樹，包含回歸測試、數值參考交叉檢查，
  以及驗證竄改結論後會遭到拒絕的負面控制測試
  （negative controls）；
- `certificates/` 目錄樹，存放由 `verum check-proof` 檢查的
  原生 `.vproof` 憑證（外加任何由 `verum export --to typed-ir`
  或 `verum export --to owl2-fs` 產生的有型別 IR 或
  OWL 2 本體論匯出檔）；
- 由 `verum audit` 與 `verum verify --ladder --ladder-format json`
  發出的機器生成稽核報告。

任何遵循此目錄配置的語料庫皆符合下文所述的發布關卡 CI
處理資格。

## 分層架構 {#stratification}

同時包含嚴謹核心與條件式框架內容的語料庫會將定理分為
四個層級：

| 層級                          | 說明 |
|-------------------------------|-------------|
| **嚴謹核心（Rigorous core）** | 可於 Verum 的相依／精化／立方（cubical）型別論中從第一原理證明。這是嚴謹度最高的層級；定理本身不帶任何 `@framework` 標籤。 |
| **條件式框架（Framework-conditional）** | 依賴來自外部數學框架的假定結果（例如 Lurie HTT、Schreiber DCCT、Connes reconstruction、Petz classification、Arnold–Mather catastrophe、Baez–Dolan coherence）。每項此類相依性皆須透過 `@framework(name, "citation")` 宣告。 |
| **分層／詮釋性（Stratified / interpretive）** | 混合嚴謹度內容——部分嚴謹、部分具詮釋性；與經認證的核心明確區隔。 |
| **雜項（Miscellaneous）** | 歷史註記、推論（corollaries）、定義展開。 |

`@framework` 標記讓分層得以由機器檢查：
`verum audit --framework-axioms` 會列舉語料庫中每一個條件式框架
宣告及其引文，而 `verum audit --framework-conflicts` 則會拒絕
不相容的基礎組合（例如將 UIP 與單價公理（univalence）配對使用）。

## 為何每項 Verum 特性都對語料庫至關重要 {#why-every-verum-feature-matters-for-a-corpus}

| Verum 特性              | 語料庫使用場景 |
|-------------------------|-----------------|
| **精化型別**            | `type FiniteDim is Dimension { self == 7 };` 在型別層級釘選領域約束——驗證引擎會在每個呼叫端解除相容性義務，無需執行期檢查。 |
| **相依 Σ / Π 型別**     | 長度索引陣列（例如 Kraus 算子的陣列）；用於塔式建構（tower constructions）的 Π 型別；用於譜三元組（spectral-triple）資料的 Σ 型別。 |
| **立方 HoTT（Cubical HoTT）** | 路徑值定理（`Path<A>(ρ*, φ(ρ*))` 是可計算的，而非公理化的）。困難問題的後設論證（Gödel-Lawvere 正性）需要路徑型別。 |
| **`@framework(...)`**   | 來自 Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan 的每一筆引文都是一個有型別屬性。`verum audit --framework-axioms` 會列舉其確切集合。 |
| **`verum verify`**      | 透過驗證能力路由器解除精化與 `ensures` 義務，並跨越 13 層策略階梯（`--ladder`）評估 `@verify(...)` 標註。當某步驟失敗時，診斷訊息會自動呈現反例。 |
| **`verum check-proof`** | 透過 `verum_kernel` 重播封閉的 `.vproof` 憑證，包含宇宙提升（universe-lift）後設檢查（`--meta-mode`）。 |
| **`verum export`**      | 發出帶版本標記的有型別 IR（`--to typed-ir`）與 OWL 2 Functional Syntax 本體論（`--to owl2-fs`）。在精確保留陳述語意的證明轉譯啟用之前，外部證明目標（`coq`、`lean`、`dedukti`、`agda`、`metamath`）皆會遭到拒絕；請參閱**[證明匯出](./proof-export.md)**。 |
| **`verum audit`**       | 發布關卡稽核器。列舉框架公理（`--framework-axioms`）、偵測基礎理論衝突（`--framework-conflicts`）、檢查語法層級的證明主體形狀（`--proof-honesty`），並檢查 `@verify(...)` 階梯單調性（`--verify-ladder`）。 |

## 狀態追蹤 {#status-tracking}

語料庫直接透過機器可讀的 CLI 輸出追蹤定理狀態，而非手動維護
表格：

- `verum audit --framework-axioms --format json` — 每一項
  `@framework` 相依性與引文；
- `verum audit --proof-honesty --format json` — 每個頂層
  `axiom`、`theorem`、`lemma` 與 `corollary` 的語法分類
  （含語法剖析與原始碼診斷資訊）；
- `verum verify --ladder --ladder-format json` — 每個宣告在驗證
  階梯上的 `@verify(strategy)` 分派判定結果。

語料庫的 CI 指令碼會將這些 JSON 報告與已提交的基準線進行比對，
一旦發生退化——例如某項嚴謹核心定理降級為較粗略的
`@verify(...)` 策略、靜默新增了 `@framework` 相依性，或出現
未預期的 `axiom` 或 `admit`——建置就會明確失敗。

## 發布關卡 CI 整合 {#release-gate-ci-integration}

Verum 上證明語料庫的典型 CI 管線會執行四道關卡：

1. **語法剖析 + 型別檢查** — `verum check`。遇到任何語法剖析或
   型別錯誤即失敗。
2. **完整驗證** — `verum verify --mode proof`（搭配
   `verum verify --ladder --ladder-format json` 以強制每個宣告
   遵循其宣告的 `@verify(...)` 策略）。遇到任何未證明義務或
   驗證失敗即失敗。
3. **框架公理與衝突稽核** —
   `verum audit --framework-axioms --format json` 與
   `verum audit --framework-conflicts`。輸出結果會與已提交的
   基準線比對；若可信公理集合發生飄移或引入不相容的基礎理論
   配對，CI 便會失敗。
4. **證明誠實度清單 + 憑證重播** —
   `verum audit --proof-honesty --format json`，用於標記缺少
   證明主體、引入認許（admit）或空洞合約的情況，並搭配對語料庫
   已提交 `.vproof` 憑證執行的 `verum check-proof`，以及確認
   竄改後結論會遭到拒絕的負面控制測試。

大型語料庫可啟用逐定理的閉包雜湊快取
（`verum verify --closure-cache`）或共用的分散式驗證快取
（`verum verify --distributed-cache <URL>`），以在 CI 執行之間
重複利用已驗證的結果。

## 發布與重新檢查 {#publication-and-re-check}

語料庫以三項產物形式發布：

1. **Verum 原始碼**（cog 本體）。任何擁有 Verum 工具鏈的人都可以
   重新執行 `verum check` 與 `verum verify`，重現完全一致的驗證
   判定結果。
2. **原生證明憑證**（`certificates/` 目錄樹中的 `.vproof` /
   `verum-native/1` 產物）。審查者可透過 `verum check-proof`
   （含 `--meta-mode`）重播這些憑證，並與隨附的 `typed-ir` 或
   `owl2-fs` 匯出檔進行交叉比對。
3. **稽核報告**（來自 `verum audit --framework-axioms
   --format json` 與 `verum audit --proof-honesty --format json`）。
   任何閱讀者都能一目了然地掌握完整的可信邊界與宣告清單。

這三者的結合讓每項宣稱皆可在 Verum 驗證管線、可信核心檢查器
與人工可審查的公理清單之間獲得交互檢查。

## 晉升進度：`axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` 提供**僅限語法（syntax-only）**的清單
（`schema_version: 3`、`evidence: "syntax-only"`、
`kernel_replayed: false`），將每個頂層 `axiom`、`theorem`、
`lemma` 與 `corollary` 分類為九種型態
（`axiom-placeholder`、`theorem-admitted`、`theorem-vacuous`、
`theorem-no-proof-body`、`theorem-trivial-true`、`theorem-axiom-only`、
`theorem-single-application`、`theorem-single-step`、
`theorem-multi-step`），並將純文字或 JSON（`--format json`）寫入
stdout。由於它檢查的是語法而非重播憑證，請將它用來組織審查工作，
而非當作證明權威。

將假定的 `axiom` 晉升為真正的 `theorem` 需要做到：

1. **完整陳述數學命題** — 保留其量詞、作用域與明確假設，
   而非將其簡化為空洞的 `ensures true` 或布林存取器檢查。
2. **定義形式化載體與關係** — 將定理中的項連接至
   `core.math.*`（或語料庫自身的基礎模組）所提供且具備真實
   不變量的介面。
3. **建構該確切陳述的已檢查證明項** — 讓所有剩餘前提維持在
   定理簽章中可見，並在不引入靜默認許的情況下解除證明義務。
4. **透過憑證重播與負面控制進行驗證** — 透過核心重播憑證，
   並確認對結論進行實質竄改或弱化前提的測試案例皆會遭到拒絕。

關於稽核走訪器、全部九種分類型態、v3 JSON 結構描述，以及語法
清單與憑證重播之間的界線，請參閱**[證明誠實度稽核](./proof-honesty.md)**。

## 延伸閱讀 {#see-also}

- **[可信核心](./trusted-kernel.md)** — 每個語料庫的憑證都必須
  通過的 LCF 核心。
- **[框架公理](./framework-axioms.md)** —
  `@framework(name, "citation")` 如何揭示分層架構。
- **[證明匯出](./proof-export.md)** — 獲准的匯出目標、
  原生憑證格式，以及啟用外部證明匯出的條件。
- **[證明誠實度稽核](./proof-honesty.md)** —
  `verum audit --proof-honesty` 走訪器、九種分類與
  `axiom` → `theorem` 晉升紀律。
- **[CLI 工作流程](./cli-workflow.md)** — `verum audit`、
  `verum verify`、`verum check-proof` 與 `verum export` 指令
  參考。
