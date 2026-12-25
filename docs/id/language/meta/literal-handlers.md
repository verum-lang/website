---
sidebar_position: 8
title: Handler Literal
description: "Literal berpenanda waktu-kompilasi (`sql#\"...\"`, `rx#\"...\"`, `json#\"...\"`, `sh#\"...\"`), interpolasi berpenanda (`${expr}`), `@tagged_literal`, dan `@interpolation_handler`."
locale: "id"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/id/docs/language/meta/literal-handlers"
---

# Handler literal {#literal-handlers}

Verum memvalidasi literal khusus-domain pada waktu kompilasi alih-alih
membiarkan kueri SQL, ekspresi reguler, tanggal, URI, dokumen JSON, atau
perintah shell sebagai string `Text` yang tidak diperiksa.

Tata bahasa (`grammar/verum.ebnf`) mendukung:

- **Literal berpenanda** — `tag#"content"` (string biasa dengan escape) dan
  `tag#"""content"""` (string multibaris mentah).
- **Literal berpenanda terinterpolasi** — `tag#"prefix ${expr} suffix"` dan
  `tag#"""... ${expr} ..."""`, menggabungkan penguraian domain waktu-kompilasi
  dengan interpolasi `${expr}` yang aman.
- **String format dan handler interpolasi aman** — bawaan `f"..."` / `fmt"..."`
  dan handler kustom yang dideklarasikan dengan
  `@interpolation_handler("name")`.

## Mengapa handler literal {#why-literal-handlers}

