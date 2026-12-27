---
sidebar_position: 11
title: Références
description: "Documentation Verum : Références."
locale: "fr"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/fr/docs/language/references"
---

# Références {#references}

Verum propose trois niveaux de références ainsi que des pointeurs bruts. La syntaxe de
référence sélectionne une obligation de sûreté ; elle ne sélectionne pas le backend
d'exécution et ne transfère pas la propriété de la valeur référencée.

| Forme | Qui établit la validité ? |
|---|---|
| `&T` / `&mut T` | Les références gérées utilisent la validation CBGR (références générationnelles à capacités) à l'exécution lorsque cela est nécessaire. |
| `&checked T` / `&checked mut T` | Le compilateur doit établir la preuve requise. |
| `&unsafe T` / `&unsafe mut T` | Le programmeur est responsable de la validité. |

Ces formes sont indépendantes des [modes d'exécution](/fr/docs/architecture/runtime-tiers)
interpréteur/natif. Les dispositions ci-dessous décrivent les structures d'exécution CBGR,
et non une ABI de fonctions étrangères stable pour chaque référence abaissée.

## Propriété et emprunt en un coup d'œil {#ownership-and-borrowing-at-a-glance}

| Forme | Propriété | Vérification de sûreté | Usage typique |
|---|---|---|---|
| `T` | Valeur possédée (copie par valeur / déplacement pour `affine`) | À la compilation | Passage de données et valeurs locales par défaut |
| `&T` / `&mut T` | Référence empruntée gérée | Vérification d'en-tête CBGR (~1.2–1.7 ns ; budget `< 15 ns`) | Emprunt par défaut partout |
| `&checked T` / `&checked mut T` | Référence empruntée statique | Preuve d'échappement du compilateur (0 ns) | Boucles critiques prouvées locales |
| `&unsafe T` / `&unsafe mut T` | Référence empruntée non vérifiée | Preuve de sûreté du programmeur (0 ns) | Internes `unsafe` audités et noyaux |
| `Heap<T>` | Allocation sur le tas unique | En-tête CBGR + libération déterministe | Types récursifs, adresses épinglées stables |
| `Shared<T>` | Propriétaire sur le tas à comptage de références atomique | Comptage de références atomique + CBGR | État partagé immuable / à mutabilité interne entre tâches |
| `*const T` / `*mut T` | Pointeur brut ABI C | `unsafe` requis pour déréférencer | Frontières FFI (`extern "C"`) et MMIO |

## Niveau 0 — `&T` (gérée) {#tier-0-t-managed}

Le niveau par défaut. Une référence de 16 octets (`ThinRef<T>`) composée de :

- un pointeur de 8 octets vers l'objet ;
- une étiquette de génération de 4 octets ;
- 4 octets de métadonnées d'époque et de capacité.

Pour les types sans taille statique (tranches, `dyn Protocol`), la référence est un
`FatRef<T>` de 32 octets transportant en plus une longueur ou un pointeur de table virtuelle.

**Chaque déréférencement** effectue une vérification CBGR par rapport à l'en-tête de
l'objet, avec un budget cible de conception de `< 15 ns` (supprimé à `0 ns` lorsque
l'analyse d'échappement promeut la référence vers `&checked T`). Si la génération a
progressé, la vérification interrompt l'exécution avec une erreur
`UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Lorsque le compilateur peut prouver que la référence ne peut pas devenir pendante**,
l'analyse d'échappement peut sélectionner le niveau vérifié pour ses usages et éliminer
la validation à l'exécution. La promotion est une décision à la compilation fondée sur le
flux réel de la référence ; un court exemple isolé ne constitue pas à lui seul une preuve
de promotion.

Un enregistrement passé par valeur peut contenir une référence mutable. Par exemple, si le
champ d'enregistrement `entry.current` a le type `&mut Cell`, une méthode prenant `self`
peut affecter `self.current.value`. Remplacer la référence dans `self.current` exige un
accès mutable à l'enregistrement. Emprunter l'enregistrement via `&Entry` accorde un accès
en lecture le long de ce chemin.

## Niveau 1 — `&checked T` (coût nul) {#tier-1-checked-t-zero-cost}

Un pointeur brut de 8 octets accompagné d'une **preuve à la compilation** que le pointeur
reste vivant pendant toute la durée de son utilisation.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` exprime l'exigence d'une référence prouvée par le compilateur.
Elle est utile aux frontières où les faits de durée de vie et d'aliasing sont
disponibles pour l'analyse. Ce n'est pas une conversion qui rend sûre une mémoire
arbitraire, et elle ne supprime pas les obligations de l'appelant lorsque le pointeur
provient de code non sécurisé.

