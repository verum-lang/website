---
sidebar_position: 1
title: Grammaire (EBNF)
description: La grammaire lexicale et syntaxique complète de Verum — la spécification faisant autorité.
locale: "fr"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/fr/docs/reference/grammar-ebnf"
---

# Grammaire — EBNF {#grammar-ebnf}

Cette page constitue la spécification faisant autorité de la syntaxe
concrète de Verum. L'EBNF complète compte un peu moins de deux mille
cinq cents lignes (version **3.0**) ; chaque analyseur syntaxique,
intégration IDE et outil de preuve du projet doit s'y conformer.

:::info{title="Statut"}
Version 3.0 — Prête pour la production · Spécification formelle.
Tous les analyseurs syntaxiques, outils IDE et outils de preuve **doivent**
se conformer à cette grammaire.
:::

## Conventions de lecture {#reading-conventions}

La grammaire utilise l'**EBNF de style ISO** avec les méta-symboles suivants :

| Notation | Signification |
|---|---|
| `=` | définition de règle |
| `,` | concaténation |
| `\|` | alternance |
| `[...]` | optionnel (zéro ou un) |
| `{...}` | répétition (zéro ou plus) |
| `(...)` | regroupement |
| `'literal'` ou `"literal"` | symbole terminal |
| `..` | plage de caractères (p. ex., `'a'..'z'`) |
| `(* ... *)` | commentaire dans le source |
| `epsilon` | production vide |

Les noms de règles sont en **`snake_case`**. Les terminaux sont entre guillemets.

## Principes de conception encodés dans la grammaire {#design-principles-encoded-in-the-grammar}

Chaque production reflète une décision de langage délibérée. Six d'entre elles sont omniprésentes :

1. **Les mots-clés réservés sont exactement au nombre de trois** — `let`, `fn`, `is`. Tout
   le reste est contextuel.
2. **Définitions de types unifiées** — `type T is …` couvre les enregistrements,
   les variantes, les protocoles, les types sigma, les alias et les existentiels.
3. **Système de contextes explicite** — `using [...]` est obligatoire pour les
   contextes dont dépend une fonction.
4. **Références à trois niveaux** — `&T`, `&checked T`, `&unsafe T`.
5. **Aucune macro avec suffixe `!`** — chaque construction évaluée à la compilation utilise `@`.
6. **L'opérateur `is` remplace `matches!()`** — les motifs sont de première classe
   dans les expressions.

---

## Couche 1 — Grammaire lexicale {#layer-1-lexical-grammar}

### 1.1 Espaces blancs et commentaires {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Les commentaires de bloc ne s'imbriquent **pas** (intentionnel — garde l'analyseur lexical trivial).
Les commentaires de documentation sont du sucre syntaxique de surface (`///` → `@doc("…")`).

### 1.2 Identificateurs {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` et `digit` acceptent l'Unicode (`unicode_letter`, `unicode_digit`)
en plus de l'ASCII — le source Verum est entièrement compatible Unicode.
Les noms de paramètres de type sont conventionnellement en PascalCase.

### 1.3 Mots-clés {#1-3-keywords}

#### Réservés (3) {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Ce ne sont *jamais* des identificateurs, en aucune circonstance.

#### Contextuels (~60) {#contextual-60}

Regroupés comme dans le source EBNF :

