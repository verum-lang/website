---
sidebar_position: 3
title: signal
description: "Aliran sinyal koalesen asinkron, disposisi proses, dan penjaga sinyal bercakupan di Linux dan macOS."
status: partial
status_detail: "core-tests/signal memiliki cakupan interpreter parsial atas varian Signal dan nomor sinyal POSIX; aliran sinyal asinkron dan penjaga proses diuji dalam rangkaian kesesuaian bahasa."
locale: "id"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/id/docs/stdlib/signal"
---

# `core.signal` — Penanganan Sinyal OS {#core-signal-os-signal-handling}

Penanganan sinyal proses di Verum disusun dalam tiga lapisan yang membentang
di Ring 3 (`core.sys.signal` dan `core.signal`) dan Ring 5 (`core.shell.signal`).
Di Linux dan macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`core.signal` menyediakan langganan sinyal koalesen asinkron yang didukung
oleh pengawas kernel milik proses, sementara `core.sys.signal` mengekspos
pengenal sinyal, callback sinkron, dan disposisi mentah.

| Lapisan | Modul | Ring | Platform | Kasus penggunaan utama |
|---|---|---|---|---|
| **Disposisi & callback** | `core.sys.signal` | Ring 3 | Linux, macOS (nomor `Signal` juga dipetakan di Windows) | ADT `Signal`, `SignalFlag`, disposisi mentah (`ignore_signal`, `reset_signal`, `raise_signal`), callback non-menangkap otomatis (`on_signal`), dan registrasi penangkapan bercakupan (`SignalRegistration`). |
| **Aliran koalesen asinkron** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Penunggu asinkron sekali-pakai (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) dan `SignalStream` multi-sinyal (`AsyncIterator`). |
| **Penjaga RAII shell** | `core.shell.signal` | Ring 5 | Linux, macOS | Pembungkus CLI dan skrip: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Memilih API penanganan sinyal {#choosing-a-signal-api}

| Kebutuhan | API | Platform / siklus hidup |
| --- | --- | --- |
| Mengoordinasikan pemadaman halus atau muat ulang di server asinkron (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux & macOS; aliran asinkron koalesen yang diawasi kernel |
| Penangan penangkap yang didispatch secara deterministik pada utas tertentu | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux & macOS; registrasi bercakupan dengan polling eksplisit |
| Penanda non-menangkap tingkat-proses atau callback ringan | `core.sys.signal.on_signal` + `SignalFlag` | Overhead minimal; penanda atomik disetel dari konteks sinyal |
| Mengabaikan atau memulihkan disposisi sinyal kernel bawaan (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Kontrol disposisi proses secara langsung |
| Trap CLI / skrip bercakupan dengan pemulihan otomatis saat keluar | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux & macOS; penjaga RAII `affine` `@must_consume` |

---

## Mulai cepat {#quick-start}

### Metadata sinyal murni dan status `SignalFlag` (dapat dijalankan tanpa sinyal OS) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Pemadaman server halus dengan `select` dan `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Gabungkan `shutdown_signals()` dengan `CancellationTokenSource` dari
`core.async.cancellation` agar `SIGINT`, `SIGTERM`, atau `SIGHUP` memulai
pengurasan terkoordinasi di seluruh worker yang aktif:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Terima koneksi atau proses unit kerja hingga dibatalkan.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Abaikan SIGPIPE agar soket yang terputus mengembalikan galat alih-alih mematikan proses.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Muat ulang konfigurasi langsung pada `SIGHUP` {#live-configuration-reload-on-sighup}

Pertahankan `SignalStream` tetap terbuka melintasi pengiriman berulang untuk
memuat ulang konfigurasi tanpa memulai ulang proses:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Pengenal `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` merepresentasikan sinyal POSIX standar (dengan pemetaan
kejadian-kendali konsol untuk `to_raw` dan `from_raw` di Windows). Tipe ini
mengimplementasikan `Debug`, `Display`, `PartialEq`, `Eq`, `Clone`, dan `Copy`.

### Varian dan nomor platform {#variants-and-platform-numbers}

| Varian | Nama POSIX | Linux | macOS | Windows `to_raw()` | Dapat ditangkap | Arti |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Ya | Hangup terminal atau muat ulang konfigurasi |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Ya | Interupsi interaktif (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Ya | Keluar dari papan ketik (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Ya | Instruksi ilegal |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Ya | Penghentian proses (abort) |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Ya | Pengecualian titik kambang |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Tidak** | Penghentian proses tanpa syarat |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Ya | Referensi memori tidak valid |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Ya | Menulis ke pipa atau soket tanpa pembaca |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Ya | Timer alarm habis |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Ya | Permintaan penghentian halus |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Ya | Sinyal definisi pengguna 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Ya | Sinyal definisi pengguna 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Ya | Proses anak berhenti atau berakhir |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Ya | Melanjutkan proses yang berhenti |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Tidak** | Penghentian proses tanpa syarat |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Ya | Penghentian terminal (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Ya | Ukuran jendela terminal berubah |

### Metode `Signal` {#signal-methods}

| Metode | Tanda tangan | Perilaku |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Mengembalikan nomor sinyal mentah platform target (`-1` untuk sinyal yang tidak didukung di Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Mengonversi nomor sinyal platform target menjadi `Signal`, atau `Maybe.None` jika tidak dikenali (`0`, `2`, dan `6` dipetakan ke `Int`, `Term`, dan `Abort` di Windows). |
| `name` | `pure fn name(&self) -> Text` | Mengembalikan nama POSIX kanonik (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Juga digunakan oleh `Display` dan `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Mengembalikan `false` untuk `Signal.Kill` dan `Signal.Stop`, dan `true` untuk seluruh varian lainnya. |

---

## Penantian asinkron dan streaming (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Semua item di `core.signal` dikompilasi hanya apabila
`@cfg(any(target_os = "linux", target_os = "macos"))` terpenuhi.

### Fungsi asinkron sekali-pakai {#one-shot-async-functions}

| Fungsi | Tanda tangan | Selesai pada |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Pengiriman `Signal.Int` pertama setelah berlangganan |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Pengiriman `Signal.Term` pertama setelah berlangganan |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Pengiriman `Signal.Hup` pertama setelah berlangganan |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Pengiriman pertama `Signal.Int`, `Signal.Term`, atau `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Pengiriman pertama yang cocok dengan sinyal mana pun di `signals`; mengembalikan `SignalStreamError.EmptySubscription` untuk irisan kosong |

### Langganan persisten (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`
memvalidasi setiap sinyal yang diminta sebelum memasang pengawas kernel apa
pun, menduplikasi entri berulang, menyegarkan setiap pengawas untuk mencatat
epoch awal pelanggan, dan mengembalikan `SignalStream`.

| Metode / Impl | Tanda tangan | Perilaku |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Membuat kursor langganan independen di atas pengawas kernel milik proses. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Polling non-pemblokiran. Mengakuisisi mutex registri proses, menguras pengawas kernel dalam urutan kursor round-robin, dan mengembalikan `Maybe.Some(signal)` atau `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Polling asinkron. Langsung mengembalikan `Maybe.None` untuk aliran kosong; jika tidak, melakukan polling `try_next()` dan tidur secara asinkron selama 20 ms saat senyap. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Mengimplementasikan `core.async.async_iterator.AsyncIterator`, mendelegasikan ke `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` mengimplementasikan `Display` dan `Debug`. Kegagalan polling
dan pendaftaran tidak pernah mensintesis pengiriman sinyal.

| Varian | Penyebab |
|---|---|
| `Uncatchable(Signal)` | Langganan meminta `Signal.Kill` atau `Signal.Stop`. Divalidasi di muka sebelum memasang pengawas apa pun. |
| `OperatingSystem(Signal, OSError)` | Pemasangan atau pengurasan `SignalWatch` platform gagal dengan galat OS. |
| `Poisoned` | Mutex registri sinyal global-proses teracuni oleh panik saat terkunci. |
| `SequenceExhausted(Signal)` | Penghitung epoch pengiriman 64-bit untuk `Signal` mengalami luapan; notifikasi tertunda tetap dikirimkan sebelum galat ini muncul. |
| `EmptySubscription` | `wait_for(&[])` dipanggil dengan irisan sinyal kosong. |

### Semantik pengiriman dan kepemilikan {#delivery-and-ownership-semantics}

- **Notifikasi koalesen:** Beberapa pengiriman OS di antara dua polling memajukan epoch satu kali per pengurasan kernel tidak kosong. `SignalStream` adalah aliran notifikasi, bukan penghitung nirhilang dari pemanggilan `kill(2)` individual.
- **Kursor independen:** Dua nilai `SignalStream` yang tumpang tindih dan berlangganan sinyal yang sama masing-masing melacak epoch teramatinya sendiri. Mem-poll satu aliran memajukan epoch bersama tanpa menghabiskan notifikasi tertunda milik aliran lain.
- **Tanpa pemutaran ulang pengiriman sebelumnya:** Membuat aliran menetapkan garis dasarnya pada epoch saat ini sehingga sinyal yang dikirim sebelum `signal_stream(...)` tidak diputar ulang.
- **Keadilan round-robin:** Setiap pemanggilan `try_next()` memutar kursor awalnya sehingga sinyal yang berisik tidak dapat membuat sinyal lain dalam langganan yang sama kelaparan.
- **Pengawas seumur-proses:** Pengawas yang dipasang melalui `core.signal` hidup di registri global-proses dan tetap terpasang bahkan setelah nilai `SignalStream` individual di-drop. Jika permintaan multi-sinyal gagal di tengah pemasangan kernel, pengawas yang sudah terpasang tetap dimiliki oleh registri. Koordinasikan setiap pemanggilan langsung ke `ignore_signal`, `reset_signal`, atau `SignalRegistration.install` dengan pemilik ini.

---

## Disposisi dan callback sinkron (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Gunakan `core.sys.signal` secara langsung saat Anda memerlukan kontrol disposisi
mentah, flag atomik aman-sinyal, callback proses otomatis, atau callback
bercakupan yang menangkap data lokal.

### Fungsi bebas {#free-functions}

| Fungsi | Tanda tangan | Platform & perilaku |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Memasang callback proses bebas-lingkungan di Linux/macOS. Worker asinkron latar belakang (`dispatch_async_worker`) mem-poll pengawas setiap 10 ms dan menjalankan penangan satu kali per batch koalesen. Pendaftaran ulang menggantikan callback. Closure penangkap mengembalikan `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Memasang `SIG_IGN` di Linux/macOS (atau memperbarui pengawas otomatis aktif). Menolak `Kill` dan `Stop`. Umumnya digunakan untuk `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Memulihkan `SIG_DFL` di Linux/macOS (atau memperbarui pengawas otomatis aktif). Menolak `Kill` dan `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Mengirim `sig` ke proses saat ini melalui `kill(getpid(), signum)`. Kembali sebelum worker otomatis tentu selesai memanggil callback. |

### `SignalFlag` — flag atomik aman-sinyal {#signalflag-atomic-signal-safe-flag}

Karena `raise_signal` dapat kembali sebelum worker sinyal latar belakang
menjalankan callback `on_signal`, komunikasikan penyelesaian dari penangan ke
perulangan utama melalui `SignalFlag` (didukung oleh `AtomicBool` dengan
pengurutan `Acquire`/`Release`/`AcqRel`; mengimplementasikan `Debug` dan `Display`):

| Metode | Tanda tangan | Pengurutan & perilaku |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Membuat flag tak disetel (`false`). Aman dalam pengikatan `static`. |
| `set` | `fn set(&self)` | Menyetel flag (`Release`). |
| `clear` | `fn clear(&self)` | Membersihkan flag (`Release`). |
| `take` | `fn take(&self) -> Bool` | Secara atomik membaca nilai sebelumnya dan meresetnya ke `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Membaca status flag saat ini (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — callback penangkapan bercakupan {#signalregistration-scoped-capturing-callbacks}

Di Linux dan macOS, `SignalRegistration` adalah sumber daya `affine` yang
memiliki pengawas disposisi OS sekaligus callback `fn()` sinkron yang **boleh
menangkap data lokal** yang valid selama masa hidup registrasi:

| Metode | Tanda tangan | Perilaku |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Mencadangkan disposisi OS secara eksklusif untuk `sig` dan mengikat `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Menukar masuk callback baru; notifikasi yang sudah tertunda akan memanggil penggantinya. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Menguras pengawas pada **utas pemanggil**. Mengembalikan `Result.Ok(true)` setelah memanggil `handler` satu kali untuk batch tidak kosong, atau `Result.Ok(false)` bila senyap. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Memulihkan secara eksplisit disposisi OS yang aktif sebelum pemasangan. |
| `Drop` | `fn drop(&mut self)` | Memulihkan disposisi sebelumnya secara otomatis saat registrasi di-drop. |

Selama `SignalRegistration` aktif, ia memegang kepemilikan eksklusif atas
disposisi OS sinyal tersebut: pengawas lain, `ignore_signal`, dan `reset_signal`
tidak dapat menimpanya hingga `close()` atau drop memulihkan disposisi itu.

### `SignalError` {#signalerror}

`SignalError` mengimplementasikan `Debug`, `Display`, `Describable`,
`PartialEq`, dan `Eq`.

| Varian | Penyebab |
|---|---|
| `Uncatchable(Signal)` | Mencoba menangani, mengabaikan, atau mereset `Signal.Kill` atau `Signal.Stop`. |
| `InvalidSignal(Int)` | Nomor sinyal platform tidak dikenali. |
| `RequiresOwnedRegistration(Signal)` | Meneruskan closure penangkap ke `on_signal` atau `SignalGuard.install`; gunakan `SignalRegistration.install` sebagai gantinya. |
| `RegistrationFailed(Int)` | Pemasangan/pemulihan pengawas kernel atau `sigaction` gagal, atau disposisi sudah dicadangkan secara eksklusif. |
| `RaiseFailed(Signal, Int)` | `kill(2)` gagal dengan kode `errno` OS yang dibawa. |
| `Unsupported(Signal)` | Operasi tidak memiliki backend pada platform target (misalnya, Windows). |

---

## Penjaga RAII shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Untuk utilitas CLI dan skrip, `core.shell.signal` (Ring 5) melapiskan penjaga
RAII terlacak-generasi di atas `core.sys.signal`:

| Item | Tanda tangan | Perilaku |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Memegang generasi registrasi sinyal; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)`, dan `Drop`. Melepaskan penjaga saat ini memulihkan disposisi OS sebelumnya; melepaskan penjaga yang sudah tergantikan membiarkan penangan yang lebih baru tetap aktif. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Memasang penangan proses non-menangkap (alias untuk `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Memasang penangan untuk `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Memasang penangan untuk `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Memasang `handler` untuk `Signal.Int`, `Signal.Term`, dan `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Memasang `handler` melalui `SignalGuard` selama durasi `body()`, lalu melepaskan penjaga (panik jika pemasangan gagal). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` yang dikhususkan untuk `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Mengabaikan `sig` selama `body()` dan memulihkan `SIG_DFL` setelahnya. |

---

## Keterbatasan dan status saat ini {#current-limitations-and-status}

:::warning{title="Penangan penangkap Linux AArch64 freestanding"}
Biner native Linux AArch64 freestanding yang memasang penangan
`SignalRegistration` penangkap saat ini gagal pada waktu penautan karena jalur
alokasi closure dan pengecualiannya merujuk simbol memori, I/O, dan
penyimpanan utas-lokal POSIX. Penangan non-penangkap dan build ber-host tidak
terpengaruh.
:::

- **Cakupan Windows:** `Signal.to_raw` dan `Signal.from_raw` memetakan `Int`, `Term`, dan `Abort` di Windows, tetapi `core.signal` dan API callback/disposisi di `core.sys.signal` hanya memiliki backend di Linux dan macOS (`SignalError.Unsupported` pada target lain).
- **Kepemilikan disposisi eksklusif:** Hanya satu pengawas kernel (registri global `core.signal`, `on_signal`, atau `SignalRegistration`) yang boleh mencadangkan disposisi OS suatu sinyal pada satu waktu.

| Modul | Status | Rangkaian uji |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Lihat juga {#see-also}

- **[`core.sys`](/id/docs/stdlib/sys)** — lapisan syscall platform, `OSError`, dan internal `SignalWatch`.
- **[`core.async`](/id/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken`, dan timer.
- **[`core.shell`](/id/docs/stdlib/shell)** — pembantu pembuatan skrip dan `core.shell.signal`.
- **[`core.sync`](/id/docs/stdlib/sync)** — primitif atomik di balik `SignalFlag` dan `DeliveryEpoch`.
- **[`core.runtime`](/id/docs/stdlib/runtime)** — pool worker yang menggerakkan callback sinyal otomatis.
