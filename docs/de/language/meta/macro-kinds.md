---
sidebar_position: 3
title: Die vier Makroarten
description: "Derive-, Attribut-, funktionsartige und deklarative Makros – wann Sie welche Art einsetzen, wie sie aussehen und wie der Compiler sie verarbeitet."
locale: "de"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "88e2273036511d43"
slug: "/de/docs/language/meta/macro-kinds"
---

# Die vier Makroarten {#the-four-macro-kinds}

Verum bietet vier Oberflächenformen für Makros. Sie unterscheiden sich
darin, wo sie syntaktisch erscheinen, welche Eingaben sie erhalten und
welche Ausgabeform von ihnen erwartet wird. Alle vier sind letztlich
`meta fn`s – reine Kompilierzeit-Funktionen, die auf Token-Bäumen
operieren –, aber der Compiler behandelt jede Form gesondert, damit die
Oberflächensyntax sauber bleibt.

| Art                | Syntax                             | Eingabe                     | Typische Ausgabe                 |
|--------------------|------------------------------------|-----------------------------|----------------------------------|
| **Derive**         | `@derive(Protocol)` auf einem Typ  | AST der Typdeklaration      | Ein oder mehrere `implement`-Blöcke |
| **Attribut**       | `@name(args)` auf beliebigem Item  | Item-AST + Argumente        | Transformierte(s) Item(s)        |
| **Funktionsartig** | `@name(…)` in Expr-/Stmt-Position  | Beliebiger Token-Baum       | Ein Ausdruck oder Block          |
| **Deklarativ**     | Muster im Stil von `macro_rules`   | Muster-gematchte Tokens     | Muster-substituierte Tokens      |

Der Rest dieser Seite behandelt jede Form der Reihe nach.

## Derive-Makros {#derive-macros}

Ein eingebautes Derive liest eine Typdeklaration und generiert
Protokoll-Implementierungen. `Clone`, `PartialEq`, `Eq` und `Hash`
verwenden die gespeicherten Felder von Records und Summentyp-Varianten.
Der Projekt-Compiler generiert außerdem Ordnung und Standardwerte für
nicht-leere Records. Siehe [abgeleitete Protokoll-Implementierungen](./derives).

Eine `meta fn` definiert eine Kompilierzeit-Funktion. Eine
benutzerdefinierte Derive-Registrierung steht nicht zur Verfügung. Eine
nicht unterstützte `@derive`-Anforderung im Projektquelltext erzeugt `W0507`.

## Attribut-Makros {#attribute-macros}

Ein Attribut-Makro hängt an einer Deklaration und transformiert sie. Die
Eingabe ist der AST des annotierten Items; die Ausgabe ersetzt das Item.
Dies ist die flexibelste Form und gleichzeitig jene mit dem größten
Missbrauchsrisiko – verwenden Sie Attribut-Makros, wenn Derive-Makros zu
restriktiv sind, funktionsartige Makros aber zu viel von der Struktur des
Items verbergen würden.

### Form {#shape}

```verum
@proc_macro_attribute(traced)
pub meta fn traced_fn(f: FnAst) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    // f.name ist ein Ident, f.params ist List<Param>, f.body ist BlockAst usw.
    let span_var = Hygiene.gensym("_tracer_span");
    quote {
        fn ${f.name}(${f.params}) -> ${f.return_type} using ${f.contexts} {
            let ${span_var} = Tracer.start_span(${lift(f.name.to_text())});
            let _result = ${f.body};
            Tracer.end_span(${span_var});
            _result
        }
    }
}
```

### Verwendung {#usage}

```verum
@traced
fn compute(x: Int) -> Int using [Tracer] {
    x * x + 1
}
```

### Komposition {#composition}

Attribute komponieren von oben nach unten. Wenn Sie schreiben

```verum
@traced
@verify(formal)
@traced
pure fn add(x: Int, y: Int) -> Int { x + y }
```

führt der Expander `@derive`, dann `@verify(formal)`, dann `@traced` aus.
Der Makroautor kann die aktuelle Aufrufreihenfolge über
`AstAccess.attribute_chain()` abfragen und entscheiden, ob vor- oder
nachverarbeitet werden soll.

### Mutierend vs. umhüllend {#mutating-vs-wrapping}

Attribut-Makros treten in zwei konventionellen Varianten auf:

- **Umhüllend (Wrapping)** (`@traced` oben): die ursprüngliche Funktion
  entgegennehmen und eine neue Funktion ausgeben, die sie aufruft.
- **Mutierend (Mutating)** (`@derive`-ähnlich): die Struktur
  untersuchen, zusätzliche Items synthetisieren, das Original an Ort und
  Stelle belassen.

