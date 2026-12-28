---
sidebar_position: 2
title: Panduan gaya
description: "Penamaan, pemformatan, impor, idiom — konvensi yang diikuti oleh stdlib."
locale: "id"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/id/docs/guides/style-guide"
---

# Panduan gaya {#style-guide}

Konvensi yang digunakan oleh `core/` dan kompilator itu sendiri. Diterapkan
oleh `verum fmt`; ditegakkan (dengan penimpaan) oleh `verum lint`.

## Mulai cepat {#quick-start}

Cuplikan referensi yang mengikuti setiap aturan penamaan dan pemformatan dalam
panduan ini (konstanta `SCREAMING_SNAKE_CASE`, tipe dan varian `UpperCamelCase`,
fungsi `snake_case`, serta pencocokan varian terkualifikasi):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Lembar contekan sekilas {#style-cheat-sheet}

| Elemen | Konvensi | Contoh |
|---|---|---|
| Tipe, rekaman, varian jumlah, protokol | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Fungsi, metode, lokal, field, modul | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Konstanta & statik | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibilitas | `public`, `public(cog)`, `public(super)`, privat bawaan | `public fn open(...)` |
| Pemformatan (`verum.toml` `[fmt]`) | 4 spasi, `max_width = 100`, koma penutup, mount terurut | `verum fmt --check` |
| Pengujian | `@test` / `@property` tingkat atas di bawah `tests/*.vr` | `verum test` |

## Penamaan {#naming}

### Tipe {#types}

`UpperCamelCase`. Konstruktor tipe (varian) menggunakan kapitalisasi yang sama.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protokol {#protocols}

`UpperCamelCase`, biasanya berupa kata kerja atau kata sifat.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Fungsi, metode, variabel {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Konstanta & statis {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Modul {#modules}

`lower_snake_case`, tunggal untuk konsep, jamak ketika modul mengumpulkan
banyak instans.

```
core.net.tcp           // konsep
core.collections       // koleksi tipe
core.math.linalg       // sub-bidang
```

### Parameter generik {#generic-parameters}

Satu huruf, huruf kapital, bermakna bila memungkinkan. Gunakan `T` untuk
parameter tipe tunggal, `K`/`V` untuk kunci/nilai, `E` untuk galat, `F` untuk
fungsi, `S` untuk keadaan, `I` untuk iterator.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Masa hidup {#lifetimes}

Verum tidak memerlukan anotasi masa hidup pada tanda tangan — CBGR (referensi
generasional berbasis kapabilitas) dan analisis pelolosan (escape analysis)
mengelola keamanan referensi. Token masa hidup (`'a`, `'b`) diterima oleh
pengurai demi keterbacaan atau migrasi dari bahasa lain, tetapi token tersebut
dibuang dan tidak menegakkan batasan peminjaman. Abaikan token tersebut dalam
kode Verum yang idiomatis.

## Pemformatan {#formatting}

`verum fmt` adalah penentunya. Aturan utama yang ditegakkannya:

- **Indentasi 4 spasi.** Tanpa tab.
- **Lebar baris 100 karakter.** Pengecualian untuk URL dan literal panjang.
- **Koma penutup** pada daftar / tupel / rekaman multi-baris.
- **Satu pernyataan per baris.** Pengecualian: alur kendali satu baris
  (`if x { foo() } else { bar() }`) hingga 80 karakter.
- **Anotasi tipe diletakkan bersama pengikatan**: `let x: Int = 42;`, bukan
  `let x = 42 : Int;`.

### Kurung kurawal {#braces}

Kurung kurawal pembuka berada pada baris yang sama dengan deklarasi:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Jangan pernah:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Penginisialisasi field {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` untuk pembaruan rekaman ditempatkan terakhir, tanpa koma penutup:

```verum
let v2 = User { name: "Bob", ..user };
```

## Impor {#imports}

### Pengurutan {#ordering}

1. Pustaka standar (`mount core.*`).
2. Cog eksternal.
3. Cog saat ini (`mount self.*`, `mount super.*`, `mount cog.*`, atau relatif-anak `mount .submod.*`).

Satu baris kosong antar kelompok. Di dalam satu kelompok, urutkan secara alfabetis.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Cog eksternal ilustratif
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Impor glob {#glob-imports}

Diizinkan untuk modul bergaya prelude (`mount core.*`). Hindari di tempat lain;
nyatakan secara eksplisit apa yang Anda bawa masuk.

## Visibilitas {#visibility}

- Bawaan adalah privat. Gunakan `public` (`pub` adalah sinonim yang diterima)
  untuk API yang diekspor.
- Gunakan `public(cog)` (atau `pub(cog)`) untuk menyatakan akses cakupan-cog.
  `internal` adalah pengubah tersendiri dan tetap terbatas pada modul pendefinisi
  di pemeriksa akses.
- Periksa [keterbatasan visibilitas impor](/id/docs/language/modules#visibility)
  sebelum mengandalkan akses terbatas: impor sumber dapat menolak item-item ini,
  dan beberapa jalur pemuatan proyek tidak mempertahankan pembatasannya.
- Item publik yang didokumentasikan mendapatkan komentar dokumentasi `///`.

## Dokumentasi {#documentation}

- Komentar dokumentasi `///` melekat pada item berikutnya.
- Komentar dokumentasi dalam `//!` melekat pada modul yang melingkupinya.
- Utamakan komentar dokumentasi yang kaya contoh; pustaka standar banyak
  menggunakannya.

```verum
/// Menggandakan nilai, menjenuhkan pada `Int.MAX`.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Galat {#errors}

- Utamakan tipe jumlah galat bertipe daripada galat teks untuk fungsi non-trivial:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Cadangkan `core.base.Error` (penampung umum berbasis teks) untuk skrip cepat
  dan pembungkus terdalam.
- Implementasikan `Display` (dan `Debug` bila berguna) secara eksplisit untuk
  tipe galat Anda agar rantai galat ditampilkan dengan jelas, dan gunakan
  `@derive(Clone, Eq)` untuk kesetaraan struktural serta kloning (hindari
  `@derive(Debug, Display, Error)` pada jalur sumber biasa, yang memancarkan
  `W0507`).

## Konvensi penyempurnaan {#refinement-conventions}

- Jaga agar penyempurnaan tetap singkat dan dapat diputuskan. Penyempurnaan yang
  panjang berada di pembantu murni dengan predikat bernama.

  ```verum
  // Baik
  type Positive is Int { self > 0 };

  // Faktor ulang
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Jangan menambahkan penyempurnaan sekadar untuk hiasan. Jika tidak ada pemanggil
  maupun yang dipanggil yang diuntungkan, hapus penyempurnaan tersebut.

## Referensi {#references}

- Bawaan ke `&T`. Biarkan analisis pelolosan (escape analysis) melakukan promosi.
- Gunakan `&checked T` saat Anda menginginkan jaminan waktu-kompilasi bahwa
  pemeriksaan telah dihilangkan (jalur panas kritis).
- Gunakan `&unsafe T` hanya bersama komentar `// SAFETY: ...` yang menjelaskan
  kewajibannya.

## Klausa konteks {#context-clauses}

- Cantumkan dependensi yang disuntikkan dalam urutan logis: sumber daya data
  pertama, konteks pencatatan (logging) atau notifikasi kedua, instrumentasi/metrik
  ketiga. (Konteks mendeklarasikan injeksi dependensi waktu jalan melalui
  `using [...]`; properti komputasional yang disimpulkan kompilator seperti
  `Pure`, `IO`, `Async`, atau `Mutates` dilacak secara terpisah dan tidak pernah
  muncul dalam `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Deklarasikan tepat apa yang Anda gunakan — jangan menambahkan konteks "untuk
  berjaga-jaga". Penganalisis statis menandai konteks yang tidak terpakai.

## Async {#async}

- Namai future asinkron berdasarkan tugasnya, bukan keadaannya: `fetch_user`,
  bukan `user_future`.
- Utamakan rantai `.await` pendek daripada `match` bersarang dalam pada `Poll`.
- Utamakan `nursery { }` daripada `spawn` berdiri sendiri untuk pekerjaan
  konkuren yang perlu selesai sebelum pemanggil kembali.

## Pengujian {#tests}

- Simpan pengujian di bawah `tests/`, terpisah dari `src/` — `verum test`
  menemukan berkas `.vr` secara rekursif di bawah `tests/`.
- Gunakan `@test` untuk kasus unit dan integrasi, `@test_case(...)` untuk
  kasus berparameter, dan `@property` untuk pengujian berbasis properti.
- Namai pengujian `fn test_<apa>_<keadaan>()` atau `fn <apa>_should_<hasil>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Pesan komit (konvensi seluruh-cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - fitur baru
fix(area): ...        - perbaikan kutu
perf(area): ...       - peningkatan kinerja
refactor(area): ...   - tanpa perubahan fungsional
docs(area): ...       - dokumentasi saja
test(area): ...       - pengujian saja
build(area): ...      - sistem build
```

## Konfigurasi pemformat {#formatter-configuration}

Konfigurasikan `verum fmt` di `verum.toml` (atau `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Gunakan `verum fmt --check` di CI dan `verum fmt --stdin` untuk integrasi
format-saat-simpan di editor. Penanda komentar sebaris seperti `fmt: off`
tidak dikenali oleh `verum fmt`; timpa penanganan galat penguraian per proses
dengan `--on-parse-error fallback|skip|error`.

## Lihat juga {#see-also}

- **[Praktik terbaik](/id/docs/guides/best-practices)** — pola gambaran besar.
- **[FAQ](/id/docs/guides/faq)** — jawaban cepat atas pertanyaan umum.
