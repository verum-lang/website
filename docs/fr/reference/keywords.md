---
sidebar_position: 2
title: Mots-clés
description: Référence complète en 3 niveaux des mots-clés réservés, non liables et contextuels de Verum.
locale: "fr"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/fr/docs/reference/keywords"
---

# Mots-clés {#keywords}

Verum garde une grammaire fondamentale compacte tout en laissant de la souplesse
aux identifiants du quotidien. Savoir quels mots vous pouvez utiliser comme noms
de variables repose sur **trois niveaux** :

1. **Mots-clés réservés fondamentaux (3)** — `let`, `fn`, `is`. Réservés partout.
2. **Refusés en position de liaison (51 supplémentaires ; 54 non liables au total)** —
   jetons qui ne peuvent pas être liés comme variable simple dans `let <name> = ...`,
   les paramètres de fonction ou les liaisons de motif (`45` autres mots-clés
   `E071` plus `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Mots-clés contextuels** — mots qui ne prennent un sens particulier que dans
   des emplacements grammaticaux précis et restent des identifiants valides
   partout ailleurs.

```verum
// Niveau 1 et Niveau 2 — refusés en position de liaison
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Niveau 3 — mots-clés contextuels utilisables comme variables ordinaires
let protocol = 6;        // valide
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Correspondance par jeton entier"}
Les mots-clés sont reconnus en tant que jetons entiers. Tout identifiant plus
long commençant par un mot-clé — tel que `fn_pointer`, `is_valid`, `view_id` ou
`match_count` — est un identifiant ordinaire partout.
:::

---

## Démarrage rapide {#quick-start}

Découvrez les trois mots-clés réservés fondamentaux de Verum (`let`, `fn`,
`is`) ainsi que le filtrage sur type somme et les identifiants contextuels
(`status`, `ready`) :

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Niveau 1 — Mots-clés réservés fondamentaux (3) {#tier-1-core-reserved-keywords-3}

Ces trois jetons forment l’ossature structurelle de la syntaxe Verum et ne
peuvent **jamais** apparaître comme identifiants à quelque position que ce soit :

| Mot-clé | Rôle |
|---|---|
| `let` | Liaison de variable et de motif (`let x = ...;`). |
| `fn` | Définition de fonction et de générateur (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Séparateur unifié de définition de type (`type T is ...;`) et opérateur de test de motif (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // valide — correspondance par jeton entier uniquement
let is_ready = true;        // valide
```

---

## Niveau 2 — Refusés en position de liaison (51 supplémentaires ; 54 non liables au total) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

En plus de `let`, `fn` et `is`, l’analyseur syntaxique actif
(`crates/verum_fast_parser/src/pattern.rs`) refuse **51 jetons supplémentaires**
en position de liaison de variable (`let <name> = ...`, paramètres de fonction et
liaisons de motifs déstructurés), soit **54 identifiants non liables au total**.

### 45 mots-clés `E071` supplémentaires {#45-additional-e071-keywords}

Tenter de lier l’un des 45 mots suivants (ou l’un des 3 mots-clés de Niveau 1
ci-dessus — **48 mots `E071` au total**) échoue avec
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here` :

| Catégorie | Mots-clés |
|---|---|
| **Flux de contrôle (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Liaisons, transtypages et motifs (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Déclarations et visibilité (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asynchrone, erreurs et nettoyage (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Sûreté, FFI et injection (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Types, linéarité et récursion (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Vérification et étagement (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Mots anglais courants qui déclenchent E071"}
Méfiez-vous des noms et adjectifs anglais courts du tableau ci-dessus lorsque
vous nommez des variables ou des liaisons de boucle : `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`,
`quote`, `linear`, `unknown`, ainsi que tous les mots-clés de flux de contrôle
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`) échouent
avec `E071` en position de liaison. Renommez-les avec un nom descriptif ou un
suffixe (par exemple `view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 jetons spéciaux de liaison, littéraux et récepteur {#6-special-binding-literal-and-receiver-tokens}

Six jetons lexicaux supplémentaires ne peuvent pas être liés en tant que
variables simples car ils portent une signification dédiée de motif, de littéral
ou de récepteur :

| Jeton | Pourquoi il ne peut pas lier une variable simple |
|---|---|
| `mut` | Modificateur de liaison mutable (`let mut x = 1;`) ; requiert un identifiant à sa suite. |
| `ref` | Modificateur de liaison par référence (`let ref x = v;`) ; requiert un identifiant à sa suite. |
| `true` | Littéral booléen ; analysé comme motif littéral plutôt que comme liaison de variable. |
| `false` | Littéral booléen ; analysé comme motif littéral plutôt que comme liaison de variable. |
| `self` | Valeur du récepteur de méthode et segment de chemin du module courant ; pas un motif de liaison `let`. |
| `Self` | Type implémenteur à l’intérieur des blocs `protocol` et `implement` ; pas un motif de liaison `let`. |

```verum
// Tous les 6 échouent en position de liaison `let` simple :
// let mut = 1;     // attend un nom de liaison après `mut`
// let ref = 1;     // attend un nom de liaison après `ref`
// let true = 1;    // motif littéral réfutable (E429)
// let self = 1;    // `self` inattendu dans un motif
// let Self = 1;    // `Self` inattendu dans un motif
```

---

## Niveau 3 — Mots-clés contextuels {#tier-3-contextual-keywords}

Les mots-clés contextuels ne prennent leur sens de mot-clé que dans les
emplacements grammaticaux qui les attendent. Ils se répartissent en deux
groupes : les jetons lexicaux dédiés que l’analyseur de motifs admet comme noms
de liaison, et les identifiants contextuels propres à l’analyseur syntaxique qui
sont de simples jetons `Ident` pour l’analyseur lexical.

### Mots-clés contextuels de l’analyseur lexical (58 jetons) {#contextual-lexer-keywords-58-tokens}

Ces 58 jetons sont déclarés dans `crates/verum_lexer/src/token.rs` et admis en
position de liaison par `crates/verum_fast_parser/src/pattern.rs` :

| Groupe | Mots-clés |
|---|---|
| **Visibilité (2)** | `internal`, `protected` |
| **Modules et déclarations (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modificateurs et étagement (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asynchrone, flux et compréhensions (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Contrats et vérification (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL de preuve et quantificateurs (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Tactiques de preuve intégrées (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Mise en garde en position d’expression pour les amorces d’instruction et de clause"}
Bien que les 58 jetons ci-dessus passent l’analyse des motifs dans
`pattern.rs`, un sous-ensemble d’amorces de déclaration et de clause — `await`,
`axiom`, `corollary`, `implement`, `lemma`, `module`, `provide`, `pure`,
`theorem` et `using` — ne sont **pas** analysés comme expressions primaires
nues, et `spawn`, `yield`, `forall` et `exists` ouvrent leurs formes
d’expression lorsqu’ils apparaissent en début d’expression. Évitez d’utiliser
ces 14 mots comme noms de variables locales ; les noms contextuels courants tels
que `protocol`, `context`, `meta`, `result`, `layer`, `pattern`, `field`,
`stage`, `link`, `set`, `gen`, `stream`, `select`, `nursery`, `recover`,
`internal`, `protected`, `volatile`, `cases`, `proof`, `ring`, `auto` et
`requires` fonctionnent sans problème aussi bien comme liaisons que comme
expressions.
:::

Notes sur les jetons contextuels clés :

- **`cog`** : mot-clé canonique du module racine (`cog.math.Vector`,
  `public(cog)`). L’analyseur lexical accepte également `crate` comme alias de
  compatibilité produisant le même jeton `TokenKind::Cog`, bien que `cog` soit
  la graphie canonique en Verum.
- **`link`** : synonyme accepté de `mount` dans `mount_stmt` ; privilégiez
  `mount` dans tout nouveau code.
- **`layer`** : regroupe des instructions `provide` en couches de contexte
  composables (`layer AppLayer { provide Db = db; }`,
  `layer Full = DbLayer + LogLayer;`).
- **`volatile`** : modificateur de type pointeur pour les entrées/sorties
  mappées en mémoire (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`** : préfixes de compréhension et de flux
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`) ; utilisables
  comme identifiants ordinaires dès qu’ils ne sont pas suivis de `{` ou `[`.
- **`select`, `nursery`, `calc`** : formes d’expression lorsqu’ils sont suivis
  de `{` (ou d’options et `{`), et identifiants ordinaires sinon (par exemple
  `select(fd)`).
- **`result`** : désigne la valeur de retour à l’intérieur des postconditions
  `ensures`, et reste un nom de variable locale licite partout ailleurs.

### Identifiants contextuels propres à l’analyseur syntaxique {#parser-only-contextual-identifiers}

Ces mots sont des **identifiants ordinaires** (`TokenKind::Ident`) pour
l’analyseur lexical. L’analyseur syntaxique ne vérifie leur orthographe que dans
une position syntaxique spécifique, de sorte qu’ils constituent des noms de
variables, de paramètres et de fonctions totalement libres partout ailleurs :

| Mot | Emplacement grammatical où il agit comme mot-clé |
|---|---|
| `default` | Modificateur d’élément substituable dans les blocs `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Définition de type coinductif de style enregistrement (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Alias contextuel de `implement` dans les types de protocole statiques (`fn f(x: impl Display)`). |
| `biased` | Expression `select` ordonnée par priorité (`select biased { ... }`). |
| `on_cancel` | Gestionnaire d’annulation attaché à un bloc `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Déclaration de tactique de preuve personnalisée (`tactic my_tactic(...) { ... }`). |
| `from` | Source de prémisse ou de témoin dans `obtain`, `corollary` et les contrats de théorème. |
| `given` | Clause d’hypothèse dans les déclarations `theorem` et `lemma`. |
| `ghost` | Préfixe de clause de contrat effacée réservée à la preuve dans les déclarations `theorem` et `lemma`. |
| `some` | Préfixe de type existentiel (`some I: Iterator<Item = Int>`). |
| `dyn` | Préfixe de type d’objet de protocole dynamique (`dyn Display`). |
| `universe` | Paramètre de niveau d’univers dans les génériques (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Univers de types (`Type`, `Type(0)`, `Type(u)`) et annotation de sorte (`F: Type -> Type`). |
| `Prop` | Univers des propositions à preuve non pertinente (`Prop : Type(1)`). |
| `Level` | Annotation de sorte de niveau d’univers (`u: Level`). |
| `max` | Maximum de niveaux d’univers (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // identifiant ordinaire hors d’un bloc `implement`
let tactic = "greedy";  // identifiant ordinaire hors des déclarations de tactique
let from = 0;           // identifiant ordinaire hors des clauses de preuve
```

---

## Jetons de variante du prélude intégrés (4) {#built-in-prelude-variant-tokens-4}

Quatre noms de variantes en majuscules du prélude sont également analysés comme
jetons dédiés dans `crates/verum_lexer/src/token.rs` afin que les motifs et
expressions `Maybe<T>` et `Result<T, E>` soient analysés directement sans
ambiguïté :

```
Some    None    Ok    Err
```

Au total, l’énumération `TokenKind` de l’analyseur lexical définit **116** jetons
de mots-clés et de variantes : **3** réservés fondamentaux + **51** non liables
supplémentaires + **58** mots-clés contextuels de l’analyseur lexical + **4**
jetons de variantes du prélude.

---

## Jetons qui ne sont pas des mots-clés {#tokens-that-are-not-keywords}

Plusieurs symboles et mots familiers d’autres langages ne sont **pas** des
mots-clés en Verum :

- **`!`** : jeton opérateur (NON logique dans les expressions) et type
  never/bottom en position de type (`fn diverge() -> !`). Verum n’a aucune macro
  à suffixe `!`.
- **`null`** : pas un mot-clé. Utilisez `Maybe.None` en code sûr, ou
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` pour les pointeurs
  bruts.
- **`Pi`** : pas un mot-clé. Les fonctions dépendantes s’écrivent comme des
  déclarations `fn` ordinaires (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`** : non pris en charge dans les expressions de niveau d’univers
  (utilisez `max(u, v)`).
- **`struct`, `enum`, `trait`** : pas des mots-clés Verum — Verum utilise des
  définitions unifiées `type Name is ...;` (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Référence grammaticale {#grammar-reference}

Les productions faisant autorité pour les mots-clés se trouvent dans la
spécification [Grammaire (EBNF)](/fr/docs/reference/grammar-ebnf) :

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Voir aussi {#see-also}

- **[Grammaire (EBNF)](/fr/docs/reference/grammar-ebnf)** — productions lexicales et syntaxiques complètes.
- **[Syntaxe](/fr/docs/language/syntax)** — visite guidée de la syntaxe Verum.
- **[Opérateurs](/fr/docs/reference/operators)** — priorité et associativité des opérateurs.
- **[Fonctions intégrées](/fr/docs/reference/builtins)** — fonctions fournies par le compilateur sans `!`.
