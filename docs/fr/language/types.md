---
sidebar_position: 3
title: Types
description: "Documentation Verum : Types."
locale: "fr"
canonicalId: "language/types"
canonicalSha256: "47f29671f9eab609"
slug: "/fr/docs/language/types"
---

# Types {#types}

Verum dispose d’une forme unique de définition de type : `type T is ...`. Ce qui suit le mot-clé `is` détermine la nature du type obtenu.

## Primitives {#primitives}

| Type | Description |
|------|-------------|
| `Bool` | `true` ou `false` (1 octet) |
| `Int` | entier signé canonique sur 64 bits |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | entiers signés de taille explicite |
| `UInt8..UInt128` | entiers non signés de taille explicite |
| `ISize`, `USize` | de la taille d’un pointeur de la plateforme |
| `Float` / `Float64` | IEEE 754 canonique sur 64 bits |
| `Float32` | IEEE 754 sur 32 bits — **tel que déclaré ; voir la note ci-dessous** |
| `Char` | valeur scalaire Unicode (4 octets, U+0000..U+10FFFF) |
| `Text` | chaîne UTF-8 (allouée sur le tas, dans `core.text`) |
| `Byte` | alias de `UInt8` |
| `()` | unité (0 octet) |
| `!` / `Never` | type vide / never (élément minimum inhabité) |
| `unknown` | type maximal (top) |

:::warning{title="`Float32` ne se rétrécit pas au Niveau 0"}
Vérifié sur l’interpréteur. Un `Float32` transporte la configuration binaire **f64** et dispatche vers les méthodes de `Float` :

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 = 0x3FF0000000000000
                                // l'encodage f64 ; celui de f32 est 1065353216

let y: Float32 = 16777217.0;    // 2^24+1, non représentable en f32
print(f"{y}");                  // 16777217 — un vrai f32 affiche 16777216

let small: Float32 = 1e-40;     // dénormalisé en f32
print(f"{small.is_normal()}");  // true — la réponse pour un DOUBLE
```

L’annotation est vérifiée et propagée à travers le système de types ; ce qui manque est la largeur à l’exécution. Chaque méthode de `Float32` dont la réponse diffère selon la largeur — `to_bits`, `from_bits`, `is_normal`, `is_subnormal`, ainsi que chaque borne d’arrondi — répond pour 64 bits. Les méthodes qui concordent aux deux largeurs (`is_finite`, `is_nan`) sont exactes, ce qui explique pourquoi cela est resté invisible.
:::

## Type vide {#empty-type}

Le type `!` n’a aucune valeur. Une expression divergente peut être utilisée partout où un type de résultat quelconque est attendu ; cela ne rend pas `!` égal à ce type. Ni `()`, ni une valeur `unknown`, ni un littéral d’enregistrement ne peuvent le construire. Les alias préservent cette règle, tandis que la graphie d’un type nominal sans rapport ne confère aucun comportement spécial.

`core.math.logic.Void` est un alias de `!`. Son enregistrement `Proof<P>` conserve une véritable valeur de `P` comme témoin ; un entier arbitraire ne prouve pas une proposition arbitraire.

## Enregistrements (types produit) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Littéraux d’enregistrement :

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User   { id: my_id, email: em, age: 28 };
```

Un littéral doit nommer **chaque** champ déclaré par le type :

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Cela vaut partout où le littéral apparaît et quelle que soit la façon dont sa tête est écrite — `Point { … }`, `Self { … }` à l’intérieur d’un bloc `implement`, un `let` avec ou sans annotation de type, ou en position de retour d’une fonction. Jusqu’à récemment, cela n’était vérifié que *parfois* : une liaison annotée et tout `Self { … }` étaient acceptés avec des champs manquants, et l’emplacement omis était ensuite relu comme une valeur du mauvais type — un champ déclaré `Int` affichant `0.0`.

La mise à jour de structure remplit le reste à partir d’une base, et constitue la seule forme autorisée à ne nommer qu’un sous-ensemble :

```verum
let p2 = Point { x: 3.0, ..p };    // même y que p
```

### Polymorphisme de rangée {#row-polymorphism}

