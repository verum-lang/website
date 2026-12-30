---
sidebar_position: 1
title: base
description: "Prelud Verum — Maybe, Result, Iterator, protokol operator, panic, env, sel."
status: partial
status_detail: "Rangkaian uji kesesuaian interpreter lulus di seluruh submodul core.base (dengan base/env dan base/coercion berstatus complete serta tipe inti berstatus partial dalam INVENTORY.md); paritas AOT natif dan kasus tepi iterator/data/display yang tersisa tetap dilacak per submodul."
locale: "id"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/id/docs/stdlib/base"
---

# `core.base` — Tipe dan protokol fondasional {#core-base-foundational-types-and-protocols}

`core.base` menyediakan kosakata fondasional, protokol operator dan kapabilitas, model iterasi, sel mutabilitas internal, pointer pintar, pembantu panic/asersi, akses lingkungan, data JSON dinamis, kontrak serialisasi, pencatatan log, pengversian, pencocokan pola, kombinator coba ulang, dan algoritma jarak string.

### Memilih primitif inti {#choosing-a-core-primitive}

| Kebutuhan | Tipe / Submodul | Mengapa |
|---|---|---|
| Nilai opsional | `Maybe<T>` (`core.prelude`) | Kehadiran (`Some(v)`) atau ketiadaan (`None`) eksplisit tanpa pointer null |
| Galat yang dapat dipulihkan | `Result<T, E>` (`core.prelude`) | Propagasi galat bertipe dengan `?` dan `try { ... } recover` |
| Kotak heap pemilik tunggal atau handle bersama | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Kepemilikan heap deterministik atau berbagi berbasis penghitung referensi |
| Mutabilitas internal utas tunggal | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Mutasi terkendali atau inisialisasi malas satu kali |
| Pohon nilai JSON dinamis | `Data`, `parse_json`, `to_json` (`core.base.data`) | Penguraian, konstruksi, dan penelusuran jalur JSON bebas skema |
| Coba ulang, pencatatan log, semver, glob, pencocokan samar | `core.base.{retry, log, semver, glob, string_distance}` | Utilitas Cincin 2 yang di-mount secara eksplisit saat diperlukan |

## Mulai cepat {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List, dan assert ada di core.prelude;
    // submodul cincin lebih tinggi seperti core.base.semver di-mount secara eksplisit.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Tata letak multi-cincin dan `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` membentang di empat cincin ketergantungan dalam `core/rings.toml`:

| Cincin | Lapisan | Anggota `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (protokol serialisasi bebas ketergantungan) |
| **1** | `platform` | `base.env` (argumen proses, variabel lingkungan, kueri OS) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Apa yang diimpor secara otomatis oleh core.prelude"}
`core.prelude` (didefinisikan sebaris di `core/mod.vr`) **dikurasi secara ketat** di bawah Hukum Inklusi Bahasa — ia **bukan** glob direktori dari `core.base.*`. Modul ini hanya memasukkan ke cakupan apa yang disyaratkan oleh tata bahasa, pemeriksa tipe, dan `@derive(...)`: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, protokol/rentang/konstruktor inti `iterator` (bukan semua nama struct adaptor), `panic`, `memory`, `cell`, `primitives`, `coercion`, serta `Text`, `List`, `Map`, dan `Set` dari modul pendefinisinya di Cincin 0. Submodul di luar Cincin 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) di-mount secara eksplisit di tempat penggunaannya.
:::

### Lembar contekan kombinator `Result` dan `Maybe` {#result-maybe-cheat-sheet}

| Operasi | `Maybe<T>` | `Result<T, E>` | Tujuan |
|---|---|---|---|
| Ubah nilai internal | `m.map(f)` | `r.map(f)` | Terapkan `f` pada `Some`/`Ok`, biarkan `None`/`Err` tetap |
| Ubah nilai galat | — | `r.map_err(f)` | Konversi tipe galat `E` menjadi `E2` |
| Rantaikan langkah yang dapat gagal | `m.and_then(f)` | `r.and_then(f)` | Flat-map yang mengembalikan `Maybe`/`Result` lain |
| Pulihkan dengan cadangan | `m.or_else(f)` | `r.or_else(f)` | Hitung `Maybe`/`Result` pengganti saat `None`/`Err` |
| Ekstrak dengan bawaan | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Hasilkan `T` tanpa panic |
| Jembatani `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Konversi antara nilai absen dan galat bertipe |
| Propagasi pengembalian awal | `m?` | `r?` | Propagasikan `None` atau `Err(e)` ke fungsi pelingkup |
| Pemulihan tercakup | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Tangani galat terstruktur di seluruh blok |

### Indeks submodul {#submodule-index}

