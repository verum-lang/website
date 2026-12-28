---
sidebar_position: 30
title: Propriétés des types
description: "Métadonnées de type à la compilation via T.size, T.alignment, T.name et propriétés associées."
locale: "fr"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/fr/docs/language/type-properties"
---

# Propriétés des types {#type-properties}

Verum traite les types comme des valeurs de première classe à la compilation. Toute expression de type porte un ensemble de **propriétés** — des constantes qui décrivent sa forme, son identité et ses bornes — accessibles par la notation pointée ordinaire :

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Pas de parenthèses. Pas de fonction intrinsèque. Les propriétés sont des valeurs attachées au type lui-même ; le compilateur les résout à partir de la déclaration et de ses arguments de type. Les appels génériques interprétés conservent ces arguments comme témoins.

La disposition mémoire et l’identité utilisent directement ces propriétés ; il n’existe pas de fonctions parallèles dans la bibliothèque standard telles que `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` ou `type_name<T>()`. Ces noms ne sont pas des primitives implicites du compilateur. Un projet peut déclarer ses propres fonctions portant ces noms ; les vérifications ordinaires de signature et d’arguments s’appliquent. Les formes `@size_of(T)` et `@align_of(T)` sont refusées : utilisez `T.size` et `T.alignment`, ou `T.stride` pour espacer les éléments dans un tableau.

## L’ensemble complet des propriétés {#the-full-property-set}

D’après la grammaire :

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Propriété    | Type     | Signification                                                    |
|--------------|----------|------------------------------------------------------------------|
| `T.size`     | `Int`    | Taille d’une valeur de `T` en octets.                            |
| `T.alignment`| `Int`    | Alignement requis en octets.                                     |
| `T.stride`   | `Int`    | Taille arrondie à l’alignement — le pas entre éléments dans un tableau. |
| `T.min`      | `T`      | Plus petite valeur finie d’un type scalaire numérique.           |
| `T.max`      | `T`      | Plus grande valeur finie d’un type scalaire numérique.            |
| `T.bits`     | `Int`    | Largeur de stockage d’un type numérique, de `Bool` ou de `Char`. |
| `T.name`     | `Text`   | Le nom canonique du type sous forme de chaîne à la compilation.  |
| `T.id`       | `UInt64` | Identité vérifiée du type complet au sein d’un même programme lié. |

Le compilateur résout les propriétés à partir des métadonnées de déclaration. Les requêtes génériques conservent leurs témoins de type jusqu’à la spécialisation ou l’exécution interprétée. Des métadonnées manquantes constituent une erreur ; une propriété ne promet pas qu’une réflexion arbitraire puisse s’exécuter dans un contexte d’expression constante.

## Fonctionne sur toute expression de type {#works-on-any-type-expression}

Les propriétés applicables dépendent du type résolu. Les propriétés de disposition mémoire fonctionnent aussi bien sur les types définis par l’utilisateur que sur les primitives.

```verum
// Primitives
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (valeur scalaire Unicode)

// Types définis par l'utilisateur
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Tableaux et tranches
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Références — constantes à la compilation pour chaque niveau
&Int.size                      // 16  (ThinRef : ptr + génération + capacités)
&checked Int.size              // 8   (niveau 1 : pointeur brut)
&unsafe Int.size               // 8   (niveau 2 : pointeur brut)
&[Int].size                    // 32  (FatRef : ThinRef + métadonnées + décalage + réservé)

// Types génériques dans une fonction polymorphe
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Un type somme ordinaire réserve huit octets pour l’étiquette de variante et le nombre de champs. Chaque champ de la plus grande variante ajoute un emplacement de valeur de huit octets. Une somme ne comportant que des variantes unitaires a une taille de huit. Une somme dont la plus grande variante porte trois champs a une taille et un pas de 32 et un alignement de huit. Les charges utiles génériques occupent les mêmes emplacements. Ces propriétés excluent l’en-tête d’allocation.

Une somme dotée d’un discriminant non signé explicite peut utiliser cette disposition lorsque chaque variante porte des données. Le compilateur vérifie que chaque étiquette tient dans la largeur spécifiée. Par exemple, `@repr(UInt8)` admet les ordinaux de 0 à 255. La charge utile commence toujours à l’emplacement de huit octets suivant. Une variante à deux champs nécessite donc toujours 24 octets.

La requête de disposition prend en charge une seule directive `@repr(UInt8)`, `@repr(UInt16)` ou `@repr(UInt32)` sur une telle somme. Avec une variante unitaire, une directive de disposition supplémentaire ou une représentation non prise en charge, une largeur d’étiquette explicite seule ne peut pas établir la taille et l’alignement.

À l’intérieur de `describe<T>`, chaque monomorphisation substitue le `T` concret — il existe une version par `T` fourni par l’appelant, chacune avec `T.size` replié vers sa constante.

## Propriétés numériques {#numeric-properties}

`T.min` et `T.max` donnent la plus petite et la plus grande valeur finie d’un type scalaire entier ou flottant enregistré. La déclaration résolue fournit la représentation, la largeur et le signe. Les alias transparents préservent ces bornes, y compris les 128 bits complets de `Int128` et `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Ici, `probe` renvoie `2^128 - 1`. Un type nommé comme un type numérique n’acquiert pas sa représentation. Implémenter `Numeric` seul ne fournit pas non plus de bornes scalaires : les enregistrements, `Bool` et `Char` ne peuvent pas utiliser `min` ou `max`. Une requête concrète non prise en charge est une erreur de compilation.

