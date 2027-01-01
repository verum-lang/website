---
sidebar_position: 1
title: Penghitung
description: "\"Hello world\" dari TEA — penghitung interaktif yang bertambah."
locale: "id"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "349d0b996d3e499c"
slug: "/id/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Contoh langkah demi langkah yang menggunakan core.term.app dan core.term.widget; core-tests/term/app/command berstatus stable dan 18 dari 19 suite widget lulus di bawah interpreter, sementara eksekusi event-loop TTY langsung memerlukan validasi terpisah."
---

# Penghitung {#counter}

## Mulai cepat {#quick-start}

Verifikasi transisi status murni penghitung dan perenderan tanpa layar (headless) untuk `Block` + `Paragraph` ke dalam `Buffer` tanpa memerlukan TTY langsung:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.widget.block.{Alignment, Block, Borders, BorderType};
mount core.term.widget.paragraph.{Line, Paragraph};
mount core.term.widget.protocol.Widget;

type CounterState is { count: Int };
type StepMsg is Increment | Decrement | Reset;

implement CounterState {
    fn apply(&mut self, msg: StepMsg) {
        match msg {
            StepMsg.Increment => { self.count = self.count + 1; }
            StepMsg.Decrement => { self.count = self.count - 1; }
            StepMsg.Reset     => { self.count = 0; }
        }
    }
}

fn main() {
    let mut state = CounterState { count: 0 };
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Increment);
    state.apply(StepMsg.Decrement);
    assert_eq(state.count, 1);

    let area = Rect.new(0, 0, 40, 5);
    let mut buf = Buffer.new(40, 5);
    let block = Block.new()
        .title(f" Counter: {state.count} ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded);
    block.render(area, &mut buf);
    let hint = Paragraph.new()
        .text([Line.raw("up/down/r/q")])
        .alignment(Alignment.Center);
    hint.render(block.inner(area), &mut buf);
    assert_eq(buf.width(), 40);
    print(f"counter headless ok: count={state.count}\n");
}
```

## Program interaktif lengkap {#full-interactive-program}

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

## Hal yang perlu diperhatikan {#what-to-notice}

* **`run(model)`** adalah keseluruhan urutan boot — inisialisasi terminal,
  loop render/perintah/event pada anggaran bingkai 16 ms, `on_quit()`, dan
  pemulihan terminal saat keluar semuanya sudah disertakan.
* **`update` bersifat murni.** Memperbarui field dan mengembalikan `none()` menjaga
  setiap transisi tetap dapat diuji secara terisolasi.
* **`Esc` dan `q` keduanya keluar** karena `handle_event` memetakannya ke `Msg.Quit`,
  yang mengembalikan `quit()` (`Command.Quit`) dan menutup dengan bersih. `Ctrl+C`
  juga dicegat tanpa syarat oleh runtime.
* **Aman terhadap ubah ukuran.** `view` membaca `f.size()` setiap bingkai; mengubah
  ukuran terminal akan memusatkan ulang baris petunjuk secara otomatis.

## Menambahkan persistensi {#adding-persistence}

Gunakan `core.io.file.{read_to_string, write}` untuk memuat hitungan tersimpan di `init`
(melalui `Command.Async` dengan `AppFuture<Msg>`) dan menulisnya kembali di `on_quit`:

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

// Di dalam implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Tambahkan `Loaded(Int)` ke `Msg` dan tetapkan `self.count = n` di `update`.
