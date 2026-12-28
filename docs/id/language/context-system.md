---
sidebar_position: 14
title: Sistem Konteks
description: "Dokumentasi Verum: Sistem Konteks."
locale: "id"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/id/docs/language/context-system"
---

# Sistem Konteks {#context-system}

Sistem konteks menggantikan keadaan ambien — variabel global, thread-local,
singleton, injeksi dependensi "ajaib" — dengan kapabilitas bertipe yang
dideklarasikan secara eksplisit.

## Dua tingkatan {#two-levels}

Verum menawarkan dua mekanisme injeksi dependensi (DI) yang saling melengkapi.

:::info{title="Konteks mana saja yang sudah ada"}
Sebuah konteks harus **dideklarasikan** sebelum `using [...]` menerimanya —
jika tidak, akan muncul `error<E605>: undefined context`.

Sepuluh konteks yang akan Anda gunakan dalam kode sehari-hari adalah `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(semuanya di `core/context/standard.vr`) dan `Random`
(`core/context/random.vr`). Lihat
[stdlib → context](/id/docs/stdlib/context#the-10-standard-contexts).

**Konteks lain juga tersedia.** Daftar deklarasinya dapat dilihat dengan:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Tiga puluh empat deklarasi tersebar di sepuluh berkas. Selain sepuluh konteks
waktu jalan standar (termasuk `context type Logger is protocol` di
`core/base/log.vr` bersama `context Logger` di
`core/context/standard.vr`): empat belas konteks waktu kompilasi di
`core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`,
`Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`,
`BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`,
`SourceMap` — tiga untuk autodiff (`AutodiffContext`, `GradientTape`,
`GradientAccumulation`), dua untuk pekerjaan terdistribusi (`RdmaContext`,
`Supervision`), serta `PrecisionMode`, `ComputeDevice`,
`AllocationContext`, dan `Benchmark`. Deklarasikan milik Anda sendiri hanya setelah
memeriksa daftar tersebut.

Setiap nama lain yang Anda temui di halaman-halaman ini — `IO`, `Http`, `Store`,
`Network` dan sejenisnya — adalah konteks yang **dideklarasikan sendiri oleh contoh tersebut**.
Nama-nama itu bersifat ilustratif, bukan bawaan: menulis `using [Http]`
tanpa `context Http { ... }` dalam cakupan adalah sebuah kesalahan. Mendeklarasikannya cukup
satu baris:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Perhatikan juga bahwa `IO` adalah nama konteks dalam contoh-contoh ini, bukan
properti komputasional `IO`. Properti (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) disimpulkan oleh kompilator dan tidak pernah muncul dalam
klausa `using`.
:::

### Tingkat 1: `@injectable` statis {#level-1-static-injectable}

Injeksi dependensi waktu kompilasi tanpa biaya waktu jalan.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

Ekspresi `inject Logger` diselesaikan pada waktu kompilasi.
Kompilator menelusuri graf injektor, merangkai instans singleton /
request / transient sesuai cakupan, dan memberikan `&Logger` yang
sudah jadi kepada `process`.

### Tingkat 2: `provide` / `using` dinamis {#level-2-dynamic-provide-using}

Sebuah fungsi mendeklarasikan dependensi waktu jalannya dengan `using`. Pemanggil memilih
implementasinya dengan `provide`. Untuk protokol konteks, nilai yang
disediakan harus mengimplementasikan protokol tersebut. Penyedia generik dapat membuktikan hal ini
melalui batasan (bound) yang dideklarasikan.

Sebuah konteks dapat mendeklarasikan operasi dengan `unsafe fn`. Memanggilnya atau mengambilnya
sebagai nilai fungsi memerlukan blok `unsafe` atau badan fungsi `unsafe`.
Menyediakan konteks dengan `provide` menjaga persyaratan ini tetap berlaku.
Operasi aman pada penyedia yang sama tetap dapat dipanggil dari kode aman.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Di sini pemanggilan bagian dalam membaca dari `Mirror`. Saat keluar dari blok tersebut, pemanggilan berikutnya
membaca dari `Local` di luar lagi. Memberikan angka atau tipe dengan metode
`read` yang tidak terkait menghasilkan kesalahan kompilasi pada `provide Store`.

Konteks biasa seperti `context Storage { fn read(key: Int) -> Int; }`
menggunakan metode yang dapat diakses dari penyedia konkret. Kompilator memeriksa
setiap metode yang dibutuhkan terhadap argumen tipe penyedia tersebut,
izin penerima (receiver), tipe parameter dan hasil, serta dependensi yang dideklarasikan.

Pemanggilan melalui alias konteks menggunakan metode yang dipilih pada `provide`. Dalam
contoh ini, `lookup()` mengembalikan `12` sebelum blok dalam, `22` di dalamnya, dan
`12` lagi setelahnya. `scoped_reads()` mengembalikan `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Penyedia dapat berupa instansiasi konkret dari tipe generik. Metode yang
memperkenalkan parameter tipenya sendiri, seperti `echo<T>(value: T) -> T`, dapat
lolos pemeriksaan sumber dan gagal pada validasi bytecode ketika dipasang dalam konteks
biasa.

