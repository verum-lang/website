---
sidebar_position: 5
title: "API 레퍼런스 — 이벤트"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser, Modifiers 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/ko/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "이벤트 타입, ANSI InputParser 및 동기/비동기 이벤트 스트림은 core.term.event에 구현되어 있으며, core-tests/term/event/{keys, types}는 INVENTORY.md에서 미검증 상태입니다."
---

# API 레퍼런스 — 이벤트 {#api-reference-events}

모든 타입은 `core.term.event`에 정의되어 있습니다.

## 빠른 시작 {#quick-start}

수정자 키(modifier)가 포함된 키보드 이벤트를 생성하고 `Event`로 감싼 뒤 키 술어와 이름을 검사합니다:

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

| 메서드 | 시그니처 |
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

| 메서드 | 시그니처 |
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
    | Fn(Int)               // 기능 키 F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // NumLock이 꺼진 상태의 키패드 5
    | Null;                 // Ctrl+Space 또는 NUL 바이트
```

| 메서드 | 시그니처 |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Kitty 키보드 프로토콜에서 보고되는 미디어 키와 단독 보조 키는 `KeyCode`에 모델링되어 있지 않습니다.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| 메서드 | 시그니처 |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| 상수 | 비트 |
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

| 메서드 | 시그니처 |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

SGR 디코더는 버튼 코드와 1 기반의 양수 좌표 두 개를 받아 0 기반 `(column, row)` 위치를 반환합니다. 지원되지 않는 버튼 보고, 잘못된 종료 바이트, 또는 불완전한 좌표에 대해서는 `Maybe.None`을 반환합니다. 버튼이 눌리지 않은 이동 보고는 `MouseEventKind.Moved`를 생성합니다. 파서는 `feed` 호출 사이에 부분 입력을 유지합니다. [XTerm 마우스 추적](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)을 참고하십시오.

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

`ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`로 생성하며, 공개 필드 또는 `columns(&self) -> Int`와 `rows(&self) -> Int`를 통해 크기를 읽을 수 있습니다.

## `InputParser` {#inputparser}

`InputParser`는 UTF-8 문자, 제어 키, CSI/SS3 시퀀스, OSC 페이로드 및 SGR 마우스 보고를 처리하는 유한 상태 ANSI 입력 디코더입니다.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed`는 바이트 슬라이스를 처리하고 인식된 이벤트 수를 반환합니다. `next_event`는 큐에 쌓인 이벤트를 FIFO 순서로 꺼냅니다. `reset`은 부분 시퀀스를 모두 폐기하고 상태 머신을 초기(ground) 상태로 되돌립니다.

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

스트림은 디스크립터를 다시 읽기 전에 큐에 대기 중인 이벤트를 먼저 전달합니다. 시간 초과(`Result.Ok(Maybe.None)`), 디코딩된 이벤트(`Result.Ok(Maybe.Some(event))`), 입력 오류(`Result.Err(error)`)를 구분하려면 `poll_result(timeout)`을 사용하십시오. 입력 끝(EOF)에 도달하면 큐에 남은 마지막 이벤트 이후 `IoErrorKind.UnexpectedEof`를 보고합니다. 편의 메서드인 `poll`과 `try_read`는 시간 초과나 입력 오류 시 `Maybe.None`을 반환합니다. 스트림은 해당 디스크립터의 유일한 리더(reader)여야 합니다.

단일 ESC 바이트가 들어오면 Alt 키 또는 터미널 제어 시퀀스를 기다리기 위해 30밀리초의 대기가 시작됩니다. 이 시간이 만료되면 스트림은 하나의 Escape 키 이벤트를 방출합니다. 짧은 폴링도 동일한 마감 시간을 공유합니다. 제한 시간 내에 두 번째 바이트가 수신되면 해당 접두사는 방향키나 Alt 키로 변환될 수 있습니다.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// 프로토콜 구현:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Linux와 macOS에서 `events.next_event()`는 `select`에서 사용할 수 있는 `StreamNext<AsyncEventStream>`을 반환합니다. 이는 턴마다 디스크립터를 한 번 폴링하고 스트림의 파서에 부분 입력을 유지합니다. 대기 중인 퓨처(future)를 드롭해도 다음 이벤트는 후속 소비자가 계속 읽을 수 있습니다. EOF나 읽기 오류가 발생하면 `Maybe.None`으로 반복이 종료됩니다.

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

VBC(Verum 바이트코드) 인터프리터는 macOS에서 이 디스크립터 경로를 지원합니다. 네이티브 macOS 컴파일은 고정 크기 폴링 버퍼에 사용되는 저장소를 증명하는 과정에서 중단될 수 있습니다.

## 마우스 프로토콜 헬퍼 {#mouse-protocol-helpers}

`core.term.event`와 `core.term.event.mouse` 양쪽에서 모두 다시 내보내집니다(re-export):

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // 추적 활성화 (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // 역순으로 추적 비활성화
```
