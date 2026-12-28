---
sidebar_position: 1
title: Grammaire (EBNF)
description: La grammaire lexicale et syntaxique complète de Verum — la spécification de référence.
locale: "fr"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/fr/docs/reference/grammar-ebnf"
---

# Grammaire — EBNF {#grammar-ebnf}

La grammaire formelle (`grammar/verum.ebnf`) définit l’intégralité de la syntaxe de surface
de Verum ; chaque analyseur syntaxique, intégration IDE et outil de preuve du projet s’y
conforme.

:::info{title="Spécification de référence"}
Version 3.0 — Spécification formelle de la grammaire.
Tous les analyseurs syntaxiques, outils IDE et outils de preuve sont conformes à `grammar/verum.ebnf`.
:::

## Démarrage rapide {#quick-start}

Découvrez les productions EBNF fondamentales de Verum (type somme `type ... is`, expression `match`,
littéral de formatage `f"..."` et `fn main()`) réunies dans un même fichier :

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

## Conventions de lecture {#reading-conventions}

La grammaire utilise la **notation EBNF de style ISO** avec les métasymboles suivants :

| Notation | Signification |
|---|---|
| `=` | définition de règle |
| `,` | concaténation |
| `\|` | alternative |
| `[...]` | optionnel (zéro ou une fois) |
| `{...}` | répétition (zéro ou plusieurs fois) |
| `(...)` | regroupement |
| `'literal'` ou `"literal"` | symbole terminal |
| `..` | intervalle de caractères (p. ex. `'a'..'z'`) |
| `(* ... *)` | commentaire dans la source |
| `epsilon` | production vide |

Les noms de règles sont en **`snake_case`**. Les terminaux sont entre guillemets.

## Principes de conception encodés dans la grammaire {#design-principles-encoded-in-the-grammar}

Chaque production reflète une décision de conception délibérée du langage. Six principes dominent :

1. **Vocabulaire réservé minimal** — `let`, `fn` et `is` sont les 3 mots-clés
   réservés fondamentaux, avec 51 jetons supplémentaires refusés en position
   de liaison de variable (54 identificateurs non liables au total) ; tous les autres mots-clés sont
   contextuels. Voir [Mots-clés](/fr/docs/reference/keywords).
2. **Définitions de types unifiées** — `type T is …` couvre les enregistrements, les variantes,
   les protocoles, les types sigma, les types inductifs/coinductifs, les alias et
   les types existentiels.
3. **Système de contextes explicite** — `using [...]` déclare les contextes d’exécution dont
   dépend une fonction.
4. **Références à trois niveaux** — `&T`, `&checked T`, `&unsafe T`.
5. **Aucune macro à suffixe `!`** — toute construction évaluée à la compilation utilise `@`.
6. **L’opérateur `is` remplace les macros de test de motif** — les motifs sont de première classe
   dans les expressions (`value is Some(x)`).

---

## Couche 1 — Grammaire lexicale {#layer-1-lexical-grammar}

### 1.1 Espaces et commentaires {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Les commentaires de bloc **s’imbriquent** à une profondeur arbitraire (`/* externe /* interne */ toujours externe */`),
suivis itérativement avec un espace de pile `O(1)` par le scanner natif en Rust pur
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Les commentaires de documentation sont du sucre syntaxique de surface (`///` → `@doc("…")`).

### 1.2 Identificateurs {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` et `digit` acceptent l’Unicode (`unicode_letter`, `unicode_digit`)
en plus de l’ASCII — le code source Verum prend pleinement en charge l’Unicode. Les noms
de paramètres de type sont conventionnellement en UpperCamelCase.

### 1.3 Mots-clés {#1-3-keywords}

#### Mots-clés réservés fondamentaux (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Ces trois jetons fondamentaux sont réservés partout et ne peuvent jamais être utilisés comme
identificateurs.

#### Groupes de mots-clés de la grammaire et `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* Jetons lexicaux réservés en position de liaison n’appartenant pas aux groupes ci-dessus *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

En position de liaison de variable (`let <name> = ...`, paramètres de fonction et
liaisons de motif), **54 identificateurs sont non liables** :

