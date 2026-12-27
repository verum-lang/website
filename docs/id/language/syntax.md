---
sidebar_position: 2
title: Sintaks
description: Permukaan leksikal dan sintaksis lengkap dari Verum.
locale: "id"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/id/docs/language/syntax"
---

# Sintaks {#syntax}

Sintaks konkret Verum didefinisikan oleh
[referensi tata bahasa](/id/docs/reference/grammar-ebnf). Halaman ini adalah
tur yang ramah pembaca, satu tingkat di bawah tata bahasa EBNF dan satu tingkat
di atas halaman referensi per fitur.

Jika Anda berasal dari Rust, TypeScript, Go, atau C++, mulailah dengan
**[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)**
untuk peta berdampingan dari konvensi permukaan utama:

- **Satu bentuk tipe**: `type Name is ...;` mendefinisikan rekaman, tipe jumlah, newtype, alias, penyempurnaan, dan protokol.
- **Titik di mana-mana**: `.` memisahkan modul, tipe, varian, dan item terkait — Verum tidak pernah menggunakan `::`.
- **`@` untuk waktu kompilasi, tidak pernah `!`**: atribut (`@derive(...)`), metafungsi (`@cfg(...)`), dan makro (`@sql_query(...)`) menggunakan `@`; fungsi bawaan (`print(...)`, `assert(...)`, `panic(...)`) adalah pemanggilan biasa.
- **Blok berorientasi ekspresi**: `if`, `match`, `loop`, dan `{ ... }` menghasilkan nilai; titik koma `;` di akhir membuang nilai blok menjadi `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tabel referensi cepat sintaks {#syntax-quick-reference}

| Konstruksi | Sintaks Verum | Catatan |
|---|---|---|
| Rekaman (struct) | `type Point is { x: Float, y: Float };` | Titik koma mengakhiri deklarasi `type` |
| Tipe jumlah (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Dikualifikasikan dengan `.` (`Result.Ok(v)`) |
| Protokol (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Diimplementasikan melalui `implement Show for T { ... }` |
| Newtype & penyempurnaan | `type Port is Int { 1 <= self && self <= 65535 };` | Diperiksa secara statis atau melalui SMT |
| Impor | `mount core.collections.{List, Map};` | Titik di mana-mana — jangan pernah `::` |
| String format | `f"x={x}, y={y:.2}"` | Tanpa makro `format!` |
| Bawaan & makro | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` untuk waktu kompilasi; jangan pernah `!` |
| Uji pola | `val is Maybe.Some(x)` | Menggantikan `matches!` |

## Struktur leksikal {#lexical-structure}

### Kata kunci {#keywords}

Verum menjaga kosakata cadangan intinya tetap kecil: hanya **3 kata kunci inti**
yang dicadangkan tanpa syarat di seluruh tata bahasa:

```
let   fn   is
```