Penyedia memiliki cakupan leksikal. `provide Context = value;` berlaku hingga
akhir blok yang melingkupinya; `provide Context = value in { ... }` berlaku
hanya untuk badan tersebut. Penyedia bersarang membayangi nilai luar, yang
dipulihkan saat keluar, termasuk pada pengembalian dini (early return). Penyedia duplikat dalam
cakupan yang sama dan nama konteks yang belum dideklarasikan akan ditolak.

Fungsi bernama bersarang mendeklarasikan dependensinya sendiri dengan `using [...]`
atau memasang penyedia di dalam badannya sendiri. Penyedia yang aktif di tempat
fungsi tersebut dideklarasikan tidak menjadi bagian dari kontraknya. Pemanggilan menggunakan
penyedia yang aktif di titik pemanggilan.

## Memilih di antara keduanya {#choosing-between-the-two}

| Gunakan `@injectable` statis | Gunakan `provide`/`using` dinamis |
|------------------------------|-----------------------------------|
| Singleton / backend yang sudah dikenal | Cakupan per-permintaan atau dipilih saat waktu jalan |
| Memerlukan overhead nol | Pengikatan akhir (late binding) yang fleksibel dapat diterima |
| Protokol dengan satu instans yang masuk akal | Protokol dengan beberapa instans yang layak |

Anda dapat mencampurnya. Konteks `Database` dapat disediakan secara dinamis
per-permintaan; konteks `Metrics` dapat berupa singleton waktu kompilasi.

