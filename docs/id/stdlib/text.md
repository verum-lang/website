---
sidebar_position: 3
title: text
description: "Text, Char, string format, regex, literal bertag, pelipatan huruf (case-fold), TextBuilder, representasi teks numerik."
status: partial
status_detail: "API teks dan karakter memiliki cakupan interpreter dan native yang bersifat parsial. Kontrol modul yang tercakup meliputi teks inti, karakter, pelipatan huruf, pembangun (builder), pemformatan, ekspresi reguler, literal bertag, byte, copy-on-write, dan penyimpanan. Pemformatan numerik dan kasus regresi berbagi-proses masih memiliki keterbatasan."
status_defects:
  - area: "teks"
    summary: "Dua penanda masih tersisa dan keduanya hanya muncul ketika beberapa pengujian berbagi satu proses: pengurutan melalui perbandingan yang menjawab Less, dan fold yang membangun string terformat. Keduanya tidak bereproduksi dalam program tersendiri."
  - area: "karakter"
    summary: "Dua pemeriksaan dipertahankan untuk perbandingan ASCII tidak peka huruf besar-kecil dan untuk satu klasifikasi kategori umum."
  - area: "numerik"
    summary: "decimal adalah modul terlemah dalam pohon — negasi pada penerima bilangan bulat tidak terkirim (dispatch), dan kegagalan di hilirnya berasal dari hal tersebut. bigint sudah lengkap."
locale: "id"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/id/docs/stdlib/text"
---

# `core.text` — Teks UTF-8, Char, pemformatan, regex {#core-text-utf-8-text-char-formatting-regex}

