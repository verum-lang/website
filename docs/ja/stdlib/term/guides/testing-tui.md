---
sidebar_position: 5
title: "TUI アプリケーションのテスト"
description: "update の単体テスト、view のスナップショットテスト、および仮想ターミナルを用いた結合テスト。"
locale: "ja"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/ja/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "core.term のモデルおよび Buffer スナップショットのテストガイドです。INVENTORY.md では core-tests/term/app/command は stable、core-tests/term/app/accessibility は complete である一方、Layer 3 レンダリングと完全なアプリループスイートは未検証のままとなっています。"
---

# TUI アプリケーションのテスト {#testing-tui-applications}

Elm アーキテクチャでは副作用を伴うランタイムアクションが `Command` 値として具象化され、`view` は純粋関数であるため、Verum の TUI アプリは極めてテストしやすい設計になっています。次の 3 つのテスト層によってスタック全体をカバーできます。

## クイックスタート {#quick-start}

端末バックエンドを起動せずに、`main()` から決定論的なモデル遷移を直接実行します：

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

## 1. `update` の単体テスト {#1-unit-test-update}

以下の 2 つのモデルはライブラリのものではなく、ユーザー側で定義するものです。TUI モデルは、`update` が実装されている任意のレコードです。このページ上のすべてのテストブロックが単体で完結するように、`CounterModel` と `DataModel` の両方を以下に明示しています。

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
        Command.Async(_) => {}       // 正常 — タスクを要求しました
        _ => panic("expected Async"),
    }
}
```

`update` は純粋関数であるため、`Msg` のリストを使ってユーザー操作のシーケンス全体を駆動し、最終的なモデル状態をアサートできます。モックは一切不要です。

## 2. `view` のスナップショットテスト {#2-snapshot-test-view}

固定サイズのバッファに描画し、その文字列表現を比較します。

`Frame` には公開コンストラクタがないため、テスト内で直接構築することはできません。そのため、スナップショットテストでは 1 つ下の層、つまりウィジェットの描画先である `Buffer` を対象とします。`Widget.render(area, buf)` がその境界となります。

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

`Buffer` には `from_rect`、`get`、`set_string`、`set_style`、`fill`、`merge`、および `reset` も備わっています。

:::caution{title="スナップショットヘルパーはありません"}
`snapshot_assert` および `core.test.snapshot` は存在しません（`core/test/` ディレクトリ自体が存在しません）。上記のようにリテラルと直接比較するか、ファイル書き出しを自前で実装してください。ライブラリ側でファイル書き出しと差分比較を行う機能は提供されていません。
:::

## 3. 仮想ターミナルを用いた結合テスト {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="仮想ターミナルハーネスはありません"}
`core.term` は 7 つのサブモジュール（`raw`、`event`、`style`、`render`、`layout`、`widget`、`app`）を提供します。`core.term.testing` モジュール、仮想ターミナルハーネス、およびフェイククロック付き非同期エグゼキュータは同梱されていません。
:::

イベント → `Msg` → 描画という複数ステップの往復処理をインメモリでテストするには、`KeyEvent.press` で `Event` 値を直接構築し（または `core.term.event` の `InputParser` で生バイト列をデコードし）、それらを `handle_event` と `update` に渡して、得られたモデルを `Buffer` に描画します。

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

### 決定論的非同期処理 {#deterministic-async}

`core.term.app` は手動エグゼキュータやフェイククロックエグゼキュータを提供していないため、非同期およびタイマー駆動の振る舞いは、`update` が返す `Command` 値（`Command.Async`、`Command.Tick`、`Command.Batch`、`Command.Sequence`）をアサートし、基盤となる `AppFuture<Msg>` やヘルパー関数を直接テストすることで検証します。

## テストすべき項目、スキップすべき項目 {#what-to-test-what-to-skip}

テストすべき項目:

* `update` におけるすべての `Msg` → 状態遷移（正常系とエッジケース）。
* モデルの主要な各状態（空、読み込み中、エラー、データあり）に対する `view`。
* コマンドのルーティング: 適切な `Msg` から `task(...)`（`Command.Async`）や `core.term.app.command` の各種コマンドビルダーが返されることの確認。
* キーディスパッチャ: `handle_event` を通じた `Event` / `KeyEvent` 入力から `Msg` へのマッピング。

テストしなくてよい項目:

* ランタイムのイベントループ自体（フレームワークの動作を信頼します）。
* エスケープシーケンスの厳密なバイト出力（差分アルゴリズムは変更される可能性があるため）。
* 実際のクロックを用いたタイミング依存の振る舞い。`update` が返す `Command`（`Command.Async`、`Command.Tick`）をアサートし、待機処理はランタイムに委ねてください。この検証は純粋であり、スリープせずに誤った状態遷移を検出できます。

## CI スナップショット {#ci-snapshots}

バッファのスナップショットは git にコミットしてください。意図的に描画を変更した場合は、保存されているバッファを手動で再生成します（現在、スナップショット更新用のフラグはありません）。これにより PR の差分で行単位の変更レビューが可能になります。
