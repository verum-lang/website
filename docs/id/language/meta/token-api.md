---
sidebar_position: 6
title: "API Aliran Token"
description: "Tipe TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag, dan core.meta.reflection yang disertakan dalam pustaka standar Verum."
locale: "id"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/id/docs/language/meta/token-api"
---

# API aliran token {#the-token-stream-api}

`quote { ... }` adalah cara deklaratif untuk membangun sintaks. Ketika fungsi
meta perlu memeriksa token yang masuk, memanipulasi rentang (*span*), mengkueri
metadata tipe, atau memancarkan diagnostik terstruktur, ia menggunakan modul
pustaka standar di bawah `core.meta`:

| Modul | Deklarasi utama |
|-------|-----------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Empat belas konteks meta (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), pegangan AST buram (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), dan `ToTokens` |

## Mulai cepat {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## Model data {#the-data-model}

Metaprogramming memeriksa sintaks pada dua tingkat:

1. **Pohon token (`core.meta.token`)** — urutan seimbang dari item `TokenTree`
   (`Leaf(Token)` atau `Grouped(TokenGroup)`). Dihasilkan oleh `quote { ... }`,
   `QuoteBuilder`, dan `TokenStream.from_str(...)`.
2. **Refleksi dan pegangan AST buram (`core.meta.reflection` dan `AstAccess`)**
   — rekaman refleksi terstruktur (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
   `ProtocolInfo`, `TypeKind`) yang dikembalikan oleh `TypeInfo`, bersama
   pegangan AST kompiler buram (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
   `Pattern`, `Statement`, `MetaBlock`) yang diurai dan dikunjungi melalui
   `AstAccess`.

:::info{title="Tidak ada keluarga struct Ident, Punct, atau *Ast terpisah"}

Pengidentifikasi dan tanda baca adalah varian `TokenKind` pada `Token`
(`TokenKind.Ident(Text)` dan `TokenKind.Punct(Char, Spacing)`), bukan tipe
struct yang berdiri sendiri. Demikian pula, tidak ada struct publik `FnAst`,
`TypeAst`, `BlockAst`, atau `Quotable` di `core.meta`: gunakan `Token` /
`TokenStream` untuk token, `ToTokens` untuk konversi token, pegangan `AstAccess`
(`MetaExpr`, `Item`, `MetaBlock`, …) untuk simpul AST terurai, dan
`core.meta.reflection` (`FunctionInfo`, `FieldInfo`, `VariantInfo`) untuk
metadata terstruktur.

:::

## `TokenStream` {#tokenstream}

