---
sidebar_position: 3
title: "仪表盘"
description: "包含图表、异步订阅流和分割窗格的实时指标仪表盘。"
locale: "zh"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "02d99bb00779e1ab"
slug: "/zh/docs/stdlib/term/examples/dashboard"
status: partial
status_detail: "使用 core.term 布局、组件与订阅的分步示例；core-tests/term/app/command 为 stable，layout/{rect, flex, grid, responsive, shortcuts} 以及 19 个组件套件中的 18 个已在解释器下通过，同时 layout/constraint 具备部分覆盖，而实时订阅与 TTY 事件循环执行需要单独验证。"
---

# 仪表盘 {#dashboard}

一个实时系统仪表盘示例，展示：

* 用 `Sparkline` 绘制 CPU 与内存历史曲线
* 用 `BarChart` 按卷显示磁盘占用
* 用 `Canvas` 的盲文点阵绘制网络吞吐量折线图
* 用 `TermSplit`（`Split`）构建可调整宽度的进程列表侧边栏
* 用 `Subscription.Interval`（`core.term.app.subscription.interval`）定时触发采样并拉取新指标

## 快速开始 {#quick-start}

无需实时 TTY，计算仪表盘的可调整分割布局与 2×2 图表 `GridLayout`，并将 `Sparkline` 渲染到离屏 `Buffer`：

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

## 完整交互式程序 {#full-interactive-program}

```verum
mount core.base.memory.Heap;
mount core.io.IoResult;
mount core.time.Duration;
mount core.term.*;
mount core.term.app.{sub_batch};
// 为 `interval` 起别名，以区别于 `core.async` 中的单参数 `interval`。
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.canvas.{Canvas, CanvasMode, LineSeries, Shape};
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

// ---------- 指标状态 -----------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Dashboard is {
    history: List<Sample>,      // 最近 120 个样本（1 Hz 下约 2 分钟）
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

// ---------- 分隔线 Widget 适配器 -----------------------------------------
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
        // `TermSplit` 为纯组件配置，比例保存在 `SplitState` 中。
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);

        // 将可交互的窗格分隔线直接绘制到帧缓冲区中。
        split.render_divider(div, f.buffer_mut(), &self.split);

        // 侧边栏 —— 在带边框的面板中显示进程列表
        let mut rows: List<Line> = List.new();
        for p in &self.procs { rows.push(Line.raw(p.clone())); }
        let proc_pane = Paragraph.new()
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .text(rows);
        f.render_widget(&proc_pane, left);

        // 主窗格 —— 2x2 图表网格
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

// ---------- 图表 ---------------------------------------------------------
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

// ---------- 采样器与定时消息源 -------------------------------------------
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

## 为什么这是一个很好的参考示例 {#why-this-is-a-good-reference}

* **订阅与命令协同工作。** 周期性节拍由 `Subscription.Interval`（`core.term.app.subscription.interval`）产生；每次节拍派发一条命令（快速探测用 `Command.Perform`，多步 I/O 用携带 `AppFuture<Msg>` 的 `Command.Async`），将定时节奏与采样逻辑解耦。
* **`GridLayout`。** 2×2 图表网格通过 `GridLayout.new(columns, rows).gap(1).compute(&right)` 直接声明。
* **用 `Canvas` 绘制平滑折线。** `CanvasMode.Braille` 提供每单元格 2 × 4 的点阵密度，在 80×24 终端中即可呈现清晰的折线图。
* **支持鼠标与键盘调整的侧边栏。** `SplitState.handle_mouse` 处理分隔线拖拽，`SplitState.handle_resize_key` 支持 Ctrl+左/右微调；`DividerView` 展示了如何通过 `Widget` 适配器调用 `TermSplit.render_divider` 向 `&mut Buffer` 绘制。
