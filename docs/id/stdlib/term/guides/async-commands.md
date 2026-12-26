---
sidebar_position: 1
title: Perintah asinkron & langganan
description: Efek samping dengan cara Verum — tereifikasi, dapat dibatalkan, asinkron.
locale: "id"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/id/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Panduan Command dan Subscription di core.term.app; core-tests/term/app/command berstatus stable, sementara langganan dan eksekusi event-loop penuh masih unverified di INVENTORY.md."
---

# Perintah asinkron & langganan {#async-commands-subscriptions}

Dualitas `Command` / `Subscription` adalah cara aplikasi TUI menjaga `update`
tetap murni sambil tetap menjalankan pekerjaan nyata — jaringan, disk, pewaktu,
aliran. Halaman ini adalah panduan praktis; untuk tipe-tipenya sendiri, lihat
[pola Elm](../concepts/elm-pattern.md).

## Ringkasan {#tl-dr}

| Anda ingin… | Gunakan ini |
|---|---|
| Menjalankan thunk sinkron dan mengubah nilai kembaliannya menjadi `Msg` | `perform(thunk)` |
| Menjalankan future asinkron, mengirimkan hasilnya sebagai `Msg` | `task(future)` |
| Beberapa perintah secara paralel | `batch([c1, c2, c3])` |
| Beberapa perintah secara berurutan | `sequence([c1, c2, c3])` |
| Pewaktu satu kali → Msg setelah `d` | `tick(d, \|\| Msg.Timeout)` |
| Tik berkala | `interval(d, \|\| Msg.Tick)` |
| Tik dengan stempel waktu | `every(d, \|t\| Msg.Clock(t))` |
| Menerima dari `Heap<dyn Stream<Item = Msg>>` yang dimiliki | `sub_from_stream(stream)` |
| Keluar | `quit()` |

Semua pekerjaan asinkron mengamati `CancellationToken` global milik aplikasi — ketika
pengguna keluar, setiap future yang tersedia diberi tahu dan berhenti dengan rapi.

## Contoh: mengambil data {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Keduanya berjalan secara konkuren; loop menguras pesan secara bergiliran (round-robin).

## Pembatalan {#cancellation}

Semua tugas yang dijalankan dari `Command.Async`, `Command.Tick`, dan setiap
varian `Subscription` mengamati `CancellationToken` milik aplikasi. Saat keluar:

1. Loop berhenti (mengembalikan `Ok(())` atau galat apa pun yang terjadi).
2. `cancel_src.cancel()` membalikkan token.
3. Setiap tugas yang berjalan memeriksa `token.is_cancelled()` dan kembali lebih awal.
4. Klona `Sender<Msg>` mereka dilepaskan, menutup saluran.
5. `model.on_quit()` berjalan; terminal dipulihkan.

Anda jarang perlu menulis penanganan pembatalan secara eksplisit; semuanya sudah terhubung.
Jika Anda melakukan sesuatu yang tidak biasa (mis. menjaga koneksi TCP tetap terbuka
setelah UI keluar), jalankan tugas Anda sendiri dengan `core.async.spawn` di luar
sistem Command.

## Tekanan balik {#backpressure}

Saluran pesan tidak terbatas. Aliran yang memproduksi lebih cepat daripada kecepatan
loop memproses `update` akan menumbuhkan penyangga saluran hingga terjadi tekanan memori.
Dua solusi:

1. **Batasi / debounce di sumbernya.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Untuk tipe aliran yang diterima oleh langganan, lihat [Tekanan balik](../concepts/event-loop.md#backpressure).
2. **Buang duplikat di `update`.** Jika Msg terbaru menggantikan yang lebih
   lama, cukup abaikan transisi status yang usang.

## Menguji perintah asinkron {#testing-async-commands}

Karena `Command` adalah sebuah *nilai*, bukan efek, Anda dapat memeriksanya:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Masuklah ke pengujian integrasi dengan runtime nyata ketika Anda ingin menguji
jalur lengkapnya.
