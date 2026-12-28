---
sidebar_position: 33
title: "Pola Aktif"
description: "Pola yang didefinisikan pengguna bergaya F# — total, parsial, dan berparameter."
locale: "id"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/id/docs/language/active-patterns"
---

# Pola Aktif {#active-patterns}

**Pola aktif** (*active pattern*) adalah cabang pencocokan (*match arm*) yang didefinisikan pengguna. Pola ini terlihat dan terasa
seperti pola konstruktor, tetapi logika pencocokannya adalah badan fungsi
biasa — yang berarti pencocok dapat menghitung, mengurai, atau memeriksa input
sebelum memutuskan apakah (dan bagaimana) pola tersebut cocok.

Halaman ini mendokumentasikan:

- Cara **mendeklarasikan** pola aktif (`pattern …`).
- Cara **menggunakannya** di dalam cabang `match`.
- Perbedaan antara pola **total** dan **parsial**.
- Kombinator pola (`&`, `|`).

## Mulai cepat {#quick-start}

Jalankan pengklasifikasi tipe jumlah total saat ini untuk memodelkan tampilan pola kustom secara bersih dalam Verum yang dapat dieksekusi:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Contoh pertama {#a-first-example}

Pola idiomatik "bilangan genap" bergaya F#:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

Deklarasi `pattern Even(n: Int) -> Bool = n % 2 == 0;` dibaca:
*"`Even` adalah pola yang menerima `Int` dan cocok ketika `n % 2 == 0`."*

Pada cabang pencocokan, `Even()` tidak membawa argumen tanda kurung karena
`n` merupakan subjek pencocokan itu sendiri. Tanda kurung kosong adalah sinyal bahwa
ini adalah pola **total** — pola ini selalu mencapai keputusan ya/tidak dan
tidak mengekstrak sub-nilai.

## Tata bahasa deklarasi {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* parameter untuk pola *)
pattern_params      = [ param , { ',' , param } ] ;  (* subjek pencocokan *)
```

**Tipe hasil** pola menentukan kategorinya:

| Tipe hasil   | Jenis   | Arti                                                |
|--------------|---------|-----------------------------------------------------|
| `Bool`       | Total   | Apakah subjek cocok? Tidak ada ekstraksi.           |
| `Maybe<T>`   | Parsial | Jika subjek cocok, ekstrak nilai `T`.               |

## Pola total {#total-patterns}

Mengembalikan `Bool`. Gunakan untuk menguji suatu kondisi sebagai pola:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Jika digabungkan dengan `&` (pola-AND), pola-pola ini dapat dikomposisikan:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` cocok ketika **kedua** pola cocok. Berbeda dengan `|` (pola-atau),
`&` tidak memperkenalkan percabangan apa pun; ia mengalirkan subjek yang sama melalui
dua kondisi.

## Pola berparameter {#parameterised-patterns}

Suatu pola dapat menerima **parameter pola** — nilai yang diberikan pada
situs pencocokan — selain subjek pencocokan. Tata bahasanya menggunakan dua
kelompok tanda kurung:

```verum
//                      parameter pola        subjek pencocokan
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

Kelompok tanda kurung **pertama** adalah parameter pola;
yang **kedua** adalah subjek pencocokan. Pola berparameter total
selalu menggunakan tanda kurung ganda di cabang pencocokan: `InRange(0, 100)()`.

:::caution{title="Parameter pola sudah diurai tetapi belum disambungkan melalui pemeriksaan tipe"}

Pengurai menerima sintaks berparameter dua kelompok (`pattern Name(p: T)(subject: U)`),
tetapi saat ini membuang kelompok parameter pertama saat membangun `PatternDecl`,
dan `verum_types` hanya mendaftarkan parameter subjek pencocokan. Hingga pengikatan
parameter disambungkan melalui pemeriksaan dan penurunan (*lowering*), gunakan pola
aktif total/parsial tanpa parameter atau penjaga `if` pada `match` untuk predikat
yang diparameterisasi nilai.

:::

## Pola parsial {#partial-patterns}

Pola yang mengembalikan `Maybe<T>` bersifat **parsial**: saat cocok, ia menghasilkan
`T` yang dapat diikat oleh cabang pencocokan:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Tanda kurung kedua `(n)` berisi **pola pengikatan** (*binding pattern*) — pola
biasa yang mengikat apa pun yang diekstrak oleh pola parsial.

Pola parsial berparameter bekerja dengan cara yang sama:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Atau bentuk ringkas tanpa parameter:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Menggunakan pola di posisi bersarang {#using-patterns-in-nested-positions}

Pola aktif dapat muncul **di mana pun pola dapat muncul** — tidak hanya
di tingkat atas `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Pola ini dapat dikomposisikan dengan destrukturisasi, `let else`, rantai `if let`, dan
pola aliran (*stream patterns*).

## Interaksi dengan penjaga (*guards*) {#interaction-with-guards}

Pola aktif menggantikan sebagian besar penggunaan penjaga `if` pada cabang pencocokan. Kedua
bentuk ini dapat saling menggantikan tetapi membawa maksud yang berbeda:

```verum
// Bentuk penjaga: kondisi bersifat ad hoc, lokal untuk cabang ini.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Bentuk pola aktif: kondisi dinamai, dapat digunakan ulang, komposisional.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Utamakan pola aktif ketika kondisi dapat digunakan ulang atau muncul di
banyak tempat; utamakan penjaga untuk pemeriksaan sekali pakai.

## Visibilitas {#visibility}

`public pattern` diekspor seperti item tingkat atas lainnya. Pola privat bersifat
lokal terhadap modul. Pola aktif selalu merupakan deklarasi tingkat atas — blok
`implement` menerima fungsi, tipe terasosiasi, konstanta, dan klausa pembuktian,
bukan item `pattern` — sehingga pola yang dilingkupkan ke suatu tipe generik
mendeklarasikan parameter tipenya sendiri:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Pola generik {#generic-patterns}

Pola dapat bersifat generik terhadap tipe subjeknya:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Parameter tipe dideklarasikan dengan sintaks generik biasa
(tanda kurung sudut).

## Kelengkapan (*exhaustiveness*) {#exhaustiveness}

Pola aktif bersifat **buram** (*opaque*) bagi pemeriksa kelengkapan — kompiler
secara umum tidak dapat membuktikan bahwa sekumpulan pola aktif
mencakup semua kasus. Anda **harus** menyertakan cabang penampung `_ =>` ketika
pola aktif adalah satu-satunya alternatif:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // wajib meskipun Even & Odd secara logika mencakup Int
}
```

Badan `unreachable()` dioptimalkan dan dihapus jika pemecah dapat membuktikan bahwa
cabang-cabangnya lengkap di dalam fungsi `@verify(formal)` — lihat
[DSL Pembuktian](/id/docs/language/proof-dsl).

## Lembar contekan deklarasi {#declaration-cheatsheet}

| Bentuk                               | Deklarasi                                                                 | Penggunaan di situs pencocokan |
|--------------------------------------|---------------------------------------------------------------------------|--------------------------------|
| Total, tanpa parameter               | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                       |
| Total, dengan parameter              | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`            |
| Parsial, tanpa parameter             | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`                   |
| Parsial, dengan parameter            | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`           |
| Parsial generik                      | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`                   |

## Tata bahasa {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* total, tanpa parameter *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* parsial, tanpa parameter *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* dengan parameter *)
```

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — tata bahasa pola lengkap.
- **[Destrukturisasi](/id/docs/language/destructuring)** — bentuk pola dalam pengikatan.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — `rx#"..."`, input alami
  untuk `RegexMatch`.
