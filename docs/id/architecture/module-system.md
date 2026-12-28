---
sidebar_position: 17
title: "Sistem modul"
description: "Bagaimana pemuat, registri, alokator ID, aturan kata kunci, dan resolusi metode bekerja sama di seluruh kompilasi Verum."
locale: "id"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/id/docs/architecture/module-system"
---

# Sistem modul {#module-system}

Subsistem modul adalah satu-satunya sumber kebenaran untuk meresolusi jalur
bertitik seperti `core.mesh.xds.resources` menjadi (a) berkas konkret pada disk
dan (b) himpunan stabil item yang diekspor yang terlihat oleh pengimpor. Tiga
invarian yang saling mengunci harus terpenuhi agar hal ini benar:

1. **Satu kunci kanonik per modul.** Berkas sumber tertentu harus dapat
   dialamati oleh tepat satu jalur bertitik setelah kanonikalisasi, terlepas
   dari bentuk impor mana yang mencapainya.
2. **Satu `ModuleId` per modul.** Meskipun beberapa subsistem secara
   independen meminta untuk meresolusi modul yang sama, semuanya harus sepakat
   pada `ModuleId` numerik yang sama.
3. **Satu `ModuleRegistry` per kompilasi.** Dapat ada beberapa *tampilan*
   ke dalam registri (melalui pegangan `Shared<RwLock<…>>`), tetapi status di
   baliknya harus berupa satu catatan otoritatif tunggal.

Melanggar salah satu dari ketiganya menghasilkan kelas gejala yang sama:
peringatan `Conflicting export: 'X' already exported from ModuleId(Y)` di mana
nama yang sama dan berkas sumber yang sama muncul dua kali di bawah ID yang
berbeda.

## Mulai cepat {#quick-start}

