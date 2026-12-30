---
sidebar_position: 4
title: "繪製"
description: "儲存格、緩衝區、差異比對、同步輸出 — 單一影格如何轉換為終端機位元組。"
locale: "zh-tw"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/zh-tw/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "core.term.render 的概念指南；core-tests/term/render/viewport 與無頭 Buffer 元件渲染已於直譯器下通過（partial），而 core-tests/term/render/{diff, graphics} 仍為 unverified。"
---

# 繪製 {#rendering}

`Frame` 是指向 `Buffer` 的唯寫檢視。`Buffer` 是一個以 `y * width + x` 索引的扁平 `List<RenderCell>`（`core.term.render` 會將 `RenderCell` 重新匯出為 `Cell`）。每個儲存格都儲存一個擴充字素叢集（UTF-8 文字）及其 `Style`。

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 擴充叢集，例如 "a"、"ñ"、"漢"
    style:    Style,
    skip:     Bool,    // 寬字元叢集的第二個儲存格
};
```

## 快速開始 {#quick-start}

配置一個無頭模式 `Buffer`，在儲存格座標寫入帶樣式文字，並驗證邊界：

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## 雙重緩衝 {#double-buffering}

`Terminal` 擁有兩個緩衝區：

```mermaid
flowchart LR
    V["model.view"] -->|寫入| Next["next: Buffer"]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["終端機位元組"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev["prev: Buffer"]
```

* `model.view(frame)` 填滿 `next`。
* `flush_diff` 逐格走訪 `prev` 與 `next`，並發出在真實終端機上從 `prev → next` 轉換所需的最少跳脫序列。
* 交換緩衝區；舊的 `next` 成為新的 `prev`。

對於直接進行繪圖的模型，可呼叫 `terminal.begin_frame()?` 來清除繪圖緩衝區並取得終端機大小變更。將 `terminal.frame_mut()` 傳遞給檢視，接著呼叫 `terminal.present()?` 以寫入變更並套用所請求的游標位置。`terminal.draw(callback)` 則會執行同樣的三個步驟。

在 `terminal.init()?` 之後，呼叫 `terminal.restore()` 以還原游標、離開替代螢幕並還原原始輸入設定。還原作業會嘗試每一個已取得的步驟，並回傳第一個 I/O 錯誤。發生錯誤後你可以重試。重複執行已成功的還原不會產生任何終端機輸出。

## 差異演算法 {#diff-algorithm}

`flush_diff` 有三條快速路徑：

| 快速路徑 | 觸發條件 | 發出的位元組 |
|---|---|---|
| **略過整列（Row skip）** | 整列在 `prev` 與 `next` 中皆相同 | 0 |
| **自然推進（Natural advance）** | 下一個儲存格為 `(cursor_x + 1, cursor_y)` | 0（僅輸出該儲存格） |
| **單一 CUF/CUB** | 移動為同一列內的水平移動 | `ESC [ n C` 或 `ESC [ n D` |
| 後備路徑 | 任何其他移動 | 絕對定位 `CUP (y;x)` |

樣式轉換會進行合併：具備相同樣式的連續儲存格會共用單一 SGR 序列。當某個修飾詞被*清除*時（例如從粗體變為非粗體），演算法會發出 `CSI 0 m` 來重設，然後再重新設定目標樣式——大多數終端機並沒有單一位元組的「取消粗體」SGR。

## 同步輸出（Mode 2026） {#synchronized-output-mode-2026}

整個影格都會被包裹起來：

```
ESC [ ? 2026 h   (開始同步更新)
 … 所有差異內容 …
ESC [ ? 2026 l   (結束)
```

相容的終端機會緩衝整段序列，並以不可分割的方式一次提交，或是維持在舊影格——不會產生撕裂。不相容的終端機則會忽略此 DECSET/DECRST 私有模式序列（`?2026h` / `?2026l`）並照常繪製，就如同它不存在一樣。

## 儲存格寬度（Unicode） {#cell-widths-unicode}

`RenderCell.width()`（可透過 `Cell.width()` 存取）由 `grapheme_width()` 計算，該函式近似實作了 UAX #11 + UTS #51：

* **0 欄** — 組合標記（Mn/Me，多種文字系統）、ZWJ、變體選擇器、雙向文字格式控制符、軟連字號。
* **2 欄** — 東亞寬字元／全形字元（East Asian Wide / Fullwidth）、CJK 統一漢字、韓文音節、Extended_Pictographic。
* **表情符號呈現覆寫** — 象形基礎字元 + `U+FE0F`（VS16）會強制設為 2 欄；象形字元 + `U+FE0E`（VS15）則會退回 1 欄。
* **國旗** — 叢集中相鄰的兩個區域指示符號（Regional Indicator Symbols）會合起來繪製為 2 欄。

寬字元叢集會佔用兩個相鄰的儲存格；第二個儲存格會標記為 `skip`，使差異繪製器不會輸出殘缺的半個字形。

## 檢視埠模式 {#viewport-modes}

```verum
// 由 `core.term.render` 重新匯出為 `Viewport`（`RenderViewport` 的別名）
public type Viewport is
    | Fullscreen                       // 接管整個終端機
    | Inline { public height: Int }    // 最後 `height` 列，上方保留捲回歷史
    | Fixed { public area: Rect };     // 明確的矩形區域，用於嵌入
```

`core.term.render.viewport` 定義了 `Viewport`（`RenderViewport`），用於建立全螢幕、內嵌與固定區域繪製幾何的模型。目前，`Terminal.new()` 一律初始化為 `Fullscreen`，且 `Terminal.enter()` 會無條件進入替代螢幕；內嵌與固定區域工作階段必須直接透過 `RawTerminal` 與 `Buffer` / `flush_diff` 來管理。

## 圖形協定 {#graphics-protocols}

模組：`core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` 會自動選用：

1. **Kitty 圖形協定**（base64 APC，優先選用）
2. **Sixel** 接受 RGB24 像素。其他格式會在繪製器寫出任何控制序列前先回傳 `IoErrorKind.Unsupported`。
3. **iTerm2 內嵌圖片**（OSC 1337）
4. **點字後備（Braille fallback）**（U+2800..U+28FF，隨處可用）

## 效能調校旋鈕 {#performance-knobs}

* **記憶體配置。** `Buffer.new(w, h)` 會配置一個大小為 `w * h` 的 `List<RenderCell>`；調整大小很少發生。請避免在每個影格建立一次性的 `Buffer`——應就地變更影格的緩衝區。
* **樣式套用順序。** `buf.set_style(rect, style)` 會修補每一個儲存格；建議直接將目標樣式傳給 `Buffer.set_string` 與 `RenderCell.set_char`，以省去第二次掃描。
* **列略過敏感度。** 如果你的應用程式每個影格都繪製完全相同的內容，列層級快速路徑會確保不發出任何位元組，並讓迴圈在整個影格預算期間皆阻塞於 `poll`。