Beide sind ausdrückbar. Konvention ist, das Umhüllen zu bevorzugen, wenn
das Attribut Verhalten hinzufügt, und das Mutieren, wenn es
Protokoll-Implementierungen hinzufügt.

## Funktionsartige Makros {#function-like-macros}

Funktionsartige Makros erscheinen in Ausdrucks- oder Anweisungsposition
und verarbeiten beliebige Token-Bäume. Sie sind das Mittel der Wahl, wenn
Sie eine DSL, einen Inline-Codegenerator oder eine knappe Syntax für ein
Muster benötigen, das der Compiler nicht eingebaut hat.

### Form {#shape-1}

```verum
@proc_macro(sql_query)
pub meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream` hat kein `as_text_literal`: seine Elemente sind
    // `TokenTree`s, und ein String-Literal wird durch Durchlaufen eines
    // Elements erreicht — `first()` -> `as_token()` -> `Literal.String`. Siehe
    // [token-api](/docs/language/meta/token-api) für den vollständigen Durchlauf.
    let query_text = text_literal_of(&tokens)?;
    let parsed = match sql.parse(&query_text) {
        Result.Ok(p) => p,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span);
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)}, ${lift(parsed.param_names())})
    }
}
```

### Verwendung {#usage-1}

```verum
let rows = @sql_query("SELECT * FROM users WHERE id = :id");
```

Die Klammerformen `@name[…]` und `@name{…}` existieren für DSLs, die
eckige Klammern (array-artig) oder geschweifte Klammern (block-artig)
bevorzugen:

```verum
let m = @matrix[
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

```

`@matrix` steht hier stellvertretend für eine beliebige solche DSL und
nicht für ein mitgeliefertes Makro: Ein Name dieser Form ist nicht
registriert, daher führt das Schreiben zu
`warning<E0410>: unknown meta-function`, und der Ausdruck hat den Typ
`Unit`. In diesem Abschnitt geht es um die Klammerformen.

Ein Aufruf mit geschweiften Klammern wird als AUSDRUCK geparst, nicht als
roher Token-Baum, sodass eine DSL, deren Inhalt kein Verum ist – etwa
HTML –, heute nicht akzeptiert wird. `quote { <div> }` funktioniert, weil
`quote` einen Token-Baum entgegennimmt; `@html_block{ <div> }` liefert
„standalone comparison operator is not a valid expression“. Die Form, die
ein DSL-Makro annehmen soll:

```text
let dsl = @html_block{
    <div class="card">
      <h2>{title}</h2>
    </div>
};
```

Alle drei Formen haben identische Semantik; sie unterscheiden sich nur
darin, welchen schließenden Begrenzer der Parser erwartet.

### Ausdrucks- vs. Deklarationsposition {#expression-vs-item-position}

Ein funktionsartiges Makro kann auftreten:

- In **Ausdrucksposition**: die Ausgabe muss als Ausdruck parsbar sein.
- In **Anweisungsposition**: die Ausgabe darf als Anweisung oder Block
  parsbar sein.
- In **Deklarationsposition (Item-Position)**: die Ausgabe darf eine
  oder mehrere Deklarationen enthalten.

Der Compiler wählt die erwartete Form anhand des syntaktischen Kontexts
und meldet eine Diagnose, wenn die Expansion nicht passt.

## Deklarative Makros (musterbasiert) {#declarative-macros-pattern-based}

Ein deklaratives Makro ist reine syntaxgesteuerte Umschreibung, ohne dass
ein Meta-Funktionsrumpf erforderlich ist. Es ist Verums Antwort auf
Rusts `macro_rules!` oder Schemes `syntax-rules`.

### Form {#shape-2}

```text
@declarative
pub macro vec3 {
    ( $x:expr , $y:expr , $z:expr ) => quote {
        Vec3 { x: $x, y: $y, z: $z }
    };

    ( $v:expr ; $n:expr ) => quote {
        {
            let value = $v;
            Vec3 { x: value, y: value, z: value }
        }
    };
}
```

### Verwendung {#usage-2}

```verum
let a = @vec3!(1.0, 2.0, 3.0);   // passt auf die erste Regel
let b = @vec3!(0.0; 3);          // passt auf die zweite Regel
```

### Token-Tree-Fragmente {#token-tree-fragments}

Innerhalb eines Musters erfasst `$name:kind` einen Token-Baum der
angegebenen Art. Unterstützte Arten:

| Art           | Passt auf                                            |
|---------------|------------------------------------------------------|
| `expr`        | Einen vollständigen Ausdruck                         |
| `stmt`        | Eine Anweisung                                       |
| `ty`          | Einen Typausdruck                                    |
| `pat`         | Ein Muster                                           |
| `ident`       | Einen Bezeichner                                     |
| `literal`     | Ein Literal-Token                                    |
| `path`        | Einen punkt- oder `::`-getrennten Pfad               |
| `block`       | Einen `{ ... }`-Block                                |
| `meta`        | Ein Meta-Token (für Attribut-Komposition verwendet)  |
| `tt`          | Einen einzelnen Token-Baum (beliebige Form)          |

### Wiederholung {#repetition}

Fragmente können mit `$( … )sep` wiederholt werden, wobei `sep` ein
optionales Trennzeichen-Token ist:

```text
@declarative
pub macro println {
    ( $fmt:literal $( , $arg:expr )* ) => quote {
        IO.println(&f"${fmt}"$(, ${arg})*)
    };
}

@println("x = {}, y = {}", x, y);
```

### Wann welche Form wählen {#when-to-reach-for-each-form}

Wählen Sie die minimal notwendige Ausdruckskraft:

1. Wenn Sie ein Protokoll aus der Form eines Typs ableiten → **Derive-Makro**.
2. Wenn Sie ein einzelnes Item (Funktion, Typ, Impl) transformieren →
   **Attribut-Makro**.
3. Wenn Ihre Eingabe reines syntaktisches Pattern-Matching ohne
   semantische Analyse ist → **deklaratives Makro**.
4. Wenn Sie beliebige Berechnungen über Token-Bäumen benötigen,
   verzahnt mit Typ-Reflektion oder Zugriff auf Build-Assets →
   **funktionsartiges Makro**.

Eine mächtigere Form als nötig zu verwenden, macht Makros schwerer
lesbar, schwerer wartbar und langsamer zu kompilieren. Die deklarative
Form expandiert strikt schneller als die funktionsartige Form, da sie
den Meta-Interpreter nicht aufrufen muss.

## Fehlerbehandlung innerhalb von Makros {#error-handling-inside-macros}

Jede Form kann über `CompileDiag` Kompilierfehler ausgeben:

```verum
CompileDiag.emit_error("can only derive for records", span);
CompileDiag.emit_warning("this macro is deprecated — prefer @NewApi",
                         Span.call_site());
CompileDiag.emit_note("see docs at /docs/language/meta/...",
                      Span.call_site());
return TokenStream.empty();   // nichts einzufügen; der Fehler steht bereits
```

Die ausgegebenen Diagnosen nehmen an der normalen Verum-Fehlerpipeline
teil: Sie erscheinen in der Ausgabe von `verum build`, der LSP zeigt sie
inline an, und sie sind vollständig strukturiert (Schweregrad, Klasse,
primäre und sekundäre Spans, Hinweise, Hilfe), sodass Testsuiten sie
programmatisch abgleichen können. Siehe [Diagnosen](./error-codes).

## Integration mit dem Kontextsystem {#integration-with-the-context-system}

Jedes Makro deklariert seine Fähigkeiten mit `using [...]`. Die Menge
der Kontexte, die das Makro anfordern *darf*, besteht aus den 14
Kompilierzeit-Meta-Kontexten, die unter
[stdlib → meta](/de/docs/stdlib/meta) dokumentiert sind. Die häufigsten
Kombinationen:

| Für …                                          | Verwenden                                         |
|------------------------------------------------|---------------------------------------------------|
| ein einfaches Derive                           | `[TypeInfo, AstAccess]`                           |
| ein Derive, das Diagnosen ausgibt              | `[TypeInfo, AstAccess, CompileDiag]`              |
| ein Derive, das frische Bezeichner benötigt    | `[TypeInfo, AstAccess, Hygiene]`                  |
| ein Attribut, das Projektzustand liest         | `[AstAccess, ProjectInfo, CompileDiag]`           |
| einen Literal-Handler                          | `[AstAccess, CompileDiag]`                        |
| einen schemagesteuerten Codegenerator          | `[BuildAssets, TypeInfo, Schema, CompileDiag]`    |
| ein Build-Zeit-Feature-Flag                    | `[ProjectInfo, CompileDiag]`                      |

Ein Makro, das einen Kontext anfordert, ihn aber niemals nutzt, erzeugt
eine Linter-Warnung. Ein Makro, das einen Kontext nutzt, den es nicht
deklariert hat, ist ein `MacroError` – der Compiler verweigert die
Expansion.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** – wie Makros in der
  Mehrpass-Pipeline eingeplant werden.
- **[Quote und Hygiene](./quote-and-hygiene)** – die Templatesprache
  `quote { ... }`.
- **[Token-Stream-API](./token-api)** – `TokenStream`, `FnAst` und
  verwandte Typen, mit denen Makrorümpfe arbeiten.
- **[Derives](./derives)** – der mitgelieferte Derive-Katalog mit
  exakter Semantik des generierten Codes.
- **[Diagnosen](./error-codes)** – Diagnosekategorien und Struktur.
