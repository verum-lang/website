---
sidebar_position: 3
title: Loop event
description: "Bagaimana event mengalir dari termios hingga update, dan bagaimana perintah asinkron kembali memutar."
locale: "id"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/id/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Panduan konseptual untuk event loop core.term; core-tests/term/app/command berstatus stable, core-tests/term/app/accessibility berstatus complete, serta core-tests/term/event/{keys, types} dan app/prompt lulus di bawah interpreter (partial), sementara eksekusi loop TTY langsung penuh memerlukan validasi terpisah."
---

# Loop event {#the-event-loop}

Memahami loop runtime adalah kunci untuk menalar performa, pengurutan, dan
konkurensi dalam aplikasi TUI. Halaman ini menelusuri satu tik dari loop secara
ujung ke ujung.

## Mulai cepat {#quick-start}

Bangun masukan `Event.Key` dan `Event.Resize` lalu periksa pembantu klasifikasinya:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Tik {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Pengguna
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Loop utama
    participant Q as Antrean AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: langkahkan rencana aktif (hingga 64 langkah / rencana, noop_context)
    Q-->>L: Msg siap
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: antrekan AppPlan
    U->>K: penekanan tombol
    K->>S: aliran byte
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: antrekan AppPlan
    L->>L: tik berikutnya
```

Setiap tik menjalankan **render → langkahkan rencana aktif → poll**. Saat tanpa beban,
`run_loop` memblokir di `events.poll_result(frame_budget)` hingga paling lama satu bingkai
(16 ms), lalu membuka blokir pada event atau batas waktu — menghasilkan irama
stabil ~60 FPS bahkan saat menganggur, sehingga pewaktu `Subscription.Interval` dan `Once`
berjalan sesuai jadwal.

## Anggaran bingkai {#frame-budget}

Anggaran bingkai ditetapkan pada 16 ms (~60 FPS) di dalam `run` dan `run_async`.
Aplikasi yang memerlukan batas waktu poll berbeda dapat menggerakkan `Terminal` dan
`EventStream.poll_result` secara langsung.

## Prioritas pesan {#message-priority}

Di dalam satu tik, rencana perintah dan langganan yang aktif melangkah **sebelum**
poll event. Oleh karena itu, pesan yang dihasilkan oleh `Command.Async`, pewaktu, atau
aliran memperbarui status model sebelum penekanan tombol berikutnya diproses. Setiap rencana
dibatasi hingga 64 langkah per tik agar produsen yang sibuk tidak membuat masukan terminal kelaparan.

## Perintah asinkron — perjalanan pulang-pergi {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P[Antrean AppPlan]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` membungkus `Heap<dyn AppFuture<Msg>>` (dibangun melalui
  `task(fut)` dari `core.term.app.command`), yang di-poll secara kooperatif pada setiap tik
  di dalam `run_loop` dengan `noop_context()`.
* Ketika `poll_msg` mengembalikan `Poll.Ready(msg)`, pesan tersebut masuk langsung ke
  `model.update(msg)` dan perintah apa pun yang dihasilkan memasuki antrean rencana aktif.
* Pada `Command.Quit` atau `Ctrl+C`, `run_loop` keluar dari loop tik,
  memanggil `model.on_quit()`, dan memulihkan terminal dengan `terminal.restore()`.

## Langganan — perjalanan pulang-pergi {#subscriptions-round-trip}

`model.subscriptions()` didaftarkan sebagai `AppPlan` aktif saat startup:

| Varian | Perilaku runtime |
|---|---|
| `Interval(d, f)` | Memeriksa `Instant.now()` monotonik setiap tik dan memancarkan `f()` setiap kali `d` berlalu |
| `Every(d, f)` | Sama seperti `Interval`, meneruskan `Instant` tik ke `f(now)` |
| `Once(d, f)` | Memanggil `f()` satu kali setelah `d` berlalu lalu selesai |
| `StreamSub(s)` | Mem-poll `Heap<dyn AppStream<Msg>>` melalui `poll_msg_next`, memancarkan item hingga `Maybe.None` |
| `Batch([s…])` | Memperluas langganan anak sebagai simpul kerja konkuren di dalam rencana |

Ketika `Command.Quit` atau `Ctrl+C` mengakhiri loop, rencana aktif berhenti di-poll,
`model.on_quit()` dan `terminal.restore()` dijalankan, serta rencana yang tersisa dilepaskan
saat loop kembali.

## Jaminan urutan {#ordering-guarantees}

* Perintah yang dihasilkan dari satu pemanggilan `update` dimasukkan ke antrean sesuai urutan
  penulisannya di dalam `Batch`/`Sequence`.
* `Sequence(a, b)` menjamin `a` selesai sebelum `b` dimulai.
* `Batch(a, b)` menyebarkan perintah anak tanpa urutan penyelesaian yang ketat.
* Di dalam satu tik, simpul yang siap dikuras secara FIFO hingga batas 64 langkah per rencana.

## Tombol pintas global {#global-hotkeys}

Terlepas dari `handle_event`, runtime mencegat:

* `Ctrl+C` → keluar secara halus (keluar dari loop, memanggil `model.on_quit()`, dan
  memulihkan terminal).
* Penundaan / kelanjutan `Ctrl+Z` dengan kerja sama `SIGTSTP`/`SIGCONT` belum
  diimplementasikan.

Pemeriksaan `Ctrl+C` berjalan *sebelum* `handle_event` dan bersifat tanpa syarat, sehingga
`handle_event` tidak dapat menekannya.

## Tekanan balik {#backpressure}

Karena setiap rencana aktif melangkah hingga 64 kali per tik, aliran yang cepat dapat
memenuhi anggaran per-tik mereka. Bungkus produsen berfrekuensi tinggi dengan
`throttle`/`debounce` dari `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` mengambil `Heap<dyn AppStream<Msg>>` yang dimiliki. Teruskan aliran
yang sudah memiliki tipe objek trait tersebut. Misalnya, menerapkan `Heap.new` pada
aliran yang dibatasi dari `stream_once(7)` menghasilkan heap yang berisi tipe
konkretnya; meneruskan nilai tersebut langsung ke `sub_from_stream` akan memunculkan `E400`.
