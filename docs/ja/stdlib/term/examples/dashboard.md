---
sidebar_position: 3
title: ダッシュボード
description: チャート、非同期サブスクリプションストリーム、分割ペインを備えたライブメトリクスダッシュボード。
locale: "ja"
canonicalId: "stdlib/term/examples/dashboard"
canonicalSha256: "38a8aac11cb612ed"
slug: "/ja/docs/stdlib/term/examples/dashboard"
---

# ダッシュボード {#dashboard}

次を表示するライブシステムダッシュボードです：

* CPU / メモリ履歴用の `Sparkline`
* ボリューム別ディスク使用量用の `BarChart`
* ネットワークスループットの点字折れ線グラフを持つ `Canvas`
* プロセス一覧を表示するサイドバーを備えた `Split`
* 毎秒ティックを発火し新しいサンプルを取得する `Subscription.interval`

```verum
mount core.term.app.*;
// `interval` は core.term.app によって再エクスポートされていますが、修飾なしの呼び出しは
// 現在 core.async の 1 引数の `interval` に解決されます。
// エイリアスを使うことでこの衝突を回避します。
mount core.term.app.subscription.{interval as sub_interval};
mount core.term.widget.*;

// ---------- メトリクス状態 ------------------------------------------------
type Sample is { cpu: Float, mem: Float, net_kb: Float };

type Model is {
    history: List<Sample>,      // 直近 120 サンプル（1Hz で約 2 分間）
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
            sub_interval(Duration.from_secs(5), || Msg.Tick),  // プロセス一覧を更新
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
        // `TermSplit` は純粋なウィジェット設定であり、比率は STATE
        // （core/term/widget/split.vr の `SplitState.ratio(0.25)`）です。
        // そのため、split 自体が位置を保持するのではなく、下で `&self.split` を渡しています。
        let split = TermSplit.horizontal().min_first(20);
        let (left, div, right) = split.layout(f.size(), &self.split);
        split.render_divider(div, f.buffer, &self.split);

        // サイドバー — プロセス
        // `SelectableList` は `List<Text>` ではなく `List<Line>` を受け取ります。
        // 1 行はスタイル付きスパンの列です。`Line.raw(t)` はスタイルなしの
        // リフト関数です（core/term/widget/paragraph.vr:83）。
        let rows: List<Line> = self.procs.iter().map(|p| Line.raw(p.clone())).collect();
        SelectableList.new(&rows)
            .block(Block.new().title(" Processes ").borders(Borders.ALL))
            .render(left, f.buffer, &mut self.list.clone());

        // メインペイン — チャートのグリッド
        // `GridLayout.new` はトラックを直接受け取ります。
        // `.columns()` や `.rows()` ビルダーはありません（core/term/layout/grid.vr:66）。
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
    // 滑らかな折れ線グラフ用の点字キャンバス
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

// ---------- サンプラー（ダミー） -----------------------------------------
async fn sample() -> Sample { /* …システムを計測… */ Sample { cpu: 0.0, mem: 0.0, net_kb: 0.0 } }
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

## 優れたリファレンスである理由 {#why-this-is-a-good-reference}

* **Subscription と Command の組み合わせ。** 定期的なサンプリングは `Subscription.interval` で行い、各サンプルが実際に作業を行う `task(...)` をトリガーします。この分離により、低速なサンプラーがティックをブロックするのを防ぎます。
* **`Grid` レイアウト。** チャートの 2×2 グリッドは 1 行のコードで書けます。
* **滑らかな線のための `Canvas`。** 点字（Braille）は 1 セルあたり 2×4 のピクセル密度を提供するため、80×24 の端末でも十分実用的な折れ線グラフを描画できます。
* **マウスでリサイズ可能なサイドバー。** `SplitState.handle_mouse` でドラッグを接続すれば、ユーザーはマウスで境界線をドラッグしたり、Ctrl+Left / Right でサイズを変更したりできます。
