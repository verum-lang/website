---
sidebar_position: 3
title: "Die vier Makroarten"
description: "Derive-, Attribut-, funktionsähnliche und deklarative Makros in Verum — Syntax, Eingaben, Grammatikfragmente und Compiler-Unterstützung."
locale: "de"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/de/docs/language/meta/macro-kinds"
---

# Die vier Makroarten {#the-four-macro-kinds}

Verum verwendet eine einheitliche `@`-Präfix-Oberfläche über vier
Kompilierzeit-Makroformen hinweg. Es gibt nirgendwo in der Sprache ein
`!`-Makrosuffix; jeder Kompilierzeit-Handler wird mit `meta` deklariert.

| Art | Syntax | Registrierung / Deklaration | Typische Ausgabe |
|-----|--------|-----------------------------|------------------|
| **Derive** | `@derive(Protocol)` an einem Typ | Integriert oder `@derive_macro("Name")` an `meta fn` | Ein oder mehrere `implement`-Blöcke |
| **Attribut** | `@name(args)` an einem Element | Deklarationsattribut oder `meta fn`-Handler | Annotierte / transformierte Elemente |
| **Funktionsähnlich** | `@name(...)`, `@name[...]`, `@name{...}` | Compiler-Meta-Funktion oder `meta fn` | Ein Ausdruck, eine Anweisung oder ein Element |
| **Deklarativ** | `@name(...)` | `meta name(params) { pattern => expr }` | Durch Muster umgeschriebener Ausdruck |

## Schnellstart {#quick-start}

Kombinieren Sie ein deklaratives `@derive(...)`-Attributmakro mit einer
eingebauten Meta-Funktion auf Ausdrucksebene (`@file()`) in einem
ausführbaren Modul:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Ende-zu-Ende unterstützt vs. heute diagnostiziert {#macro-support-matrix}

| Form | Aktueller Compiler-Status | Hinweise |
|---|---|---|
| Eingebautes `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | Ende-zu-Ende in gewöhnlichen Quell- und Projekt-Builds | `Ord` und `Default` werden zusätzlich in Projekt-Builds expandiert |
| Benutzerdefiniertes `@derive_macro("Name")` über `@derive(...)` aufgerufen | In `MetaRegistryPhase` registriert; gewöhnlicher Quellpfad warnt `W0507` | Verwenden Sie explizite `implement`-Blöcke, wenn eine portierbare Quellkompilierung erforderlich ist |
| Eingebaute Deklarationsattribute (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Ende-zu-Ende über Parser, Validierung, Typprüfung und Codegenerierung | Geprüft gegen die Attribut-Registry des Compilers |
| Eingebaute Ausdrucks-Meta-Funktionen (`@cfg(...)`, `@file()`, `@line()`, …) | Ende-zu-Ende für implementierte Roster-Einträge | Nicht implementierte Einträge in der Meta-Funktions-Registry werden an der Aufrufstelle sauber abgewiesen |
| Benutzerdefinierte Attribut- / funktionsähnliche / deklarative `meta`-Makros | Geparst und im Meta-Evaluator bereitgestellt | Siehe [Metaprogrammierungs-Übersicht](./overview) für die aktuelle Kompilierzeit-Kontextmatrix |

## Derive-Makros {#derive-macros}

Integrierte Derives untersuchen eine Typdeklaration und geben gewöhnliche,
typgeprüfte `implement`-Blöcke aus:

- **Gewöhnlicher Quellpfad:** `Clone` (einschließlich `@clone(copy)` auf
  `Copy`-Feldern), `PartialEq`, `Eq`, `Hash`, `TypedRow` und `MysqlTypedRow`.
- **Projekt-Builds:** zusätzlich `Ord` (wobei `PartialOrd` durch die
  Blanket-Implementierung der Standardbibliothek bereitgestellt wird) und
  `Default` für nicht-leere Records.

Siehe [Abgeleitete Protokollimplementierungen](./derives) für die vollständigen
Regeln.

In Pass 1 (`MetaRegistryPhase`) werden benutzerdefinierte Derive-Handler mit
`@derive_macro("Name")` an einer `meta fn` registriert:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Auf dem gewöhnlichen Quellkompilierungspfad gibt das Anfordern eines nicht
unterstützten oder benutzerdefinierten Derives in `@derive(...)` die
Warnung `W0507` aus.

## Attribut-Makros {#attribute-macros}

Attribute werden an Deklarationen (`type`, `fn`, `implement`, `module`,
`field`, `variant`) angehängt und von oben nach unten gestapelt. Integrierte
Attribute (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract` usw.)
werden von `attr_validation.rs` validiert und von Compiler-Passes verarbeitet.

