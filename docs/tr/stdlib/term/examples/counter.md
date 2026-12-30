---
sidebar_position: 1
title: Sayaç
description: "TEA'nın \"merhaba dünya\" örneği — etkileşimli artan bir sayaç."
locale: "tr"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/tr/docs/stdlib/term/examples/counter"
status: partial
status_detail: "core.term.app ve core.term.widget kullanan adım adım örnek; core-tests/term/app/command stable durumundadır ve 19 bileşen paketinden 18'i yorumlayıcı altında geçer, canlı TTY olay döngüsü yürütmesi ise ayrı doğrulama gerektirir."
---

# Sayaç {#counter}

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

## Dikkat edilmesi gerekenler {#what-to-notice}

* **`run(model)`** tüm başlatma sırasının ta kendisidir — terminal başlatma,
  16 ms kare bütçesi üzerinde çizim/komut/olay döngüsü, `on_quit()` ve
  çıkışta terminalin geri yüklenmesi her şeyiyle dahildir.
* **`update` saftır.** Bir alanı güncellemek ve `none()` döndürmek, her
  geçişin kendi başına test edilebilir kalmasını sağlar.
* **Hem `Esc` hem de `q` çıkış yapar** çünkü `handle_event` bunları `Msg.Quit`'e
  eşler; bu da `quit()` (`Command.Quit`) döndürerek uygulamayı temiz bir şekilde
  sonlandırır. `Ctrl+C` de çalışma zamanı tarafından koşulsuz olarak yakalanır.
* **Yeniden boyutlandırma güvenlidir.** `view` her karede `f.size()` okur;
  terminali yeniden boyutlandırmak ipucu satırını otomatik olarak yeniden
  ortalar.

## Kalıcılık ekleme {#adding-persistence}

Kaydedilen sayacı `init` içinde (`AppFuture<Msg>` ile `Command.Async`
aracılığıyla) yüklemek ve `on_quit` içinde geri yazmak için
`core.io.file.{read_to_string, write}` kullanın:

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

// implement Model for Counter içinde:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

`Msg` toplam türüne `Loaded(Int)` varyantını ekleyin ve `update` içinde
`self.count = n` atamasını yapın.