`&checked T` est généralement utilisé :
- sur les chemins critiques où même une vérification CBGR par déréférencement s'accumule en
  surcoût mesurable (milliards d'itérations par trame) ;
- aux frontières de fonction où l'appelant fournit naturellement une référence de courte durée ;
- dans du code générique numérique / d'itération où l'analyse d'échappement du compilateur
  est robuste.

## Niveau 2 — `&unsafe T` (sous votre preuve) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` possède la même disposition de 8 octets que `&checked T` mais ne nécessite
aucune preuve du compilateur. En créer une, la passer et la stocker est sûr ;
la **déréférencer** exige un bloc `unsafe { ... }`.

On utilise `&unsafe T` lorsque :
- on interface avec du code C ;
- le compilateur ne peut véritablement pas vérifier une propriété dont vous savez qu'elle tient
  (par ex. un pointeur issu d'une région mappée en mémoire) ;
- on écrit des primitives à l'intérieur de `core.mem`.

Dans le code applicatif, `&unsafe T` doit rester rare — généralement confiné
à une seule fonction accompagnée d'un commentaire expliquant l'obligation.

## Les niveaux comme récepteurs de méthodes {#tiers-as-method-receivers}

Le récepteur d'une méthode accepte un niveau exactement comme toute autre référence :

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Niveau 0
    fn read_fast(&checked self) -> Int { self.value } // Niveau 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Niveau 2
}
```

Toutes trois sont des méthodes, appelées de la même façon — `c.read_fast()`. Le niveau
modifie l'obligation de sûreté de référence. La recherche de méthode utilise toujours le
type déclaré du récepteur.
Un récepteur possédant (`%self`) et un récepteur par valeur (`self`) sont également des
méthodes ; seule une fonction sans aucun récepteur est une fonction associée, appelée
sous la forme `Counter.new()`.

## Règles de coercition {#coercion-rules}

```
&checked T   ≤   &T             (élargissement automatique)
&unsafe T    ≤   &checked T     (exige `unsafe`)
&T           ↛   &checked T     (exige une preuve)
&T           ↛   &unsafe T      (exige `unsafe`)
```

## Atteindre à travers un conteneur — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` associe un conteneur à un `Target` et fournit une référence vers cette
cible. L'accès aux champs, l'indexation et la recherche de méthode peuvent suivre cette
relation. L'écriture explicite `(*wrapper).method()` rend le déréférencement
intermédiaire visible dans le code source.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

Dans cette déclaration, `Boxy<Item>` a `Target = Item`. Il ne devient pas
`Item` : le conteneur conserve son propre type ainsi que toutes les méthodes déclarées sur
lui. Les méthodes appartenant au récepteur ont priorité sur la recherche à travers une
chaîne `Deref`. Une opération mutable nécessite également la référence mutable appropriée
et le contrat `DerefMut` ; `Deref` seul n'accorde pas la mutation.

Utilisez `&*guard` pour emprunter la cible d'une implémentation de `Deref`. Si la
liaison est mutable et que son type implémente `DerefMut`, `&mut *guard`
emprunte la même cible de manière exclusive. Les écritures via cette référence restent
visibles à travers la garde après la fin de l'emprunt.

Les bornes génériques de l'appelant déterminent si une implémentation conditionnelle est disponible sur le conteneur. Pour `value: &Maybe<T>` dans une fonction avec `T: Clone`, `value.clone()` retourne `Maybe<T>`. Une valeur présente clone sa charge utile une fois. Une valeur vide retourne `None`.

Une cible de `Deref` est empruntée même lorsque le conteneur lui-même est possédé.
Appeler une méthode qui prend une cible affine ou linéaire par valeur exige donc
une propriété que `Deref` ne fournit pas. Les méthodes prenant `&self`
peuvent inspecter la cible à plusieurs reprises. Cette distinction s'applique également à travers
les alias de référence et les déréférencements imbriqués.

`Heap<T>` et `Shared<T>` déclarent cette relation dans la bibliothèque standard.
Lorsqu'une garde affine implémente `Drop`, une référence obtenue via son implémentation
de `Deref` ou `DerefMut` ne peut être utilisée que tant que la garde est vivante. Cela
s'applique aussi lorsque la garde stocke une référence vers des données qui lui survivent.
Lisez ou mettez à jour la valeur protégée avant que la garde ne sorte de portée.

**Limitation connue :** les récepteurs de conteneur qualifiés,
les résultats de méthodes chaînés et les champs imbriqués à travers `Deref` présentent encore
des lacunes du compilateur dans certaines compilations. En particulier, un accès direct qui
fonctionne dans l'interpréteur ne prouve pas qu'une chaîne générique importée
conserve son type lors de la compilation native. Les corrections en cours de
validation ne constituent pas une garantie générale de compatibilité.

## Identité de type qualifiée {#qualified-type-identity}

Un nom qualifié identifie le module déclarant aussi bien que le type.
Monter le type introduit une orthographe locale pour cette identité :

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Ici `Shared<AtomicBool>` désigne le même argument de type que l'orthographe
qualifiée, car le montage explicite résout `AtomicBool` vers cette déclaration.
`Shared<Int>` est une instanciation différente.
Deux modules distincts déclarant un type portant le même nom court ne rendent pas
ces types interchangeables.

La même règle d'identité s'applique à l'intérieur des références et des arguments génériques
imbriqués. Utilisez des montages explicites ou des noms qualifiés aux frontières des modules
pour rendre claire la déclaration visée ; la qualification n'effectue aucune conversion.
Voir [modules](/fr/docs/language/modules).

**Limitation connue :** les signatures importées et les
paramètres de référence qualifiés à la source ont encore une propagation incomplète de
l'identité de type dans certains chemins du compilateur. Ne raccourcissez pas un nom de type
pour rendre acceptable un type non apparenté, et ne considérez pas un diagnostic de
suggestion de champ comme une preuve que le compilateur a sélectionné la bonne disposition d'enregistrement.

## Durée de vie des ressources {#resource-lifetime}

Lorsqu'un paramètre ou un résultat de fonction exige un `Int`, il peut recevoir un
entier emprunté. Par exemple, une fonction déclarée `fn slot(n: &Int) -> Int`
peut retourner `n`, et l'appelant peut utiliser son résultat comme indice de tableau. Un
enregistrement sans restriction passé ainsi fournit une copie indépendante. Un paramètre
dont le type sélectionné est `&T` conserve la référence et ses permissions d'accès.

Un enregistrement peut contenir une tranche pointant dans un stockage possédé par son appelant.
Pour un champ `data: &[Int]`, `&cursor.data[i]` emprunte un élément de ce stockage.
`&cursor.data[start..end]` emprunte un intervalle avec la même borne de durée de vie.
Un curseur local peut retourner l'une ou l'autre valeur tant que le stockage sous-jacent reste
vivant. Prendre `&cursor.data` emprunte le champ descripteur dans le curseur lui-même.
Une méthode comportant plusieurs retours doit satisfaire la borne de durée de vie sur
chaque branche de retour.

Une méthode peut emprunter un champ d'un élément stocké dans une liste. Par exemple, lorsque `row = &rows[i]`, la méthode `clone` sur `row.0` peut retourner une valeur contenant une référence vers son propre champ. La liste source doit rester vivante tant que la copie détient cette référence.

Une méthode prenant `@noescape &mut self` et `@noescape other: &Holder<T>`
peut retourner une référence déjà stockée dans l'un ou l'autre conteneur. Les deux emprunts
prennent fin au retour de l'appel. L'appelant peut emprunter à nouveau le récepteur tout en
utilisant le résultat, à condition que la valeur référencée reste vivante.

Une trame d'attente peut détenir un travailleur par référence exclusive et passer un champ
temporaire distinct à la méthode du travailleur. Si le travailleur retourne un `&Int` qu'il
détient déjà, l'appelant peut conserver cette référence après que la trame a été consommée.
L'entier d'origine doit rester vivant. Un travailleur qui stockerait une référence vers le
champ temporaire dans son propre état survivrait à la trame qui possède ce champ. Le
compilateur rejette cet appel même lorsque la méthode retourne un entier possédé.
Un appelant générique vérifie l'implémentation sélectionnée du travailleur, y compris lorsqu'il
importe le protocole et la trame depuis une archive compilée.

Une fermeture retournée à l'intérieur d'une variante conserve chaque valeur capturée. Une
méthode de protocole concrète déclarée comme `fn command(&self) -> Job` peut copier un champ `Int`
avec `let n = self.n` et retourner `Job.Run(move || n)`. La commande
peut s'exécuter après la sortie de portée du modèle. Si `n` est un champ de type
`&Int`, la copie du champ conserve la référence d'origine. Son référent doit
rester vivant jusqu'à la dernière utilisation de la commande. Prendre `&self.n` pour un
champ `Int` emprunte le modèle lui-même et empêche la mutation de ce champ
tant que la commande détient l'emprunt. Ces vérifications de durée de vie s'appliquent également lorsque
l'appelant importe l'implémentation depuis une archive compilée.

Une référence emprunte l'accès à une valeur ; le propriétaire de la ressource décide comment
cette valeur est détruite. Passer `&T`, déréférencer un conteneur ou
convertir une adresse n'établit pas un nouveau propriétaire. Les vérifications de validité
de référence ne peuvent donc pas remplacer un comportement `Drop` correct.

La discipline des ressources appartient à la valeur, et non à une référence pointant
vers elle. Faire du filtrage par motif sur une référence vers une valeur affine ou linéaire,
ou la réemprunter, ne consomme pas le propriétaire. Lire une ressource par valeur depuis un
stockage emprunté est rejeté, y compris à travers les champs, les éléments de tuple, l'indexation
et la conversion implicite d'argument. Les niveaux de référence ne suppriment pas cette
exigence de propriété.

**Limitation connue :** la destruction générale d'objets natifs possédés
et la libération des gardes de verrouillage sont incomplètes. Les vérifications de mutex de
l'interpréteur peuvent aussi signaler un verrou libéré alors que sa garde est encore dans la
portée. Un accès emprunté peut fonctionner alors que la durée de vie du propriétaire est incorrecte ;
validez la propriété tout au long de l'utilisation de la garde et de son nettoyage dans chaque backend.

L'utilisation d'un résultat emprunté natif via des accesseurs à initialisation paresseuse peut
également échouer après une initialisation réussie. La chaîne d'accesseurs `root_supervisor()`
est l'un des cas affectés. Vérifier la valeur stockée seule ne
valide pas une référence retournée à travers toute la chaîne d'appels. Voir
[couverture de l'environnement d'exécution](/fr/docs/stdlib/runtime#submodule-status-overview).

## Copie des valeurs possédées {#copying-owned-values}

Un `.clone()` explicite utilise la méthode sélectionnée et son contrat déclaré. Une paire `(A, B)` implémente le protocole `Clone` lorsque ses deux composantes l'implémentent. Cloner une paire appelle l'implémentation de chaque composante et préserve sa position. Le code générique exigeant `T: Clone` vérifie les deux témoins.

Un tableau fixe `[T; N]` implémente `Clone` lorsque `T` l'implémente. Cloner le tableau appelle la méthode d'élément une fois par indice dans l'ordre croissant et place chaque résultat dans un nouveau tableau de même longueur. Un tableau vide n'appelle aucune méthode d'élément et exige tout de même `T: Clone`.

Lorsqu'aucune méthode déclarée ne s'applique, le compilateur peut admettre une copie structurelle
d'une valeur sans restriction dont la disposition complète est connue. Les enregistrements imbriqués,
les tuples, les charges utiles de types sommes et les tableaux fixes copient leurs composants possédés
indépendamment :

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Le résultat est `73` : modifier `copied.item` laisse `original.item` inchangé.
Un champ de référence conserve sa référence et sa durée de vie ; copier l'enregistrement
englobant ne copie pas son référent et ne permet pas à un emprunt local de s'échapper.

Un accesseur peut retourner un enregistrement contenant une copie conservée d'un descripteur partagé.
Par exemple, consommer le jeton retourné par `CancellationTokenSource.token()`
laisse la source disponible pour `cancel()`. Les références stockées dans le descripteur
conservent leurs durées de vie d'origine. Un descripteur transportant une référence vers une valeur locale
doit rester dans la durée de vie de cette valeur.

La copie structurelle exige la permission pour chaque composant possédé. Les ressources affines
et linéaires, les références mutables, les captures d'appelables inconnues et le stockage opaque
sont refusés. Une fonction générique ne peut donc pas supposer que tout
`T` possible prend en charge cette opération. Les méthodes de collections et de descripteurs partagés
conservent leurs propres contrats de propriété déclarés ; la règle structurelle n'est pas un
instantané universel d'un graphe d'objets arbitraire.

Une vérification de propriété qui échoue identifie les preuves nécessaires pour copier une valeur ou
partager une capture de fermeture. Une déclaration VBC manquante nomme le type dont le
bytecode a besoin du descripteur. Un type de champ manquant pointe vers l'enregistrement déclarant
et le champ, même lorsque la valeur externe contient plusieurs enregistrements.
Un diagnostic de propriété affine ou linéaire nomme le composant qui impose cette
contrainte. Empruntez ce composant ou transférez son propriétaire lorsque la duplication
violerait la contrainte.

## Références mutables {#mutable-references}

Chaque niveau dispose d'une variante mutable.

```verum
&mut T            // exclusive, vérifiée par CBGR
&checked mut T    // exclusive, coût nul
&unsafe mut T     // exclusive, sous votre preuve
```

Les règles standard d'aliasing s'appliquent à chaque niveau : tant qu'une référence
mutable existe, aucune autre référence vers la même valeur (de quelque niveau que ce soit)
ne peut coexister.

Une référence exclusive peut voyager à l'intérieur d'un résultat. La référence extraite maintient son propriétaire d'origine emprunté.
Ici le bloc interne libère le premier emprunt avant que le code n'emprunte à nouveau
la même allocation sur le tas. Maintenir les deux références actives provoque une
erreur d'emprunt au second appel.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Un enregistrement peut posséder une liste d'allocations sur le tas. Si son champ est `children: List<Heap<Node<T>>>`, un appel à `bucket.children[0].as_mut()` emprunte le nœud stocké. L'enfant sélectionné reste emprunté tant que le descripteur est vivant. Après la sortie de portée du descripteur, l'appelant peut mettre à jour un champ frère tel que `bucket.keys`. Une référence ajoutée au nœud via le descripteur doit vivre assez longtemps pour que le nœud puisse la conserver.

L’AOT natif de Niveau 1 préserve le stockage des éléments de tuple empruntés lors des appels de méthodes et de fonctions mutables comme partagés. Emprunter un élément d’un tuple stocké dans une liste (`&mut rows[i].1` ou `&rows[i].1`), emprunter un tuple directement sur la pile, renvoyer une référence mutable vers un élément dans une variante telle que `Maybe<&mut T>` et transmettre un emprunt mutable via une méthode en lecture seule `&self` conservent tous l’identité de l’emplacement pour les mises à jour de champs, le remplacement de valeur complète et les lectures partagées atténuées.

## Mutabilité interne {#interior-mutability}

Il est parfois nécessaire d'effectuer une mutation à travers une référence immuable (mise en cache,
initialisation paresseuse). La bibliothèque standard l'expose via :

- `Cell<T>` — mutabilité interne par copie, `!Sync`.
- `RefCell<T>` — emprunts vérifiés à l'exécution, `!Sync`.
- `OnceCell<T>` — écriture unique, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — atomiques sans verrou (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — verrouillé, `Sync`.

Ces types portent l'API de mutation ; leur référence reste `&T` vu de l'extérieur.

## Références dans les structures de données {#references-in-data-structures}

Stocker une référence dans un enregistrement ne prolonge pas la durée de vie du référent.
Le compilateur rejette les échappements connus de stockage local, y compris les références
sélectionnées par `match` et les références transportées dans des données retournées. Les références
gérées reçoivent également des vérifications CBGR lors de leur déréférencement. Utilisez un champ
possédant lorsque la structure de données doit maintenir son contenu en vie :

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Un enregistrement peut emprunter un autre enregistrement qui détient déjà une référence partagée.
Par exemple, si `handle.cell` pointe vers un enregistrement local et que `cell.loan`
détient une référence fournie par l'appelant, la lecture de `handle.cell.loan` copie
cette référence. Elle peut survivre aux deux enregistrements. Si le champ sélectionné détient
une référence vers un entier local, le compilateur rejette le fait de le retourner.

Un champ de type somme peut détenir une référence partagée fournie par l'appelant. Pour `type Slot is Missing | Held(&Int);`, un mutateur peut affecter `self.slot = Slot.Held(input);`. L'appelant peut retourner l'enregistrement tant que le référent d'origine est vivant. Le retourner avec une référence vers une variable locale qui sort de portée provoque une erreur de durée de vie.

Utilisez un type possédant tel que `Shared<T>` lorsque l'enregistrement doit maintenir une
valeur en vie au-delà de la portée qui l'a créée. Une référence empruntée, même
avec un paramètre de durée de vie explicite, ne transfère pas la propriété ni ne
prolonge la durée de vie du référent. La limitation de nettoyage des ressources ci-dessus
s'applique toujours à l'exécution native.

## Emprunt pendant l'itération {#borrowing-during-iteration}

Un emprunt géré créé pour l'itérant d'un `for` prend fin avec la boucle lorsqu'aucune
référence ne s'échappe. La collection peut alors être modifiée :

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Sauvegarder une référence d'élément dans une variable externe ou une structure de données
maintient sa source empruntée après la boucle. Passer la référence à travers une fonction
ne supprime pas cette obligation. Une référence pointant dans un stockage d'itération temporaire
ne peut pas être sauvegardée à un endroit qui survit à ce stockage.

### Emprunts temporaires et durée de vie d'instruction {#temporary-borrows-and-statement-lifetime}

Un emprunt d'une valeur temporaire est valide lorsqu'il est consommé dans la
même instruction (par exemple, passer directement `Text.from("hello").as_bytes()`
ou `&['a', 'e', 'i']` à un appel). Conserver un emprunt au-delà de
l'instruction qui a créé son propriétaire temporaire est rejeté avec `E312` ;
liez d'abord le propriétaire à une variable nommée lorsque l'emprunt doit
s'étendre aux instructions suivantes :

```verum
// Valide : l'emprunt temporaire est consommé dans la même instruction.
let len = Text.from("hello").as_bytes().len();

// Valide : le propriétaire nommé survit à la tranche empruntée.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Prise d'adresse {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // exige une preuve
let u: &unsafe Int  = &unsafe x;    // explicite
```

Les opérateurs de prise d'adresse suivent le niveau du stockage. `&x` sur une variable
locale est toujours pris comme `&T` ; le compilateur peut le promouvoir en `&checked T`
si l'analyse réussit.

## Pointeurs bruts {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Les pointeurs bruts peuvent traverser les frontières FFI et être formés par des conversions
explicites de pointeur. Ils ne portent pas de durée de vie gérée ; les déréférencer est
`unsafe`. Une conversion ne maintient pas l'allocation source en vie.

Utilisez les pointeurs bruts pour :
- l'interopérabilité FFI avec les API C qui prennent `void*` / `T*` ;
- les E/S mappées en mémoire (la variante `*volatile` interdit les réordonnancements du compilateur) ;
- l'implémentation du sous-système mémoire lui-même.

## Bits de capacité sur les références {#capability-bits-on-references}

Le mot `epoch_caps` de chaque `ThinRef` / `FatRef` porte 8
bits de capacité tirés de l'ensemble de capacités CBGR :

| Bit | Nom | Signification |
|-----|-----|---------------|
| 0 | `READ` | lectures autorisées |
| 1 | `WRITE` | écritures autorisées |
| 2 | `EXECUTE` | la cible est appelable |
| 3 | `DELEGATE` | peut être transmise à un autre contexte |
| 4 | `REVOKE` | le détenteur peut révoquer des copies |
| 5 | `BORROWED` | il s'agit d'un emprunt, pas d'un propriétaire |
| 6 | `MUTABLE` | sémantique `&mut` |
| 7 | `NO_ESCAPE` | indice d'optimisation — la référence ne peut pas s'échapper |

Les capacités s'atténuent de façon **monotone** : une référence `Database with [READ]`
a le bit `WRITE` mis à zéro et ne peut jamais le retrouver. L'atténuation
explicite de référence à l'exécution (`r.attenuate(Capability.ReadOnly)` et
`r.attenuate(Capability.ReadWrite)`) encode un masque binaire de capacités CBGR
faisant autorité (`READ` ou `READ | WRITE`) au niveau 0 (interpréteur VBC) comme
au niveau 1 (AOT natif). Atténuer une référence mutable vers
`Capability.ReadOnly` retire la permission d'écriture sur `ThinRef`, `FatRef`,
les emplacements projetés et les emprunts de champs exposés, tandis qu'atténuer
une référence en lecture seule ou déjà atténuée avec `Capability.ReadWrite` ne
lui redonne jamais le droit d'écriture. Les capacités non prises en charge
(comme `WriteOnly` seul ou des capacités métier personnalisées) ainsi que les
masques binaires falsifiés ou inconnus sont rejetés explicitement à la
génération de code, au décodage du bytecode, au dispatch de niveau 0 et à
l'abaissement de niveau 1. Les vérifications de capacité à l'exécution coûtent
un ET logique + un branchement (~1 ns).

## Protocole des pointeurs de danger {#hazard-pointer-protocol}

Entre le moment où un lecteur charge la génération depuis un `ThinRef` et
le moment où il déréférence le pointeur, l'allocateur pourrait libérer la
cible et incrémenter la génération. CBGR prévient cette situation de compétition
via des **pointeurs de danger** (`core/mem/hazard.vr`) et des valeurs `affine`
à portée limitée `ThinRefGuard<T>` renvoyées par `ThinRef<T>.try_deref` et
`deref_thin` :

1. Après avoir rejeté les pointeurs nuls et l'absence de capacité de lecture, le
   lecteur publie l'adresse cible dans un emplacement de danger par fil
   d'exécution avec ordonnancement `SeqCst` avant de lire les métadonnées
   d'allocation.
2. La validation complète de génération et d'époque CBGR s'exécute sur tous les
   niveaux d'exécution y compris AOT (sans contournement limité au test de
   nullité).
