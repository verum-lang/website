---
title: "Mutabilitas interior"
description: "Melakukan mutasi melalui referensi imutabel — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "id"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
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

## Mulai cepat {#quick-start}

Mutasikan status bersama melalui `&self` dengan menggabungkan `AtomicInt`
untuk penghitung bebas-kunci, `Mutex<T>` untuk pembaruan terjaga, dan
`OnceLock<T>` untuk konfigurasi tulis-sekali:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## Matriks keputusan {#decision-matrix}

| Sel               | Sinkron? | Kapan digunakan                                               |
|-------------------|----------|---------------------------------------------------------------|
| `Cell<T>`         | Tidak    | `T: Clone`, satu utas, penggantian nilai.                     |
| `RefCell<T>`      | Tidak    | Satu utas, peminjaman diperiksa saat runtime.                 |
| `OnceCell<T>`     | Tidak    | Satu utas, **tulis-sekali**.                                  |
| `LazyCell<T>`     | Tidak    | Satu utas, inisialisasi pada akses pertama.                   |
| `AtomicInt`, `AtomicU64`, … | Ya | Banyak utas, skalar bertipe primitif atau pointer mentah.   |
| `Mutex<T>`        | Ya       | Banyak utas, sembarang `T: Send`; satu pemegang sekaligus.    |
| `RwLock<T>`       | Ya       | Banyak utas, didominasi pembacaan.                           |
| `OnceLock<T>`     | Ya       | Banyak utas, tulis-sekali.                                    |

## `Cell<T>` — penggantian nilai {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Perhatikan `inc(&self)` — mengambil referensi bersama, bukan `&mut`. Metode
`get`, `set`, `replace`, `update`, dan `swap` milik `Cell` bekerja melalui
`&self` karena sel tersebut merupakan mekanisme opt-out.

**`T` harus mengimplementasikan `Clone`** untuk operasi `Cell<T>` (`.get()`
mengembalikan nilai hasil klon). Ketika Anda ingin memindahkan nilai `Default`
keluar dan memutasinya tanpa mengklon, gunakan `.take()` (mengganti nilai sel
dengan `T.default()`) lalu pulihkan dengan `.set()`:

```verum
let mut v: Text = cell.take();            // memindahkan keluar, menyisakan ""
process(&mut v);
cell.set(v);                              // memulihkan kembali
```

## `RefCell<T>` — pemeriksaan peminjaman runtime {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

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
let mut r = cell.borrow_mut();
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
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` bersifat idempoten — inisialiser dijalankan paling
banyak sekali, hasilnya di-cache, dan metodenya mengembalikan `T` berdasarkan
nilai (memerlukan `T: Clone`). Gunakan `OnceLock<T>` (`core.sync.once`) untuk
variabel global aman-utas atau inisialisasi yang dapat gagal.

### Operasi `OnceCell` {#oncecell-operations}

- `.set(v)` — menetapkan jika belum diinisialisasi; mengembalikan `Result.Ok(())`,
  atau `Result.Err(v)` jika sudah ditetapkan.
- `.get()` — mengembalikan `Maybe<T>` (mengklon bila sudah diinisialisasi; `T: Clone`).
- `.get_or_init(|| compute())` — menginisialisasi jika kosong dan mengembalikan
  `T` berdasarkan nilai (`T: Clone`).
- `.take()` — mengekstrak `Maybe<T>` dan mengatur ulang sel menjadi kosong (`T: Clone`).

`OnceCell` tidak menyediakan `get_or_try_init`. Ketika inisialisasi dapat
gagal dan Anda memerlukan `Result<&T, E>`, gunakan
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — inisialisasi tunda + singgahan {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Klon berdasarkan nilai (memerlukan Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Peminjaman berdasarkan referensi melalui Deref (tidak memerlukan Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Seperti `OnceCell.get_or_init`, namun inisialiser tertanam langsung di dalam
sel. `force()` mengembalikan `T` berdasarkan nilai (`T: Clone`); dereferensi
(`*cell` / `&*cell`) memaksa evaluasi pada akses pertama dan meminjam `&T`
di tempat tanpa memerlukan `Clone`.

## Padanan aman-utas (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Cell<UInt64> satu utas      →  AtomicU64 banyak utas
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> satu utas        →  Mutex<T> banyak utas
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> satu utas       →  OnceLock<T> banyak utas
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Status bersama mayoritas baca →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Bentuk API-nya sengaja dibuat saling mencerminkan — kode berpindah dari satu
utas ke banyak utas dengan mengganti tipe dari `core.base.cell` dengan
padanannya di `core.sync`.

## Atomik {#atomics}

Operasi atomik berukuran primitif dilakukan melalui tipe-tipe di
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int bertanda 64-bit
    AtomicU8,      // Byte tak bertanda 8-bit
    AtomicU16,     // UInt16 tak bertanda 16-bit
    AtomicU32,     // UInt32 tak bertanda 32-bit
    AtomicU64,     // UInt64 tak bertanda 64-bit
    AtomicBool,    // Bool
    AtomicPtr,     // pointer mentah (&unsafe T)
    MemoryOrdering,
};
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Pengurutan memori — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — mengikuti model C++. Gunakan `SeqCst` jika Anda tidak tahu
pengurutan mana yang dibutuhkan; itu pilihan yang konservatif.

## `Mutex<T>` — pemegang tunggal, banyak konsumen {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard dilepas, kunci dibuka
```