Les types enregistrement peuvent être *extensibles* — spécifier certains champs et laisser le reste ouvert via une variable de rangée en fin de liste. Les fonctions polymorphes en rangée fonctionnent avec tout enregistrement qui possède au moins les champs listés :

```verum
// Accepte tout enregistrement doté d'un champ `x: Int`, quel que soit
// le reste de son contenu. La variable de rangée `r` capture les champs restants.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r s'unifie avec {y: Int}
get_x(p3d);  // OK — r s'unifie avec {y: Int, z: Int}
```

Plusieurs champs connus + une variable de rangée :

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polymorphisme de rangée imbriqué — chaque enregistrement interne peut porter sa propre variable de rangée :

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Un enregistrement fermé — sans variable de rangée — exige une correspondance exacte sur l’ensemble des champs ; le code polymorphe en rangée est conçu pour être strictement plus permissif. Notez que la forme ouverte est actuellement *analysée syntaxiquement* sans être *vérifiée* : un enregistrement auquel il manque les champs nommés est accepté aujourd’hui. Voir [Polymorphisme de rangée](/fr/docs/language/row-polymorphism) pour l’état mesuré.

## Types somme (variantes) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Les variantes sans données, à champs nommés ou à charges utiles sous forme de tuple sont toutes prises en charge dans la même déclaration.

Les champs nommés des variantes ont leur propre visibilité. Exporter un type somme n’exporte pas ses champs privés. En dehors du module déclarant, la construction nécessite d’avoir accès à chaque champ de la charge utile sélectionnée. Les motifs peuvent lier les champs visibles et omettre le reste avec `..` ; nommer explicitement un champ privé est rejeté même avec `_`. Les imports renommés et les alias de types préservent la visibilité des champs de la déclaration d’origine.

Un constructeur à charge utile sous forme de tuple copie une valeur non restreinte lue depuis un emplacement nommé ou un déréférencement explicite. Une variable locale affine ou linéaire transfère sa propriété dans la charge utile. Une charge utile de type référence conserve son type de référence et pointe vers la valeur d’origine. Une valeur fraîchement calculée devient directement la charge utile.

La génération de code natif présente encore une limitation pour les charges utiles d’enregistrement construites à partir d’un déréférencement explicite. Avec `Choice.Value(*borrowed)`, une mutation ultérieure de l’enregistrement d’origine peut modifier la charge utile.

Les constructeurs sont placés dans l’espace de noms du type :

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Un constructeur conserve son type somme déclarant et ses arguments de type. Par exemple, `Color.Red` a pour type `Color` ; les bornes de protocole sont vérifiées par rapport à ce type déclaré. Construire un cas déclaré ou un enregistrement tuple peut allouer et échouer, mais n’invoque pas de fonction de rappel utilisateur et n’accède pas à un état externe. Cela est autorisé dans une `pure fn`. Les appels qui calculent la charge utile conservent leurs propres propriétés computationnelles ; envelopper un appel asynchrone ou impur dans un constructeur ne rend pas cet appel pur. Une fonction qui masque un nom de constructeur conserve le propre contrat de la fonction.

