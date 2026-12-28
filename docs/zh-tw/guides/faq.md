---
sidebar_position: 1
title: 常見問題
description: 在您安裝之前可能想問的問題解答。
locale: "zh-tw"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/zh-tw/docs/guides/faq"
---

# 常見問題 {#frequently-asked-questions}

## 快速入門 {#quick-start}

在一個最小可執行範例中結合精化型別（`MetricValue`）、語意集合（`List<T>`）與預設的 Tier 0 借用參考（`&List<MetricValue>`）：

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## 語言 {#language}

### 目前的穩定度如何？ {#what-is-the-current-stability}

文件中記載的核心特性集皆已實作並經過一致性測試套件的驗證：精化型別、相依型別、立方同倫型別理論（cubical HoTT）、SMT 驗證、VBC（Verum 位元組碼）直譯器、LLVM AOT——全數整合於單一 `verum` 執行檔中。較新的特性（立方正規化、MLIR GPU）周邊仍有一些待打磨之處。早期採用者請預期會有一定程度的磨合期。

### 它的執行速度有多快？ {#how-fast-is-it}

LLVM-AOT 建置維持著**與原生 C 齊平的基準線（1×）**——任何效能低於齊平水準的工作負載都會被視為必須修復的缺陷，而非可接受的誤差範圍。[CBGR（基於權能與世代的參考）模型](/zh-tw/docs/language/cbgr)對未獲提升的 Tier-0 解參考帶有 **< 15 ns** 的設計目標——在多數程式碼中幾乎無感，而當逃逸分析將參考提升至 `&checked T` 時則會完全消除（`0 ns`）。

### 可以用於嵌入式／裸機開發嗎？ {#can-i-use-it-for-embedded-bare-metal-work}

