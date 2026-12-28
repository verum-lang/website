---
sidebar_position: 6
title: API strumienia tokenów
description: "Typy TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag i core.meta.reflection dostarczane w bibliotece standardowej Verum."
locale: "pl"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/pl/docs/language/meta/token-api"
---

# API strumienia tokenów {#the-token-stream-api}

`quote { ... }` to deklaratywny sposób konstruowania składni. Gdy funkcja meta
musi badać napływające tokeny, manipulować zakresami (spans), odpytywać
metadane typów lub emitować strukturalną diagnostykę, korzysta z modułów
biblioteki standardowej w `core.meta`:

| Moduł | Kluczowe deklaracje |
|-------|---------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Czternaście kontekstów meta (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), nieprzezroczyste uchwyty AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) oraz `ToTokens` |

## Szybki start {#quick-start}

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

## Model danych {#the-data-model}

Metaprogramowanie bada składnię na dwóch poziomach:

1. **Drzewa tokenów (`core.meta.token`)** — zrównoważone sekwencje elementów
   `TokenTree` (`Leaf(Token)` lub `Grouped(TokenGroup)`). Tworzone przez
   `quote { ... }`, `QuoteBuilder` i `TokenStream.from_str(...)`.
2. **Refleksja i nieprzezroczyste uchwyty AST (`core.meta.reflection` i `AstAccess`)**
   — strukturalne rekordy refleksji (`FieldInfo`, `VariantInfo`,
   `FunctionInfo`, `ProtocolInfo`, `TypeKind`) zwracane przez `TypeInfo`, obok
   nieprzezroczystych uchwytów AST kompilatora (`MetaExpr`,
   `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`)
   parsowanych i odwiedzanych za pośrednictwem `AstAccess`.

:::info{title="Brak osobnej rodziny struktur Ident, Punct lub *Ast"}

Identyfikatory i interpunkcja są wariantami `TokenKind` w typie `Token`
(`TokenKind.Ident(Text)` oraz `TokenKind.Punct(Char, Spacing)`), a nie
samodzielnymi typami strukturalnymi. Podobnie w `core.meta` nie ma publicznych
struktur `FnAst`, `TypeAst`, `BlockAst` ani `Quotable`: używaj `Token` /
`TokenStream` dla tokenów, `ToTokens` do konwersji na tokeny, uchwytów
`AstAccess` (`MetaExpr`, `Item`, `MetaBlock`, …) dla sparsowanych węzłów AST
oraz `core.meta.reflection` (`FunctionInfo`, `FieldInfo`, `VariantInfo`) dla
danych strukturalnych.

:::

## `TokenStream` {#tokenstream}

