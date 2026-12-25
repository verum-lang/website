---
sidebar_position: 25
title: Literal Bertag
description: "Literal tervalidasi waktu kompilasi — sql#, json#, rx#, url#, d#, dan lainnya."
locale: "id"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/id/docs/language/tagged-literals"
---

# Literal Bertag {#tagged-literals}

Literal bertag Verum adalah jembatan antara rangkaian bita dan nilai yang
bertipe kuat serta tervalidasi pada waktu kompilasi. Tata bahasanya mengizinkan
pengenal apa pun sebagai tag; sekitar empat puluh tag dikenali oleh kompilator
secara langsung dan menghasilkan tipe nyata (`SqlQuery`, `Regex`, `Uri`, …)
alih-alih `Text`.

Ejaannya selalu sama:

```verum
tag#"content"          // satu baris — pelolosan diproses
tag#"""content"""      // mentah, multibaris — tanpa pelolosan
```

Kompilator memberi setiap literal bertag **tipe**-nya sendiri pada waktu penguraian —
separuh itu berfungsi, dan itulah bagian yang penting untuk menangkap `Uri`
yang digunakan di tempat yang menginginkan `Int`.

:::warning{title="Konten tidak divalidasi"}
Konten yang jelas tidak valid diterima oleh **setiap** tag. Keseluruhan uji
cobanya terdiri dari tiga berkas, dan disertakan bersama klaim ini sehingga Anda
dapat menjalankannya ulang:

```verum
// bad.vr — setiap literal di bawah ini tidak masuk akal untuk tag-nya
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` keluar dengan kode **0** tanpa diagnostik. Mengganti setiap
literal dengan bentuk yang valid juga keluar 0, yang dengan sendirinya tidak
membuktikan apa pun — pemeriksa yang mengabaikan berkas juga akan mengatakan 0
dua kali. Oleh karena itu, uji coba ini menyertakan berkas ketiga yang HARUS gagal:

```verum
// mustfail.vr — kontrol
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Kontrol tersebut melakukan dua hal. Ia menunjukkan bahwa pemeriksa benar-benar
membaca berkas ini, dan menunjukkan bahwa tag MEMANG memberi literal sebuah
tipe — `Uri`, bukan `Text`. Tipenya ditetapkan; hanya kontennya yang tidak
diperiksa. Jadi literal yang salah bentuk bukanlah galat kompilasi saat ini;
rencanakan penanganan kegagalan di tempat Anda mengonsumsi nilai tersebut.
:::

## Mengapa literal bertag? {#why-tagged-literals}

Sebuah `Text` biasa tidak memberi tahu kompilator apa pun tentang bentuk bita
yang dibawanya. Literal bertag melampirkan **tata bahasa** dan **tipe hasil**:

| Yang Anda tulis                        | Yang Anda dapatkan | Divalidasi oleh                |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | Pengurai JSON5 longgar         |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | Tata bahasa SQL                |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | Kompilator regex               |
| `url#"https://example.com/path"`       | `Uri`              | Pengurai URL (RFC 3986)        |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | Pengurai ISO-8601              |
| `ip#"2001:db8::1"`                     | `IpAddr`           | Pengurai IPv4/IPv6             |
| `ver#"1.2.3-rc.4"`                     | `Version`          | Pengurai pemversian semantik   |

Properti pentingnya: nilai yang salah bentuk **tidak dapat ada** dalam program
Verum. Validator berjalan sebelum kode apa pun dihasilkan.

## Registri tag lengkap {#the-full-tag-registry}

Tata bahasa mengelompokkan tag berdasarkan kategori. Setiap kategori yang
tercantum di bawah diterima oleh kompilator; tag kustom beralih ke makro
definisi pengguna.

### Pertukaran data {#data-interchange}

Tipe hasil, diperiksa dengan meneruskan setiap literal di tempat yang
memerlukan `Int` dan membaca tipe yang disebutkan kompilator:

