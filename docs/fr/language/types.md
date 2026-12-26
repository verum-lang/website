---
sidebar_position: 3
title: Types
description: Le système de types unifié de Verum — types primitifs, enregistrements, types somme, tuples, tableaux, tranches, fonctions, génériques, types de raffinement, types dépendants et types à capacités.
locale: "fr"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/fr/docs/language/types"
---

# Types {#types}

Verum dispose d'une unique forme de définition de type : `type Name is ...;`.
Ce qui suit `is` détermine le type que vous définissez — un enregistrement,
un type somme, un newtype, un alias de type, un type de raffinement, une paire
dépendante ou un protocole :

```verum
type Point is { x: Float, y: Float };                     // enregistrement
type Shape is Circle { radius: Float } | Point;           // type somme
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // type de raffinement
type Show is protocol { fn show(&self) -> Text; };        // protocole
```

Tous les types sémantiques de collection et de chaîne utilisent des noms qui
révèlent leur intention — `List<T>`, `Map<K, V>`, `Set<T>`, `Text`,
`Maybe<T>`, `Result<T, E>` et `Heap<T>` — plutôt que des noms liés à
l'implémentation.

## Types primitifs {#primitives}

| Type | Description |
|------|-------------|
| `Bool` | `true` ou `false` (1 octet) |
| `Int` | entier signé canonique sur 64 bits |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | entiers signés à taille fixe |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | entiers non signés à taille fixe |
| `ISize`, `USize` | entiers de la taille d'un pointeur de la plateforme |
| `Float` / `Float64` | flottant IEEE 754 canonique sur 64 bits |
| `Float32` | flottant IEEE 754 sur 32 bits (voir la note sur le Niveau 0 ci-dessous) |
| `Char` | valeur scalaire Unicode (4 octets, U+0000..U+10FFFF) |
| `Text` | chaîne UTF-8 (dans `core.text`) |
| `Byte` | alias pour `UInt8` |
| `()` | unité (0 octet) |
| `!` / `Never` | type vide (type plancher inhabité) |
| `unknown` | type sommet (doit être restreint avant utilisation) |

