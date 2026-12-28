---
sidebar_position: 1
title: Grammatik (EBNF)
description: Verums vollständige lexikalische und syntaktische Grammatik — die maßgebliche Spezifikation.
locale: "de"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/de/docs/reference/grammar-ebnf"
---

# Grammatik — EBNF {#grammar-ebnf}

Die formale Grammatik (`grammar/verum.ebnf`) definiert die vollständige Oberflächensyntax
von Verum; jeder Parser, jede IDE-Integration und jedes Beweiswerkzeug im Projekt ist
dazu konform.

:::info{title="Maßgebliche Spezifikation"}
Version 3.0 — Formale Grammatikspezifikation.
Alle Parser, IDE-Werkzeuge und Beweiswerkzeuge sind konform zu `grammar/verum.ebnf`.
:::

## Schnellstart {#quick-start}

Sehen Sie Verums zentrale EBNF-Produktionen (Summentyp `type ... is`, `match`-Ausdruck,
Formatliteral `f"..."` und `fn main()`) im Zusammenspiel in einer Datei:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## Lesekonventionen {#reading-conventions}

Die Grammatik verwendet **EBNF im ISO-Stil** mit folgenden Metasymbolen:

| Notation | Bedeutung |
|---|---|
| `=` | Regeldefinition |
| `,` | Konkatenation |
| `\|` | Alternative |
| `[...]` | optional (null- oder einmal) |
| `{...}` | Wiederholung (null- oder mehrmals) |
| `(...)` | Gruppierung |
| `'literal'` oder `"literal"` | Terminalsymbol |
| `..` | Zeichenbereich (z. B. `'a'..'z'`) |
| `(* ... *)` | Kommentar im Quelltext |
| `epsilon` | leere Produktion |

Regelnamen stehen in **`snake_case`**. Terminale stehen in Anführungszeichen.

## In der Grammatik verankerte Designprinzipien {#design-principles-encoded-in-the-grammar}

Jede Produktion spiegelt eine bewusste Sprachentscheidung wider. Sechs Prinzipien ziehen sich durch die gesamte Grammatik:

1. **Minimales reserviertes Kernvokabular** — `let`, `fn` und `is` sind die 3 im Kern
   reservierten Schlüsselwörter, zuzüglich 51 weiterer Token, die in
   Variablenbindungspositionen abgelehnt werden (insgesamt 54 nicht bindbare Bezeichner);
   alle anderen Schlüsselwörter sind kontextabhängig. Siehe [Schlüsselwörter](/de/docs/reference/keywords).
2. **Einheitliche Typdefinitionen** — `type T is …` deckt Records, Varianten,
   Protokolle, Sigma-Typen, induktive/koinduktive Typen, Aliase und
   Existenztypen ab.
3. **Explizites Kontextsystem** — `using [...]` deklariert die Laufzeitkontexte,
   von denen eine Funktion abhängt.
4. **Dreistufige Referenzen** — `&T`, `&checked T`, `&unsafe T`.
5. **Keine Makros mit `!`-Suffix** — jedes Compilezeit-Konstrukt verwendet `@`.
6. **Der `is`-Operator ersetzt Musterprüfungs-Makros** — Muster sind erstklassige
   Elemente in Ausdrücken (`value is Some(x)`).

---

## Ebene 1 — Lexikalische Grammatik {#layer-1-lexical-grammar}

### 1.1 Leerzeichen und Kommentare {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Blockkommentare lassen sich beliebig tief **verschachteln** (`/* außen /* innen */ noch außen */`),
iterativ mit `O(1)`-Stackbedarf nachverfolgt vom nativen Scanner in reinem Rust
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Dokumentationskommentare sind syntaktischer Zucker auf Oberflächenebene (`///` → `@doc("…")`).

### 1.2 Bezeichner {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` und `digit` lassen neben ASCII auch Unicode zu (`unicode_letter`, `unicode_digit`)
— Verum-Quelltext ist vollständig Unicode-fähig. Namen von Typparametern werden
konventionell in UpperCamelCase geschrieben.

### 1.3 Schlüsselwörter {#1-3-keywords}

#### Im Kern reserviert (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Diese drei Kerntoken sind überall reserviert und können niemals als Bezeichner
verwendet werden.

#### Schlüsselwortgruppen der Grammatik und `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Lexer-Token, die in Bindungsposition reserviert sind und zu keiner der obigen Gruppen gehören *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

