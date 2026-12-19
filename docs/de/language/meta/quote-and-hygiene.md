---
sidebar_position: 4
title: Quote, Splice und Hygiene
description: "Die Templatesprache `quote { ... }`, Splice-Formen und das mark-basierte Hygienemodell."
locale: "de"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "d7a5786e9ba9bb75"
slug: "/de/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, Splicing und Hygiene {#quote-splicing-and-hygiene}

Die wichtigste Aufgabe einer Meta-Funktion ist das Erzeugen von Code.
Verum bietet zwei Mechanismen zum Erstellen von Code zur Kompilierzeit:
den imperativen `TokenStream`-Builder (dokumentiert auf der Seite
[Token-Stream-API](./token-api)) und das deklarative Template
`quote { ... }`, das die Form ist, die fast alle Makrorümpfe verwenden
werden.

Diese Seite erläutert die Quote-Form, die Splice-Operatoren und das
**Hygienemodell**, das den klassischen Fehler „das Makro hat eine
Variable eingeführt, die meine verschattet“ verhindert.

## `quote { ... }` – ein AST-wertiger Ausdruck {#quote-an-ast-valued-expression}

`quote { tokens }` ist ein Ausdruck, dessen Wert ein `TokenStream` ist –
eine Sequenz von Tokens, die der Compiler zur Makro-Expansionszeit
wieder in das Programm einfügt. Die Tokens innerhalb eines Quotes werden
**nicht gegen die umgebende Meta-Funktion typgeprüft**; sie werden genau
einmal an der Expansionsstelle nach dem Einfügen typgeprüft.

```verum
meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

Das Ergebnis von `simple()` ist ein `TokenStream`. Wenn es in das
Programm eingefügt wird, sieht der Parser diese drei Anweisungen und
typprüft sie gegen den Kontext der Einfügestelle.

### Multi-Token-Quotes {#multi-token-quotes}

Ein Quote kann jede Form enthalten, die die Grammatik an der
Zielposition erlaubt:

- **Ausdrucks-Quote**: `quote { x + 1 }`
- **Anweisungs-Quote**: `quote { let y = f(); }`
- **Item-Quote**: `quote { pub fn g(x: Int) -> Int { x * 2 } }`
- **Block-Quote**: `quote { { let a = 1; a + 1 } }`

Der Compiler prüft zur Splice-Zeit, ob die Einfügestelle mit der Form
kompatibel ist; Abweichungen erzeugen **E0410 unexpected token in
splice** mit einem Verweis zurück auf das `quote { ... }`, das sie
erzeugt hat.

## Splice-Formen {#splice-forms}

Ein Quote ist nur nützlich, wenn es auf seine Umgebung verweisen kann.
Verum bietet fünf Splice-Formen, jede mit eigener Semantik.

### `${expr}` – Wert-in-AST-Splice {#expr-value-into-ast-splice}

Wertet `expr` zur Meta-Zeit aus und fügt seinen Wert in das umgebende
Quote ein. Der eingefügte Wert muss etwas sein, das der Compiler wieder
in Tokens umwandeln kann: ein `TokenStream`, ein Literal, ein `Ident`
oder jeder Typ, für den eine `Quotable`-Implementierung im
Geltungsbereich liegt.

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }          // fügt das Literal `42` ein
}
```

Ein vom Compiler bereitgestellter Ausdruck, Typ, ein Item oder Muster
kann seine Tokens über `ToTokens` ausgeben. Die Eingabe behält ihre
ursprüngliche Token-Reihenfolge und Quellpositionen. Ein transformierter
Knoten gibt seine aktuelle Syntax aus. Verwenden Sie
`core.meta.contexts.Type` für einen Typsyntax-Parameter. Das bloße
`Type` bezeichnet ein Universum.

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` – Kurzform für `${var}` bei Bezeichnern {#var-shorthand-for-var-on-identifiers}

Eine bequeme Schreibweise. Diese beiden Zeilen sind äquivalent:

```verum
fn both_spellings(name: Text) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Die Form `$var` setzt voraus, dass sich der Name von `var` an der
Zielposition als Bezeichner parsen lässt. Für alles andere (Ausdrücke,
Pfade, Typausdrücke) verwenden Sie `${...}`.

### `$[ for ... ]` – Iteration {#for-iteration}

Erzeugt eine Sequenz von Tokens durch Iteration. Der Rumpf der
Comprehension ist selbst eine Quote-ähnliche Form, die weitere Splices
enthalten kann.

```verum
meta fn derive_get<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_name = TypeInfo.name_of<T>();
    quote {
        implement ${type_name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> ${f.ty} {
                    self.${f.name}.clone()
                }
            }]
        }
    }
}
```

