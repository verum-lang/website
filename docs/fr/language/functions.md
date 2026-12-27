---
sidebar_position: 8
title: Fonctions
description: "Documentation Verum : Fonctions."
locale: "fr"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/fr/docs/language/functions"
---

# Fonctions {#functions}

## Démarrage rapide {#quick-start}

Combinez une fonction `pure fn`, un paramètre de fonction d’ordre supérieur
(`fn(Int) -> Int`) et la mise à jour d’un paramètre `&mut` dans un même exemple
exécutable :

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomie {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

De l’extérieur vers l’intérieur :

- `public` — visibilité ; `pub` est également accepté.
- `async` — autorise les opérations asynchrones ; l’appel s’exécute de manière gloutonne et renvoie son résultat déclaré.
- `fn` — déclaration de fonction.
- `callback: async fn(&mut Int) -> Int` — un paramètre appelable doté d’un contrat asynchrone explicite.
- `counter: &mut Int` — un paramètre par référence mutable.
- `-> Int` — le type du résultat, sans enveloppe de future implicite.
- `{ ... }` — le corps ; son expression finale fournit le résultat.

Les paramètres génériques, les exigences de contexte `using [...]`, les frontières d’erreur typées et les préconditions ou postconditions sont des composants de signature distincts. Les contextes fournissent des dépendances d’exécution ; les propriétés computationnelles décrivent les opérations inférées du corps. Une annotation d’appelable n’établit pas la pureté.
Voir [injection de contexte](./context-system.md),
[gestion des erreurs](./error-handling.md) et
[asynchrone et concurrence](./async-concurrency.md).

## Modificateurs de fonction {#function-modifiers}

La visibilité précède les modificateurs de fonction (`visibility` et
`function_modifiers` sont des productions distinctes dans `verum.ebnf`). Les
formes de visibilité sont `public` (ou le raccourci `pub`), `public(cog)`,
`public(super)`, `public(in path)`, `internal` (actuellement restreint au
module de définition), `protected` et `private` (par défaut en cas
d’omission).

L’ordre compte pour `function_modifiers` :

| Modificateur | Signification | Implique |
|--------------|---------------|----------|
| `pure` | demande une vérification des propriétés computationnelles inférées | aucune expansion de clause de contexte ; voir les limitations ci-dessous |
| `meta` / `meta(N)` | exécutable à la compilation au niveau N | `pure` ; ne peut utiliser `using` qu’avec des méta-contextes |
| `async` | s’exécute de manière gloutonne et renvoie le résultat déclaré | utilisez `spawn` pour une tâche distincte ; les futures explicites ont leur propre contrat d’attente active (polling) |
| `cofix` | point fixe coinductif (corécursif) | doit satisfaire une vérification de productivité |
| `unsafe` | peut effectuer des opérations non vérifiées | les appelants exigent un bloc `unsafe { ... }` |

Les modificateurs et les exigences de contexte expriment des contrats différents. En particulier, `async` ne demande pas la pureté, et `using [...]` déclare des dépendances d’exécution plutôt qu’un ensemble de propriétés computationnelles.

### Modèle d’ordre de signature {#signature-order-template}

Chaque signature de fonction Verum suit un ordre de clauses canonique (`grammar/verum.ebnf`) :

```verum
@verify(formal)                                 // 1. attributs
public                                          // 2. visibilité (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modificateurs (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. contextes DI d’exécution
    where T: Display                            // 6. bornes génériques
    requires items.len() > 0                    // 7. préconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### Pureté et propriétés computationnelles {#purity-and-computational-properties}

`pure fn` vérifie les exigences computationnelles de son corps et des appelables qu’il invoque. Sa règle de propriétés exclut `IO`, `Async`, `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI` et `Spawns`. Elle autorise `Fallible`, `Divergent` et `Allocates` : la pureté n’établit ni la terminaison ni l’absence d’échec. Les variantes de propriétés spécifiques aux ressources ne sont pas toutes couvertes par cette règle d’exclusion ; voir l’[implémentation des exigences de propriétés](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Une fonction pure peut mettre à jour un champ d’un enregistrement qu’elle possède. Affecter le même champ via une référence mutable modifie l’enregistrement de l’appelant et contribue à `Mutates`. L’accès implicite aux champs via `DerefMut` suit la même règle. Lire le champ préserve la borne de pureté.

Les expressions d’arguments par défaut et les clauses `requires`/`ensures` contribuent également à la borne de fonction vérifiée. Les opérations inconnues dans ces expressions restent inconnues à travers les enveloppes de transfert.

Une fonction récursive peut satisfaire une exigence de rappel synchrone lorsque le compilateur peut suivre chaque appel atteignable et exclure toute suspension. Cela s’applique aussi aux fonctions mutuellement récursives dans différents modules. Un appel asynchrone ou non résolu atteignable laisse la borne ouverte. Une fonction récursive synchrone peut néanmoins s’exécuter indéfiniment.

Les exigences d’appel proviennent du type de l’appelable sélectionné. Une empreinte de corps connue ou une restriction déclarée peut établir la propriété requise ; une information manquante ne peut pas établir la pureté. En particulier, ni `fn(A) -> B` ni `async fn(A) -> B` seuls ne promettent un rappel pur.

Un paramètre de type `pure fn(A) -> B` requiert un rappel synchrone dont les opérations satisfont la borne de pureté. La même borne s’applique à un rappel quantifié localement tel que `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Appeler une fonction pure empruntée vérifie son invocation. En prendre la propriété requiert également de comptabiliser le nettoyage de ses captures. Dans un index de type, un rappel pur sans contexte appliqué à des entrées stables conserve l’identité du rappel et l’ordre de ses arguments. Par exemple, étant donné `p: C.at(f(x))`, renvoyer `p` en tant que `C.at(g(x))` requiert la preuve que les valeurs d’index concordent.

Une fermeture ou une fonction nommée peut satisfaire un paramètre de rappel synchrone lorsque ses méthodes sources concrètes appellent d’autres opérations synchrones. Lorsque le corps itère sur une valeur possédée, le vérificateur suit les méthodes `into_iter` et `next` sélectionnées et vérifie le nettoyage du curseur et de ses éléments. Une fonction ou une fermeture libère les paramètres par valeur qu’elle possède encore lorsqu’elle se termine. Renvoyer un paramètre entier transfère la propriété à l’appelant. Un rappel peut passer les seuls champs de deux enregistrements affines à une fonction synchrone. Par exemple, dans `sink(left.take(), right.take())`, chaque `take` consomme son enregistrement et renvoie son champ. Si un enregistrement a son propre destructeur ou si un retour anticipé le laisse non consommé, son nettoyage compte toujours dans la borne du rappel.
Un constructeur d’enregistrement qui stocke une copie d’un rappel maintient ses captures en vie dans l’enregistrement renvoyé. Un enregistrement d’entrée doté de son propre `Drop` peut encore exécuter ce destructeur lorsque la copie originale quitte sa portée. Une opération inconnue dans l’un quelconque de ces chemins laisse la borne du rappel ouverte.
Par exemple, un rappel peut analyser un `Text` avec `parse_int()`, transformer la valeur de succès avec `Result.map` et transformer l’erreur avec `Result.map_err`. Les deux transformations doivent satisfaire leurs types de rappel synchrones déclarés. Passer une transformation asynchrone échoue à l’appel qui l’exige.

La même règle s’applique à `@intrinsic(...)` : vérifier ses opérandes n’établit pas les propriétés computationnelles de l’opération. Sans contrat d’opération connu, le vérificateur conserve une empreinte sans restriction et refuse de l’utiliser comme preuve de pureté. Les opérations abaissées en constantes obtiennent leur contrat pur du registre VBC canonique ; cela n’accorde pas la pureté aux opérations d’exécution ni à leurs arguments. L’addition, la soustraction, la multiplication et la division signée scalaires vérifiées ont une borne de construction de valeur : elles peuvent allouer leur résultat `Maybe` et échouer à allouer, mais n’appellent pas de code utilisateur et n’accèdent pas à un état externe. Le dépassement arithmétique est représenté par `Maybe.None`.
Cette borne s’applique également aux constructeurs de données sélectionnés, indépendamment des exigences de leurs arguments. Les instructions exclues par les prédicats `@cfg` de la cible de compilation ne contribuent aucune propriété.

Une déclaration intrinsèque sans corps n’hérite que de la borne établie par son abaissement VBC sélectionné, y compris via des alias importés. Une annotation intrinsèque sur un corps source ne remplace pas la vérification de ce corps. Une borne synchrone exclut la suspension ; elle n’établit pas la pureté et ne supprime pas les exigences des expressions d’arguments. Les opérations non classifiées restent sans restriction.

La longueur en octets de `Text` et les vues d’octets, la longueur de tranche, et les vues de pointeurs de tranches/tableaux intégrées ont une borne de construction de valeur. Elles lisent l’entrée fournie et peuvent allouer ou échouer ; leurs calculs d’opérandes conservent leurs propres exigences.

Une enveloppe qui ne manipule que des références peut préserver la borne d’un intrinsèque avant que son corps complet ne soit vérifié lorsqu’elle transmet directement les paramètres déclarés à cette opération sélectionnée. Les paramètres génériques doivent appartenir à la déclaration, les types d’arguments doivent concorder exactement, et toute conversion scalaire doit passer la vérification de transtypage ordinaire. Un travail exécutable supplémentaire, des entrées cachées ou une conversion non prouvée n’héritent pas de cette preuve.

Une fois qu’un corps de méthode est vérifié, sa borne inférée reste attachée à cette méthode pour les appels directs et l’utilisation en tant que valeur de fonction. Une autre méthode portant le même nom ne peut pas fournir cette preuve.

Lorsqu’un champ d’enregistrement et une méthode d’instance portent le même nom, une expression de membre lit le champ. Sinon, une méthode sélectionnée telle que `counter.read` conserve le type de récepteur concret lorsqu’elle devient un appelable. Ses paramètres ordinaires, son résultat et sa borne asynchrone s’appliquent toujours. Par exemple, une méthode `async fn read(&self, n: Int) -> Int` peut être stockée en tant que `async fn(Int) -> Int`. Un consommateur exigeant `fn(Int) -> Int` la rejette.
Une signature `pure fn` importée fournit une borne synchrone même lorsque son corps d’implémentation est indisponible.

Les informations de propriétés inférées peuvent être indisponibles pour les appels anticipés et les déclarations importées. Un appel sans preuve suffisante peut donc être rejeté à l’intérieur d’une fonction pure même lorsque son implémentation est pure. Il n’y a aucune garantie générale d’inférence de propriétés indépendante de l’ordre de déclaration ni de transport complet des propriétés à travers des bibliothèques compilées.

Les exigences de contexte sont distinctes. `using [C]` déclare une dépendance d’exécution et est interdit dans une fonction pure. `using [!C]` n’est pas une annotation de pureté, et l’exclusion de l’utilisation de contexte dans le corps n’est pas entièrement appliquée. Les propriétés computationnelles telles que `IO` ne sont pas des déclarations de contexte implicitement disponibles. Voir
[injection de contexte](./context-system.md) pour les vérifications de contexte prises en charge.

## Paramètres {#parameters}

Des motifs de paramètres, pas seulement des noms :

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Le paramètre récepteur utilise les formes dédiées :

```verum
fn method(&self) { ... }               // emprunt immuable
fn mutate(&mut self) { ... }           // emprunt mutable
fn consume(self) { ... }               // par valeur
fn read_checked(&checked self) { ... } // emprunt prouvé sûr
```


Sur une fonction synchrone sûre, `@noescape` sur un paramètre nommé `&T` ou `&mut T` limite l’emprunt à l’appel. L’implémentation peut lire le référent et peut le modifier via une référence mutable. Renvoyer l’emprunt, le stocker dans un objet survivant ou le capturer dans une fermeture renvoyée est une erreur de durée de vie. Une référence déjà stockée à l’intérieur du référent conserve sa propre durée de vie lorsqu’elle est copiée.

Une fermeture `move` peut posséder un enregistrement et le passer à une fonction délimitée à chaque appel. Si cette fonction copie une référence partagée depuis l’enregistrement dans son résultat, le résultat emprunte le référent original. Une référence au propre champ de la capture reste dans les limites de l’appel.

La même annotation sur `&self` ou `&mut self` limite l’emprunt du récepteur à l’appel. Une méthode peut renvoyer une référence précédemment stockée dans le récepteur lorsque son référent vit assez longtemps. Emprunter le stockage propre du récepteur et renvoyer cet emprunt est une erreur de durée de vie.
Une méthode telle que `pair.exchange(first, last)` peut renvoyer les deux valeurs précédentes et stocker deux nouvelles références. Chaque nouveau référent doit rester en vie tant que l’appelant utilise la référence stockée correspondante.

Une implémentation de protocole hérite de cette exigence à la position du récepteur ou de l’argument, y compris lorsque l’implémentation utilise un nom de paramètre différent. Les appelants peuvent passer un tampon local soit via une borne de protocole générique, soit via un récepteur de protocole dynamique.

### Valeurs de paramètres par défaut {#default-parameter-values}

Les paramètres finaux peuvent déclarer des expressions de valeur par défaut évaluées chaque fois qu’un appel omet ces arguments :

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // s’évalue à 42 avec le `seed` du module déclarant
}
```

L’évaluation des arguments par défaut applique quatre contrats à la compilation :

- **Isolation de la portée lexicale.** Une expression par défaut omise s’évalue dans la portée lexicale de son module déclarant (résolvant les constantes, utilitaires, types et la portée du récepteur de ce module). Elle ne capture jamais les variables locales de l’appelant, les liaisons du module appelant, les indications de type de retour de l’appelant ni les liaisons génériques de l’appelant.
- **Rejet des cycles et de la profondeur excessive.** Les chaînes cycliques directes et mutuelles d’arguments par défaut sont rejetées à la compilation, et l’élaboration imbriquée d’arguments par défaut est bornée à une profondeur d’imbrication maximale de 8.
- **Porteurs scalaires déclarés.** Les valeurs par défaut littérales sérialisées sont validées par rapport au porteur scalaire sémantique déclaré du paramètre plutôt qu’à un emplacement ABI de pointeur effacé ou à une indication textuelle de type. Les alias d’entiers de largeur de pointeur (`USize`, `UIntSize`, `usize`, `ISize`, `IntSize`, `isize`, ainsi que les alias de type transparents qui les recouvrent) conservent leur signe et leur domaine complet sur 64 bits (`0..=18446744073709551615` pour `USize` ; `-9223372036854775808..=9223372036854775807` pour `ISize`). Les suffixes de littéraux entiers doivent correspondre au porteur déclaré ; les littéraux hors plage, les suffixes incompatibles et les valeurs par défaut littérales scalaires sur des pointeurs bruts ou des références non sûres (`*const T`, `*mut T`, `&unsafe T`) sont rejetés.
- **Valeurs par défaut importées depuis une archive.** Les valeurs par défaut littérales scalaires sont sérialisées dans les métadonnées de module et rejouées à travers les frontières d’archives compilées avec vérification complète du porteur. Les expressions par défaut non littérales dépendent de leur portée lexicale de définition et sont rejetées avec un diagnostic explicite lorsqu’elles sont omises dans un appel à une fonction importée d’une archive, plutôt que d’échouer silencieusement ou de signaler une erreur d’arité incorrecte.

### Noms dans les types de fonctions {#names-in-function-types}

Une entrée nommée dans un type de fonction peut apparaître dans des types d’entrée ultérieurs et dans le résultat. Chaque appel substitue ses arguments dans l’ordre où ils ont été passés. Ici, le résultat est indexé par les deux valeurs fournies à `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Une déclaration `pure fn` sans contexte peut fournir un index. Par exemple, `difference(left, right)` et `difference(right, left)` sélectionnent des indices distincts. Un alias d’importation préserve l’identité de la fonction originale.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Un type de fonction imbriqué peut utiliser une entrée externe. Une entrée interne portant le même nom la masque. Un nom introduit à l’intérieur d’un raffinement tel que `Int where |x| true` est local à son prédicat.