In Variablenbindungspositionen (`let <name> = ...`, Funktionsparameter und
Musterbindungen) sind **54 Bezeichner nicht bindbar**:

- Die **3 im Kern reservierten Schlüsselwörter**: `let`, `fn`, `is`.
- **45 weitere Schlüsselwörter, die in `crates/verum_fast_parser/src/pattern.rs` mit `error<E071>`
  abgelehnt werden** (insgesamt 48 `E071`-Schlüsselwörter, darunter Kontrollflusswörter,
  `view`, `checked`, `async`, `move`, `in`, `as`, `type`, `where`, `with`, `const`, `static`,
  `unsafe`, `public`, `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`,
  `errdefer`, `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`, `unknown`).
- **6 spezielle Muster-, Literal- oder Receiver-Token**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Siehe [Schlüsselwörter](/de/docs/reference/keywords) für die vollständige 3-stufige
Klassifizierung aller reservierten, nicht bindbaren und kontextabhängigen Schlüsselwörter.

`default` ist kein Lexer-Schlüsselwort — es wird als gewöhnlicher Bezeichner geparst und
innerhalb von `impl_item` kontextabhängig geprüft, sodass `fn default()` und `T.default()`
sauber geparst werden. `cog` ist das kanonische Wurzelmodul-Schlüsselwort; `crate_alias = 'crate'`
wird aus Kompatibilitätsgründen auf dasselbe Token abgebildet.

### 1.4 Literale {#1-4-literals}

#### 1.4.1 Numerische Literale {#1-4-1-numeric}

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

Unterstriche sind an beliebiger Stelle zwischen Ziffern zulässig (`1_000_000`); vor einem
Dezimal-, Oktal- oder Binärsuffix ist kein Unterstrich erforderlich (`42i32`).
Hexadezimale Literale verwenden vor einem Suffix einen Unterstrich (`0xFF_u8`), um
Mehrdeutigkeiten mit Hex-Ziffern zu vermeiden. Der Lexer unterstützt außerdem wissenschaftliche
Gleitkommazahlen ohne Dezimalpunkt (`1e10`) sowie IEEE-754-Hexadezimalgleitkommazahlen (`0x1.8p10`).

#### 1.4.2 Text, Bytes und Zeichen {#1-4-2-text-bytes-and-characters}

Verum kennt **zwei Textliteralformen** (bewusst minimal gehalten):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Dreifache Anführungszeichen (`"""..."""`) sind **immer roh (raw) und mehrzeilenfähig**. Um
`"""` wörtlich einzubetten, verdoppelt man die Anführungszeichen (`"""" ... """"`).
Rohstrings im Rust-Stil (`r#"…"#`) gehören nicht zur kanonischen Syntax. Einzelbyte-Literale
(`b'x'`, `b'\n'`, `b'\x41'`) erzeugen ein `Byte` (`UInt8`) und sind sowohl in Ausdrücken als
auch in Mustern gültig.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Format-Strings (Interpolation) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Beliebige Ausdrücke können interpoliert werden: `f"x = {x}, y = {y + 1:.3}"`.
Dreifach angeführtes `f"""..."""` kombiniert mehrzeiligen Rohtext mit `{...}`-Interpolation.

#### 1.4.4 Getaggte Literale {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Das Format-Tag weist je nach Kategorie einen eigenen nominalen semantischen Typ zu:

| Kategorie | Tags |
|---|---|
| Datenaustausch | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Abfragesprachen | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Mustervergleich | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Bezeichner | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Zeitangaben | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Netzwerk | `ip`, `cidr`, `mac`, `host` |
| Versionierung / Kodierung | `ver`, `semver`, `b64`, `hex`, `pct` |
| Strukturiert | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Code / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Wissenschaftlich | `chem`, `music`, `geo` |
| Benutzerdefiniert | beliebiger `identifier` |

