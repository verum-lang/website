---
sidebar_position: 1
title: 教學課程
description: 多步驟引導實作，帶您從零開始建構可運作的程式。
slug: "/zh-tw/docs/tutorials"
locale: "zh-tw"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# 教學課程 {#tutorials}

較長篇的逐步建構實作課程。每篇教學都會產出一個可執行的程式，並深入講解語言的一個連貫面向。這些教學設計為**可依任意順序閱讀** — 每篇皆會列出其先備知識，並完整涵蓋單一概念領域。

**所有教學的先備知識**：
[安裝](/zh-tw/docs/getting-started/installation)與[語言導覽](/zh-tw/docs/getting-started/tour)。

正在尋找針對特定任務的簡短程式碼片段嗎？
請參閱 **[食譜](/zh-tw/docs/cookbook)**。

## 快速開始 {#quick-start}

在開始下方任何學習路線之前，先以一段 15 行的程式驗證您的工具鏈：

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## 選擇學習路線 {#picking-a-track}

| 若您想學習……                                         | 建議從這裡開始                                                        |
|----------------------------------------------------------|-----------------------------------------------------------------------|
| 透過小型專案端到端認識這門語言                           | **[建構具型別的 CLI 工具](/zh-tw/docs/tutorials/cli-tool)**           |
| 單元測試、`@test_case`、屬性測試與效能基準測試           | **[測試完整實作指南](/zh-tw/docs/tutorials/testing-walkthrough)**     |
| 精化型別與形式化驗證                                     | **[精化型別](/zh-tw/docs/tutorials/refinement-types)**                |
| 模式比對、`match`、主動模式                              | **[模式比對](/zh-tw/docs/tutorials/pattern-matching)**                |
| 協定與類似 Trait 的泛型程式設計                          | **[協定](/zh-tw/docs/tutorials/protocols)**                           |
| 上下文注入（相依性注入，DI）                             | **[上下文系統](/zh-tw/docs/tutorials/context-system)**                |
| 非同步執行時期、`nursery`、`select`                      | **[非同步管線](/zh-tw/docs/tutorials/async-pipeline)**                |
| 記憶體模型與三層參考系統                                 | **[記憶體安全](/zh-tw/docs/tutorials/memory-safety)**                 |
| 建構具規模的程式（剖析器、機器學習）                     | **[剖析器](/zh-tw/docs/tutorials/parser)** / **[小型神經網路](/zh-tw/docs/tutorials/small-nn)** |

## 適合初學者 {#for-beginners}

### [建構具型別的 CLI 工具](/zh-tw/docs/tutorials/cli-tool) — 30 分鐘 {#build-a-typed-cli-tool-30-min}

建構 `wordcount`，一個命令列行數、字數與位元組數統計工具，具備旗標參數、文字/JSON/CSV 輸出格式、單元測試與效能基準測試。

- **學習內容**：`Result`、`?` 錯誤傳播、命令列引數（`core.base.env`）、檔案 I/O（`core.io.fs`、`Path`）、格式化字串、`tests/` 中的單元測試與 `@bench`。
- **先備知識**：無。
- **延伸閱讀**：[cookbook/cli-tool](/zh-tw/docs/cookbook/cli-tool)、
  [cookbook/file-io](/zh-tw/docs/cookbook/file-io)、
  [language/error-handling](/zh-tw/docs/language/error-handling)。

### [測試完整實作指南](/zh-tw/docs/tutorials/testing-walkthrough) — 30 分鐘 {#testing-walkthrough-30-min}

建構一個小型文字工具程式庫，並將其測試套件從單一 `@test` 逐步擴展至 `@test_case` 測試表、`@property` 縮減（shrinking）與迴歸鎖定、CI 輸出格式以及 `@bench` 基準線。

- **學習內容**：`@test`、`@test_case`、`@property`、整合式縮減、`pbt-regressions.json`、`--interp` 與 `--aot` 的差異、JUnit / SARIF / TAP 輸出，以及 `verum bench` 基準線。
- **先備知識**：無。
- **延伸閱讀**：[tooling/testing](/zh-tw/docs/tooling/testing)、
  [tooling/property-testing](/zh-tw/docs/tooling/property-testing)、
  [guides/testing-best-practices](/zh-tw/docs/guides/testing-best-practices)。

### [模式比對](/zh-tw/docs/tutorials/pattern-matching) — 30 分鐘 {#pattern-matching-30-min}

