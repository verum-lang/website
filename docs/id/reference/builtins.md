---
sidebar_position: 8
title: Fungsi Bawaan
description: Registri otoritatif fungsi bawaan yang disediakan kompiler Verum, tipe primitif, dan konstruksi bahasa tanpa makro.
locale: "id"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/id/docs/reference/builtins"
---

# Fungsi Bawaan {#built-in-functions}

Verum **tidak memiliki makro berakhiran `!`**. Operasi sehari-hari seperti `print`,
`assert`, `panic`, dan `join` dipanggil dengan sintaks pemanggilan fungsi biasa,
interpolasi string menggunakan literal `f"..."`, pengujian pola menggunakan operator
`is`, dan metapemrograman waktu kompilasi menggunakan awalan `@` (`@cfg`,
`@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Referensi tata bahasa (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## I/O {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Memformat `value` dan menuliskannya ke keluaran standar diikuti oleh baris baru. Gunakan
literal format `f"..."` saat mencetak beberapa nilai atau field terformat:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` adalah fungsi bawaan kompiler dengan **Properti Komputasional** `IO`
waktu kompilasi (sehingga memanggilnya di dalam `pure fn` ditolak pada waktu kompilasi). Ia
**tidak** memerlukan klausa Konteks runtime `using [...]` — Konteks runtime
yang dideklarasikan pengguna (`Logger`, `Database`, `Clock`, …) tetap eksplisit melalui
`using [...]` dan `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Menuliskan `value` ke galat standar. Seperti `print`, ia membawa Properti
Komputasional `IO` dan tidak memerlukan klausa Konteks `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Untuk pegangan aliran tingkat rendah (`stdout()`, `stderr()`, `stdin()`, `read_line()`),
impor `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Memformat `value` menggunakan implementasi `Debug`-nya, menuliskannya ke galat
standar diikuti oleh baris baru, dan mengembalikan `value` tanpa perubahan sehingga
dapat disisipkan langsung ke dalam ekspresi. Diekspor dari `core.base.panic` dan
disertakan dalam `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Asersi {#assertions}

Asersi memeriksa invarian pada waktu runtime dan memanggil `panic` saat gagal. Di bawah
`@verify(static)` atau `@verify(formal)`, pemverifikasi juga memeriksanya secara statis
sehingga contoh penyangkal yang dapat dibuktikan tertangkap pada waktu kompilasi.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Memicu panik kecuali `condition` bernilai `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Kedua asersi mengevaluasi `left`, lalu `right`, masing-masing satu kali, menggunakan perbandingan
kesetaraan yang sama dengan `left == right`. `assert_eq` panik jika keduanya berbeda;
`assert_ne` panik jika keduanya setara. Berikan argumen `Text` ketiga untuk
menimpa pesan kegagalan bawaan.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identik dengan `assert` pada build debug, dan **dihilangkan sepenuhnya pada build
rilis** (`verum build --release`) — kondisi itu sendiri tidak dievaluasi ketika
asersi debug dinonaktifkan. Gunakan untuk pemeriksaan invarian yang mahal pada jalur panas.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Modul `core.base.panic` (diekspor ulang di `core.prelude`) juga menyediakan
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind`, dan `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Mengevaluasi `condition` pada waktu kompilasi (melipat literal, aritmetika,
perbandingan, `offset_of(T, field)`, dan properti tipe seperti `T.size`,
`T.alignment`, dan `T.stride`). Tidak menghasilkan kode runtime jika berhasil dan gagal
kompilasi jika kondisinya `false` atau tidak dapat dilipat pada waktu kompilasi.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Alur kontrol {#control-flow}

Fungsi bawaan alur kontrol mengembalikan **tipe never** (`!`) dan membawa
Properti Komputasional `Divergent`. Kompiler memperlakukan kode apa pun yang mengikuti
pemanggilannya sebagai tidak dapat dijangkau.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Menghentikan tugas atau proses saat ini dengan pesan galat (diformat melalui
`f"..."` bila diperlukan). Dalam runtime terkelola dengan unwinding yang diaktifkan, panik
merambat ke nursery yang melingkupinya atau batas `catch_unwind`; dalam konfigurasi
bare-metal (`@cfg(runtime = "embedded")` atau `@cfg(runtime = "no_runtime")`),
`panic` memanggil penangan panik tertanam atau melakukan abort.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Menandai cabang yang dijamin oleh invarian program tidak dapat dieksekusi, memicu panik jika
tercapai pada waktu runtime.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Panik dengan `"not implemented"` (atau pesan yang diberikan). Gunakan untuk stub protokol
atau antarmuka yang sengaja dibiarkan belum diimplementasikan.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Panik dengan pesan bawaan `"not yet implemented"` (atau pesan yang
diberikan). Gunakan sebagai penampung cabang yang belum selesai selama pengembangan;
`verum lint` menandai pemanggilan `todo()` yang tersisa.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Primitif asinkron {#async-primitives}

Kombinator asinkron memerlukan konteks eksekusi asinkron; lihat
[Asinkron & Konkurensi](/id/docs/language/async-concurrency). Tata bahasa mendefinisikan
enam nama asinkron bawaan (`join`, `try_join`, `join_all`, `select_any`,
`ready`, `pin`), yang didukung oleh kompiler dan `core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Bawaan kompiler mendukung 2+ future; core.async juga mengekspor join3, join4, join_all (join5 berada di core.async.select).
```

`join(...)` adalah fungsi bawaan **variadik** yang ditangani kompiler: ia menerima dua
atau lebih future, melakukan poll secara bersamaan, dan menyelesaikan ke tuple keluarannya
dengan aritas yang sesuai setelah setiap future selesai (berbeda dari fungsi pembantu beraritas tetap
`join3` dan `join4` yang diekspor ulang oleh `core.async`, serta `join5` di
`core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Seperti `join`, tetapi memutus arus pendek pada `Result.Err` pertama. `core.async.select`
juga menyediakan `try_join3` dan `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Menjalankan daftar dinamis future homogen secara bersamaan dan mengembalikan
keluarannya sesuai urutan masukan sebagai `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

Dalam tata bahasa, `select_any` memesan nama panggilan perlombaan dinamis; di
`core.async`, perlombaan dinamis atas daftar future disediakan oleh `select_all`
(bersama `select_either` dan `race` untuk dua future, serta ekspresi bawaan
`select { ... }` untuk cabang heterogen):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` mengembalikan `{ value, index, remaining }`, dengan
`remaining` menampung future yang belum selesai. Daftar kosong menghasilkan
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Membungkus nilai sinkron dalam `Future<Output = T>` yang segera selesai
pada poll pertamanya (diekspor dari `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Tipe prelude di core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Menyematkan nilai pada alamat yang stabil sehingga future dan generator yang merujuk diri sendiri
dapat di-poll dengan aman. `Pin<T>` berada di `core.base.memory` (termasuk dalam
`core.prelude`); bangun nilai yang disematkan dengan `Pin.new(value)`.

---

## Tipe primitif dan prelude {#primitive-types-and-prelude}

### Tipe primitif tata bahasa {#grammar-primitive-types}

Tata bahasa (`grammar/verum.ebnf`) dan parser mendefinisikan tipe bawaan
berikut secara langsung:

| Tipe | Arti |
|---|---|
| `Int` | Bilangan bulat bertanda 64-bit bawaan (`Int64`). |
| `Float` | Bilangan titik-mengambang IEEE 754 64-bit bawaan (`Float64`). |
| `Bool` | Boolean (`true` / `false`). |
| `Char` | Nilai skalar Unicode (`'a'`, `'λ'`). |
| `Text` | Tipe teks semantik UTF-8 yang dimiliki. |
| `()` | Tipe unit (nilai tunggal `()`). |
| `!` | Tipe never / bottom (ekspresi divergen; subtipe dari semua tipe). |
| `unknown` | Tipe top (supertipe dari semua tipe; memerlukan penyempitan melalui `is` atau `match`). |
| `Interval` | Tipe interval kubikal dengan titik akhir `i0` dan `i1`. |
| `Prop` | Semesta proposisi yang tidak relevan dengan bukti (`Prop : Type(1)`). |

### Tipe numerik lebar-tetap (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Selain `Int` dan `Float`, `core.base.primitives` (termasuk dalam
`core.prelude`) menyediakan tipe bilangan bulat dan titik-mengambang dengan lebar eksplisit:

- **Bilangan bulat bertanda**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Bilangan bulat tak bertanda**: `UInt8` (beralias `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Titik-mengambang IEEE 754**: `Float32`, `Float64`

### Prelude terkurasi (`core.prelude` di `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Setiap modul Verum secara otomatis mengimpor `core.prelude`, yang hanya berisi
nama-nama yang menjadi tumpuan bahasa itu sendiri:

- **Pembawa inti**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Koleksi semantik & teks**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Memori & sel**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Protokol inti & iterasi**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Pembantu panik & asersi**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Segala sesuatu yang lain — I/O sistem berkas, primitif sinkronisasi, matematika, jaringan,
waktu, dan konteks standar — diimpor secara eksplisit melalui `mount`.

---

## Intrinsik waktu & sistem {#time-system-intrinsics}

Dideklarasikan di `core.intrinsics.runtime.time` (dan diekspor ulang oleh
`core.intrinsics`). Impor secara eksplisit di tempat yang diperlukan:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Ini diturunkan langsung ke primitif jam OS tanpa ketergantungan libc di Linux
(VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` /
`gettimeofday`), dan Windows (`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanodetik dari jam opaq yang meningkat secara monoton. Gunakan hanya untuk
selisih waktu berlalu — kebal terhadap penyesuaian jam dinding (lompatan NTP, DST):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanodetik sejak epok Unix (`1970-01-01T00:00:00Z` UTC). Gunakan untuk
stempel waktu dan log; jangan gunakan untuk mengukur interval karena jam dinding
dapat melompat mundur.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Detik bulat sejak epok Unix. Peringatan yang sama seperti `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Jumlah CPU logis yang dilaporkan oleh OS. Berguna saat menentukan ukuran kumpulan worker.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Memblokir thread OS saat ini setidaknya selama durasi yang diminta. Di dalam
fungsi `async`, utamakan pewaktu yang dapat dibatalkan dari `core.async.timer`
(`sleep_ms(...).await` / `sleep(...).await`) agar thread eksekutor tidak
terblokir.

---

## String format (`f"..."`) {#format-strings-f}

Verum menyediakan literal format kelas satu
`f"..."` (dan multibaris mentah `f"""..."""`) yang interpolasi `{expr}`-nya
diurai dan diperiksa tipenya secara langsung. Lihat
[Literal Bertag](/id/docs/language/tagged-literals) untuk sintaks literal lengkap.

Spesifikasi format mengikuti tanda titik dua di dalam `{...}`:

```verum
f"{value:04}"                 // isi dengan nol hingga lebar 4
f"{price:.2}"                 // 2 angka desimal
f"{p:>10}"                    // rata kanan, lebar 10
f"{msg:^.20}"                 // rata tengah, potong hingga 20
f"{bytes:#x}"                 // heksadesimal dengan awalan 0x
f"{value:?}"                  // bentuk debug
```

Bahasa mini spesifikasi format:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Konstruksi bahasa tanpa makro {#macro-less-language-constructs}

Beberapa konstruksi yang berupa makro dalam bahasa lain adalah bentuk tata bahasa asli
atau fungsi waktu kompilasi berawalan `@` di Verum:

| Kebutuhan | Sintaks Verum | Jenis |
|---|---|---|
| String terformat | `f"x = {x}, y = {y}"` | Literal string format |
| Predikat pola | `value is Some(x)` | Ekspresi perbandingan `is` |
| Multipleksing asinkron | `select { a = f1.await => ..., b = f2.await => ... }` | Ekspresi `select` |
| Konkurensi terstruktur | `nursery { spawn task_a(); spawn task_b(); }` | Ekspresi `nursery` |
| Literal larik / koleksi | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literal & konstruktor |
| Fungsi meta waktu kompilasi | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Fungsi meta berawalan `@` (`verum_ast::meta_fn::REGISTRY`) |
| Properti tata letak & identitas waktu kompilasi | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Properti tipe |

Pemanggilan `@name(...)` pada posisi ekspresi divalidasi terhadap
`verum_ast::meta_fn::REGISTRY` (ditambah ruang nama terbuka `@builtin_*`). Nama
refleksi yang dipesan dengan `Status::Unimplemented` (seperti `@type_name`,
`@type_fields`, `@type_of`, dan `@size_of`) ditolak dengan `E0442` alih-alih
diam-diam mengembalikan `nil`; gunakan properti tipe (`T.name`, `T.size`,
`T.alignment`, `T.id`) sebagai gantinya.

---

## Lihat juga {#see-also}

- **[Fungsi Meta](/id/docs/reference/meta-functions)** — padanan waktu
  kompilasi berawalan `@` (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) dan tabel status `meta_fn::REGISTRY` lengkap.
- **[Asinkron & Konkurensi](/id/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`, dan `core.async`.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — `f"..."` dan
  literal bertag (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Tata Bahasa (EBNF)](/id/docs/reference/grammar-ebnf)** — spesifikasi sintaks lengkap.