| Groupe | Mots-clés |
|---|---|
| **Primaires** | `type`, `where`, `using` |
| **Flux de contrôle** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Asynchrone / concurrence** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **Modificateurs** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **Système de modules** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **Divers** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **DSL de preuve** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **Alignement AST** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` ne figure pas dans la liste des mots-clés de la grammaire — il est traité comme
un identificateur contextuel dans `impl_item` afin que `fn default()` et
`T.default()` continuent d'être analysés.

### 1.4 Littéraux {#1-4-literals}

#### 1.4.1 Numériques {#1-4-1-numeric}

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

Les tirets bas sont autorisés n'importe où à l'intérieur des chiffres (`1_000_000`) ; aucun
tiret bas n'est requis avant un suffixe (`42i32`).

#### 1.4.2 Texte {#1-4-2-text}

Verum possède **deux formes de littéraux textuels** (volontairement minimal) :

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Triples guillemets = **toujours bruts, compatibles multilignes**. Pour inclure `"""`
littéralement, utilisez quatre guillemets (`"""" ... """"`). La forme `r#"…"#` de style Rust
est **délibérément supprimée**.

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 Chaînes formatées (interpolation) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

Intégration d'expressions arbitraires : `f"x = {x}, y = {y + 1:.3}"`.

#### 1.4.4 Littéraux étiquetés {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

L'étiquette de format permet une **validation du contenu à la compilation** par catégorie :

| Catégorie | Étiquettes |
|---|---|
| Échange de données | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Langages de requête | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Filtrage par motif | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identificateurs | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporel | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Réseau | `ip`, `cidr`, `mac`, `host` |
| Versionnement / encodage | `ver`, `semver`, `b64`, `hex`, `pct` |
| Structuré | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Code / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| Scientifique | `chem`, `music`, `geo` |
| Personnalisé | tout `identifier` |

`json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` — l'analyseur syntaxique délègue
au validateur de l'étiquette et construit le type sémantique correspondant
(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) à la compilation. Un contenu
invalide constitue une **erreur de compilation**, non une exception à l'exécution.

#### 1.4.5 Littéraux composites et adaptatifs au contexte {#1-4-5-composite-context-adaptive-literals}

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
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` et `<->` sont des connecteurs de SPÉCIFICATION. Ils sont acceptés
dans `requires` et `ensures` ; dans une expression ordinaire, `a implies b`
est refusé — le vérificateur signale que l'opérateur requiert une
implémentation de protocole, et qu'aucun type dans `core/` n'en fournit. Écrivez
`!a || b` pour une implication à l'exécution.

```verum
fn f(x: Int) -> Int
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

Un **layer** (couche) est un groupe nommé de liaisons `provide`, et les couches
se composent avec `+` :

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

La forme de composition prend les couches de gauche à droite ; l'ordre
d'initialisation est dérivé des dépendances entre les contextes fournis,
de sorte que l'ordre d'écriture n'est pas l'ordre d'exécution.

### 2.2 Visibilité et attributs {#2-2-visibility-and-attributes}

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

`@verify` sélectionne une **stratégie sémantique** plutôt qu'un solveur
particulier — le compilateur choisit un adaptateur ou un portefeuille selon le routeur.
Voir [Routage SMT](/fr/docs/verification/smt-routing).

Les quatorze stratégies acceptées sont ordonnées sur une échelle strictement
monotone d'ordinaux ν (voir
[Vérification graduelle](/fr/docs/verification/gradual-verification) pour
l'échelle complète). La forme en liste enchaîne une séquence de repli :
`@verify([proof, static, runtime])` exécute d'abord `proof` ; en cas d'échec,
se replie sur `static`, puis sur `runtime`. Les chaînes s'écrivent avec le
niveau le plus fiable à gauche ; le noyau rejette les chaînes qui violent
la monotonie comme `@verify([runtime, proof])`. `assume` est la porte de sortie
hors échelle — son utilisation dans une chaîne désactive la vérification pour
le reste de la chaîne et fait l'objet d'un suivi d'audit via
`verum audit --assumptions`.

#### Classification des attributs (la refonte architecturale) {#attribute-classification-the-architecture-rework}

Les attributs de Verum se répartissent en deux classes architecturales :

**1. Attributs typés internes au compilateur** — reconnus par leur nom dans
l'analyseur syntaxique ; leur forme sémantique réside dans
`verum_ast::attr::typed::*` car les passes Rust (TCB / pipeline /
parcours d'audit / pilote CLI) effectuent un aiguillage sur eux à la compilation :

| Attribut | Spécification | Site d'aiguillage |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Tâche C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | parcours d'audit |
| `@quantity(0 \| 1 \| omega)` | §7.6 | vérificateur de types |
| `@derive(Trait, ...)` | §8.7 | macros derive |
| `@cfg(...)` | §3.2 | compilation conditionnelle |
| `@inline` / `@cold` / `@repr(C)` / etc. | divers | indications de génération de code |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + phase 6.5 d'ATS-V |

**2. Attributs consultatifs du méta-système** — analysés via la forme générique
`identifier(args)` ; la validation sémantique s'effectue dans
`core/meta/diakrisis_attrs.vr` (et d'autres méta-modules). Aucune extension
de l'analyseur syntaxique n'est requise ; les utilisateurs peuvent définir
des classificateurs analogues dans leurs propres méta-modules :

| Attribut | Spécification | Méta-fn |
|---|---|---|
| `@effect(kind)` | Partie B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Partie B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Partie B §5 | `parse_autopoietic` |
| `@ludic_design` | Partie B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Partie B §10 | `parse_cut_elimination` |

**Principe architectural (V8.1 META1)** : *les attributs typés sont
réservés à l'aiguillage interne au compilateur lorsque les performances
ou les contraintes de la TCB importent*. Tout marqueur consultatif qui
ne participe PAS à l'aiguillage à la compilation est MIEUX exprimé via le
méta-système — zéro inflation de la grammaire, extensible par l'utilisateur,
source unique de vérité (définition + validation + docstring + citation de
spécification, le tout dans un seul fichier `.vr`).

#### ATS-V `@arch_module(...)` — Système de types architecturaux ATS-V {#ats-v-archmodule-ats-v-architectural-type-system}

L'attribut typé `@arch_module(...)` (selon la spécification ATS-V §8) prend
des **arguments nommés** analysés via la forme générique `attribute_args =
named_arg_list` (aucune nouvelle production grammaticale). Chaque champ
réutilise la syntaxe canonique de Verum : constructeurs de variantes pour les
champs de type énumération, littéraux de liste pour les collections, chemins
d'identificateurs pour les références.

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
    cve_closure_E = AuthenticationServer,        // E — Point d'entrée exécutable
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

La phase ATS-V (la phase de vérification des types architecturaux dans le
pipeline du compilateur) analyse les arguments nommés de `@arch_module(...)`
en un enregistrement `Shape` canonique (miroir du type `Shape` côté noyau),
exécute les vérifications d'anti-patrons sur le catalogue de 40 patrons
(AP-001..AP-040) et émet des diagnostics structurés avec des codes d'erreur
RFC stables selon une conception à double audience (lisible par machine +
lisible par l'humain sur la même surface).

Voir [Architecture-as-Types](../architecture-types/index.md) pour
la surface complète du système de types architecturaux et le
[catalogue d'anti-patrons](../architecture-types/anti-patterns/overview.md)
pour la référence des 40 patrons.

### 2.3 Modules et importations {#2-3-modules-and-imports}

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

Un type **inductif** est défini par ses constructeurs et est
bien fondé — chaque valeur est finie, de sorte que la récursion sur ce type
termine :

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Un type **coinductif** est défini par ses DESTRUCTEURS — les
observations qui peuvent en être faites — et ses valeurs peuvent être
infinies. C'est ce que produisent les fonctions `cofix`, et il est jugé sur
sa productivité plutôt que sur sa terminaison :

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` est une orthographe acceptée de la même idée sous forme d'enregistrement,
où chaque champ est une observation. C'est un identificateur ordinaire pour
l'analyseur lexical, et non un mot-clé :

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Enregistrements {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Les types enregistrement (en tant qu'expressions de type) acceptent une
   extension de ligne optionnelle en fin de liste pour le polymorphisme de ligne
   (T1-E). Un enregistrement fermé omet l'extension ; un enregistrement extensible
   capture les champs supplémentaires dans la variable de ligne. Voir
   language/row-polymorphism.md pour la sémantique, le prédicat `lacks` et la
   syntaxe d'éclatement (splat). *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* forme de plage *)
type Interval is Zero | One   | Seg()  = Zero..One;

// Forme d'annotation de type — reflète la syntaxe de surface `Path<C>(a, b)` utilisée
// partout dans `core/math/hott.vr`.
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

Les noms de variantes résident dans leur propre espace de noms (`Type.Variant`), de sorte
que des mots-clés réservés tels que `loop`, `merid`, `trunc_path` ou `push` sont des
identificateurs de constructeurs valides.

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
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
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

(* Contrats de fonction à l'exécution : une SÉQUENCE de clauses après la
   signature, indépendante du type de retour — la stdlib utilise partout des
   `requires`/`ensures` nus sur les `public fn` ordinaires. L'ancienne forme
   `ensures_clause = 'where' , …` documentée ici précédemment est la variante
   SUCRE SYNTAXIQUE, renommée `where_ensures_clause` dans la grammaire
   canonique ; `@ghost` peut préfixer n'importe quelle clause (preuve uniquement,
   effacé à la compilation). *)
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

L'**ordre des modificateurs** est fixe et imposé par la grammaire : `pure → meta(N) → async → cofix → unsafe`.

| Modificateur | Effet |
|---|---|
| `pure` | vérifié par le compilateur : aucun effet de bord |
| `meta`, `meta(N)` | exécution à la compilation ; étagée au niveau N |
| `async` | retourne `Future<T>` |
| `cofix` | point fixe coinductif ; le corps doit être un `copattern_body` |
| `unsafe` | contourne les garanties de sûreté |

#### Paramètres {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

Une fonction synchrone sûre peut appliquer `@noescape` à une référence gérée
nommée ou à un récepteur géré. L'emprunt se termine à la frontière de l'appel.
Une redéfinition de protocole hérite de l'exigence sur le récepteur ou
l'argument correspondant.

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
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* polymorphisme de contexte *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### Fonctionnalités au niveau des types {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7 : littéraux au niveau des types et méta-arithmétique en position de type *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Types {#2-7-types}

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

#### Références (trois niveaux) {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### Types de fonction {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rang 2 : le type de fonction quantifie ses propres paramètres de type *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### Types de fonction dépendants (Π) {#dependent-function-types-π}

Il n'existe pas de production `Pi`, car il n'existe pas de syntaxe de surface `Pi`.
`Π` est le nom du noyau pour le type de fonction dépendante ; un programme
écrit la fonction dépendante elle-même et la laisse s'élaborer :

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

Les deux formes s'élaborent vers le même nœud `Ty::Pi`. `type X is Pi (n: Int) . T;`
est une erreur d'analyse syntaxique — l'analyseur s'arrête au `.`. Voir
[types dépendants](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hiérarchie d'univers {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` est la hiérarchie prédicative.
- `Prop : Type(1)` classe les propositions ; la vérification d'univers seule n'établit pas l'effacement des preuves.
- `max(u, v)` conserve les deux opérandes de niveau. `imax` n'est pas pris en charge.
- Le polymorphisme de niveau utilise `universe u` ou `u: Level` dans les génériques.

Voir [language/universes.md](../language/universes.md).

#### Types tenseurs (tableaux typés par forme) {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params : dimensions à la compilation séparées par des virgules ; chacune est un
   littéral entier, un identificateur lié de sorte Nat ou une expression méta-arithmétique.
   Forme générique équivalente : Tensor<T, [d1, d2, ...]>. *)
```

Deux formes équivalentes :

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

La représentation sous-jacente est un unique `Type::Tensor { element, shape,
strides }`. La validation de forme pour `reshape` / `matmul` / `broadcast` est
effectuée par `tensor_shape_checker`. Voir [language/tensor-types.md](../language/tensor-types.md).

#### Linéarité sur les définitions de types {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

S'attache à `type_def` (voir §2.4). `linear T` doit être consommé
exactement une fois ; `affine T` au plus une fois. Les types non qualifiés sont
sans restriction. La règle de contagion propage la linéarité vers le haut à travers
les champs et les variantes ; voir [language/linearity.md](../language/linearity.md).

#### Cubique / dépendant {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* généralise Path<A>(a,b) à des constructeurs de types dépendants
                        arbitraires indexés par des valeurs à l'exécution :
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Types restreints par capacités {#capability-restricted-types}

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

Règle de sous-typage : `T with [A, B, C] <: T with [A, B]` lorsque les capacités
forment un sur-ensemble.

### 2.8 Protocoles et implémentations {#2-8-protocols-and-implementations}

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

(* Bloc d'implémentation — prend en charge la spécialisation et les éléments par défaut *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (implémentation inhérente) *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* Liaison de type associé à l'intérieur des blocs `implement` / `protocol`.      *)
(* Distinct du `type_def` de premier niveau (§2.4) — seule la liaison de type     *)
(* associé utilise `=`. Les définitions de types de premier niveau utilisent      *)
(* TOUJOURS `is`.                                                                 *)
(*                                                                                *)
(* Exemple :                                                                      *)
(*   implement Iterator for Range {                                               *)
(*       type Item = Int;            (* cette production *)                       *)
(*       fn next(&mut self) -> ... { ... }                                        *)
(*   }                                                                            *)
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

#### Protocoles de contexte à double sorte {#dual-kind-context-protocols}

```ebnf
(* Forme primaire *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (symétrie complète avec les définitions de types) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Un protocole de contexte peut être utilisé **à la fois** comme contrainte de type (`T: Logger`,
0 ns) et comme contexte injectable (`using [Logger]`, 5–30 ns).

#### Clauses de contexte (le système `using [...]` — 5 formes) {#context-clauses-the-using-system-5-forms}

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

(* Une déclaration ÉTRANGÈRE peut se terminer par `...`, reflétant le prototype C
   qu'elle décrit — `int open(const char *path, int oflag, ...)`. Uniquement une
   déclaration étrangère : le corps d'une fonction Verum n'a aucun moyen de lire
   la queue variadique, et un appel qui en passe une est refusé. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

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
postconditions, annotations d'effets mémoire, sûreté des threads,
protocole d'erreurs, transfert de propriété. Voir [FFI](/fr/docs/language/ffi).

### 2.11 Expressions {#2-11-expressions}

L'échelle de précédence, de haut en bas (liaison la plus lâche → la plus forte) :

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* associatif à droite *)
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

(* `as` n'est PAS postfixe : un opérateur préfixe lie plus fortement que lui, donc *)
(* `-a as Int` vaut `(-a) as Int`. Voir `cast_expr` au §2.10.                     *)
```

:::warning{title="Aucune comparaison enchaînée"}
`a < b < c` s'analyse comme `(a < b) < c` (associatif à gauche) — une erreur de type.
Utilisez `a < b && b < c`. La grammaire rejette délibérément les chaînes de style Python
par souci de prévisibilité.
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

inject_expr     = 'inject' , path ;
```

`using [Log]` rend `Log.note(..)` appelable par son nom ; `inject Log`
nomme l'INSTANCE, pour la transmettre ou la stocker.

#### Flux de contrôle {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* chaînes if-let (sémantique RFC 2497) *)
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
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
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
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / métaprogrammation étagée {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* un $ par niveau d'étage échappé *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` s'épisse dans le `quote` englobant immédiat (étage N−1) ;
`$$var` dans le parent (N−2) ; `$$$var` dans N−3 ; et ainsi de suite.

#### Quantificateurs (spécifications et preuves) {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Trois formes prises en charge : basée sur les types, basée sur les collections, combinée.

#### `typeof` et test de motif {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* information de type à l'exécution *)

(* `is` est une alternative de `comparison_expr` (§2.10) : il lie comme *)
(* `==` et `<`, et prend un MOTIF à sa droite.                          *)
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

#### Motifs actifs (style F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* total, sans paramètres *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partiel, sans paramètres *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* avec paramètres *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Les motifs totaux retournent `Bool` ; les motifs partiels retournent `Maybe<T>` pour
l'extraction.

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

### 2.14 Constantes et variables statiques {#2-14-constants-and-statics}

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

(* Fonctions de compilation intégrées *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Priorité d'analyse du préfixe `@` (résolue par l'analyseur syntaxique) :
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin` (où `builtin ∈ {const, cfg, file, …}`) → **meta_function**
4. `@name` nu → **at_literal**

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

Les propriétés de type constituent la surface canonique pour la disposition mémoire et l'identité déclarées.

### 2.17 Fonctions intégrées (sans suffixe `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Ce sont des **fonctions**, pas des macros. `print(f"x = {x}")` — jamais `print!()`.

### 2.18 Preuves formelles et vérification (section 2.19 de l'EBNF) {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma partagent une seule surface : l'ancienne production
   à ordre fixe ne couvrait qu'une fraction de ce qu'utilisent l'analyseur
   syntaxique et la stdlib. Notez `[ generics ]` — forme entre chevrons ;
   l'ancienne citation `[ generic_params ]` sans chevrons était un défaut
   de spécification. *)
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

(* La preuve d'un théorème se présente sous deux formes, toutes deux utilisées —
   comptées dans l'arborescence : 381 corps délimités par des accolades contre 38
   sans. Les deux accolades sont requises ; une accolade fermante manquante produit E029. *)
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

(* Des axiomes peuvent également apparaître dans les corps de protocoles (T1-R) —
   ils deviennent des obligations de preuve à chaque site `implement`, réalisant
   la sémantique modéliste des protocoles : une implémentation EST un modèle de la
   théorie ssi chaque axiome est vérifié sur ses opérations concrètes. *)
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

(* Combinateurs de tactiques — voir Vérification → DSL de tactiques *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` prend en charge À LA FOIS la forme en bloc et la forme en liste de style Lean *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Chaînes calculatoires *)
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

## Couche 3 — Récupération sur erreur {#layer-3-error-recovery}

Les stratégies de récupération de l'analyseur syntaxique sont encodées dans la grammaire
afin que les outils se comportent de manière cohérente d'une implémentation à l'autre.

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
`mount`. L'analyseur ignore les jetons jusqu'à atteindre l'un d'eux et reprend,
en émettant un seul diagnostic par récupération (pas de cascades).

---

## Références croisées {#cross-references}

| Si vous souhaitez en savoir plus sur… | Voir |
|---|---|
| Présentation accessible de ces productions | [Langage → Syntaxe](/fr/docs/language/syntax) |
| Surface du système de types | [Langage → Types](/fr/docs/language/types), [Types de raffinement](/fr/docs/language/refinement-types), [Types dépendants](/fr/docs/language/dependent-types) |
| Motifs en détail | [Langage → Motifs](/fr/docs/language/patterns) |
| Fonctions, contrats | [Langage → Fonctions](/fr/docs/language/functions) |
| Références, CBGR | [Langage → Références](/fr/docs/language/references), [CBGR](/fr/docs/language/cbgr) |
| Sémantique du système de contextes | [Langage → Système de contextes](/fr/docs/language/context-system) |
| Asynchrone / nursery / select | [Langage → Asynchrone](/fr/docs/language/async-concurrency) |
| Système de macros / quote | [Langage → Métaprogrammation](/fr/docs/language/meta/overview) |
| Contrats de frontière FFI | [Langage → FFI](/fr/docs/language/ffi) |
| Sémantique du DSL de preuve | [Vérification → Preuves](/fr/docs/verification/proofs) |
| Tableau de précédence des opérateurs | [Référence → Opérateurs](/fr/docs/reference/operators) |
| Index complet des mots-clés | [Référence → Mots-clés](/fr/docs/reference/keywords) |
| Sémantique des attributs | [Référence → Registre des attributs](/fr/docs/reference/attribute-registry) |

## Outillage {#tooling}

```bash
verum grammar dump            # n'existe pas — voir la note ci-dessous
verum grammar search <rule>   # n'existe pas — voir la note ci-dessous
verum grammar validate FILE   # n'existe pas — voir la note ci-dessous
verum disasm --show-tokens    # n'existe pas — voir la note ci-dessous
```

:::warning{title="Aucune de ces quatre commandes n'existe"}
Inspectez les commandes avec :

```
$ verum grammar          # n'existe pas
error: unrecognized subcommand 'grammar'
$ verum disasm           # n'existe pas
error: unrecognized subcommand 'disasm'
verum --help    ->  aucun des deux noms n'apparaît
```

Pour vérifier un fichier par rapport à la grammaire aujourd'hui, utilisez `verum check FILE` — il
analyse syntaxiquement et vérifie les types, et toute erreur de syntaxe est signalée avec la
production attendue. Pour consulter la grammaire, lisez
`grammar/verum.ebnf` ; c'est la source de vérité déclarée du projet et elle
est maintenue en phase avec l'analyseur syntaxique par mesure.
:::

## Version {#version}

Cette page reflète la version **3.0** de la grammaire — 2 423 lignes d'EBNF.
Les révisions futures seront annoncées sur le blog et référencées ici par des liens croisés.
