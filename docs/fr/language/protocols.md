---
sidebar_position: 6
title: Protocoles
description: "Documentation Verum : Protocoles."
locale: "fr"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/fr/docs/language/protocols"
---

# Protocoles {#protocols}

Un **protocole** est le mécanisme d'interface de Verum — un ensemble de signatures
de méthodes et de types associés qu'un type peut implémenter. Les protocoles constituent
le pont entre le polymorphisme statique que vous demandez et la répartition
que le compilateur organise.

## Les formes de répartition en un coup d'œil {#dispatch-forms-at-a-glance}

| Forme | Syntaxe | Répartition | Cas d'usage idéal |
|---|---|---|---|
| **Borne générique statique** | `fn f<T: Display>(x: &T)` | Monomorphisée (0 ns) | Chemins critiques, collections, abstractions sans surcoût |
| **Retour existentiel** | `fn items() -> some I: Iterator<Item = Int>` | Type concret statique masqué derrière un protocole | Renvoyer proprement des adaptateurs d'itérateurs ou de futures complexes |
| **Objet protocole dynamique** | `&dyn Widget`, `Heap<dyn Shape>` | Indirection par table virtuelle | Collections hétérogènes, greffons, extensibilité à l'exécution |
| **Protocole de contexte** | `context type Logger is protocol { ... }` | DI locale à la tâche (`using [Logger]` / `provide`) | Services interchangeables (DB, Clock, Logger, HTTP) à travers les arbres d'appels |

## Définir un protocole {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` déclare le protocole.
- Les signatures de méthodes utilisent `fn name(...) -> ReturnType` sans corps.
- Les **types associés** (`type Item;`) permettent aux implémentations de fournir
  des paramètres au niveau des types.
- `Self` désigne le type qui implémente le protocole ; `Self.Item` désigne son
  type associé.

:::warning{title="protocol P { ... } seul ne fait pas partie de la grammaire"}

La grammaire n'atteint `protocol` que via une définition de type, donc
`type P is protocol { ... };` constitue la surface canonique. Écrire

```verum
public protocol P {           // hors grammaire
    fn f(&self) -> Int;
}
```

reste accepté par l'analyseur syntaxique et peut passer la vérification de
types au sein de son propre fichier, mais les déclarations nues de `protocol`
ne s'exportent pas de manière fiable à travers les importations de modules.

Utilisez toujours la forme `type P is protocol { ... };`.

:::

## Implémenter {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Lorsqu'un récepteur concret possède une méthode inhérente applicable, un appel tel que
`g.reading()` sélectionne cette méthode même si un protocole définit un membre portant
le même nom. L'ordre des deux implémentations n'affecte pas la sélection. Dans une
fonction générique avec `T: Sample`, le vérificateur utilise la signature déclarée par
`Sample` pour vérifier les appels sur `T`.

Une implémentation concrète préserve les types sommes déclarés de ses paramètres et
résultats. Ses méthodes d'instance et associées peuvent échanger des valeurs du même
type somme. Deux déclarations distinctes restent distinctes même lorsqu'elles énumèrent
les mêmes variantes avec les mêmes types de charge utile.

Plusieurs protocoles peuvent hériter de la même méthode pour un récepteur concret.
Lorsqu'ils font référence à une seule déclaration et que le récepteur possède une seule implémentation,
cette implémentation détermine où pointe une référence retournée. Par exemple,
`ListIter<Int>.next()` peut produire une référence dans la liste d'origine. La liste
doit rester vivante tant que son élément est utilisé.

Le nettoyage automatique utilise une implémentation de la déclaration canonique
`core.base.protocols.Drop` ; les montages qualifiés et renommés préservent cette
identité. Un protocole distinct nommé `Drop` ou une méthode inhérente nommée `drop`
n'enregistre pas de nettoyage automatique.

## Héritage de protocoles {#protocol-inheritance}

