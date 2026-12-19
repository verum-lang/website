---
title: "Elm ループによるシンプルな TUI"
description: "Model / update / view — 40 行で作る対話型カウンタ。"
locale: "ja"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/ja/docs/cookbook/tui"
---

# 最小限の TUI {#a-minimal-tui}

Verum の `term` モジュールは Elm アーキテクチャに従っています。**Model** が状態を保持し、**update(msg)** が新しい状態を構築（更新）し、**view** がそのモデルをフレームとして描画します。

### プログラム全体 {#the-whole-program}

```verum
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
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1;       none() }
            Msg.Decrement => { self.count -= 1;       none() }
            Msg.Reset     => { self.count = 0;        none() }
            Msg.Quit      => Command.exit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        // `new()` はテキストを取らない — `text(List<Line>)` がビルダーステップになる。
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // 端末入力はサブスクリプションではなく `handle_event` を通じて届く。
    // `Subscription` が運ぶのはタイマーとストリーム
    // （`interval`、`every`、`once`、`sub_from_stream`、`sub_batch`）であり、
    // イベントバリアントは持たない。プロトコルメソッドは
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>` であり、
    // `Maybe.None` を返すと「対象外」を意味する。
    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up    => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down  => Maybe.Some(Msg.Decrement),
                KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter.new()).await.expect("tui");
}
```

実行します：

```bash
$ verum run --release
```

次のように表示されます：

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

**Up** / **Down**（または `+` / `-`）でカウンタを増減し、**R** でリセットし、**Q** / **Esc** で終了します。

### 3 つの構成要素 {#the-three-pieces}

**1. Model + Message**。`Counter` レコードと `Msg` バリアントが、起こり得るすべての状態遷移を列挙します。

**2. `update`**。純粋関数です：古い状態 + メッセージ → 新しい状態 + `Command`（副作用）。`none()` は副作用なし、`Command.exit()` はアプリ終了を意味します。

**3. `view`**。純粋関数です：状態 → 描画される `Frame`。ウィジェットは `layout` サブモジュールを使って積み上げや配置を行います。

**4. `subscriptions`**。メッセージへマッピングされるイベントソースです。ほとんどの TUI はキーイベントを購読するだけですが、タイマー（`interval(1.secs(), |_| Msg.Tick)`）やストリームも購読できます。

### ウィジェットの階層化 {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // ヘッダー
            Constraint.Fill,          // ボディ
            LayoutConstraint.Length(1),     // ステータス
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### スクロール可能なリスト {#scrollable-list}

```verum
type AppState is { items: List<Text>, list_state: ListState };

implement Model for AppState {
    type Message = Msg;

    fn view(&self, f: &mut Frame) {
        SelectableList.new(&self.items)
            .block(Block.new().title(&"Files").borders(Borders.All))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(&">> ")
            .render(f.area(), f.buffer, &mut self.list_state.clone());
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Up   => self.list_state.previous(self.items.len()),
            Msg.Down => self.list_state.next(self.items.len()),
            _ => (),
        }
        none()
    }
    // ... サブスクリプション ...
}
```

### 非同期コマンド {#async-commands}

`update` から処理を起動します：

```verum
Msg.Load(path) => {
    let path = path.clone();
    task(async move {
        match fs.read_to_string_async(&path).await {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(e.to_string()),
        }
    })
}
```

`task(async { … })` は非同期処理をスポーンし、完了するとその結果をメッセージとして `update` に届けます。

### テキスト入力 {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// すべてのイベントをそのまま転送する。`handle_event` は端末入力用の
// プロトコルメソッドであり、`subscriptions` はタイマーとストリームを運び、
// リストではなく 1 つの `Subscription` を返す。
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... self.input.buffer を送信 ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### カラーテーマ {#colour-themes}

```verum
let theme = Theme.dark();          // または Theme.light()
// あるいは端末が報告した背景色に追従させる
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// テーマは Style フィールドのレコードであり、`role` は名前でスタイルを検索する。
// ロール一覧: surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor。未知の名前は Style.new() を返す。
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// カスタムテーマはレコードリテラルとして記述し、すべてのロールを明示的に指定する。
// Verum にはレコード更新の短縮記法がないため、組み込みテーマを出発点として
// 変更したいフィールドだけを再束縛する。
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... 残りのロールはそれぞれ `base` から引き継ぐ
};
```

### 関連項目 {#see-also}

- **[term](/ja/docs/stdlib/term)** — あらゆるウィジェットを備えた 7 層構造の TUI フレームワーク。
- **[言語 → 非同期と並行性](/ja/docs/language/async-concurrency)** — `Command.task` と `Subscription` が合成する基盤。
