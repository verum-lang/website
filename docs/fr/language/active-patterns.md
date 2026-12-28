---
sidebar_position: 33
title: Motifs actifs
description: Motifs définis par l’utilisateur de style F# — totaux, partiels et paramétrés.
locale: "fr"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/fr/docs/language/active-patterns"
---

# Motifs actifs {#active-patterns}

Un **motif actif** est une branche de filtrage définie par l’utilisateur. Il ressemble et s’utilise
comme un motif de constructeur, mais sa logique de filtrage est un corps de fonction
ordinaire — ce qui signifie que le filtre peut calculer, analyser ou inspecter l’entrée
avant de décider s’il correspond (et de quelle manière).

Cette page documente :

- Comment **déclarer** un motif actif (`pattern …`).
- Comment en **utiliser** un dans les branches `match`.
- La différence entre les motifs **totaux** et **partiels**.
- Les combinateurs de motifs (`&`, `|`).

## Démarrage rapide {#quick-start}

Exécutez dès aujourd’hui un classificateur total à type somme pour modéliser proprement des vues de motifs personnalisées en Verum exécutable :

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Un premier exemple {#a-first-example}

Le motif idiomatique F# des « nombres pairs » :

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

La déclaration `pattern Even(n: Int) -> Bool = n % 2 == 0;` se lit :
*« `Even` est un motif qui prend un `Int` et correspond lorsque `n % 2 == 0`. »*

Dans la branche `match`, `Even()` ne porte aucun argument entre parenthèses parce que
`n` est le sujet du filtrage lui-même. Les parenthèses vides signalent qu’il
s’agit d’un motif **total** — il aboutit toujours à une décision oui/non et
n’extrait pas de sous-valeurs.

## Grammaire de déclaration {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* paramètres du motif *)
pattern_params      = [ param , { ',' , param } ] ;  (* sujet(s) du filtrage *)
```

Le **type de résultat** du motif détermine sa catégorie :

| Type de résultat | Genre   | Signification                                    |
|------------------|---------|--------------------------------------------------|
| `Bool`           | Total   | Le sujet correspond-il ? Aucune extraction.      |
| `Maybe<T>`       | Partiel | Si le sujet correspond, extraire un `T`.         |

## Motifs totaux {#total-patterns}

Ils renvoient `Bool`. Utilisez-les pour tester une condition sous forme de motif :

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Combinés avec le ET de motif `&`, ils se composent :

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` correspond lorsque **les deux** motifs correspondent. Contrairement à `|` (motif-ou),
`&` n’introduit aucune bifurcation ; il fait passer le même sujet à travers
deux conditions.

## Motifs paramétrés {#parameterised-patterns}

Un motif peut prendre des **paramètres de motif** — des valeurs fournies sur le
site du filtrage — en plus du sujet du filtrage. La grammaire utilise deux
groupes entre parenthèses :

```verum
//                      paramètres du motif    sujet du filtrage
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

Le **premier** groupe entre parenthèses correspond aux paramètres du motif ;
le **second** correspond au sujet du filtrage. Les motifs paramétrés totaux
utilisent toujours une double paire de parenthèses dans les branches `match` : `InRange(0, 100)()`.

:::caution{title="Les paramètres de motif sont analysés mais pas encore raccordés au contrôle de types"}

L’analyseur syntaxique accepte la syntaxe paramétrée à deux groupes (`pattern Name(p: T)(subject: U)`),
mais ignore actuellement le premier groupe de paramètres lors de la construction de `PatternDecl`,
et `verum_types` n’enregistre que les paramètres du sujet du filtrage. Tant que la liaison des
paramètres n’est pas raccordée à la vérification et à l’abaissement, utilisez des motifs actifs
totaux ou partiels sans paramètres ou des gardes `if` dans `match` pour les prédicats paramétrés par des valeurs.

:::

## Motifs partiels {#partial-patterns}

Un motif qui renvoie `Maybe<T>` est **partiel** : lorsqu’il correspond, il produit
un `T` que la branche `match` peut lier :

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Les secondes parenthèses `(n)` contiennent un **motif de liaison** — un motif
ordinaire qui lie ce que le motif partiel a extrait.

Les motifs partiels paramétrés fonctionnent de la même façon :

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Ou sous forme épurée sans paramètres :

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Utiliser des motifs en position imbriquée {#using-patterns-in-nested-positions}

Les motifs actifs apparaissent **partout où un motif peut apparaître** — pas seulement
au niveau supérieur d’un `match` :

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Ils se composent avec la déstructuration, `let else`, les chaînes `if let` et
les motifs de flux.

## Interaction avec les gardes {#interaction-with-guards}

Les motifs actifs remplacent la plupart des utilisations de gardes `if` dans les branches `match`. Les
deux formes sont interchangeables, mais portent une intention différente :

```verum
// Forme avec garde : la condition est ad hoc, locale à cette branche.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Forme avec motif actif : la condition est nommée, réutilisable, compositionnelle.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Privilégiez les motifs actifs lorsque la condition est réutilisable ou apparaît à
plusieurs endroits ; privilégiez les gardes pour des vérifications ponctuelles.

## Visibilité {#visibility}

Un `public pattern` est exporté comme n’importe quel autre élément de niveau supérieur. Les motifs privés sont locaux au module. Les motifs actifs sont toujours des déclarations de niveau supérieur — les blocs `implement` admettent des fonctions, des types associés, des constantes et des clauses de preuve, mais pas d’éléments `pattern` — aussi un motif rattaché à un type générique déclare-t-il ses propres paramètres de type :

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Motifs génériques {#generic-patterns}

Les motifs peuvent être génériques par rapport au type de leur sujet :

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Les paramètres de type sont déclarés avec la syntaxe générique ordinaire
(entre chevrons).

## Exhaustivité {#exhaustiveness}

Les motifs actifs sont **opaques** pour le vérificateur d’exhaustivité — le
compilateur ne peut pas, en général, prouver qu’un ensemble de motifs actifs
couvre tous les cas. Vous **devez** inclure une branche fourre-tout `_ =>` lorsque
des motifs actifs constituent les seules alternatives :

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // requis même si Even et Odd couvrent logiquement Int
}
```

Le corps de `unreachable()` est éliminé par optimisation si le solveur peut prouver que les
branches sont complètes dans une fonction `@verify(formal)` — voir
[DSL de preuve](/fr/docs/language/proof-dsl).

## Aide-mémoire des déclarations {#declaration-cheatsheet}

| Forme                                | Déclaration                                                               | Utilisation au filtrage  |
|--------------------------------------|---------------------------------------------------------------------------|--------------------------|
| Total, sans paramètres               | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                 |
| Total, avec paramètres               | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`      |
| Partiel, sans paramètres             | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`             |
| Partiel, avec paramètres             | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`     |
| Partiel générique                    | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`             |

## Grammaire {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* total, sans paramètres *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* partiel, sans paramètres *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* avec paramètres *)
```

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — la grammaire complète des motifs.
- **[Déstructuration](/fr/docs/language/destructuring)** — les formes de motifs dans les liaisons.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `rx#"..."`, l’entrée naturelle
  de `RegexMatch`.
