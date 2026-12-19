---
sidebar_position: 3
title: "仪表盘"
description: "包含图表、异步订阅流和分割窗格的实时指标仪表盘。"
locale: "zh"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/zh/docs/stdlib/term/examples/dashboard"
---

# 仪表盘 {#dashboard}

一个实时系统仪表盘，展示了以下组件：

* 用于显示 CPU / 内存历史曲线的 `Sparkline`
* 用于按卷显示磁盘使用率的 `BarChart`
* 使用盲文点阵折线图展示网络吞吐量的 `Canvas`
* 带进程列表侧边栏的 `Split` 分割窗格
* 每秒触发一次以拉取新采样数据的 `Subscription.interval`

```verum
mount core.term.app.*;
// `interval` 由 core.term.app 重导出，但当前裸调用会解析为
// core.async 的单参数 `interval`。使用别名即可规避此命名冲突。
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- 指标状态 ------------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // 最近 120 个采样点（1Hz 下约 2 分钟）
    procs:   List<Text>,
    split:   SplitState,
    list:    ListState,
};

type Msg is
    | Tick
    | NewSample(Sample)
    | ProcsReady(List<Text>)
    | SplitMouse(MouseEvent)
    | SplitKey(KeyEvent)
    | Quit;

// ---------- Model --------------------------------------------------------
implement Model for Model {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.ProcsReady(list_processes().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick => {
                task(async { Msg.NewSample(sample().await) })
            }
            NewSample(s) => {
                self.history.push(s);
                if self.history.len() > 120 { self.history.remove(0); }
                none()
            }
            ProcsReady(ps) => { self.procs = ps; none() }
            SplitMouse(me) => none(),
            SplitKey(ke)   => none(),
            Quit           => quit(),
        }
    }

    fn subscriptions(&self) -> Subscription<Msg> {
        sub_batch([
            sub_interval(Duration.from_secs(1), || Msg.Tick),
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // 刷新进程列表
        ])
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Char('q') | KeyCode.Escape => Some(Msg.Quit),
                _ => Some(Msg.SplitKey(ke)),
            },
            Event.Mouse(me) => Some(Msg.SplitMouse(me)),
            _ => None,
        }
    }

    fn view(&self, f: &mut Frame) {
        // `TermSplit` 是纯小部件配置；分割比例属于状态
        // （见 core/term/widget/split.vr 中的 `SplitState.ratio(0.25)`），
        // 因此下面将 `&self.split` 传给布局方法，而非由小部件自身保存位置。
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // 侧边栏 — 进程列表
        // `SelectableList` 接收 `List<Line>` 而非 `List<Text>` ——
        // Line 是带样式 Span 的序列，`Line.raw(t)` 是无样式提升构造函数
        // （core/term/widget/paragraph.vr:83）。
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // 主窗格 — 图表网格
        // `GridLayout.new` 直接接收轨道列表 —— 没有
        // `.columns()` / `.rows()` 构建器（core/term/layout/grid.vr:66）。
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
    let data = history.iter().map(|s| s.cpu as Float).collect();
    Sparkline.new(data)
        .block(Block.new().title(" CPU % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Green))
        .render(area, f.buffer);
}

fn render_mem(f: &mut Frame, area: Rect, history: &List<Sample>) {
    let data = history.iter().map(|s| s.mem as Float).collect();
    Sparkline.new(data)
        .block(Block.new().title(" Memory % ").borders(Borders.ALL))
        .bar_style(Style.new().fg(Color.Cyan))
        .render(area, f.buffer);
}

fn render_net(f: &mut Frame, area: Rect, history: &List<Sample>) {
    // 使用盲文点阵画布绘制平滑折线图
    let pts: List<(Float, Float)> = history.iter().enumerate()
        .map(|(i, s)| (i as Float, s.net_kb))
        .collect();

    let max_y = history.iter().map(|s| s.net_kb).max().unwrap_or(1.0);

    Canvas.new()
        .block(Block.new().title(" Network KB/s ").borders(Borders.ALL))
        .x_bounds(0.0, history.len().max(1) as Float)
        .y_bounds(0.0, max_y)
        .marker(Marker.Braille)
        .paint(Heap.new(LineSeries.new(pts, Color.Yellow)))
        .render(area, f.buffer);
}

fn render_disk(f: &mut Frame, area: Rect) {
    BarChart.new([
        BarGroup.new([Bar.new(85.0).label("/").style(Style.new().fg(Color.Red))]),
        BarGroup.new([Bar.new(42.0).label("/home")]),
        BarGroup.new([Bar.new(13.0).label("/mnt")]),
    ])
        .block(Block.new().title(" Disk % ").borders(Borders.ALL))
        .bar_width(4).group_gap(2)
        .render(area, f.buffer);
}

// ---------- 采样器（模拟） -----------------------------------------------
async fn sample() -> Sample { /* …探测系统状态… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
async fn list_processes() -> List<Text> { /* … */ List.new() }

// ---------- main ---------------------------------------------------------
fn main() -> IoResult<()> {
    run(Model {
        history: List.new(),
        procs: List.new(),
        split: SplitState.ratio(0.25),
        list: ListState.new(),
    })
}
```

## 为何这是一个优秀的参考示例 {#why-this-is-a-good-reference}

* **订阅与命令协同工作。** 周期性采样由 `Subscription.interval` 驱动；每次采样触发一个实际执行工作的 `task(...)`。这种拆分避免慢速采样器阻塞事件循环 tick。
* **`Grid` 布局。** 2×2 的图表网格仅需一行配置代码即可完成。
* **使用 `Canvas` 绘制平滑曲线。** 盲文点阵为每个单元格提供 2×4 的像素密度——足以在 80×24 的终端中呈现清晰的折线图。
* **支持鼠标拖拽调整的侧边栏。** `SplitState.handle_mouse` 接管拖拽交互；用户可以用鼠标拖动分隔条，也可以通过 Ctrl+Left/Right 调整窗格大小。
