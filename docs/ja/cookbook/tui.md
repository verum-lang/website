---
title: "Elm ループによるシンプルな TUI"
description: "Model / update / view — core.term で作る対話型カウンタ。"
locale: "ja"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/ja/docs/cookbook/tui"
---

# 最小限の TUI {#a-minimal-tui}

Verum の `core.term` モジュールは Elm アーキテクチャに従っています。**Model** が状態を保持し、**`update(&mut self, msg)`** が状態を更新して `Command` を返し、**`view(&self, frame)`** がモデルを `Frame` に描画します。

### プログラム全体 {#the-whole-program}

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

実行します：

```bash
$ verum run --release
```

次のように表示されます：

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

**上** / **下**（または `+` / `-`）でカウンタを増減し、**R** でリセット、**Q** / **Esc**（または **Ctrl+C**）で終了します。`async` エントリポイントから TUI を駆動する場合は `run_async(model).await` を使用します。

### 3 つの要素 {#the-three-pieces}

**1. Model + `Msg`**。`Counter` レコードと `Msg` 直和型が、すべての状態遷移を列挙します。`Model` は `type Msg;` を宣言します。

**2. `update`**。状態遷移関数です。`self` を更新し、副作用を表す `Command<Msg>` を返します。`none()` は `Command.Noop` を、`quit()` はクリーン終了用の `Command.Quit` を返します。

**3. `view`**。純粋な描画関数です。状態を受け取り `Frame` へ描画します。ステートレスなウィジェットは `f.render_widget(&widget, area)` で描画し、領域分割には `core.term.layout` を使います。

ターミナル入力（キーボード、マウス、リサイズ、ペースト、フォーカス）は `handle_event(&self, event: Event) -> Maybe<Self.Msg>` に届きます。タイマーやストリーム由来のイベントソースには `subscriptions(&self) -> Subscription<Self.Msg>` を使い、`core.term.app.subscription.{interval, every, once, from_stream, batch}`（`core.term.app` から `interval`、`every`、`once`、`sub_from_stream`、`sub_batch` として再エクスポート）を組み合わせます。

### ウィジェットのレイアウト構成 {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // ヘッダー
            LayoutConstraint.Fill(1),       // 本体
            LayoutConstraint.Length(1),     // ステータス
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### スクロール可能なリスト {#scrollable-list}

`SelectableList` は `StatefulWidget`（`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`）を実装し、所有権付きの `List<Line>` を受け取ります。`Frame` の内部バッファは非公開であるため、ステートフルウィジェットは `buf: &mut Buffer` を受け取る `Widget` アダプタでラップし、`f.render_widget(&adapter, area)` を呼び出します：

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

選択インデックスをモデル側で管理し（または直接 `Buffer` に描画する場合は `ListState.previous(total)` / `ListState.next(total)` を使用し）、`Model.view` 内でアダプタを `f.render_widget(&list_view, f.size())` に渡します。

### 非同期コマンド {#async-commands}

`update` から遅延処理を起動するには、`AppFuture<Msg>` を実装する型を `Command.Async` で返す（ランタイムループが `poll_msg` で協調的にポーリングします）か、同期サンクには `Command.Perform(fn)` を使用します：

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

`poll_msg` が `Poll.Ready(msg)` を返すと、ランタイムはその `msg` を `Model.update` へ送り返します。

### テキスト入力 {#text-input}

`TextInputState` は `handle_key(ke: KeyEvent) -> Bool` による Emacs 風の単一行編集に加え、`select_all()`、`copy()`、`clear()` を提供します。`handle_event` からキーイベントを転送します：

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

`SelectableList` と同様に、`TextInput` も `StatefulWidget` を実装しており、`&mut Buffer` に対して `TextInput.new().placeholder("type a name").render(area, buf, &mut state)` で描画します。

### カラーテーマ {#colour-themes}

`Theme` は `Theme.dark()`、`Theme.light()`、`Theme.auto_detect(bg_color: Maybe<Rgb>)` を提供します。セマンティックスタイルは `theme.role(&name)` でロール名から取得します（`surface`、`surface_dim`、`on_surface`、`primary`、`on_primary`、`secondary`、`on_secondary`、`error`、`warning`、`success`、`info`、`border`、`border_focused`、`divider`、`text`、`text_dim`、`text_muted`、`text_highlight`、`selection`、`cursor`。未知の名前は `Style.new()` を返します）。

```verum
let theme = Theme.dark();          // または Theme.light()
// または OSC 11 で取得したターミナル背景色に従う
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// ロールの Style を上書き・パッチして個別ウィジェットをカスタマイズ
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme` の各ロールフィールドは `core.term.style.theme` の非公開フィールドです。ウィジェット単位のスタイルをカスタマイズする場合は、`theme.role(&name)` から `Style` ビルダーや `.patch(...)` で派生させてください。

### 関連項目 {#see-also}

- **[term](/ja/docs/stdlib/term)** — すべてのウィジェットを備えた 7 層 TUI フレームワーク。
- **[言語 → 非同期と並行処理](/ja/docs/language/async-concurrency)** — `Command.Async` と `Subscription` の基盤となるフューチャー、ストリーム、協調スケジューリング。