Sie können Trennzeichen mit `$[ for ..., sep = "," ]` ausgeben, wenn
Sie eine kommagetrennte Liste benötigen (etwa bei Argumentlisten).

### Bedingte Ausgabe {#conditional-emission}

Ein Quote-Rumpf hat keine eigene `$[if ...]`-Form. Um Tokens bedingt
auszugeben, konstruieren Sie das Quote zur Meta-Zeit:

```verum
let emit_trace = debug_mode;
let trace = if emit_trace {
    quote { CompileDiag.emit_note(&"generated fn foo", Span.current()); }
} else {
    TokenStream.empty()
};
quote {
    fn foo() {
        let x = 1;
        ${trace}
        x
    }
}
```

Die Bedingung lebt in Verum, nicht in der Splice-Grammatik, wodurch die
Oberflächenformen klein und komponierbar bleiben.

### `$$var` – rohes Splice (mehrstufiger Escape) {#var-raw-splice-multi-stage-escape}

In einem mehrstufigen Quote (`quote(2) { ... }`, `quote(3) { ... }`)
müssen Referenzen aus einer äußeren Stufe mit `$$` geschrieben werden, um
eine Stufengrenze zu überschreiten, mit `$$$` für zwei usw. Dies ist der
einzige Ort, an dem das doppelte Dollarzeichen erscheint. Siehe die
Seite [Staging](./staging) dazu, wann dies erforderlich ist.

## Token-Streams konstruieren {#building-token-streams}

`core.meta.quote.QuoteBuilder` konstruiert Token-Streams programmatisch.
Verwenden Sie `ident` für Namen und `keyword` für eine
Quelltext-Schreibweise, die durch `core.meta.token.Keyword`
repräsentiert wird. Schreibweisen unterscheiden Groß- und
Kleinschreibung. Beispielsweise erzeugen `"fn"`, `"Some"` und `"mount"`
drei verschiedene Keyword-Tokens. `Keyword.from_name(&name)` gibt für
eine nicht erkannte Schreibweise `Maybe.None` zurück. Die direkte
Übergabe an `QuoteBuilder.keyword` löst ein Panic aus.

`new_spanned(span)` und `with_span(span)` setzen den Span für neu
ausgegebene Blätter und Gruppenbegrenzer. `splice(stream)` bewahrt die
übergebenen Bäume und ihre ursprünglichen Spans. `operator("->")` gibt
zwei Interpunktions-Tokens mit `Joint`-Abstand beim ersten und `Alone`
beim zweiten aus.

```verum
fn declaration() -> TokenStream {
    let body = QuoteBuilder.new().let_binding("copy", TokenStream.ident("input")).build();
    QuoteBuilder.new().function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body).build()
}
```

`core.meta.quote.join_with(streams, separator)` fügt eine Kopie des
Trennzeichens zwischen benachbarte Streams ein und bewahrt deren
Gruppengrenzen. Bei leerer Eingabe gibt es einen leeren Stream zurück.
Ein Singleton behält seine ursprünglichen Tokens.

Zur Kompilierzeit konvertiert `QuoteBuilder.interpolate` ein
`T: ToTokens` über `to_tokens` und fügt den resultierenden Stream ein.
`QuoteBuilder.join` nimmt eine `List<T>` mit demselben Bound entgegen
und gibt den Trennzeichen-Text als Interpunktion zwischen den Elementen
aus. Beide Methoden erfordern den Kontext `AstAccess`.

## Das Hygienemodell {#the-hygiene-model}

Das Problem, das Makros lösen – „ersetze dieses Quelltextmuster durch
jene Expansion“ –, bringt ein wohlbekanntes Risiko mit sich: Die
Expansion kann Namen einführen, die versehentlich mit Namen kollidieren,
die der Aufrufer erwartet hat. Verums Hygienemodell schließt dies aus,
indem es für jeden Bezeichner einen **Expansionskontext** (eine Menge
von *Marks*) mitführt.

### Marks {#marks}