Pour les types flottants, `min` est la valeur finie la plus négative et `max` est la plus grande valeur finie positive. Aucune des deux propriétés ne renvoie l’infini ; `min` ne désigne pas la plus petite valeur positive.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Cela renvoie la borne inférieure finie de `Float32`, approximativement `-3.4028235e38`. Les bornes correspondantes de `Float64` sont approximativement `-1.7976931348623157e308` et `1.7976931348623157e308`.

Une requête générique reste différée jusqu’à ce que la spécialisation ou l’exécution interprétée fournisse le témoin de type complet :

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

La fonction spécialisée `probe` renvoie `-2^127`. Un appel interprété échoue si son témoin est manquant ou se résout vers un type sans bornes scalaires.

`T.bits` décrit la largeur de stockage et est également disponible pour `Bool` et `Char` ; cette disponibilité ne confère d’extrema numériques à aucun de ces deux types.

## Noms et identifiants {#names-and-identifiers}

`T.name` est un texte de diagnostic dérivé de la déclaration résolue. Les types nominaux incluent leur module ; les alias utilisent le nom cible, et les arguments génériques restent visibles. Un nom de diagnostic n’autorise pas de transtypage et n’établit pas d’identité.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identifie un type résolu complet **au sein d’un même programme lié**. Sur une valeur d’enregistrement, `entry.id` lit le champ déclaré avec son propre type. La recherche de champ à travers un propriétaire déréférençant suit la même règle. Les alias se normalisent vers leurs cibles. Les déclarations nominales distinctes, les arguments génériques, les longueurs de tableau et la mutabilité ou les niveaux de sûreté des références restent distincts. Les noms d’affichage n’établissent pas l’identité. Le type unité peut être utilisé comme argument générique dans une requête d’identité. Les requêtes d’identité nécessitent les déclarations du programme lié ; un évaluateur méta autonome ne peut pas matérialiser une identité à partir de la graphie source.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Chaque identifiant compact est vérifié par rapport à sa clé canonique complète. Une collision échoue au lieu d’assimiler deux types. Les témoins non résolus, les déclarations manquantes, les alias cycliques et l’imbrication excessive échouent également. Les types appelables dont les métadonnées omettent le contrat computationnel complet ne peuvent pas être identifiés.

Utilisez les identités pour comparer des types résolus à l’intérieur du programme. Elles ne sont pas stables d’une compilation à l’autre, entre des programmes liés séparément ou d’une version du compilateur à l’autre ; ne les stockez pas comme identifiants de schéma de base de données ni comme étiquettes de protocole réseau. L’égalité de deux nombres seule n’autorise pas de transtypage et ne remplace pas un témoin de type vérifié.

## Références, tranches et tuples {#references-slices-and-tuples}

Les types de référence ont des tailles bien définies par niveau :

| Forme de référence     | Taille    | Notes                                   |
|------------------------|-----------|-----------------------------------------|
| `&T` (Niveau 0, taille connue) | 16 octets | ThinRef — ptr + génération + capacités |
| `&T` (Niveau 0, sans taille fixe) | 32 octets | FatRef — ThinRef + métadonnées + décalage + réservé |
| `&checked T` (Niveau 1) | 8 octets | pointeur nu |
| `&unsafe T` (Niveau 2)  | 8 octets | pointeur nu |

Une tranche `&[T]` prend toujours la forme FatRef (32 octets).

Les tuples sont disposés en mémoire comme des enregistrements anonymes :

```verum
(Int, Bool).size               // 16 — 8 pour Int + 1 pour Bool + 7 de remplissage
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Utilisation dans les raffinements et les types {#use-in-refinements-and-types}

Les propriétés de type participent aux prédicats de raffinement et aux bornes de tableaux :

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Comme les propriétés sont constantes, le solveur SMT les traite comme des littéraux numériques concrets lors de la vérification.

## Exemples {#examples}

### Dimensionnement d’arène {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Débogage réflexif {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Assertion à la compilation {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Voir aussi {#see-also}

- **[Types](/fr/docs/language/types)** — la grammaire des types.
- **[Types de raffinement](/fr/docs/language/refinement-types)** — utiliser `T.size` dans les prédicats.
- **[`stdlib/mem`](/fr/docs/stdlib/mem)** — opérations mémoire.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — programmation à la compilation.
