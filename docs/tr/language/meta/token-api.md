---
sidebar_position: 6
title: "Token Akışı API'si"
description: "Verum standart kütüphanesiyle birlikte sunulan TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag ve core.meta.reflection türleri."
locale: "tr"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/tr/docs/language/meta/token-api"
---

# Token akışı API'si {#the-token-stream-api}

`quote { ... }`, sözdizimi oluşturmanın bildirimsel yoludur. Bir meta işlevin
gelen token'ları incelemesi, aralıkları (spans) işlemesi, tür meta verilerini
sorgulaması veya yapılandırılmış tanılama iletileri yayınlaması gerektiğinde,
`core.meta` altındaki standart kütüphane modüllerini kullanır:

| Modül | Temel bildirimler |
|-------|-------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | On dört meta bağlam (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), opak AST tanıtıcıları (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) ve `ToTokens` |

## Hızlı başlangıç {#quick-start}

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

## Veri modeli {#the-data-model}

Metaprogramlama sözdizimini iki düzeyde inceler:

1. **Token ağaçları (`core.meta.token`)** — `TokenTree` öğelerinin dengeli
   dizileri (`Leaf(Token)` veya `Grouped(TokenGroup)`). `quote { ... }`,
   `QuoteBuilder` ve `TokenStream.from_str(...)` tarafından üretilir.
2. **Yansıma ve opak AST tanıtıcıları (`core.meta.reflection` ve `AstAccess`)**
   — `TypeInfo` tarafından döndürülen yapılandırılmış yansıma kayıtları
   (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) ile
   birlikte `AstAccess` aracılığıyla ayrıştırılan ve gezilen opak derleyici AST
   tanıtıcıları (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
   `Statement`, `MetaBlock`).

:::info{title="Ayrı Ident, Punct veya *Ast yapı ailesi yoktur"}

Tanımlayıcılar ve noktalama işaretleri bağımsız yapı türleri değil, `Token`
üzerindeki `TokenKind` varyantlarıdır (`TokenKind.Ident(Text)` ve
`TokenKind.Punct(Char, Spacing)`). Benzer şekilde `core.meta` içinde herkese
açık `FnAst`, `TypeAst`, `BlockAst` veya `Quotable` yapıları yoktur: token'lar
için `Token` / `TokenStream`, token dönüşümü için `ToTokens`, ayrıştırılmış AST
düğümleri için `AstAccess` tanıtıcıları (`MetaExpr`, `Item`, `MetaBlock`, …) ve
yapılandırılmış meta veriler için `core.meta.reflection` (`FunctionInfo`,
`FieldInfo`, `VariantInfo`) kullanın.

:::

## `TokenStream` {#tokenstream}

