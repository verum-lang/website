---
sidebar_position: 1
title: カウンタ
description: "TEA の「Hello World」— 対話型のインクリメントカウンタ。"
locale: "ja"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "701bedc38b91b734"
slug: "/ja/docs/stdlib/term/examples/counter"
status: unverified
status_detail: "core.term.app と core.term.widget を使用したウォークスルー例です。INVENTORY.md では core-tests/term/app/command は stable である一方、Layer 5 ウィジェットおよび Layer 6 イベントループスイートは未検証のままとなっています。"
---

# カウンタ {#counter}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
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

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## 注目すべきポイント {#what-to-notice}

* **`run(model)`** が起動シーケンス全体を完結させます — ターミナルの初期化、16 ms フレーム予算での描画／コマンド／イベントループ、`on_quit()` の実行、終了時のターミナル復元がすべて含まれます。
* **`update` は純粋です。** フィールドを更新して `none()` を返す構成により、各状態遷移を単体でテストできます。
* **`Esc` と `q` のどちらでも終了できます。** `handle_event` がこれらを `Msg.Quit` に対応付け、`quit()`（`Command.Quit`）を返してクリーンに終了します。さらに `Ctrl+C` もランタイムが無条件で捕捉します。
* **リサイズに強い設計です。** `view` はフレームごとに `f.size()` を読み取るため、ターミナルをリサイズするとヒント行が自動的に再中央揃えされます。

## 永続化の追加 {#adding-persistence}

`core.io.file.{read_to_string, write}` を使用して、`init`（`AppFuture<Msg>` をラップした `Command.Async`）で保存済みカウントを読み込み、`on_quit` で書き戻します：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// implement Model for Counter 内:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

`Msg` に `Loaded(Int)` を追加し、`update` で `self.count = n` を代入してください。
