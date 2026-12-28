---
sidebar_position: 6
title: Token-Stream-API
description: "Die Typen TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag und core.meta.reflection der Verum-Standardbibliothek."
locale: "de"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/de/docs/language/meta/token-api"
---

# Die Token-Stream-API {#the-token-stream-api}

`quote { ... }` ist der deklarative Weg, Syntax zu konstruieren. Wenn eine Meta-Funktion
eingehende Tokens inspizieren, Spans manipulieren, Typ-Metadaten abfragen oder
strukturierte Diagnosen ausgeben muss, nutzt sie die Module der Standardbibliothek
unter `core.meta`:

| Modul | Zentrale Deklarationen |
|-------|------------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Vierzehn Meta-Kontexte (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), opake AST-Handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) und `ToTokens` |

## Schnellstart {#quick-start}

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

## Das Datenmodell {#the-data-model}

Metaprogrammierung inspiziert Syntax auf zwei Ebenen:

1. **Token-Bäume (`core.meta.token`)** — balancierte Sequenzen von `TokenTree`-Elementen
   (`Leaf(Token)` oder `Grouped(TokenGroup)`). Erzeugt durch `quote { ... }`,
   `QuoteBuilder` und `TokenStream.from_str(...)`.
2. **Reflection und opake AST-Handles (`core.meta.reflection` und `AstAccess`)**
   — strukturierte Reflection-Records (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
   `ProtocolInfo`, `TypeKind`), die von `TypeInfo` zurückgegeben werden, zusammen
   mit opaken Compiler-AST-Handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
   `Pattern`, `Statement`, `MetaBlock`), die über `AstAccess` geparst und traversiert werden.

:::info{title="Keine separate Ident-, Punct- oder *Ast-Struct-Familie"}

Bezeichner und Interpunktionszeichen sind `TokenKind`-Varianten auf `Token`
(`TokenKind.Ident(Text)` und `TokenKind.Punct(Char, Spacing)`), keine eigenständigen
Struct-Typen. Ebenso gibt es keine öffentlichen Structs `FnAst`, `TypeAst`, `BlockAst`
oder `Quotable` in `core.meta`: Verwenden Sie `Token` / `TokenStream` für Tokens,
`ToTokens` für die Token-Konvertierung, `AstAccess`-Handles (`MetaExpr`, `Item`,
`MetaBlock`, …) für geparste AST-Knoten und `core.meta.reflection` (`FunctionInfo`,
`FieldInfo`, `VariantInfo`) für strukturierte Metadaten.

:::

## `TokenStream` {#tokenstream}