- Les **3 mots-clés réservés fondamentaux** : `let`, `fn`, `is`.
- **45 mots-clés supplémentaires rejetés avec `error<E071>`** dans
  `crates/verum_fast_parser/src/pattern.rs` (48 mots-clés `E071` au total,
  incluant les mots de flux de contrôle, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 jetons spéciaux de motif, de littéral ou de récepteur** : `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Voir [Mots-clés](/fr/docs/reference/keywords) pour la classification complète en 3 niveaux
de tous les mots-clés réservés, non liables et contextuels.

`default` n’est pas un mot-clé lexical — il est analysé comme un identificateur ordinaire et
vérifié contextuellement à l’intérieur d’`impl_item` afin que `fn default()` et `T.default()`
soient analysés proprement. `cog` est le mot-clé canonique du module racine ; `crate_alias = 'crate'`
produit le même jeton lexical par compatibilité.

### 1.4 Littéraux {#1-4-literals}

#### 1.4.1 Littéraux numériques {#1-4-1-numeric}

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

Les tirets bas sont autorisés n’importe où parmi les chiffres (`1_000_000`) ; aucun
tiret bas n’est requis avant un suffixe décimal, octal ou binaire (`42i32`).
Les littéraux hexadécimaux utilisent un tiret bas avant un suffixe (`0xFF_u8`) pour éviter
toute ambiguïté avec les chiffres hexadécimaux. L’analyseur lexical prend également en charge les flottants scientifiques sans
point décimal (`1e10`) ainsi que les flottants hexadécimaux IEEE 754 (`0x1.8p10`).

#### 1.4.2 Texte, octets et caractères {#1-4-2-text-bytes-and-characters}

Verum dispose de **deux formes de littéraux textuels** (volontairement minimalistes) :

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Les triples guillemets (`"""..."""`) sont **toujours bruts et multilignes**. Pour inclure
`"""` littéralement, doublez les guillemets (`"""" ... """"`). Les chaînes brutes de style Rust `r#"…"#`
ne font pas partie de la syntaxe canonique. Les littéraux d’un seul octet (`b'x'`,
`b'\n'`, `b'\x41'`) produisent un `Byte` (`UInt8`) et sont valides aussi bien dans les
expressions que dans les motifs.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Chaînes formatées (interpolation) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Des expressions arbitraires peuvent être interpolées : `f"x = {x}, y = {y + 1:.3}"`.
La forme à triples guillemets `f"""..."""` combine du texte brut multiligne avec l’interpolation
`{...}`.

#### 1.4.4 Littéraux étiquetés {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

L’étiquette de format attribue un type sémantique nominal dédié par catégorie :

| Catégorie | Étiquettes |
|---|---|
| Échange de données | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Langages de requête | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Filtrage par motif | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identificateurs | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporel | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Réseau | `ip`, `cidr`, `mac`, `host` |
| Versionnage / encodage | `ver`, `semver`, `b64`, `hex`, `pct` |
| Structuré | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Code / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Scientifique | `chem`, `music`, `geo` |
| Personnalisé | tout `identifier` |

Lors de la vérification des types, les étiquettes telles que `json#"…"`, `sql#"""…"""`, `rx#"…"` et `url#"…"` reçoivent leurs types sémantiques correspondants (`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) plutôt que `Text`. La validation du contenu à la compilation via `LiteralRegistry` s’exécute dans `MacroExpansionPhase` (`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`), tandis que le pipeline CLI par défaut `verum check` / `verum run` attribue actuellement le type nominal sans valider le contenu du littéral ; voir [Littéraux étiquetés](/fr/docs/language/tagged-literals).

#### 1.4.5 Littéraux composites et contextuels {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Booléens {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Opérateurs {#1-5-operators}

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

`implies` et `<->` sont des connecteurs de spécification acceptés dans `requires`,
`ensures` et les propositions de preuve. Dans une expression ordinaire à l’exécution, écrivez
`!a || b` pour l’implication.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Pour la précédence complète, voir [Opérateurs](/fr/docs/reference/operators).

### 1.6 Ponctuation {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Couche 2 — Grammaire syntaxique {#layer-2-syntactic-grammar}

### 2.1 Programmes et éléments {#2-1-programs-and-items}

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

Une **couche** (`layer`) est un groupe nommé de liaisons `provide`, et les couches
se composent avec `+` :

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

La forme de composition prend les couches de gauche à droite ; l’ordre d’initialisation
est dérivé des dépendances entre les contextes fournis, de sorte que
l’ordre écrit n’est pas l’ordre d’exécution.

### 2.2 Visibilité et attributs {#2-2-visibility-and-attributes}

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

`@verify` sélectionne une **stratégie sémantique** plutôt qu’un solveur particulier
— le compilateur choisit un adaptateur ou un portefeuille selon le routeur.
Voir [Routage SMT](/fr/docs/verification/smt-routing).

Les treize stratégies canoniques de `verify_strategy` sont ordonnées sur une
échelle ordinale ν strictement monotone (voir
[Vérification graduelle](/fr/docs/verification/gradual-verification) pour
l’échelle complète). La forme en liste enchaîne une séquence de repli :
`@verify([proof, static, runtime])` exécute d’abord `proof` ; en cas d’échec,
elle se replie sur `static`, puis `runtime`. Les chaînes s’écrivent du plus fiable au moins fiable ; le noyau rejette les chaînes violant la monotonie telles que `@verify([runtime, proof])`.

#### Classification des attributs {#attribute-classification}

Les attributs de Verum se répartissent en deux classes architecturales :

**1. Attributs typés internes au compilateur** — reconnus par leur nom dans
l’analyseur syntaxique ; leur forme sémantique réside dans
`verum_ast::attr::typed::*` parce que les passes du compilateur (TCB, pipeline,
parcours d’audit et pilote CLI) s’y aiguillent à la compilation :

| Attribut | Rôle | Point d’aiguillage |
|---|---|---|
| `@verify(strategy)` | Sélection sur l’échelle de vérification | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Axiome de cadre en frontière de confiance | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Pont de traduction inter-cadres | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Extraction de programme, de témoin et de contrat | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Annotation d’énaction actique | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Marqueur d’accessibilité Diakrisis | parcours d’audit |
| `@quantity(0 \| 1 \| omega)` | Multiplicité de type quantitatif | vérificateur de types |
| `@derive(Protocol, ...)` | Dérivation de protocole | macros de dérivation |
| `@cfg(...)` | Compilation conditionnelle (couvre un élément, ou `@cfg(...) { ... }`) | passe de compilation conditionnelle |
| `@inline` / `@cold` / `@repr(C)` / etc. | Indications de génération de code et de disposition mémoire | génération de code |
| `@arch_module(...)` | Forme de module architectural [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` et la phase compilateur ATS-V |

**2. Attributs consultatifs du méta-système** — analysés via la forme générique
`identifier(args)` ; la validation sémantique réside dans
`core/meta/diakrisis_attrs.vr` (et d’autres méta-modules). Aucune
extension de l’analyseur syntaxique n’est requise, et les utilisateurs peuvent définir des classificateurs analogues
dans leurs propres méta-modules :

| Attribut | Rôle | Méta-fonction |
|---|---|---|
| `@effect(kind)` | Marqueur de catégorie computationnelle actique | `parse_effect_attr` |
| `@infinity_category(level)` | Marqueur de niveau catégoriel supérieur | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Annotation de système autopoïétique | `parse_autopoietic` |
| `@ludic_design` | Classification de dessein ludique | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Borne de normalisation par élimination des coupures | `parse_cut_elimination` |

**Principe architectural :** *les attributs typés sont réservés à
l’aiguillage interne au compilateur lorsque les contraintes de performance ou de TCB importent*.
Les marqueurs consultatifs qui ne participent pas à l’aiguillage interne au compilateur appartiennent
au méta-système — zéro inflation de grammaire, extensibles par l’utilisateur et une source unique
de vérité en source `.vr`.

#### ATS-V `@arch_module(...)` — Système de types architecturaux {#ats-v-archmodule-architectural-type-system}

L’attribut typé `@arch_module(...)` prend des **arguments nommés** analysés via
la forme générique `attribute_args = named_arg_list` (aucune nouvelle production de grammaire).
Chaque champ réutilise la syntaxe canonique de Verum : des constructeurs de variantes pour les champs typés
par énumération, des littéraux de liste pour les collections et des chemins d’identificateurs pour les références.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Constructif
    cve_closure_V_strategy = certified,          // V — Échelle @verify
    cve_closure_E = AuthenticationServer,        // E — Point d’entrée exécutable
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

La phase ATS-V analyse les arguments nommés de `@arch_module(...)` en un enregistrement
`Shape` canonique, exécute les vérifications d’anti-motifs architecturaux sur l’ensemble du catalogue et
émet des diagnostics structurés conçus pour les consommateurs humains comme automatisés.

Voir [Architecture-as-Types](../architecture-types/index.md) pour la surface complète du
système de types architecturaux et le
[catalogue des anti-motifs](../architecture-types/anti-patterns/overview.md) pour
la référence des motifs.

### 2.3 Modules et importations {#2-3-modules-and-imports}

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

`cog` est l’orthographe canonique du module racine (`cog.math.Vector`, `public(cog)`) ;
`crate` produit le même jeton lexical par compatibilité. Un `mount` doté de la visibilité
`public` réexporte les éléments montés comme partie de la surface publique du module englobant.

### 2.4 Définitions de types — syntaxe unifiée `is` {#2-4-type-definitions-unified-is-syntax}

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

Un type **inductif** est défini par ses constructeurs et est bien fondé — toute
valeur est finie, de sorte que la récursion structurelle sur lui termine :

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Un type **coinductif** est défini par ses destructeurs — les observations que l’on peut
en faire — et ses valeurs peuvent être infinies. C’est ce que produisent les fonctions `cofix`,
jugées sur la productivité plutôt que sur la terminaison :

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` est une orthographe acceptée pour la même notion sous forme d’enregistrement, où chaque
champ est une observation. C’est un identificateur ordinaire pour l’analyseur lexical, et non un
mot-clé :

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Enregistrements, variantes et types inductifs supérieurs {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Les types enregistrements en position de type acceptent une extension de rangée finale optionnelle
   pour le polymorphisme de rangées. Un enregistrement fermé omet `| r` ; un enregistrement extensible
   capture les champs supplémentaires dans la variable de rangée. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Les types inductifs supérieurs (HIT) déclarent des constructeurs de chemins soit avec des extrémités d’intervalle
(`= a..b`, en imbriquant des intervalles parenthésés pour les cellules supérieures), soit avec des
annotations de type de chemin telles qu’utilisées dans `core/math/hott.vr` :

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

Les noms de variantes vivent dans leur propre espace de noms (`Type.Variant`), de sorte que les mots
contextuels et les noms de constructeurs n’entrent pas en collision avec les variables locales.

#### Types sigma (paires dépendantes) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protocoles {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Raffinements {#refinements}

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

### 2.5 Fonctions {#2-5-functions}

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

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = générateur *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Contrats de fonctions d’exécution : une séquence de clauses après la signature,
   indépendante du type de retour. `@ghost` marque les clauses effacées réservées aux preuves. *)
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

L’**ordre des modificateurs** est fixe et imposé par la grammaire : `pure → meta(N) → async → cofix → unsafe`.

| Modificateur | Sémantique |
|---|---|
| `pure` | Propriété computationnelle pure vérifiée par le compilateur (aucune E/S ni mutation externe) |
| `meta`, `meta(N)` | Exécution à la compilation ; étagée au niveau `N` |
| `async` | Contexte de fonction asynchrone autorisant `.await` dans son corps (les appels s’exécutent immédiatement et renvoient le type de résultat déclaré ; utilisez `spawn` ou des valeurs `Future<Output = T>` explicites pour une exécution différée) |
| `cofix` | Point fixe coinductif ; le corps doit être un `copattern_body` |
| `unsafe` | Autorise les opérations non sûres nécessitant des preuves manuelles de sûreté |

#### Paramètres {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Une fonction synchrone sûre peut appliquer `@noescape` à une référence gérée
nommée ou à un récepteur géré. L’emprunt prend fin à la frontière de l’appel.
Une redéfinition dans un protocole hérite de cette exigence sur le récepteur
ou l’argument correspondant.

### 2.6 Génériques {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* polymorphisme de contexte *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Fonctionnalités au niveau des types {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Types {#2-7-types}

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

#### Références (trois niveaux), pointeurs bruts et durées de vie {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Référence gérée CBGR (références générationnelles à capacités) de Niveau 0 (`ThinRef` 16 octets ou `FatRef` 32 octets).
- `&checked T` / `&checked mut T` — Référence vérifiée par analyse d’échappement de Niveau 1 (vérification à l’exécution de 0 ns).
- `&unsafe T` / `&unsafe mut T` — Référence non vérifiée de Niveau 2 (0 ns, preuve manuelle de sûreté).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — pointeurs bruts et MMIO pour la FFI et le code système bare-metal.
- `lifetime` (`'a`, `'static`) — analysée lexicalement et syntaxiquement par compatibilité et pour les diagnostics, puis **ignorée par le CBGR** ; les annotations de durée de vie n’imposent aucune contrainte de vérification de type car la sûreté mémoire est assurée par les générations CBGR.

#### Types de fonctions {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rang-2 : le type de fonction quantifie ses propres paramètres de type *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Un paramètre nommé dans `callable_input` a une portée qui s’étend aux types des paramètres suivants et
au type de retour, prenant en charge les signatures de fonctions dépendantes.

#### Types de protocoles statiques et dynamiques {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` est le type de protocole statique canonique (monomorphisé à la
compilation, correspondant à `implement P for T` au niveau des éléments) ; `impl P` est accepté comme
identificateur contextuel à la même position. `dyn P` sélectionne l’aiguillage dynamique.

#### Types de fonctions dépendantes (Π) {#dependent-function-types-π}

Il n’existe aucune production `Pi`, car il n’existe aucune syntaxe de surface `Pi`.
`Π` est le nom employé par le noyau pour le type de fonction dépendante ; un programme
écrit la fonction dépendante elle-même et la laisse s’élaborer :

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

Les deux formes s’élaborent vers le même nœud `Ty::Pi`. `type X is Pi (n: Int) . T;`
est une erreur de syntaxe — l’analyseur s’arrête au `.`. Voir
[types dépendants](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hiérarchie d’univers {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` est la hiérarchie prédicative.
- `Prop : Type(1)` classe les propositions ; la vérification d’univers seule n’établit pas l’effacement des preuves.
- `max(u, v)` conserve les deux opérandes de niveau. `imax` n’est pas pris en charge.
- Le polymorphisme de niveau utilise `universe u` ou `u: Level` dans les génériques.

Voir [language/universes.md](../language/universes.md).

#### Littéraux de tenseurs et tenseurs de la bibliothèque standard {#tensor-literals-and-standard-library-tensors}

Les littéraux de tenseurs CPU à forme fixe utilisent la production d’expression
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), où les étendues
concrètes sont inférées et dont la forme est vérifiée entre liaisons `let` et
opérations élément par élément. Les tenseurs à forme dynamique de la bibliothèque
standard utilisent `core.math.tensor.Tensor<T>` (un alias de `DynTensor<T>`) :

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Voir [language/tensor-types.md](../language/tensor-types.md).

#### Linéarité sur les définitions de types {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

S’attache à `type_def` (voir §2.4). `linear T` doit être consommé
exactement une fois ; `affine T` au plus une fois. Les types non qualifiés sont
sans restriction. La règle de contagion propage la linéarité vers le haut à travers les
champs et les variantes ; voir [language/linearity.md](../language/linearity.md).

#### Cubique / dépendant {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* généralise Path<A>(a, b) à des constructeurs de types dépendants
                        arbitraires indexés par des valeurs d’exécution :
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Types restreints par capacités {#capability-restricted-types}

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

Règle de sous-typage : `T with [A, B, C] <: T with [A, B]` lorsque les capacités
forment un sur-ensemble.

### 2.8 Protocoles et implémentations {#2-8-protocols-and-implementations}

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

(* Bloc d’implémentation — prend en charge la spécialisation, les éléments par défaut et les preuves d’axiomes *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (impl inhérente) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Décharge un axiome nommé déclaré dans le protocole implémenté *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Liaison de type associé à l’intérieur des blocs `implement` / `protocol`.
   Les définitions de types au niveau supérieur utilisent toujours `is` ; seules les liaisons
   de types associés utilisent `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Contextes {#2-9-contexts}

#### Définitions de contextes {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Protocoles de contextes duals {#dual-kind-context-protocols}

```ebnf
(* Forme principale *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (symétrie complète avec les définitions de types) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Un protocole de contexte peut être utilisé **à la fois** comme borne de type (`T: Logger`,
0 ns) et comme contexte injectable (`using [Logger]`, 5–30 ns).

#### Clauses de contextes (le système `using [...]` — 5 formes) {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // transformé
        Logger as primary,                      // aliasé
        Analytics if cfg.analytics_enabled,     // conditionnel
        !Random,                                // négatif — interdit Random
    ]
{ ... }
```

#### Groupes de contextes et `provide` {#context-groups-provide}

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

provide AppLayer;                                   // expansion de couche
provide Database = db;                              // liaison à portée d’instruction
provide Database = db in { fetch_user(id) };        // portée de bloc explicite
provide Db = prod_db, Logger = stderr_log { run() } // bloc multi-provide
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

(* Une déclaration étrangère peut se terminer par `...`, reflétant les prototypes C variadiques
   tels que `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Contrats de frontière *)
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

Chaque frontière FFI porte un **contrat typé** — préconditions,
postconditions, annotations d’effets mémoire, sûreté des fils d’exécution, protocole
d’erreur et transfert de propriété. Voir [FFI](/fr/docs/language/ffi).

### 2.11 Expressions {#2-11-expressions}

L’échelle de précédence, de haut en bas (liaison la plus lâche → la plus forte) :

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* assoc. à droite *)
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
                    | '.' , integer_lit          (* index de tuple *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` n’est PAS postfixe : un opérateur préfixe lie plus fortement que lui, donc
   `-a as Int` s’analyse comme `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) est désucré en `x.method(args)`.

:::warning{title="Pas de comparaisons enchaînées"}
`a < b < c` s’analyse comme `(a < b) < c` (associatif à gauche) — une erreur de type.
Utilisez `a < b && b < c`. La grammaire rejette délibérément les chaînes de style Python
pour garantir la prévisibilité.
:::

#### Affectation par déstructuration {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Expressions primaires {#primary-expressions}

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

`using [Log]` rend `Log.note(...)` appelable par son nom ; `inject Log`
nomme l’instance de contexte fournie comme une valeur, pour la transmettre ou la stocker.

#### Flux de contrôle {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* Chaînes if-let *)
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

#### Fermetures {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asynchrone / concurrence structurée {#async-structured-concurrency}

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

#### Littéraux de flux et compréhensions {#stream-literals-comprehensions}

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

#### Quote / métaprogrammation par étapes {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* un $ par niveau d’étape échappé *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` s’épisse dans le `quote` englobant immédiat (étape `N - 1`) ;
`$$var` dans le parent (`N - 2`) ; `$$$var` dans `N - 3` ; et ainsi de suite.

#### Quantificateurs (spécifications et preuves) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Trois formes sont prises en charge : par type (`x: Int`), par collection (`x in items`)
et combinée (`x: Int in 0..100 where x > 0`).

#### `typeof` et test de motif {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* info de type à l’exécution *)

(* `is` est une alternative de comparison_expr (§2.11) : il lie au niveau de
   précédence de comparaison et prend un motif à sa droite. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Motifs {#2-12-patterns}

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

#### Motifs actifs (style F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, sans paramètres *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partiel, sans paramètres *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* avec paramètres *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Les motifs totaux retournent `Bool` ; les motifs partiels retournent `Maybe<T>` pour
l’extraction.

### 2.13 Instructions {#2-13-statements}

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

### 2.14 Constantes et statiques {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Métaprogrammation {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Invocation de macro — préfixe @ uniquement *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Fonctions intégrées évaluées à la compilation *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Priorité d’analyse du préfixe `@` (résolue par l’analyseur syntaxique) :
1. `@name item …` → `attribute_item`
2. `@builtin` (où `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` nu → `at_literal`

Voir [Méta-fonctions](/fr/docs/reference/meta-functions) pour le registre complet des
fonctions `@name(...)` évaluées à la compilation.

### 2.16 Propriétés de type (introspection à la compilation) {#2-16-type-properties-compile-time-introspection}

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

Les propriétés de type constituent la surface canonique pour la disposition mémoire déclarée et l’identité.

### 2.17 Fonctions intégrées (sans suffixe `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Ce sont des **fonctions**, pas des macros. Écrivez `print(f"x = {x}")` selon la syntaxe
d’appel de fonction ordinaire, sans aucune macro à suffixe `!`.
Voir [Fonctions intégrées](/fr/docs/reference/builtins).

### 2.18 Preuves formelles et vérification {#2-18-formal-proofs-and-verification}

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

(* Les corps de preuve peuvent être délimités par accolades, `proof ...` nu ou sans corps `;`.
   Les deux accolades sont requises pour un corps entre accolades (`}` manquant produit E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Les axiomes peuvent apparaître à la portée du module ou dans les corps de protocoles, où ils
   deviennent des obligations de preuve déchargées via `proof_clause` à chaque site `implement`
   (§2.8). *)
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

(* Dans une étape structurée, un point-virgule non regroupé termine la justification ;
   utilisez des virgules ou une séquence de tactiques parenthésée/entre accolades pour les étapes intermédiaires. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Expressions et combinateurs de tactiques — voir Vérification → DSL de tactiques *)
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

(* Chaînes de preuves calculatoires *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Exemple de théorème avec une chaîne de preuve calculatoire :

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

## Couche 3 — Récupération d’erreurs {#layer-3-error-recovery}

Les stratégies de récupération de l’analyseur syntaxique sont encodées dans la grammaire afin que l’outillage
se comporte de manière cohérente d’une implémentation à l’autre.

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

Points de récupération : `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. L’analyseur ignore les jetons jusqu’à atteindre l’un d’entre eux puis reprend,
en émettant un seul diagnostic par récupération sans erreurs en cascade.

---

## Références croisées {#cross-references}

| Si vous souhaitez approfondir… | Voir |
|---|---|
| Parcours guidé de ces productions | [Langage → Syntaxe](/fr/docs/language/syntax) |
| Surface du système de types | [Langage → Types](/fr/docs/language/types), [Types de raffinement](/fr/docs/language/refinement-types), [Types dépendants](/fr/docs/language/dependent-types) |
| Motifs en détail | [Langage → Motifs](/fr/docs/language/patterns) |
| Fonctions, contrats | [Langage → Fonctions](/fr/docs/language/functions) |
| Références, CBGR | [Langage → Références](/fr/docs/language/references), [CBGR](/fr/docs/language/cbgr) |
| Sémantique du système de contextes | [Langage → Système de contextes](/fr/docs/language/context-system) |
| Asynchrone / nursery / select | [Langage → Asynchrone](/fr/docs/language/async-concurrency) |
| Système de macros / quote | [Langage → Métaprogrammation](/fr/docs/language/meta/overview) |
| Contrats de frontière FFI | [Langage → FFI](/fr/docs/language/ffi) |
| Sémantique du DSL de preuves | [Vérification → Preuves](/fr/docs/verification/proofs) |
| Tableau de précédence des opérateurs | [Référence → Opérateurs](/fr/docs/reference/operators) |
| Index complet des mots-clés | [Référence → Mots-clés](/fr/docs/reference/keywords) |
| Sémantique des attributs | [Référence → Registre des attributs](/fr/docs/reference/attribute-registry) |

## Outillage {#tooling}

Vérifiez n’importe quel fichier source `.vr` avec l’analyseur syntaxique et le vérificateur de types en direct via
`verum check` :

```bash
verum check path/to/file.vr
```

Les erreurs de syntaxe signalent l’étendue exacte des jetons et la construction grammaticale attendue.
Pour inspecter directement la source complète de la grammaire lisible par machine, ouvrez
`grammar/verum.ebnf` dans le dépôt du compilateur.