Bei der Typprüfung erhalten Tags wie `json#"…"`, `sql#"""…"""`, `rx#"…"` und `url#"…"`
ihre jeweiligen semantischen Typen (`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) statt
`Text`. Die Inhaltsvalidierung zur Compilezeit über `LiteralRegistry` läuft in
`MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
während die standardmäßige CLI-Pipeline `verum check` / `verum run` derzeit den nominalen Typ
zuweist, ohne den Literalinhalt zu validieren; siehe
[Getaggte Literale](/de/docs/language/tagged-literals).

#### 1.4.5 Zusammengesetzte und kontextadaptive Literale {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Boolesche Literale {#1-4-6-boolean}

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
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` und `<->` sind Spezifikationsjunktoren, die in `requires`, `ensures`
und Beweisaussagen akzeptiert werden. In einem gewöhnlichen Laufzeitausdruck
schreibt man `!a || b` für die Implikation.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Für die vollständige Operatorrangfolge siehe [Operatoren](/de/docs/reference/operators).

### 1.6 Interpunktion {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Ebene 2 — Syntaktische Grammatik {#layer-2-syntactic-grammar}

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

Ein **Layer** ist eine benannte Gruppe von `provide`-Bindungen, und Layer lassen
sich mit `+` komponieren:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Die Kompositionsform übernimmt Layer von links nach rechts; die Initialisierungsreihenfolge
ergibt sich aus den Abhängigkeiten zwischen den bereitgestellten Kontexten, sodass die
geschriebene Reihenfolge nicht der Ausführungsreihenfolge entspricht.

### 2.2 Sichtbarkeit und Attribute {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` wählt eine **semantische Strategie** statt eines bestimmten Solvers —
der Compiler wählt über den Router einen Adapter oder ein Portfolio.
Siehe [SMT-Routing](/de/docs/verification/smt-routing).

Die dreizehn kanonischen Strategien in `verify_strategy` sind auf einer streng
monotonen ν-Ordinal-Leiter angeordnet (siehe
[Graduelle Verifikation](/de/docs/verification/gradual-verification) für die
vollständige Leiter). Die Listenform verkettet eine Fallback-Sequenz:
`@verify([proof, static, runtime])` führt zuerst `proof` aus; bei Fehlschlag fällt es
auf `static` und dann auf `runtime` zurück. Ketten werden von der vertrauenswürdigsten
zur am wenigsten vertrauenswürdigen Strategie geschrieben; der Kernel weist
monotonieverletzende Ketten wie `@verify([runtime, proof])` zurück.

#### Klassifizierung von Attributen {#attribute-classification}

Verums Attribute teilen sich in zwei Architekturklassen auf:

**1. Compiler-interne typisierte Attribute** — werden im Parser namentlich erkannt;
ihre semantische Gestalt liegt in `verum_ast::attr::typed::*`, weil Compiler-Pässe
(TCB, Pipeline, Audit-Walker und CLI-Treiber) zur Compilezeit auf sie dispatchen:

| Attribut | Rolle | Dispatch-Stelle |
|---|---|---|
| `@verify(strategy)` | Auswahl auf der Verifikationsleiter | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Framework-Axiom an der Vertrauensgrenze | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Framework-übergreifende Übersetzungsbrücke | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Extraktion von Programmen, Zeugen und Verträgen | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Aktische Inkraftsetzungs-Annotation | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis-Erreichbarkeitsmarkierung | Audit-Walker |
| `@quantity(0 \| 1 \| omega)` | Quantitative Typ-Multiplizität | Typprüfer |
| `@derive(Protocol, ...)` | Protokoll-Ableitung | Derive-Makros |
| `@cfg(...)` | Bedingte Kompilierung (umfasst ein Element oder `@cfg(...) { ... }`) | Pass für bedingte Kompilierung |
| `@inline` / `@cold` / `@repr(C)` / usw. | Codegenerierungs- und Layout-Hinweise | Codegenerierung |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md)-Architekturmodul-Gestalt | `verum_kernel::arch` und die ATS-V-Compilerphase |

**2. Beratende Attribute des Meta-Systems** — werden über die generische Form
`identifier(args)` geparst; die semantische Validierung liegt in
`core/meta/diakrisis_attrs.vr` (und anderen Meta-Modulen). Es ist keine
Parser-Erweiterung nötig, und Benutzer können analoge Klassifikatoren in ihren
eigenen Meta-Modulen definieren:

| Attribut | Rolle | Meta-Fn |
|---|---|---|
| `@effect(kind)` | Markierung der aktischen Berechnungskategorie | `parse_effect_attr` |
| `@infinity_category(level)` | Markierung der höheren kategorialen Ebene | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Annotation selbst­erhaltender Systeme | `parse_autopoietic` |
| `@ludic_design` | Ludik-Design-Klassifizierung | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Normalisierungsschranke der Schnittelimination | `parse_cut_elimination` |

