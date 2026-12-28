---
sidebar_position: 4
title: "Kuotasi, Splice, dan Higiene"
description: "Bahasa templat quote { ... }, bentuk splice, QuoteBuilder, dan higiene himpunan-cakupan."
locale: "id"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/id/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, splicing, dan higiene {#quote-splicing-and-hygiene}

Verum menyediakan dua cara untuk membangun kode pada waktu kompilasi: templat
deklaratif `quote { ... }` (bentuk utama di dalam tubuh `meta fn`) dan API
imperatif `QuoteBuilder` / `TokenStream` (dibahas dalam
[Membangun aliran token](#building-token-streams) dan
[API aliran token](./token-api)).

Halaman ini menjelaskan kuotasi, setiap operator splice dalam `grammar/verum.ebnf`,
dan **model higiene himpunan-cakupan (*sets-of-scopes*)** yang mencegah
penangkapan nama secara tidak sengaja.

## Mulai cepat {#quick-start}

Tangkap ejaan token pengidentifikasi pada waktu kompilasi dengan
`@stringify(...)` bersama perhitungan `@const` waktu kompilasi:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — ekspresi aliran token {#quote-a-token-stream-expression}

`quote { tokens }` mengevaluasi menjadi `TokenStream` yang berisi pohon token
seimbang di dalam kurung kurawal. Token yang dikutip diperiksa secara sintaktis
sebagai pohon token seimbang pada waktu kuotasi dan diperiksa tipenya pada
lokasi splice setelah diekspansi:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Kuotasi multi-token {#multi-token-quotes}

Sebuah kuotasi dapat menghasilkan unit gramatikal apa pun yang valid pada lokasi
splice targetnya:

- **Kuotasi ekspresi**: `quote { x + 1 }`
- **Kuotasi pernyataan**: `quote { let y = f(); }`
- **Kuotasi item**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Kuotasi blok**: `quote { { let a = 1; a + 1 } }`

Sintaks kuotasi yang salah bentuk atau bentuk splice yang tidak cocok memancarkan
`M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`), atau `M409` (`RepetitionMismatch`).

## Bentuk splice {#splice-forms}

Tata bahasa (`grammar/verum.ebnf` `quote_expr`) mendefinisikan lima konstruksi
splice di dalam `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — splice ekspresi {#expr-expression-splice}

Mengevaluasi `expr` pada waktu kompilasi dan menyisipkan token hasilnya ke
dalam kuotasi yang melingkupinya. Menerima `TokenStream`, `Token`, literal, atau
nilai yang mengimplementasikan `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // menyisipkan literal 42
}
```

Empat pegangan AST yang disediakan kompiler (`MetaExpr`,
`core.meta.contexts.Type`, `Item`, dan `Pattern`, di samping `TokenStream`)
mengimplementasikan `ToTokens` (`Statement` dan `MetaBlock` tidak
mengimplementasikan `ToTokens`). Pemanggilan `to_tokens()` mempertahankan
urutan token dan rentang sumber (catatan: tuliskan pegangan sintaks tipe
sebagai `core.meta.contexts.Type`, karena `Type` polos menamai sebuah semesta
tipe):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — singkatan pengidentifikasi {#var-identifier-shorthand}

Singkatan untuk `${var}` saat menyisipkan satu pengikatan variabel tunggal:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Gunakan `${expr}` setiap kali menyisipkan ekspresi majemuk, akses bidang, atau
pemanggilan metode.

### `$[for pattern in iter { ... }]` — pengulangan {#for-pattern-in-iter-repetition}

Mengulang templat yang dikutip di atas daftar waktu kompilasi yang diikat ke
pengidentifikasi polos (`iter` harus berupa pengidentifikasi, bukan pemanggilan
metode seperti `fields.iter()`, dan tubuh `{ ... }` diekspansi sebagai pohon
token kutipan mentah alih-alih pernyataan tahap-1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Ketika Anda memerlukan pemisah eksplisit di antara aliran yang diulang
(seperti koma dalam daftar argumen), bangunlah `List<TokenStream>` dan
gabungkan dengan `core.meta.quote.join_with(streams, sep)`.

### Emisi kondisional {#conditional-emission}

`quote` tidak memperkenalkan sintaks `$[if ...]` yang terpisah. Hitung fragmen
kondisional dengan ekspresi `if` Verum biasa dan sisipkan `TokenStream` yang
dihasilkan:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }`, dan `lift(expr)` — splice multi-tahap {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` menargetkan tahap lebih rendah `M` secara eksplisit (selalu
lebih kecil secara ketat dari tahap yang melingkupinya — misalnya `quote(1) { ... }`
di dalam `meta(2) fn`, dan `quote(2) { ... }` di dalam `meta(3) fn`). Di dalam
kuotasi bersarang:

- `$var` menyisipkan ke dalam kuotasi yang langsung melingkupinya (tahap `N - 1`).
- `$$var` melintasi satu batas kuotasi terluar (tahap `N - 2`); `$$$var`
  melintasi dua batas, dan seterusnya.
- `$(stage N){ expr }` mengevaluasi `expr` secara eksplisit pada tahap `N`.
- `lift(expr)` mengangkat nilai waktu kompilasi pada tahap saat ini menjadi
  token.

Lihat [Kuotasi multi-tahap](./staging) untuk contoh lengkap dan aritmetika tahap.

## Membangun aliran token {#building-token-streams}

`core.meta.quote.QuoteBuilder` membangun aliran token secara terprogram.
Gunakan `ident` untuk nama dan `keyword` untuk ejaan sumber yang diwakili oleh
`core.meta.token.Keyword`. Ejaan bersifat peka huruf besar-kecil (*case-sensitive*):
`"fn"`, `"Some"`, dan `"mount"` menghasilkan token kata kunci yang berbeda.
`Keyword.from_name(&name)` mengembalikan `Maybe.None` untuk ejaan yang tidak
dikenali; meneruskan ejaan yang tidak dikenali secara langsung ke
`QuoteBuilder.keyword` akan menyebabkan panic.

`new_spanned(span)` dan `with_span(span)` mengatur `MetaSpan` untuk daun
(*leaf*) dan pembatas grup yang baru dipancarkan. `splice(stream)` mempertahankan
pohon yang diberikan beserta rentang aslinya. `operator("->")` memancarkan dua
token tanda baca dengan `Spacing.Joint` pada yang pertama dan `Spacing.Alone`
pada yang kedua.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` menyisipkan salinan pemisah di
antara aliran yang bertetangga sambil mempertahankan batas grup. Dengan daftar
kosong ia mengembalikan `TokenStream.empty()`; daftar beranggotakan satu elemen
mempertahankan token aslinya.

Pada waktu kompilasi, `QuoteBuilder.interpolate` mengonversi `T: ToTokens`
melalui `to_tokens()` dan menyisipkan aliran yang dihasilkan. `QuoteBuilder.join`
mengambil `List<T>` dengan batasan yang sama dan memancarkan tanda baca pemisah
di antara item. Kedua metode tersebut memerlukan konteks `AstAccess`.

## Model higiene {#the-hygiene-model}

Verum mengimplementasikan **higiene himpunan-cakupan (*sets-of-scopes*)**
(`crates/verum_compiler/src/hygiene/`): setiap pengidentifikasi membawa
himpunan tanda cakupan buram (`ScopeSet` / `SyntaxContext`). Resolusi memilih
pengikatan yang himpunan cakupannya merupakan subhimpunan dari himpunan cakupan
referensi, dengan memprioritaskan kecocokan yang paling spesifik.

### Tanda cakupan mencegah penangkapan tidak sengaja {#marks-prevent-accidental-capture}

Setiap ekspansi kuotasi mencetak tanda baru. Pengikatan yang diperkenalkan di
dalam kuotasi membawa tanda tersebut dan tidak dapat bertabrakan dengan
pengikatan pada kode pemanggil:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // `y` milik makro dan `y` milik pemanggil membawa himpunan cakupan berbeda;
    // `y` milik pemanggil tetap bernilai 100.
}
```

### Pengidentifikasi yang di-splice mempertahankan tanda pemanggil {#spliced-identifiers-keep-caller-marks}

Ketika pemanggil meneruskan sebuah pengidentifikasi ke dalam makro dan makro
tersebut menyisipkannya melalui `$name` atau `${name}`, pengidentifikasi tersebut
mempertahankan himpunan cakupan dari asalnya sehingga tetap merujuk ke pengikatan
pemanggil:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Pelanggaran higiene {#hygiene-violations}

Setelah substitusi splice, kompiler memeriksa ulang token yang diekspansi
terhadap pelanggaran higiene (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Jika makro perlu merujuk
ke pengikatan pemanggil, terimalah pengikatan itu secara eksplisit sebagai
parameter lalu sisipkan alih-alih menamainya secara implisit di dalam `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Ketika suatu kuotasi memperkenalkan variabel sementara atau label yang harus
tetap berbeda di seluruh pemanggilan, mintalah nama baru dari konteks `Hygiene`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` mengembalikan nama `Text` unik yang dijamin tidak
bertabrakan dengan kode pengguna atau ekspansi lainnya. Untuk kode multi-tahap,
`Hygiene.stage_unique_ident(base)` menyertakan informasi tahap agar nama tetap
berbeda melintasi batas tahap.

### `Hygiene.call_site()`, `def_site()`, dan `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Ketiganya mengembalikan `MetaSpan`:

- **`Hygiene.call_site()`** — lokasi sumber dan konteks higiene tempat makro
  dipanggil. Gunakan untuk diagnostik di sisi pemanggil.
- **`Hygiene.def_site()`** — lokasi dan konteks higiene tempat makro
  didefinisikan. Gunakan untuk pembantu internal makro dan kesalahan internal.
- **`Hygiene.mixed_site()`** — lokasi situs pemanggilan (*call-site*) dengan
  semantik resolusi situs definisi (*definition-site*).

## Awakutu kuotasi dan jejak ekspansi {#quote-debugging-and-expansion-traces}

Di dalam `meta fn`, pancarkan jejak diagnostik dengan
`CompileDiag.emit_note(...)` untuk memeriksa token dan rentang yang dihasilkan
selama kompilasi. (Flag CLI `--show-expansions` saat ini belum diimplementasikan
pada `verum build` atau `verum check`.)

### Jejak ekspansi terprogram {#programmatic-expansion-trace}

Perkakas kompiler dan pengujian yang menjalankan `QuoteExpander` secara langsung
dapat mengaktifkan `ExpansionConfig.debug_bindings = true` (bawaan `false`, nol
alokasi saat dinonaktifkan) untuk merekam jejak berurutan dari enam titik
higiene:

| Jenis kejadian | Direkam ketika |
|----------------|----------------|
| `EnterQuote` | `enter_quote` meningkatkan kedalaman sarang kuotasi |
| `ExitQuote` | `exit_quote` menurunkan kedalaman sarang kuotasi |
| `Binding(BindingKind)` | `process_binding` mendaftarkan `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern`, atau `Label` |
| `Reference` | `process_reference` memproses penggunaan pengidentifikasi |
| `Splice` | Sebuah splice `$name` diselesaikan ke pencarian pengikatan |
| `Lift` | Sebuah ekspresi `lift(expr)` diproses |

Setiap `DebugBindingEvent` membawa `kind`, `name`, `span`, dan `depth`, yang
diekspos melalui `debug_bindings_log()` (pinjam) dan `take_debug_bindings_log()`
(kuras).

## Contoh terapan — generator getter/setter higienis {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Lihat juga {#see-also}

- **[Model kompilasi](./compilation-model)** — kapan ekspansi kuotasi berjalan.
- **[Jenis makro](./macro-kinds)** — bagaimana kuotasi cocok dengan setiap
  jenis makro.
- **[Penahapan](./staging)** — kuotasi multi-tahap, `lift`, dan pelolosan `$$`.
- **[API aliran token](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  dan `CompileDiag`.
- **[Diagnostik](./error-codes)** — kode kuotasi dan higiene `M400`–`M409`.
