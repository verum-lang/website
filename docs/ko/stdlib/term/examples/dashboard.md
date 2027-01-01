---
sidebar_position: 3
title: 대시보드
description: 차트, 비동기 구독 스트림, 분할 창을 갖춘 실시간 지표 대시보드입니다.
locale: "ko"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "02d99bb00779e1ab"
slug: "/ko/docs/stdlib/term/examples/dashboard"
status: partial
status_detail: "core.term 레이아웃, 위젯 및 구독을 사용하는 단계별 예제입니다. core-tests/term/app/command는 stable 상태이고 layout/{rect, flex, grid, responsive, shortcuts}와 19개 위젯 스위트 중 18개가 인터프리터에서 통과하며 layout/constraint는 부분적으로 커버됩니다. 실시간 구독 및 TTY 이벤트 루프 실행은 별도의 검증이 필요합니다."
---

# 대시보드 {#dashboard}

다음 기능을 보여주는 실시간 시스템 대시보드입니다:

* CPU 및 메모리 이력을 위한 `Sparkline`
* 볼륨별 디스크 사용량을 위한 `BarChart`
* 네트워크 처리량의 점자(Braille) 선형 차트를 그리는 `Canvas`
* 프로세스 목록을 보여주는 크기 조절 가능한 사이드바용 `TermSplit` (`Split`)
* 일정한 주기로 틱을 발생시켜 최신 샘플을 가져오는 `Subscription.Interval` (`core.term.app.subscription.interval`)

## 빠른 시작 {#quick-start}

실시간 TTY 없이 대시보드의 크기 조절 가능한 분할 레이아웃과 2×2 차트 `GridLayout`을 계산하고, 오프스크린 `Buffer`에 `Sparkline`을 렌더링합니다:

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.grid.{GridLayout, GridTrack};
mount core.term.render.buffer.Buffer;
mount core.term.widget.block.{Block, Borders};
mount core.term.widget.sparkline.Sparkline;
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

fn main() {
    let screen = Rect.new(0, 0, 100, 30);
    let split = TermSplit.horizontal().min_first(20);
    let state = SplitState.ratio(0.25);
    let (sidebar, _div, main_pane) = split.layout(screen, &state);
    assert(sidebar.width() >= 20);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).gap(1).compute(&main_pane);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0].len(), 2);

    let mut buf = Buffer.new(100, 30);
    let samples: List<Float> = [12.0, 45.0, 68.0, 52.0, 80.0];
    let chart = Sparkline.new(samples)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL));
    chart.render(cells[0][0], &mut buf);
    print(f"dashboard headless ok: pane={main_pane.width()}x{main_pane.height()}\n");
}
```

## 전체 대화형 프로그램 {#full-interactive-program}

```verum
mount core.base.memory.Heap;
mount core.io.IoResult;
mount core.time.Duration;
mount core.term.*;
mount core.term.app.{sub_batch};
// Alias `interval` so it stays distinct from `core.async`'s one-argument `interval`.
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.canvas.{Canvas, CanvasMode, LineSeries, Shape};
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

// ---------- Metrics state ------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Dashboard is {
    history: List<Sample>,      // last 120 samples (~2 min at 1 Hz)
    procs:   List<Text>,
    split:   SplitState,
    area:    Rect,
};

type Msg is
    | Tick
    | RefreshProcs
    | NewSample(Sample)
    | ProcsReady(List<Text>)
    | Resized(ResizeEvent)
    | SplitMouse(MouseEvent)
    | SplitKey(KeyEvent)
    | Quit;

// ---------- Widget adapter for the split divider -------------------------
type DividerView is { split: TermSplit, state: SplitState };

implement Widget for DividerView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        self.split.render_divider(area, buf, &self.state);
    }
}

