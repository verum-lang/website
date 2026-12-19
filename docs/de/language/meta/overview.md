---
sidebar_position: 1
title: Metaprogrammierung
description: "Das Verum-Metaprogrammierungssystem – eine einzige Sprache für Kompilier- und Laufzeit, die Attribute, Derives, Makros, Quotes, Literal-Handler und Kompilierzeit-Reflektion vereint."
locale: "de"
canonicalId: "language/meta/overview"
canonicalSha256: "55efc339007ea158"
slug: "/de/docs/language/meta/overview"
---

# Metaprogrammierung {#metaprogramming}

Metaprogrammierung ist in Verum kein separater Dialekt. **Die Sprache,
die Sie zur Kompilierzeit verwenden, ist dieselbe Sprache, die Sie zur
Laufzeit verwenden** – mit demselben Typsystem, derselben
Modulauflösung, denselben Kontexten und demselben Tooling, nur auf
einer früheren Stufe ausgeführt. Es gibt keine zweite Grammatik, keine
Aufteilung zwischen `macro_rules!` und prozeduralen Makros und kein
Quasi-Quote, das anders geparst wird als gewöhnliche Ausdrücke.

Diese Seite ist die Übersichtskarte des Subsystems. Jede Oberflächenform
in Verum, die zur Kompilierzeit läuft – `@attribute`, `@derive`,
`@sql_query(...)`, `sql#"..."`, `120_px`, `f"..."`, `@cfg(...)`,
`@const`, benutzerdefinierte `meta fn`s, Beweistaktiken –, wird über die
hier beschriebene Maschinerie aufgelöst. Die vertiefenden Seiten
erläutern jede Komponente im Detail.

Die Kompilierzeit-Auswertung unterstützt eine Teilmenge von
Ausdrucksformen; dass die Syntax akzeptiert wird, bedeutet nicht, dass
der Evaluator sie unterstützt. Klammern bewahren die Berechnung. Eine
nicht unterstützte Auswertung ist eine Diagnose, kein implizites
Quoting: Verwenden Sie `quote { ... }`, wenn das Ergebnis Syntax sein
soll und kein ausgewerteter Wert. Meta-Deklarationen mit nicht
instanziierten generischen Parametern werden nicht allein deshalb
ausgeführt, weil sie keine Wertparameter haben.

## Was Ihnen Kompilierzeit-Verum bietet {#what-compile-time-verum-gives-you}

Vier Fähigkeiten, in aufsteigender Reihenfolge ihrer Ausdruckskraft:

1. **Kompilierzeit-Auswertung** – `@const`, Constant Folding,
   Kompilierzeit-Arithmetik. Werte, die während der Kompilierung
   berechnet und in die Ausgabe eingefaltet werden.
2. **Codegenerierung** – Attribut-Makros, Derives, funktionsartige
   Makros, deklarative Makros. Verwandeln eine Deklaration oder einen
   Eingabe-Token-Baum in generierten Quelltext.
3. **Kompilierzeit-Reflektion** – Typen, Felder, Varianten,
   Protokoll-Implementierungen, Attribute, das Projektmanifest und den
   Abhängigkeitsgraphen inspizieren. Codegenerierung anhand dessen
   steuern, was bereits existiert.
4. **Literal-Erweiterung** – getaggte (`sql#"..."`, `rx#"..."`),
   suffigierte (`120_px`, `100_ms`), interpolierte (`sql"... {id}"`)
   und kontextadaptive Literale, allesamt auf demselben Primitiv
   aufgebaut.

Alle vier laufen in einer deterministischen, abgeschotteten
Kompilierzeit-Umgebung mit expliziten Fähigkeitsanforderungen, die über
dieselbe `using [...]`-Klausel deklariert werden, die Sie auch für die
Laufzeit-Dependency-Injection verwenden.

## Mentales Modell in einem Bild {#mental-model-in-one-picture}

```
Quelltext (.vr)
    │
    │  Pass 1: Jede Datei parsen, jedes Item registrieren
    ▼
Meta-Registry  ────────┐
    │                  │
    │  Pass 2:         │  Makros werden aufgerufen mit:
    │  Makros          │  • vollständiger Typinformation
    │  expandieren     │  • AST dessen, was sie annotieren
    │  ◄──────────────┘  • Hygienekontext
    ▼
Expandierter AST
    │
    │  Pass 3: Typprüfung, CBGR, Kontexte, Verifikation
    ▼
VBC Bytecode → Interpreter / AOT
```

