---
sidebar_position: 1
title: 概觀
description: Verum TUI 框架——從原始終端機到應用程式執行期的七層架構。
locale: "zh-tw"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/zh-tw/docs/stdlib/term/overview"
status: partial
status_detail: "直譯器一致性測試已通過 core-tests/term：raw/capabilities 與 app/accessibility 為 complete，app/command 為 stable，raw/{clipboard, escape, mod}、全部 style/* 子模組、全部 event/* 子模組（keys、mouse、parser、source、stream、types）、全部 layout/* 子模組、render/{buffer, cell, frame, viewport}、app/{prompt, subscription} 以及小工具測試套件（包含 widget/canvas 的 partial 涵蓋率）具備 partial 涵蓋率；render/{diff, graphics} 仍為 unverified。"
---

# `core.term` — 終端機 / TUI 框架 {#core-term-terminal-tui-framework}

Verum 的 TUI 框架是一個七層堆疊。每一層都是獨立自足的：您可以單獨使用原始模式來實作殼層、使用算繪引擎產生指令碼輸出，或是使用完整的應用程式框架打造互動式應用程式。

```mermaid
flowchart TB
    L6["第 6 層 — 應用程式框架<br/>Model · Update · View · Subscriptions · Commands"]
    L5["第 5 層 — 小工具程式庫<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["第 4 層 — 版面配置引擎<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["第 3 層 — 算繪引擎<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["第 2 層 — 樣式與色彩<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["第 1 層 — 事件系統<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["第 0 層 — 原始終端機 I/O<br/>termios / WinCon · 跳脫序列 · 終端機能力"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 使其達到生產等級的特性 {#what-makes-it-production-grade}

| 領域 | Verum `core.term` |
|---|---|
| **非同步** | `Command.Async(Heap<dyn AppFuture<Msg>>)` 與 `Subscription`（`Interval`、`Every`、`Once`、`StreamSub`、`Batch`）會在應用程式迴圈中與終端機輸入協作式地步進執行。 |
| **取消機制** | 當收到 `Command.Quit` 或 `Ctrl+C` 時，作用中的命令與訂閱計畫會停止輪詢（poll），執行 `model.on_quit()`，呼叫 `Terminal.restore()` 還原游標、替代螢幕與原始模式，而待處理的計畫會在迴圈返回時卸除（drop）。 |
| **Unicode** | 字素叢集（grapheme-cluster）游標與寬度計算（UAX #11 / UAX #29 / UTS #51 近似實作）——支援中日韓全形字元、結合標記、ZWJ 序列、VS15/VS16 顯示覆寫與國旗區域指示符。 |
| **版面配置** | `TermLayout`（`LayoutConstraint`）、CSS Flexbox Level 1（`FlexLayout`）與 CSS Grid Level 1（`GridLayout`），外加捷徑函式與寬度斷點。 |
| **樣式** | 基於 CIELAB 感知的調適性色彩降階；從 TrueColor → 256 色 → 16 色不致產生顯著色偏。 |
| **圖形** | Kitty、Sixel、iTerm2 與盲文（Braille）後備方案——依據 `TermCapabilities` 自動偵測。 |
| **差異算繪** | 雙緩衝、列層級快速路徑跳過、游標移動最佳化，以及同步輸出（Mode 2026）。 |
| **滑鼠 / 貼上 / 焦點** | SGR 擴充滑鼠、焦點事件（Mode 1004）、OSC 52 貼上解碼，以及 `RawTerminal.set_bracketed_paste(Bool)`（Mode 2004 切換；`InputParser` 尚未剖析 CSI `200~`/`201~` 訊框界定）。 |
| **剪貼簿** | OSC 52 讀寫功能，內建於 `core.term.raw.clipboard`。 |
| **無障礙功能** | OSC 133 語意區域（`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`）。 |

## 選擇終端機層級 {#choosing-a-terminal-layer}

| 需求 | 層級與模組 | 主要 API |
| --- | --- | --- |
| 具備 Elm 風格狀態迴圈與非同步命令的完整互動式 TUI 應用程式 | 第 6 層 — `core.term.app` | `Model`、`Command`、`Subscription`、`run`、`none`、`quit` |
| 可重複使用的 UI 小工具（邊框、段落、表格、清單、樹狀結構、分頁） | 第 5 層 — `core.term.widget` | `Widget`、`Block`、`Paragraph`、`Table`、`SelectableList`、`Tree` |
| 響應式盒模型、Flexbox 與 Grid 區域分割 | 第 4 層 — `core.term.layout` | `Rect`、`TermLayout`、`LayoutConstraint`、`FlexLayout`、`GridLayout` |
| 無介面／離屏儲存格緩衝區與差異算繪 | 第 3 層 — `core.term.render` | `Cell`、`Buffer`、`Frame`、`Viewport` |
| 感知色彩降階、佈景主題與 OSC-8 超連結防護 | 第 2 層 — `core.term.style` | `Color`、`Rgb`、`Hsl`、`Style`、`Theme`、`is_safe_uri_for_osc` |
| 鍵盤、SGR 滑鼠、焦點與貼上事件剖析 | 第 1 層 — `core.term.event` | `Event`、`KeyEvent`、`KeyCode`、`MouseEvent`、`InputParser` |
| 原始 TTY 控制、ANSI/OSC 跳脫建構器、剪貼簿與能力偵測 | 第 0 層 — `core.term.raw` | `RawTerminal`、`EscapeWriter`、`TermCapabilities`、`build_csi`、`build_osc` |

## 快速入門 {#quick-start}

### 純離屏小工具算繪（無需 TTY 即可執行） {#pure-term-render}

以零終端機 I/O 將帶邊框的 `Block` 小工具算繪至記憶體中的 `Buffer`：

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### 互動式 Elm 架構應用程式 {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## 閱讀指南 {#reading-map}

* **概念** — [架構](./concepts/architecture.md)、[Elm 模式](./concepts/elm-pattern.md)、[事件迴圈](./concepts/event-loop.md)、[算繪](./concepts/rendering.md)、[版面配置](./concepts/layout-system.md)。
* **小工具** — [所有內建小工具索引](./widgets/overview.md)及精簡範例。
* **指南** — [非同步命令與訂閱](./guides/async-commands.md)、[樣式與佈景主題](./guides/styling-theming.md)、[版面配置範本](./guides/layout-guide.md)。
* **範例** — [計數器](./examples/counter.md)、[TODO 應用程式](./examples/todo-app.md)、[儀表板](./examples/dashboard.md)。
* **參考文件** — 依層級整理的完整 API 介面位於[參考章節](./reference/api-widgets.md)。
* **比較** — [`core.term` 與 Ratatui、Textual、Ink 及 Bubble Tea 的對比](./comparisons.md)。