`TokenStream` to uporządkowana sekwencja wartości `TokenTree` niosąca
pokrywający `MetaSpan` (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Podstawowe operacje {#core-operations}

| Metoda | Zwraca | Przeznaczenie |
|--------|--------|---------------|
| `TokenStream.empty()` | `TokenStream` | Tworzy pusty strumień |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Pojedynczy liść lub drzewo tokenów |
| `TokenStream.from_trees(trees)` | `TokenStream` | Przejmuje własność uporządkowanej listy `List<TokenTree>` |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Wygodne konstruktory strumienia jednotokenowego |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Przeprowadza analizę leksykalną napisu źródłowego `Text` na tokeny |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Rozmiar strumienia i zakres pokrywający |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Konsumuje i łączy strumienie (obsługuje też `+` przez `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Zapożycza pierwsze lub ostatnie drzewo najwyższego poziomu |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Zapożycza drzewa najwyższego poziomu w kolejności źródłowej |
| `stream.into_trees()` | `List<TokenTree>` | Konsumuje strumień do jego drzew najwyższego poziomu |
| `stream.clone()` | `TokenStream` | Tworzy głęboką kopię strumienia i zagnieżdżonych grup wraz z zakresami |
| `stream.to_trees()` | `List<TokenTree>` | Kopiuje każde drzewo, ogranicznik, liść i zakres |
| `stream.flatten()` | `List<Token>` | Kopiuje wszystkie tokeny liściowe w kolejności źródłowej przez zagnieżdżone grupy |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Wycina lub dzieli na granicach drzew najwyższego poziomu |
| `stream.wrap(delimiter)` | `TokenStream` | Opakowuje strumień w `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Przekształca drzewa najwyższego poziomu w kolejności źródłowej |
| `stream.with_span(span)` | `TokenStream` | Nakłada `span` na strumień i jego drzewa |

### Łączenie strumieni tokenów {#combining-token-streams}

`TokenStream` implementuje `Add` (`a + b`) i może być wklejany bezpośrednio
do `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Analiza leksykalna tekstu na tokeny {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` uruchamia
wyłącznie lekser. Zatrzymuje się na pierwszej nieprawidłowej sekwencji
leksykalnej, nie sprawdzając gramatyki wyższego poziomu; przekaż wynikowy
strumień do `AstAccess.parse_expr` lub `AstAccess.parse_item`, aby
zwalidować gramatykę:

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

## `Token`, `TokenKind` i `Spacing` {#token-tokenkind-and-spacing}

Liść w `TokenTree` to `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // bezpośrednio poprzedza inny znak interpunkcji (np. `-` w `->`)
    | Alone;  // oddzielony od kolejnych tokenów
```

### Konstruktory i akcesory w `Token` {#constructors-and-accessors-on-token}

| Metoda | Zwraca | Przeznaczenie |
|--------|--------|---------------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Tworzy token identyfikatora |
| `Token.keyword(kw)` | `Token` | Tworzy token słowa kluczowego |
| `Token.literal(lit)` | `Token` | Tworzy token literału |
| `Token.punct(ch, spacing)` | `Token` | Tworzy token interpunkcji |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Sprawdza i wyodrębnia nazwę identyfikatora |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Sprawdza i wyodrębnia słowo kluczowe |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Sprawdza i zapożycza ładunek literału |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Sprawdza i wyodrębnia interpunkcję |
| `token.with_span(span)` | `Token` | Zastępuje `MetaSpan` tokenu |

Aby konstruować świeże higieniczne nazwy identyfikatorów, wywołaj
`Hygiene.gensym("prefix")` lub `Hygiene.stage_unique_ident("prefix")` (obie
zwracają `Text`), a następnie opakuj przez `Token.ident(...)` lub
`TokenStream.ident(...)`.

## `Literal` {#literal}

Zapożycz ładunek literału tokenu za pomocą `token.as_literal()`. Konstruktory
`Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` oraz
`Literal.bool` tworzą standardowe literały; `Literal.raw_string` i
`Literal.format_string` zachowują metadane rodzaju napisu.

| Akcesor | Wynik |
|---------|-------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (zapożyczone z literału) |

Każdy akcesor zwraca `Maybe.None` dla innych rodzajów literałów. Dla literałów
znakowych i logicznych dopasowuj bezpośrednio warianty `Literal.Char(c)` oraz
`Literal.Bool(b)`. Otaczający `Token` niesie źródłowy `MetaSpan`.

## `TokenGroup` i `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` reprezentuje zrównoważony podstrumień ujęty w ograniczniki:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // grupowanie bez widocznych ograniczników

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` zachowuje pierwszeństwo operatorów podczas rozwijania
bez wprowadzania widocznych nawiasów w diagnostyce ani sformatowanym wyjściu.
Używaj `group.delimiter()`, `group.tokens()`, `group.tokens_mut()` oraz
`group.into_tokens()` do inspekcji lub rozpakowania grup.

## `AstAccess` i nieprzezroczyste uchwyty AST {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` parsuje wartości `TokenStream` do
nieprzezroczystych uchwytów kompilatora (`MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, `Statement`, `MetaBlock`), obsługuje parsowanie z
odzyskiwaniem po błędach (`parse_*_recovery`), odwiedzanie AST (`visit_expr`,
`visit_type`, `visit_item`, `visit_all_exprs`) oraz czytelne formatowanie
(`pretty_print`, `pretty_print_expr`, `pretty_print_type`).

Cztery z tych typów uchwytów (`MetaExpr`, `core.meta.contexts.Type`, `Item` oraz `Pattern`, obok `TokenStream`) implementują `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), zachowując oryginalną kolejność tokenów i zakresy (`Statement` oraz `MetaBlock` nie implementują `ToTokens`).

## Refleksja — `TypeInfo` i `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Używaj `TypeInfo`, gdy badasz generyczny parametr typu `T` w czasie kompilacji:

| Metoda | Zwraca |
|--------|--------|
| `TypeInfo.name_of<T>()` | Kanoniczna nazwa typu z kropkami (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Niekwalifikowana nazwa typu (`Text`) |
| `TypeInfo.module_of<T>()` | Ścieżka modułu definiującego (`Text`) |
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
| `T.size` / `T.alignment` / `T.stride` | `Int` (właściwości typu) |

`FieldInfo` i `VariantInfo` zawierają `name`, `index`, `attributes`, `doc` oraz
`span`, a także `has_attribute(name)` i
`get_attribute(name) -> Maybe<&Attribute>` (zwracające pierwszy pasujący
atrybut w kolejności źródłowej). Pusta nazwa pola lub dziesiętna nazwa ASCII
identyfikuje pole krotki.

`ProtocolInfo.all_methods()` zapożycza metody wymagane, a po nich w kolejności
metody dostarczone domyślnie. `FunctionInfo.self_param()` zapożycza odbiorcę,
gdy jest obecny, a `non_self_params()` zapożycza pozostałe parametry.
`VariantInfo.pattern()`, `FunctionInfo.signature()` oraz
`LifetimeParam.declaration()` zwracają posiadane wartości `Text`.

### Sprawdzanie ograniczeń przed emisją {#checking-constraints-before-emitting}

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

Tokeny, atrybuty i rekordy refleksji niosą `MetaSpan` z `core.meta.span`
(odrębny od `core.tracing.data.Span`). Wywołaj `location()`, aby rozwiązać
`MetaSpan` do `SourceLocation` (plik, wiersz, kolumna, przesunięcie), gdy
informacja źródłowa jest dostępna.

| Metoda | Zwraca | Przeznaczenie |
|--------|--------|---------------|
| `MetaSpan.call_site()` | `MetaSpan` | Miejsce wywołania makra |
| `MetaSpan.def_site()` | `MetaSpan` | Miejsce definicji makra |
| `MetaSpan.mixed_site()` | `MetaSpan` | Położenie miejsca wywołania z higieną miejsca definicji |
| `MetaSpan.synthetic()` | `MetaSpan` | Syntetyczny zakres bez pozycji źródłowej |
| `span.location()` | `Maybe<SourceLocation>` | Plik, wiersz, kolumna, przesunięcie (gdy niesyntetyczny) |
| `span.start()` / `span.end()` | `Int` | Przesunięcia bajtowe |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Szerokość w bajtach |
| `span.join(other)` | `MetaSpan` | Najmniejszy zakres pokrywający |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Węższy półotwarty podzakres |
| `span.source_text()` | `Maybe<Text>` | Tekst źródłowy objęty zakresem |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Predykaty przedziałów |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Flagi pochodzenia |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Ponowne oznaczenie higieny zakresu |

Po wywołaniu w zwykłym kodzie czasu wykonania cztery konstruktory miejsc
zwracają syntetyczne zakresy o odrębnych tożsamościach higieny (`call_site()`,
`def_site()` i `mixed_site()` są odrębne; `synthetic()` współdzieli tożsamość
higieny miejsca wywołania). Dla bezlokalizacyjnych zakresów czasu wykonania
`a.join(b)` zwraca zakres z higieną `a`, a `a.subspan(0, 0)` zwraca
`Maybe.Some(...)`, podczas gdy każdy inny przedział zwraca `Maybe.None`.

Zawsze dopasowuj wzorcem wyniki `location()` i `source_text()`, ponieważ
zakresy syntetyczne nie mają pliku ani bajtów źródłowych:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Iterowanie po zakresach diagnostycznych (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` zwraca posiadaną migawkę dającą najpierw główny zakres z
etykietą `Maybe.None`, a następnie zakresy z etykietami w kolejności
wstawiania. Mutowanie oryginalnego `MultiSpan` nie wpływa na istniejący
iterator; użyj `into_iter()`, gdy przekazujesz własność.

## Diagnostyka — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` to interfejs diagnostyczny dla funkcji meta:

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

Nie ma funkcji `abort`: wyemituj błąd i zwróć `TokenStream.empty()`, aby w
jednym przebiegu kompilacji mogło zgromadzić się wiele komunikatów
diagnostycznych.

### Diagnostyka strukturalna (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Użyj `.warning(...)` dla diagnostyki niekrytycznej oraz
`.suggest(message, span, replacement)` dla automatycznie aplikowalnych akcji
kodu.

## Praktyczny przykład — wyodrębnianie i walidacja literału ze strumienia tokenów {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Waliduj składnię parametrów wiązanych (wszystkie błędy zbierane w jednym przebiegu).
    // Rozwiązywanie zakresów następuje później w przebiegu 3 sprawdzania typów.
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

## Zobacz także {#see-also}

- **[Model kompilacji](./compilation-model)** — kiedy uruchamiają się funkcje
  meta.
- **[Rodzaje makr](./macro-kinds)** — cztery formy makr.
- **[Cytowanie i higiena](./quote-and-hygiene)** — `quote { ... }` i
  `QuoteBuilder`.
- **[`stdlib → meta`](/pl/docs/stdlib/meta)** — kompletna dokumentacja API
  wszystkich czternastu kontekstów meta.
- **[Diagnostyka](./error-codes)** — kody błędów meta i zalecenia lintera.