透過撰寫一個極簡 Scheme 直譯器（詞法分析、語法剖析、求值），循序演練每一種模式比對形式。

- **學習內容**：`match`、記錄模式、變體解構、守衛（`if` / `where`）、`or` 與 `and` 模式、`is` 型別測試。
- **先備知識**：無。
- **延伸閱讀**：[language/patterns](/zh-tw/docs/language/patterns)、
  [language/active-patterns](/zh-tw/docs/language/active-patterns)、
  [language/destructuring](/zh-tw/docs/language/destructuring)。

## 適合型別理論學習者 {#for-type-theory}

### [精化型別](/zh-tw/docs/tutorials/refinement-types) — 45 分鐘 {#refinement-types-45-min}

實作一個環形緩衝區，其不變式（非空、有界、已排序）由 SMT 求解器於編譯期檢查，而非在執行期檢查。

- **學習內容**：`Int { self > 0 }`、`ensures`、`old(x)`、`@verify(formal)`、迴圈上的 `invariant` / `decreases`。
- **先備知識**：具備 `match` 的基本認識。
- **延伸閱讀**：[language/refinement-types](/zh-tw/docs/language/refinement-types)、
  [verification/smt-routing](/zh-tw/docs/verification/smt-routing)、
  [cookbook/refinements](/zh-tw/docs/cookbook/refinements)。

### [協定](/zh-tw/docs/tutorials/protocols) — 45 分鐘 {#protocols-45-min}

建構一個小型序列化框架：定義 `Serialize` 協定、為核心型別實作它，並為使用者自訂型別自動衍生它。

- **學習內容**：`type X is protocol { ... }`、`implement ... for ...`、關聯型別、泛型約束、透過 `extends` 擴展協定、`@derive`。
- **先備知識**：泛型。
- **延伸閱讀**：[language/protocols](/zh-tw/docs/language/protocols)、
  [language/generics](/zh-tw/docs/language/generics)、
  [cookbook/write-a-derive](/zh-tw/docs/cookbook/write-a-derive)。

## 適合應用程式開發 {#for-applications}

### [建構經過驗證的 HTTP 服務](/zh-tw/docs/tutorials/http-service) — 60 分鐘 {#build-a-verified-http-service-60-min}

一個小型網址縮短服務，具備精化型別路由、上下文注入儲存層與結構化並行處理。

- **學習內容**：路由、精化型別、`nursery`、以 `Semaphore` 限制的工作者數量、使用注入模擬物件進行測試、帶有迴圈不變式的 `@verify(formal)`。
- **先備知識**：CLI 教學（了解專案結構）。
- **延伸閱讀**：[cookbook/http-server](/zh-tw/docs/cookbook/http-server)、
  [language/async-concurrency](/zh-tw/docs/language/async-concurrency)。

### [建構經過驗證的 HTTP/3 服務](/zh-tw/docs/tutorials/h3-service) — 75 分鐘 {#build-a-verified-http-3-service-75-min}

建構 `tickr`，一個基於 QUIC 與 TLS 1.3 的事件串流 HTTP/3 服務，具備精化型別主題與受 `nursery` 約束的扇出（fanout）機制。

- **學習內容**：TLS 1.3 憑證設定、`H3Server`、QUIC 監聽器、精化型別訂閱主題、Server-Sent Events 串流與可觀測性。
- **先備知識**：HTTP 服務教學或 HTTP/3 伺服器食譜。
- **延伸閱讀**：[cookbook/h3-server](/zh-tw/docs/cookbook/h3-server)、
  [cookbook/refinements](/zh-tw/docs/cookbook/refinements)。

### [上下文系統](/zh-tw/docs/tutorials/context-system) — 30 分鐘 {#context-system-30-min}

取得一個既有函式，並將其從隱含全域狀態漸進式重構為完全顯式的 `using [...]`。

- **學習內容**：`context`、`provide`、條件式上下文（`if cfg.feature`）、具名/別名上下文、用於純度證明的負向上下文。
- **先備知識**：CLI 教學。
- **延伸閱讀**：[language/context-system](/zh-tw/docs/language/context-system)、
  [`stdlib/context`](/zh-tw/docs/stdlib/context)。

## 適合程式庫開發 {#for-libraries}

### [從頭撰寫剖析器](/zh-tw/docs/tutorials/parser) — 45 分鐘 {#write-a-parser-from-scratch-45-min}

針對小型算術 DSL 的組合子風格（combinator-style）剖析。