**Architekturprinzip:** *Typisierte Attribute sind dem compiler-internen Dispatch
vorbehalten, bei dem Leistung oder TCB-Beschränkungen eine Rolle spielen.*
Beratende Markierungen, die nicht am compiler-internen Dispatch teilnehmen, gehören
ins Meta-System — kein Grammatik-Bloat, benutzererweiterbar und eine einzige
Wahrheitsquelle im `.vr`-Quelltext.

#### ATS-V `@arch_module(...)` — Architektur-Typsystem {#ats-v-archmodule-architectural-type-system}

Das typisierte Attribut `@arch_module(...)` nimmt **benannte Argumente** entgegen,
die über die generische Form `attribute_args = named_arg_list` geparst werden (keine neue
Grammatikproduktion). Jedes Feld nutzt kanonische Verum-Syntax wieder: Variantenkonstruktoren
für Enum-typisierte Felder, Listenliterale für Sammlungen und Bezeichnerpfade für Referenzen.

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

Die ATS-V-Phase parst benannte `@arch_module(...)`-Argumente in einen kanonischen
`Shape`-Record, führt Architektur-Anti-Pattern-Prüfungen über den gesamten Katalog
durch und gibt strukturierte Diagnosen aus, die sowohl für Maschinen als auch für
Menschen konzipiert sind.

Siehe [Architektur-als-Typen](../architecture-types/index.md) für die vollständige
Oberfläche des Architektur-Typsystems und den
[Anti-Pattern-Katalog](../architecture-types/anti-patterns/overview.md) für die
Musterreferenz.

### 2.3 Module und Importe {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` ist die kanonische Schreibweise für das Wurzelmodul (`cog.math.Vector`, `public(cog)`);
`crate` wird aus Kompatibilitätsgründen auf dasselbe Token abgebildet. Ein `mount` mit
Sichtbarkeit `public` re-exportiert die eingebundenen Elemente als Teil der öffentlichen
Schnittstelle des umschließenden Moduls.

### 2.4 Typdefinitionen — einheitliche `is`-Syntax {#2-4-type-definitions-unified-is-syntax}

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

