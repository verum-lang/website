---
sidebar_position: 1
title: Tata Bahasa (EBNF)
description: Tata bahasa leksikal dan sintaktis lengkap Verum — spesifikasi otoritatif.
locale: "id"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/id/docs/reference/grammar-ebnf"
---

# Tata Bahasa — EBNF {#grammar-ebnf}

Tata bahasa formal (`grammar/verum.ebnf`) mendefinisikan sintaksis permukaan
lengkap dari Verum; setiap pengurai (parser), integrasi IDE, dan perkakas bukti
dalam proyek ini mematuhinya.

:::info{title="Spesifikasi otoritatif"}
Versi 3.0 — Spesifikasi Tata Bahasa Formal.
Semua pengurai, perkakas IDE, dan perkakas bukti mematuhi `grammar/verum.ebnf`.
:::

## Mulai cepat {#quick-start}

Lihat produksi EBNF inti Verum (tipe jumlah `type ... is`, ekspresi `match`,
literal format `f"..."`, dan `fn main()`) bekerja bersama dalam satu berkas:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## Konvensi pembacaan {#reading-conventions}

Tata bahasa ini menggunakan **EBNF bergaya ISO** dengan simbol-meta berikut:

| Notasi | Arti |
|---|---|
| `=` | definisi aturan |
| `,` | konkatenasi |
| `\|` | alternasi |
| `[...]` | opsional (nol atau satu) |
| `{...}` | pengulangan (nol atau lebih) |
| `(...)` | pengelompokan |
| `'literal'` atau `"literal"` | simbol terminal |
| `..` | rentang karakter (mis., `'a'..'z'`) |
| `(* ... *)` | komentar dalam sumber |
| `epsilon` | produksi kosong |

Nama aturan ditulis dalam **`snake_case`**. Terminal diapit tanda kutip.

## Prinsip desain yang tertuang dalam tata bahasa {#design-principles-encoded-in-the-grammar}

Setiap produksi mencerminkan keputusan bahasa yang disengaja. Enam di antaranya
mendasari seluruh tata bahasa:

1. **Kosakata tercadang inti yang minimal** — `let`, `fn`, dan `is` adalah 3 kata
   kunci tercadang inti, dengan 51 token tambahan yang ditolak pada posisi
   pengikatan variabel (total 54 pengenal yang tidak dapat diikat); semua kata
   kunci lainnya bersifat kontekstual. Lihat [Kata Kunci](/id/docs/reference/keywords).
2. **Definisi tipe terpadu** — `type T is …` mencakup rekaman, varian,
   protokol, tipe sigma, tipe induktif/koinduktif, alias, dan eksistensial.
3. **Sistem konteks eksplisit** — `using [...]` mendeklarasikan konteks runtime
   yang menjadi ketergantungan sebuah fungsi.
4. **Referensi tiga tingkat** — `&T`, `&checked T`, `&unsafe T`.
5. **Tanpa makro berakhiran `!`** — setiap konstruksi waktu kompilasi
   menggunakan `@`.
6. **Operator `is` menggantikan makro uji pola** — pola bersifat kelas satu
   dalam ekspresi (`value is Some(x)`).

---

## Lapisan 1 — Tata Bahasa Leksikal {#layer-1-lexical-grammar}

### 1.1 Spasi putih dan komentar {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Komentar blok **bersarang** hingga kedalaman sembarang (`/* outer /* inner */ still outer */`),
dilacak secara iteratif dengan ruang tumpukan `O(1)` oleh pemindai asli murni Rust
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Komentar dokumentasi merupakan gula sintaksis permukaan (`///` → `@doc("…")`).

### 1.2 Pengenal {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` dan `digit` menerima Unicode (`unicode_letter`, `unicode_digit`)
selain ASCII — sumber Verum sepenuhnya mendukung Unicode. Nama parameter tipe
secara konvensi ditulis dalam UpperCamelCase.

### 1.3 Kata kunci {#1-3-keywords}

#### Tercadang inti (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Ketiga token inti ini dicadangkan di mana saja dan tidak pernah dapat digunakan
sebagai pengenal.

