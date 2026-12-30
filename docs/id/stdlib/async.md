---
sidebar_position: 1
title: async
description: "Future, tugas, kanal, aliran, pewaktu, nursery, select, dan paralel."
status: partial
status_detail: "Cakupan kesesuaian bervariasi menurut API dan backend. Beberapa program asinkron dikompilasi dan berjalan secara natif, tetapi ini tidak menetapkan paritas untuk setiap eksekutor, tenggat waktu, pembatalan, atau jalur pembersihan. Urutan LocalExecutor yang dijelaskan halaman ini mengalami panic segera setelah memiliki tugas untuk dijalankan, dan block_on juga gagal; spawn disertai menunggu handle-nya berfungsi — lihat bagian LocalExecutor."
locale: "id"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/id/docs/stdlib/async"
---

# `core.async` — Eksekusi asinkron {#core-async-asynchronous-execution}

**Pemeriksaan backend:** pemeriksaan HTTP interpreter mencakup respons
biner, tenggat waktu header, pembatalan sebelum membaca, serta tenggat
waktu keseluruhan untuk header yang datang secara lambat. Jalur HTTP lengkap
yang sama belum memiliki validasi AOT natif. Pemeriksaan natif mencakup
keberhasilan handler eager, galat bertipe, dan panic yang tertangkap;
pemeriksaan tersebut tidak menetapkan kebenaran pembatalan umum maupun
pembersihan sumber daya. Lihat
[evaluasi asinkron eager](/id/docs/language/async-concurrency#async-functions)
dan [masa hidup guard](/id/docs/language/async-concurrency#mutex-rwlock).

Perangkat asinkron lengkap di **Ring 3 (`runtime`)**: protokol `Future`,
eksekutor, kanal, aliran asinkron, pewaktu dan interval, konkurensi
terstruktur (`nursery`), balapan (`select`), protokol I/O asinkron,
batas panic, diagnostik, pemutus sirkuit, kebijakan percobaan ulang, dan
pembantu paralel.

## Memilih primitif asinkron {#choosing-an-async-primitive}

Mulailah dengan primitif tingkat tinggi yang sesuai dengan pola koordinasi Anda; turunlah ke `Poll<T>` dan `Waker` di bawah ini hanya saat mengimplementasikan future atau aliran kustom.

| Kebutuhan | Gunakan | Modul |
|---|---|---|
| Operasi asinkron tunggal | `async fn` + `.await` | Bawaan bahasa + `core.async.future` |
| Tugas anak konkuren yang terikat pada suatu cakupan | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Tugas latar belakang terlepas | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Pengiriman pesan titik-ke-titik (MPSC / terbatas) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Kejadian fan-out satu-ke-banyak | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Membalapkan beberapa cabang asinkron | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Urutan nilai asinkron | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Membatasi operasi konkuren | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Tidur, batas waktu, atau detak berkala | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Mengisolasi panic di dalam future eksplisit | `panic_safe(future)` | `core.async.panic_fence` |

## Mulai cepat {#quick-start}

Tulis `async fn` dan `.await` secara langsung, atau susun mesin status `Poll<T>` bertipe saat mengimplementasikan future kustom:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Status modul {#module-status}

Setiap modul `core.async.*` membawa status kesesuaian eksplisit yang
menjelaskan cakupan terukur dan ruang lingkup backend dari setiap permukaan API.
Status tersebut merupakan tabel kebenaran atas permukaan API modul sebagaimana
diuji oleh `core-tests/async/<module>/` di bawah `verum test --interp`
(interpreter VBC Tingkat 0) dan `verum test --aot` (LLVM AOT Tingkat 1,
`--test-threads 1`).

| Status | Arti |
|---|---|
| **complete** | Semua yang disyaratkan **stable**, ditambah ambang cakupan yang ditetapkan inventaris kesesuaian untuk nilai tertingginya: hukum aljabar yang dikunci oleh pengujian properti, integrasi lintas-stdlib yang terverifikasi, serta temuan audit modul yang telah diselesaikan atau dirutekan. Penyelesaian juga mensyaratkan pemeriksaan ujung-ke-ujung pada interpreter maupun backend AOT natif; **stable** saja tidak menyiratkan hal ini. |
| **stable** | Rangkaian yang tercakup lulus di bawah interpreter. Cakupan natif harus dinyatakan secara terpisah; status ini tidak menetapkan paritas backend. Lihat [konvensi status bersama](./status-convention.md#status-keywords). |
| **partial** | Hanya sebagian dari API yang memiliki cakupan terukur. Konsultasikan keterbatasan khusus backend sebelum menggunakannya; pengujian yang lulus atau tidak diabaikan saja bukanlah jaminan keamanan produksi. |
| **regression-only** | Modul terhambat oleh cacat stdlib hulu atau tingkat bahasa. Pengujian API publik tidak lulus; hanya regresi bertanda `@ignore` yang mengunci bentuk kegagalan yang diketahui. Hindari di produksi. |
| **undocumented** | Dokumentasi dalam referensi ini bersifat otoritatif, tetapi modul tidak dirutekan melalui rangkaian kesesuaian `core-tests/`; konsultasikan deklarasi sumber untuk detail runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun pada baris ini yang merupakan hasil pengukuran. Berbeda dari **undocumented**: modul MEMANG dirutekan ke dalam `core-tests/`, tetapi tidak ada hasil yang tercatat di inventaris kesesuaian. |

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — rangkaian unit, properti, integrasi, dan regresi-sebagai-pagar-pengaman mencakup aljabar dua status. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` membandingkan alamat data dan kedua callback wake. Sebuah salinan (clone) bernilai setara dengan sumbernya. Dua nilai `noop_waker()` yang dibangun secara terpisah dapat bernilai tidak setara di dalam interpreter. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — konstruksi, varian SelectResult, dan interoperabilitas Maybe. Future yang menggerakkan diri sendiri dapat mengembalikan nilai milik sendiri atau referensi yang dipertahankan bagi pemanggil. `join` dan `select` generik memiliki batasan kepemilikan tambahan. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — varian `BackoffStrategy`, cakupan match, dan generator tunda ber-jitter `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) yang didukung oleh `random_u64` lulus di bawah `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — identitas tugas dan aljabar join-error memiliki cakupan terfokus; eksekusi penjadwal lengkap tetap terbatas oleh integrasi runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — varian siklus hidup `TaskLifecycleState`, partisi, klasifikasi status terminal, dan histogram `List`. Modul tipe data murni — tanpa ketergantungan runtime. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — pengamat yang tertunda dapat mengganti waker-nya atau membatalkan pendaftaran saat di-drop. Pembatalan membangunkan pengamat terdaftar dan memublikasikan alasannya sebelum memanggil callback. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — aljabar varian `TrySendError` dan `TryRecvError`, pemulihan muatan, dan klasifikasi sinyal coba ulang. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy`, dan interoperabilitas `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError`, dan pencatatan hasil balapan. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — kebijakan `NurseryErrorBehavior` dan pengurutan prioritas/tingkat keparahan. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, pengurutan `Priority`, dan klasifikasi restart. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — siklus hidup pemutus sirkuit `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) dan klasifikasi percobaan. |
| `executor.vr`      | **partial** (permukaan konfigurasi) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — permukaan konfigurasi lulus di bawah `--interp`: konstruksi `RuntimeBuilder`, setter dan rantai builder penuhnya, preset `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) dan permukaan setter-nya, kontainer massal dari builder, serta hukum aljabar yang dipatuhi preset. Round-trip `block_on(future)` langsung belum memiliki paritas runtime natif. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup hukum `size_hint` pada batas empty / once / repeat, kelekatan kelelahan loop poll, terminasi yang digerakkan generator melalui `stream_from_fn`, pengurasan `List` melalui penggerak poll manual, dan pengklonaan elemen generik. Cakupan adaptor berantai (`map` / `filter` / `take` satu di atas yang lain) tetap parsial di balik dispatch `implement` berkendala. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — terikat runtime; memerlukan cakupan test-bed eksekutor |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — permukaan konstruksi untuk `Sleep`, `SleepUntil` dan `Delay`, partisi langsung-versus-tick-pertama dari `TimerInterval`, round-trip mesin status debounce dan throttle, penolakan instant non-monotonik, reset-lalu-acquire di berbagai interval representatif, dan kesetaraan `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — kompensasi hanyutan (drift) pemblokiran `Interval.tick()`, konstruktor `AsyncInterval`, `reset()`, dan pembatasan (clamp) periode negatif; polling aliran `AsyncInterval` langsung memerlukan eksekutor aktif. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, dan polling `WriteFuture<W>` milik sendiri di seluruh status tertunda, kemajuan parsial, `WriteZero`, dan galat I/O. |
| `parallel.vr` | **partial** (interpreter) | Pembantu koleksi memproses elemen secara berurutan. Interpreter mendukung tangkapan (capture) milik sendiri dan menolak tangkapan stack yang dapat diubah (mutable) di dalam visitor. [Pengujian koleksi](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpreter) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — bungkus future eksplisit dengan `panic_safe(future)`. Poll yang tertunda dapat dicoba ulang. Poll yang siap mengembalikan `Result.Ok(value)`, dan panic selama poll dalam mengembalikan `Result.Err(info)` beserta pesan dan lokasi opsionalnya. Kedua hasil menyelesaikan fence tersebut. Melakukan poll lagi terhadapnya akan menyebabkan panic. Fence mempertahankan future dalamnya hingga fence di-drop, sehingga nilai siap dapat meminjamnya. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — pengambilan dalam antrean, pembatalan, pengembalian izin, dan penutupan. |
| `async_iterator.vr`| **complete** (permukaan protokol) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah interpreter. Mencakup pemasangan `AsyncIterator` dan `IntoAsyncIterator`, generik berbatas protokol (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), selimut konversi diri `IntoAsyncIterator`, proyeksi tipe terasosiasi `B.IntoAsyncIter` pada batas fungsi, dan tanda tangan round-trip `List<A: AsyncIterator>`. Impl selimut `Stream`→`AsyncIterator` tidak disediakan; setiap tipe berbentuk `Stream` membawa impl `AsyncIterator` langsungnya sendiri di modul pemiliknya. |
| `intrinsics.vr`    | **partial**  | [Pengujian polling](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) mencakup muatan siap, future yang tertunda, dan notifikasi wake yang diberikan pemanggil. Operasi spawn dan sleep memerlukan eksekutor yang terkonfigurasi. |

### Cakupan backend {#backend-coverage}

Program asinkron eager dasar dapat dikompilasi menjadi biner natif:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` menghasilkan biner natif yang keluaran tercatatnya adalah `async=42`.
Kontrol ini menetapkan eksekusi asinkron eager dasar, bukan kebenaran penuh
eksekutor atau pembersihan sumber daya.

Izin semafor yang diperoleh menggunakan satu slot. Pelepasan eksplisit dan
keluarnya cakupan sama-sama mengembalikan slot tersebut satu kali. Penunggu
memperolehnya sesuai urutan antrean. Jika penunggu yang telah diberi notifikasi
di-drop sebelum mengambil izin, penunggu aktif berikutnya akan dibangunkan.
Menutup semafor membangunkan pengambil yang tertunda dengan `SemaphoreError.Closed`.

## `Poll<T>` — aljabar dua status {#poll-the-two-state-algebra}

> **Status: partial.**
> Dicakup oleh rangkaian unit, properti, integrasi, dan regresi-sebagai-pagar-pengaman
> di bawah interpreter (`--interp`) dan AOT (`--aot --test-threads 1`).
> Mencakup hukum berbentuk `Functor` (identitas, komposisi, `Pending` sebagai
> elemen penyerap), round-trip isomorfisme `Maybe`, serta protokol `Eq` /
> `Clone` / `Default` pada domain muatan `Int` representatif.
> Rangkaian kesesuaian:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Aljabar status poll fundamental. Setiap permukaan asinkron dalam stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, pemeriksaan
pembatalan, …) mengembalikan `Poll<T>` sebagai sinyal penyelesaian jalur panasnya.

```verum
public type Poll<T> is
    | Ready(T)      // computation completed with value
    | Pending;      // incomplete — the caller must re-poll
```

### Predikat {#predicates}

```verum
p.is_ready() -> Bool         // O(1), inlined
p.is_pending() -> Bool       // O(1), inlined; is_ready ⊕ is_pending = true ∀ p
```

### Pemetaan funktorial {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` adalah elemen penyerap: `Pending.map(f) == Pending` untuk sembarang
`f`; closure tidak pernah dipanggil. `Ready(t).map(f)` mewujudkan
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Ekstraksi {#extraction}

```verum
p.unwrap(self)            -> T                  // panics if Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` adalah jembatan kanonik menuju `Maybe<T>`: `Ready(t) ↔ Some(t)`
dan `Pending ↔ None`. Arah sebaliknya adalah impl `From<Maybe<T>>`
di bawah; keduanya bersama-sama membentuk isomorfisme struktural antara
`Poll<T>` dan `Maybe<T>` pada permukaan yang dapat diamati.

### Konversi {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Mengonstruksi `Poll.Ready`.** Hanya `From<Maybe<T>> for Poll<T>` yang disediakan
> sehingga konversi dari `Maybe<U>` tidak pernah tumpang tindih dengan implementasi
> selimut `From<T>` generik. Tulis `Poll.Ready(value)` secara langsung untuk membungkus nilai konkret;
> cara ini eksplisit, tidak ambigu, dan langsung diturunkan ke konstruktor varian.

### `Poll<Result<T, E>>` — komposisi hasil asinkron {#poll-async-result-composition}

`map_ok` / `map_err` berada pada bentuk `Poll<Result<T, E>>` sehingga fungsi
asinkron yang `Output`-nya berupa `Result<T, E>` dapat dikomposisikan tanpa
destrukturisasi perantara.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // shorthand for Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // shorthand for Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` tetap menjadi elemen penyerap pada kedua lengan:
`Pending.map_ok(f) == Pending` dan `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (tanpa pembungkusan ulang); simetris
untuk `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implementasi protokol {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // structural on Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Hukum aljabar {#algebraic-laws}

Semuanya dikunci oleh `core-tests/async/poll/property_test.vr`:

| Hukum | Pernyataan |
|---|---|
| **Identitas funktor** | `p.map(\|x\| x) == p` |
| **Komposisi funktor** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending menyerap map** | `Pending.map(f) == Pending` |
| **Round-trip Maybe** | `Poll.from(p.ready()) == p` |
| **Pelestarian lengan Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; simetris untuk `map_err` |
| **Eq refleksif / simetris / transitif** | hukum kesetaraan standar pada pembawa dua varian |
| **Invariansi Default** | `Poll.default() = Pending` untuk setiap tipe muatan |

### Pencocokan pola {#pattern-matching}

`Poll<T>` bersifat menyeluruh pada dua lengan; sarangkan dengan `Maybe` atau `Result` untuk
pola komposit yang umum:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protokol `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` memanggil callback-nya satu kali, ketika future masukan menghasilkan `Ready`.
Misalnya, andaikan `reading` menghasilkan `Pending` dua kali, lalu `Ready(41)`.
Jika `adjust` menambahkan `32` ke sebuah integer, `reading.map(adjust).await` mengembalikan `73`.

`FutureExt.block()` mengonsumsi future dan melakukan poll terhadapnya dengan waker tanpa operasi (no-op). Setelah
`Pending`, metode ini melepaskan thread saat ini (yield) dan melakukan poll lagi. Gunakan metode ini untuk future yang
membuat kemajuan pada poll berikutnya. Gunakan runtime asinkron untuk future yang memerlukan
kejadian I/O, pewaktu, atau kanal untuk membangunkannya.

Sebuah future dapat mengembalikan referensi yang diberikan oleh pemanggilnya. Misalnya, sebuah future
yang menyimpan `source: &Int` dapat mengembalikan `Pending` sambil memperbarui field `Bool`,
lalu mengembalikan `Poll.Ready(self.source)`. Pemanggil harus menjaga integer aslinya
tetap hidup selama menggunakan hasilnya. Referensi ke field milik future yang dikonsumsi
atau ke konteks polling sementara tidak dapat lolos dari `block()`.

Ketika future konkret mengembalikan referensi yang diberikan oleh pemanggilnya, `.await`
mempertahankan masa hidup referensi tersebut melalui `Pending` dan `Ready`. Jika
`poll` mengembalikan `&self.value`, simpan future tersebut dalam pengikatan lokal. Gunakan
referensi tersebut sebelum melakukan poll atau mengubah future lagi.

Di dalam interpreter, menunggu (`.await`) future sementara akan men-drop-nya satu kali ketika polling
mengembalikan `Ready` atau melempar pengecualian. Pemanggil menerima nilai asli yang dilempar.
Menunggu future bernama mempertahankannya tetap hidup hingga pemiliknya men-drop-nya.

Menunggu parameter bertipe `F: Future` memanggil metode `poll` pilihannya.
Fungsi asinkron generik dapat meneruskan future tersebut dan mengembalikan `F.Output`.
Untuk hasil yang meminjam nilai pemanggil, jaga agar nilai tersebut tetap hidup hingga
penggunaan terakhir hasilnya. Pada kode natif, mendereferensikan referensi yang ditangkap oleh
lengan `select` dapat mengembalikan alamatnya.

Fungsi generik dapat memublikasikan future mana yang ditunggunya. Misalnya,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` dapat
diimpor dan dipanggil dengan future yang mengembalikan referensi yang diberikan oleh
pemanggil. Pemanggil memerlukan bukti bahwa `poll` yang dipilih mengembalikan
referensi tersebut. Hasil yang menunjuk ke dalam future yang dikonsumsi atau konteks
polling sementaranya menerima `E312`. Fungsi yang hanya mengembalikan nilai
cadangan terpisah dapat menerima future yang sama tanpa melakukan poll terhadapnya.

Implementasi yang diimpor dan arsipnya hanya menyediakan deklarasi
`poll` dapat menghasilkan `E312` untuk hasil referensi, termasuk yang dikembalikan oleh
`Poll.Ready(self.source)`. Pemeriksa memerlukan asal-usul referensi tersebut.

### Pabrik {#factories}

```verum
ready(value) -> ReadyFuture<T>             // immediately completes
pending<T>() -> PendingFuture<T>         // never completes
lazy(|| compute()) -> Lazy<F, T>           // deferred closure
```

### Kombinator (juga tersedia pada `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // for children returning Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // fail-fast on Err
select(fut1, fut2)             -> Select2                 // first to complete wins
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // winner; loser cancelled
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` melakukan poll terhadap future dalam urutan masukan hingga ada satu yang
siap. Nilai `value` dan `index` berbasis nol mengidentifikasi pemenangnya. Daftar
`remaining` mentransfer future lainnya ke pemanggil dalam urutan aslinya.
Masukan kosong mengembalikan `SelectError.EmptyInput`.

`core.async.select.try_first` menunggu setiap future dalam urutan masukan hingga ada satu yang
berhasil. Metode ini mengembalikan nilai tersebut dan melepaskan future yang belum di-poll. Jika setiap
future gagal, metode ini mengembalikan `TryFirstError.LastError` dengan galat terakhir. Masukan
kosong mengembalikan `TryFirstError.EmptyInput`.

`try_join_all(futures).await` melakukan poll terhadap anak-anak dalam urutan masukan. Ketika sebuah anak
mengembalikan galat, panggilan tersebut langsung mengembalikan galat itu dan melepaskan anak-anak
lainnya. Jika berhasil, nilai-nilainya muncul dalam urutan masukan bahkan ketika anak yang lebih akhir
selesai terlebih dahulu. Masukan kosong berhasil dengan daftar kosong.

`join(left, right).await` mempertahankan urutan kedua masukan. Jika setiap anak
mengembalikan referensi yang diberikan oleh pemanggil, pasangan tersebut menyimpan kedua referensi itu.
Kedua referensi tetap menunjuk ke integer aslinya. Misalnya, mendereferensikan
hasil untuk masukan yang merujuk ke `41` dan `32` menghasilkan jumlah `73`.

Poll yang tertunda mempertahankan kedua anak tetap hidup. Ketika keduanya selesai pada poll berikutnya,
`join` mengembalikan keluarannya dan melepaskan setiap anak satu kali. Dengan `select`, jika
anak kiri tertunda dan anak kanan mengembalikan `73`, hasilnya adalah
`SelectResult.Right(73)`. Kedua anak telah dilepaskan ketika poll ini kembali.

`core.async.future.select(left, right).await` melakukan poll pada anak kiri terlebih dahulu.
Jika keduanya siap, metode ini mengembalikan `SelectResult.Left` dan men-drop anak kanan.
Anak yang menang dapat mengembalikan referensi ke nilai milik pemanggil. Setiap anak
harus menjaga referensi ke field-nya sendiri dan ke konteks polling tetap berada di dalam
poll-nya. Jika pemeriksa tidak dapat memastikan masa hidup tersebut, panggilan menerima `E312`.

---

## Tugas {#tasks}

API tugas dideklarasikan di
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Peroleh `TaskId` dari `Task.id()`, `JoinHandle.id()`, atau `TaskId.new()` (field
`public id: Int`-nya dapat dibaca secara langsung atau melalui `as_int()`), dan
bandingkan atau hash pengidentifikasi melalui `PartialEq`, `Eq`, `Hash`, dan `Debug`.
`JoinError` mengimplementasikan `PartialEq`, `Eq`, `Debug`, dan `Display`; kasusnya
adalah `Cancelled` dan `Panicked`.

| Operasi | Hasil / perilaku |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` untuk future yang diberikan |
| `spawn_blocking(f)` | `JoinHandle<T>` untuk fungsi pemblokir yang mengembalikan `T` |
| `spawn_detached(future)` | Memulai tugas tanpa join handle |
| `yield_now()` | `YieldNow`, sebuah future penjadwalan kooperatif |
| `h.cancel()` | Meminta pembatalan `JoinHandle` |
| `h.detach()` | Melepas handle sehingga tugas terus berjalan secara independen |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` melalui implementasi `Future` milik handle |

Callback pemblokir dapat mentransfer nilai milik sendiri ke worker-nya. Berikan fungsi
sinkron bernama, atau berikan closure `move` langsung ke `spawn_blocking`.
Nilai yang ditangkap beserta hasilnya harus mengimplementasikan `Send`. Misalnya, jika
`input` memiliki rekaman `Send` dengan `n` sama dengan `74`, maka
`spawn_blocking(move || { input.n + 3 })` menghasilkan handle yang selesai
dengan `Result.Ok(77)`. Menangkap referensi ke variabel lokal pemanggil
akan gagal pada pemeriksaan transfer.

Implementasi `Future`-nya menambahkan hasil join: untuk tugas dengan `T` berupa
`Result<Value, WorkError>`, `Output`-nya adalah
`Result<Result<Value, WorkError>, JoinError>`. Galat aplikasi dan
galat join menempati lapisan yang berbeda; `Cancelled` dan `Panicked` tidak memiliki
muatan.

**Keterbatasan yang diketahui:** kata kunci `spawn` juga memiliki jalur task-handle
kompilator yang menghasilkan hasil badan tugas secara langsung. Metode rekaman pustaka
dan `Future.Output` tidak boleh diasumsikan berlaku untuk setiap handle kata kunci,
atau diperoleh dengan menambahkan anotasi. Lihat
[kontrak penyelesaian tugas](/id/docs/cookbook/async-basics#task-results-and-join-errors)
sebelum menyimpan handle dalam koleksi atau pembungkus generik.

### `JoinSet<T>` — koleksi tugas dinamis {#joinset-dynamic-task-collection}

Mount `JoinSet` secara eksplisit dari `core.async.task` (akar `core.async` tidak mengekspornya kembali):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` IS the future — `implement<T> Future for JoinSet<T>`
// with `Output = Result<T, JoinError>`. Awaiting it yields the FIRST
// task to finish and removes that task from the set, so the loop
// condition is emptiness. There is no `join_next`.
// Also exposes `len()`, `cancel_all()`, and `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // no payload
    }
}
```

---

## Kanal {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Setiap titik akhir bersifat affine. Memindahkan sender ke dalam rekaman memindahkan sender tersebut ke
rekaman itu. Panggil `tx.clone()` ketika dua pemilik perlu mengirim. Men-drop satu sender
membiarkan rekan-rekannya tetap terhubung. Setelah sender terakhir di-drop, receiver
dapat menguras pesan yang masih mengantre, lalu `try_recv()` melaporkan `TryRecvError.Disconnected`.
Men-drop receiver membuat `try_send(value)` mengembalikan nilai yang belum terkirim dalam
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // unbounded (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias in `core.async.channel`
bounded_channel<T>(cap)                                 // alias in `core.async.channel`

// Sync API
tx.send(value)  -> Result<(), SendError<T>>               // blocks (futex) if bounded full
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // with deadline

// Async API — awaitable with waker-based backpressure
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; completes on close

// Inspection
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receiver (also implements Future<Output = Maybe<T>> and AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // sync blocking
rx.recv_fut() -> RecvFut<T>                               // explicit async Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // batch-drain into buf in one lock
rx.recv_batch(max) -> List<T>                             // batch-drain returning List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implements Stream<Item = T> — works with `for await msg in rx { ... }`
// and all StreamExt combinators (map, filter, take, etc.).
```

### Tekanan balik asinkron {#async-backpressure}

Titik akhir pengirim dapat diklonakan. Titik akhir penerima memiliki satu pemilik
dan dapat dipindahkan. Kanal berkapasitas terbatas langsung menerima `send_async(value)`
ketika memiliki ruang. Pengiriman yang siap selesai tanpa mengklona waker-nya. Ketika
antrean penuh, polling mendaftarkan waker pengirim. Jika ruang terbuka atau
penerima menutup selama pendaftaran, pengirim menjadwalkan poll lain.
Menghapus pesan membangunkan pengirim yang menunggu untuk mencoba lagi. Men-drop pengiriman
yang tertunda menghapus pendaftarannya.

Setiap panggilan ke `rx.recv_fut()` membuat future dengan pendaftaran wake-nya sendiri.
Beberapa future penerima dapat menunggu pada titik akhir yang sama. Men-drop satu future membatalkan
penungguannya dan membiarkan pembaca lain tetap terdaftar. Melakukan poll ulang pada penerimaan yang tertunda
akan mengganti waker-nya. Pesan yang di-buffer dikirimkan satu kali, dan kanal yang telah ditutup
serta terkuras mengembalikan `Maybe.None`. Kedua jalur siap melewatkan pengklonaan waker.

Menutup penerima membangunkan pengiriman yang tertunda. Poll berikutnya mengembalikan
`Result.Err(SendError(value))` bersama nilai asli yang belum terkirim. Referensi
yang disimpan di dalam pesan mempertahankan masa hidup referennya. Pesan yang sudah
ada di dalam antrean tetap tersedia bagi penerima. Operasi sinkron
`send(value)` menunggu pada kondisi kapasitas yang sama menggunakan kata tunggu (wait word) OS.

### Integrasi pembatalan {#cancellation-integration}

Kedua varian asinkron menerima parameter `&CancellationToken` melalui
`*_cancellable` — saat token terpicu, future langsung selesai
dengan `Err(CancellationError)` atau `Err(CancellableSendError.Cancelled(..))`,
membatalkan pendaftaran waker-nya, dan mengembalikan kendali. Polanya:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // channel closed
        Err(_)      => return,   // shutdown fired
    },
    _ = idle_timeout.await => return,
}
```

### Sekali tembak — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Setiap titik akhir memiliki satu pemilik. `oneshot<T>()` menyinkronkan publikasi
(`OneshotSender.send`), penutupan drop pengirim (`Drop for OneshotSender<T>`),
polling penerima (`Future for OneshotReceiver<T>`), dan drop penerima
(`Drop for OneshotReceiver<T>`) di bawah satu kunci status tunggal, sehingga pemanggil
konkuren tidak dapat mengamati `RecvError` palsu saat pengirim sedang memublikasikan
dan nilai yang dikirim dikonsumsi paling banyak satu kali. Men-drop pengirim yang belum
mengirim akan membangunkan penerima yang menunggu dengan `Err(RecvError)`. Jika penerima
sudah di-drop, `send(value)` mengembalikan nilai yang belum terkirim di dalam `Err(value)`.
Men-drop `OneshotReceiver` langsung melepaskan baik waker yang tertunda maupun nilai
terkirim yang belum dikonsumsi, dan seluruh callback waker serta drop muatan atau waker
dieksekusi di luar guard mutex.

### Siaran (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Sender
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // returns listener count
tx.clone() -> BroadcastSender<T>                           // multi-producer
tx.subscribe() -> BroadcastReceiver<T>                     // new receiver starting now
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receiver — implements Future AND Stream
rx.recv() -> BroadcastRecv<T>                              // awaitable future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Kebijakan ketertinggalan — `LagPolicy` {#lag-policies-lagpolicy}

Penerima menerapkan kebijakan ketertinggalannya saat berikutnya melakukan poll atau memanggil `try_recv()` setelah ring menimpa pesan yang belum terbaca.

| Varian | Semantik |
|---|---|
| `LagTolerant` (default) | Mengembalikan `BroadcastRecvError.Lagged(n)`; maju ke pesan tertua yang tersedia. |
| `DropOldest` | Maju secara diam-diam; tidak pernah mengembalikan `Lagged`. Pengirim tidak pernah memblokir. |
| `DropSlowReceiver` | Menutup langganan tersebut dan mengurangi jumlah penerima aktif satu kali. Penerimaan berikutnya mengembalikan `Closed`. |

Setiap titik akhir bersifat affine. Menetapkannya ke pengikatan baru memindahkan handle tersebut.
Panggil `tx.clone()` untuk produsen kedua dan `tx.subscribe()` untuk penerima
dengan kursornya sendiri. Penerima baru dimulai pada posisi publikasi saat ini.

Setiap penerimaan mengambil salinan bertipe dari nilai yang dipublikasikan. Pembaca `Text`
memiliki teksnya sendiri, dan salinan `Shared<T>` mempertahankan alokasi yang sama. Untuk
menyebarkan akses ke objek affine, publikasikan handle `Shared<T>` ke objek tersebut. Membaca
nilai affine yang tidak dibungkus dari kanal siaran akan gagal pada pemeriksaan kepemilikan.

`BroadcastReceiver<T>` mengimplementasikan `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` langsung) sekaligus `Stream<Item = Result<T, BroadcastRecvError>>` (loop for-await
dan kombinator). Men-drop pengirim terakhir menutup kanal dan membangunkan penerima yang
tertunda. Setiap penerima dapat menguras nilai tersisanya sebelum mengamati
`Closed`. Waker berjalan setelah kanal melepaskan kunci publikasi dan pendaftarannya.

---

## Aliran (Stream) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
};
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` membuat future untuk item berikutnya. Setelah poll yang tertunda, men-drop future melepaskan peminjamannya terhadap aliran. Future baru dapat melanjutkan polling aliran yang sama.

