---
sidebar_position: 1
title: "架構"
description: "Verum TUI 框架的七層架構與其設計考量。"
locale: "zh-tw"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/zh-tw/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "core.term 的架構概念指南；涵蓋 Layer 0–6 的 33 個測試套件中有 30 個已於直譯器下通過（raw/capabilities 與 app/accessibility 為 complete、app/command 為 stable、19 個元件中的 18 個為 partial），而 render/{diff, graphics} 與 widget/canvas 仍為 unverified。"
---

# 架構 {#architecture}

`core.term` 拆分為七個層級。每一層都擁有單一職責，並且僅相依於其下方的層級，因此你可以依程式所需的確切抽象層級直接切入使用。

```mermaid
flowchart TB
    subgraph L6["Layer 6 — 應用程式框架"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Layer 5 — 元件"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Layer 4 — 佈局"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Layer 3 — 繪製"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Layer 2 — 樣式"]
      Color --> Style --> Theme
    end
    subgraph L1["Layer 1 — 事件"]
      Parser["InputParser 有限狀態機"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Layer 0 — 原始 I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 快速開始 {#quick-start}

不需啟動第 6 層事件迴圈，即可直接組合第 2、3、4 層（`Style`、`Buffer` 與 `Rect`）：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## 設計原則 {#design-principles}

1. **以具象化取代黑魔法。** 副作用是由執行時期解譯的值（`Command`、`Subscription`）——`update` 維持純粹。
2. **善用語言本身。** 本框架直接建構於 `core.async` 的 `Poll`、`Context`、`noop_context`、`Stream`、`StreamNext` 與 `AsyncIterator` 協定，以及 `core.time.Instant` 計時器之上——不會引入獨立的執行時期或 `core.sync` 原語。
3. **可組合而非單體式。** 元件是帶有 `render` 方法的普通型別；佈局是將 `Rect` 與子條件或軌道映射為 `List<Rect>`（`GridLayout` 則為 `List<List<Rect>>`）的純函式。
4. **協定優先於繼承。** `Widget`、`StatefulWidget`、`Styled`、`Shape` 皆為小型協定；以組合取代深層類別階層。
5. **始終採用工業級 Unicode 支援。** 游標導覽與顯示寬度處處皆以字素叢集為單位，而非 UTF-8 位元組。

## Layer 0 — 原始 I/O {#layer-0-raw-i-o}

模組：`core.term.raw`

| 檔案 | 職責 |
|---|---|
| `termios.vr` | `PosixTerminal` — 在 macOS 上透過 `core.sys.darwin.libsystem` 儲存／還原 POSIX 終端機狀態，在 Linux 上則透過直接 `ioctl`（`TCGETS`/`TCSETSF`）系統呼叫 |
| `wincon.vr` | `WindowsTerminal` — 透過 `core.sys.windows.kernel32` 進行 Windows Console API / 虛擬終端機處理 |
| `escape.vr` | `EscapeWriter`、`ClearMode` — CSI / OSC / DCS 輔助工具與跳脫序列建構器 |
| `screen.vr` | 替代螢幕進入／離開、終端機大小查詢（`get_terminal_size`）與游標位置查詢（`query_cursor_position`） |
| `cursor.vr` | 游標移動、儲存／還原、可見性、形狀（`CursorShape`）與 DSR 位置查詢 |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`，以及 OSC 11 背景查詢（`query_background_color`） |
| `clipboard.vr` | OSC 52 設定／取得（`clipboard_set`、`clipboard_get`） |

`core.term.raw` 與 `core.term.event.source` 皆不直接宣告 libc：在 Linux 上，終端機模式控制、讀取、寫入與輪詢皆透過直接 `core.sys.linux.syscall` 呼叫（`ioctl`、`read`、`write`、`ppoll`）路由；在 macOS 上，則透過文件規範的 `core.sys.darwin.libsystem` 邊界路由；在 Windows 上，則使用 `core.sys.windows.kernel32`。關於支配產生 AOT 程式的平台規則，請參閱[嚴格目標邊界](/zh-tw/docs/architecture/no-libc-architecture)。

`RawTerminal` 擴充了 `Read + Write`：後端會緩衝對外發送的跳脫序列，並提供原始位元組讀取與限時回覆輔助函式（`blocking_read`、`poll_read`、`query_cursor_position`、`query_background_color`），而將位元組串流解碼為結構化輸入事件則是 Layer 1 的工作。

## Layer 1 — 事件 {#layer-1-events}

模組：`core.term.event`

有限狀態機輸入剖析器（`InputParser`）會將位元組串流轉換為結構化事件（`Event.Key`、`Event.Mouse`、`Event.Resize`、`Event.Paste`、`Event.FocusGained`、`Event.FocusLost`）。現有兩種前端：

* `EventStream` — 同步、阻塞式（`read`）或限時輪詢（`poll`、`poll_result`）。
* `AsyncEventStream` — 實作 `AsyncIterator`（供 `for await` 使用）與 `Stream`，並提供 `next_event()` 供跨 Linux、macOS 與 Windows 的 `select` 分支使用。

