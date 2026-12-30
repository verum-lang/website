---
sidebar_position: 6
title: "比較"
description: "core.term 與 Ratatui、Textual、Ink 及 Bubble Tea 的比較。"
status: partial
status_detail: "core.term 架構的比較概觀；core-tests/term 的 33 個測試套件中有 30 個已於直譯器下通過（raw/capabilities 與 app/accessibility 為 complete、app/command 為 stable、19 個元件中的 18 個為 partial），而 render/{diff, graphics} 與 widget/canvas 仍為 unverified。"
locale: "zh-tw"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/zh-tw/docs/stdlib/term/comparisons"
---

# 與其他 TUI 框架的比較 {#comparison-with-other-tui-frameworks}

Verum 的 TUI 堆疊借鑑了既有的成熟終端機框架，同時直接與 Verum 的非同步執行階段、CBGR 記憶體模型與協定系統整合。

## 快速開始 {#quick-start}

不需連結即時 TTY，即可同時測試最簡 TEA `update` 狀態轉換與無頭模式 `Buffer` 快照：

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## 一覽 {#at-a-glance}

| 面向 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| 架構 | TEA — Elm | 即時模式 | 響應式 / CSS | React + hooks | TEA — Elm |
| 繪製 | 雙重緩衝 + 差異比對 + 跳列 + 同步輸出 | 雙重緩衝 + 差異比對 | 差異比對 + 髒區域 | VDOM 差異比對 | 雙重緩衝 + 差異比對 |
| 佈局 | Constraint + **Flex** + **Grid** | 僅 Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss 手動 |
| 元件 | 內建 19 種 | 約 20 種 | 約 40 種 | 透過 Ink UI 約 15 種 | Bubbles 套件（約 15 種） |
| 非同步 | 原生 `task(future)` | 手動接線 `tokio` | `async def`，原生 | async/await | `tea.Cmd` = `func() Msg` |
| 訂閱 | 一等公民 `Subscription` | 手動 | CSS 監聽器，響應式 | `useEffect` | `tea.Sub`（已由 `Cmd` 取代） |
| 取消機制 | 結構化、自動 | 手動 | 自動 | 手動 | 手動 |
| Unicode | 感知字素叢集；ZWJ 表情符號、國旗 | 透過 `unicode-width` | 完整 | 完整 | `runewidth` |
| 滑鼠 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 圖形 | Kitty + Sixel + iTerm2 + 點字後備 | 透過第三方程式庫 | 有限 | 無 | 無 |
| 剪貼簿 | 內建 OSC 52 | 透過第三方程式庫 | 透過 `pyperclip` | `clipboardy` | `clipboard-go` |
| 無障礙 | OSC 133 區域 | 無 | 部分支援 | 無 | 無 |
| 色彩設定檔 | 自動偵測 + CIELAB 降採樣 | 自動偵測（RGB） | CSS 變數 | 僅 Truecolor | 自動偵測 |
| 測試 | 純粹 `update`，快照 `Buffer` | 模擬終端機 | `pytest` 快照 | `ink-testing-library` | Model 測試 |

## Verum 做得更好的地方 {#what-verum-does-better}

- **開箱即用的圖形支援。** 會根據 `TermCapabilities` 自動選取 Kitty + Sixel + iTerm2 + 點字（Braille）後備繪製。
- **結構化非同步。** `task(fut)` 接受 `AppFuture<Msg>` 值，在 UI 迴圈中與 `Subscription` 計畫一同協作式步進執行；待處理的計畫會在退出時停止輪詢並乾淨地卸除。
- **感知色彩適應。** CIELAB 色彩距離在樸素 RGB 距離會產生偏移的 16 色 Shell 上也能提供忠實的色彩降採樣。
- **完整支援 Flex + Grid。** 除了 `TermLayout` 約束之外，Verum 還內建 CSS Flexbox Level 1（`FlexLayout`）與 CSS Grid Level 1（`GridLayout`），支援 `Fr` 單位與 `MinMax`。
- **端對端強型別。** `Command<Msg>` 與 `Subscription<Msg>` 是依據您應用程式的 `Msg` 型別進行參數化，而非無型別的有效負載。

## Textual 目前更具優勢之處 {#what-textual-does-better-today}

- **宣告式 CSS。** Textual 的 TCSS 是專用的終端機樣式語言。Verum 的 `Theme` + `Style` 建構器則在程式碼中明確達成相同的樣式設定——請參閱[主題樣式指南](./guides/styling-theming.md)。
- **更豐富的內建元件目錄。** Textual 內建超過 40 種元件。Verum 內建 19 種元件；額外的複合元件（`DataTable`、`Switch`、`Markdown`、`DirectoryTree`）可從現有的 `Widget` / `StatefulWidget` 原語組合而成。
- **網頁部署。** Textual 應用程式可透過 `textual serve` 在瀏覽器中執行。透過 WASM + xterm.js 在瀏覽器中部署 Verum TUI 的功能目前尚未實作。

## Ink / React 風格更具優勢之處 {#what-ink-react-style-does-better}

- **元件重用。** React hooks 讓個別元件狀態能以輕量的方式在元件之間共用。Verum 搭配關聯 `State` 型別的 `StatefulWidget` 明確且具備靜態型別，但寫法較為冗長。

## 遷移註記 {#migration-notes}

- **從 Ratatui 遷移。** 繪製層（`Buffer`、`Frame`、`Widget`）高度對應（`Cell`、`set_string`、`set_style`、`get_mut`），而第 6 層則採用 TEA（`Model` / `update` / `view`），而非即時模式事件迴圈。
- **從 Bubble Tea 遷移。** Elm 架構可直接一對一對應：`tea.Cmd` ↔ `Command<Msg>`、`tea.Sub` ↔ `Subscription<Msg>`、`tea.Model.Update` ↔ `Model.update`、`tea.Model.View` ↔ `Model.view`。
- **從 Textual 遷移。** 響應式屬性成為 `update` 中明確的 `Msg` 狀態轉換。CSS 規則成為繪製時的 `Theme` + `Style`。計時器監聽器則成為來自 `core.term.app` 的獨立函式訂閱，例如 `interval(period, || Msg.Tick)`。

### Verum 中的最簡 TEA 模型 {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
