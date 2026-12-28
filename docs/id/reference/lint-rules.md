---
sidebar_position: 12
title: Aturan lint
description: "Dokumentasi Verum: Aturan lint."
locale: "id"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/id/docs/reference/lint-rules"
---

# Katalog aturan lint {#lint-rules-catalogue}

Aturan lint yang dikelompokkan di sini terbagi ke dalam empat kategori — **safety** (keamanan),
**verification** (verifikasi), **performance** (performa), dan **style** (gaya) — masing-masing dengan
makna tersendiri saat Anda memilih preset:

- Preset `strict` menaikkan setiap peringatan **safety** dan
  **verification** menjadi *error*. Gerbang CI yang menginginkan batas
  tegas agar tidak ada pelanggaran yang lolos menggunakan preset ini.
- Preset `relaxed` menurunkan peringatan menjadi *info* dan info menjadi
  *hint*. Mode saran yang ramah IDE dan tidak pernah menggagalkan build.
- Preset `recommended` (baku) mempertahankan setiap aturan pada tingkat
  keparahan bawaannya. Pilihan jalan tengah.

Setiap aturan memiliki nama kebab-case yang stabil. Nama itulah yang Anda
berikan ke `[lint.severity]`, ke atribut `@allow / @deny / @warn`, serta ke
filter `--severity` — linter tidak pernah meminta Anda menuliskan hal
yang sama dengan dua cara berbeda.

Untuk memeriksa atau mencetak aturan langsung dari biner tanpa meninggalkan
terminal:

```bash
verum lint --list-rules                # daftar terurut abjad beserta kategori
verum lint --explain unused-import     # dokumentasi lengkap + contoh satu aturan
```

