---
sidebar_position: 1
title: Perintah asinkron & langganan
description: Efek samping dengan cara Verum — tereifikasi, dapat dibatalkan, asinkron.
locale: "id"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/id/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Panduan Command dan Subscription di core.term.app; core-tests/term/app/command berstatus stable dan core-tests/term/app/subscription memiliki cakupan interpreter partial (factory dan polling AppStream), sementara eksekusi event-loop TTY aktif dan paritas AOT native dilacak secara terpisah."
---

# Perintah asinkron & langganan {#async-commands-subscriptions}

Dualitas `Command` / `Subscription` adalah cara aplikasi TUI menjaga `update`
tetap murni sambil tetap menjalankan pekerjaan nyata — jaringan, disk, pewaktu,
aliran. Halaman ini adalah panduan praktis; untuk tipe-tipenya sendiri, lihat
[pola Elm](../concepts/elm-pattern.md).

## Mulai cepat {#quick-start}

Susun perintah paralel (`batch`) dan berurutan (`sequence`) bersama langganan pewaktu (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Ringkasan {#tl-dr}

| Anda ingin… | Gunakan ini |
|---|---|
| Menjalankan thunk sinkron dan mengubah nilai kembaliannya menjadi `Msg` | `perform(thunk)` |
| Menjalankan tugas `AppFuture<Msg>`, mengirimkan hasilnya sebagai `Msg` | `task(app_future)` |
| Beberapa perintah secara paralel | `batch([c1, c2, c3])` |
| Beberapa perintah secara berurutan | `sequence([c1, c2, c3])` |
| Pewaktu satu kali → Msg setelah `d` | `tick(d, \|\| Msg.Timeout)` |
| Tik berkala | `interval(d, \|\| Msg.Tick)` |
| Tik dengan stempel waktu | `every(d, \|t\| Msg.Clock(t))` |
| Menerima dari `Heap<dyn AppStream<Msg>>` yang dimiliki | `sub_from_stream(stream)` |
| Keluar | `quit()` |

Loop aplikasi (`run` dan `run_async` di `core.term.app`) mengeksekusi perintah dan langganan secara kooperatif dalam satu antrean `AppPlan` yang di-poll dengan `noop_context()` pada setiap bingkai (hingga 64 langkah per plan per tik). Saat model memancarkan `Command.Quit` atau pengguna menekan `Ctrl+C`, loop keluar dan berhenti melakukan polling terhadap plan aktif, memanggil `model.on_quit()`, memulihkan terminal, dan melepaskan `AppPlan` yang tersisa saat loop kembali.

## Contoh: mengambil data {#example-fetch-data}

`task(fut)` menerima tipe apa pun yang mengimplementasikan `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), bukan blok `async { ... }` polos (tidak ada implementasi selimut dari `Future` ke `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` memulai pengambilan pertama.
* `update` pada `Load` memulai pengambilan lain.
* `Loaded(Ok|Err)` mencatat hasilnya. Tidak ada `.await` di dalam `update` — hanya
  konstruksi nilai.

## Contoh: jam {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* tampilkan self.time */ }
}
```

## Contoh: menggabungkan pewaktu + aliran {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Keduanya dijalankan secara kooperatif di dalam antrean `AppPlan` aktif pada setiap bingkai.

## Pembatalan dan penutupan {#cancellation}

Karena `run` / `run_async` memiliki setiap `AppPlan` aktif secara langsung di loop UI (tanpa memunculkan tugas latar belakang terpisah atau saluran MPSC), penutupan bersifat deterministik:

1. `Command.Quit`, `Ctrl+C`, EOF masukan, atau galat I/O terminal menghentikan loop dan berhenti melakukan polling terhadap `AppPlan` yang aktif.
2. `model.on_quit()` berjalan.
3. `terminal.restore()` keluar dari mode mentah dan memulihkan layar.
4. `AppPlan` yang tersisa — termasuk simpul `AppFuture`, `Tick`, dan `Subscription` yang tertunda — dilepaskan saat loop kembali.

Jika Anda memerlukan I/O latar belakang non-pemblokiran (seperti permintaan jaringan yang tidak boleh menghambat tik UI), jalankan tugas Anda sendiri dengan `core.async.spawn` yang berkomunikasi melalui saluran berbatas dan poll `try_recv()` di dalam adaptor `AppFuture` atau `AppStream`.

## Tekanan balik {#backpressure}

Setiap `AppPlan` aktif dijalankan paling banyak **64 kali per bingkai** sehingga `AppStream` yang memproduksi cepat tidak dapat membuat render atau masukan papan ketik kelaparan. Meski demikian, jaga agar implementasi `AppStream` Anda tetap terbatas:

1. **Batasi atau gabungkan di dalam adaptor `AppStream`** (atau baca dari saluran berbatas) sehingga `poll_msg_next` mengembalikan `Poll.Pending` setelah anggaran bingkai saat ini habis.
   Untuk detail tentang loop polling kooperatif, lihat [Tekanan balik](../concepts/event-loop.md#backpressure).
2. **Buang duplikat di `update`.** Jika `Msg` terbaru menggantikan yang lebih lama, timpa status yang tertunda secara langsung.

## Menguji perintah asinkron {#testing-async-commands}

Karena `Command` adalah sebuah *nilai*, bukan efek, Anda dapat memeriksanya:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Masuklah ke pengujian integrasi dengan runtime nyata ketika Anda ingin menguji
jalur lengkapnya.
