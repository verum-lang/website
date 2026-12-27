---
sidebar_position: 5
title: "Referensi API — peristiwa"
description: "Referensi API untuk tipe peristiwa terminal: Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser, dan Modifiers."
locale: "id"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/id/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Tipe event, ANSI InputParser, dan aliran event sinkron/asinkron telah diimplementasikan di core.term.event; core-tests/term/event/{keys, types} masih belum terverifikasi di INVENTORY.md."
---

# Referensi API — peristiwa {#api-reference-events}

Semua tipe berada di `core.term.event`.

## Mulai cepat {#quick-start}

Buat peristiwa papan ketik dengan pengubah, bungkus dalam `Event`, serta periksa predikat dan nama tombol:

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Metode | Tanda tangan |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Metode | Tanda tangan |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // Tombol fungsi F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Keypad 5 dengan numlock mati
    | Null;                 // Ctrl+Space atau byte NUL
```

| Metode | Tanda tangan |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Tombol media dan tombol pengubah mandiri yang dilaporkan oleh protokol papan
ketik Kitty tidak dimodelkan di dalam `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Metode | Tanda tangan |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Konstanta | Bit |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Metode | Tanda tangan |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Dekoder SGR menerima kode tombol dan dua koordinat positif berindeks 1, lalu
mengembalikan posisi `(column, row)` berindeks 0. Dekoder mengembalikan
`Maybe.None` untuk laporan tombol yang tidak didukung, byte akhir yang tidak
valid, atau posisi yang tidak lengkap. Laporan gerakan tanpa tombol menghasilkan
`MouseEventKind.Moved`. Pengurai mempertahankan masukan parsial di antara
pemanggilan `feed`. Lihat [pelacakan tetikus XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Konstruksi dengan `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, serta baca dimensinya melalui field publik atau `columns(&self) -> Int` dan `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` adalah dekoder masukan ANSI berkeadaan terbatas (finite-state) yang
menangani karakter UTF-8, tombol kontrol, urutan CSI/SS3, muatan OSC, dan
laporan tetikus SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` memproses irisan byte dan mengembalikan jumlah peristiwa yang dikenali.
`next_event` mengeluarkan peristiwa yang antre dalam urutan FIFO. `reset`
mengembalikan mesin keadaan ke keadaan awal, membuang urutan parsial yang tersisa.

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

Aliran ini mengirimkan peristiwa yang antre sebelum membaca deskriptor lagi.
Gunakan `poll_result(timeout)` untuk membedakan batas waktu (`Result.Ok(Maybe.None)`),
peristiwa yang didekode (`Result.Ok(Maybe.Some(event))`), dan galat masukan
(`Result.Err(error)`). Akhir masukan melaporkan `IoErrorKind.UnexpectedEof`
setelah peristiwa terakhir dalam antrean. Metode praktis `poll` dan `try_read`
mengembalikan `Maybe.None` pada batas waktu atau galat masukan. Aliran ini harus
menjadi satu-satunya pembaca deskriptor tersebut.

Satu byte ESC tunggal memulai penantian 30 milidetik untuk tombol Alt atau
urutan kontrol terminal. Jika interval tersebut habis, aliran memancarkan satu
peristiwa tombol Escape. Poll singkat berbagi tenggat waktu yang sama. Byte kedua
yang diterima tepat waktu dapat mengubah prefiks menjadi tombol panah atau tombol Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Implementasi protokol:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Pada Linux dan macOS, `events.next_event()` mengembalikan `StreamNext<AsyncEventStream>`
untuk digunakan dalam `select`. Ia memeriksa deskriptor sekali per giliran dan
mempertahankan masukan parsial di pengurai milik aliran tersebut. Melepaskan
future yang tertunda tetap menyisakan peristiwa berikutnya bagi konsumen
berikutnya. EOF atau galat baca mengakhiri iterasi dengan `Maybe.None`.

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

Interpreter VBC mendukung jalur deskriptor ini di macOS. Kompilasi macOS natif
dapat berhenti saat membuktikan penyimpanan yang digunakan untuk buffer polling
berukuran tetap.

## Pembantu protokol tetikus {#mouse-protocol-helpers}

Diekspor ulang dari `core.term.event` maupun `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // aktifkan pelacakan (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // nonaktifkan pelacakan dalam urutan terbalik
```