3. En cas de succès, `try_deref` / `deref_thin` renvoie une garde `affine` à
   portée limitée `ThinRefGuard<T>` (implémentant `Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release` et `Drop`) qui conserve l'emplacement de danger publié
   pendant toutes les lectures jusqu'à sa destruction, liant statiquement les
   emprunts dérivés à la portée de la garde.
4. `Heap<T>.drop` et `cbgr_dealloc` coordonnent le retrait via
   `core/mem/hazard.vr` : la génération est révoquée immédiatement tandis que la
   destruction de la charge utile et la désallocation physique sont différées si
   un emplacement de danger protège la cible, avec récupération déterministe
   lors de la destruction de la dernière garde protectrice.

## Opcodes VBC par niveau {#vbc-opcodes-per-tier}

Chaque niveau s'abaisse vers une instruction VBC (Verum Bytecode) distincte afin que la décision de niveau
survive tout au long du chemin allant du compilateur à l'exécuteur :

| Opcode | Hex | Niveau | Comportement à l'exécution |
|--------|-----|--------|----------------------------|
| `Ref` | 0x70 | 0 | créer une référence gérée de Niveau 0 (`&src`) |
| `RefMut` | 0x71 | 0 | créer une référence gérée mutable de Niveau 0 (`&mut src`) |
| `Deref` | 0x72 | — | déréférencer avec validation CBGR (objectif `< 15 ns`) |
| `DerefMut` | 0x73 | — | déréférencement mutable avec validation CBGR |
| `ChkRef` | 0x74 | — | garde de validation explicite |
| `RefChecked` | 0x75 | 1 | 0 ns — sûre par preuve du compilateur |
| `RefUnsafe` | 0x76 | 2 | 0 ns — non sécurisée, attestée par l'utilisateur |
| `DropRef` | 0x77 | — | libérer une référence (comptabilité) |