`core.sync.Mutex` adalah **kunci sinkron berbasis futex OS**. `lock()`
memblokir utas pemanggil hingga kunci tersedia dan mengembalikan
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Gunakan `try_lock()` untuk percobaan non-pemblokiran. Jaga bagian kritis tetap
singkat dan jangan pernah menahan `MutexGuard` melintasi titik `.await`; untuk
status yang harus tetap terkunci di seluruh pekerjaan asinkron, gunakan aktor
melalui kanal (lihat [Berbagi status lintas tugas](/id/docs/cookbook/shared-state)).

### Keracunan (poisoning) {#poisoning}

`Mutex` membawa bendera racun (*poison flag*) yang bersifat memberi saran.
Memanggil `mutex.poison()` menandai kunci sebagai beracun sehingga pemanggilan
`lock()` dan `try_lock()` berikutnya mengembalikan `Result.Err(PoisonError)`
(yang membawa guard melalui `.into_inner()`, `.get_ref()`, atau `.get_mut()`)
hingga `mutex.clear_poison()` dipanggil. `MutexGuard.drop` tidak meracuni secara
otomatis saat terjadi *panic unwind*; pemanggil yang mendeteksi status tak
konsisten sebelum panik atau membatalkan operasi harus memanggil `mutex.poison()`
secara eksplisit.

## `RwLock<T>` — banyak pembaca, satu penulis {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

Seperti `Mutex.lock()`, `RwLock.read()` dan `RwLock.write()` bersifat
sinkron dan mengembalikan `LockResult<RwLockReadGuard<T>>` dan
`LockResult<RwLockWriteGuard<T>>`. Banyak guard baca dapat hidup bersamaan,
sedangkan guard tulis bersifat eksklusif. `core.sync.RwLock` menggunakan
keadilan preferensi-penulis sehingga pembaca yang masuk mengalah saat penulis
sedang mengantre.

## Menukar seluruh nilai — status yang sering dibaca {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> tidak tersedia"}
`core.sync.atomic` menyediakan `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64`, dan `AtomicPtr<T>` — sel skalar
dan sebuah pointer mentah. Tidak ada pointer bersama yang dapat ditukar
secara atomik, sehingga tidak ada jalur pembaca bebas-tunggu (wait-free)
untuk satu nilai utuh.
:::

Yang disediakan pustaka adalah `RwLock<Shared<T>>`: para pembaca berbagi,
penulis mengganti handle-nya, dan nilai lama tetap hidup selama masih ada
pembaca yang memegang `Shared<T>`-nya.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Pembaca — bersama, dan murah, namun tidak bebas-tunggu:
{
    let snapshot = config.read().unwrap().clone(); // klon handle Shared, bukan Config
    process(&snapshot);
}

// Penulis — jarang terjadi, mengganti seluruh handle:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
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
// JANGAN LAKUKAN — menahan kunci OS sinkron melintasi titik suspensi async
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Hal ini menunda setiap pemanggil lain hingga I/O selesai dan dapat membuat
utas pekerja mengalami kebuntuan (*deadlock*). Restrukturisasi untuk melakukan
komputasi di luar kunci:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` untuk tipe besar atau non-`Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` memerlukan `T: Clone`, dan `.get()` mengklon nilai tersimpan pada
setiap pembacaan. Untuk struktur besar atau tipe non-`Clone`, utamakan
`RefCell<T>` agar pembaca dapat meminjam `&T` di tempat tanpa mengklon.

### Inisialiser `OnceLock` mengalami panik vs mengembalikan `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Jika klosur yang diteruskan ke `OnceLock.get_or_init` mengalami panik, `Once`
yang mendasarinya bertransisi ke `OnceState.Poisoned` dan pemanggilan
`get_or_init` berikutnya akan panik dengan `"Once initializer panicked"`.
Hanya akses eksklusif melalui `OnceLock.take(&mut self)` yang mengatur ulang
sel menjadi belum terinisialisasi.

Jika inisialisasi dapat gagal secara dapat-dipulihkan dan Anda ingin pemanggil
berikutnya mencoba ulang, gunakan `OnceLock.get_or_try_init(|| ...)` dan
kembalikan `Result.Err`: mengembalikan galat akan mengatur ulang sel menjadi
belum terinisialisasi sehingga pemanggil berikutnya dapat mencoba lagi.

## Lihat juga {#see-also}

- **[`stdlib/base`](/id/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/id/docs/stdlib/sync)** — primitif aman-utas.
- **[Status bersama](/id/docs/cookbook/shared-state)** — strategi berbagi
  antaratugas.
- **[Kepemilikan bersama](/id/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/id/docs/language/memory-model)** — fondasi
  kepemilikan yang dikecualikan oleh mutabilitas interior.