Ein Mark ist ein opakes Token, das der Compiler jedes Mal erzeugt, wenn
ein Quote-Block betreten wird. Jeder innerhalb eines Quotes eingeführte
Bezeichner wird mit dem aktuellen Mark gestempelt. Zwei Bezeichner gelten
nur dann als dieselbe Bindung, wenn sie über eine kompatible Menge von
Marks verfügen.

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    let result = @opaque_bind();    // das `y` der Expansion ist nicht das `y` des Aufrufers
    // result ist 200; das `y` des Aufrufers ist weiterhin 100
}
```

Das `y` der Expansion und das `y` des Aufrufers haben unterschiedliche
Mark-Mengen, sodass der Compiler sie als verschiedene Bindungen
behandelt, obwohl sie denselben Namen tragen.

### Eingefügte Bezeichner behalten Aufrufer-Marks {#spliced-identifiers-keep-caller-marks}

Wenn Sie einen Bezeichner über `${expr}` in ein Quote einfügen, trägt
der Bezeichner die Marks des Ortes, *an dem er erzeugt wurde*, und nicht
des Ortes, *an dem er eingefügt wird*:

```verum
meta fn assign_to(name: Ident, val: Int) -> TokenStream {
    quote {
        let $name = ${val};   // $name trägt die Marks des Aufrufers
    }
}

