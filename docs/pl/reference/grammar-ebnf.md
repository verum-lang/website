---
sidebar_position: 1
title: Gramatyka (EBNF)
description: Pełna gramatyka leksykalna i składniowa języka Verum — autorytatywna specyfikacja.
locale: "pl"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/pl/docs/reference/grammar-ebnf"
---

# Gramatyka — EBNF {#grammar-ebnf}

Gramatyka formalna (`grammar/verum.ebnf`) definiuje pełną składnię
powierzchniową języka Verum; każdy parser, integracja IDE i narzędzie
dowodowe w projekcie są z nią zgodne.

:::info{title="Autorytatywna specyfikacja"}
Wersja 3.0 — Specyfikacja gramatyki formalnej.
Wszystkie parsery, narzędzia IDE i narzędzia dowodowe są zgodne z `grammar/verum.ebnf`.
:::

## Szybki start {#quick-start}

Zobacz podstawowe produkcje EBNF języka Verum (typ sumy `type ... is`, wyrażenie `match`,
literał formatujący `f"..."` oraz `fn main()`) działające razem w jednym pliku:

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

## Konwencje zapisu {#reading-conventions}

Gramatyka wykorzystuje **EBNF w stylu ISO** z następującymi metasymbolami:

| Notacja | Znaczenie |
|---|---|
| `=` | definicja reguły |
| `,` | konkatenacja |
| `\|` | alternatywa |
| `[...]` | element opcjonalny (zero lub jeden) |
| `{...}` | powtórzenie (zero lub więcej) |
| `(...)` | grupowanie |
| `'literal'` lub `"literal"` | symbol terminalny |
| `..` | zakres znaków (np. `'a'..'z'`) |
| `(* ... *)` | komentarz w źródle |
| `epsilon` | produkcja pusta |

Nazwy reguł zapisywane są w konwencji **`snake_case`**. Symbole terminalne ujęto w cudzysłowy.

## Zasady projektowe zakodowane w gramatyce {#design-principles-encoded-in-the-grammar}

Każda produkcja odzwierciedla świadomą decyzję projektową języka. Sześć z nich przenika całą specyfikację:

1. **Minimalny rdzeń słów zastrzeżonych** — `let`, `fn` oraz `is` to 3 główne
   słowa kluczowe zastrzeżone, z dodatkowymi 51 tokenami odrzucanymi na pozycji
   wiązania zmiennej (łącznie 54 identyfikatory niemożliwe do związania); wszystkie
   pozostałe słowa kluczowe są kontekstowe. Zobacz [Słowa kluczowe](/pl/docs/reference/keywords).
2. **Zunifikowane definicje typów** — `type T is …` obejmuje rekordy, warianty,
   protokoły, typy sigma, typy indukcyjne/koindukcyjne, aliasy oraz typy
   egzystencjalne.
3. **Jawny system kontekstów** — `using [...]` deklaruje konteksty uruchomieniowe,
   od których zależy funkcja.
4. **Referencje trójpoziomowe** — `&T`, `&checked T`, `&unsafe T`.
5. **Brak makr z przyrostkiem `!`** — każda konstrukcja czasu kompilacji używa `@`.
6. **Operator `is` zastępuje makra testujące wzorce** — wzorce są elementami
   pierwszej klasy w wyrażeniach (`value is Some(x)`).

---

## Warstwa 1 — Gramatyka leksykalna {#layer-1-lexical-grammar}

