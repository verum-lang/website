---
sidebar_position: 1
title: "實戰範例"
description: "任務導向實戰範例 — 常見 Verum 任務的真實程式碼。"
slug: "/zh-tw/docs/cookbook"
locale: "zh-tw"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# 實戰範例 {#cookbook}

簡潔、聚焦於實際工作的實用範例。每個範例皆可獨立運作 — 直接複製到你的專案中作為起點即可。

想尋找更完整、手把手的建構指南？請參閱 **[教學課程](/zh-tw/docs/tutorials)**。

## 快速開始 {#quick-start}

實戰範例中的每道配方皆可獨立運作，並可直接以 `verum run` 執行：

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## 讀取資料 {#getting-data-in}

- **[逐行讀取檔案](/zh-tw/docs/cookbook/file-io)** — `BufReader`、非同步變體與安全寫入。
- **[解析與驗證 JSON](/zh-tw/docs/cookbook/json)** — 嚴格的執行期解析至 `JsonValue`、明確的具型別記錄解碼、錯誤處理與 JSON Lines。
- **[在邊界進行驗證](/zh-tw/docs/cookbook/validation)** — 在系統邊界使用精化型別；具型別的錯誤回應。
- **[正規表示式](/zh-tw/docs/cookbook/regex)** — 使用 `Regex.new` 編譯模式、比對與擷取提取、取代與分割。

## 與外部系統通訊 {#talking-to-the-world}

- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** — 具型別回應、重試機制、TLS 設定。
- **[HTTP 伺服器](/zh-tw/docs/cookbook/http-server)** — 支援路由、基於上下文（context）的相依性注入與測試模擬（mock）的極簡具型別伺服器。
- **[TCP Socket](/zh-tw/docs/cookbook/tcp)** — 回音（echo）伺服器、分幀（framing）、半關閉處理。
- **[DNS 查詢](/zh-tw/docs/cookbook/dns)** — A/AAAA 記錄、SRV、MX、逾時設定。
- **[QUIC 用戶端](/zh-tw/docs/cookbook/quic-client)** — QUIC 用戶端通告與傳輸參數。
- **[QUIC 伺服器](/zh-tw/docs/cookbook/quic-server)** — QUIC 伺服器傳輸參數與監聽器 API。
- **[HTTP/3 用戶端](/zh-tw/docs/cookbook/h3-client)** — 透過 QUIC 進行的 `H3Client` 設定、請求與回應。
- **[HTTP/3 伺服器](/zh-tw/docs/cookbook/h3-server)** — 搭配回呼函式或非同步 HTTP/3 處理常式的 UDP 端點。

## 執行程式碼 {#running-code}

- **[非同步基礎](/zh-tw/docs/cookbook/async-basics)** — `spawn`、`.await`、`select`、取消機制。
- **[通道](/zh-tw/docs/cookbook/channels)** — 具備背壓（back-pressure）控制的 MPSC、廣播與單次（one-shot）通道。
- **[生成器](/zh-tw/docs/cookbook/generators)** — 同步 `fn*` 與非同步 `async fn*` 迭代器。
- **[使用 `nursery` 進行結構化並行](/zh-tw/docs/cookbook/nursery)** — 平行擷取、受限平行度、取消語意。
- **[韌性設計](/zh-tw/docs/cookbook/resilience)** — 重試、斷路器（circuit breakers）、監管策略。
- **[排程器](/zh-tw/docs/cookbook/scheduler)** — `TimerInterval` 與 `Interval` 迴圈、帶抖動的計時器、`CronExpr` 排程與期限堆積（deadline heaps）。

## 集合與狀態 {#collections-state}

- **[集合慣用法](/zh-tw/docs/cookbook/collections)** — 分組、計數、排序、`Map.entry` 模式。
- **[內部可變性](/zh-tw/docs/cookbook/interior-mutability)** — `Cell` / `RefCell` / `OnceCell` / `LazyCell` 決策樹。
- **[跨任務共享狀態](/zh-tw/docs/cookbook/shared-state)** — `Shared<T>`、原子型別、`Mutex<T>`、`RwLock<T>`，以及基於通道的 actor。
- **[共享所有權](/zh-tw/docs/cookbook/shared-ownership)** — `Shared<T>` 語意、使用 `Weak<T>` 打破循環參考。

## 能證明性質的型別 {#types-that-prove-things}

- **[精化模式](/zh-tw/docs/cookbook/refinements)** — 正數／非零／區間內數值、長度索引集合、模式驗證文字、跨參數精化。
- **[形狀安全的陣列](/zh-tw/docs/cookbook/shape-safe)** — 具備編譯期維度檢查的 `StaticVector` / `StaticMatrix`，以及執行期決定形狀的 `DynTensor<T>`。
- **[`calc` 證明](/zh-tw/docs/cookbook/calc-proofs)** — 在函式主體內進行等式推理。
- **[加入 `@verify(formal)`](/zh-tw/docs/cookbook/adding-verification)** — 將執行期檢查提升為經 SMT 證明的不變式。
- **[適合反射的述詞](/zh-tw/docs/cookbook/logic-functions)** — 撰寫可由驗證器自動展開的純函式。
- **[SMT 失敗除錯](/zh-tw/docs/cookbook/smt-debug)** — 反例診斷、逾時處理、策略升級。
- **[OWL 2 推理](/zh-tw/docs/cookbook/owl2-reasoning)** — 本體論分類、一致性檢查、`count_o` 以及 Functional-Style Syntax 雙向轉換。

## 記憶體 {#memory}

- **[參考實務](/zh-tw/docs/cookbook/references)** — 何時使用 `&T`、`&checked T` 或 `&unsafe T`。
- **[Arena 配置器](/zh-tw/docs/cookbook/arenas)** — `GenerationalArena`、快照與批次重設、`MemStackAllocator` 以及作用域配置上下文。

## 超程式設計 {#metaprogramming}

- **[撰寫 `@derive(...)`](/zh-tw/docs/cookbook/write-a-derive)** — `@derive(DisplayAll)` 與 `@derive(Getters)` 的完整實作導覽。

## 系統程式設計 {#systems}

- **[CLI 工具](/zh-tw/docs/cookbook/cli-tool)** — `core.cli` 應用程式與子命令、TOML 設定檔、錯誤鏈、結束代碼與旋轉指示器。
- **[使用 Elm 迴圈開發 TUI](/zh-tw/docs/cookbook/tui)** — 7 層終端機框架、場景（scenes）、事件處理。
- **[FFI](/zh-tw/docs/cookbook/ffi)** — 呼叫 C 程式庫、邊界契約、所有權轉移。
- **[Shell 指令碼](/zh-tw/docs/cookbook/shell-scripting)** — 型別安全跳脫、結構化並行、具型別命令 DSL。

## 測試與 Linting {#testing-linting}

- **[測試實戰範例](/zh-tw/docs/cookbook/testing-recipes)** — `@property` 測試、`@test_case`、模擬上下文、`catch_unwind`，以及效能基準線。
- **[Linter 實戰範例](/zh-tw/docs/cookbook/linter-recipes)** — 基準線、pre-commit 掛鉤、僅限 PR 閘門，以及自訂 AST 規則。

## 延伸閱讀 {#see-also}

- **[教學課程](/zh-tw/docs/tutorials)** — 更長篇的端對端建構教學，涵蓋網址縮短服務、剖析器組合子、經驗證的資料結構、ETL 管線與 MNIST 分類器。
- **[指南](/zh-tw/docs/guides/best-practices)** — 常見問題（FAQ）、效能調校、安全性與疑難排解。