fn caller() {
    let counter = 0;
    @assign_to(counter, 99);
    // caller.counter ist nun 99 – das eingefügte `counter`
    // löst wie erwartet zur Bindung des Aufrufers auf.
}
```

Genau diese Eigenschaft macht Makros kompositionell: Ein Makroautor
kann einen Bezeichner vom Aufrufer entgegennehmen, ihn in ein Quote
einweben, und der Bezeichner verweist an der Einfügestelle weiterhin auf
die Bindung des Aufrufers.

### Explizite Erfassung – die Ausweichmöglichkeiten {#explicit-capture-the-escape-hatches}

Der opake Standard fängt die gesamte Klasse von Fehlern durch
versehentliches Erfassen (Accidental Capture) ab. Wenn Sie *wollen*, dass
ein Makro eine Bindung des Aufrufers sieht – der Fall für ein wirklich
inline-artiges Makro –, übergeben Sie den Bezeichner als Parameter und
fügen ihn mit `${name}` oder `$name` ein. Der Splice behält die Marks
des Aufrufers bei, sodass der Bezeichner zur Bindung des Aufrufers
auflöst, obwohl der Quote-Rumpf ihn nie deklariert hat.

Wenn ein Bezeichner innerhalb eines Quotes dort weder eingeführt noch
hinein-gespliced wurde, meldet der Compiler eine **Hygiene-Verletzung**
(klassifiziert als `MacroError`) mit beiden Spans:

- Primärer Span: der beanstandete Bezeichner innerhalb des Quotes.
- Sekundärer Span: die nächstgelegene Bindung im Geltungsbereich des
  Aufrufers, zu der der Bezeichner andernfalls aufgelöst hätte.

Die Hilfezeile der Diagnose schlägt stets die sichere Lösung vor – den
Bezeichner als Parameter entgegenzunehmen oder `Hygiene.gensym` für eine
frische Bindung zu verwenden.

### `Hygiene.gensym` {#hygiene-gensym}

Wenn Sie einen frischen Bezeichner benötigen – einen Schleifenzähler,
eine temporäre Variable für einen Borrow –, verwenden Sie
`Hygiene.gensym`:

```verum
meta fn with_lock(body: BlockAst) -> TokenStream using [Hygiene] {
    let g = Hygiene.gensym("_lock_guard");
    quote {
        let $g = self.lock.acquire();
        let _result = ${body};
        drop($g);
        _result
    }
}
```

`gensym("foo")` erzeugt einen Bezeichner, der als `foo_{N}` für ein
frisches `N` dargestellt wird und einen brandneuen Mark trägt. Es ist
garantiert, dass er weder mit etwas kollidiert, das der Aufrufer
geschrieben hat, noch mit einem anderen `gensym` in demselben oder einem
anderen Makro.

### `Hygiene.call_site()` und `def_site()` {#hygiene-callsite-and-defsite}

Zwei Spans werden in Diagnosen häufig benötigt:

- `Hygiene.call_site()` – der Span, an dem das Makro aufgerufen wurde.
- `Hygiene.def_site()` – der Span, an dem das Makro definiert wurde.

Verwenden Sie `call_site()` für Fehler, die in der Verantwortung des
Aufrufers liegen („Ihr Typ hat kein Feld `name`“), und `def_site()` für
Fehler, die in der Verantwortung des Makros liegen („intern: fehlerhafter
AST an my_helper übergeben“).

## Quote-Debugging {#quote-debugging}

Die Übergabe von `--show-expansions` an `verum build` (oder
`verum check`) gibt den Quelltext nach der Expansion jedes Makros im
Build aus und bewahrt dabei Spans sowie Hygiene-Marks, sodass Sie genau
sehen, welcher Bezeichner welchen Kontext trägt. Der LSP zeigt dieselbe
Expansionsausgabe inline an, wenn Sie mit dem Mauszeiger über einen
Makro-Aufruf fahren.

Wenn eine Hygiene-Frage subtil ist, geben Sie über
`CompileDiag.emit_note(...)` aus dem Makro selbst heraus eine
strukturierte Diagnose aus – der Hinweis nimmt an der
Standard-Diagnosepipeline teil und sein Quell-Span trägt den vom
Compiler zugewiesenen Hygienekontext.

### Programmatischer Expansions-Trace {#programmatic-expansion-trace}

Für Tooling, das den Expander direkt steuert (LSP-seitige
Makro-Inspektoren, benutzerdefinierte Expansions-Harnesses,
Integrationstests), zeichnet der Expander einen geordneten Trace jedes
Bindungsereignisses auf, wenn dies über
`ExpansionConfig.debug_bindings = true` aktiviert wird. Der Standardwert
ist `false`, sodass der Hot Path der Produktions-Codegenerierung ohne
Allokationen bleibt.

Sechs Kontrollpunkte werden chronologisch aufgezeichnet:

| Ereignisart | Wann |
|-------------|------|
| `EnterQuote` | `enter_quote` hat die Verschachtelungstiefe erhöht. |
| `ExitQuote` | `exit_quote` hat die Verschachtelungstiefe verringert. |
| `Binding(BindingKind)` | Eine Bindung wurde über `process_binding` registriert. Die Variante trägt `Variable` / `Parameter` / `Function` / `Type` / `Macro` / `Pattern` / `Label`, sodass Konsumenten ein `let` von einem Parameter oder einer Funktion/einem Typ/Makro/Muster/Label unterscheiden können. |
| `Reference` | Eine Bezeichner-Referenz wurde über `process_reference` verarbeitet. |
| `Splice` | Ein Splice (`$name`) wurde zu einer Bindungssuche aufgelöst. |
| `Lift` | Ein `lift(expr)` wurde verarbeitet (unabhängig davon, ob ein Evaluator konfiguriert war). |

Jedes Ereignis trägt `kind`, `name` (leer beim Betreten/Verlassen eines
Quotes), `span` und `depth` (nach der Aktualisierung für `EnterQuote`,
vor der Aktualisierung für `ExitQuote`). Zwei Zugriffs-Methoden legen
den Trace offen:

- `debug_bindings_log() -> &List<DebugBindingEvent>` – leiht den
  aufgezeichneten Trace aus, ohne ihn zu verbrauchen.
- `take_debug_bindings_log() -> List<DebugBindingEvent>` – leert den
  Puffer (Zero-Clone), geeignet für Streaming-Konsumenten, die
  Ereignisse zwischen Pässen auslesen möchten.

Konkret erstellt ein Tooling-Konsument eine `ExpansionConfig` mit
`debug_bindings = true`, übergibt sie an einen frischen `QuoteExpander`,
durchläuft seinen eigenen AST über den Lebenszyklus
`enter_quote` / `process_binding` / `process_reference` / `exit_quote`
des Expanders und liest den resultierenden Trace über
`debug_bindings_log()` zurück. Jedes aufgezeichnete Ereignis trägt die
Bindungsart, den gebundenen Namen, seinen Quell-Span und die
Quote-Tiefe, in der es beobachtet wurde.

Wenn `debug_bindings = false` ist, bricht die Aufzeichnung vor jeder
Allokation ab – Produktionsaufrufer zahlen keinen Overhead.

## Durchgearbeitetes Beispiel – ein Getter/Setter-Derive mit Hygiene {#worked-example-a-getter-setter-derive-with-hygiene}

```verum
@proc_macro_derive(Accessors)
pub meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement ${name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> &${f.ty} {
                    &self.${f.name}
                }

                pub fn ${Ident.from(&f"set_{f.name}")}(&mut self, value: ${f.ty}) {
                    self.${f.name} = value;
                }
            }]
        }
    }
}
```

Jeder generierte Bezeichner (`get_*`, `set_*`, der Parameter `value`, die
`self`-Referenz) trägt den Hygienekontext des Makros. Ein Aufrufer, der
ein Feld namens `self` oder `value` definiert, bleibt unbeeinflusst; die
Getter und Setter sehen *ihre eigenen* Bindungen, nicht die des
Aufrufers.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** – wann die
  Quote-Expansion läuft.
- **[Makroarten](./macro-kinds)** – wie Quotes in jeder Makroform
  verwendet werden.
- **[Staging](./staging)** – mehrstufige Quotes, `$$`-Escapes.
- **[Token-Stream-API](./token-api)** – die imperative Seite der
  Codekonstruktion.
- **[Diagnosen](./error-codes)** – die Struktur von Hygiene-Fehlern und
  wie man sie liest.
