---
sidebar_position: 5
title: Menguji aplikasi TUI
description: "Uji unit untuk update, uji snapshot untuk view, dan uji integrasi dengan terminal virtual."
locale: "id"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/id/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Panduan pengujian model core.term dan snapshot Buffer; core-tests/term/app/command berstatus stable dan core-tests/term/app/accessibility berstatus complete, sementara suite perenderan Layer 3 dan suite app-loop penuh masih unverified di INVENTORY.md."
---

# Menguji aplikasi TUI {#testing-tui-applications}

Karena arsitektur Elm mereifikasi tindakan runtime berefek samping sebagai nilai `Command` dan
`view` adalah fungsi murni, aplikasi TUI Verum sangat mudah untuk diuji.
Tiga lapisan pengujian mencakup seluruh tumpukan:

## Mulai cepat {#quick-start}

Jalankan transisi model deterministik secara langsung di `main()` tanpa memulai backend terminal:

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

## 1. Uji unit `update` {#1-unit-test-update}

Dua model di bawah ini adalah MILIK ANDA, bukan milik pustaka — model TUI
adalah tipe rekaman apa pun tempat `update` Anda diimplementasikan. Baik
`CounterModel` maupun `DataModel` dijabarkan di sini agar setiap blok
pengujian di halaman ini dapat berdiri sendiri:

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
        Command.Async(_) => {}       // bagus — kita meminta sebuah tugas
        _ => panic("expected Async"),
    }
}
```

Karena `update` bersifat murni, Anda dapat menggerakkan seluruh alur pengguna
dengan daftar `Msg` dan memeriksa keadaan akhir model — tanpa perlu mocking.

## 2. Uji snapshot `view` {#2-snapshot-test-view}

Render ke dalam buffer berukuran tetap dan bandingkan proyeksi stringnya:

`Frame` tidak memiliki konstruktor publik — pengujian tidak dapat membuatnya —
sehingga uji snapshot turun satu tingkat, ke `Buffer` tempat widget dirender.
`Widget.render(area, buf)` adalah titik sambungannya:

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

`Buffer` juga menyediakan `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge`, dan `reset`.

:::caution{title="Tidak ada pembantu snapshot"}
`snapshot_assert` dan `core.test.snapshot` tidak ada — tidak ada direktori
`core/test/`. Bandingkan dengan literal seperti di atas, atau tulis berkasnya
sendiri; tidak ada apa pun di dalam pustaka yang melakukan proses tulis-lalu-bandingkan.
:::

## 3. Uji integrasi dengan terminal virtual {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Tidak ada harness terminal virtual"}
`core.term` menyediakan tujuh submodul (`raw`, `event`, `style`, `render`,
`layout`, `widget`, dan `app`). Modul ini tidak menyertakan modul
`core.term.testing`, harness terminal virtual, atau eksekutor asinkron jam palsu.
:::

Untuk menguji siklus peristiwa → `Msg` → render multi-langkah di memori,
konstruksi nilai `Event` secara langsung dengan `KeyEvent.press` (atau dekode
urutan byte mentah melalui `InputParser` dari `core.term.event`), teruskan ke
`handle_event` dan `update`, lalu render model yang dihasilkan ke dalam `Buffer`:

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

### Asinkron deterministik {#deterministic-async}

Karena `core.term.app` tidak menyediakan eksekutor manual atau jam palsu, uji
perilaku asinkron dan berwaktu dengan menegaskan nilai `Command` yang
dikembalikan `update` (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) dan menguji `AppFuture<Msg>` yang mendasarinya atau fungsi
pembantu secara langsung.

## Apa yang diuji, apa yang dilewati {#what-to-test-what-to-skip}

Uji:

* Setiap transisi `Msg` → state di dalam `update` (jalur normal + kasus tepi).
* `view` untuk setiap bentuk model yang signifikan (kosong, memuat, galat, terisi).
* Perutean perintah: pastikan `task(...)` (`Command.Async`) dan pembangun perintah
  lainnya dari `core.term.app.command` dikembalikan dari Msg yang tepat.
* Pengirim tombol: petakan masukan `Event` / `KeyEvent` ke Msg melalui `handle_event`.

Jangan uji:

* Loop peristiwa runtime itu sendiri (percayakan pada kerangka kerja).
* Keluaran byte urutan escape yang persis (algoritma diff dapat berubah).
* Perilaku yang bergantung pada waktu dengan jam nyata. Tegaskan `Command` yang
  dikembalikan `update` Anda (`Command.Async`, `Command.Tick`) dan serahkan
  penungguannya kepada runtime. Pemeriksaan tersebut bersifat murni dan menangkap
  transisi yang salah tanpa tidur (sleeping).

## Snapshot CI {#ci-snapshots}

Simpan snapshot buffer ke dalam git. Saat perenderan berubah secara sengaja,
buat ulang buffer yang tersimpan secara manual — tidak ada flag pembaruan
snapshot saat ini — dan diff pada PR membuat perubahan dapat ditinjau baris
demi baris.
