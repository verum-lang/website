---
title: TUI sederhana dengan loop Elm
description: "Model / update / view — penghitung interaktif dengan core.term."
locale: "id"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/id/docs/cookbook/tui"
---

# TUI minimal {#a-minimal-tui}

Modul `core.term` Verum mengikuti arsitektur Elm: sebuah **Model**
menyimpan keadaan, **`update(&mut self, msg)`** memperbarui keadaan dan mengembalikan sebuah
`Command`, dan **`view(&self, frame)`** merender model ke dalam `Frame`.

### Keseluruhan program {#the-whole-program}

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

Jalankan:

```bash
$ verum run --release
```

Anda akan melihat:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Tekan **Up** / **Down** (atau `+` / `-`) untuk mengubah penghitung, **R**
untuk mengatur ulang, **Q** / **Esc** (atau **Ctrl+C**) untuk keluar. Gunakan `run_async(model).await`
ketika menjalankan TUI dari titik masuk `async`.

### Tiga bagian utama {#the-three-pieces}

**1. Model + `Msg`**. Rekaman `Counter` dan tipe jumlah `Msg` merinci setiap
transisi keadaan. `Model` mendeklarasikan `type Msg;`.

**2. `update`**. Transisi keadaan: memutasi `self` dan mengembalikan `Command<Msg>`
yang mendeskripsikan efek samping apa pun. `none()` mengembalikan `Command.Noop`; `quit()` mengembalikan
`Command.Quit` untuk keluar secara bersih.

**3. `view`**. Fungsi perenderan murni: keadaan → `Frame` yang digambar. Widget nir-keadaan (stateless)
dirender melalui `f.render_widget(&widget, area)`, dan area dibagi
menggunakan `core.term.layout`.

Masukan terminal (papan ketik, tetikus, ubah ukuran, tempel, fokus) masuk melalui
`handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Sumber berbasis waktu dan
berbasis aliran menggunakan `subscriptions(&self) -> Subscription<Self.Msg>` dengan
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(diekspor ulang dari `core.term.app` sebagai `interval`, `every`, `once`,
`sub_from_stream`, dan `sub_batch`).

### Menyusun lapisan widget {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // header
            LayoutConstraint.Fill(1),       // badan
            LayoutConstraint.Length(1),     // status
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Daftar yang dapat digulir {#scrollable-list}

`SelectableList` mengimplementasikan `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
dan menerima `List<Line>` yang dimiliki. Karena buffer internal `Frame` bersifat privat,
bungkus widget berkeadaan (stateful) di dalam adaptor `Widget` yang `render`-nya menerima
`buf: &mut Buffer`, lalu panggil `f.render_widget(&adapter, area)`:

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

Lacak indeks terpilih di dalam model Anda (atau kendalikan `ListState.previous(total)` /
`ListState.next(total)` saat merender langsung ke `Buffer`) dan teruskan
adaptor ke `f.render_widget(&list_view, f.size())` di dalam `Model.view`.

### Perintah asinkron {#async-commands}

Picu pekerjaan tertunda dari `update` dengan mengembalikan `Command.Async` bersama tipe
yang mengimplementasikan `AppFuture<Msg>` (di-poll secara kooperatif oleh loop runtime melalui
`poll_msg`), atau `Command.Perform(fn)` untuk thunk sinkron:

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

Ketika `poll_msg` terselesaikan menjadi `Poll.Ready(msg)`, runtime merutekan `msg` kembali
ke dalam `Model.update`.

### Masukan teks {#text-input}

`TextInputState` menyediakan penyuntingan satu baris bergaya Emacs melalui
`handle_key(ke: KeyEvent) -> Bool`, ditambah `select_all()`, `copy()`, dan
`clear()`. Teruskan event tombol dari `handle_event`:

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

Seperti `SelectableList`, `TextInput` mengimplementasikan `StatefulWidget` dan dirender
dengan `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
terhadap `&mut Buffer`.

### Tema warna {#colour-themes}

`Theme` menyediakan `Theme.dark()`, `Theme.light()`, dan
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Kueri gaya semantik berdasarkan nama peran
melalui `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; nama yang tidak dikenal menghasilkan
`Style.new()`).

```verum
let theme = Theme.dark();          // atau Theme.light()
// atau ikuti warna latar terminal yang dilaporkan melalui OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Sesuaikan widget individual dengan menambal (patching) atau menimpa Style suatu peran
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Bidang-bidang peran `Theme` bersifat privat terhadap `core.term.style.theme`; sesuaikan
gaya per widget dengan menurunkannya dari `theme.role(&name)` menggunakan pembangun `Style`
dan `.patch(...)`.

### Lihat juga {#see-also}

- **[term](/id/docs/stdlib/term)** — kerangka kerja TUI 7-lapis beserta setiap
  widget-nya.
- **[Bahasa → async & konkurensi](/id/docs/language/async-concurrency)**
  — future, aliran (stream), dan penjadwalan kooperatif yang menjadi dasar `Command.Async` dan
  `Subscription`.
