---
sidebar_position: 4
title: "키보드 및 마우스"
description: "KeyCode 패턴 매칭부터 SGR 마우스까지 모든 계층의 입력을 처리하는 방법을 설명합니다."
locale: "ko"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/ko/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "core.term.event 키보드 및 SGR 마우스 처리 가이드입니다. core-tests/term/event/{keys, types}가 인터프리터에서 통과하며(partial), 실시간 TTY 입력 파싱과 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
---

# 키보드 및 마우스 {#keyboard-mouse}

## 빠른 시작 {#quick-start}

`KeyEvent`와 `ResizeEvent` 값을 생성하고 보조 키, 키 이름, 이벤트 종류 헬퍼를 확인합니다:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## 키 이벤트 {#key-events}

키보드 입력은 `Event.Key(ke)`로 전달됩니다. `ke.code()`로 키 코드를 읽고 `ke.modifiers()`로 보조 키(modifier) 플래그를 확인합니다. ANSI `InputParser`는 인식된 키 시퀀스에 대해 `KeyEventKind.Press`를 방출합니다.

### 매칭 {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // 배리언트 이름은 `F`가 아니라 `Fn`입니다
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### 자주 쓰이는 패턴 {#common-patterns}

* **Vim 스타일 탐색** — 하나의 분기(arm)에 `KeyCode.Char('j') | KeyCode.Down`을 함께 배치합니다.
* **전역 단축키** — `handle_event`에서 모드별 분기 전에 먼저 가로챕니다:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **모드 전환** — 모델에 `Mode`를 저장하고 가장 먼저 이에 대해 매칭합니다.

## 마우스 이벤트 {#mouse-events}

SGR 모드에서 마우스 보고는 `Event.Mouse(me)`로 전달됩니다. 파서는 터미널의 1 기반 열과 행을 0 기반 위치로 변환합니다. 버튼 동작, 이동 및 휠 입력을 구분하려면 `me.kind()`를 사용합니다. Shift, Alt 및 Ctrl은 `me.modifiers()`를 통해 계속 확인할 수 있습니다.

`MouseEventKind`의 배리언트:

* `Down(button)` / `Up(button)` / `Drag(button)` — 여기서 `button: Left | Right | Middle`입니다.
* `Moved` — 버튼을 누르지 않은 상태에서 터미널 위의 포인터 이동입니다.
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### 히트 테스트 {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // 위젯 내부를 클릭함
}
```

### 드래그 처리 {#drag-handling}

상태에 `dragging: Bool` 플래그를 유지하고, 이 플래그가 설정된 동안 `Drag(button)`을 사용합니다. `SplitState.handle_mouse`가 이 패턴을 잘 보여줍니다.

## 붙여넣기 이벤트 {#paste-events}

`RawTerminal.set_bracketed_paste(true)`는 모드 2004(`?2004h` / `?2004l`)를 전환하지만,
`Terminal.enter()`는 모드 2004를 자동으로 활성화하지 않으며 `InputParser`는 현재
CSI `200~` / `201~` 브래킷 붙여넣기 시퀀스가 아니라 OSC 52 클립보드 응답을
디코딩할 때만 `Event.Paste(Text)`를 방출합니다.

## 포커스 이벤트 {#focus-events}

모드 1004를 지원하는 터미널에서는 `Event.FocusGained` / `Event.FocusLost`가 전달됩니다. 다음과 같은 경우에 유용합니다:

* 창이 백그라운드에 있을 때 애니메이션이나 타이머 일시 중지
* 셸 프롬프트에 "현재 편집 중" 표시 기록
* 포커스를 잃은 동안 변경되었을 수 있는 데이터 새로 고침

## 기본 디스패처 {#default-dispatchers}

대화형 위젯 상태 타입은 `Bool`을 반환하는 키 처리 헬퍼를 노출합니다:

| 상태 타입 | 메서드 및 키 바인딩 |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs 스타일([레퍼런스](../reference/api-widgets.md#textinput) 참고) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-lite + Enter로 줄바꿈 삽입 |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — 검색을 위한 Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Ctrl+방향키로 크기 조절 |

`handle_event`는 다음 순서로 동작해야 합니다:

1. 전역 단축키를 먼저 분기합니다.
2. 포커스된 위젯의 `handle_key`로 라우팅합니다.
3. 앱 수준 동작으로 폴백합니다.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // 전역
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // 포커스된 위젯별 처리
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

그런 다음 `update`에서 다음과 같이 처리합니다:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
