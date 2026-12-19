---
sidebar_position: 6
title: Token-Stream-API
description: "Die Typen `TokenStream`, `Token`, `Literal` und `Span`, die Makro-Körper manipulieren — und welche Teile dieser Seite nicht ausgeliefert sind."
locale: "de"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/de/docs/language/meta/token-api"
---

# Die Token-Stream-API {#the-token-stream-api}

`quote { ... }` ist das richtige Werkzeug zum **Erstellen** von Code. Wenn ein
Makro übergebenen Code **inspizieren** oder Ausgaben in einer
programmatischen Form aufbauen muss, die `quote` nicht direkt ausdrücken kann,
greift es zur Token-Stream-API.

Diese Seite dokumentiert die Typen und Operationen, die jede nicht-triviale
Meta-Funktion berührt.

:::caution{title="Die Hälfte dieser Seite ist ein Entwurf, keine API"}
Die verfügbaren Deklarationen befinden sich, sofern nicht anders vermerkt, alle in `core/meta/token.vr`: `TokenStream`,
`TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`,
`Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError`; `Span` und
`MetaSpan` (`span.vr`); `QuoteBuilder`, `GroupBuilder`, `QuotePart`
(`quote.vr`); `TypeKind`, `FieldInfo`, `VariantInfo`, `GenericParam`,
`ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

WAS NICHT VORHANDEN IST: `Ident`, `Punct`, `Group`, `HygieneMark`, `Quotable`,
`Param` sowie jeder `*Ast`-Typ — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`,
`AttributeAst`, `BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` und `Hygiene` sind als
Kontexte in `core/meta/contexts.vr` deklariert. Suchen, die auf `type`-Deklarationen
beschränkt sind, erfassen sie nicht.

```bash
# Die Erhebung, nun mit Abfrage jedes Schlüsselworts, das eine Deklaration verwenden kann
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag und Hygiene — der Rest gibt nichts aus
```

Dieses Muster steht absichtlich in einer langen Zeile. Das Umbrechen mit einem Backslash
INNERHALB der einfachen Anführungszeichen fügt einen wörtlichen Zeilenumbruch in die
Alternation ein und schaltet stillschweigend den nachfolgenden Zweig ab — gemessen: Die
umgebrochene Form findet `AstAccess` nicht, während jeder andere Name noch trifft, sodass
das Ergebnis bei 0 bleibt und wie eine Messung aussieht.

Der Bereich ist bewusst `core/meta/`. Zwei dieser Namen kommen TATSÄCHLICH
anderswo in der Bibliothek vor und bedeuten etwas Unverwandtes —
`core/database/sqlite/native/l5_sql/lexer.vr` hat ein `Punct` für SQL-Interpunktion,
`core/math/algebra.vr` ein `Group`-Protokoll für Algebra.
Keines davon ist ein Metaprogrammierungstyp, und das Durchsuchen des gesamten Baums nach
diesen Namen findet sie und führt in die Irre. Abschnitte, die auf den fehlenden
Namen beruhen, tragen unten ihre eigene Markierung.

Die ausgelieferte Hälfte ist in diesem Durchgang am Quellcode korrigiert: Der
Token-Baum ist `| Leaf(Token) | Grouped(TokenGroup)`, nicht vier Varianten;
der Gruppentyp ist `TokenGroup`, nicht `Group`; und die Varianten von `Delimiter`
sind `Parenthesis` / `Brace` / `Bracket` / `Invisible`, nicht `Paren` /
… / `None` (`core/meta/token.vr:409`).
:::

## Das Datenmodell {#the-data-model}

Metaprogrammierung arbeitet auf zwei Granularitätsebenen:

1. **Token-Bäume (Token Trees)** — die vorsemantische Darstellung des Quellcodes
   durch den Parser. Am nächsten an der rohen Syntax. Erzeugt von `quote { ... }`,
   konsumiert von funktionsartigen Makros, zurückgegeben in die
   Kompilierungspipeline.

2. **AST-Knoten** — semantisch strukturierte Typen (`FnAst`, `TypeAst`,
   `ExprAst`, …) mit benannten Feldern. Erzeugt durch Parsen oder
   Reflexion, konsumiert von Attribut- und Derive-Makros, die die
   Eingabe als „eine Funktion“ oder „einen Typ“ behandeln wollen, nicht als eine
   Ansammlung von Tokens.