Eine `meta fn`, die auf dem Token-Stream eines Elements arbeitet, empfängt
Tokens über `AstAccess` und gibt transformierte Syntax über `quote { ... }`
aus:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Stapelung und Komposition {#stacking-and-composition}

Mehrere Deklarationsattribute stapeln sich in der deklarierten Reihenfolge:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Zielkompatibilität (`W0401`, sowie ein harter Fehler für `@repr` auf Funktionen),
konfliktierende Paare (`W0402`) und nicht wiederholbare Duplikate (`W0403`)
werden über den gesamten Attribut-Stack hinweg geprüft.

## Funktionsähnliche Makros {#function-like-macros}

Funktionsähnliche Aufrufe verwenden das `@`-Präfix mit runden, eckigen oder
geschweiften Klammern (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

In Ausdrucksposition validiert der Compiler jeden `@name(...)`-Aufruf gegen
`verum_ast::meta_fn::REGISTRY`:

- Integrierte Meta-Funktionen in Ausdrucksposition (`@const`, `@cfg`,
  `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` usw.) sind in
  [Referenz → Meta-Funktionen](/de/docs/reference/meta-functions) aufgelistet.
- Ein unbekanntes `@name(...)` schlägt bei der Kompilierung mit **`E0410`**
  fehl (harter Fehler, wird niemals stillschweigend als `Unit` typisiert).
- Der Aufruf eines benutzerdefinierten `meta`-Makros in Ausdrucksposition
  schlägt mit **`E0441`** fehl (unter Angabe des Makronamens); die
  Makroexpansion auf Ausdrucksebene ist nicht implementiert.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Aufrufsyntax (immer @-Präfix, niemals !):
let rows = @sql_query("SELECT id, name FROM users");
```

Hinweis zu Begrenzern: Im Parser parst ein in geschweiften Klammern
stehendes `@name{ ... }` in Ausdrucksposition sein Inneres als Verum-Ausdrücke
statt als beliebige Fremdsyntax (im Gegensatz zu `quote { ... }`, das
balancierte Token-Trees akzeptiert). Für eingebettete Domänensprachen wie SQL,
JSON oder Shell-Befehle empfiehlt sich die Verwendung von
[getaggten Literalen](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Deklarative Makros (`meta`-Regeln) {#declarative-macros-meta-rules}

Verums deklarative Makroform verwendet das Schlüsselwort `meta` (es gibt kein
separates Schlüsselwort `macro`). Die maßgebliche Grammatik
(`grammar/verum.ebnf` `meta_def`, implementiert in
`crates/verum_fast_parser/src/decl.rs::parse_meta`) lautet:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Form und Verwendung {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Aufruf mit dem @-Präfix:
let origin = @vec3(0.0, 0.0, 0.0);
```

Und eine Logging-Regel mit Verums integriertem `print(...)`:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Aufgerufen als:
@log_value("count", count);
```

:::note{title="Expansionsstatus für meta-Regeln"}

Der Parser akzeptiert `meta name(params) { pattern => expr }`-Deklarationen und
unterdrückt Warnungen wegen unbekannter Namen (`E0410`) für Aufrufe, die auf
eine `meta`-Deklaration im selben Modul passen. Zur Typprüfungszeit meldet der
Aufruf eines benutzerdefinierten `meta`-Makros **`E0441`** (Makroexpansion auf
Ausdrucksebene ist nicht implementiert); verwenden Sie eine gewöhnliche `fn`,
wo Auswertung erforderlich ist.

:::

### Unterstützte `meta_fragment`-Spezifizierer {#supported-metafragment-specifiers}

`grammar/verum.ebnf` definiert neun Fragmentspezifizierer für `meta`-Parameter
(Hinweis: `parse_meta_fragment` akzeptiert derzeit nur `TokenKind::Ident`,
sodass `type` und `pattern` — die der Lexer als Schlüsselwort-Tokens ausgibt —
heute vom Parser abgelehnt werden, während die anderen sieben sauber geparst
werden):

| Spezifizierer | Passt auf | Parser-Status |
|---------------|-----------|---------------|
| `expr` | Einen Ausdruck | Akzeptiert |
| `stmt` | Eine Anweisung | Akzeptiert |
| `type` | Einen Typausdruck | Nur Grammatik (als Schlüsselwort gelext) |
| `pattern` | Ein Match- oder Bindungsmuster | Nur Grammatik (als Schlüsselwort gelext) |
| `ident` | Einen Bezeichner | Akzeptiert |
| `path` | Einen gepunkteten Modul- oder Typpfad (z. B. `core.io.print`) | Akzeptiert |
| `tt` | Einen beliebigen balancierten Token-Tree | Akzeptiert |
| `item` | Eine Top-Level-Elementdeklaration | Akzeptiert |
| `block` | Einen `{ ... }`-Block | Akzeptiert |

Rust-Fragmentnamen (`ty`, `pat`, `literal`, `meta`) sind **keine** gültigen
Verum-Fragmentspezifizierer.

## Wahl der richtigen Form {#choosing-the-right-form}

Wählen Sie den engsten Mechanismus, der passt:

1. **Gewöhnliche `fn` oder generische Funktion** — immer dann, wenn
   Laufzeitabstraktion oder Inlining ausreicht (null Kompilierzeitkomplexität).
2. **`@derive(...)`** — immer dann, wenn eine Protokollimplementierung
   mechanisch aus den Feldern eines Typs folgt (`Clone`, `PartialEq`, `Eq`,
   `Hash`, `Ord`, `Default`).
3. **Getaggtes Literal (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   immer dann, wenn Sie eine Kompilierzeitvalidierung eingebetteter
   Domänensyntax benötigen.
4. **Deklarative `meta`-Regel** — reine syntaktische Umschreibung über die neun
   `meta_fragment`-Kategorien.
5. **`meta fn` mit `quote { ... }`** — allgemeine Codegenerierung zur
   Kompilierzeit, die Reflektion (`TypeInfo`), Diagnosen (`CompileDiag`) und
   Projekt-Assets (`BuildAssets`) kombiniert.

## Fehlerbehandlung innerhalb von Meta-Funktionen {#error-handling-inside-meta-functions}

Geben Sie Diagnosen über `CompileDiag` unter Verwendung von `MetaSpan`-Spannen
aus (von `Hygiene.call_site()`, `Hygiene.def_site()` oder
`MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` hat kein `abort`: Geben Sie den Fehler aus und liefern Sie
`TokenStream.empty()` zurück, damit der Compiler mehrere Diagnosen in einem
einzigen Build melden kann.

## Integration mit dem Meta-Kontextsystem {#integration-with-the-meta-context-system}

Jede `meta fn` deklariert ihre benötigten Kompilierzeitfähigkeiten mit
`using [...]` aus den vierzehn Kontexten in `core.meta.contexts`:

| Aufgabe | Empfohlene Kontexte |
|---------|---------------------|
| Einfaches Derive | `[TypeInfo, AstAccess]` oder `MetaCore` |
| Derive mit Diagnosen und frischen Namen | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Projektbewusste Generierung | `[AstAccess, ProjectInfo, CompileDiag]` |
| Literal-Handler | `[AstAccess, CompileDiag]` |
| Schemagesteuerte Codegenerierung | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Mehrstufiger Generator | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Die Verwendung eines Meta-Builtins ohne Deklaration des erforderlichen Kontexts
löst **`M201`** (`MissingContext`) aus. Siehe **[stdlib → meta](/de/docs/stdlib/meta)**
für die vollständigen Kontext-APIs.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — mehrstufige Registrierung
  und Sandbox-Regeln.
- **[Quote und Hygiene](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder` und Hygiene.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  und `core.meta.reflection`.
- **[Derives](./derives)** — mitgelieferter Derive-Katalog.
- **[Diagnosen](./error-codes)** — `M0xx`–`M6xx` und `E0410`/`E0441`–`E0446`.
