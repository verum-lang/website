---
sidebar_position: 1
title: "Grammatica (EBNF)"
description: "La grammatica lessicale e sintattica completa di Verum: la specifica autorevole."
locale: "it"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/it/docs/reference/grammar-ebnf"
---

# Grammatica — EBNF {#grammar-ebnf}

La grammatica formale (`grammar/verum.ebnf`) definisce l'intera sintassi superficiale
di Verum; ogni parser, integrazione IDE e strumento di dimostrazione nel progetto
vi si conforma.

:::info{title="Specifica autorevole"}
Versione 3.0 — Specifica formale della grammatica.
Tutti i parser, gli strumenti IDE e gli strumenti di dimostrazione sono conformi a `grammar/verum.ebnf`.
:::

## Avvio rapido {#quick-start}

Ecco le produzioni EBNF fondamentali di Verum (tipo somma `type ... is`,
espressione `match`, letterale di formato `f"..."` e `fn main()`) in azione
insieme in un unico file:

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

## Convenzioni di lettura {#reading-conventions}

La grammatica utilizza la notazione **EBNF in stile ISO** con i seguenti metasimboli:

| Notazione | Significato |
|---|---|
| `=` | definizione di regola |
| `,` | concatenazione |
| `\|` | alternativa |
| `[...]` | opzionale (zero o una volta) |
| `{...}` | ripetizione (zero o più volte) |
| `(...)` | raggruppamento |
| `'literal'` o `"literal"` | simbolo terminale |
| `..` | intervallo di caratteri (ad es., `'a'..'z'`) |
| `(* ... *)` | commento nel sorgente |
| `epsilon` | produzione vuota |

I nomi delle regole sono in **`snake_case`**. I terminali sono racchiusi tra virgolette.

## Principi di progettazione codificati nella grammatica {#design-principles-encoded-in-the-grammar}

Ogni produzione riflette una precisa scelta progettuale del linguaggio. Sei principi pervadono l'intera grammatica:

1. **Vocabolario riservato di base minimale** — `let`, `fn` e `is` sono le 3 parole chiave
   riservate di base, con altri 51 token rifiutati in posizione di binding
   di variabile (54 identificatori non associabili in totale); tutte le altre parole chiave sono
   contestuali. Si veda [Parole chiave](/it/docs/reference/keywords).
2. **Definizioni di tipo unificate** — `type T is …` copre record, varianti,
   protocolli, tipi sigma, tipi induttivi/coinduttivi, alias ed
   esistenziali.
3. **Sistema di contesti esplicito** — `using [...]` dichiara i contesti di runtime da cui
   una funzione dipende.
4. **Riferimenti a tre livelli** — `&T`, `&checked T`, `&unsafe T`.
5. **Nessuna macro con suffisso `!`** — ogni costrutto a tempo di compilazione utilizza `@`.
6. **L'operatore `is` sostituisce le macro di test sui pattern** — i pattern sono costrutti di prima classe
   nelle espressioni (`value is Some(x)`).

---

## Livello 1 — Grammatica lessicale {#layer-1-lexical-grammar}

### 1.1 Spazi bianchi e commenti {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

I commenti a blocco possono essere **annidati** a profondità arbitraria (`/* outer /* inner */ still outer */`),
gestiti iterativamente con spazio di stack `O(1)` dallo scanner nativo in puro Rust
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
I commenti di documentazione sono zucchero sintattico superficiale (`///` → `@doc("…")`).

### 1.2 Identificatori {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` e `digit` ammettono Unicode (`unicode_letter`, `unicode_digit`)
oltre all'ASCII — il codice sorgente Verum supporta pienamente Unicode. I nomi dei
parametri di tipo seguono convenzionalmente la notazione UpperCamelCase.

### 1.3 Parole chiave {#1-3-keywords}

#### Parole riservate di base (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Questi tre token fondamentali sono riservati ovunque e non possono mai essere usati come
identificatori.

#### Gruppi di parole chiave della grammatica e `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* Token del lexer riservati in posizione di binding che non appartengono ai gruppi precedenti *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

In posizione di binding di variabile (`let <name> = ...`, parametri di funzione e
binding di pattern), **54 identificatori non sono associabili**:

- Le **3 parole chiave riservate di base**: `let`, `fn`, `is`.
- **45 parole chiave aggiuntive rifiutate con `error<E071>`** in
  `crates/verum_fast_parser/src/pattern.rs` (48 parole chiave `E071` in totale,
  comprese le parole di controllo di flusso, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 token speciali di pattern, letterale o ricevitore**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Si veda [Parole chiave](/it/docs/reference/keywords) per la classificazione completa a 3 livelli
di tutte le parole chiave riservate, non associabili e contestuali.

`default` non è una parola chiave del lexer: viene analizzata come identificatore ordinario e
verificata contestualmente dentro `impl_item`, così che `fn default()` e `T.default()`
vengano analizzati senza ambiguità. `cog` è la parola chiave canonica per il modulo radice; `crate_alias = 'crate'`
produce lo stesso token lessicale per compatibilità.

### 1.4 Letterali {#1-4-literals}

#### 1.4.1 Numerici {#1-4-1-numeric}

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

I trattini bassi sono consentiti in qualsiasi posizione all'interno delle cifre (`1_000_000`); non è
richiesto alcun trattino basso prima di un suffisso decimale, ottale o binario (`42i32`).
I letterali esadecimali utilizzano un trattino basso prima del suffisso (`0xFF_u8`) per evitare
ambiguità con le cifre esadecimali. Il lexer supporta inoltre numeri in virgola mobile in notazione scientifica senza
punto decimale (`1e10`) e numeri in virgola mobile esadecimali IEEE 754 (`0x1.8p10`).

#### 1.4.2 Testo, byte e caratteri {#1-4-2-text-bytes-and-characters}

Verum dispone di **due forme di letterali testuali** (intenzionalmente minimali):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

I tre apici doppi (`"""..."""`) sono **sempre raw e capaci di estendersi su più righe**. Per includere
letteralmente `"""`, raddoppiare le virgolette (`"""" ... """"`). Le stringhe raw in stile Rust `r#"…"#`
non fanno parte della sintassi canonica. I letterali a singolo byte (`b'x'`,
`b'\n'`, `b'\x41'`) producono un `Byte` (`UInt8`) e sono validi sia nelle
espressioni sia nei pattern.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Stringhe di formato (interpolazione) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

È possibile interpolare espressioni arbitrarie: `f"x = {x}, y = {y + 1:.3}"`.
La forma con tre apici doppi `f"""..."""` combina testo raw multiriga con l'interpolazione
`{...}`.

#### 1.4.4 Letterali con tag {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Il tag di formato assegna un tipo semantico nominale dedicato per categoria:

| Categoria | Tag |
|---|---|
| Scambio dati | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Linguaggi di interrogazione | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Pattern matching | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identificatori | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporali | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Rete | `ip`, `cidr`, `mac`, `host` |
| Versionamento / codifica | `ver`, `semver`, `b64`, `hex`, `pct` |
| Strutturati | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Codice / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Scientifici | `chem`, `music`, `geo` |
| Personalizzati | qualsiasi `identifier` |

Durante il controllo dei tipi, tag come `json#"…"`, `sql#"""…"""`, `rx#"…"`
e `url#"…"` ricevono i rispettivi tipi semantici (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) anziché `Text`. La convalida del contenuto a
tempo di compilazione tramite `LiteralRegistry` viene eseguita in
`MacroExpansionPhase` (`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
mentre la pipeline CLI predefinita `verum check` / `verum run` attualmente assegna il
tipo nominale senza convalidare il contenuto del letterale; si veda
[Letterali con tag](/it/docs/language/tagged-literals).

#### 1.4.5 Letterali compositi e adattivi al contesto {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Booleani {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operatori {#1-5-operators}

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

`implies` e `<->` sono connettivi di specifica accettati in `requires`,
`ensures` e nelle proposizioni di dimostrazione. In una normale espressione a runtime, scrivere
`!a || b` per l'implicazione.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Per la precedenza completa, si veda [Operatori](/it/docs/reference/operators).

### 1.6 Punteggiatura {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Livello 2 — Grammatica sintattica {#layer-2-syntactic-grammar}

### 2.1 Programmi ed elementi {#2-1-programs-and-items}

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

Un **layer** è un gruppo nominale di binding `provide`, e i layer si
compongono con `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

La forma di composizione accetta i layer da sinistra a destra; l'ordine di inizializzazione
è derivato dalle dipendenze tra i contesti forniti, quindi
l'ordine scritto non corrisponde all'ordine di esecuzione.

### 2.2 Visibilità e attributi {#2-2-visibility-and-attributes}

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

`@verify` seleziona una **strategia semantica** anziché un risolutore
particolare — il compilatore sceglie un adattatore o un portafoglio tramite il router.
Si veda [Instradamento SMT](/it/docs/verification/smt-routing).

Le tredici strategie canoniche in `verify_strategy` sono disposte su una
scala ν-ordinale strettamente monotona (si veda
[Verifica graduale](/it/docs/verification/gradual-verification) per
la scala completa). La forma a lista concatena una sequenza di ripiego:
`@verify([proof, static, runtime])` esegue prima `proof`; in caso di fallimento
ripiega su `static`, poi su `runtime`. Le catene si scrivono
dalla più fidata alla meno fidata; il kernel rifiuta le catene che violano la monotonia
come `@verify([runtime, proof])`.

#### Classificazione degli attributi {#attribute-classification}

Gli attributi di Verum si suddividono in due classi architetturali:

**1. Attributi tipizzati interni al compilatore** — riconosciuti per nome nel
parser; la loro forma semantica risiede in
`verum_ast::attr::typed::*` perché i passaggi del compilatore (TCB, pipeline,
audit walker e driver CLI) effettuano il dispatch su di essi a tempo di compilazione:

| Attributo | Ruolo | Punto di dispatch |
|---|---|---|
| `@verify(strategy)` | Selezione della scala di verifica | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Assioma di framework al confine fidato | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Ponte di traduzione tra framework | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Estrazione di programmi, testimoni e contratti | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Annotazione di messa in atto attica | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Marcatore di accessibilità Diakrisis | audit walker |
| `@quantity(0 \| 1 \| omega)` | Molteplicità dei tipi quantitativi | type checker |
| `@derive(Protocol, ...)` | Derivazione di protocollo | macro derive |
| `@cfg(...)` | Compilazione condizionale (copre un elemento o `@cfg(...) { ... }`) | passaggio di compilazione condizionale |
| `@inline` / `@cold` / `@repr(C)` / ecc. | Suggerimenti per generazione di codice e layout | generazione di codice |
| `@arch_module(...)` | Forma del modulo architetturale [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` e la fase del compilatore ATS-V |

**2. Attributi consultivi del meta-sistema** — analizzati tramite la forma generica
`identifier(args)`; la validazione semantica risiede in
`core/meta/diakrisis_attrs.vr` (e altri meta-moduli). Non è richiesta alcuna
estensione del parser, e gli utenti possono definire classificatori analoghi
nei propri meta-moduli:

| Attributo | Ruolo | Meta-fn |
|---|---|---|
| `@effect(kind)` | Marcatore di categoria computazionale attica | `parse_effect_attr` |
| `@infinity_category(level)` | Marcatore di livello categoriale superiore | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Annotazione di sistema autopoietico | `parse_autopoietic` |
| `@ludic_design` | Classificazione del design ludico | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Limite di normalizzazione dell'eliminazione dei tagli | `parse_cut_elimination` |

**Principio architetturale:** *gli attributi tipizzati sono riservati al
dispatch interno del compilatore dove contano le prestazioni o i vincoli della TCB*.
I marcatori consultivi che non partecipano al dispatch interno del compilatore appartengono
al meta-sistema — zero appesantimento della grammatica, estensibilità da parte dell'utente e un'unica fonte
di verità nel sorgente `.vr`.

#### ATS-V `@arch_module(...)` — Sistema di tipi architetturale {#ats-v-archmodule-architectural-type-system}

L'attributo tipizzato `@arch_module(...)` accetta **argomenti nominali** analizzati tramite
la forma generica `attribute_args = named_arg_list` (nessuna nuova produzione grammaticale).
Ogni campo riutilizza la sintassi canonica di Verum: costruttori di varianti per campi tipizzati a enum,
letterali lista per le collezioni e percorsi di identificatori per i riferimenti.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Costruttivo
    cve_closure_V_strategy = certified,          // V — Scala @verify
    cve_closure_E = AuthenticationServer,        // E — Punto di ingresso eseguibile
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

La fase ATS-V analizza gli argomenti nominali di `@arch_module(...)` in un record canonico
`Shape`, esegue i controlli degli anti-pattern architetturali sull'intero catalogo ed
emette diagnostiche strutturate progettate sia per consumatori automatici sia per gli sviluppatori.

Si veda [Architettura come tipi](../architecture-types/index.md) per la superficie completa
del sistema di tipi architetturale e il
[catalogo degli anti-pattern](../architecture-types/anti-patterns/overview.md) per
il riferimento ai pattern.

### 2.3 Moduli e importazioni {#2-3-modules-and-imports}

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

`cog` è la parola chiave canonica per il modulo radice (`cog.math.Vector`, `public(cog)`);
`crate` produce lo stesso token lessicale per compatibilità. Un `mount` con visibilità `public`
riesporta gli elementi montati come parte della superficie pubblica del modulo
che lo racchiude.

### 2.4 Definizioni di tipo — sintassi unificata con `is` {#2-4-type-definitions-unified-is-syntax}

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

Un tipo **induttivo** è definito dai suoi costruttori ed è ben fondato — ogni
valore è finito, perciò la ricorsione strutturale su di esso termina:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Un tipo **coinduttivo** è definito dai suoi distruttori — le osservazioni che se ne possono
fare — e i suoi valori possono essere infiniti. È ciò che producono le funzioni `cofix`,
valutate sulla produttività anziché sulla terminazione:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` è una grafia accettata dello stesso concetto in forma di record, dove ogni
campo è un'osservazione. Per il lexer è un identificatore ordinario, non una
parola chiave:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Record, varianti e tipi induttivi superiori {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* I tipi record in posizione di tipo accettano un'estensione di riga finale opzionale
   per il polimorfismo di riga. Un record chiuso omette `| r`; un record estensibile
   cattura i campi aggiuntivi nella variabile di riga. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

I tipi induttivi superiori (HIT) dichiarano costruttori di percorso tramite estremi di
intervallo (`= a..b`, annidando intervalli tra parentesi per le celle superiori) oppure tramite
annotazioni di tipo percorso come in `core/math/hott.vr`:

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

I nomi delle varianti vivono nel proprio spazio dei nomi (`Type.Variant`), pertanto le parole
contestuali e i nomi dei costruttori non entrano in collisione con le variabili locali.

#### Tipi sigma (coppie dipendenti) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protocolli {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Raffinamenti {#refinements}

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

### 2.5 Funzioni {#2-5-functions}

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

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generatore *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Contratti per funzioni a runtime: una sequenza di clausole dopo la firma,
   indipendente dal tipo di ritorno. `@ghost` contrassegna le clausole cancellate usate solo per la dimostrazione. *)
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

**L'ordine dei modificatori** è fisso e imposto dalla grammatica: `pure → meta(N) → async → cofix → unsafe`.

| Modificatore | Semantica |
|---|---|
| `pure` | Proprietà computazionale pura verificata dal compilatore (nessun I/O né mutazione esterna) |
| `meta`, `meta(N)` | Esecuzione a tempo di compilazione; stadiata al livello `N` |
| `async` | Contesto di funzione asincrona che consente `.await` nel proprio corpo (le chiamate vengono eseguite immediatamente e restituiscono il tipo di risultato dichiarato; usare `spawn` o valori espliciti `Future<Output = T>` per l'esecuzione differita) |
| `cofix` | Punto fisso coinduttivo; il corpo deve essere `copattern_body` |
| `unsafe` | Consente operazioni non sicure che richiedono prove manuali di sicurezza |

#### Parametri {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Una funzione sincrona sicura può applicare `@noescape` a un riferimento gestito
nominato o a un ricevitore gestito. Il prestito termina al confine della chiamata.
Un override di protocollo eredita il requisito sul corrispondente ricevitore
o argomento.

### 2.6 Generici {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* polimorfismo di contesto *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Funzionalità a livello di tipo {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Tipi {#2-7-types}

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

#### Riferimenti (tre livelli), puntatori grezzi e lifetime {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Riferimento CBGR gestito di Livello 0 (`ThinRef` 16 byte o `FatRef` 32 byte).
- `&checked T` / `&checked mut T` — Riferimento di Livello 1 verificato tramite analisi di escape (controllo a runtime 0 ns).
- `&unsafe T` / `&unsafe mut T` — Riferimento di Livello 2 non controllato (0 ns, prova manuale di sicurezza).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — puntatori grezzi e MMIO per codice FFI e di sistema bare-metal.
- `lifetime` (`'a`, `'static`) — analizzato dal lexer e dal parser per compatibilità e diagnostica, poi **scartato da CBGR**; le annotazioni di lifetime non impongono alcun vincolo di type-checking perché la sicurezza della memoria è garantita dalle generazioni CBGR.

#### Tipi funzione {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: il tipo funzione quantifica i propri parametri di tipo *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Un parametro nominale in `callable_input` ha ambito sui tipi dei parametri successivi e
sul tipo di ritorno, supportando firme di funzioni dipendenti.

#### Tipi di protocollo statici e dinamici {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` è il tipo di protocollo statico canonico (monomorfizzato a tempo di
compilazione, in corrispondenza con `implement P for T` a livello di elemento); `impl P` è accettato come
identificatore contestuale nella stessa posizione. `dyn P` seleziona il dispatch dinamico.

#### Tipi funzione dipendenti (Π) {#dependent-function-types-π}

Non esiste alcuna produzione `Pi`, perché non esiste una sintassi superficiale `Pi`.
`Π` è il nome interno al kernel per il tipo di funzione dipendente; un programma
scrive direttamente la funzione dipendente e lascia che venga elaborata:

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

Entrambe le forme vengono elaborate nello stesso nodo `Ty::Pi`. `type X is Pi (n: Int) . T;`
è un errore di parsing — il parser si arresta al `.`. Si veda
[tipi dipendenti](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Gerarchia degli universi {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` è la gerarchia predicativa.
- `Prop : Type(1)` classifica le proposizioni; il solo controllo degli universi non stabilisce la cancellazione delle prove.
- `max(u, v)` conserva entrambi gli operandi di livello. `imax` non è supportato.
- Il polimorfismo di livello usa `universe u` oppure `u: Level` nei generici.

Si veda [language/universes.md](../language/universes.md).

#### Letterali tensoriali e tensori della libreria standard {#tensor-literals-and-standard-library-tensors}

I letterali tensoriali CPU a forma fissa utilizzano la produzione di
espressione `tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11),
dove le estensioni concrete vengono inferite e verificate per forma nei legami
`let` e nelle operazioni elemento per elemento. I tensori con forma dinamica
nella libreria standard usano `core.math.tensor.Tensor<T>` (un alias di
`DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Si veda [language/tensor-types.md](../language/tensor-types.md).

#### Linearità nelle definizioni di tipo {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Si applica a `type_def` (si veda §2.4). `linear T` deve essere consumato
esattamente una volta; `affine T` al più una volta. I tipi non qualificati sono
privi di restrizioni. La regola di contagio propaga la linearità verso l'alto attraverso
campi e varianti; si veda [language/linearity.md](../language/linearity.md).

#### Cubici / dipendenti {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalizza Path<A>(a, b) a costruttori di tipi
                        dipendenti arbitrari indicizzati da valori a runtime:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Tipi ristretti da capability {#capability-restricted-types}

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

Regola di sottotipizzazione: `T with [A, B, C] <: T with [A, B]` quando le capability
sono un sovrainsieme.

### 2.8 Protocolli e implementazioni {#2-8-protocols-and-implementations}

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

(* Blocco di implementazione — supporta specializzazione, elementi predefiniti e prove di assiomi *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (impl inerente) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Soddisfa un assioma nominale dichiarato nel protocollo implementato *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Binding di tipo associato dentro blocchi `implement` / `protocol`.
   Le definizioni di tipo di livello superiore usano sempre `is`; solo i binding di tipi
   associati usano `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Contesti {#2-9-contexts}

#### Definizioni di contesto {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Protocolli di contesto a doppio genere {#dual-kind-context-protocols}

```ebnf
(* Forma primaria *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternativa (piena simmetria con le definizioni di tipo) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Un protocollo di contesto può essere utilizzato **sia** come vincolo di tipo (`T: Logger`,
0 ns) sia come contesto iniettabile (`using [Logger]`, 5–30 ns).

#### Clausole di contesto (il sistema `using [...]` — 5 forme) {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // trasformato
        Logger as primary,                      // con alias
        Analytics if cfg.analytics_enabled,     // condizionale
        !Random,                                // negativo — vieta Random
    ]
{ ... }
```

#### Gruppi di contesti e `provide` {#context-groups-provide}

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

provide AppLayer;                                   // espansione di layer
provide Database = db;                              // binding con ambito a livello di istruzione
provide Database = db in { fetch_user(id) };        // ambito di blocco esplicito
provide Db = prod_db, Logger = stderr_log { run() } // blocco multi-provide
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

(* Una dichiarazione esterna può terminare con `...`, rispecchiando i prototipi C variadici
   come `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Contratti di confine *)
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

Ogni confine FFI porta con sé un **contratto tipizzato** — precondizioni,
postcondizioni, annotazioni sugli effetti di memoria, thread-safety, protocollo
degli errori e trasferimento della proprietà. Si veda [FFI](/it/docs/language/ffi).

### 2.11 Espressioni {#2-11-expressions}

La scala di precedenza, dall'alto verso il basso (legame più debole → più stretto):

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* associativo a destra *)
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
                    | '.' , integer_lit          (* indice di tupla *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagazione *)

(* `as` NON è postfisso: un operatore prefisso lega più strettamente di esso,
   quindi `-a as Int` viene analizzato come `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) viene trasformato tramite desugaring in `x.method(args)`.

:::warning{title="Nessun confronto concatenato"}
`a < b < c` viene analizzato come `(a < b) < c` (associativo a sinistra) — un errore di tipo.
Usare `a < b && b < c`. La grammatica rifiuta deliberatamente le catene in stile Python
per garantire prevedibilità.
:::

#### Assegnamento con destrutturazione {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Espressioni primarie {#primary-expressions}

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

`using [Log]` rende `Log.note(...)` chiamabile per nome; `inject Log`
nomina l'istanza di contesto fornita come valore, per passarla oltre o memorizzarla.

#### Controllo di flusso {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* catene if-let *)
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

#### Closure {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asincronia / concorrenza strutturata {#async-structured-concurrency}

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

#### Letterali stream e comprehension {#stream-literals-comprehensions}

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

#### Quote / metaprogrammazione stadiata {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* un $ per ogni livello di stadio superato *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` esegue lo splice nel quote immediatamente circostante (stadio `N - 1`);
`$$var` nel genitore (`N - 2`); `$$$var` in `N - 3`; e così via.

#### Quantificatori (specifiche e dimostrazioni) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Sono supportate tre forme: basata su tipo (`x: Int`), basata su collezione (`x in items`)
e combinata (`x: Int in 0..100 where x > 0`).

#### `typeof` e test sui pattern {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* informazioni di tipo a runtime *)

(* `is` è un'alternativa di comparison_expr (§2.11): lega alla precedenza dei confronti
   e accetta un pattern sulla destra. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Pattern {#2-12-patterns}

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

#### Pattern attivi (in stile F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* totale, senza parametri *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* parziale, senza parametri *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* con parametri *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

I pattern totali restituiscono `Bool`; i pattern parziali restituiscono `Maybe<T>` per
l'estrazione.

### 2.13 Istruzioni {#2-13-statements}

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

### 2.14 Costanti e variabili statiche {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metaprogrammazione {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Invocazione di macro — solo prefisso @ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Funzioni integrate a tempo di compilazione *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Priorità di parsing del prefisso `@` (risolta dal parser):
1. `@name item …` → `attribute_item`
2. `@builtin` (dove `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` isolato → `at_literal`

Si veda [Meta-funzioni](/it/docs/reference/meta-functions) per il registro completo delle
funzioni `@name(...)` a tempo di compilazione.

### 2.16 Proprietà di tipo (introspezione a tempo di compilazione) {#2-16-type-properties-compile-time-introspection}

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

Le proprietà di tipo sono la superficie canonica per il layout dichiarato e l'identità.

### 2.17 Funzioni integrate (nessun suffisso `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Queste sono **funzioni**, non macro. Scrivere `print(f"x = {x}")` usando la normale
sintassi di chiamata di funzione, senza macro con suffisso `!`.
Si veda [Funzioni integrate](/it/docs/reference/builtins).

### 2.18 Prove formali e verifica {#2-18-formal-proofs-and-verification}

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

(* Le code di prova possono essere delimitate da graffe, nude `proof ...`, oppure prive di corpo `;`.
   Entrambe le graffe sono richieste in un corpo di prova tra graffe (una `}` mancante è E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Gli assiomi possono apparire nell'ambito del modulo o dentro i corpi di protocollo, dove
   diventano obblighi di prova soddisfatti tramite `proof_clause` in ogni sito
   `implement` (§2.8). *)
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

(* In un passo strutturato, un punto e virgola non raggruppato termina la giustificazione;
   usare virgole oppure una sequenza di tattiche tra parentesi/graffe per i passi intermedi. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Espressioni di tattica e combinatori — si veda Verifica → DSL delle tattiche *)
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

(* Catene di prova calcolative *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Esempio di teorema con una catena di prova calcolativa:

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

## Livello 3 — Ripristino dagli errori {#layer-3-error-recovery}

Le strategie di ripristino del parser sono codificate nella grammatica affinché gli strumenti
si comportino in modo coerente tra le varie implementazioni.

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

Punti di ripristino: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Il parser salta i token fino a raggiungerne uno e riprende,
emettendo una diagnostica per ogni ripristino senza errori a cascata.

---

## Riferimenti incrociati {#cross-references}

| Se desideri approfondire… | Vedi |
|---|---|
| Presentazione introduttiva di queste produzioni | [Linguaggio → Sintassi](/it/docs/language/syntax) |
| Superficie del sistema di tipi | [Linguaggio → Tipi](/it/docs/language/types), [Tipi di raffinamento](/it/docs/language/refinement-types), [Tipi dipendenti](/it/docs/language/dependent-types) |
| Pattern in dettaglio | [Linguaggio → Pattern](/it/docs/language/patterns) |
| Funzioni, contratti | [Linguaggio → Funzioni](/it/docs/language/functions) |
| Riferimenti, CBGR | [Linguaggio → Riferimenti](/it/docs/language/references), [CBGR](/it/docs/language/cbgr) |
| Semantica del sistema di contesti | [Linguaggio → Sistema di contesti](/it/docs/language/context-system) |
| Asincronia / nursery / select | [Linguaggio → Asincronia](/it/docs/language/async-concurrency) |
| Sistema di macro / quote | [Linguaggio → Metaprogrammazione](/it/docs/language/meta/overview) |
| Contratti di confine FFI | [Linguaggio → FFI](/it/docs/language/ffi) |
| Semantica del DSL di prova | [Verifica → Prove](/it/docs/verification/proofs) |
| Tabella delle precedenze degli operatori | [Riferimento → Operatori](/it/docs/reference/operators) |
| Indice completo delle parole chiave | [Riferimento → Parole chiave](/it/docs/reference/keywords) |
| Semantica degli attributi | [Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry) |

## Strumenti {#tooling}

Verifica qualsiasi file sorgente `.vr` rispetto al parser e al type checker attivi con
`verum check`:

```bash
verum check path/to/file.vr
```

Gli errori di sintassi segnalano l'intervallo esatto del token e il costrutto grammaticale atteso.
Per ispezionare direttamente l'intero sorgente della grammatica leggibile dalle macchine, aprire
`grammar/verum.ebnf` nel repository del compilatore.