Die Mehrpass-Architektur löst das Henne-Ei-Problem: Makros benötigen
Typen, die sie inspizieren können; Typen erfordern, dass Makros zuerst
expandiert werden. Verum umgeht dies, indem **alles registriert wird,
bevor irgendetwas expandiert wird**, sodass beide Pässe ein kohärentes
Bild des Programms sehen. Siehe [Kompilierungsmodell](./compilation-model)
für Einzelheiten.

## Die Oberflächenformen auf einen Blick {#the-surface-forms-at-a-glance}

### Attribute – Kompilierzeit-Aufrufe {#attributes-compile-time-invocations}

Jedes Konstrukt mit `@`-Präfix in Verum ist ein Attribut-Aufruf, der an
eine registrierte Meta-Funktion weitergeleitet wird:

```verum
@derive(Clone, Debug, Serialize)
@verify(formal)
@repr(C)
pub type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` – synthetisiert ein `implement P for T`. Siehe
  [Derives](./derives) für die mitgelieferten Derives und wie Sie
  eigene schreiben.
- `@verify(strategy)` – legt die Verifikationsstrategie für das
  annotierte Item fest.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` – steuert das
  Speicherlayout.
- `@cfg(feature = "x")` – bedingte Kompilierung.
- `@differentiable` – Instrumentierung für automatische Differentiation.
- `@specialize(shape = [...])` – generiert auf die Form spezialisierte
  Varianten.
- Über vierzig Standard-Attribute werden mitgeliefert; jedes einzelne
  davon ist eine `meta fn`, die Sie auch selbst hätten schreiben können.

### `meta fn` – das Arbeitstier {#meta-fn-the-workhorse}

Eine `meta fn` ist eine Kompilierzeit-Funktion. Ihre Eingaben können
Token-Bäume oder typisierte AST-Knoten sein; ihre Ausgabe ist ein
Token-Stream, der zurück in das Programm eingefügt wird.

```verum
meta fn square<T: Numeric>() -> TokenStream
    using [TypeInfo]
{
    let name = TypeInfo.simple_name_of<T>();
    quote {
        pub fn ${Ident.from(&f"square_{name.to_lower()}")}(x: ${lift_type(&TypeInfo.name_of<T>())})
            -> ${lift_type(&TypeInfo.name_of<T>())}
        {
            x * x
        }
    }
}
```

Eine `meta fn` folgt jeder Regel einer gewöhnlichen Verum-Funktion:
deklarierte Kontexte, typisierte Parameter, generische Bounds,
Verfeinerungen. Die einzigen Unterschiede bestehen darin, dass sie auf
Stufe 1 (Kompilierzeit) läuft und ihr Rumpf der
[Meta-Sandbox](./compilation-model#the-meta-sandbox) unterliegt.

### `quote { ... }` – strukturierte AST-Konstruktion {#quote-structured-ast-construction}

Verums Quasi-Quote. Tokens innerhalb der geschweiften Klammern bilden
den Ausgabe-AST; Splice-Operatoren greifen auf Werte der Meta-Zeit zu:

```verum
quote {
    pub fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` fügt einen Wert in die gequotete Syntax ein. Für Code, der
  Tokens aus Namen, Literalen und vorhandenen Streams konstruiert, siehe
  die [Token-Stream-Builder](./quote-and-hygiene#building-token-streams).
- `$var` ist die Kurzform für `${var}`, wenn `var` ein Bezeichner ist.
- `$[for x in xs { ... }]` iteriert.
- `$(stage N){ expr }` wertet auf einer bestimmten Stufe aus.
- `$$var` überschreitet eine Stufengrenze (fortgeschritten; siehe
  [Staging](./staging)).
- `lift(value)` ist syntaktischer Zucker für das Einfügen eines
  quotierbaren Werts.

Vollständige Referenz: [Quote und Hygiene](./quote-and-hygiene).

### Token-Streams und AST-Knoten {#token-streams-and-ast-nodes}

Das imperative Gegenstück derselben Sache. Wenn ein Makro seine Eingabe
strukturell inspizieren muss (es hat eine Funktion erhalten und muss
deren Rückgabetyp kennen), empfängt es einen typisierten AST-Knoten
(`FnAst`, `TypeAst`, `ExprAst`, …) statt eines rohen `TokenStream`. Die
vollständige API ist auf der Seite [Token-Stream-API](./token-api)
dokumentiert.

### Literal-Handler {#literal-handlers}

Getaggte (`sql#"..."`, `rx#"..."`), suffigierte (`120_px`, `2_MiB`) und
interpolierte (`sql#"SELECT * FROM t WHERE id = {x}"`) Literale sind
allesamt schlicht Meta-Funktionen, die für eine Literalform registriert
sind. Sie können neue hinzufügen; die Standard-Handler werden als
gewöhnliche `core.tagged.*`-Module ausgeliefert. Siehe
[Literal-Handler](./literal-handlers) für die vollständige Taxonomie.

### Die vier Makroarten {#the-four-macro-kinds}

Verum stellt vier Oberflächenformen für Makros bereit – Derive, Attribut,
funktionsartig und deklarativ. Sie unterscheiden sich darin, wo sie
syntaktisch auftreten, welche Eingaben sie erhalten und welche
Ausgabeform erwartet wird. Die eigene Seite [Makroarten](./macro-kinds)
behandelt jede im Detail; hier die Kurzfassung in einem Absatz:

- **Derive** – `@derive(P)` auf einem Typ; erhält den AST des Typs;
  gibt `implement`-Blöcke aus.
- **Attribut** – `@name(args)` auf einem beliebigen Item; erhält den AST
  des Items; gibt transformierte / umhüllte Items aus.
- **Funktionsartig** – `@name(tokens)` in Ausdrucksposition; erhält
  beliebige Tokens; gibt einen Ausdruck oder Block aus. Verum verwendet
  dasselbe `@`-Präfix wie bei Attributen – es gibt nirgendwo an der
  Oberfläche ein `!`-Suffix im Rust-Stil (siehe EBNF §2.20.6).
- **Deklarativ** – Musterregel-Form `macro vec3 { ... }`; erhält
  muster-gematchte Tokens; gibt muster-substituierte Tokens aus. Am
  schnellsten zu expandieren, am stärksten in der Ausdruckskraft
  eingeschränkt.

## Die vierzehn Kompilierzeit-Kontexte {#the-fourteen-compile-time-contexts}

Die Fähigkeiten jeder Meta-Funktion werden mit `using [...]` in derselben
Syntax wie bei Laufzeit-Kontexten deklariert. Vierzehn
Kompilierzeit-Meta-Kontexte werden mit der Sprache ausgeliefert:

| Kontext         | Primäre Aufgabe                                                  |
|-----------------|------------------------------------------------------------------|
| `TypeInfo`      | Typ-Reflektion – Name, Felder, Varianten, Größe, Ausrichtung     |
| `AstAccess`     | AST-Inspektion und -Ausgabe; Token-Manipulation                  |
| `CompileDiag`   | Fehler, Warnungen, Hinweise, Hilfe, strukturierte Diagnosen      |
| `Hygiene`       | `gensym`, Call-Site-/Def-Site-Spans, Mark-Verwaltung             |
| `BuildAssets`   | Projektbezogene Dateilesezugriffe (`load_text`, `load_bytes`)    |
| `MetaRuntime`   | Build-Konfiguration (Ziel-OS/Architektur, Feature-Flags, Limits) |
| `MacroState`    | Aufrufübergreifendes Caching, Zustand pro Build                  |
| `SourceMap`     | Span-Manipulation, Herkunftsverfolgung                            |
| `StageInfo`     | Aktuelle Meta-Stufe, Zielstufe, Stufenübergangs-Informationen    |
| `ProjectInfo`   | Manifest-Felder, Workspace-Mitglieder, aktivierte Features       |
| `CodeSearch`    | Definitionen / Aufrufer / Verwendungen nach Muster finden        |
| `Schema`        | Strukturelle Validierung generierten Codes                       |
| `DepGraph`      | Abhängigkeitsgraph zwischen Items                                |
| `MetaBench`     | Mikro-Benchmarking von Makro-Expansionen                         |

Jeder Kontext ist ein typisiertes Protokoll mit dokumentierten Methoden.
Verwenden Sie die kleinstmögliche Menge, die Sie benötigen; der Linter
warnt (`ML605 unused meta context`) bei deklarierten, aber ungenutzten
Kontexten. Die vollständigen API-Oberflächen finden Sie unter
**[stdlib → meta](/de/docs/stdlib/meta)**.

## Hygiene in einem Satz {#hygiene-in-one-sentence}

Bezeichner, die innerhalb eines `quote { ... }` eingeführt werden,
können nicht versehentlich zu Bindungen im Geltungsbereich des Aufrufers
aufgelöst werden, und Bezeichner, die in ein Quote *eingefügt* (spliced)
werden, behalten ihre ursprüngliche Bindungsstelle. Die vollständige
Regel – Marks, Syntaxkontexte, explizite Capture-Auswege – findet sich
auf der Seite [Quote und Hygiene](./quote-and-hygiene).

## Staging in einem Absatz {#staging-in-one-paragraph}

Eine gewöhnliche `meta fn` befindet sich auf Stufe 1; ihr Rumpf kann
`quote { ... }`-Blöcke enthalten, die auf Stufe 0 (das eigentliche
Programm) abzielen. Wenn Sie eine Meta-Funktion benötigen, die eine
andere Meta-Funktion erzeugt – für Bibliotheken, die Bibliotheken
generieren, stufenweise Spezialisierung oder Taktik-Generierung –,
greifen Sie zu `meta(2)` mit verschachteltem `quote(2) { ... }`.
Stufenübergreifende Referenzen erfordern `lift(value)` oder
`$(stage N){ expr }`. Einzelheiten: [Staging](./staging).

## Die Meta-Sandbox in einem Absatz {#the-meta-sandbox-in-one-paragraph}

Jede `meta fn` läuft in einer Sandbox, die I/O, Uhr, Zufallszahlen,
Prozesserzeugung und veränderliche globale Variablen ablehnt. Die
einzige erlaubte „externe“ Operation ist das Lesen von Dateien innerhalb
des Projekts über den `BuildAssets`-Kontext. Die Sandbox garantiert,
dass die Kompilierung eine reine Funktion ihrer Eingaben ist, was
wiederum beweistragende Cogs (Proof-Carrying Cogs), den Cache für
inkrementelle Kompilierung und reproduzierbare Builds ermöglicht.
Einzelheiten: [Kompilierungsmodell → Sandbox](./compilation-model#the-meta-sandbox).

## Wann welches Werkzeug wählen {#when-to-reach-for-what}

| Problem                                              | Werkzeug                                                |
|------------------------------------------------------|---------------------------------------------------------|
| `Clone` / `Debug` zu einem Typ hinzufügen            | `@derive(...)`                                          |
| Getter / Setter generieren                           | benutzerdefiniertes Derive (`@proc_macro_derive(Accessors)`) |
| Jeden Aufruf einer Funktion nachverfolgen            | Attribut-Makro (`@traced`)                              |
| Kompilierzeit-Berechnung als Konstante einbetten     | `@const(expr)` oder eine kurze `meta fn`                |
| Typisiertes SQL- / Regex- / URI-Literal einführen    | Getaggter Literal-Handler                               |
| Einheitenbehaftetes numerisches Literal einführen    | Suffigierter Literal-Handler                            |
| Interpolierte Werte automatisch maskieren (SQL, HTML)| Interpolations-Handler                                  |
| Syntax über Muster in einfachere Syntax umschreiben  | Deklaratives Makro (`macro name { rule => ... }`)       |
| DSL bauen, die Typ-Reflektion benötigt               | Funktionsartiges Makro mit `TypeInfo`                   |
| Code aus einer externen Schemadatei generieren       | Attribut-Makro mit `BuildAssets` + `Schema`             |
| Bibliothek mit ableitbaren Protokollen ausliefern    | `@meta_macro(derive = "...")` + veröffentlichen         |
| Meta-Funktion aus anderer Meta-Funktion erzeugen     | `meta(2) fn ... -> quote(2) { ... }`                    |

## Ein vollständiges kleines Beispiel {#a-complete-small-example}

Ein `@derive(UrlLike)`, das `to_url_query()` und `from_url_query()` für
einen Record-Typ synthetisiert und dabei jedes Feld über das
`UrlEncode`-Protokoll abbildet:

```verum
@proc_macro_derive(UrlLike)
pub meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            &f"@derive(UrlLike) requires at least one field on {name}",
            Span.current()
        );
        return TokenStream.empty();
    }

    let tmp = Hygiene.gensym("parts");

    quote {
        implement UrlLike for ${name} {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for f in fields.iter() {
                    $tmp.push(&f"{${lift(f.name.to_text())}}={percent_encode(&self.${f.name}.to_text())}");
                }]
                $tmp.join(&"&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_url_query(q)?;
                Result.Ok(Self {
                    $[for f in fields.iter() {
                        ${f.name}: map.get(${lift(f.name.to_text())})
                            .ok_or(UrlError.missing(${lift(f.name.to_text())}))
                            .and_then(|v| percent_decode(v))?,
                    }]
                })
            }
        }
    }
}
```

`percent_encode` / `percent_decode` sind FREIE Funktionen in
`core.net.url`, keine `Text`-Methoden – es gibt kein `url_encode` und
kein `url_decode`. `percent_decode` liefert ein `Result<Text, UrlError>`,
weshalb der Decode-Zweig über `and_then` statt über ein zweites `?` auf
dem Map-Lookup läuft.

Verwendung:

```verum
@derive(UrlLike)
type SearchRequest is { q: Text, page: Int, per_page: Int };

let r = SearchRequest { q: "verum", page: 1, per_page: 20 };
let qs = r.to_url_query();           // "q=verum&page=1&per_page=20"
let back = SearchRequest.from_url_query(&qs)?;
```

Alles auf dieser Seite – Hygiene, `TypeInfo`, `CompileDiag`,
Quote-Splicing, Feld-Iteration, escapesensitive Diagnosen – arbeitet in
dieser einzigen 30-zeiligen Meta-Funktion zusammen.

## Beobachtbarkeit {#observability}

- `verum expand-macros [--filter "@name"] [--show-hygiene] [--stages]`
  – **nicht implementiert**; siehe den Hinweis unten.

:::warning{title="`verum expand-macros` existiert nicht"}
`verum expand-macros --help` antwortet mit
`error: unexpected argument`, und der Name taucht nirgendwo in
`verum --help` auf. Heute gibt es keinen Befehl zum Ausgeben von
Makro-Expansionen – weder unter diesem Namen noch unter `expand`.
:::
- `CompileDiag`-Diagnosen nehmen an der Standard-Fehlerpipeline teil
  (`verum build`, LSP, CI).
- Zeit- und Speicherverbrauch jedes Meta-Aufrufs sind mit
  `verum build --timings` sichtbar und werden auf Wunsch in `MetaBench`
  eingespeist.

## Weiterführende Literatur {#further-reading}

Der Rest des Metaprogrammierungs-Abschnitts:

- **[Kompilierungsmodell](./compilation-model)** – Mehrpass-Architektur,
  Sandbox, Determinismus-Garantien, Budgets.
- **[Makroarten](./macro-kinds)** – die vier Oberflächenformen, wann
  welche wählen, Kompositionsregeln.
- **[Quote und Hygiene](./quote-and-hygiene)** – `quote { ... }`,
  Splice-Operatoren, mark-basierte Hygiene, Capture-Attribute.
- **[Staging](./staging)** – mehrstufiges Quoting, `lift`,
  stufenübergreifende Referenzen, `$$`-Escape.
- **[Token-Stream-API](./token-api)** – `TokenStream`, `Ident`,
  `Literal`, `FnAst`, `TypeAst`, `CompileDiag`, `Span`.
- **[Derives-Katalog](./derives)** – die neun mitgelieferten Derives
  mit exakter Semantik des generierten Codes.
- **[Literal-Handler](./literal-handlers)** – getaggte, suffigierte,
  Interpolations- und kontextadaptive Literale.
- **[Fehlercodes](./error-codes)** – jedes `M4xx`, `M5xx`, `ML6xx` und
  `E4xxx`, das vom Meta-Subsystem ausgegeben wird.

Und in verwandten Abschnitten:

- **[Attribute](/de/docs/language/attributes)** – die benutzerseitige
  Attribut-Referenz.
- **[Referenz → Meta-Funktionen](/de/docs/reference/meta-functions)**
  – die `@`-Präfix-Built-ins (`@const`, `@cfg`, `@stringify`, …).
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)**
  – jedes Standard-`@` mit Ziel und Semantik.
- **[stdlib → meta](/de/docs/stdlib/meta)** – die API-Oberfläche jedes
  Meta-Kontexts.
- **[Cookbook → Ein Derive schreiben](/de/docs/cookbook/write-a-derive)**
  – aufgabenorientierte Schritt-für-Schritt-Anleitung.
- **[Beweis-DSL](/de/docs/language/proof-dsl)** – wie das Taktiksystem
  mit Meta zusammenspielt.