| Berkas | Cincin | Isinya |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Protokol operator, perbandingan, pemformatan, numerik, atomik, dan kapabilitas (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, adaptor malas, rentang, dan transduser (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, pointer mentah & pembantu alokasi |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Konstanta dan metode inheren pada `Int`, `Float`, `Bool`, `Char`, `Byte`, serta primitif bilangan bulat/titik-ambang berukuran tetap |
| `coercion.vr` | 0 | Protokol penanda koersi unifier (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Argumen proses, variabel lingkungan (`var`, `set_var`, `VarError`), status keluar, kueri platform, dan lokasi standar |
| `data.vr` | 2 | Pohon nilai dinamis mirip JSON `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, protokol konteks `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Pengurai `SemVer` Semantic Versioning 2.0.0 dan pembanding presedensi |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, pencocokan rentang sadar-prarilis |
| `glob.vr` | 2 | Pencocokan pola glob bergaya shell (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Analisis produktivitas korekursif & bisimulasi (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(pengenal)* | 2 | Generator pengenal unik (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) berada di [`core.id`](/id/docs/stdlib/id). |

## Status modul {#module-status}

Setiap modul `core.base.*` membawa status kesesuaian eksplisit yang menunjukkan apa
yang telah diverifikasi dibandingkan dengan apa yang masih bersifat parsial. Status
tersebut merupakan tabel kebenaran atas permukaan API publik modul sebagaimana diuji
oleh `core-tests/base/<module>/` baik di bawah `verum test --interp` (interpreter VBC Tingkat 0)
maupun `verum test --aot` (LLVM AOT Tingkat 1). Berkas sumber yang sama HARUS lulus
keduanya — perbedaan antara interpreter dan AOT itu sendiri merupakan kegagalan pengujian
(lihat [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
untuk kontrak penemuan pengujian).

| Status | Arti |
|---|---|
| **complete** | Semua yang disyaratkan oleh **stable**, ditambah standar cakupan yang ditetapkan oleh inventaris kesesuaian untuk peringkat tertingginya: hukum aljabar yang dikunci oleh pengujian properti, integrasi lintas-stdlib yang terverifikasi, serta temuan audit modul yang telah diselesaikan atau diarahkan. Modul **stable** naik menjadi **complete** ketika hal-hal tersebut terpenuhi — keduanya bukanlah sinonim. |
| **stable** | Setiap metode publik telah lulus pengujian kesesuaian di bawah `--interp` dan `--aot`. Hukum aljabar dikunci oleh pengujian properti menyeluruh atau berdomain besar. Integrasi lintas-stdlib telah terverifikasi. Aman untuk diandalkan di lingkungan produksi. |
| **partial** | Subkumpulan dari API publik telah lulus pengujian kesesuaian dan stabil. Sisanya dijalankan di `regression_test.vr` melalui pengujian `@ignore` yang mengunci cacat spesifik yang menghalangi cakupan penuh. Permukaan API yang tidak diabaikan aman digunakan; selebihnya didokumentasikan per modul di bawah "Cacat terbuka". |
| **regression-only** | Modul terhambat oleh cacat stdlib / tingkat bahasa di hulu (pemetaan ulang ID fungsi, pengiriman metode bawaan berbasis arsip, pelacakan generasi CBGR pada `&Text` yang dikembalikan, …). Pengujian API publik belum lulus — hanya regresi beranotasi `@ignore` yang ada untuk mengunci bentuk bug. Hindari di produksi hingga dipromosikan. |
| **undocumented** | Dokumentasi dalam referensi ini bersifat otoritatif, tetapi modul belum diarahkan melalui rangkaian kesesuaian `core-tests/`. Halaman ini merupakan cuplikan sumber dengan upaya terbaik; perilakunya mungkin menyimpang dari perilaku runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun pada baris ini yang merupakan hasil pengukuran. Berbeda dengan **undocumented**: modul SUDAH diarahkan ke `core-tests/`, tetapi belum ada hasil yang tercatat sejak pemeriksaan keaktifan (liveness check) mulai mewajibkannya. |

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — rangkaian unit, properti, dan integrasi lulus di bawah `--interp`. `Maybe<T>` mengimplementasikan `Deref`, dan `None` polos diselesaikan terhadap tipe yang diharapkan alih-alih terhadap induk mana pun yang terdaftar lebih dulu. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — rangkaian unit, properti, integrasi, blok try, dan protokol try lulus di bawah `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — pengirim (dispatcher) menyisipkan secara sebaris (inline) `Int.cmp`, `Float.cmp` (NaN dibandingkan sebagai Equal), `Bool.cmp` (false &lt; true), dan `Text.cmp`. Perbandingan melalui referensi — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — melewati jalur yang sama dengan perbandingan pada nilai. `f"{x}"` diarahkan melalui `implement Display for T` yang didefinisikan pengguna apabila tersedia. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup permukaan `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — rangkaian unit, properti, integrasi, dan agnostik-protokol lulus di bawah `--interp`, mencakup `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into`, serta `Add` hingga `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — rangkaian dasar, properti, integrasi, agnostik-protokol, dan regresi lulus di bawah `--interp`; rangkaian unit masih menyisakan sejumlah kasus tertunda yang terdokumentasi. **Transduser bekerja secara menyeluruh:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect`, dan `.compose2` berjalan melalui `.transduce(…)`, sementara `.take`, `.drop`, `.drop_while`, dan `.dedupe` berjalan melalui `.transduce_stateful(…)`. `Range.reduce_with` bekerja secara langsung; **batasan:** `reduce_with` pada penerima `Iterator` lintas-modul (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) memerlukan adaptor perantara (seperti `.map`, `.take`, `.rev`, atau `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell`, dan `LazyCell` lulus di bawah `--interp`. Mendereferensikan penjaga `RefCell` (`*rc.borrow()`) dan `LazyCell` (`*cell`) menghasilkan nilai internal secara langsung; pemanggilan metode pada nilai internal melalui penjaga `Ref` / `RefMut` memerlukan dereferensi `*` secara eksplisit. |
| `memory.vr`          | **partial** | Interpreter dan backend native menguji konstruksi `Heap<T>`, peminjaman dan mutasi muatan, transfer kepemilikan mentah, dan destruksi. [Pengujian siklus hidup Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Rangkaian kesesuaian memori](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup `panic`, `abort`, `exit`, `unreachable`, `todo`, keluarga `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult`, dan `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup argumen proses (`args`, `arg`, `args_count`), variabel lingkungan (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), pembantu status keluar, dan pengakses direktori standar (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup ADT `Data` tujuh varian (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json`, dan penelusuran jalur. Resolusi metode nilai kembalian berantai `.new().set(...).build()` masih bersifat parsial; ikat nilai `Data` yang dibangun ke variabel lokal bertipe bila diperlukan. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup pabrik `SerdeError`, `SerdeResult<T>`, dan protokol `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Pengujian bolak-balik format kawat (wire-format round-trip) dijalankan di bawah `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, kesetaraan, dan pemformatan lulus; pemformatan muatan varian dan pengiriman pemformat `Display`/`Debug` melalui `f"{...}"` masih bersifat parsial. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup `LogLevel` (`Trace`..`Error`), konstruktor `level_*()`, `LogRecord`, `LogRecordBuilder`, dan `NullLogger`. Mengakses bidang secara langsung pada nilai kembalian berantai `LogRecordBuilder.new()...build()` masih bersifat parsial; ikat rekaman yang dibangun ke variabel lokal bertipe terlebih dahulu. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup `CorecursiveCall`, `ProductivityResult`, `Observation`, dan `ObservationTrace`. Mengakses bidang bersarang secara langsung melalui `t.steps[i].payload` memerlukan pengikatan `t.steps[i]` ke variabel lokal bertipe terlebih dahulu. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, keluarga `wrapping_*` dan `saturating_*`, serta konstanta numerik (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) lulus. Metode yang dipanggil pada penerima hasil konversi (cast), `(n as Byte).count_ones()`, mempertahankan semantik tipe hasil konversinya. **Batasan:** paritas AOT konversi endianness tetap tunduk pada [batasan konversi byte](/id/docs/stdlib/intrinsics#byte-conversion-limitations); perambatan lebar melalui `saturating_add` pada bilangan bulat berukuran tetap dan pelipatan konversi yang terikat `let` masih bersifat parsial. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup `compile`, `compile_with`, dan `GlobPattern.matches_path` di seluruh `*`, `**`, `?`, kelas karakter (`[abc]`, `[a-z]`, `[!abc]`), escape, dan mode kepekaan huruf besar-kecil. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — rangkaian unit, properti, dan integrasi lulus di bawah `--interp`, mencakup protokol penanda `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike`, dan `BytewiseFfi` serta kisi koersi numerik/pembungkus. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — rangkaian unit, properti, integrasi, prelud, dan regresi lulus di bawah `--interp`, mencakup ekspor ulang prelud (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), alias tipe (`Byte`, `Bytes`, `TextResult`), konstanta versi, dan aksesibilitas `Eq`/`Ord`/`Clone`. Batasan yang diketahui: `(1..=10).sum()` inklusif dan semantik reset `take(&mut x)` masih bersifat parsial. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — rangkaian unit, properti, integrasi, dan regresi lulus di bawah `--interp`, mencakup jarak Levenshtein penuh dan terbatas, kemiripan Jaro dan Jaro-Winkler, serta `closest_text` / `closest_n`. Mengakses komponen tupel secara langsung melalui `List<(Text, Int)>[i].0` memerlukan destrukturisasi melalui variabel lokal bertipe terlebih dahulu. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Presedensi versi](#semver-semantic-versioning-2-0-0) dan akses baca-saja ke komponen versi. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Persyaratan versi](#version-requirements) untuk publikasi dan ekspresi yang diperluas. `SemVerConstraint.Comparator` mencatat komponen mana yang dihilangkan. |
| `retry.vr`           | **partial** | [Pengujian kesesuaian coba ulang (retry)](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Pembantu coba ulang mengembalikan keberhasilan pertama atau galat dari percobaan yang menghentikan operasi. Tipe galat dapat digunakan tanpa implementasi `Clone`. |

Tabel status mencerminkan cakupan kesesuaian runtime, sementara metadata sumber setiap modul (`lifecycle: Lifecycle.Definition`) mencatat siklus hidup deklarasinya di pustaka standar. Rujuk tabel di atas untuk cakupan backend saat ini.

## Coba ulang dengan backoff (`core.base.retry`) {#retry-behavior}

Cincin 2 (`data`). Mount secara eksplisit dengan `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // attempt berbasis 0
}
```

| Varian | Rumus jeda (milidetik) |
|---|---|
| `None` / `Immediate` | `0` (tanpa menunggu antar-percobaan) |
| `Linear { delay_ms }` | Konstan `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Backoff eksponensial `2.0^attempt` dengan faktor jitter `0.5`, dibatasi pada `max_ms` |

### `RetryOptions<E>` dan kombinator {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

Argumen `max_attempts` mencakup pemanggilan pertama dan harus bernilai minimal satu (diasersikan saat masuk).
`retry_with_strategy` memanggil `should_retry` dengan referensi ke galat saat ini
ketika percobaan lain masih tersedia. Hasil `false` segera mengembalikan galat
tersebut tanpa tidur. Hasil `true` tidur selama `delay_for_attempt(attempt)`
milidetik (dimulai pada indeks percobaan `0`) lalu memanggil operasi
itu lagi. Pada percobaan gagal terakhir, pembantu mengembalikan galat dari
percobaan tersebut secara langsung; `E` tidak perlu mengimplementasikan `Clone`.

Kompilasi native dari operasi coba ulang dapat gagal apabila kompiler kehilangan
konvensi pemanggilan callback selama proses spesialisasi.

## Jejak observasi {#observation-traces}

`ObservationTrace.prefix(n)` mengembalikan jejak yang dimiliki (owned) yang berisi
hingga `n` observasi pertama. Setiap observasi yang dipilih memiliki label dan teks
muatannya sendiri. Jejak sumber dapat dibaca lagi atau keluar dari cakupan sementara
prefiksnya tetap digunakan. Prefiks dengan panjang nol tidak berisi observasi apa pun.

## Permukaan pengiriman metode {#method-dispatch-surface}

Alur pengiriman metode (method dispatch) pada interpreter menggabungkan beberapa mekanisme — masing-masing
menyumbangkan kelas perilaku yang diandalkan oleh kode pengguna. Mengetahui mekanisme mana
yang aktif untuk suatu titik pemanggilan membantu mempersempit diagnostik runtime
"method not found".

| Lapisan | Apa yang dikirim | Contoh |
|---|---|---|
| **Bodi numerik terdeklarasi** | Metode numerik yang terselesaikan secara persis dengan bodi sumber mempertahankan kontrak deklarasinya sebelum pengiriman lebar primitif. | `USize` dan `UInt64` dapat mendeklarasikan tipe kembalian yang berbeda untuk nama metode yang sama. |
| **Inline Tingkat 0** | Metode primitif bawaan (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) yang ditangani oleh interpreter ketika tidak ada bodi sumber numerik terpilih yang mengambil presedensi. | `42.cmp(&43) == Less` |
| **Pencarian terkualifikasi tipe penerima** | `<TypeName>.<method>` terhadap tabel fungsi; menggunakan TypeId header heap penerima untuk memulihkan nama tipe. | `MyError.message(&err)` |
| **Fallback TypeId bawaan → nama kanonis** | Ketika penerima membawa TypeId bawaan yang dikodekan secara keras (Range/List/Map/Set/Maybe/Result/...) tetapi tidak ada `TypeDescriptor` di `self.types`, pengirim memetakan TypeId ke nama kanonis (`Range` untuk `TypeId(517)` dll.) dan mencoba pencarian ulang. | `range.collect()` di mana `range` memiliki `TypeId` rentang |
| **Penggantian tipe penerima (ketidakcocokan terkualifikasi)** | Ketika pembuatan kode (codegen) memancarkan `T.method` tetapi penerima runtime sebenarnya adalah tipe lain (penyimpangan alias/inferensi), pengirim mencoba ulang dengan `<actual>.<bare>`. | `r.is_err()` yang dihasilkan kodenya sebagai `Text.is_err` pada penerima `Result` |
| **Fallback metode default protokol** | Menelusuri `TypeDescriptor.protocols` milik penerima; untuk setiap implementasi, mencoba bodi default protokol (`<ProtocolName>.<method>`). | `err.message()` pada `MyError` pengguna yang mengimplementasikan `ErrorProtocol` tanpa menimpa `message` |
| **Auto-deref protokol Deref** | Ketika pengiriman metode gagal pada penerima heap, menelusuri rantai Deref (kedalaman terbatas 4) sambil memanggil `deref()` untuk membuka pembungkus nilai internal, lalu mencoba ulang pengiriman berdasarkan nama terkualifikasi. | `refmut.push(item)` pada `RefMut<List<T>>` |
| **Penulisan ulang `.into()` sadar tipe target** | Pada waktu codegen, `let x: T = expr.into()` ditulis ulang menjadi `T.from(expr)` apabila `T.from` ada di tabel fungsi. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Kecocokan akhiran polos unik** | Jalan terakhir ketika metode bernama polos bersifat unik di seluruh tabel fungsi (satu fungsi berakhiran `.<name>`); dilewati jika ambigu. | `it.next()` tak terkualifikasi yang terselesaikan ke satu `*.next` yang unik |

Lebar penyimpanan tipe numerik tidak menentukan deklarasi metodenya.
Misalnya, `USize.to_be_bytes` mendeklarasikan `List<Byte>`, sedangkan
`UInt64.to_be_bytes` mendeklarasikan `[Byte; 8]`. Deklarasi maju tanpa
bodi sumber mempertahankan fallback bawaan yang ada. Aturan deklarasi ini
mempertahankan kontrak kembalian dari setiap pemanggilan yang dipilih. Kontrol
LLVM/JIT sumber dan bytecode terdekode mencakup baik daftar yang dapat membesar
maupun larik tetap yang dipadatkan (packed); dukungan AOT biasa tetap tunduk pada
[batasan konversi byte](/id/docs/stdlib/intrinsics#byte-conversion-limitations).

Tabel tersebut merangkum mekanisme pengiriman; urutannya juga bergantung pada
penerima dan pemanggilan yang dipilih oleh kompiler. Metode default protokol dan
penerusan Deref menangani pemanggilan yang belum terselesaikan. Diagnostik
"method not found" dapat menandakan bahwa modul yang diperlukan belum dimuat,
implementasi protokol tidak ada, atau nama pemanggilan tidak sesuai dengan
deklarasi yang diarsipkan.

---

## `Maybe<T>` — nilai opsional {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Padanan `Option` di Verum. Digunakan di mana pun suatu nilai mungkin tidak ada.

### Konstruksi {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // atau "42".try_to_int()
```

### Pemeriksaan {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // mensyaratkan T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Pembukaan pembungkus {#unwrapping}

```verum
m.unwrap()                 // panic jika None
m.expect("must exist")     // panic dengan pesan
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // mensyaratkan T: Default
```

Jika sebuah `Maybe<&T>` berisi referensi, `expect` mengembalikan referensi tersebut.
Masa hidupnya berasal dari nilai yang tersimpan; `expect` menandai parameter pesannya
dengan `@noescape msg: &Text`, sehingga pesan galat `Text` lokal dapat keluar dari
cakupan sebelum pemanggil menggunakan referensi yang dikembalikan.

### Transformasi {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | pengikatan monadik (`flat_map` disediakan sebagai alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Lapisan mana pun yang tidak ada menghasilkan `None`. |

### Penggabungan {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // eksklusif: Some/None atau None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Interoperabilitas Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutasi {#mutating}

```verum
m.take()                       // -> Maybe<T>, meninggalkan *self = None
m.replace(value)               // -> Maybe<T>, mengatur *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Referensi yang tersimpan mempertahankan referen aslinya melintasi `take()`. Jika Anda memasukkan kembali sumber daya afin ke dalam slot tersebut, penjatuhan (dropping) `Maybe` akan menjalankan destruktor sumber daya itu sekali.

### Iterasi {#iteration}

```verum
for x in m.iter() { ... }       // 0 atau 1 elemen
for x in m.iter_mut() { ... }
```

### Pembantu tingkat modul {#module-level-helpers}

`collect_maybe` mengonsumsi `ConsumingIterator<Item = Maybe<T>>`. Fungsi ini
mengembalikan `None` pada item pertama yang tidak ada. Kursor kosong menghasilkan
`Some` dengan daftar kosong. `flatten_maybe_iter` mengonsumsi kursor sejenis
hingga habis, melewati item yang tidak ada, dan mempertahankan urutan nilai yang ada.
Berikan `items.into_iter()` untuk mentransfer daftar ke salah satu pembantu.

`flatten_maybe(&items)` meminjam `List<Maybe<T>>` dan mengkloning setiap elemen
yang ada ke dalam daftar keluaran. Fungsi ini mensyaratkan `T: Clone`.

### Operator `?` {#operator}

Di luar `try` lokal, `?` menyebarkan `None` dari fungsi atau closure
terdekat yang mengembalikan `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // mengembalikan None lebih awal
    Maybe.Some(text.slice(0, space))
}
```

### Jebakan — menelan nilai secara tidak sengaja {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` membuang informasi bahwa nilai tersebut tidak ada.
Ketika ketiadaan nilai dapat menandakan sebuah bug, utamakan `expect` (dengan
pesan yang tepat) agar panic membawa nilai diagnostik.

---

## `Result<T, E>` — nilai yang dapat gagal {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Tipe galat kanonis. Berdasarkan konvensi, `E` adalah tipe jumlah (sum type) galat khusus
(`type ParseError is …`) atau, untuk kode cepat, `Text`.

### Konstruksi {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Pemeriksaan {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Konversi {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Pembukaan pembungkus {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; panic pada Err |
| `r.unwrap_err()` | T: Debug; panic pada Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; tidak mengikat pinjaman yang dikembalikan ke `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; tidak mengikat pinjaman yang dikembalikan ke `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformasi {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap pada Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap pada Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Kedua lapisan dari `Result` bersarang harus menggunakan tipe galat yang sama untuk memanggil `flatten()`. Galat dari salah satu lapisan diteruskan tanpa perubahan.

### Peminjaman & pemeriksaan {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // penerusan dengan efek samping pada Ok
r.inspect_err(|e| log(e))  // penerusan dengan efek samping pada Err
```

### Iterasi {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elemen pada Err, 1 pada Ok
for v in r.iter_mut() { ... }
```

### `Error` (penampung serbaguna ringan) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Mengimplementasikan `Debug + Display + Describable + Eq + Clone`. Berguna sebelum
memperkenalkan hierarki galat bertipe. Gantilah dengan tipe jumlah (sum type) galat khusus
(`type MyError is | NotFound | Timeout(Duration)`) setelah mode kegagalannya stabil.

### Operator `?` {#operator-1}

Di dalam fungsi atau closure yang mengembalikan `Result<_, E>`, `?` membuka
pembungkus `Ok` atau, di luar `try` lokal, mengembalikan galat lebih awal.
Operan dengan tipe galat `F` mensyaratkan `E: From<F>` ketika konversi diperlukan;
galat yang dikembalikan adalah `E.from(error)`. Petunjuk tipe bidang rekaman
dan ekspresi lainnya tidak mengubah tipe kembalian dari pemanggil yang melingkupinya.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Jebakan — `unwrap` di dalam pustaka {#pitfall-unwrap-in-libraries}

`unwrap` wajar digunakan dalam pengujian dan prototipe. Dalam kode pustaka,
utamakan `?` dan biarkan pemanggil yang memutuskan. `expect("invariant: …")`
dapat diterima apabila Anda dapat menjelaskan secara jelas mengapa panic
adalah satu-satunya respons yang masuk akal.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Hasil dari `cmp`. Primitif pengurutan total.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // rantai leksikografis
o.then_with(|| compute())   // rantai malas (lazy)
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // urai dari -1/0/1
```

Idiom perbandingan leksikografis:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` dan `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Protokol di balik `?`. Anda jarang menulisnya secara langsung, tetapi protokol ini
menggerakkan tipe pengembalian dini kustom:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` memisahkan keluaran yang berhasil dari residu kegagalan.
Untuk pengembalian dini, tipe kembalian dari fungsi atau closure terdekat yang
melingkupinya harus menyediakan konversi `FromResidual` yang sesuai.
Mengimplementasikan `Try` untuk suatu operan saja tidak menyediakan konversi tersebut.

Pustaka standar mendeklarasikan konversi kegagalan ini di
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
dan [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operan | Tipe kembalian pemanggil | Kegagalan yang disebarkan | Batas yang diperlukan |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; galat dibuang | — |

Sebuah `try` di dalam pemanggil yang sama menyediakan batas pemulihan lokal.
Closure bersarang mempertahankan tipe kembalian dan penanganannya sendiri; mereka
tidak mewarisi cakupan pemulihan dari pemanggil yang melingkupinya. Lihat
[pemanggil bersarang dan pemulihan](/id/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) adalah tipe dasar (bottom type); tipe ini dapat dikoersi ke
tipe apa pun. Dikembalikan oleh `panic`, `exit`, perulangan tak terbatas, dll.

---

## Protokol operator {#operator-protocols}

Mengimplementasikan protokol berikut membuat tipe Anda bekerja dengan sintaks
yang sesuai. Dari `protocols.vr`:

| Protokol | Sintaks | Metode |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (penanda) | memperluas `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (dapat diurutkan) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | hashing | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | salinan implisit | memperluas `Clone`; penanda saja |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | keluar cakupan | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | aritmetika | analog |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bitwise | analog |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | penugasan majemuk di tempat |
| `Length` | `len(x)`, `is_empty(x)` | protokol panjang wadah + pembantu UFCS |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-deref | `deref(&self) -> &Self.Target` |
| `DerefMut` | auto-deref dapat diubah | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | varian yang dapat gagal | dengan tipe terkait `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | peminjaman kunci hash | `borrow(&self) -> &B` |

Penetapan seperti `target = source.clone()` memeriksa apakah nilai sebelumnya boleh dibuang. Untuk tetap memegang kepemilikan nilai tersebut, panggil `core.base.memory.replace(&mut target, replacement)` dan gunakan hasilnya; pemanggilan `@intrinsic("replace", slot, replacement)` secara langsung memberlakukan pemeriksaan asal-usul penulisan slot, slot mutabel eksklusif, pengetikan pengganti, pinjaman pemanggilan, konsumsi afin, dan pemeriksaan asal muatan lama yang sama. Untuk buffer `Text` yang sudah ada, `target.clone_from(&source)` menggunakan kembali alokasinya apabila kapasitasnya mencukupi.

Mengkloning `TypeId` mempertahankan pengenal 64-bit secara utuh.
Hal ini juga memenuhi batas `Clone` elemen pada `List<TypeId>`.
Tuple beraritas 2, 3, dan 4 — `(A, B)`, `(A, B, C)`, dan `(A, B, C, D)` —
mengimplementasikan `PartialEq`, `Eq`, dan `Clone` apabila semua tipe komponennya juga demikian.

### Protokol numerik {#numeric-protocols}

| Protokol | Induk | Arti |
|---|---|---|
| `Zero` | — | Identitas aditif: `zero()` dan `is_zero()` |
| `One` | — | Identitas multiplikatif: `one()` dan `is_one()` |
| `Numeric` | `Copy + Sized` | Aritmetika bilangan bulat primitif dan titik-ambang |
| `SignedNumeric` | `Numeric` | Aritmetika bertanda |
| `Integer` | `Numeric` | Aritmetika bilangan bulat, termasuk bilangan bulat 128-bit |
| `SignedInteger` | `Integer` | Aritmetika bilangan bulat bertanda |
| `Atomic` | `Copy + Sized` | Representasi yang diizinkan oleh operasi atomik |

`Integer` tidak menyiratkan `Atomic`. Operasi aritmetika dan bitwise atomik
generik mensyaratkan kedua batas, `T: Atomic + Integer`. Dukungan target tetap
terpisah: gunakan `target_has_atomic<T>()` untuk target eksekusi yang dipilih.

### Protokol kapabilitas {#capability-protocols}

| Protokol | Arti |
|---|---|
| `Sized` | Kapabilitas tata letak tetap eksplisit |
| `Send` | Aman untuk dipindahkan antar-thread |
| `Sync` | Aman untuk berbagi `&Self` antar-thread |
| `Unpin` | Tidak disematkan (pinned) secara struktural |
| `Any` | Identitas tipe runtime melalui `type_id(&self) -> TypeId` |

`Send` dan `Sync` diturunkan secara otomatis; pilih keluar (opt out) dengan
`!Send` / `!Sync` di batas generik (`fn f<T: Send + !Sync>(x: T)`).

Implementasi `Sized` dideklarasikan bersama tipe primitif. Sebuah rekaman
tidak memperoleh protokol ini hanya karena bidang-bidangnya memiliki ukuran
yang diketahui.

### Protokol galat {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementasi yang disediakan stdlib {#implementations-the-stdlib-provides}

| Protokol | Untuk |
|---|---|
| `Numeric` | setiap bilangan bulat primitif + setiap `Float*` |
| `Integer` | setiap bilangan bulat primitif |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | bilangan bulat primitif 8-, 16-, 32-, dan 64-bit, aliasnya, dan `Bool`; mengecualikan bilangan bulat 128-bit |
| `Hasher` | `DefaultHasher` (berbasis FxHash, inti `wrapping_mul`) |

`Hasher` kustom mengimplementasikan `write_byte` untuk memperbarui keadaannya
dan `finish` untuk membaca nilai hash. `write` bawaan memproses irisan byte
secara berurutan. `write_int` bawaan memasukkan seluruh delapan byte dalam
urutan little-endian. Implementasi massal dapat mengkhususkan `write` sambil
tetap mempertahankan hasil dari pemanggilan `write_byte` berturut-turut.

### Tripel Display + Debug + Eq — kontrak tipe galat {#the-display-debug-eq-triple-error-type-contract}

Setiap tipe stdlib publik yang namanya berakhiran `Error` (dan setiap tipe
mesin-keadaan / status / hasil yang nilainya melintasi batas modul)
mengimplementasikan **ketiganya**: `Display`, `Debug`, dan `Eq`.
Kontrak ini diberlakukan di sekitar 280 tipe galat stdlib yang mencakup
async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Mengapa ketiganya:

  * **`Display`** — pesan yang menghadap pengguna dan diarahkan melalui `print(...)`,
    `panic(...)`, perender galat, baris log, badan galat protokol jaringan.
    Pesan berhuruf kecil / sentence-case; tanpa nama simbol internal.
    mis. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — muatan log terstruktur yang diarahkan melalui `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, serialiser cuplikan (snapshot), dump ramah-gdb.
    Representasi berbentuk simbol yang melakukan round-trip kembali ke
    konstruktor sumber literalnya. mis. `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — disiplin pengujian pola: `assert_eq(err, ExpectedKind)`
    dalam pengujian, `if err == NetworkError.Timeout { … }` dalam logika coba ulang,
    `Set<MyError>` dalam alur kerja deduplikasi.

Resep berdasarkan bentuk tipe galat (empat pola kanonis):

```verum
// Pola 1 — Semua varian unit. Pembantu tag-int menghindari
// kebingungan tipe-jalur yang mengganggu match bentuk pasangan pada tipe
// varian tunggal.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Pola 2 — Campuran varian unit + bermuatan. Pasangan match langsung
// dengan penamaan ulang bidang pada lengan muatan; jatuhan lintas-varian.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Pola 3 — Tipe unit varian tunggal. Eq trivial; secara sengaja
// menghindari bentuk `(SoleVariant, SoleVariant) => true` yang dibaca
// pemeriksa tipe sebagai pencarian tipe-jalur untuk nama varian polos.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Pola 4 — Galat berbentuk rekaman dengan banyak bidang. Bandingkan
// setiap bidang; kesetaraan struktural.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Kapan **tidak** menambahkan `Eq`:

  * Galat membungkus objek protokol (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Protokol `Error` secara sengaja
    tidak memperluas `Eq` — membandingkan dua objek protokol melalui teks
    `.message()` akan menjadi kebocoran oracle yang menyamar sebagai kesetaraan
    struktural. Tunda Eq dengan komentar rasional sebaris.

  * Galat membawa muatan bertipe `Span` (atau tipe lain apa pun yang
    implementasi Eq-nya tidak stabil / bergantung posisi) dan perbandingan
    span struktural akan memunculkan negatif palsu di antara penguraian ulang.
    Bandingkan bidang-bidang yang bermakna saja dan dokumentasikan penghilangan tersebut.

---

## `Iterator` dan adaptor {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ metode bawaan
}
```

### Metode pengonsumsi (terminal) {#consuming-methods-terminal}

`collect<C>()` bawaan mengonsumsi kursor dan memanggil implementasi `C.from_iter`
yang dipilih. Sebuah deque mempertahankan urutan di mana kursor menghasilkan
item-itemnya. Misalnya, mengumpulkan 12, 40, dan 21 ke dalam `Deque<Int>`
menghasilkan nilai-nilai tersebut dalam urutan itu. Koleksi referensi dapat
hidup melampaui kursornya apabila referen aslinya tetap hidup. Pabrik yang
menyimpan item tidak dapat mengembalikan referensi ke bidang dari kursor yang
dikonsumsi. Pabrik yang mengabaikan kursor dapat mengembalikan koleksi kosongnya
sendiri.

`last()` mengonsumsi kursornya. Kursor kosong mengembalikan `Maybe.None`. Untuk
daftar seperti `[8, 13]`, `list.iter().last()` mengembalikan referensi ke
elemen terakhir, 13. Daftar tersebut harus tetap hidup selama referensi itu
digunakan. Kursor kustom juga dapat mengembalikan referensi yang diterimanya
dari pemanggilnya. Referensi ke dalam penyimpanan yang dimiliki oleh kursor
yang dikonsumsi tidak dapat hidup melampaui pemanggilan. Fungsi generik dapat
meneruskan operasi ini melintasi batas modul. Pemanggil harus menjaga agar
penyimpanan yang memasok elemen terakhir tetap hidup.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

`fold(initial, step)` bawaan mengembalikan `initial` untuk kursor kosong.
Untuk setiap item, ia memanggil `step` dengan akumulator saat ini dan item
tersebut, lalu membawa nilai yang dikembalikan ke pemanggilan berikutnya. Oleh
karena itu, sebuah fold dapat mengembalikan referensi dari akumulator awal,
sebuah item, atau nilai yang ditangkap oleh callback. Penyimpanan yang memasok
referensi tersebut harus tetap hidup selama hasilnya digunakan.

Untuk kursor bertipe `OneItem` yang menghasilkan referensi yang dipasok oleh
pemanggilnya, fold ini memilih item terakhir.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

`reduce(step)` bawaan memanggil `next()` sekali. Jika kursor kosong, hasilnya
adalah `Maybe.None`. Jika tidak, ia meneruskan item pertama dan `step` ke
`fold` milik kursor dan mengembalikan `Maybe.Some` dari hasilnya. Kursor yang
mengimplementasikan `fold` miliknya sendiri mengontrol bagaimana item-item
sisanya digabungkan.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

`try_fold(initial, step)` bawaan mengembalikan `Result.Ok(initial)` untuk
kursor kosong. Langkah yang berhasil memasok akumulator berikutnya. Pada
`Result.Err` pertama, metode ini segera mengembalikan galat tersebut tanpa
meminta item lain. Suatu galat dapat membawa referensi dari sebuah item apabila
referennya hidup melampaui hasil yang dikembalikan.

`partition(predicate)` bawaan membuat dua akumulator dengan `Default.default()`.
Akumulator pertama menerima item yang memenuhi predikat. Yang kedua menerima
item sisanya. Setiap item yang diterima ditambahkan dengan `extend_one`.

`unzip()` bawaan memulai dua akumulator dengan `Default.default()`. Untuk
setiap pasangan, ia memanggil `extend_one` pada akumulator kiri dengan nilai
pertama dan pada akumulator kanan dengan nilai kedua. Kedua akumulator menerima
item-itemnya sesuai urutan kursor.

Fungsi bebas `unzip(cursor)` mengembalikan dua daftar. Fungsi ini melakukan poll
terhadap kursor secara langsung dan memindahkan setiap komponen ke dalam
daftarnya sesuai urutan masukan. Pemanggilan `cursor.unzip()` menggunakan
implementasi yang dipilih untuk kursor tersebut. Untuk kursor daftar pemilik
atas pasangan seperti `(Int, &Int)`, daftar pertama berisi bilangan bulat dan
daftar kedua berisi referensi aslinya. Referennya harus tetap hidup selama
referensi tersebut digunakan.

`try_collect()` bawaan memanggil `extend_one` untuk setiap item `Result.Ok` dan
mengembalikan akumulator dalam `Result.Ok` ketika kursor habis. Pengumpulan
berhenti pada galat pertama. Nilainya dikembalikan dalam `Result.Err`.

`sum()` bawaan dimulai dengan `Self.Item.zero()` dan menjumlahkan setiap item
secara berurutan. `product()` bawaan dimulai dengan `Self.Item.one()` dan
mengalikan setiap item secara berurutan. Kursor kosong mengembalikan identitas
yang sesuai. Kedua metode memanggil `next()` secara langsung, termasuk pada
kursor yang menimpa `fold`.

Bawaan `sum_by(map)` dan `product_by(map)` memanggil `map` sekali dengan
referensi bersama ke setiap item, sesuai urutan kursor. Keduanya dimulai dengan
identitas aditif atau multiplikatif dari tipe hasilnya. Untuk kursor yang
menghasilkan 4, 3, 2, 1, pemeta di bawah memberikan jumlah 14 dan hasil kali 120.
Kursor bilangan bulat kosong masing-masing menghasilkan 0 dan 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Pemeta dapat meneruskan referensi yang sudah tersimpan di dalam item apabila
referennya hidup melampaui hasilnya. Referensi ke bidang milik item sementara
itu sendiri tidak dapat lolos dari pemanggilan. Rekaman akumulator kustom yang
membawa referensi bersama dapat memicu galat destruksi bertipe di dalam
interpreter selama `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> sembarang C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (berhenti singkat pada false)
.any(|x| pred(x))        // -> Bool (berhenti singkat pada true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Predikat yang diteruskan ke `try_find` meminjam setiap item sekali, sesuai urutan
masukan. Hasil `true` mengembalikan `Result.Ok(Maybe.Some(item))`. Ketika
kursor habis, hasilnya adalah `Result.Ok(Maybe.None)`. Galat pertama menghentikan
pencarian. Suatu galat dapat membawa referensi yang sudah tersimpan di dalam
item selama targetnya tetap hidup. Kompiler menolak galat yang meminjam bidang
sebaris (inline) dari item sementara, meskipun pemanggil langsung membaca galat
tersebut.

Metode ekstrem hasil tunggal mengembalikan item pertama dengan nilai atau kunci
pemenang. Kursor kosong mengembalikan `Maybe.None`. Singleton mengembalikan
itemnya tanpa memanggil pembanding atau fungsi kunci. Pada setiap item
berikutnya, `min_by` dan `max_by` meneruskan kandidat terlebih dahulu dan
pemenang saat ini kedua. Metode berkunci menghitung kunci dari kedua item
tersebut untuk perbandingan.

Sebagai contoh, pertimbangkan lima rekaman dengan kunci 2, 1, 4, 1, 4, dalam
urutan tersebut. Dengan kunci-kunci tersebut sebagai pengurutan biasa, `min()`
mengembalikan rekaman kedua dan `max()` mengembalikan rekaman ketiga. Pembanding
yang mengurutkan kunci dari terbesar ke terkecil membalik hasil tersebut.
Pembanding berjalan empat kali atas kelima rekaman ini.

Sebuah kursor dapat menghasilkan rekaman yang berisi referensi ke data eksternal.
Metode ekstrem dapat mengembalikan rekaman tersebut apabila referennya hidup
melampaui hasilnya. Pemeriksa tipe menolak pengembalian item yang meminjam
bidang dari kursor yang dikonsumsi itu sendiri.

`List<Int>.iter()` menghasilkan `&Int`, sehingga fungsi kunci untuk kursor ini
menerima `&&Int`. Dereferensikan dua kali untuk membandingkan bilangan bulatnya.
Pada daftar di bawah ini, `low` bernilai 1 dan `high` bernilai 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Pembanding untuk kursor yang sama mengambil dua argumen `&&Int`. Misalnya,
`l.iter().min_by(|a, b| (*(*a)).cmp(*b))` membandingkan bilangan bulat yang
mendasarinya dan mengembalikan referensi ke dalam `l`. Daftar tersebut harus
hidup melampaui referensi itu.

Pada iterator berujung ganda (double-ended), `items.rev().fold(initial, combine)`
memanggil `items.rfold(initial, combine)`. Di arah sebaliknya,
`items.rev().rfold(initial, combine)` memanggil `items.fold(initial, combine)`.
Iterator terbalik meneruskan nilai awal dan callback ke metode yang dipilih.
Untuk iterator atas digit 1, 2, 3 dengan fold bawaan, melakukan fold pada
iterator terbalik dengan nilai awal 0 dan callback `|acc, digit| acc * 10 + digit`
menghasilkan 321.

Bawaan `is_sorted()`, `is_sorted_by(compare)`, dan `is_sorted_by_key(key)`
berhenti pada pasangan pertama yang tidak berurutan. Iterator kosong dianggap
terurut. Pembanding menerima item yang lebih awal terlebih dahulu. Fungsi kunci
berjalan pada kedua item dari setiap pasangan yang berdekatan, sehingga untuk
masukan `1, 3, 2` fungsi itu melihat `1, 3, 3, 2`. Bawaan
`is_partitioned(predicate)` berhenti pada item cocok pertama yang mengikuti
item tidak cocok.

Bawaan `min_max_by_key(f)` membandingkan kunci yang di-cache melalui metode
`Ord.cmp`-nya. Kunci yang setara mempertahankan item pertama sesuai urutan
masukan. Untuk kursor tidak kosong, ia memanggil `f` dua kali pada item pertama
dan sekali pada setiap item berikutnya. Kursor kosong tidak memanggil `f`.
Referensi apa pun dalam kunci yang di-cache harus tetap valid selama kursor
melaju. Untuk rekaman dengan bidang `score: &Int` dan `serial: Int`, kunci yang
berisi `reading.score` mempertahankan referensi aslinya. Pencarian menolak kunci
yang berisi `&reading.serial` karena ia dapat mempertahankan kunci tersebut
setelah item dijatuhkan.

Bawaan `min_max()` menemukan kedua ekstrem dalam satu penelusuran. Untuk
bilangan bulat 7, 2, 6, 9, 1, 4, ia mengembalikan `Maybe.Some((1, 9))`. Kursor
yang hanya berisi 7 mengembalikan `Maybe.Some((7, 7))`, dan kursor kosong
mengembalikan `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Metode adaptor (malas — mengembalikan iterator baru) {#adapter-methods-lazy-return-new-iterators}

Membangun cycle memanggil `clone()` milik kursor dan menyimpan kursor asli
bersama salinannya. Suatu kursor dapat menyalin referensi ke data eksternal.
Jika clone-nya mengambil alamat dari bidang sebaris milik kursor asli, kompiler
menolak konstruksinya. Langkah restart generik gagal dalam pemeriksaan tipe
ketat ketika menggantikan kursor yang aktif.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — item luar mengimplementasikan IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — menghasilkan (Int, Item)
.peekable()                   // PeekableIter — menambahkan .peek()
.dedup()                      // DedupIter — menghapus kesetaraan berurutan
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — penerusan dengan efek samping
.fuse()                       // FuseIter — None tetap None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — kelompok tak tumpang tindih hingga n
.windows(n)                   // WindowsIter — jendela geser
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — menghasilkan (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — berhenti pada None
.by_ref()                     // ByRef — iterasi tanpa mengonsumsi
```

`take_while` menjatuhkan item pertama yang gagal memenuhi predikatnya dan
berakhir di situ. Metode ini juga berakhir jika sumbernya mengembalikan
`Maybe.None`. `skip_while` menghasilkan item pertama yang gagal memenuhi
predikatnya dan setiap item berikutnya. Akhir sementara saat melewati item
membiarkan predikat tetap aktif.

`successors(first, f)` menghasilkan elemen dimulai dari `first`. Pada setiap
langkah, ia memanggil `f` sekali dengan referensi bersama ke elemen saat ini,
menyimpan penerusnya, dan menghasilkan elemen saat ini berdasarkan nilai.
Benih (seed) yang kosong tidak menghasilkan elemen apa pun. Poll selanjutnya
pada kursor yang sudah habis tidak memanggil callback. Menjatuhkan kursor yang
terkonsumsi sebagian akan menjatuhkan elemennya yang tertunda. Penerus dapat
membawa referensi yang sudah tersimpan di pendahulunya selama targetnya hidup.

`dedup()` menghasilkan item pertama dari setiap rangkaian nilai setara yang
berurutan. Metode ini menyimpan klon untuk perbandingan dan menjatuhkan setiap
item yang dilewati. Setelah satu item dihasilkan, batas ukuran bawahnya adalah
nol karena setiap item yang tersisa bisa saja sama dengan item yang disimpan.

`pairwise()` melakukan poll terhadap sumbernya sekali saat konstruksi. Setiap
pasangan berisi item sebelumnya yang disimpan dan item berikutnya dari sumber.
Kursor menyimpan klon dari item berikutnya itu untuk pasangan berikutnya. Sumber
yang kosong dan beritem tunggal tidak menghasilkan pasangan.

`map_while(f)` berakhir pada hasil kosong pertama dari sumber atau callback.
Poll berikutnya tetap kosong dan tidak pernah memanggil sumber atau callback
lagi.

Ketika `chain` mencapai akhir kursor pertamanya saat bergerak maju, ia menjatuhkan
kursor tersebut dan melanjutkan dengan yang kedua. Dari belakang, ia melakukan
poll terhadap kursor kedua terlebih dahulu. `fuse` menjatuhkan kursor internalnya
pada poll kosong pertama dari kedua ujung. Poll berikutnya tetap kosong.

`peekable().peek()` meminjam item berikutnya dan `peek_mut()` memungkinkan
pemanggil mengubahnya. Intipan berulang menggunakan kembali item yang sama.
Pemanggilan `next()` berikutnya mengambil item yang di-cache dengan nilainya
saat ini. Poll kosong juga di-cache. Setelah `next()` mengirimkan hasil kosong
tersebut, poll selanjutnya melanjutkan kursor yang mendasarinya. Menjatuhkan
adaptor menjatuhkan item apa pun yang masih ada dalam cache-nya.

`chunks(n)` memindahkan item berurutan ke dalam daftar berisi hingga `n` elemen.
Metode ini menghasilkan kelompok parsial terakhir sekali. Setelah sumber
pertama kali mengembalikan `Maybe.None`, kursor tetap habis. Ukurannya harus
positif.

Gunakan `windows(n)` untuk membaca kelompok tumpang tindih berisi `n` item dari
kursor yang tipe itemnya mengimplementasikan `Clone`. Setiap jendela penuh
mengkloning elemen-elemennya ke dalam daftar baru. Setelah jendela pertama,
setiap item sumber baru memajukan jendela satu posisi. Sumber yang lebih pendek
dari jendela menghasilkan `Maybe.None`.

`zip_longest(other)` melakukan poll terhadap kedua kursor secara independen.
Setelah satu sisi berakhir, posisinya pada setiap pasangan berikutnya adalah
`Maybe.None`. Kursor yang digabungkan berakhir ketika kedua sisi selesai.

`step_by(n)` menghasilkan item pertama dan menjatuhkan item yang dilewatinya
di antara hasil. `inspect(f)` meminjamkan setiap item yang dihasilkan ke callback
sekali, dalam urutan pembacaan pemanggil. Pemanggil menerima item yang sama
setelah callback kembali.

`cloned()` memanggil `Clone.clone` milik item sekali untuk setiap referensi
yang dihasilkan dari kedua ujung. Poll kosong melewatkan pengkloningan.
`cycle()` menyimpan klon dari kursor awalnya. Ketika kursor saat ini berakhir,
ia menjatuhkan kursor tersebut dan melakukan poll terhadap klon baru sekali.
Jika poll itu kosong, pemanggilan mengembalikan `Maybe.None`.

`enumerate().next_back()` membaca panjang pasti kursor internal sebelum
melakukan poll bagian belakangnya, termasuk pada kursor kosong. Pembacaan mundur
mempertahankan indeks berbasis nol yang sama dengan pembacaan maju.

`scan(state, f)` memanggil `f` ketika kursor internal menghasilkan item.
Callback dapat mengubah keadaan yang tersimpan dan mengembalikan `Maybe.None`.
Poll berikutnya berlanjut dari keadaan yang telah diperbarui.

`filter(predicate)` menguji item hingga menemukan satu untuk dihasilkan.
Predikat menerima referensi bersama ke setiap item yang dikunjunginya. Pada
kursor berujung ganda, `next_back()` menguji item dalam urutan terbalik.

Ketika kursor internal berujung ganda dan memiliki ukuran pasti,
`take(n).next_back()` menghasilkan item terakhir yang tersisa dalam `n` item
pertama. Metode ini menjatuhkan item apa pun di luar prefiks tersebut sebelum
kembali. Jika `skip(n)` menemui `Maybe.None` saat melewati, poll tersebut
dihitung ke arah `n`. Pemanggilan berikutnya melanjutkan dengan sisa hitungan
lewati.

`flat_map(f)` membaca setiap kursor yang dikembalikan oleh `f` secara berurutan.
Callback berjalan sekali per item luar yang dicapai. Ia membaca item luar
berikutnya setelah kursor dalam saat ini pertama kali mengembalikan
`Maybe.None`. Ketika kursor luar bersifat fused, kursor hasilnya juga bersifat
fused.

`flatten()` memanggil `into_iter()` pada setiap item luar dan menghasilkan item
dalam secara berurutan. `Maybe.None` pertama dari kursor dalam mengakhiri
kursor tersebut. Kursor luar yang fused membuat kursor yang diratakan bersifat
fused bahkan ketika kursor dalamnya dapat melanjutkan setelah `Maybe.None`.

Kursor yang dikembalikan oleh `intersperse(separator)` mengkloning pemisah yang
disimpannya sekali di antara setiap pasang item berurutan.
`intersperse_with(make_separator)` memanggil pabrik yang dipasok pada posisi
yang sama. Masukan kosong dan beritem tunggal tidak menggunakan pemisah. Kedua
adaptor membaca item berikutnya sebelum menghasilkan pemisah dan menyimpan item
tersebut untuk pemanggilan berikutnya.

`interleave` membaca dari kursor pertama, lalu yang kedua, bergantian selama
keduanya menghasilkan item. Ketika satu kursor habis, kursor lainnya memasok
item yang tersisa. Dua kursor fused dengan tipe item yang sama menghasilkan
kursor fused. Misalnya, menyelingi `1, 2, 3` dengan `7` menghasilkan `1, 7, 2, 3`.

### Rantai idiomatik {#idiomatic-chains}

```verum
// jumlah kuadrat dari bilangan ganjil di 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// bilangan prima pertama > 1000
let p = count_from(1001).find(|n| is_prime(n));

// hapus duplikat daftar terurut dan gabungkan dengan koma
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// hasilkan Map<Int, List<Text>> yang dikelompokkan berdasarkan panjang
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Transduser (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Transduser menyusun transformasi urutan secara independen dari sumber atau akumulator yang mendasarinya, dieksekusi dalam satu lintasan dengan fungsi langkah polimorfik rank-2 (`fn<R>(...)`). Keempat tipe tersebut — beserta konstruktor `Continue` dan `Reduced` — diekspor ulang dari `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Metode: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* transformasi langkah polimorfik rank-2 */ };
public type StatefulTransducer<A, B, S> is { /* status awal + transformasi rank-2 berstatus */ };
```

#### Pabrik transduser tanpa status dan berstatus (modul `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Pabrik | Tipe hasil | Perilaku |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Membungkus transformasi langkah rank-2 kustom. |
| `Transducer.identity()` | `Transducer<A, A>` | Meneruskan semua elemen tanpa perubahan. |
| `Transducer.map(f)` | `Transducer<A, B>` | Menerapkan `f: fn(A) -> B` ke setiap elemen. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Mempertahankan elemen ketika `pred(&item)` bernilai `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Memetakan dengan `f: fn(A) -> Maybe<B>` dan membuang `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Meneruskan elemen selama `pred(&item)` terpenuhi, lalu memberi sinyal `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Memanggil `f(&item)` tanpa mengubah aliran. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Menyusun `first: Transducer<A, B>` kemudian `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Melakukan fold `List<Transducer<A, A>>` dari kiri ke kanan. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Menghasilkan paling banyak `n` elemen lalu berhenti lebih awal. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Melewati `n` elemen pertama. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Melewati elemen awal yang memenuhi `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Membuang duplikat berurutan (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Memasangkan setiap elemen dengan indeks berbasis nolnya. |

Transduser berstatus kustom dapat dibangun dengan `StatefulTransducer.new(initial, transform)` dan dibongkar dengan `into_parts()`. Jalankan transduser melalui `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (berhenti singkat pada `ReduceResult.Reduced`; perhatikan bahwa penerima `Iterator` lintas modul saat ini memerlukan adaptor perantara sebelum memanggil `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Jebakan — menggunakan kembali iterator yang sudah dikonsumsi {#pitfall-re-using-a-consumed-iterator}

Iterator hanya untuk sekali pakai kecuali mengimplementasikan `Clone`. Gunakan
`.by_ref()` ketika Anda ingin mengonsumsi sebagian iterator saja dan tetap
melakukan iterasi nanti.

### Konstruktor iterator dan adaptor balik {#iterator-constructors-and-reverse-adapter}

`core.base` mengekspor ulang konstruktor dan tipe iterator mandiri dari
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors`, serta
adaptor balik dua arah `Rev`.

---

## Sel (mutabilitas internal) {#cells-interior-mutability}

### `Cell<T>` — berbasis salinan, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // mensyaratkan T: Clone
c.replace(100);      // mengembalikan nilai lama
c.take();            // mengembalikan nilai, meninggalkan Default (T: Default)
c.update(|v| v + 1); // terapkan fungsi di tempat
```

### `RefCell<T>` — diperiksa pinjamannya saat runtime, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panic jika ada pinjaman aktif
    w.push(1);
}
{
    let r = rc.borrow();           // panic jika ada pinjaman mutabel aktif
    print(f"{r.len()}");
}

// Varian tanpa panic:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("diperebutkan"),
}
```

### `OnceCell<T>` — tulis-sekali {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — komputasi malas {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // menghitung pada pemanggilan pertama, lalu men-cache
```

### Implementasi protokol {#protocol-implementations}

| Tipe | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutabilitas internal) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutabilitas internal) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | ya | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` dan `RefCell` secara sengaja **menghilangkan `Hash`** — mutabilitas
internal akan memungkinkan nilai yang dikandung (dan dengan demikian nilai hash-nya)
berubah di antara penyisipan dan pencarian dalam `Map<Cell<T>, V>`, sehingga
merusak invarian map. `OnceCell<T>` bersifat tulis-sekali: setelah
`set()` berhasil, baik `Eq` maupun `Hash` melihat nilai yang sama selamanya,
sehingga invarian Hash–Eq terjaga dan `Map<OnceCell<T>, V>` bersifat sah (sound).

`Display` untuk `Cell` / `OnceCell` mendelegasikan secara transparan ke
`Display` nilai internalnya; pembungkusnya tidak terlihat pada perenderan yang
menghadap pengguna. `Display` untuk `RefCell` melakukan hal yang sama ketika
tidak ada pinjaman mutabel yang aktif dan beralih ke sentinel `<borrowed>`
jika sebaliknya (karena memberikan pinjaman bersama untuk `fmt` secara bersamaan
dengan pinjaman mutabel akan melanggar pemeriksaan peminjaman dinamis; mencetak
sentinel lebih baik daripada mengalami panic di dalam mekanisme pemformat).

Untuk padanan aman-thread, lihat [`core.sync`](/id/docs/stdlib/sync) (`AtomicInt`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Tipe | Semantik |
|---|---|
| `Heap<T>` | alokasi heap unik; dilacak CBGR |
| `Shared<T>` | penghitungan referensi atomik; `Send + Sync` jika `T: Send + Sync` |
| `Weak<T>` | referensi non-pemilik ke `Shared<T>` (memutus siklus) |
| `Cow<T>` | clone-on-write — dipinjam `&T` hingga Anda memanggil `.to_mut()` |
| `Pin<T>` | membungkus nilai dan menyediakan akses bersama kepadanya |
| `ManuallyDrop<T>` | membungkus `T` untuk mencegah drop otomatis |
| `MaybeUninit<T>` | membungkus memori yang mungkin belum diinisialisasi; inisialisasi aman |

### `Heap<T>` {#heap}

Sebuah `Heap<T>` memiliki satu alokasi. Meneruskan pemilik berdasarkan nilai
akan memindahkan kepemilikan. Untuk meminjam muatan, `as_ref()` dan `as_mut()`
membandingkan generasi dan epoch yang tersimpan pada pemilik dengan header
alokasi. Ketidakcocokan memicu panic.

**Konstruksi**

```verum
Heap.new(value: T) -> Heap<T>                          // panic pada OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // pola bit 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // tanpa panic
```

`Heap.new_default()` dan implementasi `Default` untuk `Heap<T>` mengalokasikan
nilai yang dikembalikan oleh `T.default()`. Sebuah rekaman dapat memasok nilai
bidang awalnya sendiri melalui implementasi `Default`-nya.

**Deref (diperiksa CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // deref implisit melalui protokol Deref — pemeriksaan CBGR yang sama
```

**Mengambil atau mentransfer muatan**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` memindahkan nilai keluar dan membebaskan alokasi.
`into_raw()` mempertahankan alokasi tetap hidup dan mentransfer tanggung jawab
atasnya kepada pemanggil. Untuk mengklaim kembali kepemilikan, panggil
`Heap.from_raw(p)` sekali di dalam blok `unsafe` dengan pointer yang
dikembalikan oleh `into_raw()`. `leak()` mengonsumsi pemilik dan mengembalikan
referensi mutabel. Alokasi tetap hidup setelah pemilik keluar dari cakupan.

**Introspeksi CBGR**

Gunakan metode berikut untuk memeriksa pemilik dan header alokasinya.

```verum
h.generation()         -> UInt32     // nilai yang di-cache dari konstruksi
h.epoch()              -> UInt16     // nilai yang di-cache dari konstruksi
h.is_valid()           -> Bool       // baik gen + epoch cocok dengan header
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // baca ulang header secara atomik (Acquire)
h.current_epoch()      -> UInt16     // baca ulang epoch dari header
h.header_epoch()       -> UInt32     // alias dari current_epoch (bentuk UInt32)
h.capabilities()       -> UInt16     // bit kapabilitas header
h.header_size()        -> Int        // ukuran byte header CBGR (32)
```

`generation()` dan `epoch()` membaca nilai yang tersimpan pada pemilik.
`header_generation()` dan `current_epoch()` membaca nilai yang sesuai dari
header alokasi dengan pengurutan acquire.

**Implementasi protokol**

| Protokol | Batas | Perilaku |
|---|---|---|
| `Deref` / `DerefMut` | selalu | `*h` memanggil `as_ref` / `as_mut` (diperiksa CBGR) |
| `Drop` | selalu | Mengambil jalur cepat ke drop muatan dan `cbgr_dealloc` apabila tidak ada domain bahaya (hazard domain) yang aktif; jika tidak, mendelegasikan ke `core.mem.hazard.retire_cbgr_with_drop`, mencabut generasi segera dan menunda drop muatan serta dealokasi selama ada `HazardGuard` / `ThinRefGuard<T>` yang menyematkan blok. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — alokasi independen |
| `Debug` | `T: Debug` | membungkus sebagai `Heap(<inner>)` |
| `Display` | `T: Display` | transparan — mendelegasikan ke `T.fmt`, pembungkus tidak terlihat |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` dan `Weak<T>` {#shared-and-weak}

```verum
// `new` adalah satu-satunya fungsi terkait di sini; selebihnya adalah METODE.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Salinan nilai dari handle lemah (weak handle) dan `clone()` eksplisit
masing-masing menambahkan satu pengamat lemah. Menyimpan handle tersebut di
dalam rekaman memberikan pengamat tersendiri bagi rekaman itu. Setelah pemilik
kuat terakhir dijatuhkan, pengamat yang ada tetap dapat disalin dan pemanggilan
`upgrade()` mereka mengembalikan `Maybe.None`.

`Weak<T>` membawa **`Eq`** dan **`Hash`** berbasis identitas — dua `Weak<T>`
dianggap setara jika dan hanya jika keduanya dihasilkan dari alokasi
`Shared<T>` yang sama (`pointer + generation + epoch` cocok).
Ini adalah satu-satunya kesetaraan yang sah untuk handle lemah: membandingkan
nilai internal akan memerlukan upgrade-lalu-deref, tetapi upgrade dapat gagal
di tengah perbandingan jika thread lain menjatuhkan `Shared` terakhir, sehingga
merusak transitivitas. Kesetaraan identitas memungkinkan `Map<Weak<T>, V>`
bekerja (cache pemutus siklus, registri pengamat berkunci lemah).
`Debug` pada `Weak<T>` merender `Weak { gen: N, epoch: M, alive }` atau
`… dropped }` untuk dump pascamati tanpa membocorkan pointer mentah.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // mengkloning jika Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) memiliki muatannya di dalam alokasi `Heap<T>` pada alamat yang stabil di seluruh pemindahan pembungkus. Akses bersama melalui `get_ref()` / `as_ref()` mempertahankan muatan di tempatnya untuk `T` apa pun.

`pin.set(value)` mensyaratkan `T: Unpin`. Metode ini menyimpan pengganti dan
mengembalikan nilai sebelumnya. Pemanggil mengambil kepemilikan nilai tersebut
dan harus mengonsumsinya apabila `T` bersifat linear. Pemanggilan
`pin.into_inner()` mengekstrak muatan tersebut (juga mensyaratkan `T: Unpin`).

### Pembantu pointer mentah dan memori {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // tidak aman (unsafe)
drop_in_place(p)   forget(value)               // kebocoran memori
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // tukar nilai di tempat
copy(dst, src, count)                          // salin aman tumpang tindih
copy_nonoverlapping(dst, src, count)           // salin tidak tumpang tindih
memcmp(a, b, count)                            // perbandingan byte mentah
slice_from_raw_parts(ptr, len)                 // &[T] tidak aman (unsafe)
slice_from_raw_parts_mut(ptr, len)             // &mut [T] tidak aman (unsafe)
try_alloc(layout)  try_alloc_zeroed(layout)    // alokasi yang dapat gagal
try_realloc(ptr, old_layout, new_size)
```

### Implementasi protokol — Display transparan, Debug terbungkus {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Tipe smart-pointer di `core.base.memory` mengikuti asimetri yang disengaja
antara **Display** dan **Debug**:

| Tipe | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — pembungkus tak terlihat | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — pembungkus tak terlihat | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — tak terlihat | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Rasional**:

  * `Display` ditujukan untuk **perenderan yang menghadap pengguna** —
    `print(x)`, `f"…{x}…"`, badan galat protokol jaringan, baris log.
    Pointer bergaya kotak secara konseptual tidak terlihat pada lapisan ini:
    `print(Heap.new(42))` semestinya menghasilkan `42`, bukan `Heap(42)`.

  * `Debug` ditujukan untuk **muatan log terstruktur** —
    `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, dump bergaya
    gdb, serialiser cuplikan. Di sini pembungkus ADALAH informasi: mengetahui
    `Heap("hello")` dibandingkan dengan `"hello"` mentah membedakan "dimiliki
    di heap" dari nilai stack selama analisis insiden.

Pemisahan ini selaras dengan
[kontrak tripel Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
yang lebih luas di atas — setiap tipe pointer stdlib publik menyediakan
`Display + Debug + Eq + Hash + Clone + Default + Ord` (dibatasi oleh batas tipe
internalnya).

Untuk primitif memori lengkap lihat [`mem`](/id/docs/stdlib/mem).

---

## `panic` dan asersi {#panic-and-assertions}

### Memicu panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // segera; tanpa unwinding
exit(code) -> !
```

### Asersi {#assertions}

Asersi inti — selalu aktif, memicu panic saat gagal:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Asersi tambahan (ditambahkan untuk pengujian berkualitas referensi — lihat
**[Perkakas → Pengujian](/id/docs/tooling/testing)**):

```verum
// Perbandingan Float dengan toleransi — gunakan ini SEBAGAI PENGGANTI assert_eq
// pada nilai bertipe Float apa pun; kesetaraan IEEE-754 langsung hampir tidak
// pernah menjadi hal yang Anda inginkan setelah aritmetika.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Pemeriksaan rentang inklusif: gagal jika v < lo atau v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Pemeriksaan terurut naik atas &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Pemeriksaan keanggotaan. Pemindaian linear O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Mengharapkan closure mengalami panic. Berhasil jika dan hanya jika memang
// panic; menggagalkan asersi jika closure kembali secara normal. Diimplementasikan
// melalui catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Varian khusus debug — dihapus pada build rilis:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Penanda {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Menangkap panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Gunakan `catch_unwind_async` ketika callback melakukan await terhadap pekerjaan.
Kembalian normal menghasilkan `Result.Ok(value)`. Panic yang melakukan unwind
melalui callback tersebut menghasilkan pesan dan lokasi sumber yang sama dengan
operasi sinkronnya.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Pembantu waktu kompilasi {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Dengan unwinding diaktifkan, `catch_unwind` mengembalikan `Result.Err(PanicInfo)`
ketika callback mengalami panic. Untuk panic yang dipicu oleh `panic_at`,
`info.location()` mengembalikan berkas, baris, dan kolom yang tercatat dalam
`Maybe.Some`. Untuk `panic(message)`, ia mengembalikan `Maybe.None`.
`resume_unwind` mempertahankan pesan dan lokasi aslinya.

Fungsi tidak aman [`core.sys.init.set_panic_handler`](./sys.md#initialization)
memasang callback yang berjalan sekali ketika panic dimulai. Callback ini
menerima pesan, berkas, baris, dan kolom melalui `&SysInitPanicInfo`. Kompiler
harus dapat membuktikan bahwa pemanggilan maupun pembersihan nilai apa pun yang
ditangkap selesai tanpa menangguhkan (suspending). Penangan default menulis
detail panic ke standard error.

### `dbg` — cetak dan teruskan {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — lingkungan proses {#env-process-environment}

### Argumen CLI {#cli-arguments}

`args()` mengembalikan nama program diikuti argumennya sebagai `List<Text>`.
Di interpreter, indeks nol adalah jalur masukan. Di eksekutabel native, indeks
nol adalah nama program yang dipasok oleh sistem operasi. Argumen kosong dan
nilai literal `--` yang diteruskan ke program masing-masing menempati satu posisi.

`args_count()` mengembalikan jumlah entri. `arg(i)` membaca satu entri sebagai
`Maybe<Text>` dan mengembalikan `Maybe.None` untuk indeks di luar daftar.
`args_os()` mengembalikan iterator `Args` atas entri yang sama sebagai teks. Pada batas OS,
UTF-8 yang tidak terbentuk dengan baik didekode menggunakan karakter pengganti
standar.

### Variabel lingkungan {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator atas (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` adalah `NotPresent | NotUnicode(List<Byte>)`.

`vars()` mengambil cuplikan lingkungan proses. Setiap pasangan berisi nama dan
nilainya, termasuk nilai kosong atau karakter `=` apa pun di dalam nilainya.
Perubahan yang dibuat setelah pemanggilan terlihat pada iterator baru.

### Lokasi standar {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME atau USERPROFILE
user() -> Maybe<Text>           // USER atau USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL atau COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP atau /tmp
```

### Info platform {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" atau "windows"
```

### Keluar {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Utilitas jalur {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // memecah string bergaya PATH
```

---

## `Data` — nilai bertipe dinamis {#data-dynamic-typed-value}

Ketika Anda benar-benar tidak mengetahui skemanya (mis., membaca konfigurasi
JSON sembarang), `Data` adalah nilai dinamis mirip JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Konstruksi & penguraian {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Predikat tipe dan pengakses {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Akses objek dan larik {#object-and-array-access}

Objek menggunakan kunci `Text` dan larik menggunakan indeks `Int`. Tanda kurung
siku memilih nilai `Data` yang tersimpan, sehingga ekspresi seperti
`root["items"][0]` dapat menelusuri nilai bersarang. Kunci yang tidak ada, indeks
di luar rentang, atau jenis wadah yang salah menyebabkan panic.

Di macOS, kode native dapat mengalami abort saat membangun objek `Data` yang
berisi larik dan bidang kedua, sebelum pencarian pertama. Interpreter dapat
membangun dan mengindeks objek yang sama.

| Operasi | Hasil |
|---|---|
| `value.get(key)`, `value.at(index)` | Referensi bersama dalam `Maybe.Some` apabila slot ada. |
| `value.get_mut(key)`, `value.at_mut(index)` | Referensi mutabel dalam `Maybe.Some`. Menulis melaluinya memperbarui wadah. |
| `value.keys()`, `value.values()` | Daftar opsional berisi kunci atau nilai dari sebuah objek. |

Pencarian opsional mengembalikan `Maybe.None` untuk kunci yang tidak ada, indeks
negatif atau di luar rentang, atau jenis wadah yang berbeda. Slot yang berisi
`Data.Null` tetap menghasilkan `Maybe.Some`.

### Penggabungan dan keluaran teks {#merging-and-text-output}

`value.merge(&other)` dan `value.deep_merge(&other)` menggabungkan nilai.
`value.to_json()` merender JSON dan `value.to_json_pretty()` menambahkan
indentasi. Kunci objek dan nilai teks diberi tanda kutip serta di-escape.
`value.to_string()` mengembalikan karakter asli dari nilai teks dan menggunakan
bentuk JSON ringkas untuk varian lainnya.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Untuk skema bertipe, utamakan tipe rekaman khusus dengan `@derive(Serialize,
Deserialize)` — lihat [`serde.vr`](#serialisation-serialize-deserialize) di bawah.

---

## Serialisasi — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Format dipasok oleh implementasi protokol ganda `Serializer` / `Deserializer`
(satu per format: JSON, TOML, YAML, …). Sebagian besar tipe pengguna cukup
menggunakan `@derive(Serialize, Deserialize)` dan membiarkan penggerak format
di [`core.encoding`](/id/docs/stdlib/encoding) atau
[`core.configuration`](/id/docs/stdlib/configuration) menggerakkan serialisasi.

Pembangun pembantu:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Penggerak format meminjam serialiser aktifnya ketika memulai sebuah rekaman. |
| `RecordSerializer.serialize_field(name, &value)` | Menulis nama bidang, lalu meminta nilai untuk menserialisasikan dirinya ke dalam format yang sama. |
| `RecordSerializer.end()` | Mengonsumsi penulis dan mengembalikan keluaran dari `serialize_none()` milik format tersebut. |

Galat nama menghentikan penulisan bidang sebelum format menerima nilainya.
Galat nilai dikembalikan ke pemanggil setelah nama ditulis. Format yang hanya
menyimpan penghitung skalar dapat menyelesaikan penulis yang sama dengan `end()`
setelah penulisan bidang berhasil atau setelah menangani galat bidang. Jika
format menyimpan referensi ke nilai bidang, nilai tersebut harus hidup selama
format menggunakannya.

`SerdeError` adalah galat umum: konstruktornya mencakup
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — jejak balik dan rantai {#error-backtraces-and-chains}

`StackFrame` mengekspos nama fungsi, nama berkas, baris, dan kolomnya. Baca
bingkai (frame) dari `Backtrace` melalui `frames()` secara berurutan dari yang
paling dalam hingga yang paling luar.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Metode | Hasil |
|---|---|
| `Backtrace.capture()` | Menangkap stack pemanggilan VBC saat ini di interpreter. Kode native mengembalikan jejak kosong. |
| `Backtrace.from_frames(frames)` | Mempertahankan bingkai yang dipasok sesuai urutan. |
| `bt.frames()` | Meminjam daftar bingkai. |
| `bt.is_empty()`, `bt.len()` | Melaporkan apakah daftar kosong dan berapa banyak bingkai yang dikandungnya. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Perenderan rantai {#chain-rendering}

`format_error_chain(&error)` mengembalikan deskripsi pertama diikuti oleh satu
baris yang diawali dengan `caused by: ` untuk setiap sumber.
`ErrorChain.new(&error)` mengimplementasikan baik `Iterator` maupun `IntoIterator`
dan menghasilkan deskripsi yang sama secara berurutan, sehingga Anda dapat
mengonsumsinya secara langsung dalam perulangan `for cause in ErrorChain.new(&error)`
atau menjalankannya secara manual dengan `next()`. Setelah iterator
mengembalikan `Maybe.None`, pemanggilan selanjutnya mengembalikan `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protokol pencatatan terstruktur {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* buram (opaque) */ };
```

### Konstruktor level (fungsi bebas) {#level-constructors-free-functions}

Untuk lokasi impor `mount` yang lebih menyukai gaya fungsi bebas daripada
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` itu sendiri mengimplementasikan `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (default-nya `Info`); `severity()` → `0..4` dan
`name()` → `"TRACE".."ERROR"` adalah pengakses utamanya.

### Konstruksi `LogRecord` {#logrecord-construction}

*Metode pembangun berantai (masing-masing mengembalikan rekaman baru):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | kanonis 3-argumen |
| `LogRecord.simple(level, message)` | pintasan, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — pembangun imperatif {#logrecordbuilder-imperative-builder}

Untuk tempat-tempat di mana sebuah rekaman dirakit melintasi jalur alur kendali
(mis. melampirkan bidang secara kondisional sebelum difinalisasi):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Default: `Info` / pesan kosong / tanpa bidang / tanpa lokasi sumber.

### Pencatatan log dengan penyedia {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn`, dan `error` meneruskan level dan pesannya
ke pencatat log (logger) di cakupan saat ini. Deklarasikan `using [Logger]` pada
fungsi yang menggunakan operasi ini dan pasok backend menggunakan `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` membuang pesan. Untuk memasok backend aplikasi, implementasikan
`Logger.log` dan `Logger.is_enabled` pada tipenya. `provide Logger` bersarang
memilih backend bagian dalam untuk blok tersebut dan memulihkan backend luar
ketika blok berakhir. [Penyedia konteks](./context.md)

---

## `coinductive` — analisis produktivitas & bisimulasi {#coinductive-productivity-bisimulation-analysis}

Gunakan `corec_call` untuk mencatat pemanggilan rekursif dan kedalaman penjagaannya.
`check_productivity` melaporkan nama pemanggilan yang tidak terjaga. Untuk
perilaku yang diamati, bangun jejak dari observasi berlabel dengan `trace`.

`bisimilar_up_to(left, right, depth)` membandingkan label dan muatan secara
berurutan. `Distinct.divergence_at` adalah indeks berbasis nol dari observasi
pertama yang berbeda, termasuk observasi yang hanya ada di satu sisi.
`Bisimilar.observed_depth` menghitung berapa banyak observasi yang cocok dalam
batas yang diminta. Batas nol tidak memeriksa kedua jejak.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Protokol penanda koersi (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Cincin 0 (`primitive`, diekspor ulang oleh `core.prelude`). `core.base.coercion` menggantikan daftar nama tipe yang dikodekan secara keras di pemeriksa tipe dengan protokol penanda kosong yang dipilih oleh tipe melalui blok `implement`.

| Protokol | Aturan koersi unifier | Pengimplementasi umum |
|---|---|---|
| `IntCoercible` | Koersi dua arah `Self ↔ Int` dalam konteks aritmetika, perbandingan, dan pengindeksan (konversi runtime tetap bergantung pada `Cast` / `From<Int>`). | Handle FFI, `FileDesc`, `Duration`, bitflag |
| `TensorLike` | Koersi dua arah `Float ↔ Tensor<Float>` dalam ekspresi matematika. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Penanda deklaratif saja** — tidak dibaca oleh unifier; mendokumentasikan dukungan pengindeksan `[i: Int]` bagi pembaca. | `List<T>`, irisan, `Range` |
| `RangeLike` | Menerima nilai interval di tempat yang mengharapkan bentuk rentang irisan `(Maybe<USize>, Maybe<USize>)`. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Koersi dua arah `[Byte]` ↔ rekaman FFI terkemas melintasi batas OS/ABI. | `Sockaddr`, `SockaddrIn`, rekaman `sockaddr` platform |
| `SizedNumeric` | Koersi silang di antara tipe numerik berukuran tetap dan pembungkus skalar; **berbeda dari `Numeric`** (tidak memerlukan metode aritmetika). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Mengizinkan literal larik berukuran tetap `[T; N]` di tempat yang mengharapkan wadah parameter-tunggal terurut `C<T>`. | `List<T>` (**jangan** diimplementasikan untuk himpunan/peta tak terurut) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Metode primitif (`primitives.vr`) {#primitive-methods-primitives-vr}

Metode inheren pada tipe numerik, boolean, dan karakter bawaan (`core/base/primitives.vr`). Sorotan terpilih — lihat
sumber untuk matriks lengkap bilangan bulat berukuran tetap (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`).

Untuk penerima bilangan bulat bertanda dan tak bertanda, `x.min(y)` dan
`x.max(y)` memilih operan yang lebih kecil atau lebih besar menggunakan
pengurutan bilangan bulat milik penerimanya. Dengan `lo <= hi`,
`x.clamp(lo, hi)` mengembalikan `lo` di bawah interval, `hi` di atasnya, dan
`x` di dalamnya. Ketiga metode mempertahankan lebar bilangan bulat penuh,
termasuk untuk `Int128` dan `UInt128`.

Metode numerik `value.format_width(width, fill)` merender teks desimal default
dan menambahkan bantalan (padding) di sebelah kiri. Tanda ikut dihitung ke dalam
lebar. Misalnya, lebar empat dengan `.` sebagai karakter pengisi merender `-7`
sebagai `..-7`. Lebar yang sama dengan atau di bawah panjang bilangan
mempertahankan setiap digit.

Metode numerik `to_ne_bytes` dan `from_ne_bytes` menggunakan urutan byte target
kompilasi. Setiap nilai menempati lebar penyimpanan penuhnya. Misalnya, `Int`
menghasilkan `List<Byte>` delapan elemen dan `UInt128` menghasilkan `List<Byte>`
16 elemen. Daftar-daftar ini dimiliki secara independen dan bersifat mutabel.
`Int32`, `UInt32`, dan tipe titik-ambang menggunakan larik byte tetap. `ISize` dan
`USize` menggunakan `List<Byte>` yang panjangnya cocok dengan lebar pointer
target dalam byte. Daftar yang diteruskan ke `from_ne_bytes` harus berisi tepat
sejumlah byte yang disyaratkan oleh tipe penerima.

### `Int` (bertanda 64-bit) {#int-64-bit-signed}

```text
konstanta:    Int.MIN  Int.MAX  Int.BITS
predikat:     is_positive, is_negative, is_zero, is_power_of_two, in_range
aritmetika:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
terperiksa:   checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
pembungkus:   wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturasi:     saturating_add, saturating_sub, saturating_mul, saturating_pow
meluap:       overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bit:          leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
byte:         to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euklides:     div_euclid, rem_euclid
konversi:     to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Gunakan `n.unsigned_abs()` apabila besarannya harus muat untuk setiap `Int`.
Hasil `UInt64`-nya merepresentasikan besaran `Int.MIN` secara persis sebagai
`9223372036854775808_u64`. Untuk mengurai teks basis-10, gunakan `text.parse_int()` (di `core.text`) atau `FromStr`.

### `Float` (64-bit IEEE 754) {#float-64-bit-ieee-754}

```text
konstanta:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
konstruktor:  Float.infinity(), Float.neg_infinity(), Float.nan()
klasifikasi:  is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
aritmetika:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trigonometri: sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hiperbolik:   sinh, cosh, tanh, asinh, acosh, atanh
operasi:      min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
byte/bit:     to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
konversi:     to_int, to_text, to_precision(n), format_width
```

Untuk mengurai teks desimal menjadi `Float`, gunakan `text.parse_float()` (di `core.text`) atau `FromStr`.

`Float32` menggunakan presisi IEEE 754 binary32. Konversi dari `Float`, literal
`_f32`, dan literal yang ditetapkan ke pengikatan `Float32` semuanya membulatkan
ke presisi tersebut. Misalnya, `16777217.0 as Float32` melebar kembali menjadi
`16777216.0`. `Float32.to_bits()` mengembalikan `UInt32`. Pengkodean dari
`1.0_f32` adalah `0x3f800000`, dan `1e-40` bersifat subnormal dalam binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 atau 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` mengimplementasikan `Display`, `Debug`, dan `ToString` (menghasilkan `"true"` / `"false"`). Untuk mengurai boolean dari teks, panggil `text.parse_bool()` (di `core.text`).

### `Char` {#char}

```text
klasifikasi: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
             is_control, is_digit(radix), is_uppercase, is_lowercase
huruf:       to_uppercase, to_lowercase
digit:       to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
pengkodean:  len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Klasifikasi Unicode tambahan (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, pembantu ASCII, dan `CharPattern`) berada di [`core.text`](/id/docs/stdlib/text#char).

### `Byte` (alias untuk `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
aritmetika: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
konversi:   to_int (-> Int)
```

Karena `Byte` adalah alias tipe untuk `UInt8`, setiap konstanta `UInt8` (`MIN = 0`, `MAX = 255`, `BITS = 8`) dan metode numerik/bitwise (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, dll.) juga tersedia. Konversi dari `Int` menggunakan konversi eksplisit (`n as Byte`) atau `TryFrom` terperiksa.

---

## Pengversian, pencocokan pola, dan jarak string {#ids-and-versioning}

:::info{title="Pengenal unik berada di core.id"}
Generator ID UUID (RFC 9562 v4/v7), ULID, NanoID, dan Snowflake termasuk dalam Cincin 2 [`core.id`](/id/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` mengekspos bidang publik (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) di samping metode pengakses
`major()`, `minor()`, `patch()` (mengembalikan `UInt64`), dan `prerelease_identifiers()`
(mengembalikan `&List<Text>`, kosong untuk rilis). `SemVer.parse` membaca string
versi lengkap. `SemVer` mengimplementasikan `Display` (termasuk metadata build),
`Debug` (`SemVer(...)`), `Eq`, `Ord`, `Clone`, dan `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` mengurutkan versi berdasarkan major, minor, lalu patch. Untuk angka yang
sama, prarilis mendahului rilis. Pengenal prarilis dibandingkan secara berurutan,
dengan pengenal numerik mendahului pengenal alfanumerik. Untuk prefiks yang
sama, daftar yang lebih pendek berada lebih dulu. Metadata build tidak
memengaruhi presedensi.

`compare_prerelease` membandingkan bagian prarilisnya saja dengan
`&List<Text>` yang sudah diurai dan mengembalikan `Ordering` tanpa memvalidasi
pengenalnya. Pengenal prarilis numerik dapat melampaui `UInt64`.

### Persyaratan versi {#version-requirements}

Untuk [dependensi terpublikasi](/id/docs/reference/verum-toml#version-requirements),
gunakan `core.base.semver_constraint.parse_cargo`. `parse_extended` dan
aliasnya `parse` juga mengizinkan alternatif `||` serta spasi atau tab di
antara perbandingan. Setiap alternatif mengizinkan hingga 32 perbandingan.
Rentang tanda hubung (hyphen ranges) dan tanda kurung tidak didukung.

Kedua pengurai mengembalikan `Result<SemVerConstraint, SemVerConstraintError>`.
Komponen versi numerik harus muat dalam `UInt64`. Angka nol di depan tidak valid
pada komponen ini maupun pada pengenal prarilis numerik. Akhiran prarilis dan
build mensyaratkan versi `major.minor.patch` yang lengkap.

`matches_default` menerima prarilis hanya jika alternatif yang cocok secara
eksplisit menyebut prarilis dengan major, minor, dan patch yang sama.
`matches_allow_prerelease` menghapus syarat ini tetapi tetap memeriksa
perbandingannya. Metadata build tidak berpengaruh pada pencocokan.

### `glob` — pencocokan pola bergaya shell {#glob-shell-style-pattern-matching}

Cincin 2 (`data`). Mount melalui `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * tidak melintasi /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Fungsi / Tipe | Tanda tangan / Varian |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (peka huruf besar-kecil) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (kompilasi + pencocokan sekali jalan; mengembalikan `false` jika pola tidak valid) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Bentuk | Cocok dengan |
| ---- | ------- |
| `*` | rangkaian karakter non-pemisah |
| `**` | sejumlah segmen jalur berapa pun |
| `?` | satu karakter non-pemisah |
| `[abc]` / `[a-z]` / `[!abc]` | kelas / rentang / dinegasikan (`^` juga diterima) |
| `\c` | literal `c` |

`**` mengikuti `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — konvensi standar `.gitignore` / manifes ruang kerja. Pencocokan berjalan secara iteratif di atas satu baris boolean dengan kompleksitas waktu terburuk `O(|pattern| * |path|)` dan tanpa runut-balik rekursif.

### `string_distance` — Levenshtein & Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Cincin 2 (`data`). Jarak suntingan tingkat byte dan pembantu kemiripan untuk saran salah ketik, pencarian samar (fuzzy search), dan penautan rekaman. Mount melalui `mount core.base.string_distance;`.

| Fungsi | Tanda tangan | Catatan |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Jarak suntingan persis (sisip/hapus/ganti); waktu `O(m * n)`, ruang `O(min(m, n))` melalui baris bergulir. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Berhenti lebih awal dengan `Maybe.None` segera setelah setiap sel dalam satu baris melampaui `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Kemiripan Jaro dalam `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro dengan penguatan prefiks bersama hingga 4 byte (`0.1 * prefix * (1 - jaro)`) ketika kemiripan dasar minimal `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Mengembalikan `(best_index, distance)` dalam batas `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Pembungkus praktis `Text` di atas `levenshtein`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Pembungkus praktis `Text` di atas `jaro`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Pembungkus praktis `Text` di atas `jaro_winkler`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Mengembalikan klon kandidat terdekat dalam batas `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | `n` pasangan `(candidate, distance)` teratas yang diurutkan menaik berdasarkan jarak (seri diputus berdasarkan urutan masukan). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Alias result root dan konstanta versi {#root-result-aliases-and-version-constants}

`core.base` juga mengekspor alias result praktis `TextResult<T>`
(`Result<T, Text>`) dan `StdResult<T>` (`Result<T, Error>`), ditambah
konstanta versi pustaka standar `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION`, dan `VERSION_PATCH` /
`PATCH_VERSION`.

---

## Lihat juga {#see-also}

- **[collections](/id/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/id/docs/stdlib/text)** — `Text` (string UTF-8), `Char`, pemformat, regex, literal bertag.
- **[mem](/id/docs/stdlib/mem)** — alokator CBGR dan implementasi di bawah `Heap` / `Shared`.
- **[sync](/id/docs/stdlib/sync)** — padanan aman-thread dari `Cell`, atomik, `Mutex`, `RwLock`.
- **[Bahasa → pola](/id/docs/language/patterns)** — sintaks pola yang digunakan bersama `Maybe` / `Result`.
- **[Bahasa → penanganan galat](/id/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