### Pabrik {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // requires I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infinite (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // lightweight stream placeholder; for timed intervals use core.async.interval.interval(Duration)
```

`once_future(fut)` terus melakukan poll pada future yang sama setelah `Pending`. Pabrik ini menghasilkan satu item saat selesai. Poll berikutnya mengembalikan akhir aliran. Future yang diberikan tetap hidup hingga aliran di-drop.

`stream_repeat_n(item, n)` memanggil `clone()` untuk `n - 1` item pertama dan memindahkan nilai tersimpan keluar pada poll terakhir. Hitungan nonpositif menghasilkan aliran kosong dengan petunjuk ukuran tepat sebesar nol.

`stream_unfold(initial, step)` memanggil `step` dengan status saat ini dan melakukan poll pada
future yang dikembalikannya. `Maybe.Some((item, next_state))` menghasilkan item dan menyimpan
status berikutnya. Setiap kursor mempertahankan langkahnya sendiri melintasi `Pending`.
Men-drop kursor juga men-drop langkahnya yang tertunda. Setelah sebuah langkah mengembalikan `Maybe.None`,
poll berikutnya melaporkan kelelahan tanpa memanggil pabrik lagi.

### Adaptor (mengembalikan aliran baru) {#adapters-return-new-streams}

`first.chain(second)` menerima dua tipe aliran dengan tipe item yang sama. Ketika
aliran pertama mengembalikan `Pending`, aliran kedua tetap diam. Men-drop adaptor
pada titik tersebut melepaskan kedua kursor. Setelah aliran pertama melaporkan kelelahan,
adaptor men-drop-nya dan melakukan poll pada aliran kedua dalam panggilan yang sama.

Aliran yang dapat diintip (peekable) menyimpan item yang siap hingga `poll_next` mentransfernya ke pemanggil.
Panggilan berulang ke `peek` meminjam item yang sama. Men-drop kursor melepaskan
item yang di-buffer. Kursor juga men-cache akhir aliran. Setelah `Pending`, `peek`
berikutnya melakukan poll ulang pada sumbernya.

`then(make)` melakukan poll pada satu future hasil pemetaan dalam satu waktu. Jika future tersebut mengembalikan `Pending`,
poll berikutnya melanjutkannya sebelum meminta item sumber lain. Men-drop adaptor melepaskan future-nya yang tertunda.

Sumber yang tertunda membiarkan hitungan lewati tidak berubah. Pada masukan `3`, `5`, `7`, `9`,
`skip(2)` menghasilkan `7` dan `9`. Predikat `skip_while` yang menguji apakah suatu item
bernilai di bawah `6` memeriksa `3`, `5`, dan `7`. Predikat itu menghasilkan `7` dan `9` lalu selesai setelah
tiga panggilan predikat.

`intersperse(separator)` menghasilkan salinan pemisah di antara item-item yang
berdekatan. Untuk sumber yang menghasilkan `2`, berhenti sejenak, lalu menghasilkan `3` dan `5`, menggunakan
`0` sebagai pemisah menghasilkan `2, 0, 3, 0, 5`. Setelah menghasilkan pemisah,
adaptor menahan item berikutnya hingga pemanggil melakukan poll lagi atau men-drop kursor.

`fuse()` men-drop sumbernya pada akhir aliran pertama. Poll berikutnya langsung mengembalikan
`Poll.Ready(Maybe.None)`. Men-drop kursor saat sumbernya
tertunda juga melepaskan sumber tersebut.

`filter`, `take_while`, `find`, `any`, dan `all` meneruskan setiap item yang tersedia ke predikat melalui referensi bersama. Sumber yang tertunda membiarkan predikat tidak tersentuh. Pada aliran `41`, `6`, dan `8`, predikat bilangan genap membuat `filter` menghasilkan `6` dan `8` secara berurutan. Dengan masukan yang sama, `find` mengembalikan `6` setelah memeriksa dua item. `take_while` berhenti pada `41`, dan poll berikutnya membiarkan predikat tidak tersentuh.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` memanggil `into_stream()` satu kali untuk setiap item luar. Adaptor ini mempertahankan kursor dalam melintasi `Pending` dan melakukan poll hingga selesai sebelum memajukan aliran luar. Men-drop adaptor juga men-drop kursor dalamnya yang aktif. `flat_map(f)` menerapkan `f` pada setiap item luar, mengonversi hasilnya menjadi aliran, dan mempertahankan kursor tersebut melintasi `Pending`.