Selain itu, **51 kata kunci lainnya** ditolak pada posisi pengikatan
(`let <name> = ...`, parameter fungsi, dan pengikatan pola) —
mencakup kata alur kendali (`if`, `else`, `match`, `for`, `while`,
`loop`, `return`, `break`, `continue`), kata deklarasi dan pengubah
(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`,
`public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`),
serta literal boolean (`true`, `false`).

Kata kunci selebihnya bersifat **kontekstual** — mereka bertindak sebagai
kata kunci hanya di tempat tata bahasa mengharapkannya dan sebagai pengenal
biasa di tempat lain.
Sebagai contoh, `protocol` memperkenalkan sebuah protokol dalam
`type Show is protocol { ... };` dan menjadi nama variabel biasa dalam
`let protocol = "https";`.

Kategori kata kunci (lihat **[Kata Kunci](/id/docs/reference/keywords)** untuk
rincian normatif lengkap dari 3 kata kunci cadangan inti, 51 kata kunci yang
ditolak di posisi pengikatan, dan seluruh kata kunci kontekstual):

| Kategori            | Anggota representatif                                                |
|---------------------|----------------------------------------------------------------------|
| **Cadangan inti**   | `let`, `fn`, `is`                                                    |
| **Utama**           | `type`, `where`, `using`                                             |
| **Kendali**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Asinkron & galat**| `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Pengubah**        | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibilitas**     | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Modul & konteks** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Kontrak**         | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Pembuktian**      | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Tipe**            | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Nilai**           | `true`, `false`                                                      |

Verum tidak memiliki kata kunci atau literal `null`; ketiadaan direpresentasikan
oleh `Maybe.None`. Daftar lengkapnya bersifat normatif dan berada di
**[Kata Kunci](/id/docs/reference/keywords)**.

### Pengenal {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Pengenal adalah urutan huruf Unicode, digit, dan garis bawah, yang diawali
dengan huruf atau garis bawah. Nama tipe dan konstruktor lazimnya menggunakan
`UpperCamelCase`; fungsi dan variabel menggunakan `snake_case`; konstanta
menggunakan `SCREAMING_SNAKE_CASE`. Konvensi ini tidak dipaksakan oleh
kompilator.

### Literal numerik {#numeric-literals}

Literal bilangan bulat dan titik-ambang boleh menyertakan garis bawah sebagai
pemisah digit dan akhiran tipe opsional.

```verum
42             // Int (bawaan, 64-bit bertanda)
42i32          // Int32
42u64          // UInt64
1_000_000      // pemisah garis bawah
0xFF           // heksadesimal
0o77           // oktal
0b1010         // biner
0xDEAD_BEEF    // heksadesimal dengan pemisah
0xFF_u8        // heksadesimal dengan akhiran (garis bawah memisahkan digit heksadesimal dari akhiran)

3.14           // Float (bawaan, Float64)
3.14f32        // Float32
2.7e-3         // notasi ilmiah
1.5e10f64      // Float64 eksplisit
```

Literal bilangan bulat desimal, biner, dan oktal menerima akhiran langsung
(`42u64`, `0b1010u8`) atau akhiran berpemisah garis bawah (`42_u64`).
Literal heksadesimal mensyaratkan garis bawah sebelum akhiran (`0xFF_u8`)
agar digit heksadesimal `a–f` tidak ambigu.

Akhiran bilangan bulat:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Akhiran titik-ambang:

```
f32  f64
```

### Literal string {#string-literals}

Empat bentuk:

```verum
"hello"                           // string biasa, pelolosan diproses
"""raw
multiline
no \n escapes"""                  // string multibaris mentah

b"bytes only, ASCII"              // string bita — menghasilkan &[Byte]
f"interpolated {expr}"            // literal format — menghasilkan Text
```

Literal string bita menghasilkan nilai `&[Byte]` yang tak dapat diubah. Panjangnya
mencakup bita nol yang disematkan. Pelolosan `\xNN` menyandikan satu bita.
Menjadikan pengikatannya dapat diubah memungkinkan penggantian referensi sambil
tetap menjaga penyimpanan hanya-baca milik literal tersebut.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` adalah **desugar waktu kompilasi** yang menulis ulang
menjadi literal string terinterpolasi dan berbagi alur penurunan yang sama dengan
`f"…"`. Kedua bentuk menghasilkan nilai `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (penentu dibuang)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Bentuk penampung yang didukung dalam `format`:

| Bentuk       | Makna                                      |
|--------------|--------------------------------------------|
| `{}`         | penyambungan posisional anonim             |
| `{:spec}`    | anonim dengan penentu (penentu dibuang)    |
| `{{` / `}}`  | literal `{` / `}` yang diloloskan          |

Penampung posisional (`{0}`) dan bernama (`{x}`) **tidak** didukung oleh
desugar `format(...)`. Gunakan `f"{x}"` secara langsung untuk penyambungan
bernama.

Aturan aritas: jumlah penampung `{…}` harus sama dengan jumlah argumen yang
diberikan setelah `fmt`. Ketidakcocokan membiarkan pemanggilan tidak berubah,
dan pemeriksaan tipe melaporkan `undefined function: format`.

### Penentu format dalam `f"…"` {#format-specifiers-in-f}

Berbeda dengan desugar `format(...)` di atas — yang membuang penentu —
**literal f-string merendernya**. Bentuk-bentuk berikut diterapkan pada nilai
yang diinterpolasi:

| Penentu | Efek | Contoh → keluaran |
|---------|------|-------------------|
| `{:?}` | Representasi debug | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Heksadesimal, huruf kecil / besar | `f"{255:x}"` → `ff` |
| `{:b}` | Biner | `f"{5:b}"` → `101` |
| `{:o}` | Oktal | `f"{8:o}"` → `10` |
| `{:N}` | Lebar minimum `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Lebar dengan pengisi nol | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Rata kiri / kanan | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Rata tengah | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Presisi titik-ambang (`N` digit pecahan) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Tanda eksplisit | `f"{42:+}"` → `+42` |

Angka rata kanan secara bawaan; `<`, `>`, dan `^` menimpa perataan.
Presisi dan lebar dapat digabung (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` diterima dan diabaikan"}
`f"{31415.9:e}"` mencetak `31415.9`, bukan `3.14159e4` — penentu tersebut
diurai lalu dibuang alih-alih ditolak, sehingga program yang meminta notasi
ilmiah menerima keluaran desimal biasa tanpa diagnostik apa pun.
Protokol `LowerExp` dan `UpperExp` ada di `core/text/format.vr`, tetapi
penurunan penentu format belum mendispatch ke keduanya.
:::

String multibaris mentah (`"""..."""`) tidak memproses urutan pelolosan dan
tidak melakukan interpolasi. Tanda `"` dan `""` yang disematkan tidak perlu
diloloskan; rangkaian tiga atau lebih tanda `"` berturut-turut menutup literal,
dengan kelebihan tanda kutip di luar `"""` penutup dipertahankan sebagai tanda
kutip penutup literal:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 tanda kutip penutup -> 1 literal " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 tanda kutip penutup -> 2 literal "" + """)
```

Untuk string multibaris dengan interpolasi, gunakan `f"""..."""` (dengan
penyambungan `{expr}` dan segmen literal mentah) atau literal bertag
multibaris seperti `sql#"""..."""` (yang mendukung interpolasi `${expr}`).