- **學習內容**：函式型別、基於 `Maybe` 的成功/失敗表達、組合子複合、使用 `Heap<T>` 的遞迴 AST、屬性測試。
- **先備知識**：泛型、模式比對。
- **延伸閱讀**：[cookbook/regex](/zh-tw/docs/cookbook/regex)、
  [language/functions](/zh-tw/docs/language/functions)。

## 適合系統程式設計 {#for-systems}

### [經過驗證的資料結構](/zh-tw/docs/tutorials/verified-data-structure) — 60 分鐘 {#a-verified-data-structure-60-min}

實作一個已排序清單，並使用 `@verify(formal)` 證明其排序不變式。

- **學習內容**：精化反射（refinement reflection）、不變式、反射述詞、迴圈不變式、用於終止性證明的 `decreases`。
- **先備知識**：精化型別教學。
- **延伸閱讀**：[language/refinement-types](/zh-tw/docs/language/refinement-types)、
  [language/proof-dsl](/zh-tw/docs/language/proof-dsl)、
  [cookbook/calc-proofs](/zh-tw/docs/cookbook/calc-proofs)。

### [記憶體安全](/zh-tw/docs/tutorials/memory-safety) — 45 分鐘 {#memory-safety-45-min}

將同一個自我參考資料結構（雙向鏈結串列）實作三次：使用 `&T`（Tier 0 預設層）、在逃逸分析允許處使用 `&checked T`，以及使用需自行撰寫證明義務的 `&unsafe T`。

- **學習內容**：三層參考模型、CBGR（基於權能與世代的參考）、世代標籤、`ThinRef` / `FatRef`、透過 `Cell` / `RefCell` 達成的安全內部可變性、逃逸分析、何時會自動採用 Tier 1。
- **先備知識**：無（但所有權機制說明較為深入）。
- **延伸閱讀**：[language/memory-model](/zh-tw/docs/language/memory-model)、
  [language/references](/zh-tw/docs/language/references)、
  [language/cbgr](/zh-tw/docs/language/cbgr)、
  [cookbook/arenas](/zh-tw/docs/cookbook/arenas)。

## 適合並行程式設計 {#for-concurrency}

### [具備背壓機制的非同步管線](/zh-tw/docs/tutorials/async-pipeline) — 55 分鐘 {#an-async-pipeline-with-backpressure-55-min}

結合有界通道（bounded channel）、重試邏輯與收到終止訊號時的優雅關閉，打造扇出-扇入（fan-out-fan-in）架構。

- **學習內容**：通道、`select`、`Semaphore`、監督者（supervisor）模式、訊號處理、精化型別階段契約、結構化取消、`nursery` 上的逾時處理器。
- **先備知識**：上下文系統教學。
- **延伸閱讀**：[language/async-concurrency](/zh-tw/docs/language/async-concurrency)、
  [cookbook/channels](/zh-tw/docs/cookbook/channels)、
  [cookbook/scheduler](/zh-tw/docs/cookbook/scheduler)、
  [cookbook/resilience](/zh-tw/docs/cookbook/resilience)。

## 適合機器學習與數值運算 {#for-ml-numerics}

### [訓練小型神經網路](/zh-tw/docs/tutorials/small-nn) — 45 分鐘 {#train-a-small-neural-net-45-min}

使用 `math.nn` 與自動微分實作 MNIST 手寫數字分類器。

- **學習內容**：張量、靜態形狀、`autodiff.value_and_grad`、`nn.Linear`、`AdamW`、訓練迴圈、透過相依型別進行形狀驗證。
- **先備知識**：熟悉精化型別會有所幫助，但非必要條件。
- **延伸閱讀**：[`stdlib/math`](/zh-tw/docs/stdlib/math)、
  [cookbook/shape-safe](/zh-tw/docs/cookbook/shape-safe)。

## 學完教學課程之後該做什麼？ {#what-s-next-after-tutorials}

- **[食譜](/zh-tw/docs/cookbook)** — 針對常見任務的簡短精煉實作方案。
- **[語言參考](/zh-tw/docs/language/overview)** — 每項語言特性的規範性說明。
- **[標準程式庫](/zh-tw/docs/stdlib/overview)** — 完整的 API 目錄。
- **[架構指南](/zh-tw/docs/architecture/overview)** — 編譯器、VBC（Verum 位元組碼）、執行時期層級與 SMT 後端如何協同運作。
