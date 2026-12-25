---
title: signal
description: "Berlangganan sinyal proses di Linux dan macOS"
status: partial
locale: "id"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/id/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Di Linux dan macOS, gunakan `core.signal` untuk menunggu satu sinyal proses atau mempertahankan langganan yang tetap terbuka untuk beberapa pengiriman sinyal. Nama sinyal berasal dari `core.sys.signal.Signal`.

## Menunggu satu sinyal {#wait-for-one-signal}

| Fungsi | Hasil berhasil |
| --- | --- |
| `ctrl_c()` | `()` setelah `Signal.Int` |
| `terminate()` | `()` setelah `Signal.Term` |
| `hup()` | `()` setelah `Signal.Hup` |
| `shutdown_signals()` | `Signal.Int`, `Signal.Term`, atau `Signal.Hup` pertama yang teramati |
| `wait_for(signals)` | Satu sinyal dari irisan (slice) yang diberikan |

Setiap fungsi bersifat asinkron dan mengembalikan `Result` dengan tipe galat `SignalStreamError` (`Result<(), SignalStreamError>` untuk `ctrl_c`, `terminate`, dan `hup`; `Result<Signal, SignalStreamError>` untuk `shutdown_signals` dan `wait_for`). `wait_for` mengembalikan `SignalStreamError.EmptySubscription` untuk irisan kosong.

## Mempertahankan langganan tetap terbuka {#keep-a-subscription-open}

`signal_stream(signals)` mendaftarkan sinyal yang diminta dan mengembalikan `Result<SignalStream, SignalStreamError>`. Aplikasi terminal dapat berlangganan perubahan ukuran jendela satu kali dan mempertahankan aliran (stream) tersebut bersama masukan lainnya.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` mengembalikan `Result.Ok(Maybe.Some(signal))` jika ada notifikasi tertunda atau `Result.Ok(Maybe.None)` jika tidak ada. Metode ini memperoleh kunci registri dan langsung kembali tanpa menunggu pengiriman sinyal.
- `stream.next().await` mengembalikan `Maybe.Some(Result.Ok(signal))` saat sinyal diterima dan `Maybe.Some(Result.Err(error))` saat terjadi kegagalan polling. Aliran kosong segera mengembalikan `Maybe.None`. Aliran aktif akan melakukan polling lagi setelah tidur asinkron selama 20 ms ketika belum ada sinyal yang tertunda.
- `SignalStream` mengimplementasikan `AsyncIterator` dengan tipe item `Result<Signal, SignalStreamError>`.

Setiap langganan dimulai dari status pengiriman saat ini. Dua langganan yang tumpang tindih keduanya dapat mengamati pengiriman berikutnya, dan melakukan polling pada salah satunya membiarkan notifikasi milik langganan lainnya tetap tersedia. Mengulang sinyal dalam masukan hanya membuat satu langganan untuk sinyal tersebut. Beberapa pengiriman dapat bergabung menjadi satu notifikasi.

## Pendaftaran dan galat {#registration-and-errors}

Proses mempertahankan setiap pemantau (watch) kernel sepanjang masa hidupnya, termasuk setelah masing-masing aliran di-drop. Koordinasikan setiap perubahan langsung terhadap disposisi sinyal yang sama dengan pemilik tersebut. Jika pendaftaran suatu himpunan sinyal gagal di tengah jalan, pendaftaran yang sudah berhasil tetap dimiliki oleh proses.

`SignalStreamError.Uncatchable(signal)` mengidentifikasi `Signal.Kill` atau `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` menyimpan galat platform dari proses pendaftaran atau polling pemantau. `SignalStreamError.Poisoned` melaporkan kunci registri yang teracuni (poisoned). `SignalStreamError.SequenceExhausted(signal)` melaporkan habisnya urutan notifikasi untuk sinyal tersebut.

## Callback otomatis {#automatic-callbacks}

Di macOS dan Linux, `core.sys.signal.on_signal(signal, handler)` mendaftarkan
`fn()` sinkron tanpa tangkapan (capture). Pekerja runtime menerima notifikasi
sistem operasi dan memanggil callback saat ini. Proses dapat menerima beberapa
instans suatu sinyal sebelum pekerja berjalan. Callback dijalankan satu kali untuk
batch tersebut. Pendaftaran berikutnya menggantikan callback untuk pengiriman di masa mendatang.

`raise_signal` dapat kembali sebelum pekerja memanggil callback. Pemanggil yang
perlu mengamati penyelesaian dapat menunggu penghitung atomik atau sebuah
`core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) yang diperbarui
oleh handler.

`core.shell.signal.SignalGuard.install(signal, handler)` mengaitkan callback
dengan sebuah penjaga (guard). Melepaskan penjaga saat ini memulihkan disposisi sistem operasi
sebelumnya. Melepaskan penjaga yang lebih lama membiarkan penggantinya tetap aktif. Callback
yang menangkap data mengembalikan `SignalError.RequiresOwnedRegistration(signal)` dari
`on_signal`. Gunakan pendaftaran bercakupan (scoped registration) untuk mengendalikan di mana dan kapan
callback tersebut dijalankan.

## Pengiriman callback bercakupan {#scoped-callback-delivery}

Di macOS dan Linux, `core.sys.signal.SignalRegistration.install(signal, handler)`
memperoleh pemantau dan menyimpan `fn()` sinkron dalam pendaftaran `affine`.
Handler dapat menangkap data yang tetap valid selama pendaftaran berlangsung. Panggil
`dispatch_pending()` pada thread yang seharusnya menjalankan handler. Metode ini mengembalikan
`Result.Ok(true)` setelah satu callback dijalankan untuk batch sinyal tak kosong, atau
`Result.Ok(false)` ketika pemantau sedang sunyi.

`registration.replace(handler)` mengembalikan pendaftaran dengan callback barunya.
Callback baru menerima setiap notifikasi yang tertunda. `close()` (atau men-drop
pendaftaran) memulihkan disposisi sebelumnya. Pendaftaran bercakupan mencegah
pemantau lain serta operasi mentah `ignore_signal` dan `reset_signal` untuk
mengubah disposisinya.
Jika tidak ada pemantau aktif, `ignore_signal` memasang aksi pengabaian milik sistem operasi
dan `reset_signal` mengembalikan aksi bakunya. Keduanya menolak `Signal.Kill`
dan `Signal.Stop`.

Aplikasi Linux AArch64 native berdiri bebas (freestanding) yang memasang handler penangkap
data saat ini berhenti pada tahap penautan (link time). Jalur alokasi dan pengecualiannya
merujuk pada fungsi memori dan I/O serta API penyimpanan thread-local POSIX.