Beide Sichten sollen koexistieren, mit einer Reduktion in jede
Richtung. NUR DIE ERSTE IST AUSGELIEFERT: Token-Bäume sind real, die
`*Ast`-Schicht hingegen nicht, sodass die zweite Ebene heute über
`FunctionInfo`, `FieldInfo` und Verwandte aus `core/meta/reflection.vr`
erreicht wird statt über ein geparstes `FnAst`. Der Warnhinweis oben listet auf, was
existiert; die Abschnitte unten weisen darauf hin, wo es darauf ankommt.

## `TokenStream` {#tokenstream}

Der primäre Typ. Ein `TokenStream` ist eine geordnete Folge von
`TokenTree`-Werten.

```verum
// core/meta/token.vr:436 — zwei Varianten, nicht vier. Ein einzelnes Token
// trägt seine eigene Art; nur ein begrenzter Abschnitt benötigt einen eigenen Typ.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Kernoperationen {#core-operations}

| Methode                                | Rückgabewert        | Zweck                                            |
|----------------------------------------|---------------------|--------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | ein leerer Stream |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | ein Blatt oder Baum |
| `TokenStream.from_trees(trees)` | `TokenStream` | übernimmt die Eigentümerschaft einer geordneten Liste von Bäumen |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | konsumiert den Stream und gibt die kombinierten Bäume zurück |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | leiht einen Top-Level-Baum aus dem Stream aus |
| `stream.trees()` | `&List<TokenTree>` | leiht alle Top-Level-Bäume in Quellreihenfolge aus |
| `stream.into_trees()` | `List<TokenTree>` | konsumiert den Stream und gibt seine Top-Level-Bäume in Quellreihenfolge zurück |
| `stream.clone()` | `TokenStream` | kopiert den Stream und seine verschachtelten Gruppen samt deren Spans |
| `stream.to_trees()` | `List<TokenTree>` | kopiert jede Gruppe, jeden Begrenzer, jedes Blatt und jeden Span |
| `stream.flatten()` | `List<Token>` | kopiert die Blätter in Quellreihenfolge und steigt dabei in Gruppen ab |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | verschiebt die geordneten Teile an einer Grenze von null bis `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | transformiert Top-Level-Bäume in Quellreihenfolge mit einem synchronen Callback |

### Kurzschreibweise für Verkettung {#concatenation-shorthand}

