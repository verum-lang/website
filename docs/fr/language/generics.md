---
sidebar_position: 7
title: Génériques
description: Paramètres de type, bornes, HKT, types existentiels, annotations de sorte, polymorphisme de contexte, polymorphisme d’univers.
locale: "fr"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/fr/docs/language/generics"
---

# Génériques {#generics}

Les génériques en Verum paramètrent des éléments par **types**, **valeurs à
la compilation**, **sortes (kinds)**, **contextes** et (rarement) **niveaux
d’univers**. Cette page passe en revue chaque forme.

## Démarrage rapide {#quick-start}

Paramétrez un enregistrement (`BoxPair<A, B>`) et une fonction contrainte
(`max_of<T: Ord>`) résolus par monomorphisation sans surcoût :

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Les sortes de paramètres en un coup d’œil {#parameter-kinds-at-a-glance}

| Sorte de paramètre | Syntaxe | Résolution | Coût à l’exécution |
|---|---|---|---|
| **Type** | `<T: Ord>` | Monomorphisé à la compilation | 0 ns |
| **Valeur méta / constante** | `<N: meta USize>` | Constante à la compilation | 0 ns |
| **Ordre supérieur (HKT)** | `<F<_>: Functor>` | Constructeur de type à la compilation | 0 ns |
| **Polymorphisme de contexte** | `<using C>` | Ensemble DI hérité / propagé | 0–30 ns |
| **Fonction polymorphe de rang 2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Quantifié à l’intérieur du type fonction | Répartition au site d’appel |
| **Niveau d’univers** | `<universe u>` | Stratification à la compilation (preuves) | 0 ns (effacé) |

## Paramètres de type {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Par convention :

- `T`, `U`, `V` — types d’éléments généraux.
- `K`, `V` — clé / valeur de table associative.
- `A`, `B`, `C` — composition curryfiée (foncteurs, transducteurs).
- `E` — type d’erreur.
- `F<_>`, `G<_>` — constructeurs de types (HKT).
- `I` — itérateur ; `S` — flux (stream).

Le compilateur n’impose pas ces conventions ; la bibliothèque standard les
suit.

## Arguments de type explicites {#explicit-type-arguments}

Placez les arguments de type explicites directement après le nom de la
fonction. Un appel peut également les inférer à partir du récepteur, des
arguments de valeur ou du type de résultat attendu.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Dans le premier appel, `<Int>` fixe le type de l’opérande. Dans le second, le
suffixe `_i16` détermine `Int16` à travers la négation. Les deux valeurs
occupent respectivement huit et deux octets, donc `widths()` renvoie `10`.
Fournissez un argument de type explicite lorsque les contraintes disponibles
laissent un paramètre indéterminé.

## Bornes {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Sémantique :

- `T: Bound1 + Bound2` — intersection (les deux doivent être satisfaites).
- `T: !Bound` — borne **négative**. Le type ne doit **pas** implémenter
  `Bound`.
- `T: Protocol<A, B>` — borne paramétrée.
- `T: Protocol<Item = U>` — borne avec une liaison de type associé.
- `F: fn(Float) -> Float` requiert un appelable qui accepte un `Float` et
  renvoie un `Float`. Une routine de dérivation numérique peut utiliser cette
  borne pour appeler son argument en deux points voisins. Le compilateur
  vérifie le nombre d’arguments, les types des paramètres et le type du
  résultat au site d’appel. Une fonction nommée et une fermeture qui capture
  une valeur locale peuvent toutes deux satisfaire la même signature.
  L’appelant invoque l’une ou l’autre comme `f(x)`.

Une borne d’appelable est directionnelle : une fonction synchrone peut
satisfaire une autorisation d’appel asynchrone, tandis qu’une fonction
asynchrone ne peut pas satisfaire une exigence strictement synchrone. Les
paramètres d’appelables imbriqués sont vérifiés de manière contravariante et
les résultats d’appelables de manière covariante ; les autres composants
conservent l’identité de type exacte et les exigences de contexte. En
revanche, `where F = fn(A) -> B` est une équation de type exacte, et non une
autorisation d’appelable. Le vérificateur du source comme les déclarations
conservées en archive préservent cette distinction.

Un protocole peut placer une borne d’appelable sur l’un de ses propres
paramètres de type. Par exemple, `Family<A, R: fn(A, A) -> Bool>` accepte
`fn(Int, Int) -> Bool` pour `R` lorsque `A` vaut `Int`. Les implémentations et
les types de protocoles dynamiques vérifient la même borne d’appelable. Un
second paramètre de type `Bool`, un résultat `Int` ou un appelable asynchrone
échoue à cet exemple. Une implémentation générique peut fournir sa propre
borne d’appelable correspondante.

### Bornes sur types associés {#associated-type-bounds}

Contraignez le type associé d’un protocole :

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implémentations conditionnelles {#conditional-implementations}

Les implémentations peuvent elles-mêmes être génériques sur des bornes :

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implémente `Display` **uniquement lorsque** `T` l’implémente.

### Distribution par instanciation {#per-instantiation-dispatch}

Lorsqu’un bloc `implement` inhérent fixe un ou plusieurs paramètres de type à
un type concret, les méthodes qui y sont définies ne sont accessibles **que**
sur les instanciations correspondantes. C’est ainsi que `core.sys.mmio` modélise les
types étiquetés par accès tels que `MmioRegister<T, MODE>` (et `VerifiedRegister<T, MODE>`) :

```verum
// `read` n’existe que lorsque MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` n’existe que lorsque MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly possède `read`
    status.write(0x0001);        // ✗ E400 au contrôle de types — ReadOnly n’a pas `write`
}
```

La mise en correspondance utilise le type complet du récepteur de
l’implémentation sélectionnée :

- Les paramètres d’implémentation sont inférés à partir du récepteur et doivent
  satisfaire leurs bornes déclarées. Les occurrences répétées d’un même
  paramètre doivent concorder.
- Les arguments concrets et imbriqués conservent leur identité de déclaration,
  leurs permissions de référence et leurs bornes d’appelables. Les alias se
  résolvent vers leurs cibles déclarées.
- Les arguments de valeur conservent leur sorte scalaire et leur domaine
  déclaré. Les prédicats de raffinement doivent décrire les mêmes valeurs
  autorisées dans les deux sens.
- Les variables d’inférence ordinaires au site d’appel peuvent être inférées.
  Un paramètre quantifié universellement de l’appelant conserve son identité
  et ne peut pas être spécialisé par une implémentation candidate.

Les paramètres de méthode sont inférés à partir de cet appel de méthode
indépendamment des paramètres du récepteur de l’implémentation.

## Clauses where {#where-clauses}

Lorsque les bornes deviennent complexes, déplacez-les vers `where` :

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // borne sur type associé
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Quatre formes de clauses s’empilent sur une fonction — deux sous `where`
(bornes / méta) et deux clauses de contrat (mots-clés nus, plus
`where ensures` pour les postconditions) :

- `where T: Bound` — contraintes génériques (après le mot-clé `where`).
- `where meta <expr>` — prédicats à la compilation sur les génériques.
- `requires <expr>` — clause de précondition. Nue, sur sa propre ligne de
  signature ; plusieurs prédicats peuvent être séparés par des virgules
  (`requires a, b`) ou écrits en répétant le mot-clé `requires`.
- `ensures <expr>` — clause de postcondition. Nue (`ensures p, q` ou clauses
  `ensures` répétées), ou écrite avec `where ensures <expr>` (éléments
  `ensures` séparés par des virgules).

`where requires` ne **s’analyse pas** — écrivez toujours les préconditions
avec le mot-clé nu `requires`.

Voir [langage/fonctions](/fr/docs/language/functions#contracts) et
[vérification → contrats](/fr/docs/verification/contracts) pour la grammaire
complète.

## Paramètres méta {#meta-parameters}

Un **paramètre méta** est une valeur connue à la compilation qui participe à
l’identité du type. Écrivez `N: meta Int` pour déclarer un paramètre de valeur
de porteur `Int`. Les paramètres de type et les paramètres de valeur occupent
leurs propres positions déclarées ; une valeur ne peut pas remplacer un
argument de type, ni un type remplacer un argument de valeur.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Chaque appel instancie le propre paramètre de la fonction. Dans
`inferred_call`, `Cell<7>` détermine `N` ; dans `forward`, le résultat
conserve le `M` de l’appelant. `Cell<1>` et `Cell<2>` sont des types
différents. Deux paramètres déclarés indépendamment ne deviennent pas égaux
simplement parce que tous deux ont le porteur `Int` ou portent le même nom.

Un tableau fixe peut porter un paramètre de valeur dans sa longueur. Étant
donné un paramètre `bytes: &mut [Byte; N]`, un appelant avec un tableau de
12 octets peut fournir `<12>` explicitement ou laisser l’argument déterminer
`N`. Fournir `<16>` pour ce tableau produit une discordance de longueur.

### Domaines de valeurs {#value-domains}

Un raffinement restreint les valeurs qui peuvent être fournies :

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identité et domaine sont des obligations distinctes :

- Une constante doit satisfaire le raffinement déclaré. `Extent<-1>` est
  rejeté.
- Le domaine déclaré d’un argument symbolique doit impliquer le domaine requis.
  Ici `M > 0` et `M >= 7` établissent chacun `M >= 0`. Un `M: meta Int` non
  contraint ne peut pas être utilisé comme argument de `Extent<M>`.
- Les arguments de fonction explicites et inférés doivent satisfaire le même
  domaine. L’inférence ne dispense pas d’un raffinement. Les alias préservent
  ces obligations.

Un méta-domaine en ligne peut nommer son paramètre explicitement. Dans
`N: meta USize {N > 0}`, `N`, `it` et `self` désignent cette même valeur. La
liaison reste attachée à sa déclaration à travers les importations, les appels
de fonction et les portées d’implémentation ; l’appelant peut utiliser un nom
de paramètre différent. Un raffinement hérité d’un alias de type conserve la
propre liaison de l’alias. Un lieur de raffinement explicite ne lie que son
nom déclaré.

La vérification symbolique de domaine prend en charge les combinaisons
booléennes de comparaisons entre paramètres entiers primitifs et littéraux
entiers exactement représentés dans la plage de leur porteur. Les prédicats
inconnus et les expressions non prises en charge sont refusés ; un texte de
prédicat identique ne constitue pas en soi une preuve.

### Génériques const {#const-generics}

La graphie historique `const N: Int` déclare également un paramètre de valeur.
Préférez `N: meta Int` dans le nouveau code ; `const` est conservé pour les
déclarations existantes.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Expressions constantes en positions génériques {#const-expressions-in-generic-positions}

L’arithmétique close telle que `2 + 3` est évaluée avant de vérifier un
argument de valeur. Passer un paramètre existant préserve l’identité de ce
paramètre. L’arithmétique d’index symbolique générale n’est pas représentée :
`Extent<N + 1>` et `Extent<N - 1>` sont rejetés, y compris lorsque leur
résultat satisferait le domaine requis. Ils ne peuvent pas être traités
silencieusement comme `Extent<N>`.

Les familles de types associés prennent également en charge les paramètres de
valeur (`meta Int`, `meta Bool`, domaines de valeurs raffinés et télescopes
mixtes type/valeur) avec une identité de porteur appartenant à la déclaration
et une vérification de domaine ; voir
**[Protocoles → Types associés génériques](/fr/docs/language/protocols#generic-associated-types-gats)**.

### Frontières d’exécution et de bibliothèque {#runtime-and-library-boundaries}

VBC préserve les paramètres de valeur appartenant à la déclaration à travers
les signatures de fonctions, les appels et la sérialisation du bytecode. Les
arguments explicites, l’inférence à partir d’arguments nominaux et le transfert
depuis une autre fonction générique utilisent les mêmes emplacements de
témoins. Les paramètres locaux d’une méthode restent distincts des paramètres
de son récepteur, y compris lorsqu’ils portent le même nom.

VBC stocke un argument de valeur entier dans un emplacement signé de 64 bits.
La déclaration fournit le type entier. Une dimension `USize` inférée conserve
donc sa plage non signée lorsqu’une méthode la transfère. Une valeur doit
tenir à la fois dans son type déclaré et dans l’emplacement. Par exemple,
`UInt8` peut transporter 255, tandis que les valeurs `UInt64` supérieures à
9,223,372,036,854,775,807 dépassent l’emplacement.

Le vérificateur du source rejette actuellement un argument explicite tel que
`7_u8` dans un appel libre avec `N: meta UInt8`. L’inférence à partir d’un
récepteur nominal fonctionne pour les dimensions de matrices `USize`
positives.

Les métadonnées de bibliothèque doivent conserver les paramètres de valeur et
les domaines de la déclaration. Des types effacés à l’exécution ne peuvent pas
établir ces garanties. Recompilez les bibliothèques dont les métadonnées sont
dépourvues des déclarations sources plutôt que de vous fier aux noms de
paramètres inférés ou à un type de remplacement non contraint.

## Types de sorte supérieure (HKT) {#higher-kinded-types-hkt}

Les constructeurs de types — des types qui prennent des types — sont de
première classe :

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` est un constructeur de type de sorte `Type -> Type`.
`F<A>` l’applique.

### Annotations de sorte explicites {#explicit-kind-annotations}

Deux syntaxes équivalentes :

```verum
// Forme à marqueur de substitution :
type Functor<F<_>> is protocol { ... };

// Forme à annotation de sorte :
type Functor<F: Type -> Type> is protocol { ... };
```

Sortes supérieures :

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Types existentiels {#existential-types}

Masquez le type concret derrière des bornes de protocole :

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

L’appelant voit « *un certain* itérateur de `Int` » — il peut itérer, mais il
ne connaît pas le type concret. Trois concepts liés mais distincts :

- `some I: P` (en position de retour) — l’existentiel lui-même : cette
  fonction masque un type concret derrière la borne `P`, choisi par la
  fonction, opaque pour l’appelant.
- Une borne générique simple, `<T: P>` (en position de paramètre) — l’appelant
  choisit le type concret ; la fonction est monomorphisée par type, comme
  dans [Distribution statique vs dynamique](/fr/docs/language/protocols#static-vs-dynamic-dispatch).
  Les paramètres explicites `<T: P>` constituent le style idiomatique, tandis
  que la grammaire accepte aussi les types de protocole statiques écrits
  `implement P` (ou l’alias contextuel `impl P`).
- `dyn T` — polymorphisme à l’exécution via vtable ; moins efficace mais les
  collections hétérogènes fonctionnent.

Alias de types existentiels :

```verum
type Plugin is some P: PluginInterface;
```

Voir [langage/types](/fr/docs/language/types#existential-opaque-types).

## Fonctions au niveau des types {#type-level-functions}

Calculez des types à partir de types à la compilation :

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Le côté droit est une expression de type utilisant les paramètres ; il n’y a
aucun corps de fonction à exécuter — le compilateur substitue à
l’instanciation.

## Paramètres de contexte {#context-parameters}

Une fonction peut abstraire *quel* contexte elle utilise :

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Les appelants spécialisent :
forward<Kafka>(msg);
forward<Redis>(msg);
```

Le polymorphisme de contexte vous permet d’écrire des combinateurs d’ordre
supérieur qui **propagent** les contextes du rappel vers l’appelant :

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // l’appelant doit aussi fournir C
{
    items.iter().map(f).collect()
}
```

## Polymorphisme de rang 2 {#rank-2-polymorphism}

Un champ de type `fn<R>(...)` contient une fonction qui fonctionne pour tout
`R`. Chaque appel fournit son propre type d’accumulateur. Le champ peut
conserver les mêmes valeurs capturées d’un appel à l’autre.

Une fonction synchrone de rang 2 peut être passée par valeur à un paramètre
qui accepte un `async fn<R>` avec les mêmes types d’arguments, le même
résultat et les mêmes exigences de contexte. Un paramètre déclaré avec
`fn<R>` requiert une fonction synchrone.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Les deux appels consomment des éléments entiers. Le premier réducteur les
additionne dans un accumulateur entier. Le second met à jour un Booléen
lorsqu’un élément vaut sept. Affecter à `step` une fonction spécialisée aux
accumulateurs entiers échoue car le champ accepte aussi d’autres types
d’accumulateurs.

Le nom `R` est dans la portée à l’intérieur du type de fonction du champ. Lors
de la construction du champ, le paramètre de fermeture `sink` reçoit son type
à partir de cette déclaration.

Dans les signatures de théorèmes dépendants vérifiées sous
`verum-source-pi-id/1`, un type de fonction de rang 2 peut aussi quantifier
uniquement sur des méta-paramètres avec une liste vide de paramètres de valeur
— tel que `fn<i: meta X>() -> E(w(r(i)), w(i))` — sans nécessiter d’argument
factice à l’exécution. L’application explicite d’un terme (`law(j)`) instancie
le méta-paramètre lié et s’élabore vers le même produit dépendant que
`forall i: X. ...` lors du rejeu natif de preuves ; voir
[Profil de vérification pour systèmes de connaissances](/fr/docs/verification/knowledge-systems#exact-verum-source-profile).

## Paramètres de durée de vie / région {#lifetime-region-parameters}

La grammaire accepte une durée de vie partout où un paramètre de type peut
apparaître, donc ceci est syntaxiquement valide :

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Cela ne contraint rien.** Les annotations de durée de vie sont analysées et
ignorées : `&'static Text` et `&Text` se vérifient de manière identique, et une
signature dont les annotations se contredisent est acceptée exactement comme
une signature dont les annotations concordent. La sûreté des références en
Verum provient du CBGR (références générationnelles à capacités) et de l’analyse
d’échappement, qui lisent le code — et non des annotations.

Ne les écrivez qu’à titre documentaire, si tant est que vous le fassiez, et
jamais comme une affirmation à laquelle le compilateur vous tiendra. C’est
dans l’*inférence* de régions que réside la garantie ; voir
[Références](/fr/docs/language/references).

## Polymorphisme d’univers {#universe-polymorphism}

Les univers distinguent les types des univers qui les contiennent. Les
paramètres de niveau explicites nécessitent le réglage du système de types du
projet :

```toml
[types]
universe_polymorphism = true
```

Une fonction libre peut préserver l’univers d’une valeur de niveau de type :

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La graphie alternative déclare le même type de paramètre de niveau :

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Chaque appel instancie `u` indépendamment ; la vérification du corps de la
fonction le garde rigide. Un paramètre de niveau n’est ni un paramètre de type
ordinaire ni une valeur d’exécution. Les bornes de formation d’univers telles
que `A: Type(u)` et les signatures de rang supérieur portant des univers ne
sont pas acceptées. Pour le polymorphisme de valeur ordinaire, utilisez
`fn identity<A>(value: A) -> A { value }`.

Voir [univers](/fr/docs/language/universes) pour la hiérarchie, les signatures
importées, l’inférence de niveau vérifiée et ses limites.

## Valeurs par défaut sur les paramètres génériques {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

La valeur par défaut est utilisée lorsque l’appelant omet l’argument de type
(notez que `core.collections.Map<K, V>` lui-même prend deux paramètres de type
et utilise `DefaultHasher`) :

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H vaut DefaultHasher par défaut

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H vaut explicitement CustomHasher
```

Une valeur par défaut finale peut utiliser des arguments de type précédents.
Par exemple, avec `Packet<A, B = Boxed<A>, C = B>`, écrire `Packet<Int>`
donne à `B` et à `C` le type `Boxed<Int>`. Écrire `Packet<Int, Bool>` donne à
`C` le type `Bool`.

Une valeur par défaut telle que `V = S.Item` sélectionne `Item` via la borne
de protocole déclarée sur `S`. Cela vaut également lorsque le type concret
implémente un autre protocole possédant un type associé nommé `Item`.

## Cohérence et règles des orphelins {#coherence-and-orphan-rules}

`implement P for T` n’est cohérent que si *soit* :

- `T` est défini dans le cog courant, *soit*
- `P` est défini dans le cog courant.

C’est la **règle des orphelins** : elle empêche deux cogs d’implémenter le
même protocole pour le même type externe de façons incompatibles.

Les violations sont actuellement signalées comme un avertissement `[coherence]`
plutôt que rejetées — le code compile et s’exécute. Voir
[Protocoles → Cohérence](/fr/docs/language/protocols#coherence-orphan-rule)
pour le diagnostic et ce qu’il convient d’écrire à la place.

Une hiérarchie de spécialisation permet à des blocs `implement` *plus
spécifiques* de surcharger des blocs *moins spécifiques* :

```verum
implement<T: Display> MyProto for T { ... }          // bloc implement générique
@specialize
implement MyProto for Text { ... }                    // l’emporte lorsque T = Text
```

Voir [langage/protocols](/fr/docs/language/protocols#specialisation).

## Pièges d’unification générique {#generic-unification-gotchas}

### `T: U` au lieu de `T = U` {#t-u-instead-of-t-u}

`T: U` est une borne (*T implémente U*). `T = U` est une contrainte d’égalité
(*T est le même type que U*). Elles se ressemblent mais font des choses
différentes :

```verum
where T: Into<U>     // T peut être converti en U
where T = U          // T est littéralement U (restrictif)
```

### Variance {#variance}

Verum n’expose pas d’annotations de variance sur les paramètres de type. Le
sous-typage entre `Container<T>` et `Container<U>` requiert `T = U`, sauf pour
quelques types de la bibliothèque standard (`&T` covariant en `T`,
`fn(T) -> U` contravariant en `T` + covariant en `U`). Cela garde le système
de types simple, au prix de quelques conversions que vous obtiendriez autrement
gratuitement.

### Profondeur d’inférence de types {#type-inference-depth}

Des génériques profondément imbriqués peuvent bloquer l’inférence. Annotez les
types intermédiaires lorsque le solveur se plaint :

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Voir aussi {#see-also}

- **[Types](/fr/docs/language/types)** — la grammaire des types.
- **[Protocoles](/fr/docs/language/protocols)** — types associés, GAT.
- **[Types dépendants](/fr/docs/language/dependent-types)** — Σ / Π / chemin.
- **[Types de capacité](/fr/docs/language/capability-types)** — `T with [...]`.
- **[Types de raffinement](/fr/docs/language/refinement-types)** —
  raffinement sur les paramètres.
