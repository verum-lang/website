---
title: Elm 루프를 이용한 간단한 TUI
description: Model / update / view — core.term으로 만드는 대화형 카운터입니다.
locale: "ko"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/ko/docs/cookbook/tui"
---

# 최소한의 TUI {#a-minimal-tui}

Verum의 `core.term` 모듈은 Elm 아키텍처를 따릅니다. **Model**이 상태를
보유하고, **`update(&mut self, msg)`**가 상태를 갱신하여 `Command`를 반환하며,
**`view(&self, frame)`**가 모델을 `Frame`에 렌더링합니다.

### 전체 프로그램 {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

실행합니다.

```bash
$ verum run --release
```

다음과 같이 표시됩니다.

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

**Up** / **Down**(또는 `+` / `-`)을 눌러 카운터를 변경하고, **R**로 초기화하며,
**Q** / **Esc**(또는 **Ctrl+C**)로 종료합니다. `async` 진입점에서 TUI를
구동할 때는 `run_async(model).await`를 사용하십시오.

### 세 가지 구성 요소 {#the-three-pieces}

**1. Model + `Msg`**. `Counter` 레코드와 `Msg` 합 타입이 모든 상태 전이를
열거합니다. `Model`은 `type Msg;`를 선언합니다.

**2. `update`**. 상태 전이 함수로, `self`를 변경하고 부수 효과를 기술하는
`Command<Msg>`를 반환합니다. `none()`은 `Command.Noop`을, `quit()`은 깔끔한
종료를 위한 `Command.Quit`을 반환합니다.

**3. `view`**. 순수 렌더링 함수로, 상태를 그려진 `Frame`으로 변환합니다.
무상태 위젯은 `f.render_widget(&widget, area)`로 렌더링하며, 영역은
`core.term.layout`으로 분할합니다.

터미널 입력(키보드, 마우스, 크기 변경, 붙여넣기, 포커스)은
`handle_event(&self, event: Event) -> Maybe<Self.Msg>`를 통해 전달됩니다.
시간 기반 및 스트림 기반 소스는 `subscriptions(&self) -> Subscription<Self.Msg>`와
함께 `core.term.app.subscription.{interval, every, once, from_stream, batch}`
(`core.term.app`에서 `interval`, `every`, `once`, `sub_from_stream`,
`sub_batch`로 재내보냄)를 사용합니다.

### 위젯 배치 {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // 헤더
            LayoutConstraint.Fill(1),       // 본문
            LayoutConstraint.Length(1),     // 상태 표시줄
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### 스크롤 가능한 목록 {#scrollable-list}

`SelectableList`는 `StatefulWidget`(`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)을
구현하며 소유권을 가진 `List<Line>`을 인수로 받습니다. `Frame`의 내부 버퍼는
비공개(private)이므로, `render`가 `buf: &mut Buffer`를 받는 `Widget` 어댑터로
상태 저장 위젯을 감싼 뒤 `f.render_widget(&adapter, area)`를 호출하십시오.

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

모델에서 선택된 인덱스를 추적하거나(`Buffer`에 직접 렌더링할 때는
`ListState.previous(total)` / `ListState.next(total)`을 구동), `Model.view`
안에서 어댑터를 `f.render_widget(&list_view, f.size())`로 전달하십시오.

### 비동기 명령 {#async-commands}

`update`에서 지연된 작업을 실행하려면 `AppFuture<Msg>`를 구현하는 타입(런타임
루프가 `poll_msg`로 협력적으로 폴링함)과 함께 `Command.Async`를 반환하거나,
동기 썽크(thunk)를 위해 `Command.Perform(fn)`을 반환하십시오.

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

`poll_msg`가 `Poll.Ready(msg)`로 완료되면 런타임은 `msg`를 `Model.update`로
다시 라우팅합니다.

### 텍스트 입력 {#text-input}

`TextInputState`는 `handle_key(ke: KeyEvent) -> Bool`을 통한 Emacs 스타일의
한 줄 편집과 `select_all()`, `copy()`, `clear()`를 제공합니다. `handle_event`에서
키 이벤트를 전달하십시오.

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

`SelectableList`와 마찬가지로 `TextInput`은 `StatefulWidget`을 구현하며
`&mut Buffer`에 대해 `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`로
렌더링합니다.

### 색상 테마 {#colour-themes}

`Theme`은 `Theme.dark()`, `Theme.light()`, `Theme.auto_detect(bg_color: Maybe<Rgb>)`를
제공합니다. `theme.role(&name)`으로 역할 이름에 따른 시맨틱 스타일을 조회할 수
있습니다(`surface`, `surface_dim`, `on_surface`, `primary`, `on_primary`,
`secondary`, `on_secondary`, `error`, `warning`, `success`, `info`, `border`,
`border_focused`, `divider`, `text`, `text_dim`, `text_muted`, `text_highlight`,
`selection`, `cursor`; 알 수 없는 이름은 `Style.new()`를 반환합니다).

```verum
let theme = Theme.dark();          // 또는 Theme.light()
// 또는 OSC 11로 보고된 터미널 배경색을 따름
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// 역할의 Style을 패치하거나 재정의하여 개별 위젯을 커스터마이즈함
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme`의 역할 필드는 `core.term.style.theme` 내부에 비공개로 캡슐화되어
있으므로, `Style` 빌더와 `.patch(...)`를 사용해 `theme.role(&name)`으로부터
파생하여 위젯별 스타일을 커스터마이즈하십시오.

### 관련 문서 {#see-also}

- **[term](/ko/docs/stdlib/term)** — 모든 위젯을 갖춘 7계층 TUI 프레임워크.
- **[언어 → 비동기 및 동시성](/ko/docs/language/async-concurrency)** —
  `Command.Async`와 `Subscription`의 기반이 되는 퓨처, 스트림, 협력적 스케줄링.
