---
sidebar_position: 1
title: 카운터
description: "TEA의 \"Hello World\" — 대화형 증감 카운터 예제입니다."
locale: "ko"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "701bedc38b91b734"
slug: "/ko/docs/stdlib/term/examples/counter"
status: unverified
status_detail: "core.term.app 및 core.term.widget을 사용하는 단계별 예제입니다. core-tests/term/app/command는 stable 상태이지만, Layer 5 위젯 및 Layer 6 이벤트 루프 스위트는 INVENTORY.md에서 미검증 상태로 남아 있습니다."
---

# 카운터 {#counter}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## 주목할 점 {#what-to-notice}

* **`run(model)`**이 부팅 시퀀스 전체를 담당합니다. 터미널 초기화,
  16 ms 프레임 예산 기반의 렌더링/명령/이벤트 루프, `on_quit()`, 그리고
  종료 시 터미널 복원이 모두 포함됩니다.
* **`update`는 순수합니다.** 필드를 갱신하고 `none()`을 반환하므로
  모든 상태 전이를 독립적으로 테스트할 수 있습니다.
* **`Esc`와 `q` 모두 종료합니다.** `handle_event`가 두 키를 `Msg.Quit`로
  매핑하고, 이는 `quit()`(`Command.Quit`)을 반환하여 깔끔하게 종료하기 때문입니다.
  `Ctrl+C` 역시 런타임에 의해 무조건 가로채어집니다.
* **크기 변경에 안전합니다.** `view`는 매 프레임 `f.size()`를 읽으므로,
  터미널 크기를 조절하면 안내 문구가 자동으로 다시 가운데 정렬됩니다.

## 영속성 추가하기 {#adding-persistence}

`core.io.file.{read_to_string, write}`를 사용하여 `init`에서 저장된 카운트를
불러오고(`AppFuture<Msg>`를 사용하는 `Command.Async`를 통해) `on_quit`에서
다시 파일에 기록하십시오:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// implement Model for Counter 내부:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

`Msg`에 `Loaded(Int)`를 추가하고 `update`에서 `self.count = n`을 대입하십시오.