Ein **induktiver** Typ wird durch seine Konstruktoren gegeben und ist fundiert — jeder
Wert ist endlich, sodass strukturelle Rekursion darüber terminiert:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Ein **koinduktiver** Typ wird durch seine Destruktoren gegeben — die Beobachtungen, die
an ihm vorgenommen werden können — und seine Werte können unendlich sein. Er ist das,
was `cofix`-Funktionen erzeugen, beurteilt nach Produktivität statt nach Terminierung:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` ist eine akzeptierte Schreibweise derselben Idee in Record-Form, bei der
jedes Feld eine Beobachtung ist. Für den Lexer ist es ein gewöhnlicher Bezeichner,
kein Schlüsselwort:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Records, Varianten und höhere induktive Typen {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record-Typen in Typposition akzeptieren eine optionale nachgestellte Zeilenerweiterung
   für Zeilenpolymorphie. Ein geschlossener Record lässt `| r` weg; ein erweiterbarer Record
   erfasst zusätzliche Felder in der Zeilenvariable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Höhere induktive Typen (HITs) deklarieren Pfadkonstruktoren entweder mit Bereichsendpunkten
(`= a..b`, wobei für höhere Zellen geklammerte Bereiche verschachtelt werden) oder mit
Pfadtyp-Annotationen wie in `core/math/hott.vr`:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Variantennamen liegen in ihrem eigenen Namensraum (`Type.Variant`), sodass kontextabhängige
Wörter und Konstruktornamen nicht mit lokalen Variablen kollidieren.

#### Sigma-Typen (abhängige Paartypen) {#sigma-dependent-pair-types}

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
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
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

(* Verträge für Laufzeitfunktionen: eine Folge von Klauseln nach der Signatur,
   unabhängig vom Rückgabetyp. `@ghost` markiert nur für Beweise bestimmte, ausradierte Klauseln. *)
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

| Modifikator | Semantik |
|---|---|
| `pure` | Vom Compiler verifizierte reine Berechnungseigenschaft (keine E/A oder externe Mutation) |
| `meta`, `meta(N)` | Ausführung zur Compilezeit; gestuft auf Ebene `N` |
| `async` | Asynchroner Funktionskontext, der `.await` in seinem Rumpf erlaubt (Aufrufe werden eifrig ausgeführt und geben den deklarierten Ergebnistyp zurück; für verzögerte Ausführung `spawn` oder explizite `Future<Output = T>`-Werte verwenden) |
| `cofix` | Koinduktiver Fixpunkt; Rumpf muss ein `copattern_body` sein |
| `unsafe` | Erlaubt unsichere Operationen, die manuelle Sicherheitsbeweise erfordern |

#### Parameter {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Eine sichere synchrone Funktion kann `@noescape` auf eine benannte verwaltete Referenz
oder einen verwalteten Receiver anwenden. Die Ausleihe endet an der Aufrufgrenze.
Eine Protokollüberschreibung erbt die Anforderung für den entsprechenden Receiver
oder das entsprechende Argument.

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
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* Kontextpolymorphie *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Sprachmittel auf Typebene {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Typen {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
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

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Referenzen (drei Stufen), Rohzeiger und Lebensdauern {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Verwaltete CBGR-Referenz der Stufe 0 (`ThinRef` 16 Bytes oder `FatRef` 32 Bytes).
- `&checked T` / `&checked mut T` — Durch Escape-Analyse verifizierte Referenz der Stufe 1 (0 ns Laufzeitprüfung).
- `&unsafe T` / `&unsafe mut T` — Ungeprüfte Referenz der Stufe 2 (0 ns, manueller Sicherheitsbeweis).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — Roh- und MMIO-Zeiger für FFI und Bare-Metal-Systemcode.
- `lifetime` (`'a`, `'static`) — aus Kompatibilitäts- und Diagnosegründen lexikalisch erfasst und geparst, anschließend **von CBGR verworfen**; Lebensdauer-Annotationen erlegen der Typprüfung keine Einschränkung auf, da Speichersicherheit durch CBGR-Generationen durchgesetzt wird.

#### Funktionstypen {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rang 2: Der Funktionstyp quantifiziert seine eigenen Typparameter *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Ein benannter Parameter in `callable_input` gilt im Sichtbarkeitsbereich nachfolgender
Parametertypen und des Rückgabetyps und unterstützt damit abhängige Funktionssignaturen.

#### Statische und dynamische Protokolltypen {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` ist der kanonische statische Protokolltyp (zur Compilezeit monomorphisiert,
passend zu `implement P for T` auf Elementebene); `impl P` wird in derselben Position als
kontextabhängiger Bezeichner akzeptiert. `dyn P` wählt dynamisches Dispatch.

#### Abhängige Funktionstypen (Π) {#dependent-function-types-π}

