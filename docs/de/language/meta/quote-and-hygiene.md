---
sidebar_position: 4
title: "Quote, Splice und Hygiene"
description: 'Die Vorlagensprache quote { ... }, Splice-Formen, QuoteBuilder und die Sets-of-Scopes-Hygiene.'
locale: "de"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/de/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, Splicing und Hygiene {#quote-splicing-and-hygiene}

Verum stellt zwei Möglichkeiten zur Codekonstruktion zur Kompilierzeit bereit:
die deklarative `quote { ... }`-Vorlage (die primäre Form innerhalb von
`meta fn`-Rümpfen) und die imperative `QuoteBuilder`- / `TokenStream`-API
(behandelt in [Aufbau von Token-Streams](#building-token-streams) und
[Token-Stream-API](./token-api)).

Diese Seite erklärt das Quoting, jeden Splice-Operator in `grammar/verum.ebnf`
und das **Sets-of-Scopes-Hygienemodell**, das versehentliches Name-Capturing
verhindert.

## Schnellstart {#quick-start}

Erfassen Sie die Tokenschreibweise eines Bezeichners zur Kompilierzeit mit
`@stringify(...)` zusammen mit einer `@const`-Berechnung zur Kompilierzeit:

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

## `quote { ... }` — ein Token-Stream-Ausdruck {#quote-a-token-stream-expression}

`quote { tokens }` wertet zu einem `TokenStream` aus, der den balancierten
Token-Tree innerhalb der geschweiften Klammern enthält. Quotierte Tokens werden
zur Quote-Zeit syntaktisch als balancierter Token-Tree geprüft und nach der
Expansion an der Splice-Stelle typgeprüft:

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

### Multi-Token-Quotes {#multi-token-quotes}

Ein Quote kann jede grammatische Einheit erzeugen, die an seiner
Ziel-Splice-Stelle gültig ist:

- **Ausdrucks-Quote**: `quote { x + 1 }`
- **Anweisungs-Quote**: `quote { let y = f(); }`
- **Element-Quote**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Block-Quote**: `quote { { let a = 1; a + 1 } }`

Fehlerhafte Quote-Syntax oder nicht zusammenpassende Splice-Formen lösen
`M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) oder `M409` (`RepetitionMismatch`) aus.

## Splice-Formen {#splice-forms}

Die Grammatik (`grammar/verum.ebnf` `quote_expr`) definiert fünf
Splice-Konstrukte innerhalb von `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — Ausdrucks-Splice {#expr-expression-splice}

Wertet `expr` zur Kompilierzeit aus und splicet die resultierenden Tokens in das
umgebende Quote. Akzeptiert `TokenStream`, `Token`, Literale oder Werte, die
`ToTokens` implementieren:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // splicet das Literal 42
}
```

Vier vom Compiler bereitgestellte AST-Handles (`MetaExpr`, `core.meta.contexts.Type`,
`Item` und `Pattern`, neben `TokenStream`) implementieren `ToTokens` (`Statement`
und `MetaBlock` implementieren `ToTokens` nicht). Der Aufruf von `to_tokens()`
bewahrt Token-Reihenfolge und Quelltextspannen (Hinweis: Schreiben Sie das
Typ-Syntax-Handle als `core.meta.contexts.Type`, da bloßes `Type` ein Universum
bezeichnet):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — Bezeichner-Kurzform {#var-identifier-shorthand}

Kurzform für `${var}`, wenn eine einzelne Variablenbindung gesplicet wird:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Verwenden Sie `${expr}` immer dann, wenn Sie zusammengesetzte Ausdrücke,
Feldzugriffe oder Methodenaufrufe splicen.

### `$[for pattern in iter { ... }]` — Wiederholung {#for-pattern-in-iter-repetition}

Wiederholt eine quotierte Vorlage über eine an einen bloßen Bezeichner gebundene
Kompilierzeit-Liste (`iter` muss ein Bezeichner sein, kein Methodenaufruf wie
`fields.iter()`, und der `{ ... }`-Rumpf expandiert als rohe quotierte
Token-Trees statt als Stufe-1-Anweisungen):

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

Wenn Sie explizite Trennzeichen zwischen wiederholten Streams benötigen (etwa
Kommas in einer Argumentliste), erstellen Sie eine `List<TokenStream>` und
kombinieren Sie sie mit `core.meta.quote.join_with(streams, sep)`.

### Bedingte Ausgabe {#conditional-emission}

`quote` führt keine separate `$[if ...]`-Syntax ein. Berechnen Sie bedingte
Fragmente mit gewöhnlichen Verum-`if`-Ausdrücken und splicen Sie den
resultierenden `TokenStream`:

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

### `$$var`, `$(stage N){ expr }` und `lift(expr)` — mehrstufige Splices {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` zielt auf eine explizite niedrigere Stufe `M` (stets strikt
kleiner als die umgebende Stufe — zum Beispiel `quote(1) { ... }` innerhalb von
`meta(2) fn` und `quote(2) { ... }` innerhalb von `meta(3) fn`). Innerhalb
verschachtelter Quotes gilt:

- `$var` splicet in das unmittelbar umgebende Quote (Stufe `N - 1`).
- `$$var` überschreitet eine äußere Quote-Grenze (Stufe `N - 2`); `$$$var`
  überschreitet zwei und so weiter.
- `$(stage N){ expr }` wertet `expr` explizit auf Stufe `N` aus.
- `lift(expr)` hebt einen Kompilierzeitwert auf der aktuellen Stufe in Tokens.

Siehe [Mehrstufiges Quoting](./staging) für vollständige Beispiele und
Stufenarithmetik.

## Aufbau von Token-Streams {#building-token-streams}

`core.meta.quote.QuoteBuilder` konstruiert Token-Streams programmatisch.
Verwenden Sie `ident` für Namen und `keyword` für eine Quellschreibweise, die
durch `core.meta.token.Keyword` repräsentiert wird. Schreibweisen sind
groß-/kleinschreibungssensitiv: `"fn"`, `"Some"` und `"mount"` erzeugen
unterschiedliche Schlüsselwort-Tokens. `Keyword.from_name(&name)` gibt für eine
unbekannte Schreibweise `Maybe.None` zurück; die direkte Übergabe einer
unbekannten Schreibweise an `QuoteBuilder.keyword` löst eine Panic aus.

`new_spanned(span)` und `with_span(span)` setzen den `MetaSpan` für neu
ausgegebene Blätter und Gruppenbegrenzer. `splice(stream)` bewahrt die
übergebenen Trees und ihre ursprünglichen Spannen. `operator("->")` gibt zwei
Satzzeichen-Tokens mit `Spacing.Joint` beim ersten und `Spacing.Alone` beim
zweiten aus.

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

`core.meta.quote.join_with(streams, separator)` fügt eine Kopie des
Trennzeichens zwischen benachbarte Streams ein und bewahrt dabei
Gruppengrenzen. Bei einer leeren Liste wird `TokenStream.empty()` zurückgegeben;
ein Singleton behält seine ursprünglichen Tokens.

Zur Kompilierzeit konvertiert `QuoteBuilder.interpolate` ein `T: ToTokens` über
`to_tokens()` und splicet den resultierenden Stream. `QuoteBuilder.join` nimmt
eine `List<T>` mit derselben Einschränkung entgegen und gibt Trennzeichen-Satzzeichen
zwischen Elementen aus. Beide Methoden erfordern den Kontext `AstAccess`.

## Das Hygienemodell {#the-hygiene-model}

Verum implementiert **Sets-of-Scopes-Hygiene**
(`crates/verum_compiler/src/hygiene/`): Jeder Bezeichner trägt eine Menge
opaker Gültigkeitsbereichs-Markierungen (`ScopeSet` / `SyntaxContext`). Die
Auflösung wählt jene Bindung aus, deren Scope-Menge eine Teilmenge der
Scope-Menge der Referenz ist, und bevorzugt dabei die spezifischste
Übereinstimmung.

### Markierungen verhindern versehentliches Capturing {#marks-prevent-accidental-capture}

Jede Quote-Expansion prägt eine frische Markierung. Bindungen, die innerhalb
eines Quote eingeführt werden, tragen diese Markierung und können nicht mit
Bindungen im Aufrufercode kollidieren:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // Das `y` des Makros und das `y` des Aufrufers tragen unterschiedliche Scope-Mengen;
    // das `y` des Aufrufers bleibt 100.
}
```

### Gesplicete Bezeichner behalten Aufrufer-Markierungen {#spliced-identifiers-keep-caller-marks}

Wenn ein Aufrufer einen Bezeichner an ein Makro übergibt und das Makro ihn über
`$name` oder `${name}` splicet, behält der Bezeichner die Scope-Menge seines
Ursprungs, sodass er weiterhin zur Bindung des Aufrufers aufgelöst wird:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Hygieneverletzungen {#hygiene-violations}

Nach der Splice-Ersetzung prüft der Compiler die expandierten Tokens erneut auf
Hygieneverletzungen (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`,
`M408` `CaptureNotDeclared`). Wenn ein Makro auf eine Bindung eines Aufrufers
verweisen muss, nehmen Sie diese explizit als Parameter entgegen und splicen
Sie sie, statt sie implizit innerhalb von `quote` zu benennen.

