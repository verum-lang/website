---
sidebar_position: 3
title: Empat Jenis Makro
description: "Makro derive, atribut, mirip-fungsi, dan deklaratif di Verum — sintaks, masukan, fragmen tata bahasa, dan dukungan kompilator."
locale: "id"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/id/docs/language/meta/macro-kinds"
---

# Empat jenis makro {#the-four-macro-kinds}

Verum menggunakan antarmuka berawalan `@` yang seragam di seluruh empat bentuk
makro waktu-kompilasi. Tidak ada akhiran makro `!` di mana pun dalam bahasa
ini; setiap handler waktu-kompilasi dideklarasikan menggunakan `meta`.

| Jenis | Sintaks | Pendaftaran / deklarasi | Keluaran tipikal |
|-------|---------|-------------------------|------------------|
| **Derive** | `@derive(Protocol)` pada tipe | Bawaan atau `@derive_macro("Name")` pada `meta fn` | Satu atau lebih blok `implement` |
| **Atribut** | `@name(args)` pada item | Atribut deklarasi atau handler `meta fn` | Item yang dianotasi / ditransformasi |
| **Mirip-fungsi** | `@name(...)`, `@name[...]`, `@name{...}` | Fungsi-meta kompilator atau `meta fn` | Ekspresi, pernyataan, atau item |
| **Deklaratif** | `@name(...)` | `meta name(params) { pattern => expr }` | Ekspresi yang ditulis ulang berdasarkan pola |

## Mulai cepat {#quick-start}

