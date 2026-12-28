---
sidebar_position: 25
title: "Literal Bertag"
description: "Literal bertipe domain — sql#, json#, rx#, url#, d#, sh#, dan lainnya."
locale: "id"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/id/docs/language/tagged-literals"
---

# Literal Bertag {#tagged-literals}

Literal bertag Verum menempelkan tag domain pada konten string sehingga
kompilator menetapkan tipe domain (`SqlQuery`, `Regex`, `Uri`, `Json`,
`ShellCommand`, …) alih-alih `Text` biasa. Tata bahasanya mengizinkan
pengenal apa pun sebagai tag, dan sekitar empat puluh tag bawaan dikenali oleh
kompilator secara langsung.

Ejaannya selalu sama:

```verum
tag#"content"          // satu baris — pelolosan diproses
tag#"""content"""      // mentah, multibaris — tanpa pelolosan
```

:::warning{title="Cakupan validasi dan penurunan saat ini di seluruh pipeline"}
Penanganan literal bertag berbeda antara pipeline CLI bawaan dan
pipeline ekspansi makro mandiri:

- **Pipeline CLI bawaan `CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **Pemeriksaan struktural waktu-urai (`verum_fast_parser`)** hanya berjalan
    untuk `json#` (token awal JSON yang valid dan `{}` / `[]` / tanda kutip
    yang seimbang) serta `sh#` (tanda kutip seimbang dan tidak ada garis miring
    terbalik di akhir di luar `${...}`). Semua tag lainnya (`url#`, `ip#`, `d#`,
    `ver#`, `rx#`, `sql#`, …) diterima tanpa validasi konten.
  - **Pemeriksaan tipe (`verum_types`)** menetapkan setiap tag yang dikenali
    ke tipe nominalnya (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), sehingga ketidakcocokan tipe ditolak:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Isi yang cacat format pada tag selain `json#` dan `sh#` tidak ditolak
    oleh `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Pembuatan kode (`verum_vbc`)**: **`sh#"..."`** diturunkan langsung
    menjadi `core.shell.command.ShellCommand.new(...)` dengan pelolosan POSIX
    otomatis pada `${expr}` melalui `core.shell.escape.Escaper.posix` dan
    sambungan eksplisit `$unsafe{expr}` di seluruh Tier 0 dan Tier 1 AOT.
    Literal bertag lainnya saat ini diturunkan menjadi konstanta string biasa
    saat runtime.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Pengurai konten waktu-kompilasi penuh untuk tag bawaan (`d#`, `dur#`,
  `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`,
  `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + tag dialek, dan `sh#`) berada di
  dalam `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
  dan berjalan saat `MacroExpansionPhase` memproses simpul
  `LiteralKind::Tagged`. Lihat **[Penangan literal](/id/docs/language/meta/literal-handlers)**
  untuk API `LiteralRegistry` dan arsitektur lintasan.

Di luar `sh#"..."`, bangun objek domain runtime melalui konstruktor masing-masing
tipe pustaka standar (misalnya `Regex.new`, `Url.parse`, atau `Uuid.parse`)
ketika validasi dan metode domain diperlukan saat runtime.
:::

## Mengapa literal bertag? {#why-tagged-literals}

`Text` biasa tidak memberi tahu kompilator apa pun tentang domain dari bita
yang dibawanya. Literal bertag menempelkan **tag domain**, **tipe hasil
nominal**, dan (melalui `LiteralRegistry`) **pengurai waktu-kompilasi**:

| Yang Anda tulis                        | Tipe nominal (`verum_types`) | Pengurai `LiteralRegistry`                 |
|----------------------------------------|------------------------------|--------------------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                       | Pengurai JSON (+ pemeriksaan struktural waktu-urai) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                   | Pengurai dialek SQL                        |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                      | Validator regex                            |
| `url#"https://example.com/path"`       | `Uri`                        | Pengurai URI (RFC 3986)                    |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                   | Pengurai ISO-8601                          |
| `ip#"2001:db8::1"`                     | `IpAddr`                     | *(khusus tipe; tanpa pengurai bawaan)*     |
| `ver#"1.2.3-rc.4"`                     | `Version`                    | *(khusus tipe; tanpa pengurai bawaan)*     |

Menetapkan tipe nominal yang berbeda memisahkan literal domain dari `Text` tak
bertipe selama pemeriksaan tipe, sementara `LiteralRegistry` menyediakan
pengurai waktu-kompilasi yang digunakan di dalam `MacroExpansionPhase`.

## Registri tag lengkap {#the-full-tag-registry}

Pengurai menurunkan setiap literal sumber `tag#"..."` / `tag#"""..."""`
(kecuali `contract#`, yang menggunakan `LiteralKind::Contract`) menjadi
`LiteralKind::Composite`, dan `verum_types` menetapkan tipe nominal yang
ditampilkan di bawah (`crates/verum_types/src/infer/env.rs`). Tag yang tidak
dikenali jatuh kembali ke `Text` kecuali ditangani oleh deklarasi
`@tagged_literal` kustom.

### Pertukaran data {#data-interchange}

```verum
json#"..."     → Json            // pemeriksaan struktural dasar pada waktu urai
json5#"..."    → Text            // tidak dicocokkan dalam pengetikan Composite; jatuh kembali ke Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` memeriksa struktur JSON dasar pada waktu urai (token awal JSON yang
valid serta kurung kurawal, kurung siku, dan tanda kutip yang seimbang) serta
mengurai JSON penuh di `LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` dikenali oleh tata bahasa tag leksikal, tetapi tabel pengetikan
`Composite` milik pengurai tidak memberinya tipe nominal terpisah, sehingga ia
jatuh kembali ke `Text`. Utamakan `json#` bila Anda menginginkan pengetikan
nominal dan pemeriksaan struktural waktu-urai.

### Bahasa kueri {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` saat ini menetapkan tipe nominal tak terparameterisasi
`SqlQuery` ke literal `sql#`. Di `LiteralRegistry`, pengurai SQL
(`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`,
`sql.mysql#`, `mysql#`) memvalidasi sintaks dialek, menghitung slot parameter
`${expr}`, dan menghitung sidik jari pernyataan 64-bit.

### Pencocokan pola {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` menyertakan validator regex waktu-kompilasi untuk `rx#` dan
`regex#` (dijalankan di `MacroExpansionPhase`). Dalam pipeline CLI bawaan,
`rx#"..."` menetapkan tipe `Regex` tanpa memvalidasi atau mengompilasi pola
menjadi nilai `Regex` runtime — lihat
[Buku Panduan → Regex](/id/docs/cookbook/regex) dan
[`text/regex`](/id/docs/stdlib/text) untuk membangun pola yang dapat
dieksekusi dengan `Regex.new(...)`.

:::danger{title="Tipe tag nominal vs deklarasi konkret di core/"}

Beberapa tipe tag yang ditetapkan oleh `verum_types` merupakan nama nominal
simbolik tanpa deklarasi `type` konkret yang cocok di `core/`:

- **Dideklarasikan di `core/`**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer`, dan
  `ShellCommand` (perhatikan bahwa `core.net.http.Version` adalah enum versi
  protokol HTTP alih-alih tipe versi semantik).
- **Khusus nominal (tanpa deklarasi tipe konkret di `core/`)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`,
  `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`,
  `GeoCoord`, `ChemicalFormula`, dan `MusicNotation`.

Selain itu, pemeriksa tipe membawa dua tabel tag terpisah: literal sumber
yang diurai sebagai `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`)
menggunakan `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`,
`Hostname`, `ChemicalFormula`, `MusicNotation`, dan `GeoCoord`, sedangkan
`infer_tagged_literal_type` untuk `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) memetakan tag tersebut ke `Url`,
`JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`,
`Host`, `Chemical`, `Musical`, dan `GeoPoint` (dan juga memetakan `json5#` ke
`JsonValue` serta `ratio#` ke `Ratio`). Karena sumber `url#"..."` mengambil
jalur `Composite`, ia bertipe `Uri` alih-alih `core.net.url.Url`.