Les protocoles peuvent en étendre d'autres :

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marqueur : les types sont trivialement copiables. Aucune nouvelle méthode.
};
```

## Méthodes par défaut {#default-methods}

`PartialEq` déclare les méthodes de comparaison. `Eq` ajoute le contrat de réflexivité.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Méthodes par défaut — surchargeables dans les implémentations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Une méthode dotée d'un corps fournit une implémentation par défaut que les implémentations peuvent
surcharger. Une méthode sans corps est requise. Implémentez `eq` dans `PartialEq` et
`cmp` dans `Ord`. Une implémentation de `Eq` doit également satisfaire `PartialEq`, et
une implémentation de `Ord` doit satisfaire `Eq`. Chaque obligation parente est
vérifiée avec les arguments de type et les liaisons associées déclarés.

Dans une méthode par défaut, `Self.number()` appelle la méthode sans récepteur `number`
fournie par le type qui implémente le protocole. Le protocole peut déclarer cette méthode
lui-même ou l'hériter d'un parent. L'appel vérifie les arguments de type appliqués du
parent ainsi que tous les contextes `using` requis. Si deux parents déclarent des méthodes
indépendantes portant le même nom, l'appel est ambigu.

Par exemple, une clé entière peut fournir sa comparaison puis déclarer l'égalité réflexive.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` utilise le corps de comparaison par défaut. Placer `eq` à l'intérieur de
l'implémentation marqueur produit un diagnostic d'implémentation `PartialEq` manquante.

## Spécialisation {#specialisation}

Une implémentation générique peut disposer d'une surcharge plus spécifique :

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // générique
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // chemin rapide par memcpy
        /* ... */
    }
}
```

Le compilateur exécute une phase de cohérence à chaque compilation, régie par
`[protocols].coherence` dans `Verum.toml` (`strict` par défaut, avec `lenient`
et `unchecked` disponibles). Elle vérifie trois règles :

- **Chevauchement** — deux implémentations ne peuvent pas s'appliquer à la même
  paire `(protocole, type)` sans `@specialize`. En mode `strict` par défaut,
  les implémentations qui se chevauchent sont rejetées avec `error<E405>` (et
  rétrogradées en avertissements en mode `lenient`).
- **Adhésion explicite** — une spécialisation qui chevauche doit porter `@specialize`.
- **Règle de l'orphelin** — une implémentation doit résider là où soit le
  protocole, soit le type est défini (actuellement signalée par un
  avertissement `[coherence]` ; voir
  [Cohérence (règle de l'orphelin)](#coherence-orphan-rule)).

Ce qu'elle ne vérifie **pas**, c'est l'équivalence de contrat. Rien ne vérifie
que le corps spécialisé satisfait les mêmes contrats que le corps générique :
une surcharge `@specialize` qui se comporte différemment de l'implémentation
générique est acceptée — il vous appartient de garantir que les deux restent
interchangeables.

## Projections de types associés — `Self.Item` {#associated-type-projections-self-item}

Un type associé appartient au protocole qui le déclare. Dans cet exemple,
`Samples` déclare `Item`. Son enfant `Readable` utilise ce même type comme
résultat de `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

La clause `where` d'une méthode utilise le type associé issu de son protocole déclarant. Si `Supplier` et `Sibling` définissent tous deux `Item` pour un même type concret, une méthode de `Supplier` comportant `where Self.Item: Enabled` vérifie le type sélectionné par `Supplier`. La même règle s'applique lorsque le protocole provient d'un module importé.

Lorsqu'une implémentation déclare `S: Source` et `P: fn(&S.Item) -> Bool`, la borne `Source` détermine l'argument de `P`. Pour un type ayant `Source.Item = Int` et `Alternate.Item = Bool`, le prédicat reçoit `&Int`. Une égalité de type associé peut fournir le type concret de `S` avant que le compilateur ne vérifie le prédicat.

