---
sidebar_position: 5
title: API 參考 — 事件
description: "事件相關型別：Event、KeyEvent、MouseEvent、ResizeEvent、EventStream、AsyncEventStream、InputParser 與 Modifiers。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/zh-tw/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "事件型別、ANSI InputParser 與同步／非同步事件串流已於 core.term.event 實作；core-tests/term/event/{keys, types} 於 INVENTORY.md 中仍未驗證。"
---

# API 參考 — 事件 {#api-reference-events}

所有型別皆位於 `core.term.event`。

## 快速開始 {#quick-start}

建構帶有修飾鍵的鍵盤事件、將其包裝為 `Event`，並檢查按鍵述詞與名稱：

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| 方法 | 簽章 |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| 方法 | 簽章 |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // 功能鍵 F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // NumLock 關閉時的小鍵盤 5
    | Null;                 // Ctrl+Space 或 NUL 位元組
```

| 方法 | 簽章 |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Kitty 鍵盤協定所回報的媒體鍵與獨立修飾鍵並未模型化於 `KeyCode` 中。

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| 方法 | 簽章 |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| 常數 | 位元 |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| 方法 | 簽章 |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

SGR 解碼器接收一個按鍵代碼與兩個從 1 開始的正整數座標，並回傳從 0 開始的 `(column, row)` 位置。若遇到不支援的按鍵回報、無效的結尾位元組或不完整的位置，則回傳 `Maybe.None`。未按下按鍵的移動回報會產生 `MouseEventKind.Moved`。剖析器會在多次 `feed` 呼叫之間保留部分輸入。參閱 [XTerm 滑鼠追蹤](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)。

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

使用 `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent` 建構，並透過公開欄位或 `columns(&self) -> Int` 與 `rows(&self) -> Int` 讀取尺寸。

## `InputParser` {#inputparser}

`InputParser` 是一個有限狀態 ANSI 輸入解碼器，支援 UTF-8 字元、控制鍵、CSI/SS3 序列、OSC 負載與 SGR 滑鼠回報。

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` 處理位元組切片並回傳辨識到的事件數量。`next_event` 以 FIFO 順序彈出佇列中的事件。`reset` 將狀態機重設回初始狀態，捨棄任何尚未完成的序列。

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

此串流在再次讀取檔案描述子前，會優先交付佇列中的事件。使用 `poll_result(timeout)` 可區分逾時（`Result.Ok(Maybe.None)`）、已解碼的事件（`Result.Ok(Maybe.Some(event))`）與輸入錯誤（`Result.Err(error)`）。在最後一個佇列事件交付後，輸入結束會回報 `IoErrorKind.UnexpectedEof`。便利方法 `poll` 與 `try_read` 在逾時或輸入錯誤時皆回傳 `Maybe.None`。此串流必須是該檔案描述子的唯一讀取者。

單一 ESC 位元組會啟動一段 30 毫秒的等待，以判斷是否為 Alt 鍵或終端機控制序列。若該時間間隔屆滿，串流會發出一個 Escape 按鍵事件。短時間的輪詢（poll）共用相同的截止時間。若在時限內收到第二個位元組，該前綴就可能轉變為方向鍵或 Alt 鍵。

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// 協定實作：
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

在 Linux 與 macOS 上，`events.next_event()` 會回傳一個 `StreamNext<AsyncEventStream>` 供 `select` 使用。它每次輪詢（turn）僅對檔案描述子進行一次輪詢，並將部分輸入保留在串流的剖析器中。卸除（drop）一個擱置中的 future 仍會使下一個事件保留給後續的消費者。EOF 或讀取錯誤會以 `Maybe.None` 結束疊代。

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

VBC（Verum 位元組碼）直譯器在 macOS 上支援此描述子路徑。原生 macOS 編譯在驗證固定大小輪詢緩衝區所使用的儲存空間時可能會停止。

## 滑鼠協定輔助函式 {#mouse-protocol-helpers}

同時從 `core.term.event` 與 `core.term.event.mouse` 重新匯出：

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // 啟用追蹤（X10 + Any-event + SGR）
mouse_disable_sequence() -> Text   // 依相反順序停用追蹤
```
