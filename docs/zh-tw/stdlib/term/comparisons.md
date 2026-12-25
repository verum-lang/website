---
sidebar_position: 6
title: "比較"
description: "core.term 與 Ratatui、Textual、Ink 及 Bubble Tea 的比較。"
locale: "zh-tw"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/zh-tw/docs/stdlib/term/comparisons"
---

# 與其他 TUI 框架的比較 {#comparison-with-other-tui-frameworks}

Verum 的 TUI 堆疊是這個已有成熟選項的領域中的後進者。它自由借鑑了所有前輩的優點，並在幾個有主見的設計上有所不同。

## 一覽 {#at-a-glance}

| 面向 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| 架構 | TEA — Elm | 即時模式 | 響應式 / CSS | React + hooks | TEA — Elm |
| 繪製 | 雙重緩衝 + 差異比對 + 跳列 + 同步輸出 | 雙重緩衝 + 差異比對 | 差異比對 + 髒區域 | VDOM 差異比對 | 雙重緩衝 + 差異比對 |
| 佈局 | Constraint + **Flex** + **Grid** | 僅 Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss 手動 |
| 元件 | 內建 20 種 | 約 20 種 | 約 40 種 | 透過 Ink UI 約 15 種 | Bubbles 套件（約 15 種） |
| 非同步 | 原生 `task(future)` | 自行接線 `tokio` | `async def`，原生 | async/await | `tea.Cmd` = `func() Msg` |
| 訂閱 | 一等公民 `Subscription` | 手動 | CSS 監聽器，響應式 | `useEffect` | `tea.Sub`（已由 `Cmd` 取代） |
| 取消機制 | 結構化、自動 | 手動 | 自動 | 手動 | 手動 |
| Unicode | 感知字素叢集；ZWJ 表情符號、國旗 | 透過 `unicode-width` | 完整 | 完整 | `runewidth` |
| 滑鼠 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 圖形 | Kitty + Sixel + iTerm2 + 點字後備 | 透過第三方程式庫 | 有限 | 無 | 無 |
| 剪貼簿 | 內建 OSC 52 | 透過第三方程式庫 | 透過 `pyperclip` | `clipboardy` | `clipboard-go` |
| 無障礙 | OSC 133 區域 | 無 | 部分支援 | 無 | 無 |
| 色彩設定檔 | 自動偵測 + CIELAB 降採樣 | 自動偵測（樸素演算法） | CSS 變數 | 僅真彩色 | 自動偵測 |
| 測試 | 純函式 `update`、快照 `Buffer` | 模擬終端機 | `pytest` 快照 | `ink-testing-library` | 模型測試 |

## Verum 的優勢 {#what-verum-does-better}

* **開箱即用的圖形支援。** Kitty + Sixel + iTerm + 點字後備只需一個函式呼叫（`create_graphics_renderer(caps, writer)`）。
* **結構化非同步。** `task(future)` 會產生在支撐 `core.async` 的同一個執行時期上；取消機制會自動接線完成。
* **感知色彩調適。** CIELAB 距離能在 16 色 shell 中給出正確的降級色彩；樸素的 RGB 距離（Ratatui、Bubble Tea）則無法做到。
* **完整的 Flex + Grid。** Ratatui 僅提供 `Constraint`；Verum 具備 CSS Flex Level 1 以及帶有 `fr` 單位與 `minmax()` 的 CSS Grid Level 1。
* **端對端強型別。** Verum 的 `Command<Msg>` 是參數化的；Bubble Tea 的則是帶有 `interface{}` 承載的 `func() tea.Msg`。

## Textual 更擅長之處 {#what-textual-does-better-today}

* **宣告式 CSS。** Textual 的 TCSS 是專用的終端機樣式語言。Verum 的 `Theme` + `Style` 建構器能達到同等的表達能力，但對於靜態外觀需要更多明確的程式碼——請參閱[主題與樣式指南](./guides/styling-theming.md)。
* **40 種以上元件。** Textual 的元件程式庫是業界最豐富的。Verum 隨附 20 種生產等級元件；多數缺少的元件（`DataTable`、`Switch`、`TabbedContent`、`Markdown`、`DirectoryTree`）都能以現有原語在不到 200 行內組合完成。
* **網頁部署。** Textual 應用程式可透過 `textual serve` 在瀏覽器中執行。透過 WASM + xterm.js 的 Verum TUI 瀏覽器部署尚未實作。

## Ink / React 風格更擅長之處 {#what-ink-react-style-does-better}

* **元件重用。** React hooks 讓在元件之間共享個別元件狀態變得輕而易舉。Verum 帶有相關 `State` 型別的 `StatefulWidget` 雖等效，但樣板程式碼較多。

## 遷移指南 {#migration-notes}

* **從 Ratatui 遷移。** 繪製層（`Buffer`、`Frame`、`Widget`）幾乎是 1 對 1 對應——`Cell`、`set_string`、`set_style`、`get_mut`——因此移植元件大多只是語法上的轉換。`app` 層則有所不同（TEA 對比即時模式）；但如果你的 Ratatui 應用程式原本就使用 `tokio` + 狀態機，你就已經走完一半前往 TEA 的路了。
* **從 Bubble Tea 遷移。** Elm 架構可以直接對應。`tea.Cmd` ↔ `Command`；`tea.Sub` ↔ `Subscription`；`tea.Model.Update` ↔ `Model.update`；`tea.Model.View` ↔ `Model.view`。最大的差異在於：Verum 命令是以 `Msg` 進行型別參數化，而非 `interface{}`。
* **從 Textual 遷移。** 響應式屬性成為 `update` 中明確的 `Msg` 轉換。CSS 規則成為繪製時期的 `Theme` + `Style`。計時器監聽器成為 `Subscription.interval`。