滑鼠事件透過 `parse_sgr_mouse` 以 SGR 擴充格式（Mode 1006，`CSI < ... M/m`）解碼。`RawTerminal.set_mouse_capture(true)` 會啟用一般追蹤、任意事件追蹤與 SGR 擴充編碼（`?1000h`、`?1003h`、`?1006h`），使終端機以 SGR 格式回報滑鼠輸入。

## Layer 2 — 樣式與顏色 {#layer-2-style-color}

模組：`core.term.style`

`Color` 是一個和型別，涵蓋 `Reset`、16 種具名 ANSI 基礎色（`Black` 至 `White`，加上 `DarkGrey` 與 `Grey`）、`Ansi256(Int)`、`TrueColor(Rgb)` 以及 `FromHsl(Hsl)`。目標終端機的 `ColorProfile` 會在啟動時進行偵測；`adapt_color()` 會使用 CIELAB（`Lab`，透過 `Rgb.to_lab()`）感知距離而非樸素的 RGB 歐幾里得距離，將 `Color` 降階至終端機的最佳近似色，藉此在 16 色 shell 上保留表觀亮度與色相。

主題為一等公民：`Theme` 指派的是語意樣式角色（`surface`、`surface_dim`、`primary`、`secondary`、`error`、`warning`、`success`、`info`、`text`、`text_muted`、`selection`、`cursor` 與邊框角色）而非原始顏色，因此應用程式能在執行時期藉由替換主題來切換深色↔淺色模式，而不必更動每一個元件。

## Layer 3 — 繪製 {#layer-3-rendering}

模組：`core.term.render`

繪製引擎採用雙重緩衝。每個影格：

1. 應用程式將元件繪製至 `next: Buffer`。
2. `flush_diff(writer, prev, next, profile)` 發出從 `prev` 過渡至 `next` 所需的最少跳脫序列。
3. 交換緩衝區；先前的 `next` 成為 `prev`。

差異演算法有三條快速路徑：

* **列層級略過（Row-level skip）** — 在兩個緩衝區中完全相同的列不會發出任何位元組。
* **自然推進（Natural advance）** — 同一列中的連續儲存格不需要游標移動。
* **CUF/CUB 合併（CUF/CUB collapse）** — 同一列中的任何水平游標跳躍都會合併為單一 `ESC [ n C` / `ESC [ n D`。

整個影格都會包裹在 Mode 2026 同步輸出（`begin_sync` / `end_sync`）之中，因此終端機要嘛顯示完整的新影格，要嘛顯示完整的舊影格——絕不會出現撕裂的中間畫面。

## Layer 4 — 佈局 {#layer-4-layout}

模組：`core.term.layout`

三種佈局引擎，各自適合不同的問題：

* **`TermLayout`（`Layout`）** — 5 階段條件求解器，依 `LayoutConstraint`（`Constraint`）分割矩形：`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill`。速度最快。
* **`FlexLayout`** — CSS Flexbox Level 1，包含多行換行（`FlexWrap`）、`grow`、`shrink` 以及 `JustifyContent` / `AlignItems` / `AlignContent` 對齊模式。
* **`GridLayout`** — CSS Grid Level 1，具備 `GridTrack` 變體 `Fixed(Int)`、`Fr(Float)`、`MinMax(Int, Int)` 與 `Auto`（尺寸等同於 `Fr(1.0)`），外加欄間距與列間距。

`TermLayout.split` 與 `FlexLayout.compute` 回傳 `List<Rect>`，而 `GridLayout.compute` 回傳以 `cells[row][col]` 索引的二維 `List<List<Rect>>`——不論是由哪個引擎計算出來，元件都只接收純粹的 `Rect` 區域。

## Layer 5 — 元件 {#layer-5-widgets}

模組：`core.term.widget`

19 種內建元件中有 18 種實作 `Widget`（無狀態——`render(&self, area: Rect, buf: &mut Buffer)`）或 `StatefulWidget`（帶有相關型別 `type State` 與 `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`），而 `TermSplit`（`core.term.widget.split`）則直接公開 `layout(...)` 與 `render_divider(...)`。完整清單請參閱[元件索引](../widgets/overview.md)。

## Layer 6 — 應用程式框架 {#layer-6-app-framework}

模組：`core.term.app`

Elm 架構：`Model`（`type Msg`、`update(&mut self, msg) -> Command<Self.Msg>`、`view(&self, frame: &mut Frame)`，外加選用的預設方法 `init`、`handle_event`、`subscriptions` 與 `on_quit`），並由 `run` 或 `run_async` 驅動。執行時期會將 `Command` 與 `Subscription` 解譯為值——`update` 保持純粹，而作用中的 `AppPlan` 節點則透過 `noop_context()` 在 UI 迴圈上協作式地步進。`core.term.app` 也提供互動式提示（`confirm`、`select`、`input`、`multi_select`、`password`）與 OSC 133 語意區域（`SemanticZone`、`write_semantic_zone`）。

完整說明請參閱[Verum 中的 Elm 模式](./elm-pattern.md)。
