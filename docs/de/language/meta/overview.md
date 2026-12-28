---
sidebar_position: 1
title: "Metaprogrammierung"
description: "Das Verum-Metaprogrammierungssystem — eine einzige Sprache für Kompilier- und Laufzeit, die Attribute, Derives, Makros, Quotes, Literal-Handler und Kompilierzeit-Reflektion vereint."
locale: "de"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/de/docs/language/meta/overview"
---

# Metaprogrammierung {#metaprogramming}

Metaprogrammierung in Verum ist kein separater Dialekt. **Die Sprache, die Sie
zur Kompilierzeit verwenden, ist dieselbe Sprache wie zur Laufzeit**, mit
demselben Typsystem, derselben Modulauflösung, denselben Kontexten und
denselben Werkzeugen — lediglich auf einer früheren Stufe ausgeführt. Es gibt
keine Trennung zwischen `macro_rules!` und prozeduralen Makros und nirgendwo in
der Syntax ein `!`-Suffix.

Diese Seite ist die Übersichtskarte des Subsystems. Jede Kompilierzeit-Oberflächenform
in Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`,
`f"..."`, `meta fn` und `quote { ... }` — wird über die hier beschriebene
Maschinerie aufgelöst.

Die Auswertung zur Kompilierzeit unterstützt eine Teilmenge von Ausdrucksformen;
dass die Syntax akzeptiert wird, begründet noch keine Unterstützung durch den
Evaluator. Klammern bewahren die Auswertung. Eine nicht unterstützte Auswertung
erzeugt eine Diagnose statt einer impliziten Quotierung: Verwenden Sie
`quote { ... }`, wenn das Ergebnis Syntax statt eines ausgewerteten Wertes sein
soll. Meta-Deklarationen mit nicht instanziierten generischen Parametern werden
nicht allein deshalb ausgeführt, weil sie keine Wertparameter haben.

## Schnellstart {#quick-start}

Werten Sie eine `@const`-Funktion zur Kompilierzeit aus, um ein
`const`-Element zu befüllen, und untersuchen Sie
Kompilierzeit-Quelltextmetadaten mit `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Was Kompilierzeit-Verum Ihnen bietet {#what-compile-time-verum-gives-you}

Vier Fähigkeiten, in aufsteigender Reihenfolge ihrer Ausdrucksstärke:

1. **Auswertung zur Kompilierzeit** — `@const`, Constant Folding und reine
   Kompilierzeitberechnung. Werte werden während der Kompilierung berechnet und
   in die Ausgabe gefaltet.
2. **Codegenerierung** — Derives (`@derive`), benutzerdefinierte Derive-Makros
   (`@derive_macro`), Attribut-Transformationen, funktionsähnliche `meta fn`s
   und deklarative `meta`-Regeln.
3. **Kompilierzeit-Reflektion** — Untersuchen von Typen, Feldern, Varianten,
   Protokollen, Attributen, Projektmetadaten und Modulabhängigkeiten über
   typisierte Meta-Kontexte.
4. **Literalerweiterung** — getaggte Literale (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) und sichere Interpolations-Handler
   (`@interpolation_handler`).

Alle vier laufen in einer deterministischen, abgeschotteten Sandbox zur
Kompilierzeit mit expliziten Fähigkeitsanforderungen, die über dieselbe
`using [...]`-Klausel deklariert werden, die auch für Laufzeitkontexte genutzt
wird.

## Mentales Modell in einem Bild {#mental-model-in-one-picture}

```text
source (.vr)
    │
    │  pass 1: parse every file, register items and meta handlers
    ▼
meta registry  ────────┐
    │                  │
    │  pass 2:         │  handlers run with:
    │  expand macros   │  • full type metadata
    │                  │  • token stream / AST input
    │  ◄──────────────┘  • hygiene context
    ▼
expanded AST
    │
    │  pass 3: type checking, CBGR, contexts, verification
    ▼
VBC bytecode → interpreter / AOT
```

Die mehrstufige Architektur löst das Henne-Ei-Problem: Makros benötigen
Deklarationen zur Inspektion, während die Typprüfung bereits expandierte Makros
benötigt. Indem Deklarationen vor der Expansion über alle Module hinweg
registriert werden, sehen beide Passes ein kohärentes Programm. Siehe
[Kompilierungsmodell](./compilation-model).

## Die Oberflächenformen auf einen Blick {#the-surface-forms-at-a-glance}

### Attribute — Annotationen zur Kompilierzeit {#attributes-compile-time-annotations}

Jedes Konstrukt mit `@`-Präfix in Deklarationsposition ist ein Attribut, das
gegen die Attribut-Registry des Compilers validiert wird:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — synthetisiert `implement P for T`. Siehe [Derives](./derives)
  für die auf dem gewöhnlichen Quellpfad expandierten Derives.
- `@verify(strategy)` — wählt die Verifikationsstrategie für das Element aus.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  steuert das Speicherlayout des Typs.
- `@cfg(predicate)` — bedingte Kompilierung für Elemente, Methoden, Felder,
  Varianten und Blöcke.
- `@differentiable(wrt = "...")` — automatische Differentiation.
- `@specialize` — Spezialisierung von Protokollimplementierungen.

Siehe [Attribute](/de/docs/language/attributes) und
[Attribut-Registry](/de/docs/reference/attribute-registry) für die vollständige
Liste.

### `meta fn` — die Kompilierzeitfunktion {#meta-fn-the-compile-time-function}

Eine `meta fn` ist eine reine Kompilierzeitfunktion. Sie verwendet gewöhnliche
Verum-Syntax für Parameter, generische Einschränkungen, Verfeinerungen und
`using [...]`-Meta-Kontexte und gibt typischerweise einen `TokenStream` zurück:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Eine `meta fn` läuft auf Stufe 1 (Kompilierzeit) innerhalb der
[Meta-Sandbox](./compilation-model#the-meta-sandbox).

### `quote { ... }` — strukturierte Codekonstruktion {#quote-structured-code-construction}

`quote { ... }` erstellt einen `TokenStream` direkt aus Verum-Syntax, wobei
Splice-Operatoren Kompilierzeitwerte einbinden:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` splicet einen Wert in die quotierte Syntax. Zur programmatischen
  Konstruktion aus Namen, Literalen und Streams siehe
  [Aufbau von Token-Streams](./quote-and-hygiene#building-token-streams).
- `$var` ist die Kurzform für `${var}` bei einem Bezeichner.
- `$[for x in xs { ... }]` wiederholt eine Token-Vorlage über eine Sequenz.
- `$(stage N){ expr }` wertet `expr` auf Stufe `N` aus und splicet das Ergebnis.
- `$$var` überschreitet eine Stufengrenze innerhalb verschachtelter Quotes (siehe
  [Staging](./staging)).
- `lift(value)` hebt einen Kompilierzeitwert auf der aktuellen Stufe in Tokens.

Vollständige Referenz: [Quote und Hygiene](./quote-and-hygiene).

### Token-Streams und Reflektion {#token-streams-and-reflection}

Wenn eine Meta-Funktion Tokens oder Typmetadaten direkt inspizieren muss,
verwendet sie `TokenStream` / `TokenTree` / `Token` aus `core.meta.token`,
opake AST-Handles (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`) über `AstAccess` sowie Reflektions-Records
(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) aus
`core.meta.reflection`. Siehe [Token-Stream-API](./token-api).

### Literal-Handler {#literal-handlers}

Getaggte Literale (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)
weisen in `verum_types` nominale Domänentypen zu und arbeiten mit
Compilezeit-Parsern in `LiteralRegistry` zusammen (aufgerufen während
`MacroExpansionPhase` in `verum_compiler::api::compile_with_config`). In der
standardmäßigen CLI-`CompilationPipeline` (`verum check`, `verum run`,
`verum build`) wird die Inhaltsvalidierung von `LiteralRegistry` nicht
ausgeführt — `json#` und `sh#` erhalten einfache strukturelle Prüfungen zur
Parse-Zeit und `sh#` wird direkt zu `ShellCommand.new(...)` abgesenkt.
Benutzerdefinierte Handler werden mit `@tagged_literal("tag")` und
`@interpolation_handler("name")` deklariert. Siehe
[Getaggte Literale](/de/docs/language/tagged-literals) und
[Literal-Handler](./literal-handlers).

### Die vier Makroarten {#the-four-macro-kinds}

Verum gliedert die Syntaxgenerierung zur Kompilierzeit in vier Oberflächenformen
(siehe [Makroarten](./macro-kinds)):

- **Derive** — `@derive(P)` an einer Typdeklaration; gibt `implement`-Blöcke aus.
- **Attribut** — `@name(args)` an einem Element; inspiziert oder transformiert
  Deklarationen.
- **Funktionsähnlich** — `@name(args)` / `@name[...]` / `@name{...}` in
  Ausdrucks- oder Anweisungsposition, mit dem `@`-Präfix (niemals `!`).
- **Deklarativ** — regelbasierte Umschreibung über
  `meta name(x: expr) { pattern => expr }` (`grammar/verum.ebnf` `meta_def`).

## Die vierzehn Kompilierzeit-Kontexte {#the-fourteen-compile-time-contexts}

Jede Meta-Funktion deklariert ihre Kompilierzeitfähigkeiten mit `using [...]`.
Vierzehn Meta-Kontexte sind in `core.meta.contexts` definiert:

| Kontext | Hauptrolle |
|---------|------------|
| `TypeInfo` | Typ-Reflektion — Namen, Felder, Varianten, Generics, Protokolle, Layout |
| `AstAccess` | Parsen von Token-Streams in AST-Handles, AST-Traversierung, Formatierung, Spannen |
| `CompileDiag` | Fehler, Warnungen, Hinweise, Hilfen und strukturierte Diagnose-Builder |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Projektbezogene Dateilesezugriffe (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Build-Konfiguration, Compiler-Version, aktive Ressourcenlimits der Sandbox |
| `MacroState` | Aufrufübergreifendes Caching (`cache_get`, `cache_set`, `memo`) und Abhängigkeitsverfolgung |
| `SourceMap` | Herkunftsverfolgung und Spannen-Mapping für generierten Code |
| `StageInfo` | Aktuelle Stufe, Quote-Zielstufe, Generierungskette, stufenbezogene Limits |
| `ProjectInfo` | Cog-Manifest-Metadaten, Abhängigkeiten, aktivierte Features, Ziel-Triple |
| `CodeSearch` | Codebase-Abfragen nach Funktionen, Typen, Verwendungen und Modulen |
| `Schema` | Strukturelle Validierung generierter `TokenStream`s |
| `DepGraph` | Modulabhängigkeitsgraph, Zykluserkennung, topologische Sortierung |
| `MetaBench` | Zeitmessung zur Kompilierzeit, Speicherverbrauch und Zähler |

Standard-Kontextgruppen (ebenfalls in `core.meta.contexts`) bündeln gängige
Teilmengen: `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
und `MetaFull`. Vollständige API-Details finden Sie unter
**[stdlib → meta](/de/docs/stdlib/meta)**.

## Hygiene in einem Satz {#hygiene-in-one-sentence}

Innerhalb eines `quote { ... }` eingeführte Bezeichner können Bindungen des
Aufrufers nicht versehentlich einfangen, und in ein Quote gesplicete Bezeichner
behalten ihre ursprünglichen Gültigkeitsbereichs-Markierungen. Siehe
[Quote und Hygiene](./quote-and-hygiene).

## Staging in einem Absatz {#staging-in-one-paragraph}

Eine gewöhnliche `meta fn` läuft auf Stufe 1; `quote { ... }` oder
`quote(0) { ... }` darin generiert Laufzeitcode der Stufe 0. Wenn Sie eine
Kompilierzeitfunktion benötigen, die eine weitere Kompilierzeitfunktion
generiert, schreiben Sie `meta(2) fn` mit `quote(1) { ... }` (die Zielstufe ist
stets strikt kleiner als die aktuelle Stufe). Stufenübergreifende Werte
verwenden `lift(value)` oder `$(stage N){ expr }`. Siehe
[Staging](./staging).

## Die Meta-Sandbox in einem Absatz {#the-meta-sandbox-in-one-paragraph}

Jede `meta fn` wird in einer deterministischen Sandbox ausgeführt, die
Netzwerk-I/O, Uhren, Zufallszahlen, das Starten von Prozessen, `unsafe`-Code und
veränderliche globale Variablen verbietet. Der einzige erlaubte
Dateisystemzugriff ist das schreibgeschützte, projektbezogene Laden über
`BuildAssets`. Dadurch bleibt die Kompilierung eine reine Funktion ihrer
Eingaben, was reproduzierbare Builds und inkrementelles Caching ermöglicht.
Siehe [Kompilierungsmodell → Sandbox](./compilation-model#the-meta-sandbox).

## Wann welches Werkzeug wählen {#when-to-reach-for-what}

| Problem | Werkzeug |
|---------|----------|
| `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` oder `Default` hinzufügen | `@derive(...)` |
| Einen benutzerdefinierten Derive-Handler definieren | `@derive_macro("Name")` an einer `meta fn` |
| Kompilierzeitauswertung in eine Konstante inlinen | `@const(expr)` oder eine `meta fn` |
| Ein domänentypisiertes SQL-, Regex-, JSON-, URI- oder Shell-Literal schreiben | Integriertes getaggtes Literal (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Ein domänenspezifisches getaggtes Literal hinzufügen | `@tagged_literal("tag")` an einer `meta fn` |
| Interpolierte Werte automatisch maskieren | `@interpolation_handler("name")` an einer `meta fn` |
| Syntax per Musterabgleich in einfachere Syntax überführen | Deklaratives `meta name(params) { pattern => expr }` |
| Code aus einer Projekt-Schemadatei generieren | `meta fn` mit `using [BuildAssets, Schema, CompileDiag]` |
| Eine Stufe-1-`meta fn` aus einem Stufe-2-Generator erzeugen | `meta(2) fn`, die `quote(1) { ... }` zurückgibt |

## Ein vollständiges kleines Beispiel {#a-complete-small-example}

Ein benutzerdefinierter Derive-Handler, der `to_url_query()` und
`from_url_query()` für einen Record-Typ mithilfe von `TypeInfo`, `Hygiene` und
`CompileDiag` synthetisiert:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` und `UrlErrorKind`
(`MissingScheme`, `InvalidScheme`, `InvalidAuthority`, `InvalidPort`,
`InvalidPercentEscape`, `UrlTooLong`) liegen in `core.net.url`
(`parse_query_map` ist eine anwendungslokale Hilfsfunktion, die
`k=v&...`-Paare in eine `Map<Text, Text>` aufteilt). Beachten Sie, dass
`$[for item in list { ... }]` einen reinen Listen-Bezeichner erwartet (nicht
`list.iter()`) und rohe gequotete Token-Trees expandiert — berechnen Sie
Stufe-1-Bezeichner (`Token.ident`, `lift`) vor `quote` und fügen Sie die
resultierenden Token-Streams per Splicing in die Wiederholung ein.

:::note{title="Aktueller Expansionsstatus für benutzerdefinierte Derives"}

`@derive_macro("Name")` registriert Handler in Pass 1 in der `MetaRegistry` des
Compilers. Auf dem gewöhnlichen Quellkompilierungspfad werden integrierte Derives
(`Clone`, `PartialEq`, `Eq`, `Hash`, sowie `Ord` und `Default` in
Projekt-Builds) direkt expandiert, während nicht angewendete Derive-Namen
`W0507` erzeugen. Siehe [Abgeleitete Protokollimplementierungen](./derives).

:::

## Beobachtbarkeit {#observability}

- `CompileDiag`-Diagnosen fließen durch die Standard-Compiler-Pipeline
  (`verum build`, `verum check`, LSP und CI).
- Zeitmessungs- und Speichermetriken zur Kompilierzeit stehen programmatisch
  über den `MetaBench`-Kontext zur Verfügung.
- Dedizierte CLI-Flags zum Ausgeben von Makroexpansionen (`expand-macros`,
  `--show-expansions`) sind derzeit in `verum build` oder `verum check` nicht
  implementiert.

## Weiterführende Literatur {#further-reading}

Der Rest des Metaprogrammierungs-Leitfadens:

- **[Kompilierungsmodell](./compilation-model)** — mehrstufige Pipeline, Sandbox,
  Determinismusgarantien und Ressourcenlimits.
- **[Makroarten](./macro-kinds)** — Derive-, Attribut-, funktionsähnliche und
  deklarative Formen.
- **[Quote und Hygiene](./quote-and-hygiene)** — `quote { ... }`,
  Splice-Operatoren, `QuoteBuilder` und Sets-of-Scopes-Hygiene.
- **[Staging](./staging)** — mehrstufiges `meta(N)` und `quote(M)`, `lift`,
  `$(stage N){ ... }` und `$$`-Escapes.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` und `core.meta.reflection`.
- **[Derives](./derives)** — mitgelieferte Derives und exakte Semantik des
  generierten Codes.
- **[Literal-Handler](./literal-handlers)** — integrierte getaggte Literale,
  `@tagged_literal` und `@interpolation_handler`.
- **[Diagnosen](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` und `MetaLinter`-Hinweise.

Und in verwandten Abschnitten:

- **[Attribute](/de/docs/language/attributes)** — Anwendungsleitfaden für
  Deklarationsattribute.
- **[Referenz → Meta-Funktionen](/de/docs/reference/meta-functions)** — die
  vollständige Registry der `@name(...)`-Funktionen in Ausdrucksposition.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)** —
  jedes registrierte Deklarationsattribut mit Zielen und Semantik.
- **[stdlib → meta](/de/docs/stdlib/meta)** — API-Oberfläche jedes
  Meta-Kontexts.
- **[Cookbook → ein Derive schreiben](/de/docs/cookbook/write-a-derive)** —
  aufgabenorientierte Schritt-für-Schritt-Anleitung.
- **[Proof-DSL](/de/docs/language/proof-dsl)** — Taktik- und
  Beweisintegration.