### `Hygiene.gensym` {#hygiene-gensym}

Wenn ein Quote temporäre Variablen oder Labels einführt, die über Aufrufe hinweg
eindeutig bleiben müssen, fordern Sie frische Namen vom `Hygiene`-Kontext an:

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

`Hygiene.gensym(base)` gibt einen eindeutigen `Text`-Namen zurück, der
garantiert weder mit Benutzercode noch mit anderen Expansionen kollidiert. Für
mehrstufigen Code bindet `Hygiene.stage_unique_ident(base)` Stufeninformationen
ein, sodass Namen über Stufengrenzen hinweg eindeutig bleiben.

### `Hygiene.call_site()`, `def_site()` und `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Alle drei geben einen `MetaSpan` zurück:

- **`Hygiene.call_site()`** — Quelltextposition und Hygienekontext, an dem das
  Makro aufgerufen wurde. Für aufruferseitige Diagnosen verwenden.
- **`Hygiene.def_site()`** — Position und Hygienekontext, an dem das Makro
  definiert wurde. Für makrointerne Hilfsfunktionen und interne Fehler
  verwenden.
- **`Hygiene.mixed_site()`** — Aufrufstellen-Position mit
  Auflösungssemantik der Definitionsstelle.

## Quote-Debugging und Expansionstraces {#quote-debugging-and-expansion-traces}