## Retour {#return}

La dernière expression du corps est la valeur de retour. `return expr;` est un opérateur de flux de contrôle pour le retour anticipé.

Une annotation de retour omise peut être inférée à partir du corps de la fonction. Utilisez un type de retour explicite à une frontière publique ; une fonction qui ne renvoie aucune valeur a le type `()`.

Une fonction générique peut renvoyer le résultat d’une méthode empruntée sur un paramètre qu’elle possède. Dans cet exemple, le curseur est consommé lorsque `take_first` se termine. L’implémentation `next` sélectionnée détermine si son élément peut survivre au curseur.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Un curseur qui produit un entier peut le renvoyer par valeur. Un curseur qui copie une référence partagée depuis un champ peut renvoyer cette référence aussi longtemps que sa cible originale vit. Renvoyer une référence à un entier stocké à l’intérieur du curseur produit `E312` car le stockage du curseur se termine au retour. La même vérification s’applique à travers une fonction de transfert et à travers une déclaration importée.

Un travailleur peut conserver une référence vers des données appartenant à l’appelant entre deux attentes actives (polls) en attente. Par exemple, une enveloppe peut appeler `self.work.read(&mut self.clock)` et renvoyer le travailleur à l’appelant. Si le `read` sélectionné stocke une référence à l’horloge de l’enveloppe dans le travailleur renvoyé, l’appel produit `E312` car l’horloge est détruite avec l’enveloppe. La même vérification s’applique lorsque l’appelant importe l’implémentation depuis une archive.