Berbeda dengan tag lainnya—yang saat ini diturunkan menjadi konstanta string
biasa saat runtime—**`sh#"..."` diturunkan langsung menjadi
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) dengan
pelolosan POSIX otomatis pada `${expr}` melalui `Escaper.posix` dan sambungan
eksplisit tanpa pelolosan `$unsafe{expr}` di baik Tier 0 maupun Tier 1 AOT
(lihat [Mode skrip → literal `sh#`](/id/docs/getting-started/script-mode#top-level-statements)).
Untuk domain lain dalam kode yang dapat dieksekusi, bangun nilai melalui
konstruktor milik masing-masing tipe pustaka standar (`Regex.new`, `Url.parse`,
`Uuid.parse`, dsb.).
:::

### Pengenal {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` di infer_tagged_literal_type)
uri#"..."      → Uri             // URI generik (`Url` di infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // jalur sistem berkas
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Temporal {#temporal}

```verum
d#"2026-04-17"                → DateTime   // alias: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

Semua literal `d#`, `date#`, `datetime#`, dan `dt#` menetapkan tipe nominal
`DateTime`; gunakan `time#` untuk `Time`, `dur#`/`duration#` untuk `Duration`,
dan `tz#`/`timezone#` untuk `Timezone`.

### Jaringan {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 atau v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` di infer_tagged_literal_type
```

### Pemversian, penyandian {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // alias: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Terstruktur {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` di infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Kode / skrip {#code-script}

```verum
sh#"..."                      → ShellCommand  // alias: shell#, bash#; `${expr}` terloloskan POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` di infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // literal spesifikasi formal (`LiteralKind::Contract`)
```

### Ilmiah {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // alias: chemical#, formula#
music#"C major"               → MusicNotation    // alias: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` di infer_tagged_literal_type
```

## Interpolasi: `${expr}` di dalam literal bertag {#interpolation-expr-inside-tagged-literals}

Literal bertag mendukung interpolasi ekspresi dengan `${expr}` — satu
`$` saja bersifat literal.

Pada `sh#"..."`, generator kode VBC menurunkan sambungan `${expr}` secara
langsung di baik Tier 0 maupun Tier 1 AOT, meloloskan setiap nilai yang
diinterpolasi melalui `core.shell.escape.Escaper.posix` (sementara
`$unsafe{expr}` menyambungkan teks tanpa pelolosan secara eksplisit):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

Pada `sql#` dan `json#`, `${expr}` menandai posisi sambungan parameter atau
nilai bagi pengurai domain:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Perhatikan bahwa ekstraksi slot parameter `sql#` berjalan di `LiteralRegistry`
(`MacroExpansionPhase`), sedangkan dalam pipeline CLI bawaan hanya `sh#`
yang saat ini melakukan penurunan runtime `${expr}` secara penuh.

## Tanda kutip tunggal vs. tiga tanda kutip {#single-vs-triple-quotes}

| Bentuk               | Pelolosan? | Multibaris? | Aturan tanda kutip penutup |
|----------------------|------------|-------------|----------------------------|
| `tag#"..."`          | ya         | tidak       | `"` menutup literal; loloskan tanda kutip di dalam dengan `\"` |
| `tag#"""..."""`      | tidak      | ya          | `"` dan `""` di dalam bersifat literal; `N >= 3` tanda kutip `"` berurutan menutup literal dengan `N - 3` tanda kutip literal di akhir |

Konten bertanda kutip tiga bersifat **mentah** — tanpa `\n`, tanpa `\t`. Tanda
kutip tunggal `"` dan ganda `""` di dalam isi tidak memerlukan pelolosan;
rangkaian tiga atau lebih `"` berturut-turut menutup literal, sambil menyisakan
`N - 3` tanda kutip di akhir konten:

```verum
let quoted = rx#""""bar"""";    // polanya adalah "bar" (4 tanda kutip penutup -> 1 literal " + """)
```

Interpolasi (`${expr}`) berfungsi baik pada bentuk satu maupun tiga tanda kutip.

## Tag kustom {#custom-tags}

Penangan literal bertag buatan pengguna dideklarasikan dengan menempelkan
`@tagged_literal("tag")` pada `meta fn` berparameter tunggal dengan tipe
kembalian eksplisit:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // urai KDL pada waktu kompilasi dan pancarkan token yang membangun KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Aturan yang ditegakkan selama Lintasan 1 (`MetaRegistryPhase`):

1. Penangan **harus** membawa `@tagged_literal("tag")` pada `meta fn`.
2. Ia **harus** menerima tepat satu parameter (konten literal) dan
   mendeklarasikan tipe kembalian eksplisit.
3. Galat validasi dilaporkan melalui `CompileDiag.emit_error(...)` (atau
   `@error(...)` di posisi ekspresi).

Lihat **[Penangan literal](/id/docs/language/meta/literal-handlers)** untuk
status pendaftaran dan pengiriman lengkap (`ParsedLiteral::Custom` vs
pengurai `LiteralRegistry` bawaan).

## Literal bertag dalam sistem tipe {#tagged-literals-in-the-type-system}

Tipe nominal literal bertag dapat dikomposisikan dengan penyempurnaan dan
deklarasi `const`:

```verum
// Nilai yang disempurnakan:
let even: Int { self % 2 == 0 } = 42;

// Literal bertag dengan tipe nominalnya:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interaksi dengan `@verify` {#interaction-with-verify}

Saat memverifikasi kode yang mencocokkan terhadap ekspresi reguler, bangun
`Regex` terkompilasi dengan `Regex.new(...)` dan panggil `.is_match(text)`
(`Text.matches` adalah iterator substring, bukan predikat regex):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Tata bahasa {#grammar}

Dari [referensi tata bahasa](/id/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Lihat juga {#see-also}

- **[Sintaks](/id/docs/language/syntax#tagged-literals)** — permukaan leksikal.
- **[Penangan literal](/id/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal`, dan `@interpolation_handler`.
- **[Metapemrograman](/id/docs/language/meta/overview)** — pemrograman waktu kompilasi dan pendaftaran multi-lintasan.
- **[`text/regex`](/id/docs/stdlib/text)** — API `Regex`.
- **[Keamanan](/id/docs/guides/security)** — interpolasi aman dan pertahanan terhadap injeksi.