`TokenStream` adalah urutan terurut dari nilai `TokenTree` yang membawa
`MetaSpan` pelingkup (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Operasi inti {#core-operations}

| Metode | Mengembalikan | Tujuan |
|--------|---------------|--------|
| `TokenStream.empty()` | `TokenStream` | Membuat aliran kosong |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Daun tunggal atau pohon token |
| `TokenStream.from_trees(trees)` | `TokenStream` | Mengambil kepemilikan `List<TokenTree>` terurut |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Konstruktor praktis aliran token tunggal |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Melakukan lexing string sumber `Text` menjadi token |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Ukuran aliran dan rentang pelingkup |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Mengonsumsi dan menggabungkan aliran (juga mendukung `+` melalui `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Meminjam pohon tingkat atas pertama atau terakhir |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Meminjam pohon tingkat atas sesuai urutan sumber |
| `stream.into_trees()` | `List<TokenTree>` | Mengonsumsi aliran menjadi pohon tingkat atasnya |
| `stream.clone()` | `TokenStream` | Menyalin dalam (*deep-copy*) aliran dan grup bersarang beserta rentangnya |
| `stream.to_trees()` | `List<TokenTree>` | Menyalin setiap pohon, pembatas, daun, dan rentang |
| `stream.flatten()` | `List<Token>` | Menyalin semua token daun sesuai urutan sumber melintasi grup bersarang |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Mengiris atau membelah pada batas pohon tingkat atas |
| `stream.wrap(delimiter)` | `TokenStream` | Membungkus aliran di dalam `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Mentransformasi pohon tingkat atas sesuai urutan sumber |
| `stream.with_span(span)` | `TokenStream` | Menerapkan `span` pada aliran dan pohon-pohonnya |

### Menggabungkan aliran token {#combining-token-streams}

`TokenStream` mengimplementasikan `Add` (`a + b`) dan dapat disisipkan secara
langsung ke dalam `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Melakukan lexing teks menjadi token {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` hanya
menjalankan lexer. Ia berhenti pada urutan leksikal tidak valid yang pertama,
tanpa memeriksa tata bahasa tingkat lebih tinggi; teruskan aliran hasilnya ke
`AstAccess.parse_expr` atau `AstAccess.parse_item` untuk memvalidasi tata bahasa:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind`, dan `Spacing` {#token-tokenkind-and-spacing}

Sebuah daun di dalam `TokenTree` adalah `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // diikuti langsung oleh tanda baca lain (mis. `-` dalam `->`)
    | Alone;  // terpisah dari token berikutnya
```

### Konstruktor dan pengakses pada `Token` {#constructors-and-accessors-on-token}

| Metode | Mengembalikan | Tujuan |
|--------|---------------|--------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Membuat token pengidentifikasi |
| `Token.keyword(kw)` | `Token` | Membuat token kata kunci |
| `Token.literal(lit)` | `Token` | Membuat token literal |
| `Token.punct(ch, spacing)` | `Token` | Membuat token tanda baca |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Menguji dan mengekstrak nama pengidentifikasi |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Menguji dan mengekstrak kata kunci |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Menguji dan meminjam muatan literal |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Menguji dan mengekstrak tanda baca |
| `token.with_span(span)` | `Token` | Mengganti `MetaSpan` milik token |

Untuk membangun nama pengidentifikasi higienis yang baru, panggil
`Hygiene.gensym("prefix")` atau `Hygiene.stage_unique_ident("prefix")`
(keduanya mengembalikan `Text`), lalu bungkus dengan `Token.ident(...)` atau
`TokenStream.ident(...)`.

## `Literal` {#literal}

Pinjam muatan literal sebuah token dengan `token.as_literal()`. Konstruktor
`Literal.int`, `Literal.float`, `Literal.string`, `Literal.char`, dan
`Literal.bool` membangun literal standar; `Literal.raw_string` dan
`Literal.format_string` mempertahankan metadata jenis string.

| Pengakses | Hasil |
|-----------|-------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (dipinjam dari literal) |

Setiap pengakses mengembalikan `Maybe.None` untuk jenis literal lainnya.
Cocokkan `Literal.Char(c)` dan `Literal.Bool(b)` secara langsung untuk literal
karakter dan boolean. `Token` yang melingkupinya membawa `MetaSpan` sumber.

## `TokenGroup` dan `Delimiter` {#tokengroup-and-delimiter}

Sebuah `TokenGroup` merepresentasikan sub-aliran seimbang yang dibatasi:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // pengelompokan tanpa pembatas terlihat

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` mempertahankan presedensi operator selama ekspansi tanpa
memperkenalkan tanda kurung yang terlihat dalam diagnostik atau keluaran
terformat. Gunakan `group.delimiter()`, `group.tokens()`, `group.tokens_mut()`,
dan `group.into_tokens()` untuk memeriksa atau membuka pembungkus grup.

## `AstAccess` dan pegangan AST buram {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` mengurai nilai `TokenStream` menjadi pegangan
kompiler buram (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`), mendukung penguraian pemulihan kesalahan
(`parse_*_recovery`), kunjungan AST (`visit_expr`, `visit_type`, `visit_item`,
`visit_all_exprs`), dan pencetakan rapi (`pretty_print`, `pretty_print_expr`,
`pretty_print_type`).

Empat dari tipe pegangan tersebut (`MetaExpr`, `core.meta.contexts.Type`,
`Item`, dan `Pattern`, bersama `TokenStream`) mengimplementasikan `ToTokens`
(`meta fn to_tokens(&self) -> TokenStream using AstAccess`), dengan
mempertahankan urutan token asli dan rentangnya (`Statement` dan `MetaBlock`
tidak mengimplementasikan `ToTokens`).

## Refleksi — `TypeInfo` dan `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Gunakan `TypeInfo` ketika memeriksa parameter tipe generik `T` pada waktu
kompilasi:

| Metode | Mengembalikan |
|--------|---------------|
| `TypeInfo.name_of<T>()` | Nama tipe bertitik kanonis (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nama tipe tak terkualifikasi (`Text`) |
| `TypeInfo.module_of<T>()` | Jalur modul pendefinisi (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (properti tipe) |

`FieldInfo` dan `VariantInfo` membawa `name`, `index`, `attributes`, `doc`, dan
`span`, ditambah `has_attribute(name)` dan `get_attribute(name) -> Maybe<&Attribute>`
(mengembalikan atribut pertama yang cocok sesuai urutan sumber). Nama bidang
kosong atau nama desimal ASCII mengidentifikasi bidang tupel.

`ProtocolInfo.all_methods()` meminjam metode wajib diikuti metode bawaan secara
berurutan. `FunctionInfo.self_param()` meminjam penerima (*receiver*) jika ada
dan `non_self_params()` meminjam parameter yang tersisa. `VariantInfo.pattern()`,
`FunctionInfo.signature()`, dan `LifetimeParam.declaration()` mengembalikan
`Text` yang dimiliki.

### Memeriksa batasan sebelum memancarkan kode {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Token, atribut, dan rekaman refleksi membawa `MetaSpan` dari `core.meta.span`
(berbeda dari `core.tracing.data.Span`). Panggil `location()` untuk
menyelesaikan `MetaSpan` menjadi `SourceLocation` (berkas, baris, kolom, offset)
ketika informasi sumber tersedia.

| Metode | Mengembalikan | Tujuan |
|--------|---------------|--------|
| `MetaSpan.call_site()` | `MetaSpan` | Situs pemanggilan makro |
| `MetaSpan.def_site()` | `MetaSpan` | Situs definisi makro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Lokasi situs pemanggilan dengan higiene situs definisi |
| `MetaSpan.synthetic()` | `MetaSpan` | Rentang sintetis tanpa posisi sumber |
| `span.location()` | `Maybe<SourceLocation>` | Berkas, baris, kolom, offset (bila non-sintetis) |
| `span.start()` / `span.end()` | `Int` | Offset byte |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Lebar byte |
| `span.join(other)` | `MetaSpan` | Rentang pelingkup terkecil |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Sub-rentang setengah terbuka yang lebih sempit |
| `span.source_text()` | `Maybe<Text>` | Teks sumber yang dicakup oleh rentang |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Predikat rentang |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Penanda asal-usul |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Menandai ulang higiene rentang |

Ketika dipanggil pada kode waktu eksekusi biasa, keempat konstruktor situs
tersebut mengembalikan rentang sintetis dengan identitas higiene yang berbeda
(`call_site()`, `def_site()`, dan `mixed_site()` saling berbeda; `synthetic()`
berbagi identitas higiene situs pemanggilan). Untuk rentang waktu eksekusi tanpa
lokasi, `a.join(b)` mengembalikan rentang dengan higiene milik `a`, dan
`a.subspan(0, 0)` mengembalikan `Maybe.Some(...)` sementara interval lainnya
mengembalikan `Maybe.None`.

Selalu cocokkan pola `location()` dan `source_text()` karena rentang sintetis
tidak memiliki berkas atau byte sumber:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Melakukan iterasi rentang diagnostik (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` mengembalikan cuplikan (*snapshot*) milik sendiri yang
menghasilkan rentang utama terlebih dahulu dengan label `Maybe.None`, diikuti
oleh rentang berlabel sesuai urutan penyisipan. Mengubah `MultiSpan` asli tidak
memengaruhi iterator yang sudah ada; gunakan `into_iter()` saat memindahkan
kepemilikan.

## Diagnostik — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` adalah permukaan diagnostik untuk fungsi meta:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Tidak ada `abort`: pancarkan kesalahan dan kembalikan `TokenStream.empty()` agar
beberapa diagnostik dapat terakumulasi dalam satu lintasan kompilasi.

### Diagnostik terstruktur (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Gunakan `.warning(...)` untuk diagnostik non-fatal dan
`.suggest(message, span, replacement)` untuk aksi kode yang dapat diterapkan
oleh mesin.

## Contoh terapan — mengekstrak dan memvalidasi literal aliran token {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Validasi sintaks parameter ikatan (semua kesalahan dikumpulkan dalam satu lintasan).
    // Resolusi cakupan terjadi kemudian pada pemeriksaan tipe Lintasan 3.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## Lihat juga {#see-also}

- **[Model kompilasi](./compilation-model)** — kapan fungsi meta berjalan.
- **[Jenis makro](./macro-kinds)** — keempat bentuk makro.
- **[Kuotasi dan higiene](./quote-and-hygiene)** — `quote { ... }` dan
  `QuoteBuilder`.
- **[`stdlib → meta`](/id/docs/stdlib/meta)** — referensi API lengkap untuk
  keempat belas konteks meta.
- **[Diagnostik](./error-codes)** — kode kesalahan meta dan saran linter.
