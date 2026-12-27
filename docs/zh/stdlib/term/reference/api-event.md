---
sidebar_position: 5
title: "API 参考 —— 事件"
description: "Event、KeyEvent、MouseEvent、ResizeEvent、EventStream、AsyncEventStream、InputParser 与 Modifiers。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/zh/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "core.term.event 中已实现事件类型、ANSI InputParser 以及同步/异步事件流；core-tests/term/event/{keys, types} 在 INVENTORY.md 中仍处于未验证状态。"
---

# API 参考 —— 事件 {#api-reference-events}

所有类型均位于 `core.term.event`。

## 快速开始 {#quick-start}

构造带修饰键的键盘事件，将其封装为 `Event`，并检查按键谓词与名称：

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

| 方法 | 签名 |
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

| 方法 | 签名 |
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
    | Fn(Int)               // Function keys F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Keypad 5 with numlock off
    | Null;                 // Ctrl+Space or a NUL byte
```

| 方法 | 签名 |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Kitty 键盘协议上报的媒体键与独立修饰键未在 `KeyCode` 中建模。

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| 方法 | 签名 |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| 常量 | 位值 |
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

| 方法 | 签名 |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

SGR 解码器接收一个按键码与两个从 1 开始的正坐标，并返回从 0 开始的 `(column, row)` 位置。对于不支持的按键报告、无效终止字节或不完整位置，返回 `Maybe.None`。无按键按下的移动报告会产生 `MouseEventKind.Moved`。解析器会在多次 `feed` 调用之间保留不完整输入。请参阅 [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)。

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

使用 `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent` 构造，并通过公开字段或 `columns(&self) -> Int` 与 `rows(&self) -> Int` 读取尺寸。

## `InputParser` {#inputparser}

`InputParser` 是有限状态 ANSI 输入解码器，支持 UTF-8 字符、控制键、CSI/SS3 序列、OSC 载荷以及 SGR 鼠标报告。

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` 处理字节切片并返回识别到的事件数量。`next_event` 按先进先出顺序弹出已入队事件。`reset` 将状态机重置为初始状态并丢弃所有不完整序列。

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

事件流会先交付队列中的事件，再重新读取文件描述符。使用 `poll_result(timeout)` 可以区分超时（`Result.Ok(Maybe.None)`）、解码成功的事件（`Result.Ok(Maybe.Some(event))`）以及输入错误（`Result.Err(error)`）。输入结束会在最后一个队列事件之后报告 `IoErrorKind.UnexpectedEof`。便捷方法 `poll` 与 `try_read` 在超时或输入错误时返回 `Maybe.None`。事件流必须是该描述符的唯一读取者。

单个 ESC 字节会启动 30 毫秒的等待窗口，以判断后续是否为 Alt 组合键或终端控制序列。若该时间窗口超时，流会发出一个 Escape 按键事件。多次短轮询共享同一截止时间。在时限内到达的第二个字节可以将该前缀解析为方向键或 Alt 组合键。

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

在 Linux 和 macOS 上，`events.next_event()` 返回可用于 `select` 的 `StreamNext<AsyncEventStream>`。它每轮轮询描述符一次，并在流的解析器中保留不完整输入。丢弃挂起的 Future 会使下一个事件仍可被后续消费者读取。遇到 EOF 或读取错误时迭代以 `Maybe.None` 结束。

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

VBC 解释器在 macOS 上支持此描述符路径。原生 macOS 编译在证明固定大小轮询缓冲区的存储时可能会中止。

## 鼠标协议辅助函数 {#mouse-protocol-helpers}

同时从 `core.term.event` 和 `core.term.event.mouse` 重新导出：

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