Le backend doit préserver le niveau et l'adresse de la valeur référencée
lors de l'abaissement de ces instructions. Une référence vers un champ doit
toujours adresser ce champ lorsqu'elle est passée à une autre fonction ; son contenu
ne remplace pas son adresse. Voir
**[Internes CBGR → Opcodes VBC par niveau](/fr/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Modèle de promotion par analyse d'échappement {#escape-analysis-promotion-model}

La suite d'analyse d'échappement du compilateur (`verum_cbgr`) classe
chaque référence dans l'un des quatre états d'échappement :

| État | Signification | Décision de niveau |
|------|---------------|--------------------|
| `NoEscape` | la référence reste prouvablement locale | → Niveau 1 (`RefChecked`) |
| `MayEscape` | non concluant | → Niveau 0 (`Ref`) |
| `Escapes` | stockée dans un emplacement du tas, retournée, etc. | → Niveau 0 (`Ref`) |
| `Unknown` | échec de l'analyse | → Niveau 0 (`Ref`, conservateur) |

Seul `NoEscape` est admissible à la promotion. L'analyse par alias SMT
(`smt_alias_verification.rs`) est invoquée lorsque les analyses plus simples
ne sont pas concluantes. Taux typique de promotion sur du code idiomatique : 60–95 %.

## Exemple guidé — les trois niveaux {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Niveau 0 (&T) : la référence `data` peut s'échapper dans Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Niveau 1 (&checked) : le compilateur prouve que `record` ne peut
        // pas s'échapper du corps de la boucle. Aucun surcoût CBGR ici.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Niveau 2 (&unsafe) : pointeur brut dans un tampon mappé en mémoire.
    // Nous savons que le tampon survit à cet appel car l'appelant
    // détient la garde mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Voir aussi {#see-also}

- **[Modèle mémoire](/fr/docs/language/memory-model)** — propriété,
  mutabilité, libérations, internes de l'allocateur.
- **[CBGR](/fr/docs/language/cbgr)** — fonctionnement de la vérification générationnelle.
- **[Internes CBGR](/fr/docs/architecture/cbgr-internals)** — disposition d'en-tête,
  système à 8 bits de capacité, suite d'analyse à la compilation.
- **[Livre de recettes → références](/fr/docs/cookbook/references)** — quand utiliser
  chaque niveau en pratique.