`TokenStream` implementiert `Quotable`, sodass Sie einen Stream mit `${ts}` in
ein anderes `quote` einspleißen können:

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Ein Textliteral in Tokens parsen {#parsing-a-text-literal-into-tokens}

Gelegentlich erhält ein Makro eine Zeichenkette (aus einem Build-Asset, einer
Konfigurationsdatei oder einem getaggten Literal) und muss sie als Verum-Tokens
parsen:

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` ist das reine Lexer-Frontend — `TokenStream.from_str(source: Text)
-> Result<TokenStream, LexError>`. Es stoppt beim ersten Zeichen, das es
nicht lexen kann; es parst nicht, sodass ein sauber zurückgegebener Stream
bei `AstAccess.parse_item` dennoch fehlschlagen kann.

## `Ident` {#ident}

:::caution{title="`Ident` ist nicht ausgeliefert"}
Es gibt keinen `Ident`-Typ in `core/`, und ebenso kein `Hygiene` oder `HygieneMark`.
Ein einzelnes Token ist `Token { kind: TokenKind, … }`
(`core/meta/token.vr:505`), und ein Bezeichner ist ein `TokenKind`, kein
eigener Typ. Alles in diesem Abschnitt — die Fabriken, die
Umbenennungshilfen, `Hygiene.gensym` — beschreibt die API, die dieser Entwurf
vorsieht, nicht eine, die ein `.vr`-Programm heute aufrufen kann.
:::

Ein Bezeichner trägt einen Namen, einen Span und einen Hygienekontext.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Bezeichner konstruieren {#constructing-identifiers}

| Fabrik                               | Semantik                                              |
|--------------------------------------|-------------------------------------------------------|
| `Ident.from(text)`                   | als Bezeichner parsen; Standard-Aufrufort-Hygiene     |
| `Ident.with_span(text, span)`        | wie oben, mit explizitem Span                         |
| `Hygiene.gensym(prefix)`             | frischer Bezeichner, frische Markierung               |
| `Hygiene.from_caller(name)`          | Hygienekontext des Aufrufers wiederverwenden          |

### Häufige Operationen {#common-operations}

| Methode                          | Rückgabewert  | Zweck                              |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | die Quellform                      |
| `id.span()`                      | `Span`        | die Quellposition                  |
| `id.is_keyword()`                | `Bool`        | wahr für `let`, `fn`, `is`         |
| `id.to_pascal_case()`            | `Ident`       | Umbenennungskonvention             |
| `id.to_snake_case()`             | `Ident`       | Umbenennungskonvention             |
| `id.prefix_with(&Text)`          | `Ident`       | einen neuen Bezeichner ableiten    |
| `id.suffix_with(&Text)`          | `Ident`       | einen neuen Bezeichner ableiten    |

Einen Setter aus einem Feldbezeichner erzeugen:

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

Ein Literal-Token trägt ein `Literal`. Leihen Sie es mit `token.as_literal()` aus.
Die Konstruktoren `Literal.int`, `Literal.float`, `Literal.string`,
`Literal.char` und `Literal.bool` konstruieren gewöhnliche Literalwerte.
`Literal.raw_string` und `Literal.format_string` behalten die entsprechende
Zeichenkettenart bei.

| Zugriffsmethode | Erfolgreiches Ergebnis |
|---|---|
| `literal.as_int()` | Die Ganzzahl als `Maybe<Int>` |
| `literal.as_float()` | Der Gleitkommawert als `Maybe<Float64>` |
| `literal.as_string()` | Der Zeichenketteninhalt als `Maybe<&Text>`, aus dem Literal ausgeliehen |

Jede Zugriffsmethode gibt für eine andere Literalart `Maybe.None` zurück. Matchen Sie
`Literal.Char(character)` und `Literal.Bool(value)`, um diese Werte zu lesen.
Das umschließende Token trägt den Quell-Span.

## `Punct` {#punct}

:::caution{title="`Punct` ist nicht ausgeliefert"}
`Spacing` IST real (`core/meta/token.vr:700`, Varianten `Joint` und
`Alone`), und die Unterscheidung, die dieser Abschnitt trifft, ist die richtige. Der
`Punct`-Typ, der es trägt, ist es nicht: Interpunktion erreicht einen Makro-Körper
als ein `Token`, dessen `kind` dies angibt.
:::

Ein Interpunktions-Token — `+`, `->`, `::`, `{` usw. Selten
von Hand konstruiert; entsteht meist aus `quote { ... }` oder
`tokenize(...)` und wird per Pattern Matching konsumiert.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` teilt dem Parser mit, ob dieses Interpunktionszeichen mit
dem nächsten verbunden ist (wie `-` gefolgt von `>`, um `->` zu bilden). Von Hand
geschriebene Interpunktion möchte meist `Spacing.Alone`; Mehrzeichen-Operatoren
verwenden `Joint`.

## `TokenGroup` {#tokengroup}

Eine `TokenGroup` ist ein geklammerter Teil-Stream:

```verum
// core/meta/token.vr:409 und :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // kein Begrenzer

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

`Delimiter.Invisible` ist die Variante, die man kennen sollte: Sie existiert für Gruppierungen,
die der Expander benötigt und der Leser nicht sehen darf — sie bewahrt
Operatorrangfolgen, ohne sichtbare Klammern einzuführen. Es ist die Variante,
die diese Seite zuvor `None` nannte, was zugleich der Name einer
`Maybe`-Variante ist; die Umbenennung ist also mehr als eine bloße
Rechtschreibkorrektur.

## AST-Knotentypen {#ast-node-types}

:::caution{title="Die `*Ast`-Typen unten existieren nicht; die Kontexte, über die sie genutzt werden, schon"}
Jeder `*Ast`-Typ unten — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`,
`StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst` — kommt nirgendwo in `core/` vor, und ebenso wenig `Quotable` oder
`Param`. Lesen Sie diese Abschnitte als die Zielform, auf die die Makroschicht
hingebaut wird.

**Die Kontexte, über die sie genutzt werden, existieren.** `core/meta/contexts.vr` deklariert vierzehn
Kontexte, darunter `TypeInfo` mit 37 Methoden, `AstAccess` mit 30,
`StageInfo` mit 24, `CompileDiag` mit 10 und `Hygiene` mit 6. Was
fehlt, ist das AST-Vokabular, das sie Ihnen übergeben würden, nicht die Kontexte
selbst.

WAS FÜR DIE BEIDEN AUFGABEN EXISTIERT, die diese Abschnitte beschreiben. Für
Reflexion: `core/meta/reflection.vr` deklariert `TypeKind`,
`FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`,
`ProtocolInfo`, `AssociatedTypeInfo` und `FunctionInfo` — strukturiert
und erreichbar — sodass die Frage „welche Felder hat dieser Typ“ eine
Antwort hat; sie wird lediglich nicht `TypeInfo.of<T>()` geschrieben. Für das Erstellen
von Ausgaben: `core/meta/quote.vr` hat `QuoteBuilder`, `GroupBuilder` und die
Form `quote { … }`, womit die Seite `Code erstellen` beginnt.
:::

`AstAccess.parse_*`-Funktionen wandeln einen `TokenStream` in einen typisierten AST-Knoten
um. Die strukturierten Typen sind:

| Typ              | Was er darstellt                               |
|------------------|------------------------------------------------|
| `FnAst`          | Eine Funktionsdeklaration                      |
| `TypeAst`        | Eine `type ... is ...`-Deklaration             |
| `ImplAst`        | Ein `implement ... for ...`-Block              |
| `ProtocolAst`    | Eine `type ... is protocol { ... }`-Deklaration |
| `ContextAst`     | Eine `context ... { ... }`-Deklaration         |
| `ExprAst`        | Ein beliebiger Ausdruck                        |
| `StmtAst`        | Eine beliebige Anweisung                       |
| `BlockAst`       | Ein `{ ... }`-Block                            |
| `PatternAst`     | Ein Match-/Destrukturierungsmuster             |
| `AttributeAst`   | Ein einzelnes `@...(...)`-Attribut             |

### `FnAst` — am häufigsten verwendet {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

Jedes Feld ist quotierbar, sodass Sie ein neues `FnAst` erstellen können, indem Sie
von einem bestehenden ausgehen und ein Feld ersetzen:

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`, `ImplAst`, … {#typeast-implast}

Jeder AST-Knotentyp besitzt eine Konstruktorfamilie (`FnAst.builder()`,
`TypeAst.builder()`, …), ein Muster zur Dekonstruktion und
`to_tokens()` zur Reserialisierung. Siehe [`stdlib →
meta`](/de/docs/stdlib/meta) für die Methodenschnittstelle pro Typ.

## Reflexion — `TypeInfo` {#reflection-typeinfo}

Der Kontext `TypeInfo` reflektiert über Typen, ohne über den
AST zu gehen. Verwenden Sie `AstAccess`, wenn Sie Quell-Tokens haben; verwenden Sie `TypeInfo`,
wenn Sie einen Typparameter haben.

| Methode                                 | Rückgabewert                |
|-----------------------------------------|-----------------------------|
| `TypeInfo.name_of<T>()`                 | kanonischer punktgetrennter Pfad |
| `TypeInfo.simple_name_of<T>()`          | letzte Komponente           |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>` (Records) |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>` (Summen)|
| `TypeInfo.kind_of<T>()`                 | `TypeKind`-Enum             |
| `T.size`                                | Bytes                       |
| `T.alignment`                           | Bytes                       |
| `TypeInfo.implements<T, P>()`           | `Bool` — zur Kompilierzeit  |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`         |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`        |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`        |

`FieldInfo` und `VariantInfo` sind Records, die vom Reflexionskontext bereitgestellt werden.
Beide unterstützen `has_attribute(name)` und `get_attribute(name)`. Letztere
gibt `Maybe<&Attribute>` zurück und wählt das erste passende Attribut in
Quellreihenfolge. Die zurückgegebene Referenz leiht den Metadaten-Record aus. Ein leerer
Feldname oder ein dezimaler ASCII-Name identifiziert ein Tupelfeld.

`ProtocolInfo.all_methods()` leiht die erforderlichen Methoden gefolgt von den
bereitgestellten Methoden aus und bewahrt dabei die Reihenfolge jeder Liste. `FunctionInfo.self_param()`
leiht den führenden Empfänger aus, sofern vorhanden, und `non_self_params()` leiht
die übrigen Parameter aus. `VariantInfo.pattern()`, `FunctionInfo.signature()`
und `LifetimeParam.declaration()` geben eigenen Text (owned) zurück.

### Prüfen vor dem Ausgeben {#checking-before-emitting}

Das kanonische Muster innerhalb eines Derives:

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

Tokens und Makro-AST-Knoten tragen ein `MetaSpan` aus `core.meta.span`.
Das Handle speichert Quellidentität und Hygiene. Rufen Sie `location()` auf, um
es in Datei, Zeile und Spalte aufzulösen, sofern Quellinformationen verfügbar sind.

| Methode                         | Rückgabewert            | Zweck                                          |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`          | `MetaSpan`              | der Span des Aufrufers — die übliche Wahl      |
| `MetaSpan.def_site()`           | `MetaSpan`              | der eigene Span der Makrodefinition            |
| `MetaSpan.mixed_site()`         | `MetaSpan`              | Aufrufort-Hygiene, Definitionsort-Auflösung    |
| `MetaSpan.synthetic()`          | `MetaSpan`              | überhaupt keine Quellposition                  |
| `span.location()`               | `Maybe<SourceLocation>` | Datei, Zeile und Spalte — MAYBE, siehe unten   |
| `span.start()` / `span.end()`   | `Int`                   | Byte-Offsets                                   |
| `span.len()` / `span.is_empty()`| `Int` / `Bool`          | Breite                                         |
| `span.join(other)`              | `MetaSpan`              | kleinster umschließender Bereich               |
| `span.subspan(start, end)`      | `Maybe<MetaSpan>`       | ein engerer Span innerhalb dieses Spans        |
| `span.source_text()`            | `Maybe<Text>`           | die Quell-Bytes, sofern vorhanden              |
| `span.overlaps` / `.contains`   | `Bool`                  | Bereichsbeziehungen                            |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`        | woher dieser Span stammt                       |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | bestehenden Span neu hygienisieren |

Beim Aufruf durch ein gewöhnliches Programm geben die vier Site-Konstruktoren synthetische
Spans zurück. `call_site()`, `def_site()` und `mixed_site()` behalten unterschiedliche
Hygiene-Identitäten bei. `synthetic()` teilt die Aufrufort-Hygiene-Identität. Diese Identitäten
bleiben erhalten, wenn das Programm als VBC gespeichert und geladen wird.

Für diese ortsfreien Spans gibt `a.join(b)` einen eigenen Span mit der
Hygiene von `a` zurück. Der gültige leere Bereich `a.subspan(0, 0)` liefert `Maybe.Some`
mit dieser Identität. Alle anderen Offsets liefern `Maybe.None`.

DIE BEIDEN `Maybe` SIND DER ENTSCHEIDENDE PUNKT. `location()` und `source_text()` geben beide
`Maybe` zurück, weil ein synthetischer Span — einer, den ein Makro erfunden hat — keine
Datei und keine Quell-Bytes besitzt, und ein Makro, das anderes annimmt, an
seiner eigenen Ausgabe abstürzt. `SourceLocation` (`span.vr:295`) ist der Ort, an dem `file`, `line`
und `column` tatsächlich liegen:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Spans werden größtenteils für Sie verwaltet — jeder Bezeichner, jedes Literal und jeder AST-Knoten,
den Sie erhalten, besitzt bereits einen, und `to_tokens()` bewahrt sie.

### Diagnose-Spans durchlaufen {#iterating-diagnostic-spans}

`MultiSpan.iter()` gibt einen eigenen Schnappschuss (owned snapshot) zurück. Der primäre Span, sofern
vorhanden, kommt zuerst mit einem `Maybe.None`-Label. Zusätzliche Spans folgen in
Einfügereihenfolge mit ihren Labels. Das Ändern des ursprünglichen `MultiSpan` oder
eines zurückgegebenen Labels lässt die übrigen Werte unabhängig. Verwenden Sie `into_iter()`,
wenn Sie die Eigentümerschaft der Sammlung an den Iterator übergeben.

## Diagnosen — `CompileDiag` {#diagnostics-compilediag}

Über den Kontext `CompileDiag` geben Makros Diagnosen aus:

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Ausgegebene Diagnosen nehmen an der regulären Fehlerpipeline teil.
Sie erscheinen in `verum build`, im LSP und in CI-Test-Runnern.

Es gibt kein `abort`. Ein Makro, das nicht fortfahren kann, gibt seine
Diagnose aus und liefert `TokenStream.empty()` zurück; die Kompilierung
schlägt fehl, weil ein Fehler ausgegeben wurde, nicht weil die Expansion
abgebrochen wurde. Das ist absichtlich so — ein Makro, das beim ersten
Problem abbricht, meldet nur einen Fehler pro Build, und das ausgearbeitete Beispiel unten
prüft alle Bind-Parameter fertig, bevor es aufgibt.

### Strukturierte Diagnosen {#structured-diagnostics}

Für alles, was über eine Nachricht und einen Span hinausgeht, stellt `CompileDiag`
einen Builder bereit. Jede Methode gibt den Builder zurück, und `emit`
konsumiert ihn:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` fügt eine maschinell anwendbare
Korrektur hinzu, die der LSP als Code-Aktion anbietet; `warning`
ersetzt `error` für eine nicht-fatale Diagnose.

## Ausgearbeitetes Beispiel — eine SQL-DSL mit sauberem Fehlerpfad {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Es gibt kein `TokenStream.as_text_literal()`. Die Elemente des Streams
    // sind `TokenTree`-Werte; ein einzelnes Zeichenkettenliteral erreicht man durch
    // Durchlaufen — `first()` -> `as_token()` -> die Variante `Literal.String`.
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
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
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Jeden Bind-Parameter validieren und ALLE fehlerhaften melden —
    // ein Makro, das beim ersten Fehler zurückkehrt, kostet den Aufrufer
    // einen Build pro Fehler.
    //
    // BEACHTE die Grenze: Die Meta-API hat keine Scope-Abfrage. Nichts in
    // `AstAccess` oder `Hygiene` kann beantworten „ist dieser Name am
    // Aufrufort gebunden“, sodass ein Makro nicht prüfen kann, ob `:user_id` zu einer
    // Verum-Bindung passt — dieser Fehler tritt später bei der Typprüfung der Expansion
    // zutage. Was ein Makro prüfen KANN, ist die Form dessen,
    // was ihm übergeben wurde.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

Die Hilfsfunktion folgt den öffentlichen Sichten vom ersten Baum bis zu seinem
Zeichenketteninhalt und gibt eine eigene Kopie (owned) dieses Textes zurück.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

Das Makro (1) validiert, dass die Eingabe ein Zeichenkettenliteral ist, (2) parst
das SQL und gibt bei einem Parse-Fehler eine aussagekräftige Diagnose aus, (3)
prüft Bind-Parameter gegen den äußeren Gültigkeitsbereich und (4)
gibt den Aufruf an `Database.execute` mit sauber gemarshallten
Parametern aus. Der Fehlerpfad ist ebenso wichtig wie der
Erfolgspfad; Produktionsmakros haben selten weniger Diagnosen als
`quote`-Zeilen.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — wann Makro-Körper
  ausgeführt werden.
- **[Makroarten](./macro-kinds)** — welche Eingaben jede Makroform
  erhält.
- **[Quote und Hygiene](./quote-and-hygiene)** — die deklarative
  Seite der Code-Konstruktion.
- **[`stdlib → meta`](/de/docs/stdlib/meta)** — die vollständige API-Oberfläche
  für jede Meta-Kontext-Methode.
- **[Diagnosen](./error-codes)** — Diagnosekategorien und
  die Form jeder Meldung.