### 1.1 Białe znaki i komentarze {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Komentarze blokowe **zagnieżdżają się** na dowolną głębokość (`/* outer /* inner */ still outer */`),
śledzoną iteracyjnie ze złożonością pamięciową stosu `O(1)` przez natywny skaner
w czystym języku Rust (`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Komentarze dokumentacyjne stanowią lukier składniowy (`///` → `@doc("…")`).

### 1.2 Identyfikatory {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` i `digit` dopuszczają znaki Unicode (`unicode_letter`, `unicode_digit`)
oprócz ASCII — kod źródłowy Verum w pełni obsługuje Unicode. Nazwy parametrów
typów są konwencjonalnie zapisywane w UpperCamelCase.

### 1.3 Słowa kluczowe {#1-3-keywords}

#### Rdzeniowe słowa zastrzeżone (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Te trzy rdzeniowe tokeny są zastrzeżone wszędzie i nigdy nie mogą być używane jako
identyfikatory.

#### Grupy słów kluczowych gramatyki oraz `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* Lexer tokens reserved in binding position that do not belong to the groups above *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

Na pozycji wiązania zmiennej (`let <name> = ...`, parametry funkcji oraz
wiązania we wzorcach) **54 identyfikatorów nie można związać**:

- **3 rdzeniowe słowa kluczowe zastrzeżone**: `let`, `fn`, `is`.
- **45 dodatkowych słów kluczowych odrzucanych błędem `error<E071>`** w
  `crates/verum_fast_parser/src/pattern.rs` (łącznie 48 słów kluczowych `E071`,
  w tym słowa sterowania przepływem, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 specjalnych tokenów wzorców, literałów lub odbiorników**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Zobacz [Słowa kluczowe](/pl/docs/reference/keywords), aby zapoznać się z pełną
3-poziomową klasyfikacją wszystkich słów zastrzeżonych, niemożliwych do związania
i kontekstowych.

`default` nie jest słowem kluczowym leksera — jest parsowane jako zwykły
identyfikator i sprawdzane kontekstowo wewnątrz `impl_item`, dzięki czemu
`fn default()` oraz `T.default()` parsują się bez przeszkód. `cog` jest
kanonicznym słowem kluczowym modułu głównego; `crate_alias = 'crate'`
w analizie leksykalnej daje ten sam token dla zachowania zgodności.

### 1.4 Literały {#1-4-literals}

#### 1.4.1 Liczbowe {#1-4-1-numeric}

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

Podkreślenia są dozwolone w dowolnym miejscu wewnątrz cyfr (`1_000_000`); przed
przyrostkiem dziesiętnym, ósemkowym lub binarnym podkreślenie nie jest wymagane (`42i32`).
Literały szesnastkowe używają podkreślenia przed przyrostkiem (`0xFF_u8`), aby uniknąć
niejednoznaczności z cyframi szesnastkowymi. Lekser obsługuje również liczby
zmiennoprzecinkowe w notacji naukowej bez kropki dziesiętnej (`1e10`) oraz
szesnastkowe liczby zmiennoprzecinkowe IEEE 754 (`0x1.8p10`).

#### 1.4.2 Tekst, bajty i znaki {#1-4-2-text-bytes-and-characters}

Verum ma **dwie formy literałów tekstowych** (celowo minimalne):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Potrójny cudzysłów (`"""..."""`) jest **zawsze surowy (raw) i wielowierszowy**.
Aby osadzić `"""` dosłownie, należy podwoić cudzysłowy (`"""" ... """"`). Surowe
napisy w stylu Rusta `r#"…"#` nie należą do składni kanonicznej. Literały
jednobajtowe (`b'x'`, `b'\n'`, `b'\x41'`) tworzą wartość typu `Byte` (`UInt8`) i są
poprawne zarówno w wyrażeniach, jak i we wzorcach.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Napisy formatowane (interpolacja) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Można interpolować dowolne wyrażenia: `f"x = {x}, y = {y + 1:.3}"`.
Potrójnie cytowane `f"""..."""` łączą surowy tekst wielowierszowy z interpolacją `{...}`.

#### 1.4.4 Literały ze znacznikiem {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Znacznik formatu przypisuje dedykowany nominalny typ semantyczny według kategorii:

| Kategoria | Znaczniki |
|---|---|
| Wymiana danych | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Języki zapytań | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Dopasowywanie wzorców | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identyfikatory | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Czasowe | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Sieciowe | `ip`, `cidr`, `mac`, `host` |
| Wersjonowanie / kodowanie | `ver`, `semver`, `b64`, `hex`, `pct` |
| Strukturalne | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Kod / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Naukowe | `chem`, `music`, `geo` |
| Niestandardowe | dowolny `identifier` |

Podczas sprawdzania typów znaczniki takie jak `json#"…"`, `sql#"""…"""`, `rx#"…"`
oraz `url#"…"` otrzymują odpowiadające im typy semantyczne (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) zamiast `Text`. Walidacja zawartości w czasie
kompilacji przez `LiteralRegistry` uruchamia się w fazie `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
podczas gdy domyślny potok CLI
`verum check` / `verum run` przypisuje obecnie typ nominalny bez walidacji
zawartości literału; zobacz [Literały ze znacznikiem](/pl/docs/language/tagged-literals).

#### 1.4.5 Literały złożone i adaptacyjne kontekstowo {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Logiczne {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operatory {#1-5-operators}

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

`implies` oraz `<->` są spójnikami specyfikacji akceptowanymi w klauzulach `requires`,
`ensures` oraz w zdaniach dowodowych. W zwykłym wyrażeniu wykonywalnym w czasie
uruchomienia dla implikacji należy zapisać `!a || b`.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Pełną tabelę priorytetów opisano w sekcji [Operatory](/pl/docs/reference/operators).

### 1.6 Interpunkcja {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Warstwa 2 — Gramatyka składniowa {#layer-2-syntactic-grammar}

### 2.1 Programy i elementy {#2-1-programs-and-items}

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

**Warstwa** (`layer`) jest nazwaną grupą wiązań `provide`, a warstwy
łączą się operatorem `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Forma kompozycji przyjmuje warstwy od lewej do prawej; kolejność inicjalizacji
wynika z zależności między dostarczanymi kontekstami, więc kolejność zapisu
nie jest kolejnością wykonania.

### 2.2 Widoczność i atrybuty {#2-2-visibility-and-attributes}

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

`@verify` wybiera **strategię semantyczną**, a nie konkretny solver — kompilator
wybiera adapter lub portfel zgodnie z routerem.
Zobacz [Routing SMT](/pl/docs/verification/smt-routing).

Trzynaście kanonicznych strategii w `verify_strategy` jest ułożonych w
ściśle monotoniczną drabinę liczb porządkowych ν (pełną drabinę opisano w
[Weryfikacja stopniowalna](/pl/docs/verification/gradual-verification)).
Forma listowa tworzy łańcuch awaryjny:
`@verify([proof, static, runtime])` uruchamia najpierw `proof`; w razie niepowodzenia
przechodzi do `static`, a następnie `runtime`. Łańcuchy zapisuje się od najbardziej
zaufanego poziomu do najmniej zaufanego; jądro odrzuca łańcuchy naruszające
monotoniczność, takie jak `@verify([runtime, proof])`.

#### Klasyfikacja atrybutów {#attribute-classification}

Atrybuty języka Verum dzielą się na dwie klasy architektoniczne:

**1. Wewnętrzne atrybuty typowane kompilatora** — rozpoznawane po nazwie w
parserze; ich kształt semantyczny znajduje się w
`verum_ast::attr::typed::*`, ponieważ przebiegi kompilatora (TCB, potok,
mechanizm audytu i sterownik CLI) wykonują na nich dyspozycję w czasie kompilacji:

| Atrybut | Rola | Miejsce dyspozycji |
|---|---|---|
| `@verify(strategy)` | Wybór poziomu na drabinie weryfikacji | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Aksjomat szkieletowy granicy zaufania | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Most translacji między szkieletami | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Ekstrakcja programu, świadka i kontraktu | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Adnotacja aktycznego ustanowienia (enactment) | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Znacznik dostępności Diakrisis | mechanizm audytu |
| `@quantity(0 \| 1 \| omega)` | Krotność typów ilościowych | sprawdzanie typów |
| `@derive(Protocol, ...)` | Derywacja protokołów | makra derywujące |
| `@cfg(...)` | Kompilacja warunkowa (obejmuje jeden element lub `@cfg(...) { ... }`) | przebieg kompilacji warunkowej |
| `@inline` / `@cold` / `@repr(C)` / itp. | Wskazówki generowania kodu i układu pamięci | generowanie kodu |
| `@arch_module(...)` | Architektoniczny kształt modułu [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` oraz faza kompilatora ATS-V |

**2. Doradcze atrybuty metasystemu** — parsowane za pomocą ogólnej formy
`identifier(args)`; walidacja semantyczna znajduje się w
`core/meta/diakrisis_attrs.vr` (oraz innych metamodułach). Nie jest
wymagane rozszerzanie parsera, a użytkownicy mogą definiować analogiczne
klasyfikatory we własnych metamodułach:

| Atrybut | Rola | Metafunkcja |
|---|---|---|
| `@effect(kind)` | Znacznik aktycznej kategorii obliczeniowej | `parse_effect_attr` |
| `@infinity_category(level)` | Znacznik poziomu wyższej kategorii | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Adnotacja systemu autopoetycznego | `parse_autopoietic` |
| `@ludic_design` | Klasyfikacja projektu ludycznego | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Ograniczenie normalizacji eliminacji cięć | `parse_cut_elimination` |

**Zasada architektoniczna:** *atrybuty typowane są zarezerwowane dla
dyspozycji wewnętrznej kompilatora tam, gdzie liczą się wydajność lub
ograniczenia TCB*. Znaczniki doradcze, które nie uczestniczą w dyspozycji
wewnętrznej kompilatora, należą do metasystemu — bez rozrostu gramatyki,
z możliwością rozszerzania przez użytkownika oraz jednym źródłem prawdy
w kodzie `.vr`.

#### ATS-V `@arch_module(...)` — Architektoniczny System Typów {#ats-v-archmodule-architectural-type-system}

Atrybut typowany `@arch_module(...)` przyjmuje **argumenty nazwane** parsowane
przez ogólną formę `attribute_args = named_arg_list` (bez nowej produkcji gramatyki).
Każde pole ponownie wykorzystuje kanoniczną składnię Verum: konstruktory wariantów dla
pól o typach wyliczeniowych, literały listowe dla kolekcji oraz ścieżki identyfikatorów
dla referencji.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Konstruktywna
    cve_closure_V_strategy = certified,          // V — Drabina @verify
    cve_closure_E = AuthenticationServer,        // E — Wykonywalny punkt wejścia
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Faza ATS-V parsuje argumenty nazwane `@arch_module(...)` do kanonicznego
rekordu `Shape`, uruchamia sprawdzenia antywzorców architektonicznych w całym
katalogu i emituje ustrukturyzowane komunikaty diagnostyczne zaprojektowane
zarówno dla odbiorców maszynowych, jak i ludzi.

Zobacz [Architektura jako typy](../architecture-types/index.md), aby poznać pełną
powierzchnię architektonicznego systemu typów, oraz
[katalog antywzorców](../architecture-types/anti-patterns/overview.md), aby zapoznać
się z opisem poszczególnych wzorców.

### 2.3 Moduły i importy {#2-3-modules-and-imports}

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

`cog` jest kanoniczną pisownią modułu głównego (`cog.math.Vector`, `public(cog)`);
`crate` w analizie leksykalnej daje ten sam token dla zachowania zgodności. `mount`
z widocznością `public` reeksportuje zamontowane elementy jako część publicznej
powierzchni otaczającego modułu.

### 2.4 Definicje typów — zunifikowana składnia `is` {#2-4-type-definitions-unified-is-syntax}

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

Typ **indukcyjny** (`inductive`) jest określony przez swoje konstruktory i jest
dobrze ufundowany — każda wartość jest skończona, więc rekurencja strukturalna
po nim się kończy:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Typ **koindukcyjny** (`coinductive`) jest określony przez swoje destruktory — obserwacje,
jakie można na nim wykonać — a jego wartości mogą być nieskończone. Jest to wynik
funkcji `cofix`, ocenianych pod kątem produktywności, a nie terminacji:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` jest akceptowanym zapisem tej samej idei w postaci rekordowej, gdzie
każde pole jest obserwacją. Dla leksera jest to zwykły identyfikator, a nie słowo kluczowe:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Rekordy, warianty i wyższe typy indukcyjne {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record types in type position accept an optional trailing row extension
   for row polymorphism. A closed record omits `| r`; an extensible record
   captures additional fields in the row variable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Wyższe typy indukcyjne (HIT) deklarują konstruktory ścieżek za pomocą punktów
końcowych zakresu (`= a..b`, z zagnieżdżonymi w nawiasach zakresami dla wyższych
komórek) lub za pomocą adnotacji typu ścieżki, jak w `core/math/hott.vr`:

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

Nazwy wariantów żyją we własnej przestrzeni nazw (`Type.Variant`), dzięki czemu
słowa kontekstowe i nazwy konstruktorów nie kolidują ze zmiennymi lokalnymi.

#### Typy sigma (pary zależne) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protokoły {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Typy uściślające {#refinements}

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

### 2.5 Funkcje {#2-5-functions}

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

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Runtime-function contracts: a sequence of clauses after the signature,
   independent of the return type. `@ghost` marks proof-only erased clauses. *)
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

**Kolejność modyfikatorów** jest stała i wymuszana przez gramatykę: `pure → meta(N) → async → cofix → unsafe`.

| Modyfikator | Semantyka |
|---|---|
| `pure` | Zweryfikowana przez kompilator czysta własność obliczeniowa (brak I/O i zewnętrznej mutacji) |
| `meta`, `meta(N)` | Wykonanie w czasie kompilacji; wieloetapowe na poziomie `N` |
| `async` | Kontekst funkcji asynchronicznej zezwalający na `.await` w jej ciele (wywołania wykonują się zachłannie i zwracają zadeklarowany typ wynikowy; użyj `spawn` lub jawnych wartości `Future<Output = T>` do wykonania odroczonego) |
| `cofix` | Punkt stały koindukcyjny; ciało musi mieć postać `copattern_body` |
| `unsafe` | Dopuszcza operacje niebezpieczne wymagające ręcznych dowodów bezpieczeństwa |

#### Parametry {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Bezpieczna funkcja synchroniczna może zastosować `@noescape` do nazwanej
referencji zarządzanej lub zarządzanego odbiornika. Wypożyczenie kończy się
na granicy wywołania. Nadpisanie w protokole dziedziczy to wymaganie na
odpowiednim odbiorniku lub argumencie.

### 2.6 Typy generyczne {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* context polymorphism *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Mechanizmy poziomu typów {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Typy {#2-7-types}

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

#### Referencje (trzy poziomy), surowe wskaźniki i czasy życia {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — zarządzana referencja CBGR Poziomu 0 (`ThinRef` 16 bajtów lub `FatRef` 32 bajty).
- `&checked T` / `&checked mut T` — referencja Poziomu 1 zweryfikowana analizą ucieczki (0 ns sprawdzenia w czasie wykonania).
- `&unsafe T` / `&unsafe mut T` — niesprawdzana referencja Poziomu 2 (0 ns, ręczny dowód bezpieczeństwa).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — surowe wskaźniki i wskaźniki MMIO dla FFI oraz kodu systemowego bare-metal.
- `lifetime` (`'a`, `'static`) — rozpoznawane leksykalnie i parsowane dla zgodności oraz diagnostyki, a następnie **odrzucane przez CBGR**; adnotacje czasu życia nie nakładają żadnych ograniczeń sprawdzania typów, ponieważ bezpieczeństwo pamięci jest wymuszane przez generacje CBGR.

#### Typy funkcyjne {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: function type quantifies its own type parameters *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Nazwany parametr w `callable_input` ma zasięg obejmujący późniejsze typy parametrów
oraz typ zwracany, obsługując zależne sygnatury funkcji.

#### Statyczne i dynamiczne typy protokołów {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` jest kanonicznym statycznym typem protokołu (monomorfizowanym w czasie
kompilacji, zgodnie z `implement P for T` na poziomie definicji); `impl P` jest
akceptowane jako identyfikator kontekstowy w tej samej pozycji. `dyn P` wybiera
dyspozycję dynamiczną.

#### Zależne typy funkcyjne (Π) {#dependent-function-types-π}

Nie ma produkcji `Pi`, ponieważ nie istnieje powierzchniowa składnia `Pi`.
`Π` to nazwa jądra dla typu funkcji zależnej; program zapisuje samą
funkcję zależną i pozwala na jej elaborację:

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

Obie formy elaborują do tego samego węzła `Ty::Pi`. `type X is Pi (n: Int) . T;`
jest błędem parsowania — parser zatrzymuje się na `.`. Zobacz
[typy zależne](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hierarchia uniwersów {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` jest hierarchią predykatywną.
- `Prop : Type(1)` klasyfikuje zdania logiczne; samo sprawdzanie uniwersów nie ustala wymazywania dowodów.
- `max(u, v)` zachowuje oba operandy poziomów. `imax` nie jest obsługiwane.
- Polimorfizm poziomów używa `universe u` lub `u: Level` w parametrach generycznych.

Zobacz [language/universes.md](../language/universes.md).

#### Literały tensorowe i tensory biblioteki standardowej {#tensor-literals-and-standard-library-tensors}

Literały tensorów CPU o stałym kształcie używają produkcji wyrażenia
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), w której konkretne
rozmiary są wnioskowane i sprawdzane pod kątem zgodności kształtów w wiązaniach
`let` oraz operacjach po elementach. Tensory o kształtach dynamicznych w
bibliotece standardowej używają `core.math.tensor.Tensor<T>` (aliasu
`DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Zobacz [language/tensor-types.md](../language/tensor-types.md).

#### Liniowość w definicjach typów {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Dołączany do `type_def` (zob. §2.4). `linear T` musi zostać zużyty
dokładnie raz; `affine T` co najwyżej raz. Typy bez kwalifikatora są
nieograniczone. Reguła zarażania propaguje liniowość w górę przez
pola i warianty; zobacz [language/linearity.md](../language/linearity.md).

#### Typy kubiczne / zależne {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalises Path<A>(a, b) to arbitrary dependent
                        type constructors indexed by runtime values:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Typy ograniczone uprawnieniami {#capability-restricted-types}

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

Reguła podtypowania: `T with [A, B, C] <: T with [A, B]`, gdy uprawnienia
stanowią nadzbiór.

### 2.8 Protokoły i implementacje {#2-8-protocols-and-implementations}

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

(* Implementation block — supports specialization, default items, and axiom proofs *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inherent impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Discharges a named axiom declared in the implemented protocol *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Associated type binding inside `implement` / `protocol` blocks.
   Top-level type definitions always use `is`; only associated-type
   bindings use `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Konteksty {#2-9-contexts}

#### Definicje kontekstów {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Dwurodzajowe protokoły kontekstów {#dual-kind-context-protocols}

```ebnf
(* Primary form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (full symmetry with type defs) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Protokół kontekstu może być używany **zarówno** jako ograniczenie typu (`T: Logger`,
0 ns), jak i jako wstrzykiwany kontekst (`using [Logger]`, 5–30 ns).

#### Klauzule kontekstowe (system `using [...]` — 5 form) {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // przekształcony
        Logger as primary,                      // z aliasem
        Analytics if cfg.analytics_enabled,     // warunkowy
        !Random,                                // negatywny — zabrania Random
    ]
{ ... }
```

#### Grupy kontekstów i `provide` {#context-groups-provide}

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

provide AppLayer;                                   // rozwinięcie warstwy
provide Database = db;                              // wiązanie o zasięgu instrukcji
provide Database = db in { fetch_user(id) };        // jawny zasięg blokowy
provide Db = prod_db, Logger = stderr_log { run() } // blok wielokrotnego provide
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

(* A foreign declaration may end in `...`, mirroring variadic C prototypes
   such as `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Boundary contracts *)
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

Każda granica FFI przenosi **typowany kontrakt** — warunki wstępne, warunki
końcowe, adnotacje efektów pamięciowych, bezpieczeństwo wątkowe, protokół
obsługi błędów oraz transfer własności. Zobacz [FFI](/pl/docs/language/ffi).

### 2.11 Wyrażenia {#2-11-expressions}

Drabina priorytetów, od góry do dołu (najsłabsze → najsilniejsze wiązanie):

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* right-assoc *)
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
                    | '.' , integer_lit          (* tuple index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` is NOT postfix: a prefix operator binds tighter than it, so
   `-a as Int` parses as `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) rozwija się do `x.method(args)`.

:::warning{title="Brak łańcuchowych porównań"}
`a < b < c` parsuje się jako `(a < b) < c` (łączność lewostronna) — jest to błąd typu.
Należy zapisać `a < b && b < c`. Gramatyka celowo odrzuca łańcuchy w stylu
Pythona na rzecz przewidywalności.
:::

#### Przypisanie destrukturyzujące {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Wyrażenia podstawowe {#primary-expressions}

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

`using [Log]` udostępnia `Log.note(...)` do wywołania po nazwie; `inject Log`
nazywa dostarczoną instancję kontekstu jako wartość, aby móc ją przekazać
dalej lub zapisać.

#### Sterowanie przepływem {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let chains *)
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

#### Domknięcia {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asynchroniczność / współbieżność strukturalna {#async-structured-concurrency}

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

#### Literały strumieniowe i wyrażenia komprehensyjne {#stream-literals-comprehensions}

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

#### Cytowanie / metaprogramowanie wieloetapowe {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* one $ per stage level escaped *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` wplata wartość w bezpośrednio otaczający blok `quote` (etap `N - 1`);
`$$var` w poziom nadrzędny (`N - 2`); `$$$var` w `N - 3` itd.

#### Kwantyfikatory (specyfikacje i dowody) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Obsługiwane są trzy formy: oparta na typach (`x: Int`), oparta na kolekcjach
(`x in items`) oraz łączona (`x: Int in 0..100 where x > 0`).

#### `typeof` i test wzorca {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* runtime type info *)

(* `is` is an alternative of comparison_expr (§2.11): it binds at comparison
   precedence and takes a pattern on its right. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Wzorce {#2-12-patterns}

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

#### Wzorce aktywne (w stylu F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, no params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partial, no params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* with params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Wzorce całkowite zwracają `Bool`; wzorce częściowe zwracają `Maybe<T>` na potrzeby
ekstrakcji.

### 2.13 Instrukcje {#2-13-statements}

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

### 2.14 Stałe i zmienne statyczne {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metaprogramowanie {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Macro invocation — @ prefix only *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Built-in compile-time functions *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Priorytet parsowania prefiksu `@` (rozstrzygany przez parser):
1. `@name item …` → `attribute_item`
2. `@builtin` (gdzie `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. samo `@name` → `at_literal`

Zobacz [Metafunkcje](/pl/docs/reference/meta-functions), aby poznać pełny rejestr
funkcji czasu kompilacji `@name(...)`.

### 2.16 Własności typów (introspekcja czasu kompilacji) {#2-16-type-properties-compile-time-introspection}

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

Własności typów są kanoniczną powierzchnią dla zadeklarowanego układu pamięci i tożsamości.

### 2.17 Funkcje wbudowane (bez przyrostka `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Są to **funkcje**, a nie makra. Wywołuje się je przez `print(f"x = {x}")` przy użyciu
zwykłej składni wywołania funkcji, bez makr z przyrostkiem `!`.
Zobacz [Funkcje wbudowane](/pl/docs/reference/builtins).

### 2.18 Dowody formalne i weryfikacja {#2-18-formal-proofs-and-verification}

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

(* Proof tails may be brace-delimited, bare `proof ...`, or bodyless `;`.
   Both braces are required on a braced proof body (missing `}` is E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axioms may appear at module scope or inside protocol bodies, where they
   become proof obligations discharged via `proof_clause` at each `implement`
   site (§2.8). *)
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

(* In a structured step, an ungrouped semicolon ends the justification;
   use commas or a parenthesized/braced tactic sequence for intermediate steps. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Tactic expressions and combinators — see Verification → Tactic DSL *)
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

(* Calculational proof chains *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Przykładowe twierdzenie z łańcuchem dowodu obliczeniowego:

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

## Warstwa 3 — Odzyskiwanie po błędach {#layer-3-error-recovery}

Strategie odzyskiwania parsera są zakodowane w gramatyce, aby narzędzia
zachowywały się spójnie w różnych implementacjach.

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

Punkty odzyskiwania: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Parser pomija tokeny aż do napotkania jednego z nich i wznawia pracę,
emitując jeden komunikat diagnostyczny na każde odzyskiwanie bez kaskadowego
powielania błędów.

---

## Odsyłacze {#cross-references}

| Jeśli chcesz poczytać o… | Zobacz |
|---|---|
| Przystępnym omówieniu tych produkcji | [Język → Składnia](/pl/docs/language/syntax) |
| Powierzchni systemu typów | [Język → Typy](/pl/docs/language/types), [Typy uściślające](/pl/docs/language/refinement-types), [Typy zależne](/pl/docs/language/dependent-types) |
| Wzorcach w szczegółach | [Język → Wzorce](/pl/docs/language/patterns) |
| Funkcjach i kontraktach | [Język → Funkcje](/pl/docs/language/functions) |
| Referencjach i CBGR | [Język → Referencje](/pl/docs/language/references), [CBGR](/pl/docs/language/cbgr) |
| Semantyce systemu kontekstów | [Język → System kontekstów](/pl/docs/language/context-system) |
| Asynchroniczności / nursery / select | [Język → Asynchroniczność](/pl/docs/language/async-concurrency) |
| Systemie makr / cytowaniu | [Język → Metaprogramowanie](/pl/docs/language/meta/overview) |
| Kontraktach granic FFI | [Język → FFI](/pl/docs/language/ffi) |
| Semantyce DSL dowodowego | [Weryfikacja → Dowody](/pl/docs/verification/proofs) |
| Tabeli priorytetów operatorów | [Dokumentacja referencyjna → Operatory](/pl/docs/reference/operators) |
| Pełnym indeksie słów kluczowych | [Dokumentacja referencyjna → Słowa kluczowe](/pl/docs/reference/keywords) |
| Semantyce atrybutów | [Dokumentacja referencyjna → Rejestr atrybutów](/pl/docs/reference/attribute-registry) |

## Narzędzia {#tooling}

Sprawdź dowolny plik źródłowy `.vr` w działającym parserze i systemie sprawdzania typów
za pomocą polecenia `verum check`:

```bash
verum check path/to/file.vr
```

Błędy składniowe zgłaszają dokładny zakres tokenów oraz oczekiwaną konstrukcję
gramatyki. Aby bezpośrednio przejrzeć pełne źródło gramatyki w formacie czytelnym
maszynowo, otwórz plik `grammar/verum.ebnf` w repozytorium kompilatora.
