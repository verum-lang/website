---
sidebar_position: 5
title: "API 参考 —— 事件"
description: "终端事件 API 参考：Event、KeyEvent、MouseEvent、EventStream、InputParser 与 Modifiers。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/zh/docs/stdlib/term/reference/api-event"
---

# API 参考 —— 事件 {#api-reference-events}

所有类型均位于 `core.term.event`。

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

implement Event {
    fn is_key(&self)    -> Bool;
    fn is_mouse(&self)  -> Bool;
    fn is_resize(&self) -> Bool;
    fn as_key(&self)    -> Maybe<KeyEvent>;
    fn as_mouse(&self)  -> Maybe<MouseEvent>;
}
```

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;

implement KeyEvent {
    fn code(&self) -> KeyCode;
    fn modifiers(&self) -> Modifiers;
    fn kind(&self) -> KeyEventKind;
    fn press(code: KeyCode) -> KeyEvent;
    fn with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent;
    fn is_ctrl_c(&self) -> Bool;
    fn is_escape(&self) -> Bool;
    fn is_enter(&self)  -> Bool;
}
```

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // F1..F35 —— 变体名称为 `Fn`，而非 `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // 而非 `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // 关闭 NumLock 时的小键盘 5 键
    | Null;                 // Ctrl+Space 或 NUL 字节
```

此处不存在 `Media(MediaKey)` 也不存在 `Modifier(ModifierKey)`——Kitty 协议所报告的媒体键与修饰键未在此建模。`KeypadBegin` 与 `Null` 为真实存在的变体（此前文档曾遗漏）。

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // 是 `is_empty`，而非 `empty`
    fn to_text(&self) -> Text;
}
```

| 常量 | | |
|---|---|---|
| `Modifiers.NONE` | | |
| `Modifiers.SHIFT` | `Modifiers.CTRL` | |
| `Modifiers.ALT` | `Modifiers.SUPER` | |
| `Modifiers.HYPER` | `Modifiers.META` | |

## `MouseEvent` {#mouseevent}

```verum
implement MouseEvent {
    fn kind(&self) -> MouseEventKind;
    fn position(&self) -> (Int, Int);
    fn modifiers(&self) -> Modifiers;
}

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

SGR 解码器接收一个按键码和两个正整数坐标。对于不支持的按键报告、无效的终结字节或不完整的位置信息，它返回 `Maybe.None`。无按键按下的移动报告生成 `Moved`。解析器在多次 `feed` 调用之间会保留部分输入状态。[XTerm 鼠标跟踪规范](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

## `EventStream` {#eventstream}

```verum
public type EventStream is { ... };

EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
    fn poll(&mut self, timeout: Duration) -> Maybe<Event>
    fn poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
    fn read(&mut self) -> IoResult<Event>
    fn try_read(&mut self) -> Maybe<Event>
    fn drain_pending(&mut self) -> List<Event>
    fn reset(&mut self)
```

该流在再次读取文件描述符之前会先投递队列中的待处理事件。使用 `poll_result(timeout)` 可以区分超时（`Ok(None)`）、解码成功的事件（`Ok(Some(event))`）以及输入错误（`Err(error)`）。输入流结束（EOF）会在最后一个排队事件之后报告 `UnexpectedEof`。便捷方法 `poll` 和 `try_read` 在超时或发生输入错误时均返回 `None`。该流必须是对应文件描述符的唯一读取者。

单个 ESC 字节会启动一个 30 毫秒的等待窗口，用于识别 Alt 组合键或终端控制序列。若该时间间隔到期，流会发出一个 Escape 按键事件。短时间轮询共用同一个截止时间。若及时收到第二个字节，则可将此前缀转化为方向键或 Alt 组合键。

## `AsyncEventStream` {#asynceventstream}

```verum
public type AsyncEventStream is { ... };

AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream

implement AsyncIterator for AsyncEventStream {
    type Item = Event;
    async fn next(&mut self) -> Maybe<Event>
}
```

在 Linux 和 macOS 上，`events.next_event()` 返回一个可用于 `select` 的 `StreamNext<AsyncEventStream>`。它每次轮询（turn）检查一次描述符，并在流的解析器中保留部分输入。丢弃一个未完成的 future 不会消耗下一个事件，后续消费者仍可读取。到达 EOF 或发生读取错误时，迭代以 `Maybe.None` 结束。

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

VBC（Verum 字节码）解释器在 macOS 上支持此描述符路径。原生 macOS 编译在证明固定大小轮询缓冲区的存储属性时可能会中止。

## 鼠标协议辅助函数 {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // 启用跟踪（X10 + Any + SGR）
fn mouse_disable_sequence() -> Text;
```
