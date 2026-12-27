---
sidebar_position: 2
title: sync
description: Atomik, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitif sinkronisasi utas.
status: partial
status_detail: "API sinkronisasi memiliki cakupan backend parsial. Masa hidup penjaga Mutex masih belum lengkap di kedua backend eksekusi. OnceLock asli mendukung penerbitan dan pembacaan bilangan bulat dari utas yang bersaing di macOS. Pemanggilan penginisialisasi generik dan beberapa pembungkus yang meneruskan rekaman terpinjam memiliki dukungan asli yang terbatas."
status_defects:
  - area: "MutexGuard"
    summary: "Interpreter dapat melaporkan kunci telah dilepaskan sementara penjaganya masih berada di dalam cakupan. Pembersihan saat keluar cakupan pada kode asli juga belum lengkap."
  - area: "Condvar"
    summary: "Worker ThreadBuilder yang memanggil lock atau notify_one dapat ditolak selama pemeriksaan tipe. Pembersihan penjaga asli dan dukungan futex khusus target membatasi penantian pemblokiran."
  - area: "OnceLock"
    summary: "Kompilasi asli dapat menolak pemanggilan melalui penginisialisasi generik. Pembungkus yang meneruskan referensi ke rekaman tersimpan dapat gagal ketika pemanggilnya membaca suatu bidang."
locale: "id"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/id/docs/stdlib/sync"
---

# `core.sync` — Primitif sinkronisasi {#core-sync-synchronisation-primitives}

Operasi atomik, tipe penguncian, variabel kondisi, penghalang (barrier),
dan protokol penanda `Send`/`Sync`.

### Pelapisan ring dan jalur mount {#ring-layering-and-mount-paths}

`core.sync` membentang di dua ring pustaka standar karena primitif atomik berada di batas perangkat keras/syscall sementara wadah penguncian berada di lapisan data:

| Lapisan | Modul | Ring | Diekspor ulang oleh `core.sync`? |
|---|---|---|---|
| **Atomik & kunci tingkat rendah** | `core.sync.atomic` | **Ring 1 (`platform`, kohesif)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` diekspor ulang; mount `SpinLock` dan `FutexLock` secara eksplisit dari `core.sync.atomic`. |
| **Primitif tingkat lebih tinggi** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Tipe inti diekspor ulang oleh `core.sync`; mount `OnceLock` secara eksplisit dari `core.sync.once`, serta `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` dari `core.sync.mutex`. |

| Berkas | Ring | Isi |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Ekspor ulang tingkat atas + implementasi protokol penanda `Send`/`Sync` + `prelude` |

Semua kunci dalam modul ini **didukung oleh futex**: persaingan memarkirkan utas
(atau tugas pada runtime asinkron) alih-alih melakukan busy-spinning.

## Mulai cepat {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Memilih primitif sinkronisasi {#choosing-a-primitive}

| Kebutuhan | Primitif | Catatan |
|---|---|---|
| Penghitung, bendera, atau pointer tunggal bebas-kunci | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Overhead terendah; pilih `MemoryOrdering` secara eksplisit. |
| Eksklusi mutual atas keadaan mutable bersama | `Mutex<T>` | Akses eksklusif; peracunan bersifat anjuran (`mutex.poison()`). |
| Keadaan bersama yang banyak dibaca dengan penulis sesekali | `RwLock<T>` | Pembaca konkuren, penulisan eksklusif yang mengutamakan penulis. |
| Inisialisasi malas satu kali | `Once` / `OnceLock<T>` | Menjalankan penginisialisasi sekali; `OnceLock<T>` menyimpan hasilnya. |
| Izin konkurensi terbatas | `Semaphore` / `SemaphoreGuard` | Menghitung izin; `Semaphore.binary()` setara dengan `new(1)`. |
| Menunggu hingga suatu predikat bernilai benar | `Condvar` + `Mutex<T>` | Periksa ulang predikat dalam perulangan melalui `wait_while`. |
| Titik temu / fase N-utas berukuran tetap | `Barrier` / `Phaser` / `CountDownLatch` | Satu `is_leader()` per generasi `Barrier`. |
| Menunggu sekumpulan tugas dinamis selesai | `WaitGroup` | `add(n)` sebelum peluncuran, `done()` per pekerja, `wait()` untuk bergabung. |
| Tugas asinkron non-pemblokiran pada eksekutor | [`core.async`](/id/docs/stdlib/async) | Utamakan kanal asinkron, `AsyncSemaphore`, dan `Nursery` alih-alih memblokir utas OS. |

## Status modul {#module-status}

Setiap modul `core.sync.*` membawa status kesesuaian eksplisit — kontrak
yang sama seperti [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status), dan
[`core.time`](./time.md#module-status). Baris status merupakan tabel kebenaran
atas API publik modul yang diuji oleh `core-tests/sync/<module>/`
untuk interpreter (Tingkat 0) dan AOT asli (Tingkat 1). Baca cakupan setiap
baris bersama keterbatasan backend di bawah ini; hasil interpreter
bukanlah jaminan kesetaraan asli. Nama status mengikuti
[konvensi bersama](./status-convention.md#status-keywords).

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — keterpisahan varian `MemoryOrdering`, injektivitas token kanonik `name()`, dan hukum `Eq`; bolak-balik load/store/fetch_add `AtomicInt`/`AtomicBool` utas-tunggal. Persaingan atomik langsung dicakup dalam rangkaian kesesuaian tingkat bahasa. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — konstruksi dan pemeriksaan keadaan-racun tidak membuktikan masa hidup penjaga. Lihat keterbatasan backend di bawah ini. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — sumbernya mendefinisikan preferensi penulis, pemulihan racun, dan antrean tunggu terpisah; serah terima penjaga konkuren masih memerlukan validasi runtime ujung-ke-ujung. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — siklus berurutan `try_acquire`/`release`/`try_acquire_many`/`release_many`, pembaruan kapasitas dan ketersediaan `add_permits`, `forget_permit`, dan kesetaraan `binary()` dengan `new(1)`. Persaingan langsung ada di spesifikasi L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — API publik mendukung penantian predikat, batas waktu, dan pemulihan penjaga. Pengiriman pemblokiran memiliki keterbatasan interpreter dan asli yang dijelaskan di bawah ini. [Variabel kondisi](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, pengakses, `BarrierWaitResult`, `Default`, `Phaser.new`, pengakses atomik, dan jalur cepat penghitung-nol `CountDownLatch.new` lulus; jalur tunggu yang bergantung pada futex dicakup di L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — didukung oleh tabel pegangan interpreter Tingkat 0 di `crates/verum_vbc/src/interpreter/waitgroup.rs`; cakupan `wait()`/`done()` konkuren langsung ada di L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — keterpisahan varian `OnceState`, token kanonik `name()` (`New` / `InProgress` / `Done` / `Poisoned`), dan hukum `Eq`. Cakupan `Once.call_once` / `call_once_force` multi-utas ada di L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — resolusi ekspor ulang tingkat atas, kesetaraan langsung submodul, dan resolusi prelude terkurasi (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Tabel status di atas mencatat kesesuaian runtime saat ini secara terlepas dari deklarasi
sumber `@arch_module(..., lifecycle: Lifecycle.Definition)` masing-masing berkas.
Saat mengevaluasi apa yang diberikan oleh backend saat ini, andalkan tabel di atas dan
rangkaian kesesuaian yang ditautkan.

---

## Atomik {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias untuk konteks atomik
```

