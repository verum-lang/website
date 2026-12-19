---
sidebar_position: 1
title: Grammatik (EBNF)
description: Verums vollständige lexikalische und syntaktische Grammatik — die maßgebliche Spezifikation.
locale: "de"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/de/docs/reference/grammar-ebnf"
---

# Grammatik — EBNF {#grammar-ebnf}

Diese Seite ist die maßgebliche Spezifikation der konkreten Syntax von Verum.
Die vollständige EBNF umfasst knapp zweitausendfünfhundert Zeilen (Version **3.0**);
jeder Parser, jede IDE-Integration und jedes Beweiswerkzeug im Projekt muss ihr
entsprechen.

:::info{title="Status"}
Version 3.0 — Produktionsreif · Formale Spezifikation.
Alle Parser, IDE-Werkzeuge und Beweiswerkzeuge **müssen** dieser Grammatik
entsprechen.
:::

## Lesekonventionen {#reading-conventions}

Die Grammatik verwendet **EBNF im ISO-Stil** mit den folgenden Metasymbolen:

| Notation | Bedeutung |
|---|---|
| `=` | Regeldefinition |
| `,` | Verkettung |
| `\|` | Alternative |
| `[...]` | optional (null oder einmal) |
| `{...}` | Wiederholung (null- oder mehrmals) |
| `(...)` | Gruppierung |
| `'literal'` oder `"literal"` | Terminalsymbol |
| `..` | Zeichenbereich (z. B. `'a'..'z'`) |
| `(* ... *)` | Kommentar im Quelltext |
| `epsilon` | leere Produktion |

Regelnamen stehen in **`snake_case`**. Terminale sind in Anführungszeichen gesetzt.

## In der Grammatik verankerte Designprinzipien {#design-principles-encoded-in-the-grammar}

Jede Produktion spiegelt eine bewusste Sprachentscheidung wider. Sechs Prinzipien durchziehen alles:

1. **Es gibt genau drei reservierte Schlüsselwörter** — `let`, `fn`, `is`. Alles
   andere ist kontextabhängig.
2. **Vereinheitlichte Typdefinitionen** — `type T is …` deckt Records, Varianten,
   Protokolle, Sigmatypen, Aliase und Existenztypen ab.
3. **Explizites Kontextsystem** — `using [...]` ist für die Kontexte, von denen eine
   Funktion abhängt, verpflichtend.
4. **Dreistufige Referenzen** — `&T`, `&checked T`, `&unsafe T`.
5. **Keine Makros mit `!`-Suffix** — jedes Konstrukt zur Kompilierzeit verwendet `@`.
6. **Der `is`-Operator ersetzt `matches!()`** — Muster sind in Ausdrücken erstklassige
   Konstrukte.

---

## Schicht 1 — Lexikalische Grammatik {#layer-1-lexical-grammar}

### 1.1 Leerraum und Kommentare {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Blockkommentare lassen sich **nicht** schachteln (absichtlich — hält den Lexer trivial).
Dokumentationskommentare sind syntaktischer Zucker an der Oberfläche (`///` → `@doc("…")`).

### 1.2 Bezeichner {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` und `digit` lassen zusätzlich zu ASCII auch Unicode (`unicode_letter`, `unicode_digit`)
zu — Verum-Quelltext ist vollständig Unicode-tauglich. Typparameternamen werden
konventionell in UpperCamelCase geschrieben.

### 1.3 Schlüsselwörter {#1-3-keywords}

#### Reserviert (3) {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Diese sind unter keinen Umständen *jemals* Bezeichner.

#### Kontextabhängig (~60) {#contextual-60}

Gruppiert wie im EBNF-Quelltext:

| Gruppe | Schlüsselwörter |
|---|---|
| **Primär** | `type`, `where`, `using` |
| **Kontrollfluss** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Async / Nebenläufigkeit** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **Modifikatoren** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **Modulsystem** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **Sonstiges** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **Beweis-DSL** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **AST-Ausrichtung** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` steht nicht in der Schlüsselwortliste der Grammatik — es wird in
`impl_item` als kontextabhängiger Bezeichner behandelt, sodass `fn default()` und
`T.default()` weiterhin geparst werden.

### 1.4 Literale {#1-4-literals}

#### 1.4.1 Numerisch {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Unterstriche sind überall innerhalb der Ziffern zulässig (`1_000_000`); vor einem
Suffix ist kein Unterstrich erforderlich (`42i32`).

#### 1.4.2 Text {#1-4-2-text}

Verum kennt **zwei Textliteralformen** (bewusst minimal):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Dreifache Anführungszeichen = **immer roh (raw), mehrzeilenfähig**. Um `"""`
buchstäblich einzubetten, verwenden Sie vier Anführungszeichen (`"""" ... """"`).
Das Rust-ähnliche `r#"…"#` wurde **bewusst entfernt**.

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 Format-Zeichenketten (Interpolation) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

Einbetten beliebiger Ausdrücke: `f"x = {x}, y = {y + 1:.3}"`.

#### 1.4.4 Markierte Literale (Tagged Literals) {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Das Format-Tag ermöglicht eine **Inhaltsvalidierung zur Kompilierzeit** nach Kategorie:

| Kategorie | Tags |
|---|---|
| Datenaustausch | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Abfragesprachen | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Musterabgleich | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Bezeichner | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Zeitlich | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Netzwerk | `ip`, `cidr`, `mac`, `host` |
| Versionierung / Kodierung | `ver`, `semver`, `b64`, `hex`, `pct` |
| Strukturiert | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Code / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| Wissenschaftlich | `chem`, `music`, `geo` |
| Benutzerdefiniert | jeder `identifier` |

`json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` — der Parser leitet an den
Validator des Tags weiter und konstruiert den entsprechenden semantischen Typ
(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) zur Kompilierzeit. Ungültiger
Inhalt ist ein **Kompilierfehler**, keine Laufzeitausnahme.

#### 1.4.5 Zusammengesetzte und kontextadaptive Literale {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token       = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Boolesch {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operatoren {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` und `<->` sind SPEZIFIKATIONS-Junktoren. Sie werden in
`requires` und `ensures` akzeptiert; in einem gewöhnlichen Ausdruck wird `a implies b`
abgelehnt — der Typprüfer meldet, dass der Operator eine
Protokollimplementierung erfordert, und kein Typ in `core/` stellt eine bereit.
Schreiben Sie `!a || b` für eine Laufzeitimplikation.

```verum
fn f(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Die vollständige Präzedenz finden Sie unter [Operatoren](/de/docs/reference/operators).

### 1.6 Interpunktion {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Schicht 2 — Syntaktische Grammatik {#layer-2-syntactic-grammar}

### 2.1 Programme und Elemente {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Ein **Layer** ist eine benannte Gruppe von `provide`-Bindungen, und Layer
lassen sich mit `+` zusammensetzen:

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

Die Kompositionsform übernimmt Layer von links nach rechts; die Initialisierungsreihenfolge
wird aus den Abhängigkeiten zwischen den bereitgestellten Kontexten abgeleitet, sodass
die geschriebene Reihenfolge nicht der Ausführungsreihenfolge entspricht.

### 2.2 Sichtbarkeit und Attribute {#2-2-visibility-and-attributes}

```ebnf
visibility      = ( 'public' | 'pub' ) , [ visibility_restriction ]
                | 'internal' | 'protected' | 'private' | epsilon ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute   = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` wählt eher eine **semantische Strategie** als einen bestimmten
Solver aus — der Compiler wählt gemäß dem Router einen Adapter oder ein Portfolio.
Siehe [SMT-Routing](/de/docs/verification/smt-routing).

Die vierzehn akzeptierten Strategien sind auf einer streng monotonen
ν-Ordinal-Leiter angeordnet (siehe
[Graduelle Verifikation](/de/docs/verification/gradual-verification) für
die vollständige Leiter). Die Listenform verkettet eine Fallback-Sequenz:
`@verify([proof, static, runtime])` führt zuerst `proof` aus; bei Fehlschlag
fällt es auf `static`, dann auf `runtime` zurück. Ketten werden von links nach
rechts zum vertrauenswürdigsten Niveau hin notiert (bzw. mit der höchsten Vertrauensstufe zuerst);
der Kernel weist monotonieverletzende Ketten wie `@verify([runtime, proof])` zurück.
`assume` ist der Ausweg außerhalb der Leiter — seine Verwendung in einer Kette
deaktiviert die Verifikation für den Rest der Kette und wird über
`verum audit --assumptions` im Audit protokolliert.

#### Attributklassifizierung (die Architekturüberarbeitung) {#attribute-classification-the-architecture-rework}

Verums Attribute teilen sich in zwei architektonische Klassen:

**1. Compilerinterne typisierte Attribute** — im Parser anhand des Namens erkannt;
ihre semantische Gestalt liegt in
`verum_ast::attr::typed::*`, weil Rust-Pässe (TCB / Pipeline /
Audit-Walker / CLI-Treiber) zur Kompilierzeit darauf verzweigen:

| Attribut | Spezifikation | Dispatch-Stelle |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | Audit-Walker |
| `@quantity(0 \| 1 \| omega)` | §7.6 | Typprüfer |
| `@derive(Trait, ...)` | §8.7 | Derive-Makros |
| `@cfg(...)` | §3.2 | Bedingte Kompilierung |
| `@inline` / `@cold` / `@repr(C)` / usw. | Sonstiges | Codegenerierungshinweise |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + ATS-V Phase 6.5 |

**2. Hinweis-Attribute des Meta-Systems** — über die generische Form
`identifier(args)` geparst; die semantische Validierung erfolgt in
`core/meta/diakrisis_attrs.vr` (und anderen Meta-Modulen). Keine
Parsererweiterung erforderlich; Benutzer können analoge Klassifikatoren
in ihren eigenen Meta-Modulen definieren:

| Attribut | Spezifikation | Meta-Fn |
|---|---|---|
| `@effect(kind)` | Teil B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Teil B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Teil B §5 | `parse_autopoietic` |
| `@ludic_design` | Teil B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Teil B §10 | `parse_cut_elimination` |

**Architekturprinzip (V8.1 META1)**: *Typisierte Attribute sind
der compilerinternen Zuweisung vorbehalten, wo Leistung oder TCB-Beschränkungen
eine Rolle spielen*. Jeder Hinweis-Marker, der NICHT an der Zuweisung zur
Kompilierzeit teilnimmt, lässt sich BESSER über das Meta-System ausdrücken —
null Grammatik-Ballast, benutzererweiterbar, einzige Quelle der Wahrheit
(Definition + Validierung + Docstring + Spezifikationsverweis alles in einer `.vr`-Datei).

#### ATS-V `@arch_module(...)` — ATS-V-Architekturtypsystem {#ats-v-archmodule-ats-v-architectural-type-system}

Das typisierte Attribut `@arch_module(...)` (gemäß ATS-V-Spezifikation §8) nimmt
**benannte Argumente** entgegen, die über die generische Form `attribute_args =
named_arg_list` geparst werden (keine neue Grammatikproduktion). Jedes Feld
verwendet kanonische Verum-Syntax wieder: Variantenkonstruktoren für Felder mit
Summentypen, Listenliterale für Sammlungen, Bezeichnerpfade für Referenzen.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Konstruktiv
    cve_closure_V_strategy = certified,          // V — @verify-Leiter
    cve_closure_E = AuthenticationServer,        // E — Ausführbarer Einstiegspunkt
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Die ATS-V-Phase (die Phase der Architekturtypprüfung in der Compiler-Pipeline)
parst die benannten Argumente von `@arch_module(...)` in einen kanonischen
`Shape`-Record (Spiegel des kernel-seitigen `Shape`-Typs), führt
Anti-Pattern-Prüfungen über den 40-Muster-Katalog (AP-001..AP-040) aus und gibt
strukturierte Diagnosen mit stabilen RFC-Fehlercodes unter einem
Dual-Audience-Design aus (maschinenlesbar + menschenlesbar auf derselben Oberfläche).

Siehe [Architektur als Typen](../architecture-types/index.md) für die
vollständige Oberfläche des Architekturtypsystems und den
[Anti-Pattern-Katalog](../architecture-types/anti-patterns/overview.md)
für die Referenz der 40 Muster.

### 2.3 Module und Importe {#2-3-modules-and-imports}

```ebnf
mount_stmt       = visibility , ( 'mount' | 'link' ) , mount_tree
                 , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment    = identifier | 'self' | 'super' | 'cog' | crate_alias ;
```

### 2.4 Typdefinitionen — vereinheitlichte `is`-Syntax {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Ein **induktiver** Typ ist durch seine Konstruktoren gegeben und
wohlfundiert — jeder Wert ist endlich, sodass Rekursion darüber
terminiert:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Ein **koinduktiver** Typ ist durch seine DESTRUKTOREN gegeben — die
Beobachtungen, die an ihm gemacht werden können — und seine Werte können
unendlich sein. Er ist das, was `cofix`-Funktionen erzeugen, und wird nach
Produktivität statt nach Terminierung beurteilt:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` ist eine akzeptierte Schreibweise derselben Idee in Record-Form,
bei der jedes Feld eine Beobachtung ist. Für den Lexer ist es ein gewöhnlicher
Bezeichner, kein Schlüsselwort:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Records {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record-Typen (als Typausdrücke) akzeptieren eine optionale nachgestellte
   Row-Erweiterung für Row-Polymorphie (T1-E). Ein geschlossener Record lässt
   die Erweiterung weg; ein erweiterbarer Record erfasst zusätzliche Felder in
   der Row-Variablen. Siehe language/row-polymorphism.md für Semantik,
   das `lacks`-Prädikat und die Splat-Syntax. *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* Bereichsform *)
type Interval is Zero | One   | Seg()  = Zero..One;

// Typannotationsform — spiegelt die in `core/math/hott.vr` durchgängig
// verwendete `Path<C>(a, b)`-Oberflächensyntax wider.
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Variantennamen leben in ihrem eigenen Namensraum (`Type.Variant`), sodass
reservierte Schlüsselwörter wie `loop`, `merid`, `trunc_path` oder `push`
gültige Konstruktorbezeichner sind.

#### Sigma-Typen (abhängige Paare) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protokolle {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Verfeinerungen {#refinements}

```ebnf
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 Funktionen {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = Generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Laufzeitfunktions-Verträge: eine SEQUENZ von Klauseln nach der
   Signatur, unabhängig vom Rückgabetyp — die Stdlib verwendet einfaches
   `requires`/`ensures` durchgängig bei gewöhnlichen `public fn`. Die zuvor
   hier dokumentierte Form `ensures_clause = 'where' , …` ist die
   ZUCKER-Variante, in der kanonischen Grammatik in `where_ensures_clause`
   umbenannt; `@ghost` kann jeder Klausel vorangestellt werden (nur für Beweise, gelöscht). *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

Die **Modifikator-Reihenfolge** ist fest und wird durch die Grammatik erzwungen: `pure → meta(N) → async → cofix → unsafe`.

| Modifikator | Wirkung |
|---|---|
| `pure` | vom Compiler verifizierte Nebenwirkungsfreiheit |
| `meta`, `meta(N)` | Ausführung zur Kompilierzeit; gestuft auf Ebene N |
| `async` | gibt `Future<T>` zurück |
| `cofix` | koinduktiver Fixpunkt; Rumpf muss `copattern_body` sein |
| `unsafe` | umgeht Sicherheitsgarantien |

#### Parameter {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

Eine sichere synchrone Funktion kann `@noescape` auf eine benannte verwaltete
Referenz oder einen verwalteten Empfänger anwenden. Die Ausleihe endet an der
Aufrufgrenze. Eine Protokollüberschreibung erbt die Anforderung für den
entsprechenden Empfänger oder das entsprechende Argument.

### 2.6 Generics {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* Kontextpolymorphie *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### Funktionen auf Typebene {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7: Literale auf Typebene und Meta-Arithmetik in Typ-Position *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Typen {#2-7-types}

```ebnf
type_expr  = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;
never_type     = '!' ;
unknown_type   = 'unknown' ;
```

#### Referenzen (drei Stufen) {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### Funktionstypen {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rang-2: Funktionstyp quantifiziert seine eigenen Typparameter *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### Abhängige Funktionstypen (Π) {#dependent-function-types-π}

Es gibt keine `Pi`-Produktion, weil es keine `Pi`-Oberflächensyntax gibt.
`Π` ist der Name des Kernels für den abhängigen Funktionstyp; ein Programm
schreibt die abhängige Funktion selbst und lässt sie elaborieren:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

Beide Formen elaborieren zum selben `Ty::Pi`-Knoten. `type X is Pi (n: Int) . T;`
ist ein Parse-Fehler — der Parser hält am `.` an. Siehe
[Abhängige Typen](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Universenhierarchie {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` ist die prädikative Hierarchie.
- `Prop : Type(1)` klassifiziert Aussagen; Universenprüfung allein begründet noch keine Beweis-Löschung (Proof Erasure).
- `max(u, v)` behält beide Ebenen-Operanden bei. `imax` wird nicht unterstützt.
- Ebenenpolymorphie verwendet `universe u` oder `u: Level` in Generics.

Siehe [language/universes.md](../language/universes.md).

#### Tensortypen (Form-typisierte Arrays) {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params: kommagetrennte Dimensionen zur Kompilierzeit; jede ist ein
   Ganzzahlliteral, ein gebundener Bezeichner vom Kind Nat oder ein Meta-Arithmetik-
   Ausdruck. Äquivalente generische Form: Tensor<T, [d1, d2, ...]>. *)
```

Zwei äquivalente Formen:

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

Die zugrundeliegende Repräsentation ist ein einzelnes `Type::Tensor { element, shape,
strides }`. Die Formvalidierung für Reshape / Matmul / Broadcast wird
von `tensor_shape_checker` durchgeführt. Siehe [language/tensor-types.md](../language/tensor-types.md).

#### Linearität bei Typdefinitionen {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Hängt an `type_def` (siehe §2.4). `linear T` muss genau einmal konsumiert
werden; `affine T` höchstens einmal. Unqualifizierte Typen sind
uneingeschränkt. Die Ansteckungsregel propagiert Linearität nach oben durch
Felder/Varianten; siehe [language/linearity.md](../language/linearity.md).

#### Kubisch / abhängig {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* verallgemeinert Path<A>(a,b) auf beliebige abhängige
                        Typkonstruktoren, die durch Laufzeitwerte indiziert sind:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Capability-eingeschränkte Typen {#capability-restricted-types}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_name = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                | identifier ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Subtyping-Regel: `T with [A, B, C] <: T with [A, B]`, wenn die Capabilities
eine Obermenge bilden.

### 2.8 Protokolle und Implementierungen {#2-8-protocols-and-implementations}

```ebnf
protocol_item   = protocol_function
                | protocol_type
                | protocol_const
                | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type     = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , [ where_clause ] , [ default_type ] , ';' ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementierungsblock — unterstützt Spezialisierung & Standardelemente *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inhärente Implementierung) *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* Assoziierte Typbindung innerhalb von `implement`- / `protocol`-Blöcken.  *)
(* Unterscheidet sich von Top-Level-`type_def` (§2.4) — nur die assoziierte  *)
(* Typbindung verwendet `=`. Top-Level-Typdefinitionen verwenden IMMER `is`. *)
(*                                                                            *)
(* Beispiel:                                                                  *)
(*   implement Iterator for Range {                                           *)
(*       type Item = Int;            (* diese Produktion *)                   *)
(*       fn next(&mut self) -> ... { ... }                                    *)
(*   }                                                                        *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Kontexte {#2-9-contexts}

#### Kontextdefinitionen {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Duale Kontextprotokolle {#dual-kind-context-protocols}

```ebnf
(* Primäre Form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (volle Symmetrie mit Typdefinitionen) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Ein Kontextprotokoll kann **sowohl** als Typbeschränkung (`T: Logger`,
0 ns) **als auch** als injizierbarer Kontext (`using [Logger]`, 5–30 ns)
verwendet werden.

#### Kontextklauseln (das `using [...]`-System — 5 Formen) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // transformiert
        Logger as primary,                      // mit Alias
        Analytics if cfg.analytics_enabled,     // bedingt
        !Random,                                // negativ — verbietet Random
    ]
{ ... }
```

#### Kontextgruppen & provide {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

```verum
using Pure = [!IO, !State<_>, !Random];
provide Database = db in { fetch_user(id) };
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* Eine FREMDE Deklaration darf auf `...` enden, was den C-Prototyp
   widerspiegelt, den sie beschreibt — `int open(const char *path, int oflag, ...)`.
   Nur eine fremde Deklaration: ein Verum-Funktionsrumpf hat keine Möglichkeit,
   das Ende zu lesen, und ein Aufruf, der eines übergibt, wird abgelehnt. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

(* Grenzverträge *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Jede FFI-Grenze trägt einen **typisierten Vertrag** — Vorbedingungen,
Nachbedingungen, Speichereffekt-Annotationen, Thread-Sicherheit, Fehlerprotokoll,
Eigentumsübertragung. Siehe [FFI](/de/docs/language/ffi).

### 2.11 Ausdrücke {#2-11-expressions}

Die Präzedenzleiter, von oben nach unten (lockerste → engste Bindung):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* rechtsassoziativ *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* Tupelindex *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* Fehlerweitergabe *)

(* `as` ist NICHT postfix: ein Präfixoperator bindet enger als es, sodass *)
(* `-a as Int` gleich `(-a) as Int` ist. Siehe cast_expr in §2.10.         *)
```

:::warning{title="Keine verketteten Vergleiche"}
`a < b < c` wird als `(a < b) < c` (linksassoziativ) geparst — ein Typfehler.
Verwenden Sie `a < b && b < c`. Die Grammatik lehnt Python-artige Ketten
zugunsten der Vorhersagbarkeit bewusst ab.
:::

#### Destrukturierende Zuweisung {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Primärausdrücke {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr     = 'inject' , path ;
```

`using [Log]` macht `Log.note(..)` dem Namen nach aufrufbar; `inject Log`
benennt die INSTANZ, zum Weitergeben oder Speichern.

#### Kontrollfluss {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let-Ketten (RFC-2497-Semantik) *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Closures {#closures}

```ebnf
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Async / Strukturierte Nebenläufigkeit {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Stream-Literale & Comprehensions {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / Gestufte Metaprogrammierung {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* ein $ pro verlassener Stufe *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` fügt in das unmittelbar umschließende `quote` ein (Stufe N−1);
`$$var` in das übergeordnete (N−2); `$$$var` in N−3; und so weiter.

#### Quantoren (Spezifikationen & Beweise) {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Drei Formen werden unterstützt: typbasiert, sammlungsbasiert, kombiniert.

#### `typeof` und Mustertest {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* Laufzeit-Typinformation *)

(* `is` ist eine Alternative von comparison_expr (§2.10): es bindet wie *)
(* `==` und `<`, und nimmt ein MUSTER auf seiner rechten Seite.           *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Muster {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern   = range_bound , range_op , [ range_bound ]
                | range_op , range_bound ;
```

#### Aktive Muster (F#-Stil) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* total, ohne Parameter *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partiell, ohne Parameter *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* mit Parametern *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Totale Muster geben `Bool` zurück; partielle Muster geben `Maybe<T>` zur
Extraktion zurück.

### 2.13 Anweisungen {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Konstanten und statische Elemente {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metaprogrammierung {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Makroaufruf — nur @-Präfix *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Eingebaute Kompilierzeit-Funktionen *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Parsing-Priorität für das `@`-Präfix (vom Parser aufgelöst):
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin` (wobei `builtin ∈ {const, cfg, file, …}`) → **meta_function**
4. bloßes `@name` → **at_literal**

### 2.16 Typeigenschaften (Introspektion zur Kompilierzeit) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Typeigenschaften sind die kanonische Oberfläche für deklariertes Layout und Identität.

### 2.17 Eingebaute Funktionen (kein `!`-Suffix) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Dies sind **Funktionen**, keine Makros. `print(f"x = {x}")` — niemals `print!()`.

### 2.18 Formale Beweise und Verifikation (Abschnitt 2.19 in der EBNF) {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma teilen sich eine Oberfläche: die alte Produktion mit
   fester Reihenfolge deckte nur einen Bruchteil dessen ab, was Parser
   und Stdlib verwenden. Beachte [ generics ] — Form mit spitzen Klammern;
   der alte Verweis auf [ generic_params ] ohne Klammern war ein Spezifikationsdefekt. *)
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Der Beweis eines Theorems kommt in zwei Formen vor, und beide sind in
   Verwendung — im Baum gezählt: 381 geschweift-geklammerte Rümpfe gegenüber
   38 ohne. Beide geschweiften Klammern sind erforderlich; eine fehlende
   schließende Klammer ist E029. *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

axiom_decl     = 'axiom'     , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

(* Axiome dürfen auch in Protokollrümpfen erscheinen (T1-R) — sie werden
   an jeder `implement`-Stelle zu Beweisverpflichtungen und realisieren so
   die modelltheoretische Semantik von Protokollen: eine Implementierung IST
   genau dann ein Modell der Theorie, wenn jedes Axiom für ihre konkreten
   Operationen gilt. *)
corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;
tactic_decl    = 'tactic'    , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                    , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;
proof_justification = 'by' , ( tactic_expr | identifier ) ;

(* Taktik-Kombinatoren — siehe Verifikation → Taktik-DSL *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` unterstützt SOWOHL die Blockform als auch die Lean-artige Listenform *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Gleichungsketten / Berechnungsketten *)
calc_chain =
    'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step =
    calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

| | |
|---|---|
| `theorem sum_first_n(n: Int { self >= 0 })` |  |
| `-> sum(0..=n) == n * (n+1) / 2` |  |
| `{` |  |
| `proof by induction n {` |  |
| `case 0 => qed` |  |
| `case k + 1 => calc {` |  |
| `sum(0..=k+1)` |  |
| `== { by unfold sum }` |  |
| `sum(0..=k) + (k+1)` |  |
| `== { by ih }` |  |
| `k*(k+1)/2 + (k+1)` |  |
| `== { by ring }` |  |
| `(k+1)*(k+2)/2` |  |
| `}` |  |
| `}` |  |
| `}` |  |

---

## Schicht 3 — Fehlerwiederherstellung {#layer-3-error-recovery}

Die Wiederherstellungsstrategien des Parsers sind in der Grammatik kodiert,
sodass sich Werkzeuge über Implementierungen hinweg konsistent verhalten.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Wiederherstellungspunkte: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Der Parser überspringt Tokens, bis er einen solchen Punkt erreicht,
und fährt fort, wobei pro Wiederherstellung eine Diagnose ausgegeben wird (keine Kaskaden).

---

## Querverweise {#cross-references}

| Wenn Sie mehr lesen möchten über… | Siehe |
|---|---|
| Zugänglicher Überblick über diese Produktionen | [Sprache → Syntax](/de/docs/language/syntax) |
| Oberfläche des Typsystems | [Sprache → Typen](/de/docs/language/types), [Verfeinerungstypen](/de/docs/language/refinement-types), [Abhängige Typen](/de/docs/language/dependent-types) |
| Muster im Detail | [Sprache → Muster](/de/docs/language/patterns) |
| Funktionen, Verträge | [Sprache → Funktionen](/de/docs/language/functions) |
| Referenzen, CBGR | [Sprache → Referenzen](/de/docs/language/references), [CBGR](/de/docs/language/cbgr) |
| Semantik des Kontextsystems | [Sprache → Kontextsystem](/de/docs/language/context-system) |
| Async / Nursery / Select | [Sprache → Async](/de/docs/language/async-concurrency) |
| Makro- / Quote-System | [Sprache → Metaprogrammierung](/de/docs/language/meta/overview) |
| FFI-Grenzverträge | [Sprache → FFI](/de/docs/language/ffi) |
| Semantik der Beweis-DSL | [Verifikation → Beweise](/de/docs/verification/proofs) |
| Operator-Präzedenztabelle | [Referenz → Operatoren](/de/docs/reference/operators) |
| Vollständiger Schlüsselwort-Index | [Referenz → Schlüsselwörter](/de/docs/reference/keywords) |
| Attributsemantik | [Referenz → Attributregister](/de/docs/reference/attribute-registry) |

## Werkzeuge {#tooling}

```bash
verum grammar dump            # existiert nicht — siehe Hinweis unten
verum grammar search <rule>   # existiert nicht — siehe Hinweis unten
verum grammar validate FILE   # existiert nicht — siehe Hinweis unten
verum disasm --show-tokens    # existiert nicht — siehe Hinweis unten
```

:::warning{title="Keiner dieser vier Befehle existiert"}
Überprüfen Sie die Befehle mit:

```
$ verum grammar          # existiert nicht
error: unrecognized subcommand 'grammar'
$ verum disasm           # existiert nicht
error: unrecognized subcommand 'disasm'
verum --help    ->  keiner der beiden Namen erscheint
```

Um eine Datei heute gegen die Grammatik zu prüfen, verwenden Sie `verum check FILE` — sie
wird geparst und typgeprüft, und ein Syntaxfehler wird mit der erwarteten Produktion
gemeldet. Um die Grammatik zu lesen, lesen Sie `grammar/verum.ebnf`; sie ist die
deklarierte Quelle der Wahrheit des Projekts und wird durch Messung mit dem Parser
synchron gehalten.
:::

## Version {#version}

Diese Seite gibt Grammatikversion **3.0** wieder — 2.423 Zeilen EBNF.
Zukünftige Revisionen werden im Blog angekündigt und hier querverlinkt.