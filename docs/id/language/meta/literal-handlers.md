---
sidebar_position: 8
title: Handler Literal
description: "Literal berpenanda (sql#\"...\", rx#\"...\", json#\"...\", sh#\"...\"), pengurai LiteralRegistry, interpolasi berpenanda (${expr}), @tagged_literal, dan @interpolation_handler."
locale: "id"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/id/docs/language/meta/literal-handlers"
---

# Handler literal {#literal-handlers}

Arsitektur handler literal Verum memisahkan literal khusus-domain — kueri
SQL, ekspresi reguler, tanggal, URI, dokumen JSON, dan perintah shell — dari
string `Text` tak bertipe melalui tipe domain nominal dan pengurai
waktu-kompilasi di `LiteralRegistry`.

Tata bahasa (`grammar/verum.ebnf`) mendukung:

- **Literal berpenanda** — `tag#"content"` (string biasa dengan escape) dan
  `tag#"""content"""` (string multibaris mentah).
- **Literal berpenanda terinterpolasi** — `tag#"prefix ${expr} suffix"` dan
  `tag#"""... ${expr} ..."""`, menggabungkan penanda domain dengan interpolasi
  `${expr}`.
- **String format dan handler interpolasi aman** — bawaan `f"..."` / `fmt"..."`
  dan handler kustom yang dideklarasikan dengan
  `@interpolation_handler("name")`.

:::warning{title="Cakupan pipeline: MacroExpansionPhase vs CLI bawaan"}

Penguraian waktu-kompilasi penuh melalui `LiteralRegistry::parse_literal`
berjalan di `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
ketika memproses simpul `LiteralKind::Tagged`.

`CompilationPipeline` CLI bawaan (`verum check`, `verum run`, `verum build`)
saat ini **tidak** memanggil `LiteralRegistry::parse_literal`: pipeline
tersebut menjalankan pemeriksaan struktural dasar waktu-parsing pada `json#`
dan `sh#` (`verum_fast_parser`), menetapkan tipe penanda nominal di
`verum_types`, serta menurunkan `sh#` secara langsung ke
`core.shell.command.ShellCommand.new(...)` dengan escaping POSIX
(`Escaper.posix`), tanpa memvalidasi konten pada penanda lain. Lihat
**[Literal berpenanda](/id/docs/language/tagged-literals)** untuk tabel tipe
CLI bawaan dan perilaku penurunan yang lengkap.

:::

## Mulai cepat {#quick-start}

Gunakan literal format bawaan (`f"..."`) dan literal bilangan bulat bertipe
(`0xFF_u8`) yang diperiksa langsung oleh kompilator:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Mengapa handler literal {#why-literal-handlers}

```verum
// Text biasa — tanpa tipe domain:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Literal berpenanda — tipe domain nominal, dengan pengurai LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Ketika `MacroExpansionPhase` memanggil `LiteralRegistry::parse_literal`, galat
sintaks di dalam literal berpenanda yang didukung dilaporkan pada waktu
kompilasi dengan rentang sumber milik literal tersebut.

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
pemrosesan escape garis miring terbalik; `"` dan `""` yang disematkan bersifat
literal, dan deretan `N >= 3` tanda kutip berturut-turut menutup literal dengan
`N - 3` tanda kutip literal di akhir) sambil tetap mengizinkan interpolasi
`${expr}` dalam literal berpenanda terinterpolasi:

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

### Literal berpenanda bawaan di `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
mendaftarkan terlebih dahulu pengurai literal berpenanda bawaan ini untuk
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Penanda | Varian `ParsedLiteral` | Deskripsi |
|---------|----------------------|-----------|
| `d#`, `date#`, `datetime#` | `DateTime` (stempel waktu Unix) | Tanggal / tanggal-waktu ISO 8601 (mis. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanodetik) | Literal durasi (mis. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validator ekspresi reguler |
| `interval#` | `Interval` | Interval numerik dengan batas inklusif/eksklusif (mis. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriks titik-mengambang dalam urutan baris-utama (mis. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Pengurai URI / URL RFC 3986 |
| `email#` | `Email` | Pengurai alamat surel |
| `uuid#`, `guid#` | `Uuid` | Pengurai UUID ternormalisasi |
| `json#` | `Json` | Pengurai JSON (juga diperiksa secara struktural pada waktu parsing di CLI bawaan) |
| `xml#` | `Xml` | Pengurai dokumen XML |
| `yaml#`, `yml#` | `Yaml` | Pengurai dokumen YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Pengurai SQL dengan penanda dialek, slot parameter `${expr}`, dan sidik jari pernyataan 64-bit |

Dua penanda tambahan ditangani di luar `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: tidak didaftarkan terlebih dahulu dalam tabel handler `LiteralRegistry` (meskipun memiliki cabang `ParsedLiteral::ShellCmd`); di codegen VBC (`verum_vbc`), penanda ini diturunkan langsung ke `core.shell.command.ShellCommand.new(...)` dengan `${expr}` di-escape otomatis melalui `core.shell.escape.Escaper.posix` (`$unsafe{...}` melewati escaping).
- **`contract#"..."`**: dikenali dalam tata bahasa untuk anotasi kontrak verifikasi formal.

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

:::note{title="Penyaluran saat ini untuk handler @tagged_literal bawaan dan kustom"}

Di dalam `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`),
penanda bawaan yang tercantum di atas menjalankan pengurai waktu-kompilasinya
di `LiteralRegistry` untuk simpul `LiteralKind::Tagged`, sementara handler
`@tagged_literal("tag")` yang didefinisikan pengguna divalidasi dan didaftarkan
selama Lintasan 1 dan saat ini menghasilkan `ParsedLiteral::Custom` alih-alih
mengeksekusi tubuh Verum pengguna secara sebaris.

Di dalam `CompilationPipeline` CLI bawaan (`verum check`, `verum run`,
`verum build`), `LiteralRegistry::parse_literal` tidak dipanggil: literal
berpenanda menerima tipe nominal di `verum_types`, pemeriksaan struktural dasar
waktu-parsing berjalan untuk `json#` dan `sh#`, dan `sh#` diturunkan langsung
ke `ShellCommand.new(...)`. Lihat
**[Literal berpenanda](/id/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Dalam kode yang dapat dieksekusi pada pipeline CLI bawaan,
`sh#"ls -la ${dir}"` diturunkan secara langsung ke `ShellCommand.new(...)`
dengan escaping POSIX otomatis pada `${expr}` di kedua Tingkat 0 dan AOT
Tingkat 1; penguraian slot parameter `sql#"SELECT * FROM users WHERE id = ${id}"`
berjalan di `LiteralRegistry` di bawah `MacroExpansionPhase` (di luar
`MacroExpansionPhase`, gunakan API kueri berparameter di `core.database` saat
mengeksekusi kueri pada waktu jalan).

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
