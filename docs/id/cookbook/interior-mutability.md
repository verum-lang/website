---
title: Mutabilitas interior
description: "Melakukan mutasi melalui referensi imutabel — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "id"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/id/docs/cookbook/interior-mutability"
---

# Mutabilitas interior {#interior-mutability}

Terkadang Anda perlu melakukan mutasi melalui `&T` — untuk singgahan (cache),
inisialisasi tunda (lazy initialisation), penghitungan referensi, memoisation,
dan sesekali status bersama yang dapat dimutasi. Verum menyediakan sel untuk
setiap skenario.

Aturan praktisnya: **utamakan kepemilikan biasa; gunakan sel hanya bila
tidak memungkinkan**. Mutabilitas interior adalah pengecualian opsional dari
aturan imutabilitas biasa, dan setiap pengecualian menambah beban kognitif
serta biaya runtime.

## Matriks keputusan {#decision-matrix}

| Sel               | Sinkron? | Kapan digunakan                                               |
|-------------------|----------|---------------------------------------------------------------|
| `Cell<T>`         | Tidak    | `T: Copy`, satu utas, cukup menukar nilai.                    |
| `RefCell<T>`      | Tidak    | Satu utas, peminjaman diperiksa saat runtime.                 |
| `OnceCell<T>`     | Tidak    | Satu utas, **tulis-sekali**.                                  |
| `LazyCell<T>`     | Tidak    | Satu utas, inisialisasi pada akses pertama.                   |
| `AtomicU64`, …    | Ya       | Banyak utas, bertipe primitif.                                |
| `Mutex<T>`        | Ya       | Banyak utas, sembarang `T: Send`; satu penulis sekaligus.     |
| `RwLock<T>`       | Ya       | Banyak utas, didominasi pembacaan.                           |
| `OnceLock<T>`     | Ya       | Banyak utas, tulis-sekali.                                    |
| `AtomicArc<T>`    | Ya       | Banyak utas, menukar seluruh nilai secara atomik.             |

## `Cell<T>` — pertukaran salinan {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Perhatikan `inc(&self)` — mengambil referensi bersama, bukan `&mut`. Metode
`set` / `get` milik `Cell` bekerja melalui `&self` karena sel tersebut
merupakan mekanisme opt-out.

**`T` harus mengimplementasikan `Copy`** untuk `.get()`. Untuk `Clone`,
gunakan `.take()` (mengganti nilai sel dengan `Default.default()`) + pulihkan.

```verum
let v: Text = cell.take();               // memindahkan keluar, menyisakan ""
process(&v);
cell.set(v);                              // memulihkan kembali
```

## `RefCell<T>` — pemeriksaan peminjaman runtime {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // panik pada peminjaman konkuren
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` menegakkan **satu `borrow_mut` atau banyak `borrow`** saat runtime.
Pelanggaran akan menyebabkan panik. Jaga cakupan peminjaman tetap kecil;
lepaskan secara eksplisit jika diperlukan:

```verum
let r = cell.borrow_mut();
// ... perbarui r ...
drop(r);
// ... peminjaman berikutnya kini sah ...
```

Alternatif tanpa panik:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — inisialisasi sekali {#oncecell-initialise-once}

```verum
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` bersifat idempoten — inisialiser dijalankan paling
banyak sekali, hasilnya di-cache.

### `.set()` vs `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — tetapkan jika belum diinisialisasi; mengembalikan `Err(v)` jika
  sudah.
- `.get_or_init(|| compute())` — inisialisasi jika perlu, mengembalikan `&T`.
- `.get_or_try_init(|| compute_result())` — sama seperti di atas, namun dengan
  `Result<T, E>`.

## `LazyCell<T>` — inisialisasi tunda + singgahan {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Seperti `OnceCell.get_or_init`, namun inisialiser tertanam langsung di dalam
sel. Cocok untuk komputasi mahal yang mungkin tidak pernah Anda perlukan.

## Padanan aman-utas (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Cell<u64> satu utas       →   AtomicU64 banyak utas
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> satu utas      →   Mutex<T> banyak utas
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> satu utas     →   OnceLock<T> banyak utas
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Status bersama mayoritas baca →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Bentuk API-nya sengaja dibuat saling mencerminkan — kode berpindah dari satu
utas ke banyak utas dengan mengganti tipe dan (sesekali) menambahkan `await`.

## Atomik {#atomics}