La même règle s’applique lorsqu’une fonction extrait un travailleur d’un emplacement mutable `Maybe<F>`. Elle peut remettre le travailleur sur `Pending` et lire un résultat depuis des données appartenant à l’appelant lors du poll suivant. Stocker une référence au contexte temporaire du poll dans le travailleur produit `E312` même lorsque la fonction ne renvoie qu’un Booléen.

Une méthode statique peut renvoyer le même type de résultat. Par exemple, une implémentation de `Source<T>` peut déclarer `origin<I: Feed<Item = T>>(input: I) -> T`. Si la méthode `read` sélectionnée copie une référence existante depuis `input`, `Source<&Int>.origin(input)` renvoie une référence vers l’entier original. Cet entier doit survivre au résultat. La même exigence s’applique lorsque `origin` transmet `input` à une fonction auxiliaire générique qui appelle `read`.

Un tuple peut transporter le résultat de la méthode aux côtés de son entrée originale. Ici, `pair(73)` renvoie `(73, 73)`. Pour un enregistrement doté d’un champ de référence partagée, le `clone` sélectionné peut copier la référence existante du champ lorsque sa cible survit à la paire renvoyée.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Un résultat déclaré `List<T>` prend en charge la copie de tableaux numériques compacts directement produits dans une nouvelle liste extensible, sous réserve des
[limitations de retour de tableau](./types.md#returning-an-array-as-a-list).
Cela s’applique à la frontière de retour propre de la fonction ou de la fermeture.

La propagation d’erreurs avec `?` utilise la frontière de retour de la fonction ou fermeture la plus proche, à moins qu’un `try` dans ce même appelable ne gère l’échec. Les types attendus pour les champs d’enregistrement, les arguments et les variables locales annotées ne remplacent pas le type de retour de l’appelable. Voir
[propagation des erreurs](/fr/docs/language/error-handling).

## Fonctions génératrices {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Un générateur déclare le type qu’il PRODUIT (`yield`), pas le type qu’il renvoie.**
`fn* fibonacci() -> Int` est une fonction dont les appelants reçoivent un
`Iterator<Item = Int>` ; le `-> Int` décrit un `yield`. Écrire
`-> Iterator<Int>` signifie que le générateur produit des itérateurs entiers.

- `fn*` — générateur synchrone ; déclarez `-> T`, les appelants obtiennent `Iterator<Item = T>`.
- `async fn*` — générateur asynchrone ; déclarez `-> T`, les appelants obtiennent
  `AsyncIterator<Item = T>`, qui est un `Stream<T>`.

`grammar/verum.ebnf` énonce la règle à la production `yield`
(`fn* range(n: Int) -> Int`), et la bibliothèque standard l’écrit de la même
façon : `core/shell/command.vr` déclare
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, produisant un
résultat à la fois.

## Invariants de boucle et décroissances {#loop-invariants-and-decreases}

Les boucles à l’intérieur de fonctions vérifiées prennent deux clauses :

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — doit tenir à l’entrée et après chaque itération.
- `decreases` — une mesure bien fondée qui décroît strictement à chaque
  itération. Prouve la terminaison.

## Contrats {#contracts}

### `requires` — préconditions {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Plusieurs préconditions peuvent être séparées par des virgules dans une même
clause `requires` ou conjointes en répétant le mot-clé `requires` sur des lignes
distinctes.

### `ensures` — postconditions {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Plusieurs postconditions peuvent être soit séparées par des virgules dans une
même clause `ensures`, soit conjointes en répétant le mot-clé `ensures` ;
`where ensures <expr>` est également accepté pour les postconditions
(`where requires` n’est pas analysé). `result` désigne la valeur de retour.
Voir **[vérification → contrats](/fr/docs/verification/contracts)** pour la
grammaire complète des clauses.

### `old(expr)` dans les postconditions {#old-expr-in-postconditions}

`old(expr)` capture la valeur de `expr` à l’entrée de la fonction — utile pour
les contrats « delta » :

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — contrats de boucle {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // vrai à chaque itération
        decreases hi - lo                             // strictement décroissant → terminaison
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

L’`invariant` doit impliquer la postcondition lorsqu’il est conjoint avec la
négation de la condition de boucle. L’expression `decreases` doit être une
valeur bien fondée, positive ou nulle, qui décroît strictement à chaque
itération — elle prouve que la boucle termine.

### Comment les contrats sont déchargés {#how-contracts-are-discharged}

1. Les clauses `requires` / `ensures` génèrent des obligations SMT en
   **Phase 3a** (contrats) et **Phase 4** (analyse sémantique).
2. `invariant + decreases` génèrent des obligations locales aux boucles en
   Phase 4.
3. Chaque obligation est distribuée à un adaptateur de solveur unique ou au
   portefeuille selon la stratégie `@verify(...)` de la fonction.
4. Les résultats sont mis en cache indexés par empreinte SMT-LIB et réutilisés
   lors des compilations incrémentales.

Voir **[vérification → contrats](/fr/docs/verification/contracts)** pour la
sémantique complète et **[livre de recettes → ajouter la vérification](/fr/docs/cookbook/adding-verification)**
pour une présentation guidée.

## Gestion des erreurs {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propage un `Result.Err` ou un `Maybe.None` à travers la conversion de
  retour de l’appelable ou son gestionnaire `try` local.
- `throw E` construit et propage une erreur. En dehors d’un bloc
  `try ... recover`, utiliser `throw` dans une fonction sans clause
  `throws(...)` correspondante émet un avertissement du compilateur (déclarez
  `throws(...)` dans la signature ou gérez l’erreur dans `try ... recover`).

## Fermetures {#closures}

Une valeur ordinaire `fn(T) -> U` peut représenter une fonction nommée ou une
fermeture dotée d’un environnement partagé. Une fermeture utilise
`|parametres| expression` ; écrivez `|| expression` lorsqu’il n’y a aucun
paramètre.

Un contrat d’appelable fournit les types des paramètres de fermeture omis.
Lorsque vous annotez un paramètre, il doit accepter toute entrée que l’appelant
peut passer. Par exemple, une fermeture prenant `Bool` ne peut pas satisfaire un
paramètre `fn(Int) -> Int`. La même règle s’applique à `fn<A>(A) -> A` pour tout
choix de `A`.

Un transtypage vers un type de fonction requiert un appelable ayant une
signature compatible. Un entier ou un pointeur brut ne peut pas fournir un
rappel, même à l’intérieur de `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Cette fonction renvoie `7`. La création d’une fermeture vérifie le type de
déclaration d’origine de chaque valeur capturée. Les captures possédées doivent
avoir un usage sans restriction : une ressource affine ou linéaire ne peut pas
entrer dans un appelable partagé ordinaire. Une preuve de type manquante est un
refus, et non une permission de copier. Les types de paramètres et de résultat
d’une fonction ne décrivent pas la propriété de son environnement.

Dans l’interpréteur, une capture immuable possède une copie effectuée selon les
règles ordinaires de copie de valeur du type capturé. Copier l’appelable
résultant conserve ce même environnement. Ses valeurs capturées sont détruites
lorsque le dernier propriétaire de l’appelable est libéré. Lier un appelable lu
depuis un champ d’enregistrement conserve également un propriétaire ; mettre fin
à cette liaison n’invalide pas l’appelable de l’enregistrement.

Une fonction générique peut renvoyer une fermeture qui appelle une fonction
fournie. Lorsque cette fonction renvoie une copie d’une référence partagée
capturée, la référence renvoyée pointe toujours vers la valeur d’origine. Dans
cet exemple, `later(4)` renvoie une référence à `value`, et
`probe_reference()` lit `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

La valeur d’origine doit vivre jusqu’à la dernière utilisation de la référence.
Si la fonction fournie emprunte un champ de son propre récepteur capturé, ce
récepteur doit également rester en vie tant que le résultat est utilisé.

Les rappels purs portent les mêmes exigences de stockage lorsqu’une fermeture
renvoyée les appelle. La borne d’entrée `A: Copy` permet à chaque invocation de
passer son argument au premier rappel et de libérer l’argument d’origine de
manière synchrone.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

En doublant puis en ajoutant trois, la composition transforme 20 en 43.
Inverser les rappels transforme 20 en 46 et 11 en 28. Si un rappel générique
peut renvoyer une référence dans son propre stockage capturé, l’appelant doit
établir que la référence reste valide. Importer la composition depuis un module
compilé préserve cette vérification.

Une méthode d’instance peut également être enregistrée comme appelable.
Évaluer `let read = make_counter().read` évalue `make_counter()` une seule fois
et garde le récepteur résultant disponible pour chaque appel. Le temporaire
d’origine et la copie de l’appelable suivent chacun les règles de destruction
ordinaires. Pour enregistrer une méthode qui prend `&mut self` sur un
enregistrement, liez-la via une référence mutable vivante, telle que
`let loan = &mut counter; let update = loan.update;`. Les appels via `update`
modifient alors `counter`. Un enregistrement mutable qui nécessiterait une
cellule de capture possédante reçoit un diagnostic lorsque cette cellule n’a
pas de cycle de vie typé.

Les captures mutables utilisent des cellules partagées. La vérification
s’applique au contenu de la cellule, de sorte qu’encapsuler une ressource ne
contourne pas sa restriction de propriété :

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Cette fonction renvoie `9` : les deux appels accèdent à la même cellule.
Partager un appelable ne promet ni un état indépendant ni la sûreté des fils
d’exécution. Les références explicites conservent leur type de référence et
restent soumises aux règles d’emprunt et de durée de vie ; cette vérification
de propriété ne prouve pas ces règles à elle seule. Les cellules de capture
mutables ne portent pas le cycle de vie typé nécessaire pour les
arguments appelables possédés ou les propriétaires appelables capturés. Ces
frontières refusent le porteur non pris en charge ; l’invocation locale basée
sur des cellules reste disponible dans l’interpréteur.

Les fermetures génériques conservent les arguments de type exacts de leur
créateur, indépendamment des valeurs capturées. Ces arguments restent
disponibles après le retour du créateur, y compris lorsque la fermeture crée
une autre fermeture :

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Cette fonction renvoie `7`. Des instanciations différentes conservent des
arguments de type distincts. L’invocation, les rappels synchrones et la
récupération après panique utilisent les propres preuves de la fermeture. La
spécialisation native suit la création de la fermeture et spécialise les corps
imbriqués, supprimant les arguments de type dynamiques. L’exécution native
requiert que le producteur exact de l’appelable reste disponible
pour l’abaisseur. Les environnements immuables formés et copiés localement ont
des cycles de vie typés ; les valeurs appelables traversant des paramètres, des
valeurs de retour, un stockage d’agrégat ou des jonctions de flux de contrôle
sont refusées lorsque leur contrat de producteur ne peut pas
être établi. Ni une signature correspondante ni un pointeur ayant la forme
attendue n’accorde cette autorité manquante. La récupération complète de toutes
les valeurs de fonctions nommées et de tous les environnements mutables sort
du contrat d’abaissement natif.

Les arguments manquants, les types associés non résolus et les emplacements
génériques hérités ambigus sont refusés. Une valeur de fonction générique
nommée nécessite une signature d’appelable attendue complète pour déterminer
ses arguments de type. Le bytecode hérité comportant des valeurs capturées mais
aucun type de capture déclaré doit être recompilé.

Une fermeture possède sa propre frontière de retour et de récupération. Son `?`
utilise son propre type de retour, qu’il soit écrit explicitement ou inféré de
sa signature d’appelable. Un `try` externe entourant l’expression de fermeture
ne devient pas le gestionnaire de la fermeture. Voir
[appelables imbriqués et récupération](/fr/docs/language/error-handling#nested-callables-and-recovery).

## Déclarations anticipées {#forward-declarations}

Dans les blocs `extern` et les corps de protocoles, `fn` se termine par `;` au
lieu d’un corps :

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