Geben Sie innerhalb einer `meta fn` Diagnose-Breadcrumbs mit
`CompileDiag.emit_note(...)` aus, um generierte Tokens und Spannen während der
Kompilierung zu inspizieren. (Ein CLI-Flag `--show-expansions` ist in
`verum build` oder `verum check` derzeit nicht implementiert.)

### Programmatischer Expansionstrace {#programmatic-expansion-trace}

Compiler-Werkzeuge und Tests, die `QuoteExpander` direkt ansteuern, können
`ExpansionConfig.debug_bindings = true` aktivieren (Standardwert `false`, null
Allokation wenn deaktiviert), um einen geordneten Trace von sechs
Hygiene-Kontrollpunkten aufzuzeichnen:

| Ereignisart | Aufgezeichnet, wenn |
|-------------|---------------------|
| `EnterQuote` | `enter_quote` die Quote-Verschachtelungstiefe erhöht |
| `ExitQuote` | `exit_quote` die Quote-Verschachtelungstiefe verringert |
| `Binding(BindingKind)` | `process_binding` eine `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` oder ein `Label` registriert |
| `Reference` | `process_reference` eine Bezeichnerverwendung verarbeitet |
| `Splice` | Ein `$name`-Splice zu einem Bindungs-Lookup aufgelöst wird |
| `Lift` | Ein `lift(expr)`-Ausdruck verarbeitet wird |

Jedes `DebugBindingEvent` trägt `kind`, `name`, `span` und `depth`, zugänglich
über `debug_bindings_log()` (Ausleihe) und `take_debug_bindings_log()`
(Entnahme).

## Ausgearbeitetes Beispiel — hygienischer Getter/Setter-Generator {#worked-example-hygienic-getter-setter-generator}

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

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — wann die Quote-Expansion
  läuft.
- **[Makroarten](./macro-kinds)** — wie Quotes zu jeder Makroart passen.
- **[Staging](./staging)** — mehrstufige Quotes, `lift` und `$$`-Escapes.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  und `CompileDiag`.
- **[Diagnosen](./error-codes)** — Quote- und Hygienecodes `M400`–`M409`.