:::warning{title="`Float32` n'est pas réduit à 32 bits au Niveau 0"}
Dans l'interpréteur VBC (Verum Bytecode) de Niveau 0, une valeur `Float32`
transporte un motif binaire `f64` et dispatche vers les méthodes de `Float` :

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (encodage f64 ; f32 vaut 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, non représentable en f32
print(f"{y}");                  // 16777217 (un vrai f32 arrondit à 16777216)

let small: Float32 = 1e-40;     // dénormalisé en f32
print(f"{small.is_normal()}");  // true (évalué sur la plage f64)
```

L'annotation `Float32` est vérifiée par le système de types, mais le Niveau 0
conserve un stockage d'exécution sur 64 bits. Toute méthode de `Float32` dont la
réponse dépend de la largeur en bits (`to_bits`, `from_bits`, `is_normal`,
`is_subnormal` et les bornes d'arrondi) s'évalue en précision 64 bits dans
l'interpréteur, tandis que les vérifications indépendantes de la largeur
(`is_finite`, `is_nan`) concordent aux deux largeurs.
:::

## Type vide {#empty-type}

Le type `!` n'a aucune valeur. Une expression divergente peut être utilisée là
où n'importe quel type de résultat est attendu ; cela ne rend pas `!` égal à ce
type. Ni `()`, ni une valeur `unknown`, ni un littéral d'enregistrement ne
peuvent le construire. Les alias préservent cette règle, tandis que l'orthographe
d'un type nominal sans rapport ne confère aucun comportement particulier.

`core.math.logic.Void` est un alias de `!`. Son enregistrement `Proof<P>`
conserve une véritable valeur de `P` comme témoin ; un entier arbitraire ne
prouve pas une proposition arbitraire.

## Enregistrements (types produit) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Littéraux d'enregistrement :

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Un littéral d'enregistrement doit nommer **chaque** champ déclaré par le type :

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Cette règle s'applique partout où apparaît un littéral d'enregistrement et quelle
que soit l'écriture de son en-tête — `Point { … }`, `Self { … }` à l'intérieur
d'un bloc `implement`, une liaison `let` annotée ou l'expression de retour d'une
fonction.

La mise à jour d'enregistrement remplit les champs restants à partir d'une
valeur de base et constitue la seule forme autorisée à ne nommer qu'un
sous-ensemble des champs :

```verum
let p2 = Point { x: 3.0, ..p };    // copie y depuis p
```

### Visibilité des champs {#field-visibility}

Quand on exporte un enregistrement, les champs sans modificateur restent privés au
module qui les déclare. Pour un accès direct depuis un autre module, déclarez le
champ `public`. Vous pouvez aussi proposer une fabrique et des accesseurs publics.
Les exemples ci-dessus utilisent les champs dans leur module de déclaration.

La lecture, l’écriture et la mention d’un champ dans un motif nécessitent l’accès à
ce champ. La construction requiert l’accès à tous les champs, y compris ceux fournis
par `..base` ou par défaut. Vous pouvez passer ou emprunter une valeur de son type
nommé sans accéder à ses champs privés.

La conversion vers un enregistrement structurel fermé ne peut pas exposer les champs
privés. Le retour au type nommé exige le droit de le construire, même si les noms et
les types des champs coïncident.

### Polymorphisme de rangée {#row-polymorphism}

Les types enregistrement peuvent être *extensibles* — spécifiez les champs
connus et laissez le reste ouvert via une variable de rangée finale. Les
fonctions polymorphes en rangée fonctionnent avec tout enregistrement qui possède
au moins les champs listés :

```verum
// Accepte tout enregistrement doté d'un champ `x: Int`, quoi qu'il
// contienne d'autre. La variable de rangée `r` capture les champs restants.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r s'unifie avec { y: Int }
get_x(p3d);  // OK — r s'unifie avec { y: Int, z: Int }
```

Plusieurs champs connus plus une variable de rangée :

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polymorphisme de rangée imbriqué — chaque enregistrement interne peut porter sa
propre variable de rangée :

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Un enregistrement fermé — sans variable de rangée — exige une correspondance
exacte sur l'ensemble des champs ; le code polymorphe en rangée est conçu pour
être strictement plus permissif. Notez que la forme ouverte *s'analyse*
actuellement sans appliquer la contrainte de présence des champs : un
enregistrement auquel manquent les champs nommés n'est pas encore rejeté.
Voir **[Polymorphisme de rangée](/fr/docs/language/row-polymorphism)** pour
l'état actuel.

## Types somme (variantes) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Les variantes sans charge utile, avec champs nommés ou avec charges utiles sous
forme de tuple sont toutes prises en charge dans une même déclaration.

Les champs nommés d'une variante ont leur propre visibilité. Exporter un type
somme n'exporte pas ses champs privés. En dehors du module déclarant, la
construction exige l'accès à chaque champ de la charge utile choisie. Les motifs
peuvent lier les champs visibles et omettre le reste avec `..` ; nommer
explicitement un champ privé est rejeté, même avec `_`. Les imports renommés et
les alias de types préservent la visibilité des champs de la déclaration
d'origine.

Un constructeur à charge utile de tuple copie une valeur non restreinte lue
depuis un emplacement nommé ou un déréférencement explicite. Une variable locale
affine ou linéaire transfère sa possession dans la charge utile. Une charge utile
de référence conserve son type référence et pointe vers la valeur d'origine. Une
valeur fraîchement calculée devient directement la charge utile.

La génération native présente encore une limitation pour les charges utiles
d'enregistrement construites à partir d'un déréférencement explicite : avec
`Choice.Value(*borrowed)`, une mutation ultérieure de l'enregistrement
d'origine peut modifier la charge utile.

Les constructeurs sont rattachés à l'espace de noms du nom du type :

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Un constructeur conserve son type somme déclarant et ses arguments de type. Par
exemple, `Color.Red` a pour type `Color` ; les bornes de protocole sont
vérifiées par rapport à ce type déclaré. Construire un cas déclaré ou un
enregistrement de tuple peut allouer et échouer, mais n'invoque pas de rappel
utilisateur et n'accède pas à un état externe, ce qui est donc autorisé dans
une `pure fn`. Les appels qui calculent la charge utile conservent leurs
propres propriétés computationnelles ; envelopper un appel asynchrone ou impur
dans un constructeur ne rend pas cet appel pur. Une fonction qui masque un nom
de constructeur conserve son propre contrat.

Des déclarations de type somme distinctes restent des types différents même
lorsque leurs cas et charges utiles coïncident, ou lorsque l'une contient tous
les cas d'une autre. Convertissez entre elles en construisant explicitement les
cas de destination. Un [alias](#type-aliases) transparent conserve la
déclaration d'origine ; inspecter ses cas par filtrage par motif ne modifie pas
cette identité.

## Tuples {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

La virgule finale construit un tuple à un seul élément aussi bien dans la valeur
`(42,)` que dans le type `(Int,)`. Les parenthèses seules regroupent l'expression
ou le type qu'elles entourent.

Un composant de tuple peut nommer la valeur utilisée pour typer un composant
ultérieur. Dans `(key: Int, C.at(key))`, la méthode pure `C.at` sélectionne le
type du second composant. Une paire `p` vérifie `p.1: C.at(p.0)`. Déstructurer
les deux composants ensemble préserve cette relation. Mélanger le premier
composant d'une paire avec le second d'une autre exige une preuve que leurs
indices concordent.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Une écriture dans `p.0` ou un emprunt mutable de celui-ci invaliderait `p.1`.
Remplacez la paire entière lorsque son ancienne charge utile peut être
abandonnée. Un raffinement brut tel que `(key: Int, Int where |value| value == key)`
produit un diagnostic ; utilisez une famille de types vérifiée pour une
dépendance envers une valeur antérieure.

Sélectionner un champ affine dans un tuple fraîchement retourné transfère ce
champ et libère ses champs frères. Par exemple, `let sender = oneshot<Int>().0;`
conserve l'émetteur ; le récepteur abandonné ferme le canal avant l'instruction
suivante, et l'appel à `sender.send(73)` retourne alors `Result.Err(73)`.

Une déclaration telle que `type Position is (Int, Int);` introduit un
enregistrement de tuple nommé. Construisez-le avec `Position(12, 5)`.
L'expression `(12, 5)` a le type anonyme `(Int, Int)`. Les deux formes prennent
en charge les motifs positionnels. Dans un motif tel que `(first, .., last)`,
la dernière liaison sélectionne le dernier champ déclaré, y compris lorsque le
produit est imbriqué dans un cas de type somme.

## Tableaux et tranches {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // tableau de taille fixe
let zeros: [Int; 10] = [0; 10];                // élément répété
let ys: &[Int]       = &xs[..];                // tranche (référence portant une longueur)
```

`[T; N]` est un type à **taille fixe** : `N` en fait partie, si bien que
`xs.len()` est une constante à la compilation et ne peut pas changer sous une
liaison.

Un tableau fixe peut appeler les méthodes déclarées sur les tranches. Par
exemple, `mac.finalize().to_list()` évalue une empreinte de tableau fixe une
seule fois et copie ses octets dans la liste. Un récepteur partagé peut lire le
tableau d'origine ; une méthode de tranche mutable exige un tableau
inscriptible ou une valeur de tableau fraîche.

Un paramètre de type `[T; _]` laisse la longueur non spécifiée tout en
conservant le type d'élément `T`. Avec `pairs: &[(Int, Bool); _]`, une boucle
`for pair in pairs` lit un `Int` depuis `pair.0` et un `Bool` depuis `pair.1`.

Une référence vers un tableau **perd sa taille fixe pour devenir une tranche**.
Les trois écritures ci-dessous produisent une référence de tranche portant sa
longueur, de sorte qu'une fonction prenant `&[T]` accepte directement un
tableau :

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // référence nue — convertie vers une tranche de longueur 5
total(&xs[..]);     // sous-tranche complète explicite — longueur 5
total(&xs[1..3]);   // fenêtre plus étroite — longueur 2
```

Un intervalle sur un tableau, une tranche ou `List<T>` emprunte ses éléments.
`xs[1..3]` et `&xs[1..3]` produisent tous deux une `&[T]` partagée sur les deux
mêmes éléments. Lorsque `xs` est inscriptible, `&mut xs[1..3]` permet de
mettre à jour ces éléments. La vue emprunte son stockage sous-jacent pendant
toute sa durée de vie.

Écrire via une tranche mutable met à jour le tableau de l'appelant :

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys vaut maintenant [0, 10, 20, 30]
```

### Retourner un tableau en tant que liste {#returning-an-array-as-a-list}

Pour une fonction ou une fermeture dont le résultat déclaré est `List<T>`, un
tableau numérique compacté retourné directement peut être copié dans une
nouvelle liste. Le retour alloue un stockage de liste et copie chaque élément,
permettant à l'appelant d'agrandir le résultat avec `push`. Un tableau vide
produit une liste vide qui peut également croître. La copie prend un temps
proportionnel au nombre d'éléments.

Cette conversion utilise la déclaration canonique `List` et son opération de
construction prise en charge. Un type utilisateur du même nom, des arguments
génériques correspondants ou un marqueur `ArrayCoercible` seuls ne suffisent pas
à l'autoriser.

Cette prise en charge couvre les `return` explicites et les expressions finales
pour les tableaux d'octets, d'entiers et de flottants construits localement. Le
compilateur doit pouvoir suivre la construction du tableau et les transferts
directs de valeur jusqu'au retour, y compris à travers des blocs imbriqués
simples. Une fermeture utilise son propre type de résultat déclaré.

La conversion automatique n'est pas établie pour des paramètres de tableau
quelconques, les résultats d'autres appels de fonction, ni des valeurs
sélectionnées à travers des branches et des boucles. Une annotation de type
tableau seule n'établit pas cette conversion. Retourner une liste existante
préserve le stockage de liste ; déclarer un type liste sur un argument, un champ
d'enregistrement ou une variable locale n'active pas la même conversion de
retour à cet autre endroit.

### Tampons d'octets et FFI {#byte-buffers-and-ffi}

Un littéral de tableau d'octets explicitement typé crée un tampon compacté
contenant `N` octets contigus. Un `[0; N]` non annoté utilise le stockage
général des listes. Annoter une valeur retournée par un appel comme `[Byte; N]`
ne copie pas cette valeur en soi dans un tampon d'octets contigu. L'accès brut
aux octets doit suivre le
**[contrat FFI pour les tampons d'octets](/fr/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
pour la construction effective du tampon et le backend cible.

```verum
let mut buf: [Byte; 128] = [0; 128];   // compacté, contigu selon l'ABI
let ptr = buf.as_ptr();                 // pointe vers buf[0], pas vers un en-tête
```

Pour le tampon compacté ci-dessus, `.as_ptr()` et `.as_mut_ptr()` retournent
l'adresse du premier élément, qu'ils soient appelés sur le tampon ou sur une
sous-tranche. L'arithmétique d'indexation est respectée : le pointeur de
`&buf[1..]` se situe exactement un octet après le pointeur de `&buf[..]`.

## Types fonction {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Les **types** fonction comprennent :

- un marqueur optionnel `async` ou `pure`,
- les types des paramètres (éventuellement nommés pour les signatures dépendantes),
- le type de retour,
- une clause de contexte optionnelle `using [...]`,
- une quantification universelle de rang 2 pour les types de rang supérieur :
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (l'appelant ne choisit _pas_ `R` — la
  fonction doit fonctionner pour tout `R`).

Le résultat de `async fn(A) -> B` est `B` : l'appeler ne construit pas de futur
implicite. Un appelable synchrone peut satisfaire un paramètre appelable
asynchrone ; l'inverse exige que le contrat synchrone soit établi. Aucune des
deux annotations ne promet la pureté. `using [...]` décrit des dépendances de
contexte à l'exécution, distinctement des propriétés computationnelles inférées.
Les frontières d'erreurs typées appartiennent aux déclarations de fonction ;
`throws(E)` n'est pas une syntaxe de type appelable.

## Alias de types {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Les alias sont transparents — le compilateur traite `UserId` et le type `Int`
raffiné sous-jacent comme un même type lors de l'unification.

Un appel statique via un alias de type conserve les types de paramètres et les
propriétés computationnelles de la méthode sélectionnée. Un rappel synchrone
peut appeler la même méthode synchrone quelle que soit l'orthographe. Un
constructeur de charge utile atteint via un alias vérifie également les calculs
dans ses arguments.

Une fabrique générique peut retourner un enregistrement contenant un rappel. Par
exemple, `Rule<Int>.new(even)` peut stocker la fonction nommée `even` dans un
`Rule<Int>`. Une fabrique qui stocke un argument emprunté propage également sa
durée de vie dans l'enregistrement retourné.

La portée du langage inclut les alias de bas niveau `Epoch` (`Int`), `u32`
(`UInt32`) et `RawPtr` (`*mut Int`). Les paramètres de type déclarés, les
déclarations de types locales et les types explicitement montés peuvent masquer
ces noms. Les déclarations d'archives qualifiées conservent leur propriétaire au
lieu de remplacer un alias du langage par un nom court correspondant.

La représentation ABI VBC (Verum Bytecode) d'un pointeur brut est opaque. Sa
disposition seule n'établit ni la possession ni un témoin typé de
copie/destruction. Les métadonnées de champ source ne conservent un type
sémantique que lorsque chaque composant possède une représentation déclarée ;
voir `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` au niveau supérieur vs `=` pour les types associés"}
Les définitions de types au niveau supérieur utilisent toujours `is`, jamais `=`.
La forme `=` est réservée aux **liaisons de types associés à l'intérieur des
blocs `implement` et `protocol`** (par exemple, `type Item = WatchEvent<T>;`
dans `implement Iterator for Watch { … }`). Voir la
[référence de grammaire — Définitions de types](/fr/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
pour les règles complètes.
:::

## Newtypes {#newtypes}

Un newtype est un type nominal distinct au-dessus d'une unique charge utile :

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` n'est PAS assignable à `Fahrenheit` sans conversion.
```

Les newtypes utilisent la représentation à l'exécution de leur charge utile. Les
copies de valeurs et le nettoyage structurel suivent les règles de possession
déclarées pour la charge utile ; une charge utile affine ou linéaire ne devient
pas copiable. Voir
**[copier des valeurs possédées](/fr/docs/language/references#copying-owned-values)**.

La destruction typée rejette actuellement une implémentation explicite de `Drop`
sur un newtype transparent plutôt que de contourner le destructeur déclaré en ne
détruisant silencieusement que la charge utile.

## Type unité {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Un type unité nommé ordinaire a une taille et un pas de zéro et un alignement
d'un octet. Un type unité générique a la même disposition pour chaque argument
de type.

## Types existentiels (opaques) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

L'appelant voit _un certain_ type implémentant `Iterator<Item = Int>` sans que
le type concret ne fuite dans la signature.

## Objets dynamiques (de protocole) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` est un objet de protocole polymorphe à l'exécution non dimensionné, de
sorte que les collections hétérogènes stockent des poignées propriétaires
allouées sur le tas (`Heap<dyn P>`) ou des références empruntées (`&dyn P`)
plutôt que des valeurs non encapsulées. `List<T>` est construit directement à
partir d'un littéral de tableau `[a, b, c]` — aucune macro de collection n'est
nécessaire. Voir **[Protocoles](/fr/docs/language/protocols)** pour savoir quand
préférer une borne générique statique à `dyn`.

## Génériques {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Les bornes s'écrivent avec `:` et se combinent avec `+`. Les bornes négatives
utilisent `!` :

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Voir **[Génériques](/fr/docs/language/generics)** pour la syntaxe complète des
paramètres de type.

## Types de raffinement (aperçu) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Traités dans **[Types de raffinement](/fr/docs/language/refinement-types)**.

## Types dépendants (aperçu) {#dependent-types-preview}

```verum
// Type sigma — vecteur indexé par sa longueur
type SizedVec is n: Int, data: [Int; n];

// Constructeur de type chemin (HoTT cubique) : chemins de `a` à `b` dans `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Traités dans **[Types dépendants](/fr/docs/language/dependent-types)**.

## Clauses where {#where-clauses}

Les raffinements de valeurs peuvent aussi s'écrire après une clause `where`
lorsque la lecture est plus naturelle :

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Types affines {#affine-types}

Les types Verum ordinaires sont sans restriction (copie par valeur). Préfixez
une définition de type par `affine` (au plus une fois : déplacement uniquement,
peut être détruit) ou `linear` (exactement une fois : doit être explicitement
consommé) pour modéliser une ressource exclusive :

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Voir **[Linéarité](/fr/docs/language/linearity)** et
**[Modèle mémoire](/fr/docs/language/memory-model)**.

## Types restreints par capacités {#capability-restricted-types}

Un type restreint par capacités (`T with [...]`) restreint les méthodes qui
peuvent être appelées sur une valeur à la compilation :

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Le vocabulaire de capacités intégré couvre `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` et `Auth`, et tout identifiant peut
définir une capacité personnalisée.

L'atténuation de capacités est **monotoniquement restrictive** :
`Database with [Read, Write]` est un sous-type de `Database with [Read]`, donc
passer un descripteur plus riche là où un ensemble plus restreint est attendu
réussit automatiquement, tandis qu'étendre les capacités est rejeté à la
compilation. Les types restreints par capacités se composent également
directement avec les clauses `using [...]` (par exemple,
`using [Database with [Read], Logger]`).

Voir **[Types à capacités](/fr/docs/language/capability-types)** pour les
règles complètes au niveau des types, et
**[Mécanismes internes de CBGR → Bits de capacité](/fr/docs/architecture/cbgr-internals#capability-bits)**
pour le masque de capacités d'exécution sur 8 bits porté par les références
CBGR (références générationnelles à capacités).
