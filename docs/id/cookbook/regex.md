---
title: Pencocokan ekspresi reguler
description: Ekspresi reguler dengan core.text.regex — match, find, captures, replace, split, dan sintaks yang didukung.
locale: "id"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/id/docs/cookbook/regex"
---

# Regex {#regex}

Ekspresi reguler di Verum berada di `core.text.regex`. Bangun pola terkompilasi
dengan `Regex.new(pattern)`, yang memvalidasi sintaks dan mengompilasi program
pencocokan `RxProg` yang dapat digunakan ulang sekali saja, lalu mengembalikan
`Result<Regex, RegexError>`.

:::caution{title="Gunakan Regex.new alih-alih literal rx# dalam kode yang dapat dieksekusi"}

Literal bertanda `rx#"..."` lolos pemeriksaan tipe sebagai `Regex`, tetapi
diturunkan menjadi konstanta `Text` biasa pada waktu jalan alih-alih memanggil
`Regex.new`. Memanggil `.find` pada literal `rx#"..."` oleh karenanya dikirim ke
`Text.find` (mencari subjek di dalam pola), dan `.is_match` gagal pada waktu
jalan.

Selalu bangun pola dengan `Regex.new` dalam kode yang dijalankan:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Untuk tata bahasa leksikal literal bertanda, lihat
[language/tagged-literals](/id/docs/language/tagged-literals#pattern-matching).
:::

## Mulai cepat {#quick-start}

Kompilasi ekspresi reguler dengan `Regex.new` dan periksa kecocokan terhadap
string masukan:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Pencocokan dasar {#basic-match}

`is_match` menguji apakah pola cocok di mana saja dalam `Text` masukan. Beri
jangkar `^` dan `$` untuk mewajibkan pencocokan seluruh string.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true jika baris berisi "error"
    let _b = at_start.is_match(line.clone());  // true jika baris diawali "error"
    let _c = at_end.is_match(line.clone());    // true jika baris diakhiri "error"
    Result.Ok(exact.is_match(line))            // true hanya jika baris sama dengan "error"
}
```

## Find — kecocokan pertama {#find-first-match}

`find` mengembalikan `Maybe<Text>` yang berisi substring pertama yang cocok, atau
`Maybe.None` jika tidak ada kecocokan:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Tangkapan (Captures) {#captures}

`captures` menjalankan pola terhadap `text` dan mengembalikan `Maybe<List<Text>>`
untuk kecocokan pertama:

- `caps[0]` — keseluruhan kecocokan.
- `caps[i]` (untuk `i >= 1`) — grup tangkapan posisional ke-*i* (berbasis 1).
- Grup opsional yang tidak ikut serta muncul sebagai nilai `Text` kosong (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // mis. "2026"
        let month = caps[2];  // mis. "04"
        let day = caps[3];    // mis. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Tangkapan bernama {#named-captures}

Grup tangkapan bernama (`(?<name>...)` dan `(?P<name>...)`) ditolak oleh
pengurai pola. Mesin hanya mendukung grup tangkapan posisional, dengan grup `0`
sebagai keseluruhan kecocokan dan `1..N` sebagai grup dalam tanda kurung yang
dibaca menurut indeks dari `List<Text>` yang dikembalikan oleh `captures`.

## Iterasi semua kecocokan {#iterate-all-matches}

`find_all` memindai seluruh masukan secara langsung (eager) dan mengembalikan
setiap kecocokan yang tidak tumpang tindih sebagai `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` menyediakan sembilan metode: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split`, dan `as_str`. Baik `find_all`
maupun `split` mengalokasikan `List<Text>` secara langsung, dan `captures`
hanya mengembalikan grup untuk kecocokan pertama. Untuk mengekstrak grup
tangkapan bagi setiap kecocokan, jalankan `find_all` lalu panggil `captures` pada
masing-masing substring yang cocok.

## Penggantian (Replace) {#replace}

`replace` menulis ulang kecocokan pertama dan `replace_all` menulis ulang
setiap kecocokan yang tidak tumpang tindih. Keduanya menerima `Text` pengganti
yang mendukung referensi balik tangkapan posisional berindeks 1 (`$1`, `$2`,
...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Logika penggantian khusus {#custom-replacement-logic}

`Regex` hanya menyediakan penggantian berbasis string (`replace` dan
`replace_all`); tidak ada callback penggantian berbasis penutup (closure). Untuk
penulisan ulang per kecocokan yang dihitung secara terprogram, lakukan iterasi
atas kecocokan yang dikembalikan oleh `find_all` (atau `captures`) dan susun
string keluaran dalam kode Verum.

## Pemisahan (Split) {#split}

`split` mempartisi masukan pada setiap kecocokan dan mengembalikan `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Memvalidasi string masukan {#validating-input-strings}

`Text.matches` melakukan iterasi kemunculan `Text` literal alih-alih mengevaluasi
predikat ekspresi reguler, dan pemeriksaan penyempurnaan waktu kompilasi tidak
menyelesaikan pemanggilan fungsi waktu jalan yang sembarang di dalam predikat.
Validasi string terstruktur pada batas program dengan membangun `Regex` melalui
`Regex.new` lalu menguji `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Sintaks pola dan penanda yang didukung {#supported-pattern-syntax-and-flags}

Pengurai pola di `core.text.regex_engine` menerima:

- Literal dan literal ter-escape (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Kelas karakter `[a-z]` dan kelas negasi `[^...]` dengan rentang dan escape
  di dalam kelas.
- Kelas ringkas ASCII `\d`, `\w`, `\s` beserta negasinya `\D`, `\W`, `\S`.
- `.` yang cocok dengan byte apa pun kecuali `\n`.
- Pengukur (quantifier) serakah `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` pada atom
  mana pun, termasuk grup tangkapan (dengan semantik tangkapan pengulangan
  terakhir dan perlindungan pengulangan lebar-nol).
- Alternasi `|` di tingkat atas dan di dalam grup (paling kiri didahulukan).
- Jangkar baris `^` dan `$`.
- Grup tangkapan posisional `(...)`.

Konstruk yang salah bentuk atau tidak didukung mengembalikan
`Result.Err(RegexError)` yang melaporkan offset byte tempat penguraian terhenti.

:::caution{title="Penanda sebaris tidak didukung"}

Direktif penanda sebaris (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) ditolak
oleh `Regex.new`:

| Pola | Hasil |
|---|---|
| `(?i)hello` | `Result.Err` (ditolak) |
| `(?m)^start` | `Result.Err` (ditolak) |
| `(?s).` | `Result.Err` (ditolak) |
| `(?x)a b` | `Result.Err` (ditolak) |
| `(?-u)\d+` | `Result.Err` (ditolak) |
| `hello` | `Result.Ok` (cocok) |

Untuk pencocokan tanpa memedulikan huruf besar/kecil, normalkan huruf besar/kecil
masukan sebelum mencocokkan atau daftarkan alternatif dalam kelas karakter
seperti `[Hh]ello`.
:::

## Dukungan Unicode {#unicode-support}

Mesin regex murni-Verum bersifat **berorientasi byte** dan kelas ringkasnya
(`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) hanya berlaku untuk **ASCII**. Kelas
properti Unicode (`\p{...}`, `\P{...}`) ditolak oleh `Regex.new`, dan `.` cocok
dengan satu byte mana pun selain `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Untuk pencocokan non-ASCII, cocokkan literal eksplisit atau
normalkan/klasifikasikan karakter sebelum memanggil mesin regex.

## Grup non-tangkapan {#non-capturing-groups}

Grup non-tangkapan `(?:...)` ditolak oleh pengurai pola. Gunakan grup berkurung
biasa `(...)` untuk mengelompokkan alternasi atau pengukur ketika Anda tidak
memerlukan nilai tangkapannya:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Asersi lookahead dan lookbehind (`(?=...)`, `(?!...)`, `(?<=...)`, `(?<!...)`)
ditolak oleh `Regex.new`. Nyatakan konteks di sekitarnya sebagai bagian dari
kecocokan lalu ekstrak grup tangkapan di dalamnya, atau pisahkan pemeriksaan
menjadi dua pencocokan.

## Catatan performa {#performance-notes}

- **Dikompilasi sekali di `Regex.new`.** `Regex.new` mengurai pola sekali ke
  dalam program internal `RxProg`; setiap metode meminjam `&self.program` tanpa
  mengurai ulang. Bangun nilai `Regex` sekali dan gunakan kembali di berbagai
  pencarian berulang.
- **Kompleksitas backtracking.** Mesin ini adalah pencocok backtracking dengan
  waktu eksponensial pada kasus terburuk untuk pola dengan pengukur bersarang
  atau ambigu. Hindari menjalankan pola yang tidak tepercaya atau pengukur
  bersarang pada masukan yang tidak tepercaya.
- **Pencocokan ASCII berorientasi byte.** Kelas ringkas mencocokkan rentang byte
  ASCII.
- **Utamakan operasi `Text` literal.** Saat memeriksa substring atau awalan
  tetap, utamakan `Text.contains`, `Text.starts_with`, atau `Text.ends_with`
  daripada membangun ekspresi reguler.

## Jebakan umum {#pitfalls}

### Escaping metakarakter {#metacharacter-escaping}

Di dalam literal string biasa (`"..."`), garis miring terbalik mengikuti aturan
escape string, sehingga escape regex memerlukan garis miring terbalik ganda
(`"\\d+"`, `"\\s+"`, `"\\."`).

### Penjangkaran {#anchoring}

- `Regex.new("\\d+")` mencocokkan digit **di mana saja** dalam string.
- `Regex.new("^\\d+$")` cocok **hanya** jika seluruh string berupa digit.
- `Regex.new("^\\d+")` cocok hanya jika digit muncul di awal.

### Format terstruktur {#structured-formats}

Jangan mengurai HTML, JSON, atau SQL bersarang dengan ekspresi reguler. Gunakan
pengurai khusus atau dekoder terstruktur dari pustaka standar untuk tata bahasa
rekursif.

### Pengukur serakah {#greedy-quantifiers}

Pengukur (`*`, `+`, `?`, `{m,n}`) bersifat serakah — `"<.+>"` cocok dari `<`
pertama hingga `>` terakhir melintasi `"<a><b>"`. Batasi kelas karakternya
sebagai gantinya, misalnya `"<[^>]+>"`.

## Lihat juga {#see-also}

- **[language/tagged-literals](/id/docs/language/tagged-literals)** — sintaks
  leksikal literal bertanda termasuk `rx#`.
- **[`stdlib/text`](/id/docs/stdlib/text)** — operasi `Text` dan `Regex`.
- **[Validation](/id/docs/cookbook/validation)** — pola validasi batas.
- **[Refinement patterns](/id/docs/cookbook/refinements)** — tipe penyempurnaan
  untuk nilai domain yang tervalidasi.