Une méthode peut déstructurer un élément dont la forme est fixée par une égalité de type associé. Avec `where Self.Piece = (Int, Int)`, une méthode qui lit un `Self.Piece` peut le dépaqueter via `let (left, right) = self.read();`. Avec `where Self.Piece = Choice<Int>`, elle peut faire du filtrage sur `Choice.Value(value)` et `Choice.Empty`. La visibilité des champs suit le type somme déclaré.

Une méthode par défaut peut passer son élément à une fonction générique bornée. Pour une fonction déclarée comme `fn identity<T: Mark>(value: T) -> T`, `identity(value)` et `identity<Self.Item>(value)` utilisent tous deux la borne `Self.Item: Mark` de la méthode.

Une méthode de protocole peut utiliser un type associé comme argument d'un enregistrement
contraint. Par exemple, le `Pool` de base de données déclare `type Conn: Connection`.
Cette borne permet à sa méthode `acquire` de retourner `PoolHandle<Self.Conn>` dans
un `Result`, puisque `PoolHandle<C>` exige `C: Connection`.
[Protocole de pool de base de données](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Pour `Sample<T>`, l'implémentation de `Samples` fixe `Item = T` dès que
`T: Sensor`. La même borne sur l'implémentation de `Readable` établit que sa méthode
`read` retourne le type requis. Supprimer cette borne laisse l'implémentation parente
non prouvée.

Une implémentation doit préserver chaque signature de méthode applicable, y compris
les signatures héritées, après substitution de ses arguments de protocole et de ses types
associés. Choisir `Item = Bool` ne peut pas satisfaire une méthode retournant `Self.Item`
par une méthode retournant `Int`. La possession du récepteur et le mode asynchrone doivent
également concorder. Les noms génériques locaux aux méthodes peuvent différer, mais une
implémentation ne peut pas exiger des bornes plus fortes que ce que les appelants du
protocole doivent fournir. Cela vérifie la conformité de type ; les lois comportementales
nécessitent encore leurs propres preuves.

Pour les raffinements entiers, la conformité des méthodes exige le même type de base et une
implication vérifiée dans les deux sens. Répéter `Int{>=0}` dans des déclarations distinctes
préserve le domaine ; le remplacer par `Int{>0}` ne le préserve pas.
Les prédicats en dehors du fragment de preuve pris en charge nécessitent une identité commune
établie, telle que le même alias déclaré ; la seule correspondance textuelle est insuffisante.
Voir [vérifications automatiques d'implication](/fr/docs/language/refinement-types#automatic-implication-checks)
pour les prédicats pris en charge et les cas de refus.

Une borne sur un type associé fournit ses méthodes aux appelants génériques. Si
`Source` déclare `type Failure: Render;` et `issue(&self) -> Self.Failure`,
un appelant contraint par `S: Source` peut appeler `sample.issue().status()` lorsque
`Render` déclare `status`. L'implémentation sélectionnée appartient au type d'échec
réel. Une borne héritée `Source<Int>` préserve également l'argument `Int` de
`Render<Int>`. Si deux bornes déclarent la même méthode, l'appel non qualifié est ambigu.
### Génériques locaux aux méthodes sous projection {#method-local-generics-under-projection}

Une méthode de protocole peut introduire ses propres génériques, qui
se composent avec les types associés du protocole dans la même
signature :

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` provient de l'implémentation de l'itérateur. Chaque appel choisit
`U`. La vérification de signature préserve les deux portées. L'abaissement VBC
rejette encore un appel tel que `self.iter.rfold(init, f)` dans le `Rev.fold`
de la bibliothèque standard, où le récepteur est connu via une borne de protocole
et où la méthode sélectionnée possède ses propres paramètres de type.

### Corps des méthodes par défaut {#default-method-bodies}

Les corps des méthodes par défaut sont vérifiés par rapport à la surface de
projection qu'ils déclarent, et non par rapport au raffinement ultérieur de l'implémenteur.
Un corps par défaut qui retourne `Maybe<Self.Item>` est vérifié en types
une seule fois au moment de la déclaration du protocole et réinstancié pour chaque
implémentation ; le corps ne peut pas dépendre d'un choix spécifique d'`Item`
fait par un implémenteur.

## Types associés génériques (GAT) {#generic-associated-types-gats}

Un type associé peut prendre des paramètres de type ou de valeur. Les GAT sont
activés par défaut (`[protocols].generic_associated_types = true` dans
`Verum.toml`, nécessitant `associated_types = true`) ; les projets qui
désactivent cet indicateur rejettent les déclarations de types associés
génériques. Le protocole suivant associe chaque type d'entrée à un type de
sortie.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

L'implémentation doit lier le type associé avec le **même
nombre** de paramètres que ceux déclarés par le protocole. Lier
`type Out = Int` face à un `type Out<T>` déclaré est une erreur de conformité
(`E405`), signalée au niveau de la liaison.

Les valeurs par défaut des types associés peuvent inclure des raffinements : `type Size = Int{it > 0};`
place le prédicat sur le type par défaut. Les bornes suivant `:` nomment des protocoles ;
un raffinement scalaire n'est pas une borne de protocole. Une déclaration associée peut
placer sa clause `where` avant ou après la valeur par défaut, mais pas aux deux endroits.

### Bornes sur les familles associées {#bounds-on-associated-families}

Pour les familles paramétrées par des types ordinaires, le vérificateur source contrôle
les bornes de protocole et les égalités de types associés pour chaque argument admis.
Une déclaration telle que `type Rows<R>: Stream<Item = R>;` promet que la famille
sélectionnée implémente `Stream` et que son `Item` est exactement `R`.
Une implémentation ne peut pas satisfaire cette promesse avec un flux de `Text` pour
un `R` arbitraire, ni avec une implémentation conditionnelle nécessitant une hypothèse
`R: Row` non déclarée. Déclarez cette exigence sur la famille du protocole lorsqu'elle
fait partie de l'API. Une implémentation ne peut pas renforcer cette exigence
même lorsque la famille n'a aucune borne sur son résultat.

Les paramètres du propriétaire, les paramètres de la famille et les paramètres de la méthode ont des
portées distinctes. Les bornes héritées et les valeurs par défaut des types associés sont vérifiées
à l'aide de leurs portées déclarantes. Une éventuelle implémentation spécialisée doit préserver
les égalités de types associés promises par la famille. Des preuves manquantes, conflictuelles ou
non prises en charge produisent un diagnostic de conformité.

**Frontière d'implémentation :** Les familles ayant des paramètres de type ordinaires conservent
des portées distinctes pour le récepteur et les paramètres locaux tout au long de la vérification source et
des archives VBC (Verum Bytecode). L'application substitue les propres paramètres locaux de l'implémentation,
y compris les paramètres renommés ou masqués, sans remplacer les types fixes dans le résultat. Les
paramètres de récepteur réordonnés conservent leur identité. Chaque application vérifie son nombre
d'arguments et son domaine déclaré ; les conditions d'implémentation, y compris les contrats d'appelables,
doivent également être satisfaites. Les familles héritées conservent les arguments réels de leur protocole déclarant.

Les métadonnées d'archive conservent l'en-tête de l'implémentation ainsi que les paramètres locaux
et l'expression résultat de la famille. La publication et l'importation élaborent cette
signature dans son module déclarant et vérifient la propriété du protocole et du récepteur,
le domaine déclaré et les bornes de résultat. Les preuves de déclaration manquantes ou incohérentes
sont rejetées. Ces vérifications valident les signatures et les applications de types ;
la correspondance de l'implémentation à l'exécution nécessite une vérification distincte.

Un paramètre de valeur tel que `type Cell<N: meta Int{>= 0}>;` indexe le
résultat par un entier non négatif particulier. Si une implémentation définit
`Cell<M>` comme `Indexed<M>`, alors `Owner.Cell<3>` a pour type `Indexed<3>`.
Un appelant demandant `Indexed<4>` reçoit une incompatibilité de type. La même règle
s'applique aux indices symboliques et aux paramètres booléens déclarés avec
`meta Bool`. Une implémentation doit accepter chaque valeur du domaine déclaré par le
protocole. Le compilateur vérifie ces règles lors de la publication d'une bibliothèque
et lors de la résolution d'une application depuis son archive.

Les paramètres de famille d'ordre supérieur et de durée de vie restent non pris en charge.
Les applications de famille explicitement qualifiées par un protocole et les raffinements de
résultat associé sans preuve vérifiée sont rejetés. Les références aux familles héritées
via `Self` à l'intérieur de la propre déclaration d'un protocole ne sont pas entièrement
prises en charge.

### Les durées de vie ne paramètrent pas un GAT {#lifetimes-do-not-parameterise-a-gat}

L'analyseur syntaxique accepte `type Item<'a>`, mais la vérification source rejette ce
paramètre de famille associée avec `E405`. Ce n'est pas une liste de paramètres vide
et cela ne fournit pas une quantification de durée de vie à la manière de Rust. Utilisez un paramètre
de type pour une famille dont le résultat varie avec un type.

## Répartition statique vs dynamique {#static-vs-dynamic-dispatch}

Avec un récepteur concret, un appel générique préserve le type de ce récepteur. Un objet `dyn` permet aux appelants de choisir entre différents types de récepteurs à l'exécution. Les égalités de types associés maintiennent la visibilité de la signature de méthode à travers cette frontière.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` vérifie l'appel en utilisant la borne sur `R`. Dans `read_dynamic`, l'appelant sait que `read()` retourne un `Int` et l'objet sélectionne la méthode d'implémentation. Une implémentation avec `Item = Bool` ne peut être passée à aucune des deux fonctions.

Lorsqu'une méthode retourne `Self.Item`, liez `Item` explicitement sur l'objet. Cela s'applique également lorsque le résultat contient la projection à l'intérieur d'un tuple ou d'un autre type. Une valeur par défaut de type associé fournit un choix aux implémenteurs, qui peuvent le surcharger. Une méthode qui retourne le type récepteur `Self` lui-même nécessite un récepteur concret.

Une référence d'objet conserve ses preuves de protocole déclarées lors des appels génériques.
Un récepteur de type `&dyn Reading<Item = Int>` peut également être passé à `read_static`.
Les preuves incluent le protocole définissant, ses égalités associées exactes
et les bornes héritées avec leurs arguments déclarés. Le compilateur préserve
ces exigences lors du chargement d'une bibliothèque compilée.

Les arguments positionnels de protocole dans une annotation d'objet, tels que
`dyn Policy<Int>`, produisent actuellement `E405`. Les égalités nommées de types associés,
telles que `dyn Reading<Item = Int>`, décrivent le contrat de type associé pris en charge.

L'abaissement VBC préserve l'application complète du protocole lors de la résolution d'un
récepteur via une implémentation `Deref` déclarée ou un alias. Le `Self` caché de l'objet
reste dans la portée de cet objet ; il ne peut pas devenir un paramètre générique de l'appelant.
La limitation du frontend ci-dessus s'applique toujours. L'ouverture existentielle générale
et les résultats de types associés arbitraires exigent leurs propres témoins de déclaration pris en charge.

Les charges utiles dynamiques possédées nécessitent un descripteur de ressource concret à l'exécution.
L'interpréteur refuse un témoin de déclaration manquant ou non résolu avec
`generic ownership requires a resolved declaration witness`. Les bornes de protocole
décrivent les opérations disponibles ; elles n'établissent ni une disposition d'allocation
ni un plan de destruction. Un conteneur englobant doit conserver son propre contrat de
ressource déclaré. Les appels de méthode sur objet emprunté, y compris les méthodes retournant
un type associé lié, s'exécutent via VBC et conservent leur contrat après sérialisation.

Un `Heap<dyn P>` possédant conserve le type concret utilisé par `Heap.new`.
Lorsque le propriétaire sort de portée, l'interpréteur et le code natif exécutent le
destructeur pour cette valeur concrète, y compris ses champs possédés. Passer le tas
à une autre fonction transfère le même propriétaire.

### Références dynamiques mutables {#mutable-dynamic-references}

Une référence dynamique mutable directe prend en charge les méthodes déclarées avec `&mut self`.
L'implémentation sélectionnée opère sur le stockage du récepteur concret.
Une méthode telle que `fn measure(&mut self, q: &Quota) -> Int64` peut mettre à jour
le récepteur et lire `q.amount` depuis l'enregistrement fourni à chaque appel.
Une référence d'objet mutable peut également être transmise à un paramètre générique `&mut T`
dont la borne déclare les méthodes invoquées.

Les références mutables vers des conteneurs nominaux conservent leurs arguments de type exacts.
Pour un enregistrement `type Carrier<T> is { value: T };`, un `&mut Carrier<Counter>`
ne peut pas devenir un `&mut Carrier<dyn Reading<Item = Int>>`. Une telle référence
permettrait de remplacer le `Counter` stocké par une autre implémentation.
Les alias, les conversions explicites et les conversions de valeurs de fonction préservent cette règle.
Elle s'applique aux niveaux de référence géré, vérifié et non sécurisé.

La copie de valeur entière à travers une référence effacée présente encore une limitation non résolue
de vérification du stockage. Une fonction générique qui affecte `*destination = *source`
peut accepter des récepteurs effacés indépendamment dont les types concrets diffèrent.
Les vérifications de répartition de méthode et l'invariance des conteneurs n'établissent pas la correction de
cette opération. Conservez le type concret pointé lorsque vous copiez ou remplacez une valeur
entière à travers une référence.

## Bornes négatives {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Se lit : « `T` doit être `Send` mais ne doit _pas_ être `Sync`. » Utile pour
les API à propriétaire unique par fil d'exécution.

## Protocoles de contexte {#context-protocols}

Un protocole peut être déclaré comme un contexte :

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Les protocoles de contexte peuvent à la fois être **requis** par des fonctions (`using
[Logger]`) et **implémentés** par des types qui servent de backends de journalisation.
Voir **[Système de contextes](/fr/docs/language/context-system)**.

## Cohérence (règle de l'orphelin) {#coherence-orphan-rule}

Une implémentation `implement P for T` n'est cohérente que si :
- Le cog fournissant l'implémentation définit le protocole `P`, ou
- Le cog fournissant l'implémentation définit le type `T`.

Deux cogs fournissant chacun un `implement P for T` rendent les appels en aval
ambigus, ce que la règle vise justement à prévenir.

Les implémentations qui se chevauchent d'un même protocole pour un même type
concret sans `@specialize` sont rejetées avec `error<E405>` en mode `strict`
par défaut. Une implémentation orpheline sans chevauchement émet actuellement
un avertissement `[coherence]` nommant les cogs impliqués et suggérant une
enveloppe newtype :

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Écrivez le code comme si la règle de l'orphelin était strictement appliquée —
l'enveloppe newtype constitue la forme portable.

## Protocoles marqueurs {#marker-protocols}

Protocoles sans méthode qui communiquent un fait au vérificateur de types.
Tirés de `core/base/protocols.vr` :

```verum
type Send  is protocol {};                  // sûr à déplacer entre fils d'exécution
type Sync  is protocol {};                  // sûr à partager entre fils d'exécution
type Copy  is protocol extends Clone {};    // sémantique de copie triviale
type Sized is protocol {};                  // taille connue statiquement
type Unpin is protocol {};                  // peut être déplacé tout en étant épinglé
```

Le compilateur dérive automatiquement ces protocoles là où il peut les prouver ; vous
pouvez vous y soustraire avec `!Send`, `!Sync`, etc.