`MemoryOrdering` mengimplementasikan `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— berguna untuk asersi mesin keadaan:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Tipe bilangan bulat atomik {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, dan
`AtomicBool` mengekspos operasi pada nilai skalar (semuanya mengimplementasikan `Default`
dan `Debug`; `AtomicPtr`, `SpinLock`, dan `FutexLock` juga mengimplementasikan
`Default`). `AtomicBool` mengekspos `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak`, dan `get_mut` (tanpa metode `fetch_*`);
`AtomicInt` secara tambahan menyediakan `increment(order)` dan `decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitwise (hanya fetch_xor pada AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monotonik (AtomicInt)
a.get_mut() -> &mut V                                   // akses unik
```

Pada `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and`, dan
`fetch_or` mengembalikan nilai 16-bit sebelumnya. Penjumlahan dan pengurangan membungkus (wrap)
modulo 65.536. `compare_exchange` yang berhasil mengembalikan nilai sebelumnya
dalam `Ok`. Perbandingan yang gagal mengembalikan nilai yang diamati dalam `Err` dan membiarkan
penghitung tidak berubah. Setiap operasi mengakses penghitung yang dialamatkan.

Operasi muat (load), simpan (store), compare-exchange, dan baca-ubah-tulis atomik bekerja
secara seragam melintasi batas panggilan baik pada register skalar lokal yang diekspos maupun
bidang rekaman di Tingkat 0 dan Tingkat 1, sambil menolak pembawa yang tidak kompatibel
(header objek heap terkelola, lebar skalar yang tidak cocok, alamat register terekspos
yang sudah pensiun, operan non-bilangan bulat, dan penulisan melalui pinjaman baca-saja)
secara bersih sebelum akses memori.

### Penghalang memori {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // penghalang perangkat keras mandiri (mfence/lfence/sfence di x86_64;
                                       // varian dmb di aarch64)
compiler_fence(MemoryOrder.SeqCst);    // hanya mencegah pengurutan ulang oleh kompilator (di-mount dari core.intrinsics)
```

`core.sync` mengekspor ulang `fence(order: MemoryOrdering)` dari `core.sync.atomic`, sedangkan `compiler_fence(order: MemoryOrder)` tidak diekspor ulang oleh `core.sync` dan harus di-mount secara eksplisit dari `core.intrinsics` (atau `core.intrinsics.atomic`).

### Panduan pengurutan {#ordering-guide}

| Pengurutan | Gunakan saat |
|---|---|
| `Relaxed` | penghitung, statistik — tidak diperlukan pengurutan antar-utas |
| `Acquire` | muat yang harus melihat penulisan `Release` sebelumnya (sisi baca kunci) |
| `Release` | simpan yang menerbitkan penulisan sebelumnya (sisi tulis kunci) |
| `AcqRel`  | baca-ubah-tulis yang sekaligus mengakuisisi dan melepaskan |
| `SeqCst`  | urutan total di seluruh operasi `SeqCst` (terkuat; gunakan jika ragu) |

### Kepemilikan heap dan penunjuk atomik {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` membuat slot alamat kosong. `Heap.new(value)` membuat
pemilik untuk nilai yang dialokasikan.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` mengambil alamat yang diharapkan dan alamat
pengganti, keduanya bertipe `&unsafe T`. Pertukaran yang berhasil menerbitkan
alamat tersebut. Pemanggil harus menjaga alokasi tetap hidup hingga semua pembaca selesai,
dan mengambil kembali setiap alokasi yang diserahkan melalui `Heap.into_raw()` tepat satu kali
melalui `unsafe { Heap.from_raw(raw) }` dengan tipe elemen aslinya.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // bersifat anjuran — eksplisit, tidak dipicu oleh panik
m.clear_poison()
m.is_locked() -> Bool                    // upaya terbaik

m.get_mut() -> LockResult<&mut T>        // pinjaman-unik, tanpa kunci
m.into_inner() -> LockResult<T>          // mengonsumsi
```

`MutexGuard<T>` mengimplementasikan `Deref<Target=T>` + `DerefMut`. Kontraknya
adalah menahan kunci sampai penjaga di-drop dan melepaskannya saat destruksi.

**Keterbatasan yang diketahui:** kontrak masa hidup ini belum
dapat diandalkan di kedua backend. Interpreter dapat melaporkan mutex tidak terkunci
sementara penjaganya masih dalam cakupan; pembersihan penjaga asli dapat gagal
melepaskan kunci saat keluar dari cakupan. Jangan mengandalkan pola keluar-cakupan
yang dimaksudkan berikut sebagai jaminan sinkronisasi yang terverifikasi.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // titik pelepasan yang dimaksud; lihat keterbatasan masa hidup di atas
```

### Peracunan bersifat anjuran di Verum {#poisoning-is-advisory-in-verum}

Tidak seperti Rust, Verum TIDAK meracuni secara otomatis pada saat panik-ketika-penjaga-di-drop —
bahasa ini belum mengekspos predikat "sedang unwinding". Pemanggil
yang mendeteksi keadaan tidak konsisten saat memegang penjaga HARUS memanggil
`mutex.poison()` secara eksplisit sebelum membangkitkan kesalahan. Lihat
`core/sync/mutex.vr` dan [rangkaian regresi](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Banyak pembaca dapat memegang kunci bersama-sama. Penulis membutuhkan akses eksklusif. Setelah pembaca mengamati penulis yang antre, ia menunggu hingga dapat memperoleh penjaga tanpa menunda penulis tersebut. Pembaca terakhir membangunkan satu penulis yang menunggu. Penulis melepaskan kunci dan memberi sinyal pada kedua antrean sehingga pembaca yang memenuhi syarat dapat melanjutkan bersama-sama. Penjadwalan menentukan berapa lama seorang penulis individu menunggu.

Akuisisi yang berhasil mengembalikan penjaga. Akuisisi yang teracuni mengembalikan galat yang berisi penjaga tersebut. Gunakan `into_inner()` pada galat racun untuk memeriksa atau memperbaiki nilai yang dilindungi. `try_read()` dan `try_write()` mengembalikan `WouldBlock` saat terjadi persaingan. [Implementasi RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — inisialisasi satu kali {#once-one-time-initialisation}

`Once.call_once(f)` menjalankan satu penginisialisasi sinkron. Pemanggil yang tiba selama inisialisasi menunggu hingga selesai. Pemanggil yang melihat `Once` telah selesai langsung kembali. `state()` melaporkan `OnceState.New`, `InProgress`, `Done`, atau `Poisoned`, dan `is_completed()` melaporkan apakah inisialisasi telah selesai.

Jika penginisialisasi panik, pemanggil menerima kepanikan tersebut dan `call_once` berikutnya melaporkan bahwa sel tersebut teracuni. `call_once_force` dapat mengklaim sel yang teracuni dan menjalankan penginisialisasi pemulihan. `try_call_once` juga menerima penginisialisasi yang mengembalikan `Result`. Mengembalikan `Err(e)` meneruskan galat kembali ke pemanggil dan membuat sel tersedia untuk percobaan lain.

`OnceLock<T>` menyimpan nilai yang dihasilkan oleh penginisialisasi yang menang (`is_initialized()` memeriksa keberadaan tanpa meminjam). `get()` mengembalikan `Maybe<&T>`. Gunakan `get_or_init(f)` untuk meminjam nilai tersimpan atau menginisialisasinya terlebih dahulu. Peminjaman harus berakhir sebelum `take(&mut self)` memindahkan nilai keluar dan membuat slot tersedia lagi.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` mengembalikan `Ok(())` ketika berhasil memasang nilai. `try_get_or_set(value)` mengembalikan `Ok(&T)` ke pemanggil yang menang. Keduanya mengembalikan nilai yang dipasok pemanggil dalam `Err(value)` jika slot sudah terinisialisasi. `get_or_try_init(f)` membiarkan slot tetap tersedia saat penginisialisasi mengembalikan galat. Setelah penginisialisasi panik, `take()` eksklusif membersihkan racun tersebut.

Di macOS, pemanggilan yang bersaing ke `set` dan `try_get_or_set` dapat menerbitkan bilangan bulat yang kemudian dibaca setiap utas melalui `get()`. Kompilasi asli masih dapat menolak pemanggilan melalui penginisialisasi generik. Meneruskan rekaman terpinjam melalui pembungkus juga dapat gagal saat pemanggil membaca suatu bidang. [Cakupan runtime](./runtime.md#submodule-status-overview)

---

## `Semaphore` — menghitung izin {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias untuk new(1)

sem.acquire()                            // memblokir melalui futex hingga tersedia
sem.try_acquire() -> Bool                // non-pemblokiran
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // dijepit non-negatif
sem.max_permits() -> Int
sem.add_permits(n)                       // menambah kapasitas DAN ketersediaan
sem.forget_permit()                      // menyusutkan kapasitas secara permanen
```

`SemaphoreGuard` melepaskan izin yang dipegang saat di-drop (panggil `guard.forget()` untuk mengonsumsi penjaga tanpa mengembalikan izin).

### Alasan pengurutan untuk wakeup yang terlewat {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` menggunakan pengurutan `Release` pada
`waiters.fetch_add` sehingga pendaftaran-penunggu tersinkronisasi-dengan (synchronises-with)
muatan `Acquire` pada `release()` / `release_many()` / `add_permits()`. Dengan
`Relaxed`, pelepas konkuren dapat membaca `waiters == 0` sebelum
penambahan penunggu terlihat dan melewatkan `futex_wake`. Lihat
`core/sync/semaphore.vr`.

---

## `Condvar` — variabel kondisi {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // tanpa syarat — tanpa gerbang `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Penunggu mengambil cuplikan urutan 32-bit sambil memegang mutex, melepaskan penjaga, dan memarkir jika urutan tersebut masih cocok. Setiap notifikasi menaikkan urutan sebelum membangunkan penunggu. Hal ini juga mencakup produsen yang melepaskan mutex predikat sebelum memberi notifikasi. `wait_while` memeriksa predikat di bawah mutex yang diperoleh kembali setelah setiap bangun.

`wait_timeout` mengembalikan `LockResult<(MutexGuard<T>, Bool)>`: penjaga yang diperoleh kembali dipasangkan langsung dengan bendera batas waktu boolean (`true` saat batas waktu habis, `false` saat notifikasi atau bangun palsu). Durasi nonpositif meminta perolehan kembali segera. Mutex yang teracuni mengembalikan `PoisonError<(MutexGuard<T>, Bool)>` yang membawa penjaga sekaligus bendera batas waktu. `core.sync.condvar` juga mengekspor `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) dan `CondvarNotifyGuard` (penjaga RAII yang memanggil `notify_one()` atau `notify_all()` saat di-drop).

Interpreter membandingkan urutan dan mendaftarkan penunggu di bawah satu kunci antrean. Membangunkan alamat kosong mengembalikan nol. Siaran (broadcast) hanya menjangkau utas yang terdaftar pada alamat tersebut. Callback `ThreadBuilder.spawn` yang memanggil `Mutex.lock` atau `Condvar.notify_one` dapat ditolak karena kompilator kekurangan bukti properti sinkron untuk metode yang diimpor. Pemblokiran asli juga bergantung pada pembersihan penjaga dan implementasi futex target (memilih `__ulock_wait`/`__ulock_wake` Darwin di macOS dan `SYS_futex` langsung di Linux melalui pemeriksaan target-triple). [Implementasi pemarkiran interpreter](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implementasi futex asli](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` menerima
// apa pun yang ingin Anda jaga. Tidak ada `Queue` polos di pustaka —
// `Deque` adalah yang berujung ganda.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Produsen
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Konsumen
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: depan, bukan belakang
}
```

---

## `Barrier` — titik temu N-utas {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: tepat satu per sinkronisasi
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // perkiraan
barrier.generation() -> Int               // bertambah setiap lintasan
```

`Barrier` dapat digunakan kembali — `generation` bertambah setiap kali seluruh N utas
telah tiba, dan penghalang diatur ulang untuk menerima kelompok berikutnya.

### `Phaser` — penghalang yang dapat digunakan kembali, dapat tumbuh, dan dapat diakhiri {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // mengembalikan fase saat ini
phaser.arrive_and_await() -> Int          // mengembalikan fase yang baru saja selesai
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Pengkodean keadaan-terkemas** (lihat `core/sync/barrier.vr`):

```
Bit 0-15:   parties (≤ 0xFFFF)
Bit 16-31:  arrived (≤ 0xFFFF)
Bit 32-61:  phase (30 bit = ~1,07 miliar fase)
Bit 62:     terminated
Bit 63:     TIDAK DIGUNAKAN (bit tanda — secara historis menahan terminated, yang
            diam-diam merusak pendekodean fase melalui arithmetic-right-shift;
            bendera kini berada di bit 62)
```

Pemajuan fase di bawah `register` / `arrive_and_await` konkuren menggunakan perulangan CAS
yang HARUS mempertahankan `TERMINATED_BIT` — kehilangannya diam-diam membatalkan
pengakhiran phaser pada kedatangan berikutnya. Kelas kehilangan data yang sama seperti perbaikan
`arrive_and_deregister`; keduanya disematkan di
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — penghalang hitung-mundur sekali pakai {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // mengimplementasikan Debug
```

`wait_for_zero_timeout` berulang pada predikat di bawah mutex,
menghitung ulang `remaining_ns` terhadap tenggat monotonik absolut pada setiap
iterasi. Bangun palsu (spurious wake) harus memeriksa ulang predikat alih-alih melaporkan
batas waktu habis. Lihat `CountDownLatch.wait_for_zero_timeout` dalam `core/sync/barrier.vr`.

---

## `WaitGroup` — penghalang penyelesaian-tugas bergaya Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // memblokir hingga penghitung == 0
wg.try_wait() -> Bool                     // non-pemblokiran
wg.destroy();                             // melepaskan slot tabel-pegangan secara eksplisit
```

### Tabel-pegangan interpreter Tingkat-0 {#tier-0-interpreter-handle-table}

Interpreter (`crates/verum_vbc/src/interpreter/waitgroup.rs`) menyediakan
tabel-pegangan aman-utas yang mendukung `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Tabel-pegangan
mengalokasikan pegangan baru yang meningkat secara monotonik per `new()`, melacak
penghitung setiap grup di bawah `Mutex`, dan menjepit `done()` pada penghitung yang sudah kosong
alih-alih mengalami underflow.

### Pengiriman metode pada `WaitGroup` bidang-tunggal {#single-field-record-add-intercept-removed}

Bahkan di bawah unboxing rekaman-bidang-tunggal, `WaitGroup.add(delta)` mengirim
melalui badan metode `WaitGroup` sendiri dan `__waitgroup_add_raw`, sementara
`Add.add` milik `Duration` dikirim secara terpisah melalui badan pustaka standarnya
dan `time_duration_add`.

---

## `Send` dan `Sync` {#send-and-sync}

Protokol penanda yang diimpor dari `core.base.protocols` dan diekspor ulang oleh
`core.sync`. `core/sync/mod.vr` menyediakan implementasi untuk primitif,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt`, dan `AtomicBool`
di bawah batasan `T: Send` / `T: Send + Sync` yang sesuai.
Kanal pengiriman pesan asinkron berada di
[`core.async.channel`](/id/docs/stdlib/async#channels) (`Sender<T>` dan
`Receiver<T>`), bukan di `core.sync`.

```verum
type Send is protocol {};      // nilai dapat dipindahkan antar-utas
type Sync is protocol {};      // &T dapat dibagikan antar-utas
```

### Tabel penurunan-otomatis {#auto-derivation-table}

| Tipe | `Send` ketika | `Sync` ketika |
|---|---|---|
| primitif (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | selalu | selalu |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (kunci menjamin eksklusi) |
| `Maybe<T>` / `Result<T, E>` | seluruh anggota `Send` | seluruh anggota `Send + Sync` |
| `AtomicInt` / `AtomicBool` | selalu | selalu |

### Memilih keluar {#opting-out}

```verum
// Mengecualikan Sync dalam batas generik atau implementasi protokol bersyarat:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prelude {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Impor baik prelude terkurasi, modul payung penuh `core.sync`, maupun tipe khusus submodul tertentu:

```verum
mount core.sync.prelude.*;                              // tipe sync inti terkurasi & penanda Send/Sync
mount core.sync.*;                                      // ekspor ulang payung penuh
mount core.sync.once.OnceLock;                          // khusus submodul (tidak ada di payung core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // kunci tingkat rendah khusus submodul
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Referensi silang {#cross-references}

- **[base → Cell/RefCell](/id/docs/stdlib/base)** — padanan tidak-aman-utas (mutasi tanpa penguncian).
- **[async](/id/docs/stdlib/async)** — eksekutor yang mendukung kunci sadar-asinkron.
- **[intrinsics](/id/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/id/docs/stdlib/runtime)** — bootstrap konteks runtime global (menggunakan `Once`).