Untuk konfigurasi, lihat **[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)**.
Untuk penggunaan CLI, lihat **[Referensi → Perintah CLI → `verum lint`](/id/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Templat dokumentasi aturan"}
Setiap entri aturan di bawah mengikuti pola yang sama:

- Tajuk `` ### `<nama-aturan>` — *<level>* [— <kategori>] ``.
- Ringkasan satu baris yang menjelaskan bentuk bug yang ditangkap aturan tersebut.
- Contoh **memicu aturan** (*fires-on*) — cuplikan terkecil yang memicu aturan.
- Contoh **tidak memicu aturan** (*silent-on*) yang menunjukkan bentuk yang telah diperbaiki.
- Opsi konfigurasi (bila aturan memilikinya) di bawah `[lint.<section>]`.
- Referensi silang ke aturan terkait.

Saat Anda menulis aturan kustom, ikuti templat yang sama — halaman
dokumentasi yang dihasilkan akan terbaca seragam dengan bagian lain katalog ini.
:::

## Verifikasi {#verification}

Khas Verum. Aturan-aturan ini mencakup tipe penyempurnaan, verifikasi
formal, dan celah ketepatan pembuktian yang tidak dapat diungkapkan oleh
linter lain karena tidak ada bahasa lain yang memiliki lapisan ini.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Fungsi dengan parameter atau nilai kembalian bertipe penyempurnaan tidak
memiliki anotasi `@verify`. Tipe penyempurnaan mendeskripsikan suatu
kewajiban; fungsi yang tidak pernah membuktikannya berarti meminta runtime
untuk melakukan pemeriksaan tersebut.

```verum
// memicu aturan
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// membungkam lint — kewajiban kini diperiksa secara formal.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — berbasis AST {#redundant-refinement-hint-ast-driven}

Predikat penyempurnaan yang selalu bernilai `true` tidak menambah apa pun
dibandingkan tipe dasar tanpa penyempurnaan — hapus `{ … }` untuk menyederhanakan.

```verum
// memicu aturan (predikat selalu bernilai true)
type Always is Int{ true };

// dibungkam — batasannya bermakna
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — berbasis AST {#empty-refinement-bound-error-ast-driven}

Batasan penyempurnaan **tanpa penghuni** (*no inhabitants*) — tipe tersebut
tidak akan pernah dapat memiliki nilai. Hampir selalu merupakan kesalahan
salin-tempel. Diagnostik mencetak rentang kosong tersebut:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Fungsi publik menerima atau mengembalikan parameter `Int` / `Text` mentah
tanpa penyempurnaan. Sistem tipe tidak dapat mengekspresikan batasan
penggunaan, sehingga setiap pemanggil diizinkan meneruskan nilai apa pun;
bug baru tertangkap saat runtime. Nonaktif secara baku; aktifkan dengan:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// memicu aturan (parameter Int mentah)
public fn add(a: Int, b: Int) -> Int { a + b }

// dibungkam — penggunaan dinyatakan eksplisit di tingkat tipe
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Sebuah fungsi menggunakan tipe penyempurnaan pada posisi tanda tangan mana
pun, tetapi tidak memiliki `@verify(...)`. Kewajiban di tingkat tipe
tersebut akhirnya hanya diperiksa saat runtime, sehingga menghilangkan nilai
verifikasi statis dari penyempurnaan. Aktifkan dengan:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// memicu aturan
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// dibungkam — memiliki @verify (strategi apa pun)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Setiap fungsi publik sebaiknya mendeklarasikan strategi verifikasinya —
`runtime`, `static`, `formal`, dan sebagainya. Tingkat keparahan bakunya
adalah `hint` karena tidak setiap proyek ingin setiap `fn` publik
diverifikasi secara formal. Aktifkan dengan:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Untuk basis kode yang kritis terhadap keamanan, ini mengubah "Anda lupa
`@verify`" menjadi galat build.

## Keamanan {#safety}

### `parse-error` — *error* {#parse-error-error}

Aturan meta. Menampilkan kegagalan parser sebagai diagnostik terstruktur
sehingga pengguna mengetahui bahwa separuh alur lint berbasis AST dilewati
untuk berkas tersebut. Aturan pemindaian teks di atas tetap berjalan; tahap
berbasis AST (penyempurnaan / kapabilitas / konteks / linearitas / lintas
berkas) TIDAK berjalan karena membutuhkan `Module` yang telah diparsing.

Satu isu per galat parser (parser dapat melaporkan daftar kecil ketika
mampu melakukan pemulihan). Diagnostik membawa rentang dan pesan asli dari
parser; kolom `suggestion`, bila ada, merupakan petunjuk pemulihan parser.

```text
// memicu aturan — kurung kurawal tidak seimbang
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// dibungkam — terbentuk dengan benar
fn main() { let x = 1; }
```

Aturan ini selalu aktif. Aturan ini tidak dapat dibungkam melalui
`[lint.severity]` atau `@allow` karena kehilangan cakupan AST tidak pernah
menjadi pilihan pengguna — hal ini selalu mencerminkan berkas yang rusak.
Perbaiki galat parsing untuk membungkamnya.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Fungsi menggunakan suatu konteks (misalnya `Logger.info(...)`) tanpa
deklarasi `using [Logger]` yang sesuai dalam cakupan. Runtime akan gagal
dengan panik konteks hilang; aturan ini menangkapnya pada waktu lint.

```verum
// memicu aturan — Database tidak dideklarasikan
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// dibungkam
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Variabel `mut` ditangkap oleh closure `spawn`. Ini merupakan risiko
*data-race* — induk dan tugas yang di-spawn sama-sama dapat menulis ke
memori yang sama.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // memicu aturan
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagasi galat tanpa konteks — `?` melempar ulang galat internal tanpa
menjelaskan *apa yang sedang dicoba dilakukan*. Tambahkan `.context("…")`
agar pesan yang dihasilkan dapat ditindaklanjuti.

```verum
let bytes = fs.read("config.json")?;            // memicu aturan
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Hasil dari fungsi yang mengembalikan `Result<T, E>` (atau tipe `@must_use`
apa pun) diabaikan tanpa diperiksa. Galat menghilang secara diam-diam.

```verum
// memicu aturan — galat dibuang
write_to_disk(&buf);

// dibungkam — penanganan eksplisit
let _ = write_to_disk(&buf);          // pembuangan disengaja
write_to_disk(&buf)?;                 // propagasi
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Tipe yang mendefinisikan metode pelepasan sumber daya secara manual (`close()`
atau `free()`) tidak memiliki implementasi destruktor otomatis.
Mengandalkan pemanggil untuk mengingat pemanggilan `close()` secara eksplisit
dapat membocorkan sumber daya pada pengembalian lebih awal atau jalur galat.

Protokol destruktor pustaka standar Verum di `core.base.protocols`
adalah `Drop` (`fn drop(&mut self)`), yang dipanggil secara otomatis oleh
runtime saat nilai yang dimiliki keluar dari cakupan:

```verum
// memicu aturan — close() manual tanpa protokol destruktor
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// pembersihan RAII idiomatis menggunakan core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Pemeriksaan pemindaian teks saat ini"}
Tahap pemindaian teks `missing-cleanup` saat ini memeriksa tajuk
`implement Cleanup for <Type>` alih-alih `implement Drop for <Type>`.
Jika sebuah tipe sumber daya mengimplementasikan `Drop` dan masih memicu
`missing-cleanup`, bungkam pada deklarasinya dengan
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Pemanggilan pemblokiran (`recv`, `await`, `join`) tanpa batas waktu
(*timeout*). Rekan komunikasi yang macet dapat menggantung pemanggil
selamanya; tentukan tenggat waktu.

```verum
let v = rx.recv();                              // memicu aturan — memblokir selamanya
let v = timeout(5.secs(), rx.recv_fut()).await; // dibungkam
```

Tidak ada `recv_with_timeout`. Sebuah `Receiver` menyediakan `recv` /
`try_recv` sinkron dan `recv_fut()` yang dapat di-await; tenggat waktu
berasal dari kombinator generik `timeout(duration, future)` di
`core.async.timer`. (`send_timeout` memang ada dan merupakan pasangan
asimetrisnya — komentar dokumentasinya sendiri menyebut `recv_timeout`
yang tidak pernah dibuat.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Fungsi publik mengekspos `&unsafe T` dalam API-nya. Tingkat tidak aman ini
memiliki overhead nol, tetapi memerlukan bukti keamanan manual di setiap
titik pemanggilan; menjauhkannya dari permukaan publik memaksa bukti
tersebut berada di kode pelaksana, bukan di kode setiap konsumen.

```verum
// memicu aturan
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// dibungkam — bungkus bagian dalam yang tidak aman di balik permukaan terperiksa
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Tingkatannya merupakan bagian dari REFERENSI, bukan metode cast: `&unsafe x`,
    // jangan pernah `x.as_unsafe()` — yang tidak dideklarasikan di mana pun
    // dan tidak ada dalam tata bahasa juga.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Fungsi mendeklarasikan blok `unsafe { ... }` tetapi tidak membawa atribut
`@cap(...)`. Sistem kapabilitas Verum membuat setiap pelonggaran keamanan
menjadi eksplisit di tingkat tipe; aturan ini mengubah konvensi tersebut
menjadi pemeriksaan statis. (Catatan: `@cap(...)` saat ini belum terdaftar
di validator atribut kompilator dan memancarkan `W0400`; lihat
[registri atribut](/id/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // memicu aturan

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // dibungkam
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Gagasan yang sama untuk deklarasi FFI. Item yang dianotasi `@ffi(...)` atau
`@extern(...)` juga harus mendeklarasikan `@cap(...)` agar kapabilitas
batas asing tetap dapat ditelusuri.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // memicu aturan

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // dibungkam
```

### `forbidden-context` — *error* {#forbidden-context-error}

Fungsi menggunakan konteks (`using [X]`) yang dilarang oleh
`[lint.context_policy.modules]` proyek pada jalur modulnya. Nonaktif
secara baku; aktifkan dengan mendeklarasikan aturan:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Kecocokan paling spesifik yang menang (`"core.math.*"` mengalahkan
`"core.*"`). Diagnostik menyebutkan jalur modul, konteks yang melanggar,
pola glob yang cocok, dan alasannya:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Performa {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Sebuah rekaman berukuran ≥ 256 byte (baku) diteruskan berdasarkan nilai,
bukan berdasarkan referensi, sehingga menyalin banyak byte pada setiap
pemanggilan.

```verum
fn render(scene: Scene) { … }         // memicu aturan (Scene berukuran besar)
fn render(scene: &Scene) { … }        // dibungkam
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Perulangan rapat dengan banyak dereferensi referensi yang dikelola CBGR
(referensi generasional berbasis kapabilitas). Setiap dereferensi memakan
overhead target `< 15 ns`; mempromosikannya ke `&checked` (terbukti aman
oleh kompilator) menurunkannya menjadi 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // memicu aturan — &data dikelola CBGR
}
// setelah promosi:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` tanpa batas kapasitas dapat tumbuh hingga OOM saat
produksi berlangsung tidak seimbang. Tentukan batas kapasitas secara eksplisit.

```verum
let (tx, rx) = unbounded_channel();              // memicu aturan
let (tx, rx) = bounded(1024);       // dibungkam
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` pada nilai yang tidak lagi digunakan setelah titik ini —
memindahkannya (*move*) sebenarnya gratis. Sering terjadi saat merefaktor
peminjaman (*borrow*).

```verum
// memicu aturan — `name` dikonsumsi pada penggunaan terakhir, tidak perlu clone
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// dibungkam — versi move lebih pendek dan lebih cepat
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` menghapus `.clone()` di akhir secara otomatis; muatan `fix.edits`
membawa rentang byte yang presisi untuk tindakan kode LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Menegakkan anggaran biaya dereferensi CBGR per-modul yang dideklarasikan di
bawah `[lint.cbgr_budgets]`. Referensi CBGR terkelola (`&` / `&mut`) di dalam
modul yang anggaran `max_check_ns`-nya berada di bawah biaya per-dereferensi
efektif memicu aturan ini; promosikan referensi panas ke `&checked` (terbukti
oleh kompilator, 0 ns) atau `&unsafe` (bukti keamanan manual, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # JSON profil opsional

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = referensi terkelola dilarang
```

Resolusi memilih pola modul paling spesifik dan kembali ke
`default_check_ns`. Ketika `measurements` menunjuk ke profil JSON yang dapat
dibaca dan cocok dengan skema di bawah, `deref_ns_p99` tercatat milik modul
tersebut dibandingkan dengan `max_check_ns` (memicu ketika
`max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Ketika `measurements` dihilangkan, tidak ada, atau tidak dapat diparsing,
penegakan menggunakan estimasi statis 15 ns per-dereferensi (memancarkan
peringatan stderr jika berkas yang dikonfigurasi gagal diparsing): setiap
modul yang anggarannya di bawah 15 ns menandai setiap referensi `&` / `&mut`
terkelola secara statis.

## Gaya {#style}

### `unused-import` — *warn* {#unused-import-warn}

Pernyataan `mount` yang hasil impornya tidak pernah digunakan di dalam
berkas. Berbasis AST saat berkas berhasil diparsing; beralih ke pemindaian
teks jika tidak.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Gaya Rust atau sintaks usang lainnya yang tidak terkompilasi menjadi
Verum yang valid, atau yang dulunya valid dan telah dihapus. Diagnostik
mencetak pengganti yang benar:

| Gaya Rust | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` pemisah jalur | `.` |

Untuk `Box::new(x)`, terapkan perubahan yang disarankan secara manual.
Temuan lainnya, seperti `Vec<T>`, memiliki suntingan yang dapat diterapkan
langsung oleh `verum lint --fix`.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Cabang `match` dengan badan kosong atau badan hanya berupa `()`. Hapus
cabang tersebut (biarkan penangkap semua `_` yang menanganinya) atau
tambahkan badan.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Komentar `TODO` / `FIXME` / `HACK` di kode produksi (yakni bukan di `tests/`
/ `benches/`). Atur tingkat keparahan atau bungkam per jalur melalui
`[lint.severity]` atau `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Ekspresi `match` dengan hanya satu cabang non-`_`. Penggunaan `if let`
lebih ringkas dan lebih jelas.

```verum
// memicu aturan
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// lebih disarankan
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Ekspresi kompleks (pemanggilan metode berantai, pemanggilan generik) tanpa
anotasi tipe eksplisit. Anotasi membuat tipe hasil inferensi terlihat
jelas bagi pembaca.

### `shadow-binding` — *info* {#shadow-binding-info}

Pengikatan `let` membayangi (*shadow*) pengikatan dari cakupan luar. Bungkam
secara lokal dengan `@allow("shadow-binding")` atau sesuaikan tingkat
keparahan di bawah `[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // memicu aturan
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Pengidentifikasi tidak cocok dengan konvensi `[lint.naming]` proyek.
Per konstruksi: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Nilai yang dikenali:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # pengecualian FFI / konvensi
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // memicu aturan (fn harus snake_case)
type bad_type is Int;    // memicu aturan (type harus PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Baris sumber melebihi `[lint.style].max_line_length` karakter. Menghitung
*karakter* UTF-8, bukan byte. Baku 100; atur ke 0 untuk menonaktifkan.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Badan fungsi melebihi `[lint.style].max_fn_lines`. Panjang dihitung dari
rentang sumber item — kata kunci `fn` hingga kurung kurawal penutup.
Baku 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Fungsi mendeklarasikan lebih banyak parameter daripada `[lint.style].max_fn_params`.
Baku 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Ekspresi `match` memiliki lebih banyak cabang daripada `[lint.style].max_match_arms`.
Menelusuri AST, sehingga `match` bersarang diperiksa secara terpisah.
Baku 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Fungsi atau tipe publik tidak memiliki komentar dokumentasi `///`.
Deteksi memindai baris sumber tepat di atas item, melewati baris kosong
dan atribut `@`, hingga menemukan `///` (dibungkam) atau hal lain
(memicu aturan).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // memicu aturan

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // dibungkam
```

### `architecture-violation` — *error* {#architecture-violation-error}

Sebuah `mount` melintasi batas lapisan (tidak ada di `allow_imports`) atau
cocok dengan larangan eksplisit. Nonaktif secara baku; aktifkan dengan
mendeklarasikan lapisan dan/atau larangan:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Resolusi lapisan: kecocokan awalan segmen teratas paling spesifik.
Resolusi larangan: kunci seperti `"core.crypto"` mencakup `core.crypto`
dan setiap jalur bersarang di bawahnya (`core.crypto.sign`, …); pola glob
juga berfungsi (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Aturan meta yang mencakup setiap entri buatan pengguna di `[[lint.custom]]`
yang menggunakan blok `[lint.custom.ast_match]` alih-alih `pattern` regex.
Setiap aturan pengguna memancarkan diagnostik dengan `name`-nya sendiri dan
mengikuti alur tingkat keparahan standar (`[lint.severity]`, penimpaan
per berkas, `@allow(...)` dalam sumber, filter `--severity`).

Pencocok AST menyediakan empat bentuk — cakupan lengkap atas pola yang
paling sering ingin diekspresikan tim tanpa harus menulis tahap Rust:

| `kind` | Pemilih | Memicu pada |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | Pemanggilan `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | Pemanggilan bebas jalur bertitik (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | Item yang dianotasi dengan `@attr` |
| `unsafe_block` | (tidak ada) | Setiap blok `unsafe { … }` |

Contoh penerapan:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Aturan pola AST jauh lebih presisi daripada aturan regex — aturan ini
menelusuri modul hasil parsing melalui `verum_ast.Visitor`, sehingga tidak
akan memicu pada teks di dalam literal string atau komentar. Skema
lengkapnya didokumentasikan di
[`[[lint.custom]]` · Aturan pola AST](/id/docs/reference/lint-configuration#ast-pattern-rules).

## Aturan lintas berkas {#cross-file-rules}

Aturan-aturan ini bekerja pada korpus yang telah terhimpun, bukan satu
berkas pada satu waktu. Aturan ini dijalankan pada fase pasca-agregasi
setelah setiap tahap per berkas selesai, sehingga dapat melihat graf
`mount` secara lengkap + himpunan lengkap simbol publik + sumber setiap
berkas. Berguna untuk aturan yang membutuhkan pandangan tingkat proyek:
deteksi siklus, pencarian kode mati, dan konsistensi API publik.

### `circular-import` — *error* {#circular-import-error}

DFS di atas graf `mount`; melaporkan setiap siklus satu kali pada simpul
masuknya, dengan rantai lengkap di dalam pesan (`a → b → c → a`). Hanya
memicu pada siklus yang seluruhnya berada di dalam korpus —
`mount-cycle-via-stdlib` menangkap varian yang lebih sulit ketika siklus
disamarkan melalui ekspor ulang pustaka standar.

```verum
// memicu aturan — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a bergantung pada b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // dan b bergantung pada a — siklus
public fn from_b() { a.from_a(); }
```

Perbaikan standar: ekstrak tipe bersama ke modul daun ketiga yang dapat
di-mount oleh keduanya.

### `orphan-module` — *hint* {#orphan-module-hint}

Berkas `.vr` di bawah `src/` yang tidak di-mount oleh berkas lain.
Melewati konvensi titik masuk (`main.vr` / `lib.vr` / `mod.vr`) serta
berkas apa pun yang nama bertitiknya memiliki awalan yang sudah di-mount —
`mount foo` mencakup `foo.bar` secara implisit.

### `dead-module` — *hint* {#dead-module-hint}

Sebuah berkas tidak dapat dijangkau dari titik masuk mana pun di sepanjang
graf `mount`. Berbeda dari `orphan-module`: `orphan-module` berarti
*"tidak ada yang melakukan mount terhadapnya"*; `dead-module` berarti
*"tidak ada rantai mount dari titik masuk yang mencapainya"* — sebuah
berkas dapat saja di-mount sekaligus tidak terjangkau ketika rantai itu
sendiri mati.

### `unused-public` — *hint* — opt-in {#unused-public-hint-opt-in}

Simbol publik yang namanya tidak muncul sebagai pengidentifikasi berdiri
sendiri di berkas lain mana pun. Heuristik — penggantian nama terkualifikasi
dan penggunaan reflektif berada di luar cakupan; nonaktif secara baku
untuk menghindari laporan mengganggu pada proyek pustaka yang konsumennya
berada di luar ruang kerja. Aktifkan melalui:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Simbol non-publik tanpa pemanggil di berkasnya sendiri. Melengkapi
`unused-public`; bersama-sama keduanya mencakup kode mati di kedua sisi
batas visibilitas. Melewati `main` / `init` / `_start` — titik masuk
runtime direferensikan secara eksternal.

```verum
// memicu aturan — helper bersifat privat dan tidak pernah dipanggil
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// dibungkam — main memanggil helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Gunakan `@allow("unused-private")` pada deklarasi ketika simbol memang
sengaja dipertahankan untuk penggunaan mendatang; aturan akan tetap diam
untuk satu item tersebut tanpa menonaktifkan dirinya di seluruh berkas.

### `inconsistent-public-doc` — *hint* — opt-in {#inconsistent-public-doc-hint-opt-in}

Sebuah modul mengekspor K simbol publik, dan M di antaranya memiliki
komentar dokumentasi `///`. Memicu saat 0 < M < K — kasus
ketidakkonsistenan. Kondisi semua-atau-tidak-sama-sekali dibiarkan saja
(sebagian modul memang sah tidak memerlukan dokumentasi; itu pilihan
pengguna). Aktifkan melalui:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Berkas korpus pengguna melakukan mount terhadap jalur pustaka standar
(`core.X`, atau `stdlib.X` warisan) yang segmen pertamanya setelah awalan
bertumpukan dengan ruang nama pengguna tingkat atas. Menangkap siklus
bolak-balik yang terlewat oleh `circular-import` karena pustaka standar
merupakan kotak hitam dari sudut pandang linter. Positif palsu jarang
terjadi tetapi tetap mungkin — bungkam dengan
`@allow("mount-cycle-via-stdlib")` ketika jalur tersebut merupakan
penerusan yang sah dengan nama berbeda.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Tanda tangan simbol publik menyebut `&unsafe` atau `unsafe fn`. Menangkap
kebocoran permukaan tidak aman yang tidak disengaja di batas API publik
proyek. Pemindaian tanda tangan bekerja di tingkat teks pada sumber
deklarasi; tingkat positif palsunya rendah karena token-token tersebut
hampir tidak pernah muncul dalam kode yang aman.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Pass verifikasi berbasis AST (`BoolEqInConjunctionPass` di
`lint_engine.rs`) yang menandai pemeriksaan kesetaraan boolean di dalam
konjungsi logis (misalnya `flag == true && ...` atau `a == false && ...`)
di mana predikat boolean langsung atau negasi lebih jelas dan menghindari
pengodean SMT yang berlebihan.

## Referensi silang tingkat keparahan / kategori {#severity-category-cross-reference}

| Aturan | Kat. | Baku | Implementasi |
|------|------|---------|----------------|
| `missing-context-decl` | safety | error | pemindaian teks |
| `deprecated-syntax` | style | error | pemindaian teks + autofix |
| `mutable-capture-in-spawn` | safety | error | pemindaian teks |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | pemindaian teks |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | pemindaian teks |
| `missing-error-context` | safety | warn | pemindaian teks |
| `large-copy` | performance | warn | pemindaian teks |
| `unused-result` | safety | warn | pemindaian teks |
| `missing-cleanup` | safety | warn | pemindaian teks |
| `unbounded-channel` | performance | warn | pemindaian teks |
| `missing-timeout` | safety | warn | pemindaian teks |
| `redundant-clone` | performance | warn | pemindaian teks |
| `empty-match-arm` | style | warn | pemindaian teks |
| `todo-in-code` | style | warn | pemindaian teks |
| `unsafe-ref-in-public` | safety | warn | pemindaian teks |
| `cbgr-hotspot` | performance | info | pemindaian teks |
| `single-variant-match` | style | hint | pemindaian teks |
| `missing-type-annotation` | style | hint | pemindaian teks |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (korpus) |
| `orphan-module` | style | hint | **AST** (korpus) |
| `unused-public` | style | hint | **AST** (korpus, opt-in) |
| `unused-private` | style | hint | **AST** (korpus) |
| `dead-module` | style | hint | **AST** (korpus) |
| `inconsistent-public-doc` | style | hint | **AST** (korpus, opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (korpus) |
| `pub-exports-unsafe` | safety | warn | pemindaian teks |
| `parse-error` | safety | error | meta-aturan parser |
| `custom-ast-rule` | style | warn | **AST** (ditulis pengguna) |
| `shadow-binding` | style | info | pemindaian teks |

Aturan berbasis AST (dibangun di atas `verum_ast.Visitor`) bebas positif
palsu pada cakupannya — `redundant-refinement` tidak dapat terkecoh oleh
`{ true }` di dalam literal string atau komentar, tidak seperti aturan
pemindaian teks. Kedua mesin tersebut saling melengkapi: aturan AST membaca
*struktur*, aturan pemindaian teks membaca *string*, dan masing-masing
adalah alat yang tepat untuk satu bentuk bukti.

## Keluarga lint internal kompilator {#compiler-internal-lint-families}

Aturan `verum lint` mandiri di atas menggunakan pengidentifikasi
**kebab-case** dan dicacah oleh `verum lint --list-rules`. Sekumpulan lint
internal kompilator yang terpisah (didefinisikan di `verum_compiler::lint`)
dipancarkan selama kompilasi (`verum build`) untuk menangkap ketidaksinkronan
pada subsistem intrinsik, staged-meta, dan pustaka standar. Aturan tersebut
menggunakan pengidentifikasi **snake_case** serta kode `Wxxxx` / `Exxxx` yang
diambil dari tiga rentang:

* `09xx` — diagnostik pemanggilan intrinsik (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnostik evaluasi staged-meta (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — bahaya API pustaka standar (`W0505` / `E0500`).

Pada `verum build`, opsi `-D <name>`, `-W <name>`, `-A <name>`, dan
`-F <name>` mengonfigurasi lint build yang diterima oleh
`verum_compiler::lint::LintConfig` (semua aturan `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity`,
dan `warnings`). Keluarga internal kompilator ini terpisah dari katalog
`verum lint` dan tidak muncul di `verum lint --list-rules`.

### `intrinsic_*` — diagnostik pemanggilan intrinsik {#intrinsic-intrinsic-call-diagnostics}

Memicu ketika fungsi yang dianotasi `@intrinsic("name")` direferensikan
dengan cara yang tidak cocok dengan bentuk registri.

| Aturan                         | Baku | Kode Warn / Error | Memicu pada                                                             |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | warn    | `W0901` / `E0901` | Referensi ke `@intrinsic("name")` yang entri registrinya tidak ada. |
| `intrinsic_arg_count`        | error   | `W0900` / `E0902` | Jumlah argumen salah pada titik pemanggilan intrinsik terdaftar.       |
| `intrinsic_arg_type`         | error   | `W0900` / `E0903` | Tipe argumen salah — pemeriksa tipe intrinsik menolak bentuk panggilan.   |
| `intrinsic_protocol_bound`   | error   | `W0900` / `E0904` | Tipe argumen gagal memenuhi batasan protokol intrinsik (mis. `Add` untuk `+`). |
| `intrinsic_platform`         | error   | `W0900` / `E0905` | Intrinsik tidak tersedia pada platform target saat ini.           |
| `intrinsic_const_eval`       | error   | `W0900` / `E0906` | Pemanggilan intrinsik yang dievaluasi `@const` menyimpang atau menghasilkan galat bertipe. |
| `intrinsic_deprecated`       | warn    | `W0902` / `E0900` | Referensi ke intrinsik terdaftar yang telah usang; sarankan penggantinya. |
| `intrinsic_unstable`         | warn    | `W0903` / `E0900` | Referensi ke intrinsik yang tidak stabil; menaikkannya ke allow menonaktifkan peringatan. |

### Diagnostik staged-meta {#staged-meta-diagnostics}

Memicu dari evaluator staged-meta (tahap evaluasi `meta fn` / `meta(N)` /
`@const` / `@derive` / `@cfg`) ketika disiplin tahapan dilanggar.

| Aturan                    | Baku | Kode Warn / Error | Memicu pada                                                                                     |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error   | `W1000` / `E1001` | `quote { ... }` di dalam fungsi `meta` / `meta(N)` menghasilkan kode untuk tahap yang salah (Tahap N harus menghasilkan Tahap N−1). |
| `cross_stage_call`      | error   | `W1000` / `E1002` | Fungsi `meta` bertahap lebih tinggi memanggil langsung fungsi bertahap lebih rendah alih-alih menghasilkan kode yang memanggilnya. |
| `stage_overflow`        | error   | `W1000` / `E1003` | Fungsi mendeklarasikan tahap yang melampaui `max_stage_level` yang dikonfigurasi di `Verum.toml`. |
| `cyclic_stage`          | error   | `W1000` / `E1004` | Graf pemanggilan tahap antar fungsi `meta` mengandung siklus (tidak akan berhenti pada waktu kompilasi). |
| `invalid_stage_escape`  | error   | `W1000` / `E1005` | Pelolosan tahap `$(stage N){ expr }` (atau `lift(expr)`) menentukan tahap yang tidak valid atau tidak terikat. |
| `unused_stage`          | warn    | `W1001` / `E1000` | Fungsi `meta(N)` didefinisikan tetapi tidak pernah dipanggil selama kompilasi. |
| `stage_downgrade`       | warn    | `W1002` / `E1000` | Fungsi `meta(N)` hanya menghasilkan kode untuk Tahap N−2 atau lebih rendah dan dapat diturunkan ke tahap yang lebih rendah. |

### Bahaya API pustaka standar {#stdlib-api-hazards}

| Aturan              | Baku | Kode Warn / Error | Memicu pada                                                                                        |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn    | `W0505` / `E0500` | `Map.get(key)` digunakan padahal `Map.get_or(key, default)` atau pencocokan pola pada nilai kembali `Maybe` adalah idiom yang direkomendasikan. |

## Cara mengendalikan tingkat keparahan aturan {#how-to-control-rule-severity}

Tiga cara, dari yang paling spesifik hingga paling luas:

```toml
# 1. Per aturan, berdasarkan nama (paling presisi)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Berdasarkan preset
[lint]
extends = "strict"           # menaikkan peringatan safety/verification menjadi error

# 3. Berdasarkan kategori — implisit melalui tabel preset di atas.
```

Ditambah kendali di titik pemanggilan langsung di dalam sumber itu sendiri —
nama aturan kebab-case harus dikutip sebagai literal string (tanpa tanda kutip,
`unused-import` diparsing sebagai pengurangan). Rentang sumber paling spesifik
menang saat terjadi tumpang tindih, dan `@allow` membungkam diagnostik yang
cocok sebelum pencarian tingkat keparahan konfigurasi dijalankan:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* opt this type back into stricter checking */ };
```

Nama aturan yang diteruskan ke `@allow` / `@deny` / `@warn` adalah
pengidentifikasi kebab-case yang sama dengan yang ditampilkan di
`verum lint --list-rules`.

## Lihat juga {#see-also}

- **[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)** — skema lengkap.
- **[Referensi → Perintah CLI → `verum lint`](/id/docs/reference/cli-commands#verum-lint)** — daftar opsi.
- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