> **Legenda status.** Lihat [sistem lencana status stdlib](/id/docs/stdlib/overview#stdlib-status-badge-system).
>
> Penerima `Text` adalah tipe yang paling banyak digunakan di pustaka standar setelah `Int`,
> sehingga setiap cacat pada `Text` menyebar secara luas. Rangkaian kesesuaian di
> `core-tests/text/` mengunci setiap perilaku API publik dengan `@test`, setiap
> hukum aljabar dengan `@property`/sapuan menyeluruh, setiap integrasi lintas-stdlib
> dengan `@test`, dan setiap cacat aktif dengan pengujian regresi beranotasi `@ignore`.
> Ketika suatu cacat ditutup, menghapus `@ignore` semestinya langsung membuat
> pengujian menjadi hijau.

`Text` adalah tipe string UTF-8 milik Verum: dapat dimutasi di tempat melalui `&mut`,
dengan penyimpanan small-string untuk nilai pendek. Bidang sumbernya adalah
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Runtime juga melacak kepemilikan
penyimpanan; kapasitas saja tidak mengidentifikasi alokator atau mengizinkan pembebasan
penyangga. Bidang-bidang ini tidak mendefinisikan ABI eksternal yang portabel.

- **Penempatan ring (`core/rings.toml`):** `text.text`, `text.char`, dan `text.binary64` (penguraian desimal-ke-binary64 IEEE 754) berada di **Ring 0 (`primitive`)**, dan `Text` diekspor ulang secara otomatis oleh `core.prelude`. Payung `core.text` bersama `format`, `regex`, `builder`, `case_fold`, `tagged_literals`, dan `numeric` berada di **Ring 2 (`data`)**.
- **Jalur mount:** `Text` tersedia tanpa mount; mount pembantu tambahan dari `core.text.{...}`, `core.text.prelude.*`, atau submodul spesifik (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Memilih API teks {#choosing-a-text-api}

| Kebutuhan | API / Submodul | Mengapa |
|---|---|---|
| String UTF-8 umum | `Text` (`core.prelude`) | Mutasi di tempat melalui `&mut`, penyimpanan small-string, pengirisan UTF-8 penuh, dan iterator |
| Perakitan inkremental di dalam perulangan | `TextBuilder` (`core.text.builder`) | Penyangga pra-alokasi yang menghindari realokasi kuadratik saat menambahkan teks |
| Pencocokan pola dan ekstraksi | `Regex` (`core.text.regex`) | Mesin ekspresi reguler murni-Verum yang agnostik tingkat |
| Interpolasi dan pemformatan khusus | `f"..."` / `core.text.format` | Literal format waktu kompilasi beserta `Formatter`, konversi radiks, dan pembantu `Display`/`Debug` |
| Perbandingan ASCII tidak peka huruf besar-kecil | `core.text.case_fold` | Pelipatan dan perbandingan ASCII `NOCASE` yang kompatibel dengan SQLite |
| String numerik presisi sembarang | `core.text.numeric.{bigint, decimal, rational}` | Bilangan bulat eksak (`BigInt`), desimal (`Decimal`, `BigDecimal`), dan bilangan rasional |

## Mulai cepat {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Konversi sekilas {#text-conversions}

| Dari → Ke | Ekspresi idiomatik | Catatan |
|---|---|---|
| `Text` → `&Text` | `&s` (atau `&"literal"`) | Peminjaman tanpa salinan; diperlukan oleh parameter `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Irisan byte UTF-8 tanpa alokasi |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Memvalidasi UTF-8 |
| Konkatenasi berulang → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Menghindari realokasi kuadratik di dalam perulangan |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Penguraian terperiksa yang mengembalikan `Result` |
| Bilangan bulat / desimal presisi sembarang | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) dan `Decimal` |

| Berkas | Isinya | Status |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 `Text`, iterator (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Klasifikasi `Char`, pengodean UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — tujuh operasi pada mesin Verum murni (`regex_engine.vr`), agnostik tingkat | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | validator runtime `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE` khusus ASCII) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — konstruksi string secara inkremental | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Kosakata status — berbagi dengan inventaris kesesuaian (`core-tests/INVENTORY.md`); setiap baris modul di atas dan di [Kesesuaian dan batasan yang diketahui](#conformance-defects) tertaut langsung ke folder suite kesesuaiannya:

| Status | Arti |
|---|---|
| **complete** | Semua yang disyaratkan oleh **stable**, ditambah standar cakupan yang ditetapkan oleh inventaris kesesuaian untuk peringkat tertingginya: hukum aljabar yang dikunci oleh pengujian properti, integrasi lintas-stdlib yang terverifikasi, serta temuan audit modul yang telah diselesaikan atau diarahkan. Modul **stable** naik menjadi **complete** ketika hal-hal tersebut terpenuhi — keduanya bukanlah sinonim. |
| **stable** | Setiap metode publik telah lulus pengujian kesesuaian. Hukum aljabar dikunci oleh pengujian properti menyeluruh atau berdomain besar. Integrasi lintas-stdlib telah terverifikasi. Interpreter dan AOT sepakat pada setiap pengujian. Aman untuk diandalkan di lingkungan produksi. |
| **partial** | Subkumpulan dari API publik telah lulus pengujian kesesuaian dan stabil. Sisanya dijalankan di `regression_test.vr` melalui pengujian `@ignore` yang mengunci cacat spesifik yang menghalangi cakupan penuh. Permukaan API yang tidak diabaikan aman digunakan; selebihnya didokumentasikan per modul di bawah "Kesesuaian dan batasan yang diketahui". |
| **regression-only** | Modul terhambat oleh cacat stdlib / tingkat bahasa di hulu. Pengujian API publik belum lulus — hanya regresi beranotasi `@ignore` yang ada untuk mengunci bentuk bug. Hindari di produksi hingga dipromosikan. |
| **undocumented** | Dokumentasi dalam referensi ini bersifat otoritatif, tetapi modul belum diarahkan melalui rangkaian kesesuaian `core-tests/`. Halaman ini merupakan cuplikan sumber dengan upaya terbaik; perilakunya mungkin menyimpang dari perilaku runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun pada baris ini yang merupakan hasil pengukuran. Berbeda dengan **undocumented**: modul SUDAH diarahkan ke `core-tests/`, tetapi belum ada hasil yang tercatat sejak pemeriksaan keaktifan (liveness check) mulai mewajibkannya. |

`Text` mengimplementasikan: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (dan `FromStr` untuk setiap tipe primitif melalui `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Konstruksi {#construction}

```verum
let s: Text = "hello";                 // literal statis (cap = 0)
let s2 = Text.new();                   // kosong
let s3 = Text.with_capacity(64);       // pra-alokasi; len() == 0
let s4 = Text.try_with_capacity(1024); // pasangan yang dapat gagal
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias untuk from_utf8 (alias kompatibilitas)
let s6 = Text.from_utf8_lossy(bytes);  // mengganti UTF-8 cacat dengan U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD pada surrogate tak berpasangan
let s9 = Text.from_char('A');          // Text satu karakter
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // literal format
```

### Panjang & Kapasitas {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` menghitung byte UTF-8 yang terinisialisasi, termasuk byte NUL yang disematkan.
`char_count()` menghitung nilai skalar Unicode. `as_bytes()` meminjam byte yang
terinisialisasi. Kapasitas cadangan dan terminator NUL di akhir berada di luar tampilan tersebut.

#### Pelacakan kapasitas {#capacity-tracking}

`capacity()` adalah jumlah byte yang dapat ditampung oleh penyimpanan saat ini. Nilai teks
tetap melaporkan panjang byte-nya. `Text.with_capacity(n)` menghasilkan teks kosong
dengan ruang untuk setidaknya `n` byte apabila `n` bernilai positif. Permintaan nonpositif
menghasilkan teks kosong dengan kapasitas nol.

Menambahkan melewati kapasitas yang dicadangkan akan menumbuhkan nilai teks yang sama. Misalnya,
mendorong byte untuk `a` dan `b` ke dalam `Text.with_capacity(1)` membuat nilai
tersebut sama dengan `"ab"` dengan panjang byte dua.

`Text.try_with_capacity(n)` melaporkan kegagalan alokasi melalui `AllocError`.
Ketika penambahan terminator akan meluap (overflow), ia mengembalikan
`AllocError.CapacityOverflow { requested: n }` sebelum mengalokasikan.
`Text.with_capacity(n)` panik pada kegagalan alokasi.

Salinan yang dimiliki (owned copy) mempertahankan byte yang terinisialisasi. Kapasitas cadangan menjadi milik
penyangga tertentu tersebut. Gunakan `reserve` pada salinan ketika membutuhkan ruang untuk lebih banyak byte.

Penyalinan native mengasumsikan rekaman `Text` dan penyangga pendukung yang aktif dan valid; ia
tidak memvalidasi pointer tak aman sembarang. Variabel lokal dan parameter yang dimiliki
menggunakan pembersihan bertipe dengan kepemilikan penyimpanan yang disediakan oleh operasi pengalokasian.
Penugasan ke variabel lokal yang dimiliki dan bidang rekaman melepaskan penyimpanan sebelumnya; byte literal dalam pool
tetap berbagi pakai. Reklamasi menyeluruh di seluruh kontainer dan jalan keluar eksepsional
masih belum terverifikasi. Lihat
[menyalin nilai yang dimiliki](../language/references.md#copying-owned-values).

### Pengindeksan (berbasis byte dan char) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte mentah
s.char_at(byte_idx)  -> Maybe<Char>            // char yang dimulai di byte_idx
s.nth_char(n)        -> Maybe<Char>            // skalar Unicode ke-n
s.byte_index_of_char(n) -> Maybe<Int>          // offset byte dari char ke-n
s.is_char_boundary(idx) -> Bool                // titik pemisahan byte yang aman
```

`Text` **tidak** diindeks berdasarkan karakter — `s[i]` akan ambigu pada UTF-8
dan sengaja tidak disediakan.

### Iterasi {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (dipisah pada '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — lihat di bawah
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — lihat di bawah
s.to_chars()     -> List<Char>     // pintasan kumpul-ke-daftar, TERMATERIALISASI
```

Daftar tersebut berisi satu elemen per nilai skalar Unicode, sesuai urutan sumber. Misalnya, `"Aλ🙂".to_chars()` menghasilkan `['A', 'λ', '🙂']`. Teks kosong menghasilkan daftar kosong.

:::danger{title="matches dan match_indices menjawab KOSONG pada Tingkat 0"}
Telah diperiksa, dan ini merupakan jawaban yang salah alih-alih crash:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // berjalan nol kali
```

Menjalankan iterator secara manual menunjukkan pemanggilan `next()` pertama sudah menjawab
`Maybe.None`, sedangkan dua langkah yang dilakukan tubuhnya — `slice` lalu
`find` — keduanya berhasil bila ditulis di lokasi pemanggilan pada program yang
sama. Jadi pemanggil yang menghitung kemunculan mendapat nol dan terus berjalan.

Gunakan `find` dalam perulangan, maju melewati setiap temuan, sampai perbaikan mendarat.
:::

`lines`, `matches`, dan `match_indices` menghasilkan `Text` MILIK SENDIRI (OWNED), bukan `&Text` —
`Lines.next` mengembalikan `Maybe<Text>`. Setiap baris merupakan alokasi baru, sehingga
memisahkan berkas besar menjadi baris-baris memakan biaya alokasi berkas tersebut lagi.
Penerimanya adalah `&self` dan tetap dipinjam selama masa hidup iterator;
ITEM-nyalah yang dimiliki.

Keempat tipe iterator inti (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
mengimplementasikan `Iterator`, `IntoIterator`, dan `FusedIterator`;
`TextMatches` dan `TextMatchIndices` mengimplementasikan `Iterator` dan `IntoIterator`.

### Pengirisan {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // rentang byte
s.substring(start_byte, end_byte) -> Text      // rentang byte (mendelegasikan ke slice)
s.split_at(mid: Int) -> (Text, Text)           // pisah byte
```

`slice(start_byte, end_byte)` memvalidasi baik rentang byte (`0 <= start <= end <= s.len()`) maupun batas karakter UTF-8 pada kedua titik ujung, dan panik jika salah satu indeks berada di luar batas atau jatuh di dalam titik kode multi-byte:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predikat {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // setiap char is_numeric
s.is_alphabetic() -> Bool              // setiap char is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // setiap char is_whitespace; "" → false
s.is_blank() -> Bool                   // kosong atau hanya spasi putih
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Pencarian {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // indeks byte pertama (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // indeks byte terakhir
s.find_char(ch: Char) -> Maybe<Int>            // byte pertama dari char
s.index_of(needle: &Text) -> Maybe<Int>        // alias untuk find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // hitungan tidak tumpang tindih
s.count_matches(pattern: &Text) -> Int         // alias dari count
```

### Pemisahan {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // bagian PALING KANAN DULU
s.rsplitn(n: Int, sep: &Text) -> List<Text> // paling kanan dulu; sisa yang tidak terpisah
                                            //   adalah elemen TERAKHIR
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // pertahankan pemisah
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias split_whitespace
s.lines() -> Lines
```

> **Kontrak urutan `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` dan
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — urutan standar industri
> paling kanan terlebih dahulu, dikunci oleh kontrol `regression_z_rsplit*` di
> `core-tests/text/text/regression_test.vr`.

### Pemangkasan & Pengupasan {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // satu Char tanpa mengalokasikan Text 1-karakter
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(sisa) jika cocok, None jika tidak
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // sisa jika cocok, self jika tidak
s.remove_suffix(suffix: &Text) -> Text
```

### Konversi Huruf Besar/Kecil {#case-conversion}

```verum
s.to_uppercase() -> Text                       // Unicode penuh
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // lebih cepat; hanya ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // huruf pertama besar
s.to_title_case() -> Text                      // setiap kata huruf besar di awal
s.swapcase() -> Text                           // besar↔kecil
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // di tempat, &mut self
s.make_ascii_lowercase()
```

> **Konversi huruf di tempat.** `make_ascii_*` diimplementasikan sebagai
> bangun-ulang-dan-tetapkan (`*self = self.to_ascii_*()`), yang benar
> untuk setiap bentuk `Text` (nilai SSO sebaris, literal statis, rekaman heap).
> Cakupan membedakan setiap representasi melalui
> `regression_z_make_ascii_*` (satu penjaga per kelas representasi).

### Penggantian {#replacement}

`Text.replace` mencari dari kiri ke kanan dan melompati setiap kecocokan.
Misalnya, `"ababa".replace(&"aba", &"X")` mengembalikan `"Xba"`. Pola
kosong mempertahankan masukan. Jika alokator menolak ukuran teks
pengganti, pemanggilan memicu panik alokasi.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // semua kecocokan
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutasi (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Menambahkan digit desimal bertanda ke penyangga saat ini. |
| `s.push_byte(b: Byte)` | mengasumsikan konteks UTF-8 yang valid |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Pengisian & Pemusatan {#padding-centering}

`pad_left`, `pad_right`, dan `pad_center` mengukur lebar dalam nilai skalar
Unicode. Setiap posisi pengisian menampung satu `Char` penuh. Mengisi `é7` di
sebelah kiri hingga lebar empat dengan `界` menghasilkan `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // rata kanan, isi di kiri
s.pad_right(width: Int, fill: Char) -> Text    // rata kiri, isi di kanan
s.pad_start(width: Int, fill: Char) -> Text    // alias untuk pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias untuk pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // isi nol secara numerik
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size spasi
```

### Penggabungan / Penyatuan / Pengulangan / Pembalikan {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // menurut skalar Unicode
```

### Penguraian & Konversi {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panik jika tidak valid
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // mengonsumsi
s.encode_utf16() -> List<Int>
```

`parse_float()` menerima bilangan desimal bertanda lengkap dengan titik dan
eksponen opsional. Ia membulatkan ke nilai binary64 terdekat, memilih signifikand
genap pada titik tengah eksak. Misalnya, `"0.75"` direpresentasikan secara
eksak dan `"5e-324"` dibulatkan ke subnormal positif terkecil. Nilai yang
melampaui ambang luapan dibulatkan ke tak terhingga bertanda.

`to_float()` membaca awalan desimal setelah spasi putih di awal. Misalnya,
`"  +.75tail".to_float()` mengembalikan `0.75`. Masukan yang sama menghasilkan
`ParseError` dengan `parse_float()`.

`FromStr` diimplementasikan untuk `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool`, dan `Text` itu sendiri (`Int64`/`ISize`, `USize`, dan `Float64`
mewarisi `FromStr` melalui alias koherensi-protokolnya `Int`,
`UInt64`, dan `Float`).

### Pembangunan (inkremental) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // melalui AddAssign

// Konkatenasi berat: utamakan TextBuilder (lihat di bawah)
```

### Jebakan umum {#pitfalls}

- **indeks byte ≠ indeks char** — `s.find(&"…") -> Maybe<Int>` mengembalikan
  offset byte. Mengiris berdasarkan offset char memerlukan `byte_index_of_char`
  atau `char_indices()`.
- **Penyimpanan literal berbagi pakai** — `truncate` membuat penyimpanan milik sendiri sebelum
  memendekkan nilai yang didukung literal. Ia mempertahankan batas karakter UTF-8
  dan menolak panjang negatif. `clear` menggunakan operasi pemotongan yang sama.
- **Menyisipkan / mengeluarkan pada `Text` yang dapat dimutasi** — metode penyisipan dan
  penghapusan karakter yang melibatkan dereferensi `&mut Char` memiliki batasan yang diketahui
  pada beberapa jalur pengiriman (dispatch); utamakan `TextBuilder` atau konstruksi berbasis irisan
  saat membangun string secara inkremental.

### Tipe galat {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // mengimplementasikan Display, Debug, Eq
public type Utf16Error is { index: Int };              // mengimplementasikan Display, Debug, Eq
public type ParseError is { public message: Text };    // mengimplementasikan Display, Debug, Eq
```

---

## `Char` {#char}

`Char` adalah nilai skalar Unicode (hingga `U+10FFFF`, tidak termasuk
surrogate).

### Klasifikasi ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Klasifikasi Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Konversi {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // Unicode penuh
c.make_ascii_uppercase()                                        // &mut self, di tempat
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Pengodean UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3, atau 4
c.len_utf16() -> Int                 // 1 atau 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // mengembalikan byte yang ditulis
c.encode_utf16(buf: &mut [Int])  -> Int     // mengembalikan unit kode yang ditulis
```

### Kategori Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` mengembalikan salah satu dari 30 kategori yang didefinisikan oleh Unicode 17.0.
Misalnya, `'ǅ'` adalah huruf titlecase (`GeneralCategory.Lt`), dan `'Ⅻ'` adalah
angka huruf (`GeneralCategory.Nl`). Kategori `Cs` menggambarkan titik kode surrogate,
yang berada di luar rentang nilai `Char` yang valid.
[Data Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Huruf
    | Mn | Mc | Me                                // Tanda
    | Nd | Nl | No                                // Angka
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Tanda baca
    | Sm | Sc | Sk | So                           // Simbol
    | Zs | Zl | Zp                                // Pemisah
    | Cc | Cf | Cs | Co | Cn;                     // Lainnya
```

Predikat grup (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Mengimplementasikan `Debug`.

### `CharPattern` — protokol predikat karakter {#charpattern-character-predicate-protocol}

`CharPattern` diimplementasikan oleh `Char` (mencocokkan dirinya sendiri), `fn(Char) -> Bool`
(predikat sembarang), `AnyChar` (dibangun dari `char_any_of(&[c1, c2, ...])`),
dan `CharRange` (dibangun dari `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Menguji karakter tunggal dengan CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches menerima &Text; gunakan trim_matches_char untuk satu Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## String format — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // format Debug
let hex = f"{byte:02X}";                 // heksadesimal huruf besar 2 karakter
let pct = f"{ratio:.2%}";                // persen 2 desimal
let pad = f"{name:>20}";                 // rata kanan lebar 20
let lz  = f"{n:05}";                     // diisi nol lebar 5
```

### Tata bahasa penentu format {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Bidang | Nilai |
|---|---|
| `fill` | karakter apa saja (bawaan: spasi) |
| `align` | `<` kiri, `>` kanan, `^` tengah |
| `sign` | `+` selalu, `-` hanya negatif (bawaan), spasi untuk spasi di awal |
| `#` | bentuk alternatif (`0x` untuk heksadesimal, `0b` untuk biner, ...) |
| `0` | pengisian nol untuk numerik |
| `width` | bilangan bulat; atau `*` untuk membaca dari argumen berikutnya |
| `precision` | bilangan bulat; mengendalikan digit float / pemotongan string |
| `type` | `?` Debug, `x`/`X` heksadesimal, `o` oktal, `b` biner, `e`/`E` ilmiah, `%` persen |

### Contoh {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // potong hingga 5 karakter
```

---

## Pemformatan {#formatting-write}

:::note{title="Protokol Write byte-sink"}
`core.text.format` tidak mendefinisikan protokol `Write` tersendiri — [`core.io.protocols.Write`](/id/docs/stdlib/io) adalah satu-satunya protokol *byte-sink* di seluruh pustaka standar. `core.text.format` menyediakan `WriteError` / `WriteErrorKind`, mengekspor ulang tipe pemformatan kanonis dari `core.base.protocols`, dan mendefinisikan protokol pemformatan numerik khusus serta pembantu cetak.
:::

### `WriteError` & `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` dan `WriteError.buffer_full()` adalah konstruktor publik.
`WriteErrorKind` dan `WriteError` keduanya mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // bawaan Left
public type Sign is Minus | Plus | Space;                 // bawaan Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operasi | Hasil |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Rata kiri, pengisian spasi, tanda minus untuk angka negatif, dan keluaran bilangan bulat desimal. |
| `spec.with_width(w)` | Mengatur lebar bidang minimum. |
| `spec.with_precision(p)` | Mengatur presisi. |
| `spec.with_align(a)` | Memilih perataan kiri, kanan, atau tengah. |
| `spec.with_fill(c)` | Memilih karakter pengisi. |
| `spec.zero_padded()` | Memilih rata kanan dan pengisian nol. |
| `spec.with_type(t)` | Memilih radiks bilangan bulat dengan `'b'`, `'o'`, `'x'`, atau `'X'`. |
| `spec.alternate_form()` | Menyertakan awalan radiks, bahkan untuk nol. |

Setiap pembangun (builder) mengembalikan spesifikasi yang diperbarui. Misalnya, pemformat yang menggunakan
`FormatSpec.new().with_type('x').alternate_form()` menulis `0x0` untuk nol dan
`-0x8000000000000000` untuk `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Penerima pada setiap implementasi `Display` / `Debug` (`TextFormatter` adalah alias untuk `Formatter`, didefinisikan di `core.base.protocols` dan diekspor ulang oleh `core.text.format`). `Formatter` menyediakan metode penulisan inheren (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), pengakses spesifikasi (`width`, `precision`, `align`, `fill`, `alternate`), dan pembangun debug terstruktur (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Protokol pemformatan khusus {#specialized-formatting-protocols}

`core.text.format` mendefinisikan enam protokol pemformatan khusus untuk representasi numerik alternatif:

| Protokol | Spesifikasi format | Metode | Implementasi bawaan |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Fungsi pemformatan praktis di `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // desimal; menangani Int.MIN dengan aman
int_to_text_radix(n: Int, radix: Int) -> Text    // radiks 2..=36, digit huruf kecil
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // presisi bawaan 6
format_upper_exp(value: &Float) -> Text          // presisi bawaan 6
```

### Pembantu debug {#debug-helpers}

Pembangun meminjam tujuannya hingga pemformatan selesai. Gunakan `field` untuk
rekaman atau tupel, `entry` untuk daftar atau peta, dan `finish()` untuk menulis
representasinya. Urutan anggota mengikuti urutan saat Anda menambahkan nilai.

| Pembangun | Anggota | Contoh keluaran |
|---|---|---|
| `DebugStruct` | Bidang berlabel | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Bidang posisional | `Pair(12, 7)` |
| `DebugList` | Nilai | `[start, a, bc]` |
| `DebugMap` | Pasangan kunci/nilai | `{left: 1, right: 2}` |

Misalnya, sebuah fungsi dapat menerima pembangun tupel yang dapat dimutasi dan memformat kedua
koordinat melalui implementasi `Debug` masing-masing.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Buat pembangun dengan `let mut fields = out.debug_tuple("Pair")`, lalu teruskan
`&mut fields` dan kedua koordinat ke `pair_fields`.

`DebugList.entries` menerima `Iterator` yang itemnya mengimplementasikan `Debug`.
Pembangun peta memformat setiap kunci sebelum nilainya. Ketika suatu anggota mengembalikan
`FormatError`, pembangun menyimpan galat tersebut, melewati anggota berikutnya,
dan mengembalikannya dari `finish()`. Tujuan mempertahankan teks sebelumnya.
Jika berhasil, pemformat tujuan menerapkan spesifikasi format aktifnya
ke setiap komponen yang ditulisnya.

### Fungsi cetak (memerlukan `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // murni
format_debug_text(s: &Text) -> Text                   // murni; Text berkutip/ter-escape
format_display<T: Display>(value: &T) -> Text         // murni
dbg<T: Debug>(value: T) -> T                          // mencetak ke stderr, meneruskan nilai
```

`FmtResult` adalah `Result<(), FormatError>` — tipe kembalian kanonis dari
`Display.fmt` dan `Debug.fmt_debug`.

### Konstanta modul dan `core.text.prelude` {#module-constants-and-core-text-prelude}

Didefinisikan di `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // kapasitas byte small-string sebaris
public const MAX_UTF8_BYTES: Int = 4;               // maksimum byte UTF-8 per Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Untuk berkas yang banyak melakukan pemformatan dan keluaran stdout/stderr, `mount core.text.prelude.*;` membawa `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter`, dan `FormatSpec` ke dalam cakupan sekaligus dalam satu mount.

---

## Regex {#regex}

`Regex.new(pattern)` mengompilasi pola satu kali. Ia mengembalikan `Result<Regex, RegexError>`. Galat penguraian melaporkan offset byte tempat penguraian berhenti. Simpan nilai `Regex` untuk mencari banyak teks atau menerapkan beberapa operasi pada teks yang sama.

| Metode | Hasil | Arti |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Apakah kecocokan ada |
| `find(text)` | `Maybe<Text>` | Kecocokan pertama |
| `find_all(text)` | `List<Text>` | Semua kecocokan tidak tumpang tindih |
| `replace(text, replacement)` | `Text` | Mengganti kecocokan pertama |
| `replace_all(text, replacement)` | `Text` | Mengganti setiap kecocokan |
| `split(text)` | `List<Text>` | Segmen teks di antara kecocokan |
| `captures(text)` | `Maybe<List<Text>>` | Kecocokan utuh diikuti oleh tangkapan bernomor |
| `as_str()` | `Text` | Pola asli |

### Mesin {#engine}

Ketujuh operasi pencocokan meminjam program terkompilasi yang sama. [Pencocok ditulis dalam Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Pencocok mendukung konstruksi berikut.

| Fitur | Catatan |
|---------|-------|
| literal, `\.` `\$` `\\` `\n` `\t` `\r` | literal ter-escape |
| `[a-z]`, `[^…]` | rentang + escape di dalam kelas |
| `\d \w \s` / `\D \W \S` | semantik ASCII |
| `.` | byte apa saja kecuali `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | serakah (greedy), atas atom APA SAJA termasuk grup |
| `(…)` | tangkapan posisional; pengukur grup menggunakan tangkapan pengulangan terakhir |
| `a\|b` (tingkat atas dan terkelompok) | alternasi paling-kiri-lebih-dulu |
| `^` `$` | jangkar |

Pencocok menggunakan penelusuran balik (backtracking). Pengulangan yang ambigu dapat memakan waktu eksponensial terhadap panjang masukan.

### Sintaks penggantian {#replacement-syntax}

Kedua metode penggantian membaca `$0` sebagai keseluruhan kecocokan, `$1`, `$2`, dan angka berikutnya sebagai grup tangkapan, serta `$$` sebagai satu tanda dolar literal. Keduanya mengonsumsi semua digit desimal berurutan dalam nomor grup. Grup yang tidak ada atau tidak berpartisipasi menyumbangkan string kosong. Tanda dolar yang diikuti teks biasa, seperti `$x`, tetap literal.

### Grup tangkapan {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Grup yang tidak berpartisipasi menyumbangkan string kosong.

---

## Literal bertag {#tagged-literals}

Validator waktu-kompilasi dan runtime untuk literal string bertag.
Tag yang dikenali (masing-masing dikompilasi menjadi pemeriksaan runtime
`validate_<tag>(literal_text)`; panik pada `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (escape secara bawaan)
url#"https://example.com/search?q=${q}"        // → Url (berkode URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Validator runtime {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // harus dimulai dengan { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // harus dimulai dengan SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (tidak peka huruf besar-kecil);
public fn validate_uri(s: Text)  -> Bool   // harus mengandung ://;
```

Validator-validator ini adalah pemeriksaan **bentuk struktural**, bukan pengurai penuh —
keduanya menolak masukan yang jelas cacat tetapi tidak menjamin
keabsahan sintaksis. Untuk validasi penuh, arahkan nilai melalui
pengurai khusus (`json.parse(&t)`, `sql.parse(&t)`, ...).

Tag yang tidak dikenal menjadi tag definisi pengguna melalui `@meta_macro` — lihat
[metapemrograman](/id/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Konstruksi teks inkremental tanpa alokasi berulang. Didukung oleh satu
penyangga `Text` yang terus bertumbuh; teramortisasi O(1) per byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // menambahkan '\n'

let s = b.build();                       // mengkloning penyangga (pembangun dapat dipakai ulang)
let s2 = b.into_text();                  // mengonsumsi pembangun
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // menambahkan text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // kloning
b.into_text() -> Text                      // konsumsi
b.clone()     -> TextBuilder
```

Mengimplementasikan `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Perbandingan dengan pelipatan huruf {#case-folded-comparison}

Pelipatan huruf subkumpulan ASCII — cocok dengan semantik kolasi `NOCASE`
terdokumentasi milik SQLite. Byte non-ASCII dilewatkan tanpa perubahan; untuk pelipatan
huruf Unicode penuh (`CaseFolding.txt`, status = C+S+T) aktifkan
paket `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Pelipatan
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Perbandingan — tidak mengalokasikan; per-byte tidak peka huruf besar-kecil
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Fungsi | Perilaku |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identitas untuk lainnya |
| `fold_byte_ascii(b)` | Varian byte — pemanggil telah memverifikasi ASCII sebelumnya (`b < 0x80`) |
| `fold_text_ascii(s)` | Huruf kecil ASCII seluruh string; non-ASCII tidak disentuh |
| `compare_ascii_nocase(a, b)` | `Ordering` — leksikografis atas byte yang dilipat |
| `equal_ascii_nocase(a, b)` | Kesetaraan boolean, keluar lebih awal |

Digunakan oleh `core.database.sqlite.native.l2_record.collation.NOCASE`,
yang merupakan kolasi yang diekspos oleh port SQLite native secara bawaan.

---

## Representasi teks numerik {#numeric-text-representations}

Lima submodul di bawah `core.text.numeric` (lihat [`core.text.numeric`](./decimal.md) untuk referensi lengkap):

| Modul | Tipe | Tujuan |
|---|---|---|
| `decimal` | `Decimal` *(bidang privat `coefficient`, `scale`)* | Presisi tetap (skala 0..=18, koefisien `Int` bertanda 64-bit). Kodek PG `NUMERIC`. Beban kerja finansial. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Bilangan bulat bertanda presisi sembarang (potongan basis `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(bidang privat `coefficient`, `scale`)* | Saudara dari Decimal dengan koefisien BigInt. Skala hingga 1024. |
| `rational` | `Rational` *(bidang privat `numerator`, `denominator`)* | Aritmetika rasional eksak dalam bentuk tereduksi kanonis (GCD Euklides). |
| `modular` | (fungsi bebas) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Cakupan protokol standar di seluruh `core.text.numeric`:

- `Decimal` mengimplementasikan `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord`.
- `RoundingMode` mengimplementasikan `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, dan `Eq`.
- `BigInt`, `BigDecimal`, dan `Rational` masing-masing mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord`.
- Kelima tipe galat (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` adalah `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` adalah salah satu dari:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Konstanta: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Perkalian menggunakan metode buku teks O(N×M); pembagian menggunakan Algoritma D Knuth.

### `BigDecimal` {#bigdecimal}

Permukaan yang sama dengan `Decimal` tetapi dengan koefisien `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Aritmetika rasional eksak. Selalu kanonis (tereduksi GCD). API mencakup
`add` / `sub` / `mul` / `div` / `reciprocal` ditambah `parse_rational`.

### `modular` {#modular}

Fungsi bebas teori bilangan atas `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) dengan a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Catatan implementasi {#implementation-notes}

- **Penyimpanan**: interpreter dapat mengodekan hingga enam byte UTF-8 secara langsung dalam
  sebuah nilai. Nilai yang lebih besar menggunakan deskriptor dan penyimpanan byte. Penyimpanan native
  memiliki representasi terpisah; tidak satu pun dari tata letak tersebut merupakan ABI tingkat sumber yang portabel.
- **Pendekodean UTF-8.** Pada kegagalan, `from_utf8` mengembalikan `Utf8Error` yang
  `valid_up_to()`-nya memberikan panjang dalam byte dari awalan yang valid.
  `from_utf8_lossy` memancarkan satu U+FFFD untuk setiap subbagian maksimal dari urutan
  yang cacat. Misalnya, `E2 82 41` didekodekan menjadi `�A`, dan `FF FF` didekodekan menjadi
  `��`. Metode publik `push_byte` mengharapkan pemanggil mempertahankan UTF-8 yang
  valid. Gunakan koleksi byte untuk masukan sembarang.
  [Standar Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text` adalah bentuk pinjaman (murah untuk diteruskan);
  `Text` adalah bentuk yang dimiliki. Protokol seperti `AsRef<Text>` memungkinkan sebagian besar API menerima keduanya.
- **Biaya konkatenasi**: `s + &t` mengalokasikan `Text` baru. Untuk pembangunan
  intensif, gunakan `TextBuilder`.

## Contoh — penghitung frekuensi kata {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Kesesuaian dan batasan yang diketahui {#conformance-defects}

Rangkaian `core-tests/text/` mengunci kontrak di seluruh setiap submodul:

| Submodul | Status | Suite kesesuaian & catatan saat ini |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — disambiguasi nama bercakupan-mount untuk `core.text.ParseError` vs `core.cli.error.ParseError` masih terbatas pada kode pengguna AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — klasifikasi dan pengodean Unicode inti lulus di bawah interpreter; regresi kasus tepi minor masih dilacak. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — pelipatan huruf khusus ASCII (semantik SQLite `NOCASE`; byte non-ASCII diteruskan tanpa perubahan) lulus di bawah interpreter. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — konstruksi teks inkremental lulus di bawah interpreter. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — menggunakan pengikatan dereferensi lokal eksplisit untuk pembantu pemformatan `&Primitive` (lihat di bawah). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — kompilasi, pencarian, penangkapan, pemisahan, dan penggantian regex Verum murni lulus di bawah interpreter. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — validator struktural untuk literal bertag JSON, SQL, dan URI lulus di bawah interpreter. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — negasi aritmetika dan operasi bergantung masih bersifat parsial. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — aritmetika bilangan bulat presisi sembarang lulus di bawah interpreter. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — konstruktor dan penjaga tanda lulus; penjumlahan dan perkalian masih bersifat parsial. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — aritmetika rasional tereduksi eksak lulus di bawah interpreter. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD, eksponensiasi/invers/akar kuadrat modular, keprimaan, dan CRT lulus di bawah interpreter. |

### Batasan utama kompiler dan runtime {#highest-leverage-open-defects}

Dua batasan tingkat kompiler memengaruhi pengguna `core.text` di hilir:

| Area | Batasan saat ini |
|---|---|
| Resolusi nama bercakupan-mount AOT | Pada build AOT native, `ParseError` tanpa kualifikasi di kode pengguna dapat bertabrakan antara `core.text.ParseError` dan `core.cli.error.ParseError`; kualifikasikan jalurnya secara eksplisit saat kedua modul di-mount. |
| Auto-dereferensi referensi pada primitif | Memanggil metode penerima-nilai secara langsung pada parameter `&Primitive` (`value.to_hex()`) dapat meneruskan bit referensi alih-alih skalar yang didereferensi; `core.text.format` menghindari hal ini melalui pengikatan dereferensi lokal eksplisit. |

#### Kontrak pemformatan {#formatting-contract}

Fungsi bebas pustaka standar berbentuk `public fn f(value: &Primitive)` yang
memanggil metode `value-self` pada `value` mematerialisasikan dereferensi melalui
pengikatan lokal:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // mematerialisasikan ke dalam register Int baru
    v.to_hex()
}
```

Memanggil `value.to_hex()` secara langsung meneruskan register referensi CBGR
alih-alih nilai `Int` yang didereferensi, dan `(*value).to_hex()` terlipat kembali ke
bentuk pengiriman yang sama dalam interpreter. Mematerialisasikan `let v: Int = *value;`
memastikan nilai skalar diteruskan dengan bersih (pola yang sama yang digunakan oleh
`format_lower_exp` dan `format_upper_exp` melalui `float_to_exp(*value, 6, false)`).

#### Kontrak pengiriman metode primitif {#architectural-rule-pinned-by-the-b-close}

Tipe primitif yang berbagi jenis runtime NaN-boxed dasar (`Char → Int`,
`Byte → Int`, `Float32 → Float`) memerlukan penangan pengiriman metode eksplisit untuk
metode berargumen `&mut` yang penurunan (lowering) `@intrinsic("...")`-nya tidak terpicu pada
lokasi pemanggilan metode pengguna biasa (seperti `ch.encode_utf8(...)`), karena
pengiriman metode dinamis menggunakan jenis runtime penerima sebagai kuncinya.

## Lihat juga {#see-also}

- [`base`](/id/docs/stdlib/base) — protokol `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/id/docs/stdlib/io) — `Read` / `Write` untuk I/O teks streaming.
- [`collections`](/id/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Bahasa → tipe penyempurnaan](/id/docs/language/refinement-types) — mis. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