`TokenStream`, kapsayan bir `MetaSpan` (`core.meta.token`) taşıyan sıralı bir
`TokenTree` değerleri dizisidir:

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Temel işlemler {#core-operations}

| Metot | Döndürdüğü | Amaç |
|-------|------------|------|
| `TokenStream.empty()` | `TokenStream` | Boş bir akış oluşturur |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Tek yaprak veya token ağacı |
| `TokenStream.from_trees(trees)` | `TokenStream` | Sıralı bir `List<TokenTree>` sahipliğini alır |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Kolaylık sağlayan tek token'lı akış kurucuları |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Bir `Text` kaynak dizesini sözcük çözümlemeyle (lex) token'lara ayırır |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Akış boyutu ve kapsayan aralık (span) |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Akışları tüketir ve birleştirir (`Add` üzerinden `+` da destekler) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | İlk veya son üst düzey ağacı ödünç alır |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Üst düzey ağaçları kaynak sırasıyla ödünç alır |
| `stream.into_trees()` | `List<TokenTree>` | Akışı üst düzey ağaçlarına tüketir |
| `stream.clone()` | `TokenStream` | Akışı ve iç içe grupları aralıklarıyla birlikte derin kopyalar |
| `stream.to_trees()` | `List<TokenTree>` | Her ağacı, sınırlayıcıyı, yaprağı ve aralığı kopyalar |
| `stream.flatten()` | `List<Token>` | İç içe gruplar boyunca tüm yaprak token'ları kaynak sırasıyla kopyalar |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Üst düzey ağaç sınırlarında dilimler veya böler |
| `stream.wrap(delimiter)` | `TokenStream` | Akışı bir `TokenGroup` içine sarar |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Üst düzey ağaçları kaynak sırasıyla dönüştürür |
| `stream.with_span(span)` | `TokenStream` | `span` aralığını akışa ve ağaçlarına uygular |

### Token akışlarını birleştirme {#combining-token-streams}

`TokenStream`, `Add` (`a + b`) protokolünü uygular ve doğrudan `quote { ... }`
içine eklenebilir (splice):

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Metni token'lara ayırma (lexing) {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` yalnızca
sözcük çözümleyiciyi (lexer) çalıştırır. Üst düzey dilbilgisini denetlemeden ilk
geçersiz sözcük dizisinde durur; dilbilgisini doğrulamak için oluşan akışı
`AstAccess.parse_expr` veya `AstAccess.parse_item` işlevine geçirin:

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

## `Token`, `TokenKind` ve `Spacing` {#token-tokenkind-and-spacing}

Bir `TokenTree` içindeki yaprak, `Token { kind: TokenKind, span: MetaSpan }`
yapısındadır:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // followed immediately by another punct (e.g. `-` in `->`)
    | Alone;  // separated from following tokens
```

### `Token` üzerindeki kurucular ve erişimciler {#constructors-and-accessors-on-token}

| Metot | Döndürdüğü | Amaç |
|-------|------------|------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Bir tanımlayıcı token'ı oluşturur |
| `Token.keyword(kw)` | `Token` | Bir anahtar sözcük token'ı oluşturur |
| `Token.literal(lit)` | `Token` | Bir sabit değer token'ı oluşturur |
| `Token.punct(ch, spacing)` | `Token` | Bir noktalama token'ı oluşturur |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Tanımlayıcı adını sınar ve çıkarır |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Anahtar sözcüğü sınar ve çıkarır |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Sabit değer yükünü sınar ve ödünç alır |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Noktalama işaretini sınar ve çıkarır |
| `token.with_span(span)` | `Token` | Token'ın `MetaSpan` değerini değiştirir |

Yeni hijyenik tanımlayıcı adları oluşturmak için `Hygiene.gensym("prefix")` veya
`Hygiene.stage_unique_ident("prefix")` çağırın (ikisi de `Text` döndürür),
ardından `Token.ident(...)` veya `TokenStream.ident(...)` ile sarın.

## `Literal` {#literal}

`token.as_literal()` ile bir token'ın sabit değer yükünü ödünç alın.
`Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` ve
`Literal.bool` kurucuları standart sabit değerler oluşturur; `Literal.raw_string`
ve `Literal.format_string` dize türü meta verilerini korur.

| Erişimci | Sonuç |
|----------|-------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (sabit değerden ödünç alınır) |

Her erişimci diğer sabit değer türleri için `Maybe.None` döndürür. Karakter ve
mantıksal sabit değerler için doğrudan `Literal.Char(c)` ve `Literal.Bool(b)`
eşlemesi yapın. Kapsayan `Token`, kaynak `MetaSpan` değerini taşır.

## `TokenGroup` ve `Delimiter` {#tokengroup-and-delimiter}

Bir `TokenGroup`, dengeli biçimde sınırlandırılmış bir alt akışı temsil eder:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // grouping without visible delimiters

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible`, tanılama iletilerinde veya biçimlendirilmiş çıktıda
görünür parantezler eklemeden genişletme sırasında operatör önceliğini korur.
Grupları incelemek veya sarmasını açmak için `group.delimiter()`,
`group.tokens()`, `group.tokens_mut()` ve `group.into_tokens()` kullanın.

## `AstAccess` ve opak AST tanıtıcıları {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess`, `TokenStream` değerlerini opak derleyici
tanıtıcılarına (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`) ayrıştırır; hata kurtarmalı ayrıştırmayı
(`parse_*_recovery`), AST gezmeyi (`visit_expr`, `visit_type`, `visit_item`,
`visit_all_exprs`) ve düzenli yazdırmayı (`pretty_print`, `pretty_print_expr`,
`pretty_print_type`) destekler.

Bu tanıtıcı türlerinden dördü (`MetaExpr`, `core.meta.contexts.Type`, `Item` ve
`Pattern`, `TokenStream` ile birlikte) `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`) protokolünü uygular ve özgün token sırası ile
aralıklarını korur (`Statement` ve `MetaBlock`, `ToTokens` uygulamaz).

## Yansıma — `TypeInfo` ve `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Derleme zamanında genel bir tür parametresi `T` incelenirken `TypeInfo` kullanın:

| Metot | Döndürdüğü |
|-------|------------|
| `TypeInfo.name_of<T>()` | Kurallı noktalı tür adı (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nitelenmemiş tür adı (`Text`) |
| `TypeInfo.module_of<T>()` | Tanımlayan modül yolu (`Text`) |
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
| `T.size` / `T.alignment` / `T.stride` | `Int` (tür özellikleri) |

`FieldInfo` ve `VariantInfo`; `name`, `index`, `attributes`, `doc` ve `span`
alanlarının yanı sıra `has_attribute(name)` ve `get_attribute(name) ->
Maybe<&Attribute>` (kaynak sırasıyla eşleşen ilk özniteliği döndürür)
metotlarını taşır. Boş bir alan adı veya ASCII ondalık bir ad, bir demet (tuple)
alanını tanımlar.

`ProtocolInfo.all_methods()`, zorunlu metotları ve ardından sağlanan metotları
sırayla ödünç alır. `FunctionInfo.self_param()` varsa alıcıyı (receiver),
`non_self_params()` ise kalan parametreleri ödünç alır. `VariantInfo.pattern()`,
`FunctionInfo.signature()` ve `LifetimeParam.declaration()` sahipli `Text`
döndürür.

### Üretimden önce kısıtlamaları denetleme {#checking-constraints-before-emitting}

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

Token'lar, öznitelikler ve yansıma kayıtları `core.meta.span` içinden bir
`MetaSpan` taşır (`core.tracing.data.Span` türünden farklıdır). Kaynak bilgisi
mevcut olduğunda bir `MetaSpan` değerini `SourceLocation` (dosya, satır, sütun,
ofset) konumuna çözümlemek için `location()` çağırın.

| Metot | Döndürdüğü | Amaç |
|-------|------------|------|
| `MetaSpan.call_site()` | `MetaSpan` | Makro çağrı yeri |
| `MetaSpan.def_site()` | `MetaSpan` | Makro tanım yeri |
| `MetaSpan.mixed_site()` | `MetaSpan` | Tanım yeri hijyenine sahip çağrı yeri konumu |
| `MetaSpan.synthetic()` | `MetaSpan` | Kaynak konumu olmayan sentetik aralık |
| `span.location()` | `Maybe<SourceLocation>` | Dosya, satır, sütun, ofset (sentetik olmadığında) |
| `span.start()` / `span.end()` | `Int` | Bayt ofsetleri |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Bayt genişliği |
| `span.join(other)` | `MetaSpan` | Kapsayan en küçük aralık |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Daha dar yarı açık alt aralık |
| `span.source_text()` | `Maybe<Text>` | Aralık tarafından kapsanan kaynak metin |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Aralık yüklemleri |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Köken bayrakları |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Aralık hijyenini yeniden etiketler |

Sıradan çalışma zamanı kodunda çağrıldığında, dört yer kurucusu farklı hijyen
kimliklerine sahip sentetik aralıklar döndürür (`call_site()`, `def_site()` ve
`mixed_site()` birbirinden farklıdır; `synthetic()` çağrı yeri hijyen kimliğini
paylaşır). Konumsuz çalışma zamanı aralıkları için `a.join(b)` `a`'nın hijyenine
sahip bir aralık döndürür ve `a.subspan(0, 0)` `Maybe.Some(...)` döndürürken
diğer tüm aralıklar `Maybe.None` döndürür.

Sentetik aralıkların dosyası veya kaynak baytları olmadığı için `location()` ve
`source_text()` üzerinde her zaman örüntü eşleme yapın:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Tanılama aralıkları üzerinde yineleme (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()`, önce `Maybe.None` etiketiyle birincil aralığı, ardından
ekleme sırasıyla etiketli aralıkları veren sahipli bir anlık görüntü döndürür.
Özgün `MultiSpan` değerini değiştirmek mevcut bir yineleyiciyi etkilemez;
sahiplik aktarırken `into_iter()` kullanın.

## Tanılama — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag`, meta işlevler için tanılama yüzeyidir:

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

`abort` yoktur: tek bir derleme geçişinde birden çok tanılama iletisinin
birikebilmesi için bir hata yayınlayın ve `TokenStream.empty()` döndürün.

### Yapılandırılmış tanılama iletileri (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Ölümcül olmayan tanılama iletileri için `.warning(...)` ve makine tarafından
uygulanabilir kod eylemleri için `.suggest(message, span, replacement)` kullanın.

## Çözümlü örnek — bir token akışı sabitini çıkarma ve doğrulama {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Validate bind-parameter syntax (all errors collected in one pass).
    // Scope resolution happens later in Pass 3 type checking.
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

## Ayrıca bkz. {#see-also}

- **[Derleme modeli](./compilation-model)** — meta işlevlerin ne zaman çalıştığı.
- **[Makro türleri](./macro-kinds)** — dört makro biçimi.
- **[Quote ve hijyen](./quote-and-hygiene)** — `quote { ... }` ve
  `QuoteBuilder`.
- **[`stdlib → meta`](/tr/docs/stdlib/meta)** — on dört meta bağlamın tümü
  için tam API başvurusu.
- **[Tanılama kodları](./error-codes)** — meta hata kodları ve linter önerileri.