```verum
// Tanpa literal berpenanda — Text biasa, galat menunggu hingga waktu jalan:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Dengan literal berpenanda — diuraikan dan divalidasi pada waktu kompilasi:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Galat sintaks di dalam literal berpenanda dilaporkan pada waktu kompilasi
dengan rentang sumber milik literal tersebut.

## Literal berpenanda {#tagged-literals}

Sintaks (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Bentuk multibaris {#multi-line-form}

Tanda kutip rangkap tiga `"""..."""` adalah string multibaris mentah (tanpa
pemrosesan escape garis miring terbalik; tulis `""""` untuk tanda kutip rangkap
tiga literal) sambil tetap mengizinkan interpolasi `${expr}` dalam literal
berpenanda terinterpolasi:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Literal berpenanda bawaan yang disertakan bersama kompilator {#built-in-tagged-literals-shipped-with-the-compiler}

Kompilator mendaftarkan terlebih dahulu pengurai literal berpenanda bawaan ini
di dalam `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Penanda | Representasi terurai | Deskripsi |
|---------|----------------------|-----------|
| `d#`, `date#`, `datetime#` | `DateTime` (stempel waktu Unix) | Tanggal / tanggal-waktu ISO 8601 (mis. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanodetik) | Literal durasi (mis. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Ekspresi reguler yang divalidasi pada waktu kompilasi |
| `interval#` | `Interval` | Interval numerik dengan batas inklusif/eksklusif (mis. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriks titik-mengambang dalam urutan baris-utama (mis. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL yang divalidasi menurut RFC 3986 |
| `email#` | `Email` | Alamat surel yang tervalidasi |
| `uuid#`, `guid#` | `Uuid` | UUID yang tervalidasi dan ternormalisasi |
| `json#` | `Json` | Nilai JSON yang divalidasi pada waktu kompilasi |
| `xml#` | `Xml` | Dokumen XML yang divalidasi pada waktu kompilasi |
| `yaml#`, `yml#` | `Yaml` | Dokumen YAML yang divalidasi pada waktu kompilasi |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL yang divalidasi pada waktu kompilasi dengan penanda dialek, slot parameter `${expr}`, dan sidik jari pernyataan 64-bit |
| `sh#` | `ShellCmd` | Templat perintah shell yang diturunkan ke `core.shell.exec.sh()` dengan `${expr}` di-escape otomatis melalui `core.shell.escape.Escaper.posix` (`$unsafe{...}` melewati escaping di dalam `unsafe`) |

Selain itu, `contract#"..."` dikenali dalam tata bahasa untuk anotasi kontrak
verifikasi formal.

### Mendaftarkan handler `@tagged_literal` kustom {#registering-a-custom-taggedliteral-handler}

Handler literal berpenanda kustom didaftarkan pada Lintasan 1
(`MetaRegistryPhase`) dengan menyematkan `@tagged_literal("tag")` pada sebuah
`meta fn`. Fase registri memvalidasi bahwa handler tersebut:

1. Dideklarasikan sebagai `meta fn`.
2. Menerima **tepat satu parameter** (teks literal).
3. Mendeklarasikan tipe kembalian secara eksplisit.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Penyaluran saat ini untuk handler `@tagged_literal` kustom"}

Penanda bawaan yang tercantum di atas menjalankan pengurai waktu-kompilasi
penuh di `LiteralRegistry`. Handler `@tagged_literal("tag")` yang didefinisikan
pengguna divalidasi dan didaftarkan di `LiteralRegistry` selama Lintasan 1,
sementara pemanggilan waktu-kompilasi terhadap fungsi handler Verum pengguna
sembarang saat ini menghasilkan `ParsedLiteral::Custom` alih-alih mengeksekusi
tubuh pengguna secara sebaris.

:::

## Handler interpolasi {#interpolation-handlers}

Interpolasi string bawaan menggunakan `f"Hello {name}"` (atau `fmt"..."`),
memformat setiap `{expr}` melalui `Display` dengan penentu format opsional
(`{val:.2}`).

Untuk interpolasi aman khusus-domain (seperti kueri berparameter atau markup
yang di-escape otomatis), Lintasan 1 (`MetaRegistryPhase`) mendukung
`@interpolation_handler("name")` pada `meta fn` berparameter dua:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Untuk templat SQL dan shell dalam kode biasa saat ini, lebih utamakan bentuk
terinterpolasi berpenanda bawaan `sql#"SELECT * FROM users WHERE id = ${id}"`
dan `sh#"ls -la ${dir}"`, yang melakukan penguraian waktu-kompilasi,
parameterisasi, dan escaping POSIX secara langsung di dalam kompilator.

## Anotasi keamanan linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Linter meta (`crates/verum_compiler/src/meta/linter/`) menganalisis handler
`meta fn` — termasuk handler interpolasi — untuk bahaya injeksi dan
keselamatan (injeksi SQL, injeksi perintah, penelusuran jalur, penyambungan
string tanpa escape atau pemformatan masukan eksternal):

- `@safe` menegaskan bahwa handler lolos semua pemeriksaan keselamatan
  linter-meta; jika pola tidak aman ditemukan, linter memancarkan galat keras.
- `@unsafe` menandai handler yang secara sengaja memancarkan masukan tanpa
  escape; titik pemanggilan memancarkan peringatan.
- Handler tanpa anotasi yang terdeteksi memiliki pola tidak aman diberi
  peringatan dan ditandai `@unsafe` secara otomatis.

## Literal komposit dan adaptif-konteks {#composite-and-context-adaptive-literals}

Tata bahasa (`grammar/verum.ebnf` §1.5.4) juga mendefinisikan produksi sintaksis
untuk literal komposit (`ident#"..."`, `ident#(...)`, `ident#[...]`,
`ident#{...}`) dan literal adaptif-konteks telanjang (literal warna heksadesimal
`#RRGGBB` / `#RRGGBBAA`, `@ident`, `$ident`). Atribut pendaftaran kustom
seperti `@suffixed_literal` atau `@context_adaptive_literal` bukan merupakan
bagian dari registri atribut kompilator; gunakan literal berpenanda bawaan di
atas atau konstruktor bertipe biasa (`Duration.from_millis(500)`,
`Money.from_cents(...)`) untuk satuan domain.

## Lihat juga {#see-also}

- **[Literal berpenanda (halaman bahasa)](/id/docs/language/tagged-literals)** —
  panduan yang menghadap pengguna untuk sintaks literal Verum.
- **[Jenis makro](./macro-kinds)** — bagaimana handler literal cocok di
  antara keempat bentuk makro.
- **[API aliran token](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`,
  dan `CompileDiag`.
- **[Model kompilasi](./compilation-model)** — pendaftaran Lintasan 1 dan
  aturan sandbox.
- **[Diagnostik](./error-codes)** — kode galat meta dan anjuran linter.