Des déclarations de somme distinctes restent des types différents même lorsque leurs cas et leurs charges utiles coïncident, ou qu’une déclaration contient tous les cas d’une autre. Convertissez entre eux en construisant explicitement les cas de destination. Un [alias](#type-aliases) transparent conserve la déclaration d’origine ; inspecter ses cas par filtrage par motif ne change pas cette identité.

## Tuples {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

La virgule construit un tuple à un élément aussi bien dans la valeur `(42,)` que dans le type `(Int,)`. Les parenthèses seules groupent l’expression ou le type qu’elles encadrent.

Une composante de tuple peut nommer la valeur utilisée pour typer une composante ultérieure. Dans `(key: Int, C.at(key))`, la méthode pure `C.at` sélectionne le type de la seconde composante. Une paire `p` possède `p.1: C.at(p.0)`. Déstructurer les deux composantes ensemble préserve cette relation. Mélanger la première composante d’une paire avec la seconde composante d’une autre exige une preuve que leurs indices coïncident.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Une écriture dans `p.0` ou un emprunt mutable de celle-ci invaliderait `p.1`. Remplacez la paire entière lorsque son ancienne charge utile peut être abandonnée. Un raffinement brut tel que `(key: Int, Int where |value| value == key)` reçoit actuellement un diagnostic. Utilisez une famille de types vérifiée pour une dépendance envers une valeur antérieure.

Sélectionner un champ affine dans un tuple fraîchement retourné transfère ce champ et détruit ses voisins. Par exemple, `let sender = oneshot<Int>().0;` conserve l’émetteur. Le récepteur abandonné ferme le canal avant l’instruction suivante. L’appel à `sender.send(73)` renvoie alors `Result.Err(73)`.

Une déclaration telle que `type Position is (Int, Int);` introduit un enregistrement tuple nommé. Construisez-le avec `Position(12, 5)`. L’expression `(12, 5)` a le type anonyme `(Int, Int)`. Les deux formes prennent en charge les motifs positionnels. Dans un motif tel que `(first, .., last)`, la dernière liaison sélectionne le dernier champ déclaré, y compris lorsque le produit est imbriqué à l’intérieur d’un cas de somme.

## Tableaux et tranches {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // tableau de taille fixe
let zeros: [Int; 10] = [0; 10];                // élément répété
let ys: &[Int]       = &xs[..];                // tranche (référence portant la longueur)
```

`[T; N]` est un type de **taille fixe** : `N` fait partie du type, si bien que `xs.len()` est une constante à la compilation et ne peut pas changer sous une liaison.

Un tableau fixe peut appeler les méthodes déclarées sur les tranches. Par exemple, `mac.finalize().to_list()` évalue une fois un condensat sous forme de tableau fixe et copie ses octets dans la liste. Un récepteur partagé peut lire le tableau d’origine. Une méthode de tranche mutable exige un tableau modifiable ou une valeur de tableau fraîche.

Un paramètre de type `[T; _]` laisse la longueur non spécifiée et conserve le type d’élément `T`. Avec `pairs: &[(Int, Bool); _]`, une boucle `for pair in pairs` lit un `Int` depuis `pair.0` et un `Bool` depuis `pair.1`.

Une référence vers un tableau **perd sa taille fixe pour devenir une tranche**. Toutes les graphies ci-dessous produisent la même référence portant la longueur, de sorte qu’une fonction prenant `&[T]` accepte directement un tableau :

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // référence nue — conversion en tranche
total(&xs[..]);     // sous-tranche explicite sur toute la plage
total(&xs[1..3]);   // fenêtre plus étroite : longueur 2
```

Une plage sur un tableau, une tranche ou une `List<T>` emprunte ses éléments. `xs[1..3]` comme `&xs[1..3]` produisent une `&[T]` partagée sur les deux mêmes éléments. Lorsque `xs` est modifiable, `&mut xs[1..3]` permet la mise à jour de ces éléments. La vue emprunte son stockage sous-jacent pendant toute sa durée de vie.

Écrire à travers une tranche mutable met à jour le tableau de l’appelant.

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys vaut maintenant [0, 10, 20, 30]
```

### Renvoyer un tableau sous forme de liste {#returning-an-array-as-a-list}

Pour une fonction ou une fermeture dont le résultat déclaré est `List<T>`, un tableau numérique compacté renvoyé directement peut être copié dans une nouvelle liste. Le retour alloue le stockage de la liste et copie chaque élément, de sorte que l’appelant peut faire croître le résultat avec `push`. Un tableau vide produit une liste vide qui peut également croître. La copie prend un temps proportionnel au nombre d’éléments.

Cette conversion utilise la déclaration canonique de `List` et son opération de construction prise en charge. Un type utilisateur portant le même nom, des arguments génériques correspondants ou un marqueur `ArrayCoercible` seuls ne l’autorisent pas.

Cette prise en charge couvre les instructions `return` explicites et les expressions terminales pour les tableaux d’octets, d’entiers et de flottants construits localement. Le compilateur doit pouvoir suivre la construction du tableau et les déplacements directs de valeur jusqu’au retour, y compris à travers de simples blocs imbriqués. Une fermeture utilise son propre type de résultat déclaré.

La conversion automatique n’est pas établie pour des paramètres de tableau arbitraires, des résultats provenant d’autres appels de fonction ou des valeurs sélectionnées à travers des branches et des boucles. Une annotation de type tableau seule n’établit pas cette conversion. Renvoyer une liste existante préserve le stockage de la liste ; déclarer un type liste sur un argument, un champ d’enregistrement ou une variable locale n’active pas la même conversion au retour à cet autre emplacement.

### Tampons d’octets et FFI {#byte-buffers-and-ffi}

Un littéral de tableau d’octets explicitement typé comme celui ci-dessous crée un tampon compacté contenant `N` octets contigus. Un `[0; N]` non annoté utilise le stockage général des listes. Annoter une valeur renvoyée par un appel comme `[Byte; N]` ne copie pas en soi cette valeur dans un tampon d’octets contigu. L’accès aux octets bruts doit respecter le [contrat des tampons d’octets](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md) pour la construction effective du tampon et le backend cible.

```verum
let mut buf: [Byte; 128] = [0; 128];   // compacté, contigu selon l'ABI
let ptr = buf.as_ptr();                 // pointe vers buf[0], pas vers un en-tête
```

Pour le tampon compacté ci-dessus, `.as_ptr()` / `.as_mut_ptr()` renvoient l’adresse du premier élément, qu’ils soient appelés sur le tampon ou sur une sous-tranche. L’arithmétique d’indexation est préservée : le pointeur de `&buf[1..]` se situe exactement un octet après le pointeur de `&buf[..]`.

## Types de fonctions {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Les **types** de fonctions incluent :

- un marqueur `async` optionnel,
- les types des paramètres,
- le type de retour,
- la clause de contextes `using [...]`,
- le rang 2 / la quantification universelle pour les types de rang supérieur : `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (l’appelant ne choisit _pas_ `R` — la fonction doit fonctionner pour tout `R`).

Le résultat de `async fn(A) -> B` est `B` : l’appeler ne construit pas de futur implicite. Un appelable synchrone peut satisfaire un paramètre appelable asynchrone ; la réciproque exige que le contrat synchrone soit établi. Aucune de ces deux annotations ne promet la pureté. `using [...]` décrit les dépendances de contexte à l’exécution, séparément des propriétés computationnelles inférées. Les frontières d’erreurs typées appartiennent aux déclarations de fonctions ; `throws(E)` ne fait pas partie de la syntaxe des types appelables.

## Alias de types {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Les alias sont transparents — le compilateur traite `UserId` et le type `Int` raffiné sous-jacent comme le même type lors de l’unification.

Un appel statique via un alias de type conserve les types de paramètres et les propriétés computationnelles de la méthode sélectionnée. Une fonction de rappel synchrone peut appeler la même méthode synchrone via l’une ou l’autre graphie. Un constructeur de charge utile atteint via un alias vérifie également les calculs dans ses arguments.

Une fabrique générique peut renvoyer un enregistrement contenant une fonction de rappel. Par exemple, `Rule<Int>.new(even)` peut stocker la fonction nommée `even` dans un `Rule<Int>`. Une fabrique qui stocke un argument emprunté propage également sa durée de vie dans l’enregistrement renvoyé.

La portée du langage inclut les alias de bas niveau `Epoch` (`Int`), `u32` (`UInt32`) et `RawPtr` (`*mut Int`). Les paramètres de type déclarés, les déclarations de types locales et les types explicitement montés peuvent masquer ces noms. Les déclarations d’archive qualifiées conservent leur propriétaire au lieu de remplacer un alias du langage par correspondance d’un nom court.

La représentation ABI VBC d’un pointeur brut est opaque. Sa disposition mémoire seule n’établit ni la propriété ni un témoin de copie ou de destruction typé. Les métadonnées de champ source ne conservent un type sémantique que lorsque chaque composante possède une représentation déclarée ; voir `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

> **Note :** Les définitions de types de haut niveau utilisent `is`, et non `=`. La forme `=` est réservée aux **liaisons de types associés à l’intérieur des blocs `implement` / `protocol`** (par exemple `type Item = WatchEvent<T>;` dans un `implement Iterator for Watch { … }`). Voir la [Référence de la grammaire — Définitions de types](../reference/grammar-ebnf.md#2-4-type-definitions-unified-is-syntax) pour les règles complètes.

## Nouveaux types (newtypes) {#newtypes}

Un nouveau type (newtype) est un type nominal distinct au-dessus d’une unique charge utile :

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` n'est PAS assignable à `Fahrenheit` sans conversion.
```

Les newtypes utilisent la représentation à l’exécution de leur charge utile. Les copies de valeurs et le nettoyage structurel suivent les règles de propriété déclarées de la charge utile ; une charge utile affine ou linéaire ne devient pas copiable. Voir [copie de valeurs possédées](./references.md#copying-owned-values).

La destruction typée rejette actuellement une implémentation explicite de `Drop` sur un newtype transparent. Elle ne contourne pas le destructeur déclaré en ne détruisant silencieusement que la charge utile.

## Type unité {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Un type unité nommé ordinaire a une taille et un pas de zéro et un alignement d’un octet. Un type unité générique a la même disposition mémoire pour tout argument de type.

## Types existentiels (opaques) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

L’appelant voit _un certain_ type implémentant `Iterator<Item = Int>` sans que le type concret ne fuie dans la signature.

## Objets dynamiques (de protocole) {#dynamic-protocol-objects}

```verum
let shapes: List<dyn Drawable> = [Circle(1.0), Square(2.0)];
```

`dyn P` est un pointeur polymorphe à l’exécution. `List<T>` est construite à partir d’un tableau littéral avec la syntaxe canonique `[a, b, c]` — pas de macro `list!`, pas de `List.from_array` ; le compilateur convertit automatiquement le littéral de tableau à la frontière de la liaison `let`. Voir **[Protocoles](/fr/docs/language/protocols)** pour savoir quand privilégier une borne générique.

## Génériques {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Les bornes s’écrivent avec `:` et se combinent avec `+`. Les bornes négatives utilisent `!` :

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Voir **[Génériques](/fr/docs/language/generics)** pour la syntaxe complète des paramètres de type.

## Types de raffinement (aperçu) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Traités dans **[Types de raffinement](/fr/docs/language/refinement-types)**.

## Types dépendants (aperçu) {#dependent-types-preview}

```verum
// Type Sigma — vecteur indexé par sa longueur
type Vec is n: Int, data: [Int; n];

// Constructeur de type chemin (HoTT cubique) : le type des chemins
// de `a` à `b` dans le porteur `A`.
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Traités dans **[Types dépendants](/fr/docs/language/dependent-types)**.

## Clauses where {#where-clauses}

Des contraintes qui s’expriment plus naturellement à la fin :

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Types affines {#affine-types}

```verum
type affine Resource is { handle: Int, ... };
// Une valeur `Resource` doit être utilisée exactement zéro ou une fois — jamais
// dupliquée. Le compilateur l'impose.
```

## Types restreints par capacités {#capability-restricted-types}

Les références CBGR (références générationnelles à capacités) portent un ensemble de capacités à atténuation monotone tiré des huit bits `READ | WRITE | EXECUTE | DELEGATE | REVOKE | BORROWED | MUTABLE | NO_ESCAPE`. Une référence restreinte par capacités déclare quel sous-ensemble elle transporte :

```verum
type DatabaseReadOnly is Database with [READ];
type DatabaseFull     is Database with [READ, WRITE];

fn analyse(db: Database with [READ]) -> Stats { ... }
```

Un ensemble de capacités restreint les méthodes appelables sur la valeur ; réduire l’ensemble (`db.readonly()`) est toujours autorisé, mais l’étendre ne l’est pas — le compilateur impose une atténuation monotone à travers chaque conversion. Voir **[architecture → Détails internes CBGR](/fr/docs/architecture/cbgr-internals#capability-bits)** pour le tableau complet des 8 bits.