`TokenStream` ist eine geordnete Sequenz von `TokenTree`-Werten mit einem
umfassenden `MetaSpan` (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Kernoperationen {#core-operations}

| Methode | Rückgabewert | Zweck |
|---------|--------------|-------|
| `TokenStream.empty()` | `TokenStream` | Leeren Stream erzeugen |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Einzelnes Blatt oder Token-Baum |
| `TokenStream.from_trees(trees)` | `TokenStream` | Eigentum an einer geordneten `List<TokenTree>` übernehmen |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Komfort-Konstruktoren für Einzel-Token-Streams |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Einen `Text`-Quellstring in Tokens lexen |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Stream-Größe und umfassender Span |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Streams konsumieren und kombinieren (unterstützt auch `+` über `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Ersten oder letzten Top-Level-Baum ausleihen |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Top-Level-Bäume in Quellreihenfolge ausleihen |
| `stream.into_trees()` | `List<TokenTree>` | Den Stream in seine Top-Level-Bäume konsumieren |
| `stream.clone()` | `TokenStream` | Tiefe Kopie des Streams und verschachtelter Gruppen samt Spans |
| `stream.to_trees()` | `List<TokenTree>` | Jeden Baum, Begrenzer, jedes Blatt und jeden Span kopieren |
| `stream.flatten()` | `List<Token>` | Alle Blatt-Tokens in Quellreihenfolge über verschachtelte Gruppen hinweg kopieren |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | An Top-Level-Baumgrenzen schneiden oder aufteilen |
| `stream.wrap(delimiter)` | `TokenStream` | Den Stream in eine `TokenGroup` einwickeln |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Top-Level-Bäume in Quellreihenfolge transformieren |
| `stream.with_span(span)` | `TokenStream` | `span` auf den Stream und seine Bäume anwenden |

### Token-Streams kombinieren {#combining-token-streams}

`TokenStream` implementiert `Add` (`a + b`) und kann direkt in
`quote { ... }` eingespleißt werden:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Text in Tokens lexen {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` führt nur
den Lexer aus. Er stoppt bei der ersten ungültigen lexikalischen Sequenz, ohne die
höhere Grammatik zu prüfen; übergeben Sie den resultierenden Stream an
`AstAccess.parse_expr` oder `AstAccess.parse_item`, um die Grammatik zu validieren:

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

## `Token`, `TokenKind` und `Spacing` {#token-tokenkind-and-spacing}

Ein Blatt in einem `TokenTree` ist ein `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // unmittelbar gefolgt von einem weiteren Interpunktionszeichen (z. B. `-` in `->`)
    | Alone;  // getrennt von nachfolgenden Tokens
```

### Konstruktoren und Zugriffsmethoden auf `Token` {#constructors-and-accessors-on-token}

| Methode | Rückgabewert | Zweck |
|---------|--------------|-------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Bezeichner-Token erzeugen |
| `Token.keyword(kw)` | `Token` | Schlüsselwort-Token erzeugen |
| `Token.literal(lit)` | `Token` | Literal-Token erzeugen |
| `Token.punct(ch, spacing)` | `Token` | Interpunktions-Token erzeugen |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Bezeichnernamen prüfen und extrahieren |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Schlüsselwort prüfen und extrahieren |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Literal-Nutzlast prüfen und ausleihen |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Interpunktion prüfen und extrahieren |
| `token.with_span(span)` | `Token` | Den `MetaSpan` des Tokens ersetzen |

Um frische hygienische Bezeichnernamen zu konstruieren, rufen Sie
`Hygiene.gensym("prefix")` oder `Hygiene.stage_unique_ident("prefix")` auf (beide
geben `Text` zurück) und verpacken das Ergebnis anschließend mit `Token.ident(...)`
oder `TokenStream.ident(...)`.

## `Literal` {#literal}

Leihen Sie die Literal-Nutzlast eines Tokens mit `token.as_literal()` aus. Die
Konstruktoren `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` und
`Literal.bool` erzeugen Standardliterale; `Literal.raw_string` und
`Literal.format_string` bewahren die Metadaten zur String-Art.

| Zugriffsmethode | Ergebnis |
|-----------------|----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (vom Literal ausgeliehen) |

Jede Zugriffsmethode gibt für andere Literal-Arten `Maybe.None` zurück. Matchen Sie
`Literal.Char(c)` und `Literal.Bool(b)` direkt für Zeichen- und boolesche
Literale. Das umschließende `Token` trägt den Quell-`MetaSpan`.

## `TokenGroup` und `Delimiter` {#tokengroup-and-delimiter}

Eine `TokenGroup` repräsentiert einen balancierten, durch Begrenzer eingeschlossenen Sub-Stream:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // Gruppierung ohne sichtbare Begrenzer

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` bewahrt die Operatorpräzedenz während der Expansion, ohne
sichtbare Klammern in Diagnosen oder formatierter Ausgabe einzuführen. Verwenden
Sie `group.delimiter()`, `group.tokens()`, `group.tokens_mut()` und
`group.into_tokens()`, um Gruppen zu inspizieren oder auszupacken.

## `AstAccess` und opake AST-Handles {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` parst `TokenStream`-Werte in opake Compiler-Handles
(`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`),
unterstützt Fehlerwiederherstellungs-Parsing (`parse_*_recovery`), AST-Traversierung
(`visit_expr`, `visit_type`, `visit_item`, `visit_all_exprs`) und Pretty-Printing
(`pretty_print`, `pretty_print_expr`, `pretty_print_type`).

Vier dieser Handle-Typen (`MetaExpr`, `core.meta.contexts.Type`, `Item` und
`Pattern`, zusammen mit `TokenStream`) implementieren `ToTokens`
(`meta fn to_tokens(&self) -> TokenStream using AstAccess`) und bewahren dabei
die ursprüngliche Token-Reihenfolge und Spans (`Statement` und `MetaBlock`
implementieren `ToTokens` nicht).

## Reflection — `TypeInfo` und `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Verwenden Sie `TypeInfo`, wenn Sie einen generischen Typparameter `T` zur
Kompilierzeit inspizieren:

| Methode | Rückgabewert |
|---------|--------------|
| `TypeInfo.name_of<T>()` | Kanonischer punktgetrennter Typname (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Unqualifizierter Typname (`Text`) |
| `TypeInfo.module_of<T>()` | Pfad des definierenden Moduls (`Text`) |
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
| `T.size` / `T.alignment` / `T.stride` | `Int` (Typeigenschaften) |

`FieldInfo` und `VariantInfo` tragen `name`, `index`, `attributes`, `doc` und
`span` sowie `has_attribute(name)` und `get_attribute(name) -> Maybe<&Attribute>`
(was das erste passende Attribut in Quellreihenfolge zurückgibt). Ein leerer
Feldname oder ein ASCII-Dezimalname identifiziert ein Tupelfeld.

`ProtocolInfo.all_methods()` leiht in Reihenfolge zuerst erforderliche Methoden und
danach bereitgestellte Methoden aus. `FunctionInfo.self_param()` leiht den Receiver
aus, sofern vorhanden, und `non_self_params()` leiht die übrigen Parameter aus.
`VariantInfo.pattern()`, `FunctionInfo.signature()` und `LifetimeParam.declaration()`
geben einen besessenen `Text` zurück.

### Constraints vor dem Emittieren prüfen {#checking-constraints-before-emitting}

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

Tokens, Attribute und Reflection-Records tragen ein `MetaSpan` aus
`core.meta.span` (zu unterscheiden von `core.tracing.data.Span`). Rufen Sie
`location()` auf, um ein `MetaSpan` in eine `SourceLocation` (Datei, Zeile, Spalte,
Offset) aufzulösen, sofern Quellinformationen verfügbar sind.

| Methode | Rückgabewert | Zweck |
|---------|--------------|-------|
| `MetaSpan.call_site()` | `MetaSpan` | Aufrufstelle des Makros |
| `MetaSpan.def_site()` | `MetaSpan` | Definitionsstelle des Makros |
| `MetaSpan.mixed_site()` | `MetaSpan` | Aufrufstellen-Position mit Definitionsstellen-Hygiene |
| `MetaSpan.synthetic()` | `MetaSpan` | Synthetischer Span ohne Quellposition |
| `span.location()` | `Maybe<SourceLocation>` | Datei, Zeile, Spalte, Offset (wenn nicht synthetisch) |
| `span.start()` / `span.end()` | `Int` | Byte-Offsets |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Byte-Breite |
| `span.join(other)` | `MetaSpan` | Kleinster umfassender Span |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Engerer halboffener Sub-Span |
| `span.source_text()` | `Maybe<Text>` | Vom Span abgedeckter Quelltext |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Bereichsprädikate |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Herkunfts-Flags |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Span-Hygiene neu markieren |

Beim Aufruf in regulärem Laufzeitcode geben die vier Site-Konstruktoren
synthetische Spans mit unterschiedlichen Hygiene-Identitäten zurück
(`call_site()`, `def_site()` und `mixed_site()` sind verschieden; `synthetic()`
teilt die Hygiene-Identität der Aufrufstelle). Für Laufzeit-Spans ohne Position
gibt `a.join(b)` einen Span mit der Hygiene von `a` zurück, und `a.subspan(0, 0)`
gibt `Maybe.Some(...)` zurück, während jedes andere Intervall `Maybe.None`
zurückgibt.

Führen Sie stets ein Pattern-Matching auf `location()` und `source_text()` durch,
da synthetische Spans keine Datei und keine Quell-Bytes besitzen:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Diagnose-Spans iterieren (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` gibt einen besessenen Schnappschuss zurück, der zuerst den
primären Span mit dem Label `Maybe.None` liefert, gefolgt von beschrifteten Spans
in Einfügereihenfolge. Eine Mutation des ursprünglichen `MultiSpan` beeinflusst
einen bestehenden Iterator nicht; verwenden Sie `into_iter()`, wenn Sie das
Eigentum übertragen möchten.

## Diagnose — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` ist die Diagnose-Schnittstelle für Meta-Funktionen:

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

Es gibt kein `abort`: Geben Sie einen Fehler aus und kehren Sie mit
`TokenStream.empty()` zurück, sodass mehrere Diagnosen in einem einzigen
Kompilierungsdurchlauf gesammelt werden können.

### Strukturierte Diagnosen (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Verwenden Sie `.warning(...)` für nicht-fatale Diagnosen und
`.suggest(message, span, replacement)` für maschinell anwendbare Code-Aktionen.

## Praxisbeispiel — Ein Token-Stream-Literal extrahieren und validieren {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Bind-Parameter-Syntax validieren (alle Fehler in einem Durchlauf sammeln).
    // Die Scope-Auflösung erfolgt später in Pass 3 bei der Typprüfung.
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

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — wann Meta-Funktionen ausgeführt werden.
- **[Makro-Arten](./macro-kinds)** — die vier Makroformen.
- **[Quote und Hygiene](./quote-and-hygiene)** — `quote { ... }` und `QuoteBuilder`.
- **[`stdlib → meta`](/de/docs/stdlib/meta)** — vollständige API-Referenz für alle
  vierzehn Meta-Kontexte.
- **[Diagnosen](./error-codes)** — Meta-Fehlercodes und Linter-Hinweise.