// ---------- Model --------------------------------------------------------
implement Model for Dashboard {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        Command.Perform(probe_procs)
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Tick         => Command.Perform(probe_sample),
            Msg.RefreshProcs => Command.Perform(probe_procs),
            Msg.NewSample(s) => {
                self.history.push(s);
                if self.history.len() > 120 { self.history.remove(0); }
                none()
            }
            Msg.ProcsReady(ps) => { self.procs = ps; none() }
            Msg.Resized(r)     => { self.area = Rect.new(0, 0, r.columns, r.rows); none() }
            Msg.SplitMouse(me) => {
                let split = TermSplit.horizontal().min_first(20);
                let _ = self.split.handle_mouse(&split, self.area, me);
                none()
            }
            Msg.SplitKey(ke) => {
                let split = TermSplit.horizontal().min_first(20);
                let _ = self.split.handle_resize_key(&split, self.area, ke, 2);
                none()
            }
            Msg.Quit => quit(),
        }
    }

    fn subscriptions(&self) -> Subscription<Msg> {
        sub_batch([
            sub_interval(Duration.from_secs(1), emit_tick),
            sub_interval(Duration.from_secs(5), emit_refresh),
        ])
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.Some(Msg.SplitKey(k)),
                }
            }
            Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
            Event.Resize(r) => Maybe.Some(Msg.Resized(r)),
            _ => Maybe.None,
        }
    }

    fn view(&self, f: &mut Frame) {
        // `TermSplit` holds pure widget config; the ratio lives in `SplitState`.
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);

        // Draw the interactive pane divider directly into the frame's buffer.
        split.render_divider(div, f.buffer_mut(), &self.split);

        // Sidebar — processes rendered as styled lines inside a bordered pane
        let mut rows: List<Line> = List.new();
        for p in &self.procs { rows.push(Line.raw(p.clone())); }
        let proc_pane = Paragraph.new()
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .text(rows);
        f.render_widget(&proc_pane, left);

        // Main pane — 2x2 grid of charts
        let grid = GridLayout.new(
                [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
                [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
            )
            .gap(1)
            .compute(&right);

        render_cpu(f, grid[0][0], &self.history);
        render_mem(f, grid[0][1], &self.history);
        render_net(f, grid[1][0], &self.history);
        render_disk(f, grid[1][1]);
    }
}

// ---------- Charts -------------------------------------------------------
fn render_cpu(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut data: List<Float> = List.new();
    for s in history { data.push(s.cpu); }
    let chart = Sparkline.new(data)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Green));
    f.render_widget(&chart, area);
}

fn render_mem(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut data: List<Float> = List.new();
    for s in history { data.push(s.mem); }
    let chart = Sparkline.new(data)
        .block(Block.new().title(" Memory % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Cyan));
    f.render_widget(&chart, area);
}

fn render_net(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let mut pts: List<(Float, Float)> = List.new();
    let mut max_y = 1.0;
    let mut i = 0;
    for s in history {
        pts.push((i as Float, s.net_kb));
        if s.net_kb > max_y { max_y = s.net_kb; }
        i = i + 1;
    }

    let series = Heap.new(LineSeries.new(pts, Color.Yellow)) as Heap<dyn Shape>;
    let canvas = Canvas.new()
        .block(Block.new().title(" Network KB/s ").borders(Borders.ALL))
        .x_bounds(0.0, (history.len().max(1)) as Float)
        .y_bounds(0.0, max_y)
        .mode(CanvasMode.Braille)
        .paint(series);
    f.render_widget(&canvas, area);
}

fn render_disk(f: &mut Frame, area: Rect) {
    let chart = BarChart.new([
        BarGroup.new([Bar.new(85.0).label("/").style(Style.new().fg(Color.Red))]),
        BarGroup.new([Bar.new(42.0).label("/home")]),
        BarGroup.new([Bar.new(13.0).label("/mnt")]),
    ])
        .block(Block.new().title(" Disk % ").borders(Borders.ALL))
        .bar_width(4)
        .group_gap(2);
    f.render_widget(&chart, area);
}

// ---------- Samplers & tick emitters -------------------------------------
fn emit_tick() -> Msg    { Msg.Tick }
fn emit_refresh() -> Msg { Msg.RefreshProcs }
fn probe_sample() -> Msg { Msg.NewSample(Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 }) }
fn probe_procs() -> Msg  { Msg.ProcsReady([]) }

// ---------- main ---------------------------------------------------------
fn main() -> IoResult<()> {
    run(Dashboard {
        history: List.new(),
        procs:   List.new(),
        split:   SplitState.ratio(0.25),
        area:    Rect.new(0, 0, 120, 40),
    })
}
```

## 좋은 참고 예제인 이유 {#why-this-is-a-good-reference}

* **구독과 명령의 조합.** 주기적인 틱은 `Subscription.Interval` (`core.term.app.subscription.interval`)에서 발생하며, 각 틱은 명령(빠른 탐색용 `Command.Perform` 또는 다단계 I/O용 `AppFuture<Msg>`를 담은 `Command.Async`)을 디스패치하므로 타이머 주기가 샘플링 작업과 분리됩니다.
* **`GridLayout`.** 2×2 차트 그리드는 `GridLayout.new(columns, rows).gap(1).compute(&right)`로 직접 구성됩니다.
* **부드러운 선을 위한 `Canvas`.** `CanvasMode.Braille`은 셀당 2 × 4 도트 밀도를 제공하여 80×24 터미널에서도 선명한 선형 차트를 그릴 수 있습니다.
* **마우스와 키보드로 크기 조절 가능한 사이드바.** `SplitState.handle_mouse`는 구분선 드래그를 연결하고 `SplitState.handle_resize_key`는 Ctrl+Left/Right로 크기를 조절합니다. `DividerView`는 `TermSplit.render_divider`가 `Widget` 어댑터를 통해 `&mut Buffer`에 어떻게 그리는지 보여줍니다.
