---
sidebar_position: 3
title: ダッシュボード
description: チャート、非同期サブスクリプションストリーム、分割ペインを備えたライブメトリクスダッシュボード。
locale: "ja"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "02d99bb00779e1ab"
slug: "/ja/docs/stdlib/term/examples/dashboard"
status: partial
status_detail: "core.term のレイアウト、ウィジェット、サブスクリプションを使用したウォークスルー例です。core-tests/term/app/command は stable であり、layout/{rect, flex, grid, responsive, shortcuts} および 19 個中 18 個のウィジェットスイートがインタプリタ下で通過しているほか layout/constraint にも部分的なカバレッジがありますが、ライブサブスクリプションおよび TTY イベントループの実行には個別の検証が必要です。"
---

# ダッシュボード {#dashboard}

以下を組み合わせたライブシステムダッシュボードです：

* CPU とメモリ履歴用の `Sparkline`
* ボリュームごとのディスク使用率を示す `BarChart`
* ネットワークスループットを点字折れ線グラフで描く `Canvas`
* プロセス一覧を表示するリサイズ可能なサイドバーを持つ `TermSplit`（`Split`）
* 一定間隔でティックを発生させ新しいサンプルを取得する `Subscription.Interval`（`core.term.app.subscription.interval`）

## クイックスタート {#quick-start}

ライブ TTY なしで、ダッシュボードのリサイズ可能な分割と 2×2 チャートの `GridLayout` を計算し、`Sparkline` をオフスクリーン `Buffer` に描画します：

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

## 完全な対話型プログラム {#full-interactive-program}

```verum
mount core.base.memory.Heap;
mount core.io.IoResult;
mount core.time.Duration;
mount core.term.*;
mount core.term.app.{sub_batch};
// `core.async` の 1 引数 `interval` と区別するためエイリアスを付与します。
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.canvas.{Canvas, CanvasMode, LineSeries, Shape};
mount core.term.widget.split.{TermSplit, SplitState};
mount core.term.widget.protocol.Widget;

// ---------- メトリクス状態 ------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Dashboard is {
    history: List<Sample>,      // 直近 120 サンプル（1 Hz で約 2 分）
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

// ---------- 分割線用 Widget アダプタ -------------------------------------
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
        // `TermSplit` は純粋なウィジェット設定で、比率は `SplitState` に保持されます。
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);

        // インタラクティブなペイン区切り線をフレームのバッファへ直接描画する。
        split.render_divider(div, f.buffer_mut(), &self.split);

        // サイドバー — 枠付きペイン内にプロセス一覧を表示
        let mut rows: List<Line> = List.new();
        for p in &self.procs { rows.push(Line.raw(p.clone())); }
        let proc_pane = Paragraph.new()
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .text(rows);
        f.render_widget(&proc_pane, left);

        // メインペイン — 2x2 のチャートグリッド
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

// ---------- チャート -----------------------------------------------------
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

// ---------- サンプラーとティック生成 -------------------------------------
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

## 良いリファレンスである理由 {#why-this-is-a-good-reference}

* **Subscription と Command の併用。** 定期ティックは `Subscription.Interval`（`core.term.app.subscription.interval`）から供給され、各ティックがコマンド（軽量なプローブには `Command.Perform`、複数ステップの I/O には `AppFuture<Msg>` を用いる `Command.Async`）を発行することで、タイマー周期とサンプリング処理を分離します。
* **`GridLayout`。** 2×2 のチャートグリッドは `GridLayout.new(columns, rows).gap(1).compute(&right)` で簡潔に構成できます。
* **滑らかな線のための `Canvas`。** `CanvasMode.Braille` は 1 セルあたり 2 × 4 ドットの密度を提供し、80×24 ターミナルでも見やすい折れ線グラフを描画できます。
* **マウスとキーボードでリサイズ可能なサイドバー。** `SplitState.handle_mouse` がドラッグ操作を処理し、`SplitState.handle_resize_key` が Ctrl+左／右キーでのリサイズを行います。`DividerView` は `Widget` アダプタを介して `TermSplit.render_divider` が `&mut Buffer` に描画する方法を示しています。