Gabungkan makro atribut deklaratif `@derive(...)` dengan fungsi-meta
ekspresi bawaan (`@file()`) dalam sebuah modul yang dapat dijalankan:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Didukung ujung-ke-ujung vs didiagnosis saat ini {#macro-support-matrix}

| Bentuk | Status kompilator saat ini | Catatan |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` bawaan | Ujung-ke-ujung pada sumber biasa & build proyek | `Ord` dan `Default` juga diekspansi dalam build proyek |
| `@derive_macro("Name")` kustom yang dipanggil melalui `@derive(...)` | Terdaftar di `MetaRegistryPhase`; jalur sumber biasa memberi peringatan `W0507` | Gunakan blok `implement` eksplisit bila kompilasi sumber portabel diperlukan |
| Atribut deklarasi bawaan (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Ujung-ke-ujung di seluruh pengurai, validasi, pemeriksaan tipe, dan codegen | Diperiksa terhadap registri atribut kompilator |
| Fungsi-meta ekspresi bawaan (`@cfg(...)`, `@file()`, `@line()`, …) | Ujung-ke-ujung untuk entri daftar yang sudah diimplementasikan | Entri yang belum diimplementasikan di registri fungsi-meta ditolak dengan rapi di situs pemanggilan |
| Makro `meta` atribut / mirip-fungsi / deklaratif kustom | Diurai dan disiapkan (*staged*) di evaluator meta | Periksa [Ikhtisar metaprogramming](./overview) untuk matriks konteks waktu kompilasi saat ini |

## Makro derive {#derive-macros}

Derive bawaan memeriksa deklarasi tipe dan memancarkan blok `implement` biasa
yang diperiksa tipenya:

- **Jalur sumber biasa:** `Clone` (termasuk `@clone(copy)` pada bidang `Copy`),
  `PartialEq`, `Eq`, `Hash`, `TypedRow`, dan `MysqlTypedRow`.
- **Build proyek:** tambahan `Ord` (dengan `PartialOrd` disediakan oleh
  implementasi selimut pustaka standar) dan `Default` untuk rekaman yang tidak
  kosong.

Lihat [Implementasi protokol turunan](./derives) untuk aturan lengkap.

Pada Lintasan 1 (`MetaRegistryPhase`), handler derive kustom didaftarkan dengan
`@derive_macro("Name")` pada sebuah `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Pada jalur kompilasi sumber biasa, meminta derive yang tidak didukung atau
didefinisikan pengguna di dalam `@derive(...)` memancarkan peringatan `W0507`.

## Makro atribut {#attribute-macros}

Atribut menempel pada deklarasi (`type`, `fn`, `implement`, `module`, `field`,
`variant`) dan bertumpuk dari atas ke bawah. Atribut bawaan (`@verify`,
`@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, dll.) divalidasi oleh
`attr_validation.rs` dan disalurkan oleh lintasan kompilator.

Sebuah `meta fn` yang beroperasi pada aliran token suatu item menerima token
melalui `AstAccess` dan memancarkan sintaks yang ditransformasi melalui
`quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Penumpukan dan komposisi {#stacking-and-composition}

Beberapa atribut deklarasi bertumpuk dalam urutan yang dideklarasikan:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Kompatibilitas target (`W0401`, dan galat keras untuk `@repr` pada fungsi),
pasangan yang saling bertentangan (`W0402`), dan duplikat yang tidak dapat
diulang (`W0403`) diperiksa di seluruh tumpukan atribut lengkap.

## Makro mirip-fungsi {#function-like-macros}

Pemanggilan mirip-fungsi menggunakan awalan `@` dengan tanda kurung biasa,
kurung siku, atau kurung kurawal (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

Pada posisi ekspresi, kompilator memvalidasi setiap pemanggilan `@name(...)`
terhadap `verum_ast::meta_fn::REGISTRY`:

- Fungsi-meta posisi-ekspresi bawaan (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, dll.) tercantum di
  [Referensi → Fungsi Meta](/id/docs/reference/meta-functions).
- `@name(...)` yang tidak dikenal menggagalkan kompilasi dengan **`E0410`**
  (galat keras, tidak pernah diberi tipe `Unit` secara diam-diam).
- Memanggil makro `meta` yang dideklarasikan pengguna pada posisi ekspresi
  gagal dengan **`E0441`** (menyebutkan nama makro); ekspansi makro
  tingkat-ekspresi belum diimplementasikan.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Sintaks pemanggilan (selalu awalan @, tidak pernah !):
let rows = @sql_query("SELECT id, name FROM users");
```

Catatan tentang pembatas: dalam pengurai, `@name{ ... }` yang dibatasi kurung
kurawal pada posisi ekspresi menguraikan bagian dalamnya sebagai ekspresi
Verum alih-alih sintaks asing sembarang (berbeda dengan `quote { ... }`, yang
menerima pohon token seimbang). Untuk bahasa domain tertanam seperti SQL,
JSON, atau perintah shell, lebih utamakan
[literal berpenanda](./literal-handlers) (`sql#"..."`, `json#"..."`, `sh#"..."`).

## Makro deklaratif (aturan `meta`) {#declarative-macros-meta-rules}

Bentuk makro deklaratif Verum menggunakan kata kunci `meta` (tidak ada kata
kunci `macro` yang terpisah). Tata bahasa otoritatifnya
(`grammar/verum.ebnf` `meta_def`, diimplementasikan di
`crates/verum_fast_parser/src/decl.rs::parse_meta`) adalah:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Bentuk dan penggunaan {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Dipanggil dengan awalan @:
let origin = @vec3(0.0, 0.0, 0.0);
```

Dan aturan pencatatan log menggunakan `print(...)` bawaan Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Dipanggil sebagai:
@log_value("count", count);
```

:::note{title="Status ekspansi untuk aturan meta"}

Pengurai menerima deklarasi `meta name(params) { pattern => expr }` dan
menekan peringatan nama tak dikenal (`E0410`) untuk pemanggilan yang cocok
dengan deklarasi `meta` dalam modul yang sama. Pada waktu pemeriksaan tipe,
memanggil makro `meta` yang dideklarasikan pengguna melaporkan **`E0441`**
(ekspansi makro tingkat-ekspresi belum diimplementasikan); gunakan `fn` biasa
bila evaluasi diperlukan.

:::

### Penentu `meta_fragment` yang didukung {#supported-metafragment-specifiers}

`grammar/verum.ebnf` mendefinisikan sembilan penentu fragmen pada parameter
`meta` (catatan: `parse_meta_fragment` saat ini hanya mencocokkan
`TokenKind::Ident`, sehingga `type` dan `pattern` — yang dipancarkan oleh lexer
sebagai token kata kunci — saat ini ditolak oleh pengurai sementara ketujuh
penentu lainnya diurai dengan bersih):

| Penentu | Cocok dengan | Status pengurai |
|---------|--------------|-----------------|
| `expr` | Sebuah ekspresi | Diterima |
| `stmt` | Sebuah pernyataan | Diterima |
| `type` | Sebuah ekspresi tipe | Tata bahasa saja (di-lex sebagai kata kunci) |
| `pattern` | Pola pencocokan atau pengikatan | Tata bahasa saja (di-lex sebagai kata kunci) |
| `ident` | Sebuah pengidentifikasi | Diterima |
| `path` | Jalur modul atau tipe bertitik (mis. `core.io.print`) | Diterima |
| `tt` | Pohon token seimbang apa pun | Diterima |
| `item` | Deklarasi item tingkat atas | Diterima |
| `block` | Blok `{ ... }` | Diterima |

Nama fragmen Rust (`ty`, `pat`, `literal`, `meta`) **bukanlah** penentu
fragmen Verum yang valid.

## Memilih bentuk yang tepat {#choosing-the-right-form}

Pilih mekanisme tersempit yang sesuai:

1. **`fn` biasa atau fungsi generik** — kapan pun abstraksi waktu-jalan atau
   inlining sudah mencukupi (nol kompleksitas waktu-kompilasi).
2. **`@derive(...)`** — kapan pun implementasi protokol mengikuti secara
   mekanis dari bidang-bidang suatu tipe (`Clone`, `PartialEq`, `Eq`, `Hash`,
   `Ord`, `Default`).
3. **Literal berpenanda (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   kapan pun Anda memerlukan validasi waktu-kompilasi atas sintaks domain
   tertanam.
4. **Aturan `meta` deklaratif** — penulisan ulang sintaksis murni atas
   kesembilan kategori `meta_fragment`.
5. **`meta fn` dengan `quote { ... }`** — pembangkitan kode waktu-kompilasi
   umum yang menggabungkan refleksi (`TypeInfo`), diagnostik (`CompileDiag`),
   dan aset proyek (`BuildAssets`).

## Penanganan galat di dalam fungsi meta {#error-handling-inside-meta-functions}

Pancarkan diagnostik melalui `CompileDiag` menggunakan rentang `MetaSpan`
(dari `Hygiene.call_site()`, `Hygiene.def_site()`, atau `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` tidak memiliki `abort`: pancarkan galat dan kembalikan
`TokenStream.empty()` agar kompilator dapat melaporkan beberapa diagnostik
dalam satu build.

## Integrasi dengan sistem konteks meta {#integration-with-the-meta-context-system}

Setiap `meta fn` mendeklarasikan kapabilitas waktu-kompilasi yang
diperlukannya dengan `using [...]` dari empat belas konteks di
`core.meta.contexts`:

| Tugas | Konteks yang disarankan |
|-------|-------------------------|
| Derive sederhana | `[TypeInfo, AstAccess]` atau `MetaCore` |
| Derive dengan diagnostik dan nama baru | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Pembangkitan sadar-proyek | `[AstAccess, ProjectInfo, CompileDiag]` |
| Handler literal | `[AstAccess, CompileDiag]` |
| Pembangkitan kode berbasis skema | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Generator multi-tahap | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Menggunakan bawaan meta tanpa mendeklarasikan konteks yang diperlukannya
memunculkan **`M201`** (`MissingContext`). Lihat
**[stdlib → meta](/id/docs/stdlib/meta)** untuk API konteks lengkap.

## Lihat juga {#see-also}

- **[Model kompilasi](./compilation-model)** — pendaftaran multi-lintasan dan
  aturan sandbox.
- **[Kutipan dan kebersihan](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder`, dan kebersihan.
- **[API aliran token](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  dan `core.meta.reflection`.
- **[Derives](./derives)** — katalog derive yang disertakan.
- **[Diagnostik](./error-codes)** — `M0xx`–`M6xx` dan `E0410`/`E0441`–`E0446`.
