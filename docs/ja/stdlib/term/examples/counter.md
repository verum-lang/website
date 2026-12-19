---
sidebar_position: 1
title: カウンタ
description: TEA の「Hello World」— 40 行で作るインクリメントカウンタ。
locale: "ja"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/ja/docs/stdlib/term/examples/counter"
---

# カウンタ {#counter}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.count = self.count + 1; none() }
            Decrement => { self.count = self.count - 1; none() }
            Reset     => { self.count = 0;               none() }
            Quit      => quit(),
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

        block.render(area, f.buffer);
        hint.render(block.inner(area), f.buffer);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up    | KeyCode.Char('+') => Some(Msg.Increment),
                KeyCode.Down  | KeyCode.Char('-') => Some(Msg.Decrement),
                KeyCode.Char('r')                 => Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { count: 0 })
}
```

## 注目すべきポイント {#what-to-notice}

* **`run(model)`** が起動シーケンス全体を担います。端末の初期化、イベントループ、非同期ランタイム、終了時の復元がすべて含まれています。
* **`update` は純粋です。** フィールドを増減して `none()` を返すことで、すべての状態遷移を単独でテスト可能な状態に保ちます。
* **`Esc` と `q` の両方で終了します。** `handle_event` が `Quit` を返し、それが `quit()` にマッピングされてクリーンに終了処理が行われるためです。
* **リサイズに安全です。** `view` は毎フレーム `f.size()` を読み取るため、端末をリサイズしてもヒント行が中央に再配置されるだけで表示が崩れません。

## 永続化の追加 {#adding-persistence}

```verum
fn init(&self) -> Command<Msg> {
    perform(|| match fs.read_text("counter.txt") {
        Ok(t) => Msg.Loaded(t.parse<Int>().unwrap_or(0)),
        Err(_) => Msg.Loaded(0),
    })
}

fn on_quit(&mut self) {
    let _ = fs.write_text("counter.txt", &f"{self.count}");
}
```

`Msg` に `Loaded(Int)` を追加し、`update` 内で処理してください。