```verum
json#"..."     → Json
json5#"..."    → Text            // BUKAN tipe tersendiri — lihat di bawah
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` adalah pengecualian: ia menghasilkan `Text` biasa, sehingga hanya
merupakan alias dalam ejaan saja dan tidak membawa disiplin tipe seperti yang
lainnya. Jika Anda menginginkan bantuan pemeriksa, tulis `json#`.

`json#` mengimplementasikan tata bahasa **longgar** — mirip dengan JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // kunci tanpa tanda kutip
        features: [
            "refinement",
            "dependent",     // koma di akhir diperbolehkan
        ],
        /* komentar blok diperbolehkan */
        quoted_ok: 'tanda kutip tunggal juga',
    }
""";
```

Contoh tata bahasa longgar di atas adalah tujuan tag tersebut; perhatikan dari
peringatan di bagian atas halaman ini bahwa kontennya sebenarnya belum
diperiksa terhadap tata bahasa tersebut saat ini, sehingga badan yang sama
sekali bukan JSON pun tetap dikompilasi.

### Bahasa kueri {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 dengan ekstensi umum
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Literal SQL berpartisipasi dalam *pengetikan kueri terstruktur*: kompilator
menginferensikan tipe parameter dan bentuk baris hasil dari variabel ikatan
kueri tersebut.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Pencocokan pola {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // globbing bergaya shell
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Literal regex divalidasi pada waktu kompilasi. Mereka **tidak** dikompilasi
menjadi regex — lihat kotak bahaya pada
[cookbook/regex](/id/docs/cookbook/regex), yang mengukur apa yang sebenarnya
dilakukan `rx#"..."` saat ini. API publiknya adalah
[`text/regex`](/id/docs/stdlib/text).

:::danger{title="Sepuluh dari delapan belas bentuk di halaman ini menamai tipe yang tidak ada"}

Sensus terhadap setiap tipe yang dideklarasikan di `core/`, dengan komentar
dihapus agar nama di dalamnya tidak disalahartikan sebagai deklarasi:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Tidak ada: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Tersedia dan dapat digunakan sebagai tipe: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration`, dan `ShellCommand`.
Berbeda dengan tag lainnya—yang saat ini menyimpan string biasa pada waktu jalan
sehingga pemanggilan metode mendispatch ke `Text`—**`sh#"..."` diturunkan secara
langsung menjadi `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`)
dengan pelolosan POSIX otomatis pada `${expr}` melalui `Escaper.posix` dan
penyambungan tak terloloskan eksplisit `$unsafe{expr}` di seluruh Tingkat 0 dan
Tingkat 1 AOT (lihat
[Mode skrip → literal `sh#`](/id/docs/getting-started/script-mode#top-level-statements)).
Untuk tag lainnya, halaman regex mendokumentasikan perilaku string biasa saat ini.

Kedua belah bagian kompilator juga berselisih tentang `url#`: satu tabel
mengatakan `Url`, tabel lain mengatakan `Uri`, dan `Uri` tidak dideklarasikan
di mana pun — pemeriksa akan melaporkan metode yang hilang "for type `Uri`" pada
tipe yang tidak ada.

Selain `sh#"..."`, perlakukan registri tag di bawah ini sebagai permukaan yang
dimaksudkan dan bangun nilai bertipe melalui konstruktor masing-masing tipe saat
menjalankan kode.
:::

### Pengenal {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // URI generik (superset dari URL)
email#"..."    → EmailAddress    // RFC 5321 lokal+domain
path#"..."     → Path            // jalur sistem berkas, sadar platform
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporal {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Alias: `date#`, `time#`, `datetime#`. Kompilator membedakan makna
`d#"..."` dengan memeriksa kontennya — tidak diperlukan jenis eksplisit.

### Jaringan {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 atau v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Pemversian, penyandian {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // tervalidasi base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // tersandi-persen → Text
```

### Terstruktur {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // matriks baris-utama
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Kode / skrip {#code-script}

```verum
sh#"..."                      → ShellCommand  // penyambungan `${expr}` terloloskan POSIX + `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // spesifikasi formal
```

### Ilmiah {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolasi: `${expr}` di dalam literal bertag {#interpolation-expr-inside-tagged-literals}

Literal bertag mendukung interpolasi ekspresi dengan substitusi **aman-tangkapan**.
Pelolosannya selalu `${expr}` — satu `$` bersifat literal.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

SQL yang dihasilkan bersifat **berparameter** — penggabungan string tidak
terjadi. `${table}` ditafsirkan oleh validator SQL sebagai posisi pengenal;
`${id}` diinferensikan sebagai parameter. Beginilah cara literal bertag
menetralkan injeksi: validatorlah, bukan pemrogram, yang memutuskan di mana
penyambungan aman dilakukan.

Untuk JSON:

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

Validator JSON mensyaratkan penyambungan `${...}` pada posisi di mana nilai
JSON diharapkan; menyambungkan bita mentah ke posisi kunci merupakan galat:

```verum
// Galat: ${user.field_name} pada posisi kunci JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Tanda kutip tunggal vs. tiga tanda kutip {#single-vs-triple-quotes}

| Bentuk               | Pelolosan? | Multibaris? | Aturan penggandaan `"""` |
|----------------------|------------|-------------|--------------------------|
| `tag#"..."`          | ya         | tidak       | n/a                      |
| `tag#"""..."""`      | tidak      | ya          | `""""..."""" `           |