Operasi atomik berukuran primitif dilakukan melalui tipe `AtomicT` di
`core.sync.atomic`:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Pengurutan memori — `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` —
mengikuti model C++. Gunakan `SeqCst` jika Anda tidak tahu pengurutan mana
yang dibutuhkan; itu pilihan yang konservatif.

## `Mutex<T>` — satu penulis, banyak konsumen {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // guard dilepas, kunci dibuka
```

Di Verum, **mutex bersifat async secara default** — memperoleh kunci yang
diperebutkan akan menangguhkan tugas saat ini alih-alih memblokir utas OS.
Gunakan `.lock_blocking()` hanya di dalam kode non-async (dan pikirkan
matang-matang).

### Keracunan (poisoning) {#poisoning}

Jika suatu tugas panik saat memegang `Mutex`, mutex tersebut menjadi **beracun**
(poisoned). Pemanggilan `lock()` berikutnya mengembalikan `Err(PoisonError)`
yang membawa nilai dalam yang masih dapat diakses (namun mungkin rusak). Anda
yang memutuskan apakah akan memulihkannya.

## `RwLock<T>` — banyak pembaca, satu penulis {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

Nilai konkret dipasok di tempat konteks disediakan (`provide`), bukan di dalam
klausa `using` — `provide Settings = Shared.new(RwLock.new(...));`. Klausa
`using` menamai konteks (secara opsional diberi alias dengan `as`); ia tidak
mengikat tipenya.

`read()` mengembalikan guard baca-saja; banyak guard baca dapat hidup
bersamaan. `write()` mengembalikan guard eksklusif. Kelaparan penulis
(writer starvation) dicegah oleh kebijakan penjadwalan bawaan.

## Menukar seluruh nilai — status yang sering dibaca {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` tidak tersedia"}
`core/sync/atomic.vr` memiliki `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` dan `AtomicPtr<T>` — sel skalar dan sebuah pointer mentah. Tidak
ada pointer bersama yang dapat ditukar secara atomik, sehingga tidak ada
jalur pembaca bebas-tunggu (wait-free) untuk satu nilai utuh.
:::

Yang disediakan pustaka adalah `RwLock<Shared<T>>`: para pembaca berbagi,
penulis mengganti handle-nya, dan nilai lama tetap hidup selama masih ada
pembaca yang memegang `Shared<_>`-nya.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Pembaca — bersama, dan murah, namun tidak bebas-tunggu:
{
    let snapshot = config.read().clone();     // klon handle-nya, bukan Config-nya
    process(&snapshot);
}

// Penulis — jarang terjadi, mengganti seluruh handle:
let fresh = Config.new();          // konstruktor yang dideklarasikan halaman ini di atas
*config.write() = Shared.new(fresh);
```

Mengklon `Shared` di dalam guard baca lalu segera menjatuhkan guard tersebut
adalah intinya: pekerjaan di `process` kemudian berjalan di luar kunci,
sehingga pembaca yang lambat tidak memblokir penulis.

## Jebakan umum {#pitfalls}

### Dua `borrow_mut` pada `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIK — peminjaman mutabel kedua
```

Jaga cakupan peminjaman tetap kecil; akhiri (`drop(r);`) sebelum `borrow_mut`
berikutnya. Atau restrukturisasi untuk menghindari mutasi bersarang sama sekali.

### Menahan guard `Mutex` melintasi `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // MENAHAN MUTEX melintasi IO
guard.insert(key, resp);
```

Ini menahan semua pemanggil lain hingga HTTP selesai. Restrukturisasi agar
komputasi dilakukan di luar kunci:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` untuk tipe non-`Copy` non-`Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` di mana `Large: !Copy` memaksa pola `.take() + restore` —
canggung. Utamakan `RefCell` untuk tipe semacam itu.

### Inisialiser `OnceLock` mengalami panik {#oncelock-initialiser-panicking}

Jika inisialiser yang diberikan ke `OnceLock.get_or_init` mengalami panik,
sel **tetap belum terinisialisasi** — pemanggilan berikutnya akan mencoba
ulang. Jika Anda menginginkan perilaku "gagal secara permanen", gunakan
`OnceLock.get_or_try_init(|| ...)` dan tangani `Err`.

## Lihat juga {#see-also}

- **[`stdlib/base`](/id/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/id/docs/stdlib/sync)** — primitif aman-utas.
- **[Status bersama](/id/docs/cookbook/shared-state)** — strategi berbagi
  antaratugas.
- **[Kepemilikan bersama](/id/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/id/docs/language/memory-model)** — fondasi
  kepemilikan yang dikecualikan oleh mutabilitas interior.