Es gibt keine `Pi`-Produktion, da es keine `Pi`-Oberflächensyntax gibt.
`Π` ist der Kernel-Name für den abhängigen Funktionstyp; ein Programm
schreibt die abhängige Funktion selbst und lässt sie elaborieren:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Beide Formen elaborieren zu demselben `Ty::Pi`-Knoten. `type X is Pi (n: Int) . T;`
ist ein Parse-Fehler — der Parser stoppt beim `.`. Siehe
[Abhängige Typen](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Universenhierarchie {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` bildet die prädikative Hierarchie.
- `Prop : Type(1)` klassifiziert Aussagen; die Universenprüfung allein begründet keine Beweis-Ausradierung (Proof Erasure).
- `max(u, v)` behält beide Ebenen-Operanden bei. `imax` wird nicht unterstützt.
- Ebenenpolymorphie verwendet `universe u` oder `u: Level` in Generics.

Siehe [language/universes.md](../language/universes.md).

#### Tensorliterale und Tensoren der Standardbibliothek {#tensor-literals-and-standard-library-tensors}

CPU-Tensorliterale fester Form verwenden die Ausdrucksproduktion `tensor<shape> Element { ... }`
(`tensor_literal_expr`, §2.11), bei der konkrete Ausdehnungen über `let`-Bindungen und
elementweise Operationen hinweg inferiert und auf Formkompatibilität geprüft werden.
Dynamisch geformte Tensoren in der Standardbibliothek verwenden
`core.math.tensor.Tensor<T>` (ein Alias von `DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Siehe [language/tensor-types.md](../language/tensor-types.md).

#### Linearität bei Typdefinitionen {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Wird an `type_def` angehängt (siehe §2.4). `linear T` muss genau einmal
konsumiert werden; `affine T` höchstens einmal. Unqualifizierte Typen sind
uneingeschränkt. Die Ansteckungsregel propagiert Linearität über Felder
und Varianten nach oben; siehe [language/linearity.md](../language/linearity.md).

#### Kubisch / abhängig {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* verallgemeinert Path<A>(a, b) auf beliebige abhängige
                        Typkonstruktoren, die durch Laufzeitwerte indiziert sind:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Capability-eingeschränkte Typen {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Subtyping-Regel: `T with [A, B, C] <: T with [A, B]`, wenn die Capabilities
eine Obermenge sind.

### 2.8 Protokolle und Implementierungen {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementierungsblock — unterstützt Spezialisierung, Standardelemente und Axiom-Beweise *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inhärente Impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Löst ein benanntes Axiom ein, das im implementierten Protokoll deklariert wurde *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Bindung assoziierter Typen innerhalb von `implement`- / `protocol`-Blöcken.
   Top-Level-Typdefinitionen verwenden immer `is`; nur Bindungen assoziierter
   Typen verwenden `=`. *)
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

#### Dual-Kind-Kontextprotokolle {#dual-kind-context-protocols}

```ebnf
(* Primäre Form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (volle Symmetrie mit Typdefinitionen) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Ein Kontextprotokoll kann **sowohl** als Typschranke (`T: Logger`, 0 ns) als auch als
injizierbarer Kontext (`using [Logger]`, 5–30 ns) verwendet werden.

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

#### Kontextgruppen & `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // Layer-Expansion
provide Database = db;                              // anweisungsbezogene Bindung
provide Database = db in { fetch_user(id) };        // expliziter Blockbereich
provide Db = prod_db, Logger = stderr_log { run() } // Multi-Provide-Block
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

(* Eine Fremddeklaration kann auf `...` enden, entsprechend variadischen C-Prototypen
   wie `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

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
Nachbedingungen, Speichereffekt-Annotationen, Thread-Sicherheit, Fehlerprotokoll
und Eigentumsübertragung. Siehe [FFI](/de/docs/language/ffi).

### 2.11 Ausdrücke {#2-11-expressions}

Die Präzedenzleiter, von oben nach unten (lockerste → stärkste Bindung):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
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
                    | '.' , integer_lit          (* Tupel-Index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* Fehlerweitergabe *)

(* `as` ist NICHT postfix: ein Präfixoperator bindet stärker als `as`, sodass
   `-a as Int` als `(-a) as Int` geparst wird. *)
```

`x |> .method(args)` (`pipe_method_call`) wird zu `x.method(args)` entsuckert.

:::warning{title="Keine verketteten Vergleiche"}
`a < b < c` wird als `(a < b) < c` geparst (linksassoziativ) — ein Typfehler.
Verwenden Sie `a < b && b < c`. Die Grammatik lehnt Verkettungen im Python-Stil
aus Gründen der Vorhersagbarkeit bewusst ab.
:::

#### Destrukturierende Zuweisung {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Primäre Ausdrücke {#primary-expressions}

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

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` macht `Log.note(...)` über den Namen aufrufbar; `inject Log`
benennt die bereitgestellte Kontextinstanz als Wert, zum Weitergeben oder Speichern.

#### Kontrollfluss {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let-Ketten *)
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
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asynchronität / strukturierte Nebenläufigkeit {#async-structured-concurrency}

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
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / gestufte Metaprogrammierung {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* ein $ pro übersprungener Stufenebene *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` spleißt in das unmittelbar umschließende Quote ein (Stufe `N - 1`);
`$$var` in das übergeordnete (`N - 2`); `$$$var` in `N - 3`; und so weiter.

#### Quantoren (Spezifikationen & Beweise) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Drei Formen werden unterstützt: typbasiert (`x: Int`), sammlungsbasiert (`x in items`)
und kombiniert (`x: Int in 0..100 where x > 0`).

#### `typeof` und Mustertest {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* Laufzeit-Typinformation *)

(* `is` ist eine Alternative von comparison_expr (§2.11): Es bindet mit
   Vergleichspräzedenz und nimmt rechts ein Muster entgegen. *)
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

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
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
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Aktive Muster (F#-Stil) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, ohne Parameter *)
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

### 2.14 Konstanten und statische Variablen {#2-14-constants-and-statics}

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

(* Makroaufruf — nur mit @-Präfix *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Eingebaute Compilezeit-Funktionen *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Parsing-Priorität für `@`-Präfixe (vom Parser aufgelöst):
1. `@name item …` → `attribute_item`
2. `@builtin` (wobei `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. bloßes `@name` → `at_literal`

Siehe [Meta-Funktionen](/de/docs/reference/meta-functions) für das vollständige
Register der Compilezeit-Funktionen `@name(...)`.

### 2.16 Typeigenschaften (Compilezeit-Introspektion) {#2-16-type-properties-compile-time-introspection}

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

Dies sind **Funktionen**, keine Makros. Schreiben Sie `print(f"x = {x}")` in gewöhnlicher
Funktionsaufruf-Syntax ohne Makros mit `!`-Suffix.
Siehe [Eingebaute Funktionen](/de/docs/reference/builtins).

### 2.18 Formale Beweise und Verifikation {#2-18-formal-proofs-and-verification}

```ebnf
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

(* Beweisenden können durch geschweifte Klammern begrenzt sein, bloßes `proof ...` oder ohne Rumpf `;`.
   Bei einem geklammerten Beweisrumpf sind beide Klammern erforderlich (fehlendes `}` ergibt E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axiome können auf Modulebene oder in Protokollrümpfen stehen, wo sie zu
   Beweispflichten werden, die an jeder `implement`-Stelle über `proof_clause`
   eingelöst werden (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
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

(* In einem strukturierten Schritt beendet ein ungruppiertes Semikolon die Rechtfertigung;
   verwenden Sie Kommas oder eine geklammerte Taktiksequenz für Zwischenschritte. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Taktikausdrücke und Kombinatoren — siehe Verifikation → Taktik-DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Berechnungsorientierte Beweisketten *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Beispiel-Theorem mit einer berechnungsorientierten Beweiskette:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Ebene 3 — Fehlerbehebung (Error Recovery) {#layer-3-error-recovery}

Die Strategien des Parsers zur Fehlerbehebung sind in der Grammatik kodiert, sodass
sich Werkzeuge über Implementierungen hinweg konsistent verhalten.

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

Wiederaufnahmepunkte: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Der Parser überspringt Token, bis er einen dieser Punkte erreicht, und setzt
dort fort, wobei er pro Fehlerbehebung genau eine Diagnose ohne Fehlerkaskaden ausgibt.

---

## Querverweise {#cross-references}

| Wenn Sie mehr lesen möchten über… | Siehe |
|---|---|
| Verständliche Einführung in diese Produktionen | [Sprache → Syntax](/de/docs/language/syntax) |
| Oberfläche des Typsystems | [Sprache → Typen](/de/docs/language/types), [Verfeinerungstypen](/de/docs/language/refinement-types), [Abhängige Typen](/de/docs/language/dependent-types) |
| Muster im Detail | [Sprache → Muster](/de/docs/language/patterns) |
| Funktionen, Verträge | [Sprache → Funktionen](/de/docs/language/functions) |
| Referenzen, CBGR | [Sprache → Referenzen](/de/docs/language/references), [CBGR](/de/docs/language/cbgr) |
| Semantik des Kontextsystems | [Sprache → Kontextsystem](/de/docs/language/context-system) |
| Async / Nursery / Select | [Sprache → Asynchronität](/de/docs/language/async-concurrency) |
| Makro- / Quote-System | [Sprache → Metaprogrammierung](/de/docs/language/meta/overview) |
| FFI-Grenzverträge | [Sprache → FFI](/de/docs/language/ffi) |
| Semantik der Beweis-DSL | [Verifikation → Beweise](/de/docs/verification/proofs) |
| Operatorpräzedenz-Tabelle | [Referenz → Operatoren](/de/docs/reference/operators) |
| Vollständiger Schlüsselwort-Index | [Referenz → Schlüsselwörter](/de/docs/reference/keywords) |
| Attribut-Semantik | [Referenz → Attributregister](/de/docs/reference/attribute-registry) |

## Werkzeuge {#tooling}

Prüfen Sie jede `.vr`-Quelldatei gegen den Live-Parser und Typprüfer mit
`verum check`:

```bash
verum check path/to/file.vr
```

Syntaxfehler melden die genaue Token-Spanne und das erwartete Grammatikkonstrukt.
Um die vollständige maschinenlesbare Grammatikquelle direkt einzusehen, öffnen Sie
`grammar/verum.ebnf` im Compiler-Repository.
