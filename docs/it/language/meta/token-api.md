---
sidebar_position: 6
title: API dei flussi di token
description: "I tipi TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag e core.meta.reflection inclusi nella libreria standard di Verum."
locale: "it"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/it/docs/language/meta/token-api"
---

# L'API dei flussi di token {#the-token-stream-api}

`quote { ... }` è il modo dichiarativo per costruire sintassi. Quando una
meta-funzione deve ispezionare i token in ingresso, manipolare span,
interrogare metadati di tipo o emettere diagnostiche strutturate, utilizza i
moduli della libreria standard sotto `core.meta`:

| Modulo | Dichiarazioni principali |
|--------|--------------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Quattordici meta-contesti (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), handle AST opachi (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) e `ToTokens` |

## Avvio rapido {#quick-start}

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

## Il modello dei dati {#the-data-model}

La metaprogrammazione ispeziona la sintassi a due livelli:

1. **Alberi di token (`core.meta.token`)** — sequenze bilanciate di elementi
   `TokenTree` (`Leaf(Token)` o `Grouped(TokenGroup)`). Prodotti da
   `quote { ... }`, `QuoteBuilder` e `TokenStream.from_str(...)`.
2. **Riflessione e handle AST opachi (`core.meta.reflection` e `AstAccess`)**
   — record strutturati di riflessione (`FieldInfo`, `VariantInfo`,
   `FunctionInfo`, `ProtocolInfo`, `TypeKind`) restituiti da `TypeInfo`, insieme
   a handle AST opachi del compilatore (`MetaExpr`, `core.meta.contexts.Type`,
   `Item`, `Pattern`, `Statement`, `MetaBlock`) analizzati e visitati tramite
   `AstAccess`.

:::info{title="Nessuna famiglia di struct separata Ident, Punct o *Ast"}

Identificatori e punteggiatura sono varianti di `TokenKind` su `Token`
(`TokenKind.Ident(Text)` e `TokenKind.Punct(Char, Spacing)`), non tipi struct
autonomi. Allo stesso modo, non esistono struct pubblici `FnAst`, `TypeAst`,
`BlockAst` o `Quotable` in `core.meta`: usa `Token` / `TokenStream` per i
token, `ToTokens` per la conversione in token, gli handle `AstAccess`
(`MetaExpr`, `Item`, `MetaBlock`, …) per i nodi AST analizzati e
`core.meta.reflection` (`FunctionInfo`, `FieldInfo`, `VariantInfo`) per i
metadati strutturati.

:::

## `TokenStream` {#tokenstream}