`inspect` mengamati setiap item yang siap lalu menghasilkannya tanpa perubahan. Dengan masukan `2`, `3`, dan `5`, callback `scan` yang dimulai pada `10`, menambahkan setiap item, dan mengembalikan `Maybe.Some(total)` menghasilkan `12`, `15`, dan `20`. Poll sumber yang tertunda membiarkan kedua callback diam.

`buffered(capacity)` membaca ke depan hingga `capacity` item dan menghasilkannya sesuai
urutan sumber. Kapasitas harus positif. Jika sumber mengembalikan `Pending`,
adaptor masih dapat menghasilkan item yang di-buffer. Adaptor ini menguras buffer sebelum
melaporkan akhir aliran.

`StreamExt` tidak memiliki metode `buffer_unordered` maupun `timeout_each`. Untuk tenggat waktu
per item, bungkus setiap future dengan `timeout`.

### Konsumen (terminal) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` mengembalikan future `StreamNext<Self>` yang `Output`-nya
adalah `Maybe<Self.Item>` (tidak ada metode `try_next` pada `StreamExt`; untuk
aliran yang dapat gagal, cocokkan `Result<T, E>` yang dikembalikan di dalam `Maybe.Some`).

`for_each_concurrent(limit, f)` mengembalikan future yang memanggil `f` untuk setiap item
dan melakukan poll pada future hasilnya. Masing-masing harus mengembalikan `()`. Gunakan `Maybe.Some(n)`
dengan `n` positif untuk membatasi jumlah future yang belum selesai. `Maybe.None`
membiarkan jumlah tersebut tidak terbatas.