#### Kelompok kata kunci tata bahasa dan `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Lexer tokens reserved in binding position that do not belong to the groups above *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

Pada posisi pengikatan variabel (`let <name> = ...`, parameter fungsi, dan
ikatan pola), **54 pengenal tidak dapat diikat**:

- **3 kata kunci tercadang inti**: `let`, `fn`, `is`.
- **45 kata kunci tambahan yang ditolak dengan `error<E071>`** di
  `crates/verum_fast_parser/src/pattern.rs` (total 48 kata kunci `E071`,
  termasuk kata alur kontrol, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 token pola, literal, atau penerima khusus**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Lihat [Kata Kunci](/id/docs/reference/keywords) untuk klasifikasi 3 tingkat yang
lengkap atas semua kata kunci tercadang, tidak dapat diikat, dan kontekstual.

`default` bukanlah kata kunci leksikal — ia diurai sebagai pengenal biasa dan
diperiksa secara kontekstual di dalam `impl_item` sehingga `fn default()` dan
`T.default()` terurai dengan bersih. `cog` adalah kata kunci modul akar kanonik;
`crate_alias = 'crate'` dilekskan menjadi token yang sama demi kompatibilitas.

### 1.4 Literal {#1-4-literals}

#### 1.4.1 Numerik {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Garis bawah diizinkan di mana saja di dalam digit (`1_000_000`); tidak ada garis
bawah yang diperlukan sebelum akhiran desimal, oktal, atau biner (`42i32`).
Literal heksadesimal menggunakan garis bawah sebelum akhiran (`0xFF_u8`) untuk
menghindari ambiguitas dengan digit heksadesimal. Pemindai leksikal juga mendukung
float ilmiah tanpa titik desimal (`1e10`) dan float heksadesimal IEEE 754
(`0x1.8p10`).

#### 1.4.2 Teks, byte, dan karakter {#1-4-2-text-bytes-and-characters}

Verum memiliki **dua bentuk literal teks** (sengaja dibuat minimal):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Tanda kutip rangkap tiga (`"""..."""`) **selalu bersifat mentah (raw) dan
mendukung multibaris**. Untuk menyematkan `"""` secara literal, gandakan tanda
kutipnya (`"""" ... """"`). String mentah bergaya Rust `r#"…"#` bukan merupakan
bagian dari sintaksis kanonik. Literal byte tunggal (`b'x'`, `b'\n'`, `b'\x41'`)
menghasilkan `Byte` (`UInt8`) dan valid baik dalam ekspresi maupun pola.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 String format (interpolasi) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Ekspresi sembarang dapat diinterpolasi: `f"x = {x}, y = {y + 1:.3}"`.
Bentuk tanda kutip rangkap tiga `f"""..."""` menggabungkan teks mentah multibaris
dengan interpolasi `{...}`.

#### 1.4.4 Literal bertag {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Tag format menetapkan tipe semantik nominal khusus berdasarkan kategori:

| Kategori | Tag |
|---|---|
| Pertukaran data | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Bahasa kueri | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Pencocokan pola | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Pengenal | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporal | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Jaringan | `ip`, `cidr`, `mac`, `host` |
| Pemversian / pengkodean | `ver`, `semver`, `b64`, `hex`, `pct` |
| Terstruktur | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Kode / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Ilmiah | `chem`, `music`, `geo` |
| Kustom | `identifier` mana pun |

Selama pemeriksaan tipe, tag seperti `json#"…"`, `sql#"""…"""`, `rx#"…"`,
dan `url#"…"` menerima tipe semantik yang sesuai (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) alih-alih `Text`. Validasi konten waktu kompilasi
melalui `LiteralRegistry` berjalan di `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
sedangkan alur bawaan CLI
`verum check` / `verum run` saat ini menetapkan tipe nominal
tanpa memvalidasi konten literal; lihat
[Literal Bertag](/id/docs/language/tagged-literals).

#### 1.4.5 Literal komposit & adaptif-konteks {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Boolean {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operator {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` dan `<->` adalah perangkai spesifikasi yang diterima dalam `requires`,
`ensures`, dan proposisi pembuktian. Dalam ekspresi runtime biasa, tuliskan
`!a || b` untuk implikasi.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Untuk presedensi lengkap, lihat [Operator](/id/docs/reference/operators).

### 1.6 Tanda baca {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Lapisan 2 — Tata Bahasa Sintaktis {#layer-2-syntactic-grammar}

### 2.1 Program dan item {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Sebuah **layer** adalah kelompok ikatan `provide` yang diberi nama, dan
layer-layer berkomposisi dengan `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Bentuk komposisi mengambil layer dari kiri ke kanan; urutan inisialisasi
diturunkan dari dependensi antar-konteks yang disediakan, sehingga urutan
penulisan bukanlah urutan eksekusi.

### 2.2 Visibilitas dan atribut {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` memilih **strategi semantik** alih-alih solver tertentu — kompiler
memilih adaptor atau portofolio sesuai router.
Lihat [perutean SMT](/id/docs/verification/smt-routing).

Ketiga belas strategi kanonik dalam `verify_strategy` disusun pada tangga
ordinal-ν yang monoton ketat (lihat
[Verifikasi bertahap](/id/docs/verification/gradual-verification) untuk
tangga lengkapnya). Bentuk daftar merangkai urutan cadangan:
`@verify([proof, static, runtime])` menjalankan `proof` terlebih dahulu; jika
gagal beralih ke `static`, lalu `runtime`. Rangkaian ditulis dari yang paling
dipercaya hingga yang paling kurang dipercaya; kernel menolak rangkaian yang
melanggar monotonisitas seperti `@verify([runtime, proof])`.

#### Klasifikasi atribut {#attribute-classification}

Atribut Verum terbagi menjadi dua kelas arsitektural:

**1. Atribut bertipe internal-kompiler** — dikenali berdasarkan nama dalam
pengurai; bentuk semantiknya berada di `verum_ast::attr::typed::*` karena
lintasan kompiler (TCB, pipeline, audit walker, dan driver CLI) melakukan
pengiriman berdasarkan atribut tersebut pada waktu kompilasi:

| Atribut | Peran | Lokasi pengiriman |
|---|---|---|
| `@verify(strategy)` | Pemilihan tangga verifikasi | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Aksioma kerangka kerja batas-tepercaya | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Jembatan translasi lintas-kerangka | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Ekstraksi program, saksi, dan kontrak | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Anotasi pemberlakuan aktik | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Penanda aksesibilitas Diakrisis | audit walker |
| `@quantity(0 \| 1 \| omega)` | Multiplisitas tipe kuantitatif | pemeriksa tipe |
| `@derive(Protocol, ...)` | Derivasi protokol | makro derive |
| `@cfg(...)` | Kompilasi kondisional (mencakup satu item, atau `@cfg(...) { ... }`) | lintasan kompilasi kondisional |
| `@inline` / `@cold` / `@repr(C)` / dll. | Petunjuk pembuatan kode & tata letak | pembuatan kode |
| `@arch_module(...)` | Bentuk modul arsitektural [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` dan fase kompiler ATS-V |

**2. Atribut penasihat sistem-meta** — diurai melalui bentuk generik
`identifier(args)`; validasi semantik berada di `core/meta/diakrisis_attrs.vr`
(dan modul-meta lainnya). Tidak diperlukan ekstensi pengurai, dan pengguna
dapat mendefinisikan pengklasifikasi serupa di modul-meta mereka sendiri:

| Atribut | Peran | Meta-fn |
|---|---|---|
| `@effect(kind)` | Penanda kategori komputasional aktik | `parse_effect_attr` |
| `@infinity_category(level)` | Penanda tingkat kategori-tinggi | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Anotasi sistem swa-pelihara | `parse_autopoietic` |
| `@ludic_design` | Klasifikasi desain Ludics | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Batas normalisasi eliminasi-potongan | `parse_cut_elimination` |

**Prinsip arsitektural:** *atribut bertipe dicadangkan untuk pengiriman
internal-kompiler di mana kinerja atau batasan TCB menjadi pertimbangan*.
Penanda penasihat yang tidak berpartisipasi dalam pengiriman internal-kompiler
berada di sistem-meta — tanpa pembengkakan tata bahasa, dapat diperluas
pengguna, dan satu sumber kebenaran dalam sumber `.vr`.

#### ATS-V `@arch_module(...)` — Sistem Tipe Arsitektural {#ats-v-archmodule-architectural-type-system}

Atribut bertipe `@arch_module(...)` menerima **argumen bernama** yang diurai
melalui bentuk generik `attribute_args = named_arg_list` (tanpa produksi tata
bahasa baru). Setiap bidang menggunakan ulang sintaksis kanonik Verum:
konstruktor varian untuk bidang bertipe enum, literal daftar untuk koleksi,
dan jalur pengenal untuk referensi.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Constructive
    cve_closure_V_strategy = certified,          // V — @verify ladder
    cve_closure_E = AuthenticationServer,        // E — Executable entry point
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Fase ATS-V mengurai argumen bernama `@arch_module(...)` menjadi rekaman
`Shape` kanonik, menjalankan pemeriksaan anti-pola arsitektural di seluruh
katalog, dan memancarkan diagnostik terstruktur yang dirancang baik untuk
konsumen mesin maupun manusia.

Lihat [Arsitektur-sebagai-Tipe](../architecture-types/index.md) untuk permukaan
sistem tipe arsitektural lengkap dan
[katalog anti-pola](../architecture-types/anti-patterns/overview.md) untuk
referensi pola.

### 2.3 Modul dan impor {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` adalah ejaan modul akar kanonik (`cog.math.Vector`, `public(cog)`);
`crate` dilekskan menjadi token yang sama demi kompatibilitas. Sebuah `mount`
dengan visibilitas `public` mengekspor ulang item yang dipasang sebagai bagian
dari permukaan publik modul penutupnya.

### 2.4 Definisi tipe — sintaksis `is` terpadu {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Tipe **induktif** diberikan oleh konstruktornya dan berdasar baik (well-founded)
— setiap nilai berhingga, sehingga rekursi struktural di atasnya selalu berhenti:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Tipe **koinduktif** diberikan oleh destruktornya — pengamatan yang dapat
dilakukan terhadapnya — dan nilainya dapat tak terhingga. Inilah yang dihasilkan
fungsi `cofix`, dinilai berdasarkan produktivitas alih-alih penghentian:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` adalah ejaan yang diterima untuk gagasan yang sama dalam bentuk
rekaman, di mana setiap bidang adalah pengamatan. Bagi pemindai leksikal, kata
ini adalah pengenal biasa, bukan kata kunci:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Rekaman, varian, dan tipe induktif tinggi {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record types in type position accept an optional trailing row extension
   for row polymorphism. A closed record omits `| r`; an extensible record
   captures additional fields in the row variable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Tipe induktif tinggi (HIT) mendeklarasikan konstruktor jalur baik dengan titik
akhir rentang (`= a..b`, menyarangkan rentang dalam tanda kurung untuk sel yang
lebih tinggi) maupun dengan anotasi tipe jalur seperti yang digunakan di
`core/math/hott.vr`:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Nama varian berada di ruang namanya sendiri (`Type.Variant`), sehingga kata
kontekstual dan nama konstruktor tidak bertabrakan dengan variabel lokal.

#### Tipe sigma (pasangan dependen) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protokol {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Penyempurnaan {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 Fungsi {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Runtime-function contracts: a sequence of clauses after the signature,
   independent of the return type. `@ghost` marks proof-only erased clauses. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**Urutan pengubah** bersifat tetap dan ditegakkan oleh tata bahasa: `pure → meta(N) → async → cofix → unsafe`.

| Pengubah | Semantik |
|---|---|
| `pure` | Properti komputasional murni yang diverifikasi kompiler (tanpa I/O atau mutasi eksternal) |
| `meta`, `meta(N)` | Eksekusi waktu kompilasi; bertahap pada tingkat `N` |
| `async` | Konteks fungsi asinkron yang mengizinkan `.await` di dalam badannya (pemanggilan dieksekusi secara eager dan mengembalikan tipe hasil yang dideklarasikan; gunakan `spawn` atau nilai `Future<Output = T>` eksplisit untuk eksekusi tertunda) |
| `cofix` | Titik tetap koinduktif; badan harus berupa `copattern_body` |
| `unsafe` | Mengizinkan operasi tidak aman yang memerlukan bukti keselamatan manual |

#### Parameter {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Fungsi sinkron yang aman dapat menerapkan `@noescape` pada referensi terkelola
bernama atau penerima terkelola. Peminjaman berakhir pada batas pemanggilan.
Timpaan protokol mewarisi persyaratan tersebut pada penerima atau argumen yang
bersesuaian.

### 2.6 Generik {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* context polymorphism *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Fitur tingkat tipe {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Tipe {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Referensi (tiga tingkat), pointer mentah, dan masa hidup {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Referensi CBGR terkelola Tingkat 0 (`ThinRef` 16 byte atau `FatRef` 32 byte).
- `&checked T` / `&checked mut T` — Referensi terverifikasi pelolosan (escape-verified) Tingkat 1 (pemeriksaan runtime 0 ns).
- `&unsafe T` / `&unsafe mut T` — Referensi tidak diperiksa Tingkat 2 (0 ns, bukti keselamatan manual).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — pointer mentah dan MMIO untuk FFI serta kode sistem bare-metal.
- `lifetime` (`'a`, `'static`) — dilekskan dan diurai demi kompatibilitas serta diagnostik, lalu **dibuang oleh CBGR**; anotasi masa hidup tidak memberlakukan kendala pemeriksaan tipe karena keselamatan memori ditegakkan melalui generasi CBGR.

#### Tipe fungsi {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: function type quantifies its own type parameters *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Parameter bernama dalam `callable_input` berlaku atas tipe parameter
berikutnya dan tipe kembalian, sehingga mendukung tanda tangan fungsi dependen.

#### Tipe protokol statis dan dinamis {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` adalah tipe protokol statis kanonik (dimonomorfisasi pada waktu
kompilasi, selaras dengan `implement P for T` di tingkat item); `impl P`
diterima sebagai pengenal kontekstual pada posisi yang sama. `dyn P` memilih
pengiriman dinamis.

#### Tipe fungsi dependen (Π) {#dependent-function-types-π}

Tidak ada produksi `Pi`, karena tidak ada sintaksis permukaan `Pi`. `Π` adalah
nama kernel untuk tipe fungsi dependen; program menuliskan fungsi dependen itu
sendiri dan membiarkannya dielaborasi:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Kedua bentuk dielaborasi menjadi simpul `Ty::Pi` yang sama.
`type X is Pi (n: Int) . T;` adalah galat penguraian — pengurai berhenti pada
`.`. Lihat [tipe dependen](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hierarki semesta {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` adalah hierarki predikatif.
- `Prop : Type(1)` mengklasifikasikan proposisi; pemeriksaan semesta saja tidak menetapkan penghapusan bukti.
- `max(u, v)` mempertahankan kedua operan tingkat. `imax` tidak didukung.
- Polimorfisme tingkat menggunakan `universe u` atau `u: Level` dalam generik.

Lihat [language/universes.md](../language/universes.md).

#### Literal tensor dan tensor pustaka standar {#tensor-literals-and-standard-library-tensors}

Literal tensor CPU berukuran tetap menggunakan produksi ekspresi
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), di mana
ekstensi konkret disimpulkan dan diperiksa bentuknya di seluruh pengikatan
`let` dan operasi per elemen. Tensor berbentuk dinamis di dalam pustaka
standar menggunakan `core.math.tensor.Tensor<T>` (alias dari `DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Lihat [language/tensor-types.md](../language/tensor-types.md).

#### Linearitas pada definisi tipe {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Melekat pada `type_def` (lihat §2.4). `linear T` harus dikonsumsi tepat satu
kali; `affine T` paling banyak satu kali. Tipe tanpa kualifikasi bersifat tidak
terbatas. Aturan penularan merambatkan linearitas ke atas melalui bidang dan
varian; lihat [language/linearity.md](../language/linearity.md).

#### Kubikal / dependen {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalises Path<A>(a, b) to arbitrary dependent
                        type constructors indexed by runtime values:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Tipe berbatas-kapabilitas {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Aturan subtipe: `T with [A, B, C] <: T with [A, B]` ketika kapabilitas merupakan
superset.

### 2.8 Protokol dan implementasi {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementation block — supports specialization, default items, and axiom proofs *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inherent impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Discharges a named axiom declared in the implemented protocol *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Associated type binding inside `implement` / `protocol` blocks.
   Top-level type definitions always use `is`; only associated-type
   bindings use `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Konteks {#2-9-contexts}

#### Definisi konteks {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Protokol konteks jenis ganda {#dual-kind-context-protocols}

```ebnf
(* Primary form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (full symmetry with type defs) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Protokol konteks dapat digunakan **baik** sebagai batasan tipe (`T: Logger`,
0 ns) maupun sebagai konteks yang dapat diinjeksi (`using [Logger]`, 5–30 ns).

#### Klausa konteks (sistem `using [...]` — 5 bentuk) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // transformed
        Logger as primary,                      // aliased
        Analytics if cfg.analytics_enabled,     // conditional
        !Random,                                // negative — forbid Random
    ]
{ ... }
```

#### Kelompok konteks & `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // layer expansion
provide Database = db;                              // statement-scoped binding
provide Database = db in { fetch_user(id) };        // explicit block scope
provide Db = prod_db, Logger = stderr_log { run() } // multi-provide block
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* A foreign declaration may end in `...`, mirroring variadic C prototypes
   such as `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Boundary contracts *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Setiap batas FFI membawa **kontrak bertipe** — prakondisi, paskakondisi,
anotasi efek memori, keselamatan utas (thread-safety), protokol galat, dan
perpindahan kepemilikan. Lihat [FFI](/id/docs/language/ffi).

### 2.11 Ekspresi {#2-11-expressions}

Tangga presedensi, dari atas ke bawah (pengikatan paling longgar → paling ketat):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* right-assoc *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* tuple index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` is NOT postfix: a prefix operator binds tighter than it, so
   `-a as Int` parses as `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) didesugarisasikan menjadi `x.method(args)`.

:::warning{title="Tidak ada perbandingan berantai"}
`a < b < c` diurai sebagai `(a < b) < c` (asosiatif-kiri) — sebuah galat tipe.
Gunakan `a < b && b < c`. Tata bahasa ini sengaja menolak rantai bergaya
Python demi prediktabilitas.
:::

#### Penugasan destrukturisasi {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Ekspresi primer {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` membuat `Log.note(...)` dapat dipanggil berdasarkan nama;
`inject Log` merujuk instans konteks yang disediakan sebagai sebuah nilai,
untuk diteruskan atau disimpan.

#### Alur kontrol {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let chains *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Closure {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asinkron / konkurensi terstruktur {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Literal stream & komprehensi {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Kuotasi / metapemrograman bertahap {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* one $ per stage level escaped *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` menyambungkan (splice) ke dalam kuotasi penutup langsung (tahap `N - 1`);
`$$var` ke induknya (`N - 2`); `$$$var` ke `N - 3`; dan seterusnya.

#### Kuantifier (spesifikasi & pembuktian) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Tiga bentuk didukung: berbasis tipe (`x: Int`), berbasis koleksi
(`x in items`), dan gabungan (`x: Int in 0..100 where x > 0`).

#### `typeof` dan uji pola {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* runtime type info *)

(* `is` is an alternative of comparison_expr (§2.11): it binds at comparison
   precedence and takes a pattern on its right. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Pola {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Pola aktif (bergaya F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, no params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partial, no params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* with params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Pola total mengembalikan `Bool`; pola parsial mengembalikan `Maybe<T>` untuk
ekstraksi.

### 2.13 Pernyataan {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Konstanta dan statik {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metapemrograman {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Macro invocation — @ prefix only *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Built-in compile-time functions *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Prioritas penguraian awalan `@` (diselesaikan oleh pengurai):
1. `@name item …` → `attribute_item`
2. `@builtin` (di mana `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` polos → `at_literal`

Lihat [Fungsi Meta](/id/docs/reference/meta-functions) untuk registri lengkap
fungsi `@name(...)` waktu kompilasi.

### 2.16 Properti tipe (introspeksi waktu kompilasi) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Properti tipe merupakan permukaan kanonik untuk tata letak dan identitas yang
dideklarasikan.

### 2.17 Fungsi bawaan (tanpa akhiran `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Ini adalah **fungsi**, bukan makro. Tuliskan `print(f"x = {x}")` menggunakan
sintaksis pemanggilan fungsi biasa tanpa makro berakhiran `!`.
Lihat [Fungsi Bawaan](/id/docs/reference/builtins).

### 2.18 Pembuktian formal dan verifikasi {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Proof tails may be brace-delimited, bare `proof ...`, or bodyless `;`.
   Both braces are required on a braced proof body (missing `}` is E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axioms may appear at module scope or inside protocol bodies, where they
   become proof obligations discharged via `proof_clause` at each `implement`
   site (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* In a structured step, an ungrouped semicolon ends the justification;
   use commas or a parenthesized/braced tactic sequence for intermediate steps. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Tactic expressions and combinators — see Verification → Tactic DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Calculational proof chains *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Contoh teorema dengan rantai pembuktian kalkulasional:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Lapisan 3 — Pemulihan Galat {#layer-3-error-recovery}

Strategi pemulihan pengurai dikodekan dalam tata bahasa agar perkakas berperilaku
konsisten di seluruh implementasi.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Titik pemulihan: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Pengurai melompati token hingga mencapai salah satu di antaranya lalu
melanjutkan, memancarkan satu diagnostik per pemulihan tanpa galat beruntun.

---

## Referensi silang {#cross-references}

| Jika Anda ingin membaca tentang… | Lihat |
|---|---|
| Pengenalan ramah atas produksi ini | [Bahasa → Sintaksis](/id/docs/language/syntax) |
| Permukaan sistem tipe | [Bahasa → Tipe](/id/docs/language/types), [Tipe penyempurnaan](/id/docs/language/refinement-types), [Tipe dependen](/id/docs/language/dependent-types) |
| Pola secara mendalam | [Bahasa → Pola](/id/docs/language/patterns) |
| Fungsi, kontrak | [Bahasa → Fungsi](/id/docs/language/functions) |
| Referensi, CBGR | [Bahasa → Referensi](/id/docs/language/references), [CBGR](/id/docs/language/cbgr) |
| Semantik sistem konteks | [Bahasa → Sistem konteks](/id/docs/language/context-system) |
| Asinkron / nursery / select | [Bahasa → Asinkron](/id/docs/language/async-concurrency) |
| Sistem makro / kuotasi | [Bahasa → Metapemrograman](/id/docs/language/meta/overview) |
| Kontrak batas FFI | [Bahasa → FFI](/id/docs/language/ffi) |
| Semantik DSL pembuktian | [Verifikasi → Pembuktian](/id/docs/verification/proofs) |
| Tabel presedensi operator | [Referensi → Operator](/id/docs/reference/operators) |
| Indeks kata kunci lengkap | [Referensi → Kata Kunci](/id/docs/reference/keywords) |
| Semantik atribut | [Referensi → Registri atribut](/id/docs/reference/attribute-registry) |

## Perkakas {#tooling}

Periksa berkas sumber `.vr` apa pun terhadap pengurai dan pemeriksa tipe aktif
menggunakan `verum check`:

```bash
verum check path/to/file.vr
```

Galat sintaksis melaporkan rentang token persis dan konstruksi tata bahasa yang
diharapkan. Untuk memeriksa langsung sumber tata bahasa lengkap yang dapat
dibaca mesin, buka `grammar/verum.ebnf` di repositori kompiler.