### Literal bertag {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Literal bertag membawa tag domain yang menetapkan tipe nominal
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`,
`ShellCommand`, …) alih-alih `Text` biasa. Dalam alur bawaan CLI,
`json#` dan `sh#` menerima pemeriksaan struktural waktu-urai dan `sh#`
diturunkan langsung ke `ShellCommand`; penguraian konten waktu-kompilasi
penuh melalui `LiteralRegistry` berjalan di `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). Lihat
**[Literal Bertag](/id/docs/language/tagged-literals)** untuk registri
lengkap dan batas validasi saat ini.

### Literal karakter {#character-literals}

```verum
'a'          // skalar Unicode sederhana
'\n'         // pelolosan
'\\'         // garis miring terbalik
'\''         // apostrof
'\x7F'       // bita heksadesimal
'\u{1F600}'  // skalar Unicode berdasarkan titik kode heksadesimal
```

Literal karakter bita tunggal menggunakan awalan `b` (`b'a'`, `b'\n'`,
`b'\x41'`) dan bertipe `Byte`.

### Urutan pelolosan {#escape-sequences}

| Pelolosan     | Makna                  |
|---------------|------------------------|
| `\n`          | baris baru             |
| `\r`          | kembali awal baris     |
| `\t`          | tab                    |
| `\0`          | bita nol               |
| `\a`          | bel                    |
| `\b`          | hapus mundur           |
| `\f`          | pindah halaman         |
| `\v`          | tab vertikal           |
| `\\`          | garis miring terbalik  |
| `\'`          | apostrof               |
| `\"`          | tanda kutip ganda      |
| `\xNN`        | bita heksadesimal      |
| `\u{NN..NN}`  | titik kode Unicode     |

Pelolosan diproses dalam `"..."` dan `f"..."` tetapi **tidak** dalam `"""..."""`,
`f"""..."""`, atau literal bertag mentah (`tag#"""..."""`).

### Literal boolean {#boolean-literals}

```verum
true   false
```

### Literal adaptif-konteks {#context-adaptive-literals}

Literal warna heksadesimal memiliki sintaks literal mandiri khusus:

```verum
#FF0000             // warna heksadesimal (RGB — 6 digit heksadesimal)
#FF0000FF           // warna heksadesimal (RGBA — 8 digit heksadesimal)
```

Literal warna heksadesimal menerima 6 (RGB) atau 8 (RGBA) digit heksadesimal
tanpa akhiran tipe. Bentuk sigil lainnya termasuk dalam konteks sintaksis
tertentu alih-alih sebagai literal mandiri: `@name(...)` memanggil meta-fungsi
waktu kompilasi (nama yang tidak dikenal memunculkan `E0410`), dan `$ident` /
`${expr}` adalah penyambungan penahapan (*staging splices*) yang hanya valid
di dalam badan `quote { ... }` / `meta` (`M401` di luarnya).