Konten bertanda kutip tiga bersifat **mentah** — tanpa `\n`, tanpa `\t`.
Satu-satunya pelolosan adalah aturan empat tanda kutip: `"""` di dalam konten
ditulis sebagai `""""`.

```verum
let literal = rx#""""bar"""";   // regex yang cocok dengan string bar"""
```

Interpolasi (`${expr}`) berfungsi baik pada bentuk satu maupun tiga tanda kutip.

## Tag kustom {#custom-tags}

Registri tag tertutup untuk validator kompilator, tetapi terbuka untuk kode
pengguna. Makro definisi pengguna (`meta fn foo`) yang namanya cocok dengan
tag tak dikenal mencegat literal pada waktu penguraian:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // urai KDL pada waktu kompilasi, pancarkan KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Aturan untuk tag kustom:

1. Makro **harus** dideklarasikan `meta fn` dan mengembalikan `TokenStream`.
2. Nama makro adalah tag-nya.
3. Badannya menerima konten literal sebagai `tt` (pohon token — bita UTF-8
   mentah yang dibungkus).
4. Galat validasi dilaporkan melalui `@error(...)`; kompilasi dibatalkan
   dengan diagnostik makro tersebut.

## Literal bertag dalam sistem tipe {#tagged-literals-in-the-type-system}

Tipe hasil literal bertag berinteraksi dengan sistem tipe lengkap:

```verum
// Literal bertag yang disempurnakan:
let even: Int { self % 2 == 0 } = 42;

// Regex dengan panjang yang disempurnakan (waktu kompilasi):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Literal bertag sebagai konteks const:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Penyempurnaan pada hasil diperiksa setelah validasi.

## Interaksi dengan `@verify` {#interaction-with-verify}

Literal bertag sangat berharga untuk kode yang diverifikasi SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

Regex dikompilasi sekali pada waktu verifikasi. Mesin SMT menalar tentang
himpunan pola, bukan atas string sembarang.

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

- **[Sintaks](/id/docs/language/syntax#tagged-literals)** — registri leksikal.
- **[Metapemrograman](/id/docs/language/meta/overview)** — mendefinisikan tag kustom.
- **[`text/regex`](/id/docs/stdlib/text)** — API `Regex`.
- **[Keamanan](/id/docs/guides/security)** — literal bertag sebagai pertahanan
  terhadap injeksi.