`TokenStream` è una sequenza ordinata di valori `TokenTree` con un `MetaSpan`
di copertura (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Operazioni principali {#core-operations}

| Metodo | Restituisce | Scopo |
|--------|-------------|-------|
| `TokenStream.empty()` | `TokenStream` | Crea un flusso vuoto |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Singola foglia o albero di token |
| `TokenStream.from_trees(trees)` | `TokenStream` | Acquisisce la proprietà di una `List<TokenTree>` ordinata |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Costruttori di comodo per flussi a singolo token |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Esegue l'analisi lessicale di una stringa sorgente `Text` in token |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Dimensione del flusso e span di copertura |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Consuma e combina flussi (supporta anche `+` tramite `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Prende in prestito il primo o l'ultimo albero di livello superiore |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Prende in prestito gli alberi di livello superiore in ordine sorgente |
| `stream.into_trees()` | `List<TokenTree>` | Consuma il flusso nei suoi alberi di livello superiore |
| `stream.clone()` | `TokenStream` | Copia in profondità il flusso e i gruppi annidati con gli span |
| `stream.to_trees()` | `List<TokenTree>` | Copia ogni albero, delimitatore, foglia e span |
| `stream.flatten()` | `List<Token>` | Copia tutti i token foglia in ordine sorgente attraverso i gruppi annidati |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Estrae o divide ai confini degli alberi di livello superiore |
| `stream.wrap(delimiter)` | `TokenStream` | Racchiude il flusso in un `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Trasforma gli alberi di livello superiore in ordine sorgente |
| `stream.with_span(span)` | `TokenStream` | Applica `span` al flusso e ai suoi alberi |

### Combinazione di flussi di token {#combining-token-streams}

`TokenStream` implementa `Add` (`a + b`) e può essere inserito direttamente via
splice in `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Analisi lessicale di testo in token {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` esegue
soltanto il lexer. Si arresta alla prima sequenza lessicale non valida, senza
controllare la grammatica di livello superiore; passa il flusso risultante ad
`AstAccess.parse_expr` o `AstAccess.parse_item` per validare la grammatica:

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

## `Token`, `TokenKind` e `Spacing` {#token-tokenkind-and-spacing}

Una foglia in un `TokenTree` è un `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // seguito immediatamente da un'altra punteggiatura (es. `-` in `->`)
    | Alone;  // separato dai token successivi
```

### Costruttori e metodi di accesso su `Token` {#constructors-and-accessors-on-token}

| Metodo | Restituisce | Scopo |
|--------|-------------|-------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Crea un token identificatore |
| `Token.keyword(kw)` | `Token` | Crea un token parola chiave |
| `Token.literal(lit)` | `Token` | Crea un token letterale |
| `Token.punct(ch, spacing)` | `Token` | Crea un token di punteggiatura |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Verifica ed estrae il nome di un identificatore |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Verifica ed estrae una parola chiave |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Verifica e prende in prestito il payload di un letterale |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Verifica ed estrae la punteggiatura |
| `token.with_span(span)` | `Token` | Sostituisce il `MetaSpan` del token |

Per costruire nomi di identificatori igienici freschi, chiama
`Hygiene.gensym("prefix")` o `Hygiene.stage_unique_ident("prefix")` (entrambi
restituiscono `Text`), poi avvolgi con `Token.ident(...)` o
`TokenStream.ident(...)`.

## `Literal` {#literal}

Prendi in prestito il payload letterale di un token con `token.as_literal()`.
I costruttori `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` e
`Literal.bool` costruiscono letterali standard; `Literal.raw_string` e
`Literal.format_string` preservano i metadati del tipo di stringa.

| Accessor | Risultato |
|----------|-----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (preso in prestito dal letterale) |

Ciascun accessor restituisce `Maybe.None` per gli altri tipi di letterale. Esegui
direttamente il pattern matching su `Literal.Char(c)` e `Literal.Bool(b)` per i
letterali carattere e booleani. Il `Token` racchiudente trasporta il `MetaSpan`
sorgente.

## `TokenGroup` e `Delimiter` {#tokengroup-and-delimiter}

Un `TokenGroup` rappresenta un sotto-flusso delimitato e bilanciato:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // raggruppamento senza delimitatori visibili

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` preserva la precedenza degli operatori durante
l'espansione senza introdurre parentesi visibili nelle diagnostiche o nell'output
formattato. Usa `group.delimiter()`, `group.tokens()`, `group.tokens_mut()` e
`group.into_tokens()` per ispezionare o estrarre i gruppi.

## `AstAccess` e handle AST opachi {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` analizza valori `TokenStream` in handle opachi del
compilatore (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`), supporta il parsing con recupero dagli errori
(`parse_*_recovery`), la visita dell'AST (`visit_expr`, `visit_type`,
`visit_item`, `visit_all_exprs`) e la formattazione leggibile (`pretty_print`,
`pretty_print_expr`, `pretty_print_type`).

Quattro di questi tipi di handle (`MetaExpr`, `core.meta.contexts.Type`, `Item` e
`Pattern`, insieme a `TokenStream`) implementano `ToTokens`
(`meta fn to_tokens(&self) -> TokenStream using AstAccess`), preservando
l'ordine originale dei token e gli span (`Statement` e `MetaBlock` non
implementano `ToTokens`).

## Riflessione — `TypeInfo` e `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Usa `TypeInfo` quando ispezioni un parametro di tipo generico `T` a tempo di
compilazione:

| Metodo | Restituisce |
|--------|-------------|
| `TypeInfo.name_of<T>()` | Nome canonico puntato del tipo (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nome non qualificato del tipo (`Text`) |
| `TypeInfo.module_of<T>()` | Percorso del modulo di definizione (`Text`) |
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
| `T.size` / `T.alignment` / `T.stride` | `Int` (proprietà del tipo) |

`FieldInfo` e `VariantInfo` contengono `name`, `index`, `attributes`, `doc` e
`span`, più `has_attribute(name)` e `get_attribute(name) -> Maybe<&Attribute>`
(che restituisce il primo attributo corrispondente in ordine sorgente). Un nome
di campo vuoto o un nome decimale ASCII identifica un campo di tupla.

`ProtocolInfo.all_methods()` prende in prestito i metodi richiesti seguiti dai
metodi forniti in ordine. `FunctionInfo.self_param()` prende in prestito il
ricevitore quando presente e `non_self_params()` prende in prestito i parametri
rimanenti. `VariantInfo.pattern()`, `FunctionInfo.signature()` e
`LifetimeParam.declaration()` restituiscono `Text` con proprietà esclusiva.

### Verifica dei vincoli prima dell'emissione {#checking-constraints-before-emitting}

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

Token, attributi e record di riflessione portano un `MetaSpan` da
`core.meta.span` (distinto da `core.tracing.data.Span`). Chiama `location()` per
risolvere un `MetaSpan` in una `SourceLocation` (file, riga, colonna, offset)
quando l'informazione sorgente è disponibile.

| Metodo | Restituisce | Scopo |
|--------|-------------|-------|
| `MetaSpan.call_site()` | `MetaSpan` | Sito di invocazione della macro |
| `MetaSpan.def_site()` | `MetaSpan` | Sito di definizione della macro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Posizione del sito di chiamata con igiene del sito di definizione |
| `MetaSpan.synthetic()` | `MetaSpan` | Span sintetico senza posizione sorgente |
| `span.location()` | `Maybe<SourceLocation>` | File, riga, colonna, offset (quando non sintetico) |
| `span.start()` / `span.end()` | `Int` | Offset in byte |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Ampiezza in byte |
| `span.join(other)` | `MetaSpan` | Span di copertura minimo |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Sotto-span semiaperto più stretto |
| `span.source_text()` | `Maybe<Text>` | Testo sorgente coperto dallo span |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Predicati di intervallo |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Flag di origine |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Rietichetta l'igiene dello span |

Quando vengono chiamati nel normale codice a tempo di esecuzione, i quattro
costruttori di sito restituiscono span sintetici con identità di igiene
distinte (`call_site()`, `def_site()` e `mixed_site()` sono distinti;
`synthetic()` condivide l'identità di igiene del sito di chiamata). Per gli span
a tempo di esecuzione privi di posizione, `a.join(b)` restituisce uno span con
l'igiene di `a`, e `a.subspan(0, 0)` restituisce `Maybe.Some(...)` mentre
qualsiasi altro intervallo restituisce `Maybe.None`.

Esegui sempre il pattern matching su `location()` e `source_text()` perché gli
span sintetici non hanno file né byte sorgente:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Iterazione sugli span diagnostici (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` restituisce un'istantanea di proprietà che produce prima lo
span primario con etichetta `Maybe.None`, seguito dagli span etichettati in
ordine di inserimento. Mutare il `MultiSpan` originale non influisce su un
iteratore esistente; usa `into_iter()` quando trasferisci la proprietà.

## Diagnostica — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` è l'interfaccia diagnostica per le
meta-funzioni:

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

Non esiste `abort`: emetti un errore e restituisci `TokenStream.empty()` in
modo che più diagnostiche possano accumularsi in un singolo passo di
compilazione.

### Diagnostica strutturata (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Usa `.warning(...)` per diagnostiche non fatali e
`.suggest(message, span, replacement)` per azioni sul codice applicabili
automaticamente.

## Esempio svolto — estrazione e validazione di un letterale da un flusso di token {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Valida la sintassi dei parametri di bind (tutti gli errori raccolti in un passo).
    // La risoluzione dello scope avviene successivamente nel Passo 3 (controllo dei tipi).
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

## Vedi anche {#see-also}

- **[Modello di compilazione](./compilation-model)** — quando vengono eseguite
  le meta-funzioni.
- **[Tipi di macro](./macro-kinds)** — le quattro forme di macro.
- **[Quote e igiene](./quote-and-hygiene)** — `quote { ... }` e `QuoteBuilder`.
- **[`stdlib → meta`](/it/docs/stdlib/meta)** — riferimento API completo per
  tutti e quattordici i meta-contesti.
- **[Diagnostica](./error-codes)** — codici di errore meta e avvisi del linter.