### Komentar {#comments}

```verum
// komentar baris
/* komentar blok /* komentar blok bersarang didukung */ */
/// komentar dok — melekat pada item berikutnya
//! komentar dok dalam — melekat pada item yang melingkupinya
```

Komentar blok (`/* ... */`) **bersarang secara bersih** hingga kedalaman sembarang,
sehingga Anda dapat mengomentari wilayah yang sudah memuat komentar blok.

### Operator {#operators}

Tabel prioritas dan pembebanan-ulang protokol lengkap ada di
**[Operator](/id/docs/reference/operators)**. Kelompok tingkat tingginya:

| Kelompok            | Operator                                         |
|---------------------|--------------------------------------------------|
| Aritmetika          | `+` `-` `*` `/` `%` `**`                         |
| Perbandingan        | `==` `!=` `<` `>` `<=` `>=`                      |
| Logika              | `&&` `\|\|` `!`                                  |
| Bitwise             | `&` `\|` `^` `<<` `>>` `~`                       |
| Penugasan           | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Rentang             | `..` `..=`                                       |
| Pipa                | `\|>`                                            |
| Panah               | `->` `=>`                                        |
| Spesifikasi         | `implies` `<->`                                  |
| Opsional            | `?.` `??` `?`                                    |
| Jalur / anggota     | `.`                                              |

Verum menggunakan `.` secara seragam untuk jalur modul, item terkait,
konstruktor varian, akses bidang, dan pemanggilan metode — tidak pernah `::`.

Operator khusus dengan perilaku mirip kata kunci:

