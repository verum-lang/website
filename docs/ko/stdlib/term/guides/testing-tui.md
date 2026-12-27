---
sidebar_position: 5
title: "TUI 앱 테스트"
description: "update 단위 테스트, view 스냅샷 테스트, 가상 터미널을 활용한 통합 테스트를 다룹니다."
locale: "ko"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/ko/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "core.term 모델 및 Buffer 스냅샷 테스트 가이드입니다. core-tests/term/app/command는 stable 상태이고 core-tests/term/app/accessibility는 complete 상태이지만, Layer 3 렌더링 및 전체 앱 루프 스위트는 INVENTORY.md에서 미검증 상태로 남아 있습니다."
---

# TUI 애플리케이션 테스트 {#testing-tui-applications}

Elm 아키텍처는 부수 효과를 일으키는 런타임 액션을 `Command` 값으로 구체화하고 `view`를 순수 함수로 유지하므로, Verum TUI 앱은 테스트하기에 매우 적합합니다. 전체 스택은 세 계층의 테스트로 검증할 수 있습니다:

## 빠른 시작 {#quick-start}

터미널 백엔드를 시작하지 않고 `main()`에서 결정론적 모델 상태 전이를 직접 실행합니다:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. `update` 단위 테스트 {#1-unit-test-update}

아래의 두 모델은 라이브러리가 아니라 **사용자 코드**입니다. TUI 모델이란 `update`가 구현된 임의의 레코드 타입을 말합니다. `CounterModel`과 `DataModel`을 모두 여기에 함께 정의하므로 이 페이지의 모든 테스트 블록이 독립적으로 동작합니다:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // 정상 — 비동기 태스크를 요청함
        _ => panic("expected Async"),
    }
}
```

`update`는 순수 함수이므로 `Msg` 목록으로 전체 사용자 여정을 실행하고 최종 모델 상태를 단언(assert)할 수 있으며, 별도의 모킹(mocking)이 필요하지 않습니다.

## 2. `view` 스냅샷 테스트 {#2-snapshot-test-view}

고정 크기의 버퍼에 렌더링한 뒤 문자열 투영(projection) 결과를 비교합니다:

`Frame`에는 공개 생성자가 없어 테스트에서 직접 생성할 수 없으므로, 스냅샷 테스트는 한 단계 아래로 내려가 위젯이 실제로 렌더링되는 대상인 `Buffer`를 사용합니다. `Widget.render(area, buf)`가 바로 그 테스트 경계(seam)입니다:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer`는 `from_rect`, `get`, `set_string`, `set_style`, `fill`, `merge` 및 `reset` 메서드도 제공합니다.

:::caution{title="스냅샷 헬퍼 미제공"}
`snapshot_assert`와 `core.test.snapshot`은 존재하지 않으며, `core/test/` 디렉터리도 없습니다. 위와 같이 리터럴과 직접 비교하거나 파일을 직접 작성해 비교해야 합니다. 라이브러리에는 파일 쓰기 후 diff를 수행하는 기능이 포함되어 있지 않습니다.
:::

## 3. 가상 터미널을 활용한 통합 테스트 {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="가상 터미널 하네스 미제공"}
`core.term`은 7개의 하위 모듈(`raw`, `event`, `style`, `render`, `layout`, `widget`, `app`)을 제공합니다. `core.term.testing` 모듈이나 가상 터미널 하네스, 또는 가짜 시계(fake-clock) 기반 비동기 실행기는 제공하지 않습니다.
:::

메모리 내에서 다단계 이벤트 → `Msg` → 렌더링 왕복 흐름을 테스트하려면 `KeyEvent.press`로 `Event` 값을 직접 생성하거나(`core.term.event`의 `InputParser`를 통해 원시 바이트 시퀀스를 디코딩), 이를 `handle_event`와 `update`에 전달한 뒤 결과 모델을 `Buffer`에 렌더링합니다:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### 결정론적 비동기 테스트 {#deterministic-async}

`core.term.app`은 수동 실행기나 가짜 시계(fake-clock) 실행기를 제공하지 않으므로, `update`가 반환하는 `Command` 값(`Command.Async`, `Command.Tick`, `Command.Batch`, `Command.Sequence`)을 검증하고 기반이 되는 `AppFuture<Msg>` 또는 헬퍼 함수를 직접 테스트하여 비동기 및 시간 기반 동작을 검증하십시오.

## 테스트할 대상과 건너뛸 대상 {#what-to-test-what-to-skip}

테스트할 대상:

* `update`의 모든 `Msg` → 상태 전이(정상 경로 + 경계 사례).
* 각 주요 모델 상태(비어 있음, 로딩 중, 오류, 데이터 채워짐)에 대한 `view`.
* 명령 라우팅: 올바른 `Msg`에서 `core.term.app.command`의 `task(...)` (`Command.Async`) 및 기타 명령 빌더가 반환되는지 확인합니다.
* 키 디스패처: `handle_event`를 통해 `Event` / `KeyEvent` 입력이 `Msg`로 매핑되는지 확인합니다.

테스트하지 않을 대상:

* 런타임의 이벤트 루프 자체(프레임워크를 신뢰하십시오).
* 정확한 이스케이프 시퀀스 바이트 출력(diff 알고리즘은 변경될 수 있습니다).
* 실제 시계를 사용하는 시간 의존적 동작. `update`가 반환하는 `Command`(`Command.Async`, `Command.Tick`)만 검증하고 대기는 런타임에 맡기십시오. 이 검사는 순수하며 sleep 없이도 잘못된 상태 전이를 잡아냅니다.

## CI 스냅샷 {#ci-snapshots}

버퍼 스냅샷은 git에 커밋하십시오. 의도적으로 렌더링을 변경할 때는 저장된 버퍼를 직접 갱신하십시오(현재 스냅샷 자동 갱신 플래그는 없습니다). PR의 diff를 통해 변경 사항을 한 줄씩 검토할 수 있습니다.