Jika sumber mengembalikan `Pending`, konsumen tetap tertunda bahkan ketika tidak ada
future anak yang berjalan. Konsumen selesai setelah sumber berakhir dan semua
anak selesai. Dengan beberapa callback, kompilator dapat menolak panggilan berulang
ke `StreamForEachConcurrent.poll` dengan `E312`. Logika polling berada di
`core/async/stream.vr`.

### Contoh {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Generator {#generators}

Konstruktor di `core.async.generator` menghasilkan item sesuai permintaan. Semua
tipe generator sinkron (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>`, dan
`SuccessorGenerator<T, F>`) mengimplementasikan baik `Iterator` maupun `IntoIterator`,
sehingga dapat dijalankan langsung dalam perulangan `for`. Callback
sinkron yang diteruskan ke `Generator.from_fn` atau `generator_from_fn` menghasilkan setiap
`Maybe.Some(item)`. `Maybe.None` pertama melepaskan callback beserta tangkapannya.
`AsyncGenerator.from_fn` menerima callback poll dengan tanda tangan
`fn(&mut Context) -> Poll<Maybe<T>>`. Callback ini menerima konteks pemanggil pada setiap
poll. `Pending` mempertahankan callback tetap hidup, dan `Ready(None)` mengakhiri aliran.
`close()` melepaskan callback aktif lebih awal. Poll berikutnya melaporkan kelelahan.

| Konstruktor | Urutan |
| --- | --- |
| `generator_range(start, end)` | Integer dari `start` hingga `end` eksklusif. Rentang kosong atau menurun tidak menghasilkan item. |
| `generator_repeat(value)` | Salinan dari benih hingga `close()` melepaskannya. |
| `generator_successors(first, step)` | Benih, lalu hasil berturut-turut dari `step`. Item mengimplementasikan `Copy` dan callback menerimanya berdasarkan nilai. |
| `generator_unfold(initial, step)` | Setiap panggilan mengambil kepemilikan status dan mengembalikan `(item, next_state)`. Ini menerima status affine. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` mengembalikan 15. Loop `for` dapat menggerakkan iterator yang membawa
callback melalui beberapa item. Dua ekspresi `next()` terpisah pada variabel lokal
yang membawa callback yang sama dapat ditolak selama pemeriksaan masa hidup, bahkan untuk
fungsi bernama tanpa tangkapan.

Dengan generator rentang, merangkai `filter` dan `map` dapat gagal selama pencarian
metode. Mengumpulkan adaptor `take` ke dalam daftar dapat gagal di dalam interpreter
ketika menyelesaikan `FromIterator`.

### Sintaksis fungsi generator {#generator-function-syntax}

Fungsi generator yang dideklarasikan dengan `fn*` menggunakan frame bahasa yang ditangguhkan.
Interpreter bytecode dapat menolak resume pertama dari fungsi seperti
`fn* numbers(seed: Int) -> Int { yield seed; }` dengan
`incompatible owned parameter calling conventions`. Konstruktor callback
di atas berjalan melalui metode iterator dan aliran biasa. [Sintaksis dan
contoh generator](/id/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — generator sinkron; mengembalikan `Iterator<Item=T>`.
- `async fn* name(...) -> T` — generator asinkron; mengembalikan `AsyncIterator<Item=T>` (sebuah `Stream<T>`).

Di dalam generator:

```verum
yield value;                // emit
// `return` (no value) ends the generator
```

Generator asinkron mendukung `.await`:

```verum
// `Http.get_streaming` and `body.next_chunk()` do not exist —
// `Response` holds its body as a `List<Byte>` field and a response is
// fully received by the time you hold it. The `.await` a generator can
// use is the request itself.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — konkurensi terstruktur {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // field name matches the surface syntax
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // single-task failure
    | Multiple(List<Heap<Error>>)            // WaitAll collected multiple failures
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Builder
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias for new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Scoped standard-library functions:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` meneruskan `Shared<Nursery>` ke callback. Panggil
`scope.get().try_spawn(future)` untuk mengirimkan anak ke runtime yang aktif.
Future dan keluarannya harus memenuhi `Send`. Panggilan yang berhasil mengembalikan
`TaskHandle<T>` untuk menunggu hasilnya atau meminta pembatalan dengan
`abort()`. Men-drop handle tersebut membiarkan nursery tetap bertanggung jawab atas anak itu.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Semua salinan handle mengamati status penerimaan yang sama. Setelah penyelesaian
cakupan normal, `try_spawn` mengembalikan `NurseryError.Closed`. Pembatalan
mengembalikan `NurseryError.Cancelled`. Mencapai batas konkurensi yang dikonfigurasi
mengembalikan `NurseryError.TaskLimitExceeded { limit, attempted }`. Metode praktis
`spawn` mengalami panic pada kegagalan tersebut.

### Tenggat waktu pada nursery leksikal {#a-deadline-on-a-lexical-nursery}

Di dalam interpreter, fungsi ini mengembalikan 504. Tugas yang sedang tidur diinterupsi pada titik suspensi berikutnya, dan nursery menunggunya sebelum kembali. Anggaran menggunakan milidetik bilangan bulat. Operasi pemblokiran dapat memperpanjang penungguan.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Jaminan {#guarantees}

- Fungsi bercakupan menunggu hingga setiap produsen yang diterima selesai, gagal, atau
  mengakui pembatalan. Men-drop `Nursery` yang dimiliki langsung akan meminta
  pembatalan untuk anak-anaknya yang tersisa.
- `spawned_count()` menghitung penerimaan. `pending_count()` dan
  `completed_count()` mencerminkan penghentian produsen secara independen dari konsumsi
  hasil.
- `CancelAll` meminta pembatalan saudara pada kegagalan pertama yang diamati.
  `WaitAll` mengumpulkan seluruh kegagalan. `FailFast` mempertahankan kegagalan pertama
  yang diamati, lalu membatalkan dan menguras anak-anak yang tersisa sebelum kembali.
- Batas waktu (timeout) mencatat jumlah yang tertunda dan selesai serta memulai pembatalan.
  Fungsi bercakupan kemudian menunggu produsen yang tersisa berhenti.
- Tugas yang di-spawn mewarisi tumpukan konteks.

---

## Pembatalan {#cancellation}

Pembatalan kooperatif diimplementasikan oleh `core.async.cancellation`.
Tugas yang dibatalkan tetap berjalan hingga mencapai *titik pembatalan* — sebuah
`.await` pada future yang sadar pembatalan, pemeriksaan `throw_if_cancelled`
eksplisit, atau keluarnya `CancelScope`.

### Tipe inti {#core-types}

```verum
// Source for a cancellation flag.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // static constructor; child source propagating from parent
  .token()     -> CancellationToken                  // observer handle (clone-cheap)
  .cancel()                                          // with default CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle for observing or cancelling the shared flag.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // sync callback; RAII-deregister
  .child_source() -> CancellationTokenSource          // propagation tree
  .combine(&[t1, t2, ...]) -> CancellationToken       // any-of aggregation (static fn)
  .with_timeout(Duration) -> CancellationToken        // auto-cancel (static fn)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinel; never fires
```

`CancellationTokenSource.token()` mengembalikan pengamat milik sendiri. Anda dapat mengembalikannya bersama sumbernya atau menyimpannya setelah sumber keluar dari cakupan. Token yang dikembalikan oleh `core.net.shutdown.GracefulShutdown.token()` (di [`core.net`](/id/docs/stdlib/net), bukan `core.async.cancellation`) juga berbagi flag tanpa meminjam pengontrolnya.

### Status bersama — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` adalah rekaman status atomik publik yang dibagikan melalui
`Shared<CancellationFlag>` di seluruh setiap `CancellationToken`,
`CancellationTokenSource`, dan `CancelScope` dalam satu grup pembatalan:

| Metode | Tanda tangan | Perilaku |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Membuat flag aktif (belum dibatalkan) dengan registri penunggu, callback, dan anak lemah yang kosong. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Pemeriksaan `Acquire` bebas-kunci terhadap kata status pembatalan. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Mengembalikan salinan alasan pembatalan pemenang, atau `Maybe.None` selama aktif. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Bertransisi satu kali dari aktif ke dibatalkan, menguras penunggu, callback sinkron, dan flag anak lemah di luar kuncinya, serta mengembalikan `true` hanya untuk pemanggil pemenang. |

`CancellationToken` mengimplementasikan `Clone`. Asli dan salinannya berbagi satu flag pembatalan, termasuk ketika token disalin di dalam `Maybe<CancellationToken>`. Memanggil `cancel()` pada salah satu handle tersebut membuat `is_cancelled()` bernilai true untuk semuanya. `CancellationToken.new()` terpisah memiliki flag-nya sendiri.

### Alasan terstruktur {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`,
serta mengekspos `message(&self) -> Maybe<&Text>` dan `is_timeout(&self) -> Bool`.
Anak dari induk yang dibatalkan melihat `ParentCancelled` — bukan alasan milik induknya
sendiri. Hal ini membuat ketertelusuran terstruktur menjadi eksplisit.

### Integrasi yang dapat ditunggu {#awaitable-integration}

`token.cancelled()` mengembalikan `CancelledFuture` yang selesai dengan `CancelReason`
milik token. Komposisikan dengan `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Poll tertunda berulang dengan waker yang setara mempertahankan satu pendaftaran. Ketika alamat data atau callback wake berubah, poll berikutnya mengganti waker sebelumnya. Membatalkan token membangunkan waker saat ini satu kali. Men-drop future yang tertunda menghapus pendaftarannya.

### Jembatan callback sinkron — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... do work ...
// Drop of `reg` deregisters BEFORE cancel fires. If cancel already
// happened, the callback fired synchronously inside `register()`.
```

### Pembatalan bercakupan — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... work ...
// Dropping `scope` cancels `token` (unless `scope.dismiss()` was called).
```

Varian cakupan:

```verum
CancelScope.new()                              // auto-cancel on drop
CancelScope.linked_to(&parent_token)           // child-source pattern
CancelScope.with_timeout(Duration)             // auto-cancel + timeout
scope.dismiss()                                // opt-out of drop-cancel
scope.cancel()                                 // explicit
```

### Aturan propagasi (normatif) {#propagation-rules-normative}

1. **Induk → anak**: `source.cancel()` berpropagasi ke setiap token yang tertaut
   melalui `child_source()` / `linked_to()`. Anak terpicu dengan
   `CancelReason.ParentCancelled`.
2. **Kombinasi**: token dari `CancellationToken.combine(&inputs)` terpicu ketika
   salah satu masukan terpicu.
3. **Idempoten**: panggilan berikutnya ke `cancel_with()` setelah pembatalan adalah
   tanpa operasi (no-op); alasan panggilan pertama yang menang.
4. **Callback dan waker terdaftar** dikuras di bawah kunci, lalu
   dipanggil tanpa kunci ditahan (tanpa re-entrancy).
5. **Pendaftaran / future yang di-drop** membatalkan pendaftarannya secara otomatis.

## Langganan sinyal asinkron — `core.signal` {#async-signal-subscription-core-signal}

Di Linux dan macOS, `ctrl_c()`, `terminate()`, dan `hup()` masing-masing menunggu SIGINT, SIGTERM, dan SIGHUP. Ketiganya mengembalikan `Result<(), SignalStreamError>`. Layanan yang menangani beberapa sinyal penghentian dapat menggunakan sinyal yang dikembalikan untuk memutuskan apakah akan memuat ulang atau keluar.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Untuk notifikasi berulang, `signal_stream(&signals)?` membuat `AsyncIterator` dari `Result<Signal, SignalStreamError>`. Setiap pelanggan dapat mengamati pengiriman secara independen, dan kedatangan sinyal yang sama dapat bergabung. Lihat [referensi langganan sinyal](./signal.md).

## Pewaktu {#timers}

Pewaktu asinkron monotonik berada di `core.async.timer`, sedangkan tipe
interval periodik berada di `core.async.interval` (serta `TimerInterval` di
`core.async.timer`).

### Sleep, delay, dan timeout (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Perhatikan bahwa **`delay` dan `timeout` menerima `duration` PERTAMA dan `future` KEDUA**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Struct status `Debounce` dan `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` dan `Throttle` adalah struct kendali laju berstatus (bukan fungsi
bebas yang membungkus satu future tunggal):

| Tipe | Konstruktor & metode | Semantik |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Setiap `trigger()` mendorong tenggat waktu ke depan sebesar `delay`; `settled().await` selesai setelah `delay` berlalu tanpa pemicu baru. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Mengizinkan paling banyak satu operasi per `interval`; pemanggilan pertama langsung berhasil, pemanggilan berikutnya menunggu hingga `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // runs immediately on first call
    limiter.acquire().await;   // waits until 100 ms after previous call
}
```

### Perbandingan tipe interval {#interval-types-comparison}

Empat tipe interval tersedia di `core.async` untuk model eksekusi yang berbeda —
pilih yang sesuai dengan apakah Anda menginginkan loop pemblokiran, `.tick().await`
asinkron, atau `Stream` yang dapat dikomposisikan:

| Tipe / Pabrik | Modul | Bentuk API | Perilaku |
|---|---|---|---|
| `Interval` | `core.async.interval` | Pemblokiran `tick(&mut self) -> Int` | Menidurkan **thread pemanggil** melalui `Time.sleep`; mengembalikan jumlah periode yang berlalu (`1` secara normal, `> 1` jika ada tick yang terlewat) dan mengejar ketinggalan tanpa hanyutan (drift). |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Aliran non-pemblokiran yang menghasilkan `()` setiap `period` (periode negatif dibatasi ke `0`); dapat dikomposisikan dengan kombinator `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Asinkron `tick(&mut self).await -> Instant` | Metode asinkron yang mengembalikan `Instant` monotonik terjadwal dari setiap tick menggunakan `sleep_until`. Konstruktor: `TimerInterval.new(period)` dan `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Placeholder aliran milidetik bilangan bulat ringan yang `poll_next`-nya saat ini langsung mengembalikan `Poll.Ready(Maybe.Some(()))`; pilih `core.async.interval.interval(Duration)` atau `TimerInterval` untuk penjadwalan waktu nyata. |

### Interval periodik (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Blocking thread ticker (returns elapsed tick count)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Async method ticker (returns scheduled Instant)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Stream-based ticker (composes with StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Tipe | Konstruktor & metode |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime dan eksekutor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` also aliases `SelectTimeoutError` as `TimeoutError`)
// ExecutionEnv lives in `core.runtime.env` (`core.runtime`), not `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // no deadline variant exists
```

Di dalam `AsyncRuntime` yang sedang berjalan, `.await` pada `Future` memberinya waker. Selama future tersebut tertunda, runtime melayani tugas-tugas yang mengantre dan pewaktu yang jatuh tempo. Sebuah tugas dapat langsung menunggu `JoinHandle` milik saudaranya setelah men-spawn-nya. Di luar runtime yang terdaftar, menunggu future mandiri terus melakukan poll terhadapnya setelah pelepasan kooperatif (yield).

### Pembantu global {#global-helpers}

```verum
block_on(future) -> Output                 // standalone polling loop with noop_context(); does not enter AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Eksekutor ber-thread tunggal untuk future `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` takes NO future and returns the
// number of tasks it drove. Spawn everything first, then drive.
// There is no `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Keterbatasan yang diketahui:** urutan di atas mengalami panic
segera setelah ada tugas yang dijalankan.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Setiap panggilan baik-baik saja jika berdiri sendiri — `new()`, `spawn_local` tunggal,
dan `run_until_complete` pada eksekutor kosong semuanya kembali normal. Panic tersebut
memerlukan tugas yang di-spawn yang benar-benar dijalankan, sehingga pemeriksaan yang berhenti sebelum
itu akan melaporkan API dalam keadaan sehat. `block_on` juga gagal, dengan cara berbeda:
`method 'poll' not found on receiver of runtime kind Int`.

**Menggerakkan future dengan `spawn` dan `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` mengembalikan handle dan menunggu handle tersebut menggerakkan tugas hingga
selesai — menunggu (`.await`) berfungsi dari `fn main` sinkron. Itulah titik
masuk yang didukung untuk menggerakkan tugas asinkron.

:::

---

## Konfigurasi spawn {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` mengirimkan future ke runtime yang aktif dan mengembalikan `JoinHandle` untuk keluarannya. Baik future maupun keluarannya harus mengimplementasikan `Send`. Penjadwalan menggunakan pengaturan default runtime yang aktif. Pengaturan prioritas, isolasi, pemulihan, restart, batas waktu, dan nama tidak memiliki efek penjadwalan melalui fungsi ini.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Percobaan ulang dan pemutus sirkuit {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` memanggil operasi sinkron yang mengembalikan `Result<T, Text>`. Setelah setiap kegagalan, fungsi ini menunggu selama tunda dasar dikalikan jumlah percobaan yang gagal. Fungsi ini mengembalikan hasil berhasil pertama atau galat terakhir. Anggaran percobaan kosong langsung mengembalikan galat.

`execute_with_retry_config(f, config)` menerapkan tunda mundur eksponensial. `RetryConfig.new` menerima jumlah total percobaan, tunda awal dalam milidetik, tunda maksimum dalam milidetik, dan faktor pertumbuhan bilangan bulat. Nilai maksimum berlaku untuk setiap tunda, termasuk yang pertama. Pengaturan default mengizinkan tiga percobaan, dengan tunda awal 100 ms, faktor dua, dan batas atas 5 detik.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Pemutus sirkuit {#circuit-breaker}

`CircuitBreakerConfig.new` menerima jumlah kegagalan beruntun yang membuka sirkuit, masa jeda (cooldown) dalam milidetik, dan jumlah maksimum panggilan uji coba selama pemulihan. Ketiga nilai harus nonnegatif. Ambang kegagalan nol membuka sirkuit pada kegagalan pertamanya. Batas uji coba nol mencegah sirkuit terbuka menerima panggilan pemulihan.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Setelah masa jeda, setiap pemeriksaan `is_call_allowed()` yang berhasil mencadangkan satu uji coba. Pemeriksaan berikutnya mengembalikan `false` setelah batas uji coba tercapai. Uji coba yang berhasil menutup sirkuit. Uji coba yang gagal memulai masa jeda lagi. Keberhasilan yang dilaporkan saat sirkuit sudah terbuka membiarkannya tetap terbuka.

---

## Pembantu paralel {#parallel-helpers}

Pembantu ini mengonsumsi daftar dalam urutan masukan. `parallel_map` mengembalikan satu nilai
per masukan, `parallel_filter_map` mempertahankan setiap muatan `Some`, dan
`parallel_for_each` memanggil visitor-nya satu kali per elemen. Mapper dapat mengembalikan
nilai milik sendiri atau referensi ke argumen eksternal yang hidup cukup lama.
Interpreter mendukung visitor yang menangkap `Shared<AtomicInt>` berdasarkan
nilai. Interpreter menolak visitor yang mengubah variabel stack yang ditangkap.

`parallel_reduce` melakukan pelipatan kiri (left fold) dan mengembalikan `Maybe.None` untuk
daftar kosong. Keempat pembantu ini memproses masukannya secara berurutan untuk setiap
jumlah worker, termasuk nol.

`parallel_scan_exclusive` (di-mount dari `core.async.parallel`) mengambil operasi asosiatif dan nilai awal.
Keluaran pertamanya adalah nilai awal dan setiap keluaran berikutnya
menyertakan masukan sebelumnya. Daftar kosong menghasilkan daftar kosong.
Panjang tak kosong harus merupakan pangkat dua. Panjang lainnya menyebabkan panic.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Intrinsik tingkat rendah (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // re-exported from core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` membaca slot konteks thread-lokal `0` (`SLOT_RUNTIME = 0`)
melalui `core.sys.common.ctx_get(0_u8)`, mengembalikan `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
ketika suatu `AsyncRuntime` aktif pada thread tersebut dan `Maybe.None` jika tidak.
`ExecutorHandle.in_async_context()` mengembalikan `ExecutorHandle.current().is_some()`.

`future_poll_sync` melakukan poll terhadap `Future` satu kali. Fungsi ini mengembalikan `Maybe.Some(output)` saat selesai dan `Maybe.None` saat masih tertunda. Future menerima waker dari `Context` milik pemanggil. Untuk loop poll manual, jaga agar waker tetap hidup dan buat konteks darinya untuk setiap poll. Keluaran yang dipinjam mengikuti masa hidup sumbernya. `yield_now()` mengembalikan future `IntrinsicsYieldNow` yang memanggil `cx.waker().wake_by_ref()` dan mengembalikan `Poll.Pending` pada poll pertamanya, lalu `Poll.Ready(())` pada poll berikutnya.

---

## `Waker` dan `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operasi | Tanda tangan / Perilaku |
|---|---|
| `noop_waker()` | `-> Waker` — membuat waker tanpa-operasi (*no-op*) |
| `noop_context()` | `-> Context` — membuat konteks poll yang didukung oleh waker tanpa-operasi |
| `Context.from_waker(waker: &Waker)` | `-> Context` — membungkus waker yang dipinjam untuk polling |
| `cx.waker()` | `-> &Waker` — meminjam waker dari `Context` |
| `waker.wake()` | mengonsumsi waker dan memasukkan tugas ke antrean |
| `waker.wake_by_ref()` | memasukkan tugas ke antrean tanpa mengonsumsi waker |
| `waker.will_wake(&other)` | `-> Bool` — melaporkan apakah dua waker menargetkan tugas yang sama |
| `waker.clone()` | `-> Waker` — menggandakan handle notifikasi |

Sebuah salinan (clone) memiliki handle notifikasinya sendiri dan dapat hidup lebih lama daripada waker asli
atau konteks poll. Adaptor yang mengimplementasikan callback mentah membangun waker
dengan `unsafe { Waker.from_raw(raw) }`. Pemanggil mentransfer satu handle yang hidup
dan menjamin bahwa setiap salinan mempertahankan data serta callback yang valid.
`wake_by_ref` mempertahankan handle tersebut. Baik `wake` maupun `drop` mengonsumsinya.

---

## Pewarisan konteks lintas `.await` dan `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` mempertahankan tumpukan konteks saat ini secara persis.
- `spawn` mengambil snapshot tumpukan konteks induk pada saat spawn.
- `nursery { spawn ... }` — tugas mewarisi konteks milik nursery.
- Kanal **tidak** mempropagasi konteks (kanal adalah pipa data murni).

Lihat **[Bahasa → sistem konteks](/id/docs/language/context-system)** untuk aturannya.

---

## `semaphore` — pembatas tugas kooperatif {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Gunakan `try_acquire()` untuk mencoba perolehan tanpa menunggu. Transfer
izin tersebut ke operasi yang memiliki slot, atau panggil `permit.release()` untuk
mengembalikannya lebih awal. `add_permits(n)` menambah kapasitas yang tersedia.
Menutup semafor menolak perolehan baru dan membangunkan penunggu yang tertunda.

Penerapan umum:

  - fan-out keluar yang dibatasi (N pengambilan HTTP konkuren)
  - peminjaman pool koneksi basis data
  - pembatasan laju tugas asinkron terikat-CPU (N inferensi paralel)
  - tekanan balik produsen/konsumen tanpa kanal

## `backoff` — kebijakan tunda percobaan ulang {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Empat strategi standar industri:

| Strategi | Rumus | Catatan |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | deterministik |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | default AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | buku putih AWS; terbaik untuk armada besar |
| `FibonacciFullJitter` | `base × F(n+1)` ber-jitter | peningkatan lebih landai |

Aritmetika bilangan bulat berpelindung luapan (overflow-guarded) dalam mikrodetik. Setelah
`base × 2^attempt` akan meluapkan UInt64, nilai mentahnya
mengalami saturasi pada `cap_us` — nilai `max_attempts` patologis
mendatar pada batas atas yang dikonfigurasi alih-alih melingkar (wrapping).

---

## Protokol I/O asinkron (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protokol I/O asinkron berbasis poll dan adaptor future sekali-pakai milik
sendiri (mengekspor ulang `IoResult`, `IoErrorKind`, dan `StreamError` dari
`core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adaptor / Pabrik | Tanda tangan | Perilaku |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; melakukan poll terhadap `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; mengulang melintasi penulisan parsial hingga seluruh byte tertulis, melaporkan `WriteZero` pada penulisan nol untuk masukan tak kosong dan `InvalidData` untuk jumlah byte di luar rentang. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; melakukan poll terhadap `writer.poll_flush(cx)`. |

Lihat [`core.io`](/id/docs/stdlib/io) untuk protokol `Read`/`Write`/`Seek`/`BufRead`
sinkron serta pembungkus berkas/aliran konkret.

---

## Batas panic asinkron (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` membungkus `Future` eksplisit sehingga panic yang muncul selama
`F.poll` ditangkap dan dikonversi menjadi `Result.Err(IntrinsicPanicInfo)` alih-alih
melepaskan (unwind) tugas eksekutor secara diam-diam:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Dapat dicoba ulang saat tertunda:** `Poll.Pending` mereset flag penyelesaian sehingga poll berikutnya menggerakkan future dalamnya secara normal.
- **Penyelesaian sekali pakai:** Baik `Poll.Ready(Result.Ok(value))` maupun panic yang tertangkap (`Poll.Ready(Result.Err(info))`) menyelesaikan fence tersebut; melakukan poll lagi akan memicu panic dengan `"PanicFence polled after completion"`.
- **Kepemilikan di tempat:** Fence mempertahankan `inner` tetap hidup hingga fence itu sendiri di-drop, memungkinkan nilai siap meminjam dari `inner` atau konteks pemanggil.
- **Batas `Future` eksplisit:** Teruskan nilai `Future` eksplisit; pemanggilan `async fn` eager biasa dieksekusi pada waktu pemanggilan dan memerlukan batas di sisi pemanggil. Cadangkan `panic_safe` untuk batas handler per-permintaan atau per-koneksi alih-alih membungkus seluruh infrastruktur eksekutor.

---

## Diagnostik runtime (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Snapshot introspeksi hanya-baca atas status tugas asinkron tanpa permukaan
mutasi dan tanpa pelolosan kelanjutan (pendamping bagi `core.mem.diagnostics`
dan `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Mengimplementasikan `Display` (huruf kecil `"pending"`..`"failed"`), `Debug`, `PartialEq`, dan `Eq`:

| Varian | Terminal? | Arti |
|---|---|---|
| `Pending` | Tidak | Di-spawn tetapi belum di-poll. |
| `Running` | Tidak | Sedang dieksekusi di atas eksekutor. |
| `Parked` | Tidak | Mengembalikan `Poll.Pending`; menunggu `Waker`. |
| `Completed` | Ya | Selesai secara normal dengan sebuah nilai. |
| `Cancelled` | Ya | Dibatalkan secara eksplisit sebelum menghasilkan nilai. |
| `Failed` | Ya | Mengalami panic selama eksekusi (pesan di `last_error`). |

### `TaskInfo` {#taskinfo}

Mengimplementasikan `Display` (ringkasan log satu baris) dan `Debug` (dump pasca-mortem multi-baris):

| Anggota | Tanda tangan / Tipe | Deskripsi |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Mengonstruksi snapshot tugas. |
| `id` | `fn id(&self) -> &TaskId` | Pengidentifikasi tugas yang stabil. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` untuk `Completed`, `Cancelled`, atau `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Blok konteks-panic berindentasi dua spasi termasuk `id`, `state`, `name`, `poll_count`, dan `last_error` opsional. |

---

## Lihat juga {#see-also}

- **[sync](/id/docs/stdlib/sync)** — atomik, mutex, condvar yang digunakan oleh kode asinkron.
- **[runtime](/id/docs/stdlib/runtime)** — `ExecutionEnv`, pengawasan.
- **[time](/id/docs/stdlib/time)** — `Duration`, `Instant`, intrinsik waktu.
- **[Bahasa → asinkron & konkurensi](/id/docs/language/async-concurrency)** — sintaksis permukaan (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Arsitektur → tingkat runtime](/id/docs/architecture/runtime-tiers)** — internal eksekutor.