## Sintaks klausa konteks {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // konteks yang diperlukan
fn f_neg() using [A, !Network] { /* ... */ }       // memerlukan A, melarang Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // bersyarat
fn f_tr()  using [A.readonly()] { /* ... */ }      // kapabilitas tertransformasi
fn f_als() using [A as primary] { /* ... */ }      // beralias
fn f_nam() using [db: Database] { /* ... */ }      // bernama (pengikatan pengenal)
```

Tata bahasa lengkap mengizinkan lima jenis item dalam daftar konteks:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Konteks negatif {#negative-contexts}

`!Ctx` berarti "fungsi ini tidak boleh menggunakan `Ctx`, begitu pula
apa pun yang dipanggilnya." Fungsi yang mendeklarasikan `using [!Ctx]` dan memanggil
fungsi yang klausa `using`-nya menyertakan `Ctx` melanggar kontrak, dan
kompilator menyatakannya:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Apa yang dilakukan kompilator terhadap hal itu"}
Hal tersebut adalah **kesalahan (error)**, dan build gagal. `[context] unresolved_policy`
di `Verum.toml` (atau `verum.toml` huruf kecil warisan) mengendalikan tingkat keparahannya:

| `unresolved_policy` | keluar | diagnostik | pesan |
|---|---|---|---|
| tidak ada (baku) | bukan nol | error | ditampilkan |
| `"error"` | bukan nol | error | ditampilkan |
| `"warn"` | 0 | warning | ditampilkan |
| `"allow"` | 0 | tidak ada | senyap |

Pengecualian juga menyebut konteks nyata: `using [!Databse]` menghasilkan
`error<E605>: undefined context`, bukan no-op senyap, sehingga salah ketik tidak dapat
terbaca sebagai jaminan.
:::

Konteks negatif mengecualikan konteks *runtime* yang dideklarasikan (seperti `Network` atau `Database`); konteks negatif **bukanlah** pengganti kemurnian waktu-kompilasi. Tandai fungsi bebas efek samping dengan `pure fn` (sebuah properti komputasional waktu-kompilasi), dan gunakan grup konteks negatif untuk melarang dependensi *runtime* tersuntik tertentu:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Grup konteks {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Grup hanyalah daftar bernama. Grup dapat dikomposisikan.

### Konteks tertransformasi {#transformed-contexts}

Entri `using` dapat memanggil metode pada konteks, dan badan fungsi
kemudian melihat HASIL dari pemanggilan tersebut, bukan konteks sebagaimana
yang disediakan:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Setiap segmen adalah metode biasa pada konteks, dan begitulah
cara penurunannya bekerja: kompilator mengambil konteks yang disediakan,
memanggil metode bernama tersebut padanya, dan memasang hasilnya sebagai konteks
untuk badan fungsi. Segmen dirangkai dari kiri ke kanan:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Tidak ada daftar tetap untuk nama transformasi — apa pun yang dideklarasikan
konteks dapat digunakan. Arti dari sebuah transformasi bergantung pada
konteks yang mendeklarasikannya: `readonly()` di atas mengembalikan `Store` yang
`write`-nya berupa no-op atau panic, dan bahasa tidak memaksakan
janji itu untuk Anda.

:::info{title="Metode konteks diperiksa pada waktu kompilasi"}
Memanggil metode yang tidak dideklarasikan oleh konteks ditolak pada waktu kompilasi
dengan `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Konteks bernama dan beralias {#named-and-aliased-contexts}

Persyaratan yang ditulis sebagai `Database as db` atau `db: Database` mengikat
nama lokal `db`. Pemanggilan melalui nama tersebut menggunakan penyedia yang terdaftar untuk
deklarasi konteks yang dipilih.

Dua alias dari satu deklarasi merujuk pada slot waktu jalan yang sama. Untuk menyediakan
penyedia independen secara bersamaan, deklarasikan satu konteks untuk setiap peran.
`provide` bersarang untuk deklarasi yang sama menggantikan penyedianya sementara
dan memulihkan pengikatan luar saat keluar dari cakupan.

### Konteks bersyarat (feature flag) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Di dalam `using [...]`, `cfg.<flag>` adalah kondisi waktu kompilasi yang
didukung oleh `[features]` di `Verum.toml`; di dalam badan fungsi, gunakan
`@cfg(feature = "...")` (lihat
[Atribut → Kompilasi bersyarat](/id/docs/language/attributes#conditional-compilation-cfg)).
Mengompilasi dengan `--features analytics_enabled` mengaktifkan kapabilitas
bersyarat tersebut; tanpanya, konteks tidak diperlukan maupun dipancarkan.

Kondisinya juga dapat berupa:

- `identifier` — konstanta waktu kompilasi.
- `cfg.identifier` — fitur build.
- `platform.linux`, `platform.windows`, dll. — platform target.
- `T: Bound` — kondisi batasan tipe.
- Kombinasi Boolean apa pun dari hal-hal di atas dengan `&&`, `||`, `!`, `(…)`.

## Propagasi melintasi batas asinkron {#propagation-across-async-boundaries}

Tumpukan konteks bersifat **lokal terhadap tugas (task-local)**. Konkurensi asinkron dan terstruktur
mempertahankannya:

- **`spawn`** mengkloning tumpukan konteks induknya.
- **`.await`** mempertahankan tumpukan melintasi penangguhan (suspension).
- **`for await`** dalam generator mempertahankan tumpukan per yield.
- **`nursery`** mewariskan tumpukan ke tugas-tugas anak.
- **`send`/`recv` kanal** _tidak_ melakukan propagasi — kanal adalah pipa
  data, bukan pipa kapabilitas.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // mewarisi Database + Logger
        primary_flow(req).await
    }
}
```

## Protokol konteks {#context-protocols}

`context protocol` sekaligus merupakan protokol (tipe mengimplementasikannya) dan
konteks (fungsi memintanya). Peran ganda inilah yang memungkinkan
`Logger` muncul baik di `implement Logger for Console {}` maupun di `using
[Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Bentuk definisi tipe yang setara adalah `context type Clock is protocol { ... };`.
Kedua bentuk mempertahankan parameter generik, tipe terkait, batasan,
dan kontrak metode konteks yang sama. Rekaman konteks biasa bukanlah protokol dan
tidak dapat menjadi protokol dalam deklarasi `implement`; sebaliknya, protokol
batasan biasa yang dideklarasikan tanpa `context` tidak dapat diminta dalam klausa
`using [...]`. Metode protokol konteks juga dapat diikat sebagai nilai metode
selain dipanggil secara langsung.

`mount` yang diganti namanya mempertahankan identitas protokol yang dipilih. Pemanggilan melalui
pengikatan `using`-nya memeriksa tipe argumen dan hasil yang dideklarasikan, termasuk setiap
konteks tambahan yang dibutuhkan oleh metode tersebut. Mengimpor suatu tipe tidak otomatis
melakukan `mount` terhadap tipe atau konteks yang digunakan oleh field-nya; lakukan `mount` secara eksplisit
untuk setiap nama yang Anda gunakan dalam kode sumber Anda sendiri.

## Konteks meta — cerminan waktu kompilasi {#meta-contexts-the-compile-time-mirror}

Sistem konteks meluas ke pemrograman waktu kompilasi: fungsi `meta fn`
mendeklarasikan kapabilitasnya dengan **sintaks `using [...]` yang sama**
seperti fungsi waktu jalan, tetapi konteksnya disediakan oleh kompilator
dan dieksekusi pada waktu kompilasi tanpa biaya waktu jalan.

```verum
// Konteks waktu jalan — penyedia eksplisit di titik pemanggilan
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Konteks meta — penyedianya adalah kompilator, implisit
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Empat belas konteks khusus meta disertakan bersama bahasa: `BuildAssets`,
`TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`,
`CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. Grup komposit seperti
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` mencerminkan pola
`using WebRequest = [...]` untuk konteks waktu jalan. Lihat
**[stdlib → meta](/id/docs/stdlib/meta)** untuk permukaan API lengkapnya.

## Di mana konteks dihapus (erased) {#where-contexts-are-erased}

Konteks yang disediakan secara statis (melalui `@injectable` dengan resolusi
waktu kompilasi, atau `provide` dalam graf pemanggilan monomorfik) **dihapus
sepenuhnya** — kode yang dihasilkan memanggil fungsi konkret secara langsung.

Konteks yang disediakan secara dinamis memakan biaya satu pemuatan pointer dari
penyimpanan task-local per akses (~5–30 ns).

## Apa yang *bukan* konteks: alternatif yang disengaja terhadap efek aljabar {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Sistem konteks Verum adalah **injeksi dependensi berbasis kapabilitas**,
bukan sistem efek aljabar. Perbedaan ini adalah pilihan desain yang disadari,
dan layak diuraikan karena kedua mekanisme tersebut sering kali
disamakan.

### Tradisi sistem efek {#the-effect-system-tradition}

Dalam bahasa seperti **Koka**, **Effekt**, **Eff**, **Frank**, dan
**OCaml 5**, setiap interaksi dengan dunia luar (pencatatan log, I/O,
non-determinisme, keadaan dapat ubah, pengecualian) dimodelkan sebagai *operasi efek*
yang ditafsirkan oleh *handler* di sekitarnya. Handler dapat
melanjutkan (resume) komputasi yang ditangguhkan dengan suatu nilai, membatalkannya, menjalankannya berkali-kali
(mendukung pencarian non-deterministik), atau berkomposisi dengan handler lain
untuk menumpuk interpretasi. Hal ini menyatukan injeksi dependensi,
penanganan pengecualian, korutin, generator, keadaan transaksional, dan
pemrograman logika dalam satu mekanisme yang elegan.

```koka
// Koka — Logger sebagai efek aljabar
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // ini mungkin menangguhkan eksekusi!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // handler memilih apa yang dilakukan
  }
  greet("world")
}
```

### Mengapa Verum tidak melakukannya {#why-verum-does-not-do-this}

Operasi efek bukanlah pemanggilan fungsi biasa. Suatu operasi pada prinsipnya
dapat menangkap kelanjutannya sendiri (continuation), sehingga setiap titik pemanggilan harus
dikompilasi seolah-olah peralihan tumpukan (stack-switch) dapat terjadi. Transformasi evidence-passing Koka,
gaya capability-passing Effekt, dan waktu jalan berbasis fiber OCaml 5
semuanya mengurangi biaya ini, tetapi ongkos dari mesin efek berkekuatan penuh
tetap dibayar bahkan oleh operasi yang tidak pernah benar-benar melakukan `resume`.

Pengamatan empiris yang mendorong desain Verum: dalam kode nyata,
**mayoritas sangat besar operasi "berefek" adalah injeksi dependensi
biasa.** "Beri saya `Logger`." "Beri saya `Database`."
"Beri saya `Clock`." Pemanggilan tersebut tidak ingin menangkap
kelanjutannya. Pemanggilan tersebut menginginkan pengiriman vtable (vtable dispatch) dan cara untuk di-mock dalam
pengujian.

### Kompromi yang diambil Verum {#the-tradeoff-verum-makes}

Sistem konteks Verum memenuhi kasus umum tersebut dengan mekanisme yang sudah
dipahami oleh setiap pemrogram sistem:

| Dimensi               | Efek aljabar (Koka, Effekt, OCaml 5)          | Konteks Verum (`using [...]`)                      |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Kekuatan**          | Handler dapat `resume`, `abort`, multi-shot   | Pengiriman virtual biasa; tanpa resumption         |
| **Kompilasi**         | Evidence-passing / CPS / stack-switch fiber   | Pengiriman vtable terhadap penyimpanan task-local |
| **Biaya per panggil** | Puluhan nanodetik bahkan untuk op sepele      | ~5–30 ns dinamis, nol saat dimonomorfisasi         |
| **Model biaya**       | Setiap op berefek dapat menangguhkan          | Biaya pemanggilan fungsi, bebas dari jumlah op     |
| **Pengujian**         | Tukar handler                                 | Tukar penyedia (`provide X = mock`)                |
| **Interaksi asinkron**| Efek menyatukan async                         | Async ortogonal terhadap konteks, berkomposisi bersih |
| **Model mental**      | Pelajari aljabar handler / free monad         | "Ini adalah DI dengan sintaks tingkat bahasa"      |

Untuk **5 % kasus** di mana reinterpretasi *memang* menjadi tujuannya —
pencarian non-deterministik, pemrograman probabilistik, parser backtracking,
pencarian bukti — Verum menawarkan metaprogramming, kombinator
taktik, dan kelanjutan eksplisit (`async`/`await`,
generator bergaya korutin). Tidak satu pun dari hal tersebut membebankan biaya waktu jalan pada
setiap fungsi dalam program.

### Artinya dalam praktik {#what-this-means-in-practice}

- **Pemanggilan `Logger.info` adalah pengiriman vtable**, bukan titik penangguhan.
- **Penyedia konteks berkomposisi melalui cakupan leksikal**, bukan melalui handler
  yang ditumpuk.
- **Menambahkan konteks ke tanda tangan fungsi tidak mengubah ABI-nya**
  selain menambahkan persyaratan kapabilitas; bentuk jalur kode yang dihasilkan
  tetap sama.
- **DI waktu kompilasi dan waktu jalan berbagi satu permukaan** — `using [...]`
  untuk keduanya. Sistem efek tidak menyatukan meta waktu kompilasi dengan
  DI waktu jalan dengan cara ini.

Jika Anda berasal dari Koka atau OCaml 5, penyesuaian mentalnya adalah:
**Konteks Verum memang sengaja melakukan lebih sedikit.** Anda kehilangan `resume`. Anda mendapatkan
model biaya yang tetap datar seiring tumbuhnya program Anda, kemampuan untuk menyerahkan
tumpukan konteks ke `spawn` dan membuatnya langsung bekerja, serta aljabar penuh
dari injeksi dependensi tanpa seremoni kerangka kerja yang harus dilapisi di atasnya
oleh bahasa tanpa mekanisme DI tingkat bahasa.

## Tata bahasa {#grammar}

Dari [referensi tata bahasa](/id/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Contoh terapan — merangkai layanan web {#worked-example-wiring-a-web-service}

Titik masuk tingkat atas yang umum melapisi setiap konteks satu kali. Contoh ini adalah
sketsa struktural, bukan program yang berdiri sendiri: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` dan
`ok_response` disediakan oleh aplikasi — `core` menyertakan `PgConfig`,
`PgAdapter`, `LogLevel`, dan `SystemClock` (melalui
`core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

Bentuk multi-`provide` mengambil pengikatan yang dipisahkan koma dan sebuah
blok WAJIB — pengikatan berada dalam cakupan untuk blok tersebut dan
tidak untuk yang lain. Pengikatan tunggal dapat menggunakan `provide X = v;` agar berlaku hingga
akhir cakupan yang melingkupinya, atau `provide X = v { ... }`.

Fungsi `handle` mendeklarasikan setiap kapabilitas yang dibutuhkannya dalam
tanda tangannya. Memanggil operasi konteks atau fungsi yang memerlukan konteks
tanpa mendeklarasikan kapabilitas yang dibutuhkan (atau menyediakannya melalui `provide`)
ditolak dengan `error<E613>: context 'Database' used but not declared in
function signature`.

Kewajiban ini ikut terbawa. Memanggil `handle(req)` dari fungsi yang
tidak mendeklarasikan konteks akan ditolak:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Mendeklarasikan konteks yang *berbeda* juga tidak memenuhinya —
pemeriksaan membandingkan nama, bukan sekadar keberadaan klausa `using`. Jadi suatu
persyaratan tidak dapat hilang hanya dengan membungkus pemanggilan dalam sebuah fungsi, yang
merupakan arti sesungguhnya dari "tanpa keadaan tersembunyi" agar hal itu bermakna.

Pengujian menukarnya dengan mock:

```verum
@test
async fn test_handler() {
    // Beberapa konteks sekaligus: pengikatan dipisahkan koma, SATU blok.
    // `in` membatasi cakupan SATU pengikatan dan tidak berantai.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Mana dari keempatnya yang tersedia bawaan, dan mana yang Anda tulis sendiri"}
`core/` menyertakan konteks waktu jalan standar — `Logger`, `Clock`,
`Database`, `Metrics`, dan lima lainnya di `core/context/standard.vr`,
ditambah `Random` di `core/context/random.vr` (dengan 24 konteks domain dan
meta lainnya di seluruh sisa `core/`) — serta salah satu pengganda uji
di atas: `NullLogger` (`core/base/log.vr`). Tiga lainnya adalah milik Anda untuk
didefinisikan sesuai skema aplikasi Anda:

```verum
// Ketiga konteks yang ditukar oleh pengujian dideklarasikan oleh uji, bukan oleh core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Tanpa kerangka mocking. Tanpa kontainer DI. Konteks adalah antarmuka
kapabilitas yang dideklarasikan (bukan tipe nilai biasa); `provide` mengikat
implementasi konkret untuk suatu cakupan leksikal, dan kompilator
memverifikasi sisanya.

Implementasi lengkap ada di [tutorial layanan HTTP](/id/docs/tutorials/http-service).

## Lihat juga {#see-also}

- **[Stdlib → context](/id/docs/stdlib/context)** — tipe `Provider`, `Scope`,
  dan `ContextError`.
- **[Asinkron dan konkurensi](/id/docs/language/async-concurrency)** —
  bagaimana konteks mengalir melintasi tugas.
- **[Arsitektur → lingkungan eksekusi (θ+)](/id/docs/architecture/execution-environment)**
  — bagaimana konteks berinteraksi dengan memori / pemulihan / konkurensi.
- **[Arsitektur → tingkat waktu jalan](/id/docs/architecture/runtime-tiers)**
  — bagaimana waktu jalan mengimplementasikan penyimpanan task-local.
- **[Tutorial layanan HTTP](/id/docs/tutorials/http-service)** —
  injeksi konteks menyeluruh dan pengujian mock dalam layanan HTTP.
- **[Cookbook → keadaan bersama](/id/docs/cookbook/shared-state)** — kapan
  konteks yang dibungkus `Mutex` merupakan bentuk yang tepat.