可以。標準程式庫使用 `@cfg(runtime = "embedded")`（僅使用堆疊，無堆積）與 `@cfg(runtime = "none")`（無執行期，`core/sys/no_runtime.vr`）來區分獨立（freestanding）與極簡目標；在 `verum.toml` 中，`[runtime]` 負責組態執行期行為（`cbgr_mode`、`async_scheduler`、`heap_policy` 等），而非接收字串鍵 `runtime = "..."`——完整的設定檔矩陣與目前的 CLI 選擇器限制，請參閱[執行期階層與設定檔](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。產生的 AOT 程式在 Linux／FreeBSD 上需要直接系統呼叫、在 macOS 上需要 libSystem、在 Windows 上需要 kernel32／ntdll，而在嵌入式目標上則使用裸機設施。原生實作上仍有部分缺口；在依賴產出物進行獨立部署前，請先查閱 [AOT 無 libc 狀態](/zh-tw/docs/architecture/no-libc-architecture)。主機端 CLI 與直譯器則有獨立的乾淨作業系統相容性需求，並允許使用 libc。

### 它有垃圾回收嗎？ {#does-it-have-garbage-collection}

沒有。CBGR 是其記憶體模型：唯一所有權（`Heap<T>`）、原子參考計數共享（`Shared<T>`），以及在解參考時檢查世代計數器的借用參考（`&T`，`< 15 ns` 設計目標，經逃逸分析提升後則為 `0 ns`）。完全沒有 GC 停頓。

### 非同步支援如何？ {#what-about-async}

一等公民級支援：`async fn`、`.await`、工作竊取（work-stealing）執行器、非同步通道（channel）、廣播（broadcast）與號誌（semaphore）、透過 `nursery` 實現的結構化並行，以及作為關鍵字運算式的 `select`（此外 `core.sync` 中亦提供同步的 `Mutex` 與 `RwLock`）。請參閱[非同步](/zh-tw/docs/stdlib/async)。

### 支援 Windows／macOS／Linux 嗎？ {#does-it-work-on-windows-macos-linux}

三者皆支援，此外還支援 WASM、嵌入式與 no-runtime 目標。尚未支援 iOS 與 Android 目標平台。

---

## 驗證 {#verification}

### 這是一個定理證明器嗎？ {#is-this-a-theorem-prover}

它*有能力*進行定理證明器等級的證明（請參閱[證明](/zh-tw/docs/verification/proofs)），但你並不需要總是這麼用。多數程式碼使用的是[精化型別](/zh-tw/docs/language/refinement-types)搭配 `@verify(formal)`，體感上更像是「極為強大的型別檢查」，而非「定理證明」。

### 我必須證明所有事情嗎？ {#do-i-have-to-prove-everything}

不需要。驗證是一個[光譜](/zh-tw/docs/foundations/gradual-verification)。`application` 與 `systems` 設定檔預設為 `runtime`（而 `research` 設定檔在 `dev`／`test` 中預設為 `formal`、在 `release` 中預設為 `certified`，且 `[verify].default_strategy` 預設為 `"formal"`）。你只在真正重要的地方選擇性加入 `@verify(static)`、`@verify(formal)` 或更高等級的驗證。

### 它使用哪一個 SMT 求解器？ {#which-smt-solver-does-it-use}

語言層本身與後端無關。工具鏈在能力路由器背後內建了多個求解器轉接器——不同的理論（例如 LIA／位元向量／陣列相較於字串、非線性算術、SyGuS、有限模型尋找）會路由至不同的轉接器；`@verify(thorough)` 則會在它們之間進行交叉驗證。請參閱 [SMT 路由](/zh-tw/docs/verification/smt-routing)。

### 求解器逾時時會發生什麼事？ {#what-happens-when-the-solver-times-out}

每項驗證義務預設為 10 秒（`solver_timeout_ms = 10000`）。逾時時，備援機制會改用另一個求解器重試。可在 `verum.toml [verify]` 中透過 `solver_timeout_ms` 與具名的 `[verify.profiles.<name>]` 設定檔進行設定（以 `--verify-profile <name>` 選取；請注意 `[verify.modules.*]` 目前僅作為前瞻性語法解析，尚未接入分派機制）。

### 我可以不重新驗證就檢查外部程式庫的證明嗎？ {#can-i-check-proofs-of-an-external-library-without-re-verifying}

可以——透過附帶證明的程式碼（proof-carrying code）。VBC 封存檔會為其驗證義務內嵌 `ProofCertificate`；使用端無須執行完整編譯器，即可離線驗證該套件的證明。請參閱 [proof → PCC](/zh-tw/docs/stdlib/proof#proof-carrying-code-pcc-vr)。

---

## 型別 {#types}

### 精化型別真的完全沒有執行期成本嗎？ {#do-refinement-types-really-have-zero-runtime-cost}

是的。所有精化條件在型別檢查後都會被擦除。在執行期，該數值就只是一個普通的 `Int`（或任何基底型別）。

### 可以用它們來進行領域建模嗎？ {#can-i-use-them-for-domain-modelling}

這正是它們的主要用途：

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

對於電子郵件地址等完整的正規表示式格式，請在邊界處使用 `core.text.regex.Regex.new` 進行驗證，並將結果包裝在新類型中。請參閱[精化模式](/zh-tw/docs/cookbook/refinements)。

### `List<T>` 與 `Vec<T>` 有什麼差別？ {#what-s-the-difference-between-list-and-vec}

Verum 中沒有 `Vec`。基於[語意誠實](/zh-tw/docs/foundations/semantic-honesty)原則：型別描述的是語意，而非記憶體佈局。`List<T>` 代表「有序集合」的語意。其預設實作為連續可成長緩衝區；未來的實作可能會有所改變——而無需修改任何原始碼。

### 我仍然可以做不安全的底層操作嗎？ {#can-i-still-do-unsafe-low-level-stuff}

可以：`&unsafe T`、`*const T`、`*mut T`、`*volatile T`、`unsafe fn`、`extern "C"` 區塊。這些用於 FFI、記憶體映射 I/O、配置器實作，以及 `core.mem` 內部的底層原語。

---

## 工具鏈 {#tooling}

### IDE 支援情況如何？ {#ide-support}

完整支援 LSP 3.17。在[安裝](/zh-tw/docs/getting-started/installation)頁面中提供了 VS Code 擴充套件（[Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)）、Neovim 設定與 Emacs `lsp-mode` 設定。功能包含：附帶反例的即時診斷、自動補全、行內型別提示、CBGR 參考階層提示、精化提示以及快速修復。

### 有除錯器嗎？ {#debugger}

`verum dap` 實作了 Debug Adapter Protocol，可與任何相容 DAP 的前端整合（如 VS Code、nvim-dap、IntelliJ）。

### 套件登錄庫呢？ {#package-registry}

`verum package publish`、`search` 與 `install` 使用專案設定中的 `[registry].index` URL。登錄庫服務與完整的發佈到建置工作流程仍在開發中。原始碼發佈接受具版本號的登錄庫相依套件；本機與 Git 相依套件在發佈前必須明確替換。CLI 清單（manifest）會拒絕 IPFS 相依欄位。請參閱 [Cog 套件](/zh-tw/docs/tooling/cog-packages) 以了解支援的指令與限制。

### 可以撰寫呼叫 C 的單一執行檔嗎？ {#can-i-write-one-binary-that-calls-out-to-c}

可以。使用帶有邊界契約（前置條件、記憶體影響、執行緒安全性、所有權轉移、錯誤協定）的 `extern "C"` 區塊即可。請參閱 [FFI](/zh-tw/docs/language/ffi)。

### 相當於 `cargo add` 的指令是什麼？ {#where-s-cargo-add}

`verum deps add <dep>`。完整工具鏈指令請參閱 [CLI 參考](/zh-tw/docs/reference/cli-commands)。

---

## 學習 {#learning}

### 應該從哪裡開始？ {#where-do-i-start}

1. [安裝](/zh-tw/docs/getting-started/installation)（`curl ... | sh`）。
2. [Hello, World](/zh-tw/docs/getting-started/hello-world)（5 分鐘）。
3. [語言導覽](/zh-tw/docs/getting-started/tour)（10 分鐘）。
4. 從[實戰指南](/zh-tw/docs/cookbook)中挑選符合你任務的範例。
5. 想了解設計*背後的理由*時，請閱讀[設計哲學](/zh-tw/docs/foundations/principles)。

### 我熟悉 Rust／TypeScript／Go，快速對照表在哪裡？ {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [從 Rust 遷移](/zh-tw/docs/migrating/from-rust)
- [從 TypeScript 遷移](/zh-tw/docs/migrating/from-typescript)
- [從 Go 遷移](/zh-tw/docs/migrating/from-go)

### 進階特性的建議學習順序為何？ {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **精化型別** —— 無處不在；從這裡開始。
2. **上下文系統** —— 以 `using [...]` 取代全域變數。
3. **結構化並行** —— `nursery`、`select`。
4. **三層參考模型** —— CBGR 一開始是無形的；當效能至關重要時，再將其提升為 `&checked T`。
5. **`@verify(formal)`** —— 為一個關鍵函式加上標註，看看求解器會告訴你什麼。
6. **相依型別／立方型別** —— 當你有具體需求時再行使用。

---

## 設計 {#design}

### 為什麼沒有 `null`？ {#why-no-null}

因為預設可空（nullable-by-default）導致了價值十億美元的錯誤。`Maybe<T>` 將缺值變成一個顯式案例，迫使編譯器要求你處理它。

### 為什麼有三層參考模型？ {#why-three-reference-tiers}

因為單一階層要嘛永遠支付檢查成本（`< 15 ns` 設計目標——雖小，但在熱迴圈中並非免費），要嘛永遠為零檢查（作為預設過於不安全）。逃逸分析會在可證明安全時自動將 `&T` 提升為 `&checked T`；你保留了人體工學般的開發體驗，而繁重的工作則交由編譯器完成。

### 為什麼巨集使用 `@` 而非 `!`？ {#why-not-for-macros}

因為 `!` 保留給邏輯非運算子與 never 型別使用，Verum 對所有編譯期建構統一採用 `@` 前綴（`@derive`、`@cfg`、`@verify`，以及使用者自訂巨集如 `@sql_query`），而像 `print(...)` 與 `assert(...)` 這類內建操作則是一般函式，`f"..."` 則是格式化字面值。

### 為什麼將套件管理器命名為 `cog`？ {#why-name-the-package-manager-cog}

因為「package」一詞已被過度濫用，「crate」也已被佔用，而 **cog（齒輪）** 正是與其他零件咬合、共同驅動龐大機械的元件。這個隱喻名副其實。

### 為什麼選擇拉丁文命名？ {#why-latin}

*Verum* 意為「真實（truth）」。這門語言的核心設計就是讓程式中的真實性質能夠透過機械方式檢查。而且這也是我們能找到最簡短且具辨識度的名字。

---

## 延伸閱讀 {#see-also}

- **[疑難排解](/zh-tw/docs/guides/troubleshooting)** —— 當事情出錯時。
- **[最佳實務](/zh-tw/docs/guides/best-practices)** —— 資深開發者如何組織程式碼。
- **[設計哲學](/zh-tw/docs/foundations/principles)** —— 設計背後的原理。