Mount `core.collections.map.Map` secara eksplisit dan jalankan penghitung kata mandiri yang diresolusi melalui registri modul kanonik Verum:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Tiga subsistem {#the-three-subsystems}

| Subsistem | Crate | Peran |
|-----------|-------|-------|
| `ModuleLoader` | `verum_modules` | Menemukan berkas `.vr` di disk, mengurai, menyinggah AST |
| `ModuleRegistry` | `verum_modules` | Memiliki `ModuleInfo` yang dimuat + alokasi ID |
| `Session` | `verum_compiler` | Memiliki registri otoritatif + alokator ID |

Setiap kompilasi ditambatkan oleh satu `Session`. Setiap pemuat dan setiap
konsumen hilir (inferensi tipe, codegen VBC, verifikasi) membaca melalui
pegangan sesi tersebut.

## Kanonikalisasi — memastikan invarian #1 {#canonicalisation-ensuring-invariant-1}

Berkas yang sama dapat muncul di bawah dua jalur bertitik:

- Bentuk *absolut* yang dideklarasikan dalam sumber:
  `module core.mesh.xds.resources;`
- Bentuk *relatif* yang diturunkan dari sistem berkas (akar pemuat adalah
  `core/`, sehingga kunci turunan sistem berkas adalah `mesh.xds.resources`).

Keduanya harus meresolusi ke kunci yang sama. Menyetel `cog_name` pada
`ModuleLoader` dan `ModuleRegistry` menegakkan hal ini: jalur apa pun yang
segmen pertamanya cocok dengan nama cog dikanonikalisasi dengan menghapus
segmen tersebut. `CompilationPipeline::new_core` dan
`CompilationPipeline::new` sama-sama mengunci
`cog_name = "core"` pada registri seluruh sesi dan pada setiap pemuat yang
diturunkan dari sesi, sehingga setiap pemuat melihat aturan kanonikalisasi yang
sama.

## Alokasi ID terpadu — memastikan invarian #2 dan #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Alokasi `FileId` dan `ModuleId` dimiliki secara terpusat oleh `Session`
sehingga pemuat independen tidak pernah mencetak ID yang saling bertabrakan:

- `Session` memiliki:
  - `next_file_id: Shared<AtomicU32>` — alokator `FileId` yang otoritatif.
  - Pegangan `ModuleRegistry` yang otoritatif, yang memiliki
    `ModuleRegistry::next_id: Shared<AtomicU32>` untuk alokasi `ModuleId`.
- `ModuleLoader` memelihara penghitung `next_file_id` dan `next_module_id`
  terpisah, serta menerima alokator bersama melalui `set_file_id_allocator`
  dan `set_module_id_allocator`.
- `Session::create_module_loader` menghubungkan kedua alokator bersama ke
  setiap pemuat yang dibuatnya.
- `Session::module_id_allocator()` dan `Session::file_id_allocator()`
  membagikan pegangan `Shared<AtomicU32>` ke pemuat sekunder yang dibuat di
  tempat lain (seperti `lazy_resolver` milik `CompilationPipeline::new`).

Aturan praktisnya: **setiap `ModuleLoader` yang dibuat selama kompilasi harus
dibangun melalui `session.create_module_loader()` atau harus melampirkan kedua
alokator secara eksplisit melalui setter**. Memanggil `ModuleLoader::new(path)`
secara terisolasi akan membuat penghitung privat dan melanggar invarian #2.

## Satu registri, bukan klon — invarian #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` bertipe
`Shared<parking_lot::RwLock<ModuleRegistry>>` — tipe pegangan yang sama dengan
yang dimiliki `Session`. `TypeChecker::set_module_registry` mengkloning
pegangan bersama (penambahan penghitung referensi) alih-alih mengkloning isi
registri, sehingga modul yang dimuat secara malas dan didaftarkan melalui sesi
langsung terlihat oleh pemeriksaan tipe tanpa penyimpangan cuplikan.

## Deduplikasi ekspor — separuh lainnya {#export-deduplication-the-other-half}

Dengan terpenuhinya invarian #1–#3, `ExportTable::add_export` dapat melakukan
deduplikasi dengan benar. Aturannya:

- Nama sama + jenis sama + `source_module` sama → tanpa operasi (deduplikasi
  ekspor ulang).
- Nama sama + satu `Module`, satu non-`Module` → non-modul menang (mis.
  `public module panic;` + `public mount .panic.panic;`).
- Nama sama + `Type` vs `Function` + `source_module` **sama** →
  *tabrakan ruang nama varian-vs-tipe* di dalam satu modul.
  Memancarkan diagnostik terarah:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Selain itu → konflik **nyata**. `source_module` berbeda dengan nama dan
  jenis yang sama berarti dua modul yang benar-benar berbeda sama-sama
  mengekspor nama yang sama; cakupan pengimpor tidak dapat melakukan
  disambiguasi. Memancarkan:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Apa yang tidak dicakup oleh aturan ini"}

Baca klausa terakhir secara harfiah: *kedua sisi meresolusi ke nama yang sama
di **cakupan pengimpor***. Konflik dimunculkan ketika pengimpor akan menjadi
ambigu — bukan ketika dua modul sekadar mendeklarasikan nama yang sama.

Diperiksa pada stdlib tiga modul di mana dua modul masing-masing
mendeklarasikan `public type S` dan modul ketiga menggunakan nama polos tanpa
me-mount keduanya: proses bake memancarkan **nol** diagnostik konflik ekspor
dan selesai. Tidak ada apa pun di lapisan deklarasi yang berkeberatan.

Yang terjadi justru berada satu lapisan di bawahnya, di dalam tabel tipe, dan
terjadi secara diam-diam. Tabel tersebut mengunci identitas pada pasangan
*(nama sederhana, jenis)* — pemeriksaan konsistensinya sendiri menyatakan
bahwa dua entri dengan nama dan jenis yang sama harus berbagi satu id —
sehingga dua rekaman bernama sama di sana bukanlah konflik melainkan satu tipe
yang didaftarkan dua kali. Deklarasi mana yang bertahan telah ditentukan oleh
aturan berbeda untuk masing-masing separuh tipe: id ditentukan oleh klaim
terakhir, tata letak bidang (*field layout*) oleh pendaftaran pertama. Sebuah
modul dapat menerima konstruktornya sendiri yang memancarkan jumlah bidang
milik modul lain.

Untuk memeriksa nama tipe yang berulang di seluruh modul pustaka standar:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Pola ini melewati pengubah tipe opsional (`affine`, `linear`, `unique`,
`shared`) sebelum nama tipe, mewajibkan `is` sehingga deklarasi tipe terkait
protokol (`type Item;`) dikecualikan, dan mencocokkan pengidentifikasi tipe
berhuruf awal kapital.

Tabrakan yang kedua deklarasinya tidak berbagi nama bidang apa pun gagal secara
lantang di lokasi pemancaran, di mana kompilator menolak menebak offset bidang
yang tidak dikenal. Tabrakan yang berbagi nama bidang adalah himpunan bagian
yang diam-diam terjadi, karena nama tersebut *memang* ada di tata letak yang
bertahan pada indeks yang salah.

:::

## Fallback penelusuran AST untuk privasi {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` menegakkan `Visibility::Public` saat
menelusuri AST modul pada fallback tabel ekspor. Deklarasi privat tetap tidak
terlihat oleh pengimpor, sesuai dengan tabel ekspor eksplisit dan mencegah
referensi transitif ke tipe privat bocor ke cakupan pengimpor.

## Ringkasan invarian {#invariant-summary}

| Mode kegagalan yang dicegah | Akar penyebab | Mekanisme penegakan |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` lintas ID berbeda | Alokator ID paralel | Penghitung `Session` terpadu |
| Berkas yang sama didaftarkan dua kali | Awalan cog tidak terkanonikalisasi | Penghapusan `cog_name` |
| `type not found: Y` saat meresolusi `type X { Y }` yang diimpor | Kebocoran visibilitas tipe privat | Penelusuran AST hanya-publik |
| Himpunan modul usang di pemeriksa tipe setelah pemuatan malas | Cuplikan registri hasil kloning | Pegangan `RwLock<ModuleRegistry>` bersama |

## Keunikan nama tipe publik — kontrak tabel varian {#public-type-name-uniqueness-variant-table-contract}

Tabel konstruktor varian yang menopang setiap pencocokan pola tipe jumlah
dikunci berdasarkan **nama sederhana**, bukan berdasarkan jalur terkualifikasi.
Dua deklarasi `public type Foo is …` yang aktif bersamaan dalam konfigurasi
build yang sama mendaftarkan kedua variannya di bawah kunci `Foo` yang sama;
pendaftaran kedua secara diam-diam menutupi (*shadow*) varian milik pendaftaran
pertama, yang muncul belakangan sebagai panik runtime *"method `Foo.X` not
found"* jauh dari lokasi pendeklarasian ulang.

Pengetatan (*ratchet*) di seluruh stdlib menegakkan keunikan di seluruh
`core/`. Pemeriksaan ini sadar `@cfg` — tipe di balik atribut `@cfg(...)` yang
saling eksklusif (`target_os`, `target_arch`, `runtime`) **tidak** bertabrakan
dan boleh berbagi nama sederhana. Ketika implementasi paralel lintas varian
cfg memang diperlukan, tempatkan masing-masing di balik `@cfg(...)` miliknya
sendiri dan gunakan ulang nama sederhana yang sama.

Disiplin penamaan yang digunakan di `core/` ketika dua implementasi memerlukan
tipe berbeda di bawah nama konseptual yang sama:

  * **Awalan domain** pada implementasi yang lebih lokal / kurang kanonik;
    implementasi dengan jangkauan lebih luas mempertahankan nama polosnya.
    Contoh: `core.database.common.error.DbError` lintas vendor mempertahankan
    `DbError`; yang natif SQLite di
    `core.database.sqlite.native.l7_api.database` menjadi `SqliteApiDbError`.

  * **Awalan vendor** untuk protokol kabel (*wire protocol*): `Pg…`
    (Postgres), `My…` (MySQL). Contoh: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Awalan lapisan** untuk tipe natif sqlite: `Sqlite…` untuk permukaan API
    tingkat tinggi (mis. `SqliteValue` — tipe sel), `SqliteApi…` untuk
    permukaan C-API (mis. `SqliteApiValue`, `SqliteApiDbError`), `SqliteStat…`
    untuk `sqlite3_stmt_status` / jenis penghitung (mis. `SqliteStatStmtKind`).

  * **Akhiran fungsional** untuk tipe penanda: `…Mode` untuk penanda mode
    transaksi (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Nama kanonik** tetap bersama tipe berjangkauan lebih luas: `Frame` →
    `core.term.render.frame` (Frame rendering TUI, sentral pada Lapisan 3
    terminal); `core.database.postgres.wire.frame` menjadi `PgFrame`.

## Kata kunci tercadang dan nama parameter {#reserved-keywords-and-parameter-names}

Dalam `grammar/verum.ebnf`, hanya **3 kata kunci inti** yang dicadangkan secara
tanpa syarat di seluruh tata bahasa: `let`, `fn`, dan `is`.

Dalam **posisi pengikatan dan parameter** (`let <name> = ...`,
`fn f(<name>: T)`, dan pengikatan pola), pengurai (`verum_fast_parser::pattern`)
menolak **54 token kata kunci secara total**: **3 kata kunci tercadang inti**
(`let`, `fn`, `is`) ditambah **51 kata kunci tambahan**:

- **45 token tambahan ditolak oleh `is_reserved_keyword_token` dengan `E071`**:
  kata kunci alur kendali (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), kata kunci deklarasi dan pengubah (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), dan kata yang
  dicadangkan leksikal (`as`, `in`, `checked`, `cofix`, `coinductive`,
  `inductive`, `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`,
  `with`). Menggunakan salah satunya dalam posisi pengikatan memancarkan
  diagnostik terarah:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 token dengan arti non-pengikatan tetap pada posisi pola**:
  `mut`, `ref`, `true`, `false`, `self`, dan `Self`.

Kata kunci kontekstual yang tersisa (seperti `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant`, dan kata kunci DSL bukti)
diterima sebagai pengidentifikasi pengikatan dan parameter jika tidak ambigu.
Lihat **[Referensi → Kata kunci](/id/docs/reference/keywords)** untuk
klasifikasi kata kunci selengkapnya.

## Literal byte-string dalam pola {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` didukung secara langsung: leksikal
menghasilkan `TokenKind::ByteString` dan pengurai pola menanganinya di
`parse_literal_pattern` serta dispatch literal-atau-rentang.

## Auto-deref pointer pintar pada target penugasan {#smart-pointer-auto-deref-on-assignment-target}

Penugasan bidang melalui penerima pointer pintar (`g.val = 100` dengan
`g: MutexGuard<Inner>`) mengikuti aturan auto-deref yang sama seperti pembacaan
bidang.

Cabang field milik `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
menelusuri rantai tipe terkait `Deref.Target` melalui
`protocol_checker.try_find_associated_type(ty, "Target")` hingga tipe dengan
bidang yang diminta muncul (atau tidak ada lagi `Target` yang didefinisikan),
dibatasi hingga 8 lompatan. Deklarasi protokol `Deref`/`DerefMut` milik stdlib
adalah satu-satunya sumber kebenaran — tidak ada daftar pointer pintar yang
dikodekan secara keras (*hardcoded*). Rantai tersusun secara alami:
`Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Pencakupan parameter tipe tingkat metode protokol {#protocol-method-level-type-param-scoping}

Deklarasi protokol seperti

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

memiliki dua lapisan generik yang berperan saat sebuah impl mendaftar:

- parameter tingkat impl (mis. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parameter tingkat metode (`B`, `F` pada `map`)

Jika kedua lapisan berbagi ejaan yang sama (`F` adalah contoh umum), tiga
penjaga harus bekerja sama untuk menjaga keduanya tetap berbeda secara
struktural:

1. **Pada waktu pendaftaran protokol**, setiap generik tingkat metode diikat ke
   `TypeVar` baru di dalam cakupan khusus. Tanpa ini, `fn map<B, F>` diturunkan
   dengan `Type::Named("B")` / `Type::Named("F")` alih-alih `Type::Var(fresh)`
   — yang kemudian tidak dapat didisambiguasi dari referensi bebas bernama sama
   dalam cakupan impl.

2. **`ProtocolMethod.type_param_names`** mencatat daftar nama generik tingkat
   metode. Daftar ini tidak digunakan pada tingkat kabel dari definisi protokol
   itu sendiri, tetapi dibaca selama substitusi berikutnya pada tanda tangan
   metode.

3. **`lookup_all_protocol_methods`** memangkas nama tingkat metode dari
   `subst_map` tingkat impl sebelum memanggil `substitute_type_params`. Ini
   mencegah pengikatan tingkat impl berkunci `Named` menangkap referensi tingkat
   metode berkunci `Named` dengan ejaan yang sama.

`generalize_ordered` juga diperkuat dengan cara yang serupa: varian baru
`generalize_with_vars` mengambil daftar terurut `TypeVar` secara langsung, tanpa
pencarian berbasis nama, untuk kasus (seperti `register_impl_block`) di mana
pemanggil sudah memiliki `TypeVar` tingkat impl maupun tingkat metode dan
menginginkan jaminan perataan posisional.

### Pengurutan ulang perataan posisional {#positional-alignment-reordering}

Ketika sebuah impl mendeklarasikan lebih banyak parameter tipe daripada yang
disebutkan oleh `for_type`, kelebihannya harus ditempatkan SETELAH slot
perataan posisional. Contoh:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Urutan deklarasi: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — hanya 2 slot.
- `receiver.args.len()` di setiap lokasi pemanggilan = 2.

Jika `scheme.vars` disimpan dalam urutan deklarasi, `bind_limit = 2` mengikat
`receiver.args[0]` ke `I` dan `receiver.args[1]` ke `B` — tepat keliru: slot
`F` terlewati dan `B` tercemari oleh tipe klosur. `Maybe<B>` lalu muncul
sebagai `Maybe<fn(Int) -> Int>` pada pemanggilan `.next()`, dan kode pengguna
gagal dengan pesan menyesatkan "expected Int, found fn(Int) -> Int".

Perbaikan: pada waktu pembentukan skema, partisi `TypeVar` tingkat impl
berdasarkan apakah ia muncul di `for_type.free_vars()`:

1. **Blok pertama** — `TypeVar` impl DI DALAM `for_type`, dalam urutan
   deklarasi. `receiver.args` terikat secara posisional di sini.
2. **Blok kedua** — `TypeVar` impl TIDAK DI DALAM `for_type`. Dibiarkan bebas;
   diinferensikan dari batas / unifikasi selama pemanggilan aktual.
3. **Blok ketiga** — `TypeVar` tingkat metode (`<U>` milik metode itu sendiri).

`impl_var_count` menyimpan ukuran blok pertama — sehingga
`bind_limit = impl_var_count` sejajar dengan `receiver.args.len()`. Diterapkan
baik pada cabang Inherent maupun Protocol dari `register_impl_block_inner`.

Cakupan regresi:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — reproduktor
`once_with(|| 5).map(|x| x*10).next()`.

## Penerima pointer pintar yang memanggil metode protokol {#smart-pointer-receivers-calling-protocol-methods}

### Kaskade auto-deref pada titik masuk resolusi metode {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` menelusuri rantai `Deref.Target` milik penerima
(dibatasi hingga 8 lompatan) sebelum menjalankan pencarian metode. Kaskade
berhenti segera setelah tingkat saat ini memiliki metode tersebut — sehingga
`mutex.lock()` tetap terikat ke `Mutex`, bukan ke `T` di dalamnya. Ketika
pembukaan bungkusan (*unwrap*) menghasilkan `Type::DynProtocol` (secara
inheren tak berukuran), penerima dibungkus dalam `&dyn ...` karena dyn-protocol
harus berada di balik referensi agar berfungsi sebagai penerima metode yang
valid.

Pembantu `type_or_dyn_has_method` secara struktural menjawab "apakah tipe ini
memiliki metode di sini?" tanpa penanganan khusus untuk tipe pointer pintar mana
pun — ia menanyakan tabel metode inheren, himpunan implementasi protokol, dan
(untuk dyn-protocol) deklarasi protokol. Tidak ada daftar `Heap`/`Shared`/
`MutexGuard` yang dikodekan secara keras: deklarasi tipe terkait
`Deref.Target` milik stdlib sepenuhnya menggerakkan kaskade.

### Pencarian metode protokol dinamis {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` kini menangani
`Type::DynProtocol { bounds }` sebagai penerima kelas satu: ketika tidak ada
implementasi konkret yang terdaftar (seperti yang selalu terjadi untuk dyn
polos), tanda tangan metode disajikan langsung dari `ProtocolDecl.methods`
milik setiap protokol batas. Ini mencerminkan bagaimana
`(&dyn Protocol).method(...)` selalu melakukan dispatch; tipe dyn-protocol kini
menjadi warga kelas satu dalam jalur pencarian.

### Fallback diagnostik {#diagnostic-fallback}

Dispatch `Heap<dyn P>.method()` langsung telah terhubung penuh melalui kaskade
+ resolusi pascakaskade (di bawah). Petunjuk `MethodNotFound` residual tetap
ada sebagai jaring pengaman: ketika kondisi hulu mencegah kaskade menyebar
pada lokasi pemanggilan tertentu, pengguna mendapatkan penunjuk ke solusi
sementara deref eksplisit alih-alih pesan bisu "no method named …":

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Dalam kondisi normal diagnostik ini tidak lagi muncul untuk
`Heap<dyn P>` / `Shared<dyn P>`; kemunculannya dalam keluaran menandakan bug
pada kaskade dan harus dilaporkan.

### Resolusi protokol dinamis pascakaskade {#post-cascade-dyn-protocol-resolution}

Kaskade mendarat di `&dyn P` untuk `Heap<dyn P>` / `Shared<dyn P>`, tetapi
cabang **awal** DynProtocol (yang mencocokkan penerima `DynProtocol` polos)
berjalan sebelum kaskade, sehingga bentuk terbungkus akan melewatkannya.
Resolusi **pascakaskade** mencerminkan cabang awal tersebut:

1. Kupas satu lapisan referensi (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) dari `recv_ty`.
2. Jika tipe yang terkupas adalah `Type::DynProtocol { bounds, .. }`, iterasi
   `bounds` dan sajikan metode dari
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Periksa tipe argumen dan kembalikan tipe metode milik protokol.

Digabungkan dengan kaskade, ini menutup rantai lengkapnya:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` juga mengupas satu lapisan referensi sehingga kondisi
berhenti kaskade sepakat dengan pemecah pascakaskade: jika `&dyn P` sudah
memiliki metodenya, kaskade berhenti alih-alih menelusuri target lebih lanjut
tanpa hasil.

Cakupan regresi:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` mencakup ketiga bentuk —
`Heap<dyn P>`, `Shared<dyn P>`, dan `&dyn P` langsung.
