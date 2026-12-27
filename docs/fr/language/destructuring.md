---
sidebar_position: 31
title: "Déstructuration"
description: "Déstructuration de tuples, tableaux, enregistrements et motifs imbriqués dans let, l'affectation et les paramètres."
locale: "fr"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/fr/docs/language/destructuring"
---

# Déstructuration {#destructuring}

Verum autorise les motifs à gauche des liaisons `let`, des affectations, des affectations composées et des paramètres de fonction. Cette page constitue la référence complète de la grammaire et de la sémantique ; pour les formes de motifs elles-mêmes, voir [Motifs](/fr/docs/language/patterns).

La propriété commune : partout où un nom de liaison est valide, un motif structurel l'est également.

## Démarrage rapide {#quick-start}

Déstructurez des tuples, des tableaux de taille fixe avec `..`, des variantes
`let ... else` et des enregistrements nommés dans un même programme autonome :

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Déstructuration avec `let` {#destructuring-let}

### Tuples {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignorer des composantes :
let (first, _, _, fourth) = four_tuple();

// Un tuple à un seul élément exige une virgule finale :
let (a,) = (5,);
```

La déstructuration d'un tuple affine ou linéaire nommé et possédé (y compris
les paramètres de fonction, les motifs partiels tels que
`let (key, _) = entry;` et les alias de type transparents) transfère
directement la propriété de chaque composante liée sans clonage, tout en
libérant les composantes ignorées à la sortie de portée aussi bien au Niveau 0
qu'en AOT de Niveau 1 :

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // déplace `first` ; libère le second élément ignoré
    first
}
```

Les tuples sans restriction continuent de se copier normalement ; tenter de
déplacer un élément affine ou linéaire à travers un emprunt déréférencé est
rejeté.

### Tableaux et tranches {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // ignorer le reste
let [.., last] = list;                      // ne prendre que le dernier
let [a, b, .., y, z] = list;                // préfixe et suffixe

// Taille exacte — l'annotation précise la longueur :
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Vérification de longueur et initialisation"}
**La longueur est vérifiée.** Un motif dont la longueur diffère de `[T; N]` produit `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Une annotation de tableau de taille fixe préserve l'initialiseur, y compris les valeurs renvoyées par des appels de fonction.

Un motif de tranche constitue une borne **inférieure**, de sorte que seul un dépassement de longueur est une erreur : `[first, ..]`, `[.., last]` et `[a, .., z]` face à `[Int; 3]` sont tous valides, tandis que `[a, b, c, d, ..]` produit `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` peut apparaître **une seule fois** par motif. `..tail` lie la tranche restante ; un `..` nu l'écarte.

### Enregistrements {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // lier les champs de même nom
let Point { x, y, .. } = origin();           // extraire deux champs, écarter z
let Point { x: px, y: py, .. } = origin();   // renommer lors de la liaison
```

La déstructuration d'un enregistrement exige le chemin vers le type :

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Variantes {#variants}

La déstructuration de variantes combine les formes d'enregistrement et de tuple. Comme un type somme à plusieurs variantes est **réfutable**, un `let` nu est rejeté — utilisez `let ... else`, `if let` ou `match` :

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // variante tuple réfutable

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Un `let` nu n'est valide que pour un type irréfutable à une seule variante.

## Affectation par déstructuration {#destructuring-assignment}

Des liaisons existantes à gauche peuvent être **réaffectées** avec les mêmes motifs :

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // échange parallèle

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // affectation par position de tableau
```

L'affectation par déstructuration d'enregistrement réaffecte les variables mutables existantes nommées par le motif :

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // réaffecte la variable locale `timeout`
cfg.timeout = timeout;
```

### Affectation composée avec déstructuration {#compound-assignment-with-destructuring}

Les opérateurs composés s'appliquent composante par composante :

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Lorsqu'une déstructuration peut échouer — un motif réfutable — utilisez `let else` pour imposer une branche de repli divergente :

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Le bloc `else` doit diverger (return, continue, break, panic, etc.)
```

Après `let else`, la liaison est dans la portée avec le type **affiné** : `user: User` (et non `Maybe<User>`).

Les valeurs temporaires examinées dans `let ... else` restent possédées pendant toute la correspondance et sont libérées proprement si l'exécution entre dans le bloc divergent `else` (y compris lors du déroulement de pile). Lorsqu'un motif `let ... else` extrait des champs imbriqués possédés, affines, dotés de `Drop` ou génériques depuis un temporaire en fin de vie ou une valeur affine/linéaire (comme la charge utile d'une variante dans un enregistrement affine), la propriété est transférée une seule fois aux liaisons locales sans double libération ni clonage illégal, tandis que les champs frères non retenus ou ignorés sont libérés une fois en sortie de portée aux niveaux 0 et AOT natif de niveau 1.

## Chaînes `if let` {#if-let-chains}

Plusieurs motifs réfutables peuvent s'enchaîner avec `&&` dans `if`/`while` :

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Les liaisons s'accumulent : `a` est dans la portée lors de l'évaluation du motif de `b`, et les deux sont dans la portée dans le corps. Une branche `else` n'en voit **aucune**.

`while let` fonctionne de la même façon :

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Déstructuration dans `for` {#destructuring-in-for}

Les variables de boucle utilisent la grammaire complète des motifs :

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Déstructuration dans les paramètres de fonction {#destructuring-in-function-parameters}

Le motif d'un paramètre peut être n'importe quel motif **irréfutable** (tuples, enregistrements, tableaux de longueur fixe) :

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Rejeté — une variante d'un type somme à plusieurs variantes est réfutable :
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Les motifs sur les paramètres doivent être **irréfutables** — ils doivent toujours correspondre. Un motif réfutable (comme une variante d'un type somme à plusieurs variantes) en position de paramètre est une erreur de compilation. Utilisez `match` dans le corps lorsqu'une forme réfutable est nécessaire.

## Reste et ignorance {#rest-and-ignore}

| Construction | Dans les tuples/tableaux | Dans les enregistrements |
|--------------|--------------------------|--------------------------|
| `_`          | ignorer un emplacement   | ignorer un champ         |
| `..`         | ignorer le milieu        | ignorer le reste         |
| `..name`     | lier le reste en tranche | — (invalide dans les enregistrements) |

```verum
let [_, _, x, ..] = items;             // ignorer les deux premiers, lier le troisième
let [a, _, b, _, c] = five_slot();     // sauter les emplacements pairs
let Point { x, .. } = pt;              // les enregistrements utilisent .. pour sauter
```

## Motifs imbriqués {#nested-patterns}

Les motifs s'imbriquent à une profondeur arbitraire :

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

La déstructuration, l'affectation et `let else` prennent tous en charge les formes imbriquées.

## Attributs sur les motifs {#attributes-on-patterns}

Les motifs de paramètres de fonction peuvent porter des attributs valides pour les paramètres, tels que `@unused`, `@noescape` ou `@no_alias` :

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Les attributs ciblant les fonctions ou les types, tels que `@must_use` et `@cold`, s'attachent à la déclaration de fonction ou de type plutôt qu'aux paramètres individuels (`W0401`) ou aux liaisons `let` (les instructions `let` n'acceptent pas d'attributs entre `let` et le motif).

## Grammaire {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* tableau *)
                     | path , '{' , field_expr_list , '}'    (* enregistrement *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — grammaire des motifs et branches `match`.
- **[Motifs actifs](/fr/docs/language/active-patterns)** — extracteurs de motifs définis par l'utilisateur.
- **[Syntaxe](/fr/docs/language/syntax)** — expressions et instructions.
