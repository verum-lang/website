---
sidebar_position: 1
title: 簡介
description: 探索 Verum 語言平台——語言、執行環境、程式庫、工具與驗證機制——並選擇您的起點。
slug: "/zh-tw/docs/intro"
locale: "zh-tw"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Verum 語言平台 {#the-verum-language-platform}

**Verum 將系統程式語言、執行引擎、標準程式庫、開發者工具與驗證基礎設施整合於單一平台。**其核心設計問題，是如何讓型別、記憶體、相依性、合約與架構在程式的整個生命週期中彼此協作。

您可以從一般的函式、記錄型別與模式比對開始。精化用來表達對數值的約束；上下文用來具名相依性；合約與證明則讓您能陳述並檢查更強的性質。此平台的目標，是將這些層級緊密銜接，使任何關於系統的論斷都能同時追溯至其實作與驗證。

## 30 秒認識 Verum {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

將上述內容儲存為 `order.vr`，並執行 `verum run --interp order.vr`（`--interp` 是 `--tier interpret` 的簡寫，會印出 `Order 1 paid: 42`）或執行 `verum verify order.vr` 以靜態消解 `Positive` 精化型別。單一統一的 `type ... is` 語法涵蓋了精化型別、記錄型別與和型別；`implement` 用於附加方法；`match` 會檢查窮盡性；`print(f"...")` 不需巨集語法即可進行格式化並輸出內容。

## 選擇起點 {#choose-a-starting-point}

| 您的目標 | 從這裡開始 | 接著閱讀 |
|-----------|------------|---------------|
| 來自 Rust、TypeScript、Go 或 C++ | [心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model) | [遷移指南](/zh-tw/docs/migrating/from-rust) |
| 執行程式 | [安裝](/zh-tw/docs/getting-started/installation) | [您的第一個小時](/zh-tw/docs/getting-started/first-hour) |
| 學習語法 | [語言導覽](/zh-tw/docs/getting-started/tour) | [語言參考](/zh-tw/docs/language/overview) |
| 建置應用程式 | [專案結構](/zh-tw/docs/getting-started/project-structure) | [標準程式庫](/zh-tw/docs/stdlib/overview) |
| 加入正確性檢查 | [精化型別](/zh-tw/docs/language/refinement-types) | [合約](/zh-tw/docs/verification/contracts) |
| 了解執行機制 | [執行時期層級](/zh-tw/docs/architecture/runtime-tiers) | [編譯管線](/zh-tw/docs/architecture/compilation-pipeline) |
| 排查診斷訊息 | [診斷訊息](/zh-tw/docs/reference/diagnostics) | [CLI 參考](/zh-tw/docs/reference/cli-commands) |

## 各層級如何協同運作 {#how-the-layers-fit-together}

### 語言與資料 {#language-and-data}

記錄型別、和型別與窮盡性比對可用於為您的領域建模。協定與泛型則表達可重用的行為。`List`、`Map`、`Set` 與 `Text` 提供了共通的集合詞彙，而 `Result` 與 `Maybe` 分別表示可能失敗的操作與可選值。

建議先從[型別](/zh-tw/docs/language/types)開始，接著探索[協定](/zh-tw/docs/language/protocols)與[泛型](/zh-tw/docs/language/generics)。限定型別名稱會識別擁有該宣告的模組；即使兩個記錄型別具有完全相同的欄位，它們仍可以是不同的型別。

### 執行與記憶體 {#execution-and-memory}

編譯器會將原始碼降階為 Verum 位元組碼。直譯器直接執行該位元組碼，而 LLVM AOT 則將其編譯為原生程式。比較不同模式下的行為時，請明確指定執行模式：

```bash
verum run --tier interpret events.vr   # 簡寫：verum run --interp events.vr
verum run --tier aot events.vr         # 簡寫：verum run --aot events.vr
```

`--interp` 與 `--aot` 分別是 `--tier interpret` 與 `--tier aot` 的簡寫。這兩種模式共用相同的語言與中間表示法，但仍須針對您使用的工作負載評估其實作覆蓋範圍。[執行時期指南](/zh-tw/docs/architecture/runtime-tiers)說明了模式的選擇與限制。

參考修飾詞描述存取與檢查策略，與執行模式、所有權或資源清理相互獨立。在依賴參考修飾詞來表達生命週期保證之前，請先閱讀[參考指南](/zh-tw/docs/language/references)。

### 相依性、並行與程式庫 {#dependencies-concurrency-and-libraries}

函式的 `using [...]` 子句會列出其所需的上下文，使日誌記錄與時鐘等相依性成為函式介面的一部分。請參閱[上下文系統](/zh-tw/docs/language/context-system)。

非同步 API 同樣具有執行合約。在目前的實作中，呼叫非同步函式會立即急切地執行其主體；切勿假設將已計算完成的結果傳入逾時或取消包裝函式，就能讓原本的操作變得可中斷。[非同步指南](/zh-tw/docs/language/async-concurrency)說明了操作邊界。

[標準程式庫](/zh-tw/docs/stdlib/overview)涵蓋基礎集合、I/O、並行與應用程式模組。請依據各模組的參考文件與所記載的狀態，評估其 API 與受支援的路徑。

### 合約、證明與架構 {#contracts-proofs-and-architecture}

精化會為型別加上述詞。合約則表達前置需求與後置條件。驗證設定決定了一項義務是要在執行期間檢查、靜態消解，還是附帶證明憑證。執行時期檢查會帶來執行期成本；而證明保證則取決於性質本身、受支援的語法結構與明確陳述的假設。

閱讀[合約](/zh-tw/docs/verification/contracts)以了解應用程式層級的性質，閱讀[證明](/zh-tw/docs/verification/proofs)以了解明確的證明工作，並閱讀[可信核心](/zh-tw/docs/architecture/trusted-kernel)以了解檢查邊界。某一性質通過驗證本身，並不代表編譯器、程式庫或部署環境亦同時獲得認證。

[架構即型別](/zh-tw/docs/architecture-types)將相同的理念延伸至權能、相依性與邊界不變量。架構宣告與其生命週期狀態使預期結構得以被檢視。

### 工具與開發循環 {#tools-and-the-development-loop}

CLI 將編譯與執行整合在一起，並提供格式化、測試與分析等指令。若需要整合編輯器、原始碼架構檢視與原始碼繫結執行結果的本機工作區，請使用 `verum studio .` 啟動 **Verum Studio**（見 [Studio 概觀](/zh-tw/studio)與 [Studio 手冊](/zh-tw/docs/tooling/studio)）。編輯器整合則透過語言伺服器運作。您可以從 [CLI 工具](/zh-tw/docs/tooling/cli)、[編輯器支援](/zh-tw/docs/tooling/lsp)或[指令參考](/zh-tw/docs/reference/cli-commands)開始。

## 目前實作狀況 {#current-implementation}

**已知限制：**直譯器與原生 AOT 的覆蓋範圍並不能互換。原生資源解構以及部分匯入的泛型與可呼叫型別組合，目前仍有待補齊的正確性缺口。某個 API 的存在、通過型別檢查，或直譯器執行成功，皆不足以證明同一個程式已具備原生部署的就緒條件。請查閱[執行指南](/zh-tw/docs/architecture/runtime-tiers)與[參考](/zh-tw/docs/language/references)以了解受影響的合約。

進行具體評估時，請記錄工具鏈版本、目標平台、執行模式與相關設定，並在該組態下測試程式的成功與失敗路徑。除了處理程序結束狀態外，亦應檢查可觀察的輸出與資源行為。請將這些檢查保留在應用程式中，以便在工具鏈變更時依據相同需求進行評估。

工業級可靠性是本平台的工程目標。所謂就緒狀態，屬於受支援組態與已驗證工作負載的屬性，且您所依賴的各項保證背後皆應有明確的限制範圍與實證依據。