- `is` — uji pola dan tipe (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — konversi tipe / cast (`x as Int`, `x as &T`).
- `in` — uji keanggotaan (`k in keys`) dan iterasi perulangan/kuantor.
- `.await` — penungguan future (`fut.await`).

## Item tingkat atas {#top-level-items}

Sebuah berkas (modul) adalah urutan item. Sebuah **item** adalah salah satu dari:

```verum
mount core.io;                                           // impor (modul pustaka standar)
public type Color is Red | Green | Blue;                 // definisi tipe
public const MAX: Int = 1024;                            // konstanta
public static mut LOG_LEVEL: Int = 0;                    // statik dapat diubah
module net { /* modul bersarang */ }                     // submodul
fn main() { /* … */ }                                    // fungsi
implement Display for Color { /* … */ }                  // implementasi protokol
context Database { /* … */ }                             // definisi konteks
layer AppLayer { provide Database = Pool.new(); }        // lapisan konteks
type Serializable is protocol { /* … */ };               // protokol (sebagai jenis tipe)
extern "C" { fn c_fn(x: Int) -> Int; }                   // blok FFI eksternal
ffi OpenSSL extends Crypto { /* … */ }                   // batas FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // pola aktif
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // metafungsi
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // teorema
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // aksioma kerangka kerja
@verify(formal) fn critical() { /* … */ }                // item beratribut
```

### Visibilitas {#visibility}

`public` adalah pengubah visibilitas kanonis (`pub` juga diterima sebagai
singkatan yang setara). Pemeriksa akses modul membedakan bentuk-bentuk ini
ketika sebuah deklarasi mencapainya:

- `public` — terlihat oleh modul mana pun.
- `public(cog)` — terlihat di dalam cog yang sama.
- `public(super)` — terlihat hanya oleh modul induk langsung.
- `public(in path)` — terlihat di dalam modul bernama dan subpohonnya.
- *(tidak ada)* atau `private` — privat bagi modul pendefinisi.
- `internal` dan `protected` — dibatasi pada modul pendefinisi oleh pemeriksa
  saat ini. `internal` bukan alias dari `public(cog)`; `protected` tidak
  memberikan akses ke tipe pengimplementasi atau submodul.

Impor sumber dapat menolak deklarasi terbatas sebelum aturan-aturan ini
diterapkan, dan beberapa jalur pemuatan proyek tidak mempertahankan
pembatasannya. Lihat **[Modul → Visibilitas](/id/docs/language/modules#visibility)**
untuk batasan impor dan akses terkualifikasi.

### Atribut pada item {#attributes-on-items}

Item dapat diawali dengan satu atau lebih atribut `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Lihat **[Atribut](/id/docs/language/attributes)** dan
**[Registri Atribut](/id/docs/reference/attribute-registry)**.

## Berorientasi ekspresi {#expression-oriented}

Hampir semuanya adalah ekspresi. `if`, `match`, `{}`, `loop`, dan konstruksi
alur kendali semuanya menghasilkan nilai.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Blok `{ s1; s2; expr }` mengembalikan `expr`. Tanda `;` di akhir mengubah
`expr` menjadi pernyataan yang nilainya adalah `()`.

```verum
fn two() -> Int { 1 + 1 }       // mengembalikan 2
fn unit() -> ()  { 1 + 1; }     // mengembalikan ()
```

### Ekspresi divergen {#divergent-expressions}

Ekspresi yang tidak pernah kembali memiliki tipe `!` (never). Kompilator
memperlakukan setiap ekspresi setelahnya sebagai tak terjangkau.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue`, dan `throw` bersifat divergen.

## Pernyataan {#statements}

```verum
let x = 42;                        // pengikatan
let (a, b) = pair;                 // pengikatan destrukturisasi
let mut counter = 0;               // pengikatan dapat diubah
let Some(user) = find(id) else {   // `let else` — menyimpang jika pola gagal
    return not_found();
};
counter += 1;                      // penugasan
(a, b) = (b, a);                   // penugasan destrukturisasi
defer cleanup();                   // selalu berjalan saat keluar cakupan
errdefer log_error();              // berjalan hanya saat keluar karena galat
provide Clock = SystemClock.new(); // penyediaan konteks
foo();                             // pernyataan ekspresi
```

Pernyataan diakhiri dengan `;` kecuali untuk ekspresi mirip blok pada posisi
pernyataan (`if`, `match`, `loop`, `{}`), yang otomatis berakhir.

### Posisi pola {#pattern-positions}

Pola muncul di:

- lengan `match`
- pengikatan `let`
- parameter fungsi
- penjaga `if let` / `while let`
- pengikatan perulangan `for`
- `let else` (dapat ditolak)
- target penugasan destrukturisasi

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Lihat **[Pola](/id/docs/language/patterns)** untuk tata bahasa lengkap.

## Akhir baris dan titik koma {#line-endings-and-semicolons}

Titik koma memisahkan pernyataan. Ekspresi terakhir dalam sebuah blok adalah
nilainya dan **tidak** diikuti oleh `;`. Menambahkan `;` mengubahnya menjadi
pernyataan yang bernilai `()`.

```verum
fn two() -> Int { 1 + 1 }          // mengembalikan 2
fn unit() -> ()  { 1 + 1; }        // mengembalikan ()
```

Akhir baris tidak signifikan — program Verum tidak sensitif terhadap apakah
pernyataan membentang dalam satu baris atau banyak baris.

## Jalur {#paths}

Sebuah **jalur** adalah urutan pengenal bertitik yang menamai sebuah item:

| Jalur | Peran |
|-------|-------|
| `core.io.print` | Fungsi pustaka standar |
| `core.collections.Map` | Tipe pustaka standar |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Aksioma kerangka kerja |
| `self.field` | Instans saat ini atau modul saat ini |
| `super.function` | Item modul induk |
| `cog.types.User` | Item akar cog saat ini |

Akar:

- `core` — akar pustaka standar yang dibundel bersama setiap instalasi Verum
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — akar cog (paket) saat ini.
- `self` — modul saat ini.
- `super` — modul induk.

## Generik dan argumen tipe {#generics-and-type-arguments}

Parameter tipe ditulis dalam tanda kurung sudut setelah nama item:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Pemanggilan dengan tipe eksplisit menggunakan tanda kurung sudut yang sama —
baik di posisi tipe maupun sebagai argumen tipe di titik pemanggilan:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **tidak memiliki turbofish bergaya Rust**: `::<T>` bukanlah sintaks
Verum yang valid dalam [referensi tata bahasa](/id/docs/reference/grammar-ebnf).
Pengurai membedakan `foo<T>(args)` dari `foo < T` hanya dengan lookahead.

## Klausa konteks `using` {#using-context-clauses}

Klausa `using [...]` mendeklarasikan dependensi waktu jalan (konteks) dan
secara kanonis muncul setelah tipe kembalian dari fungsi atau tipe fungsi:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Konteks tunggal boleh menghilangkan tanda kurung siku:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Sintaks lengkap mendukung spesifikasi konteks **negatif**, **kondisional**,
**tertransformasi**, dan **beralias**:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negatif — tidak boleh menggunakan
fn maybe_track() using [Analytics if cfg.prod]       // kondisional
fn tx() using [Database.transactional()]             // tertransformasi
fn dual() using [Database as primary,                // beralias
                 Database as replica]
```

:::note{title="Tata bahasa transformasi konteks vs. transformator bawaan"}
Bentuk konteks tertransformasi diurai melalui
`transformed_context = context_path, context_transform, { ... }` dengan
`context_transform = '.', identifier, ['(', [transform_args], ')']` dalam
tata bahasa. Posisi transformasi menerima pengenal apa saja; nama seperti
`transactional()` dan `scoped()` mengilustrasikan bentuk gramatikal dan bukan
transformator bawaan yang disertakan dalam `core/`.
:::

Lihat **[Sistem Konteks](/id/docs/language/context-system)** untuk rinciannya.

## Klausa where dan kontrak {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Batasan tanda tangan dan klausa kontrak mengikuti empat bentuk yang berbeda:

- **`where T: Bound`** / **`where type U.Item: Bound`** — batasan generik dan
  batasan tipe terkait.
- **`where meta ...`** — invarian waktu kompilasi atas parameter meta generik.
- **`requires` / `ensures` / `decreases` polos** — klausa kontrak pada tanda
  tangan fungsi dan teorema. Baik ekspresi yang digabungkan koma
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) maupun
  klausa berulang pada baris terpisah diurai dan dikonjungsikan predikatnya.
  `decreases m, n` mendeklarasikan ukuran terminasi leksikografis.
- **`where ensures ...`** — singkatan prakondisi/pascakondisi ringkas
  (`where ensures result >= 0`, atau yang digabung koma
  `where ensures p1, ensures p2`), praktis untuk tanda tangan satu baris.
  Prakondisi selalu menggunakan `requires` polos (`where requires` tidak
  dapat diurai).

Klausa kontrak apa pun dapat diawali dengan `@ghost` untuk spesifikasi khusus
pembuktian yang dihapus pada waktu jalan, dan literal kontrak `contract#"..."` /
`contract#"""..."""` juga diterima. Lihat
**[Verifikasi → Kontrak](/id/docs/verification/contracts)** untuk semantik
kontrak lengkap.

## Anotasi dan penyempurnaan {#annotations-and-refinements}

Tipe dan fungsi dapat membawa penyempurnaan (predikat yang harus terpenuhi):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Lihat **[Tipe Penyempurnaan](/id/docs/language/refinement-types)**.

## Penugasan {#assignments}

Penugasan destrukturisasi menggunakan kembali tata bahasa pola. Lihat
**[Destrukturisasi](/id/docs/language/destructuring)** untuk matriks bentuk
lengkapnya.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Hal yang tidak dibahas halaman ini {#what-this-page-omits}

Banyak fitur memiliki halaman khususnya sendiri. Halaman ini membahas
permukaan **struktural** — bentuk tata bahasa dan aturan untuk terminal.
Semantik dan rincian:

- Tipe: **[Tipe](/id/docs/language/types)**
- Fungsi: **[Fungsi](/id/docs/language/functions)**
- Pola: **[Pola](/id/docs/language/patterns)**
- Memori: **[Model Memori](/id/docs/language/memory-model)** dan **[Referensi](/id/docs/language/references)**
- Asinkron: **[Asinkron & Konkurensi](/id/docs/language/async-concurrency)**
- Konteks: **[Sistem Konteks](/id/docs/language/context-system)**
- Pembuktian: **[DSL Pembuktian](/id/docs/language/proof-dsl)**

## Lihat juga {#see-also}

- **[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)** — peta sintaks cepat dari Rust, TypeScript, Go, dan C++.
- **[Tata Bahasa (EBNF)](/id/docs/reference/grammar-ebnf)** — tata bahasa normatif.
- **[Kata Kunci](/id/docs/reference/keywords)** — daftar kata kunci lengkap.
- **[Operator](/id/docs/reference/operators)** — tabel prioritas.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — registri tag.
