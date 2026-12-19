---
title: "Des motifs de raffinement que vous utiliserez vraiment"
description: "Modélisation métier avec les types de raffinement — les idiomes courants et leurs compromis."
locale: "fr"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/fr/docs/cookbook/refinements"
---

# Motifs de raffinement {#refinement-patterns}

Les types de raffinement attachent un prédicat à un type : chaque valeur du
raffinement doit satisfaire le prédicat. Le solveur SMT vérifie cela à la
compilation ; il n’y a aucun coût à l’exécution à moins que le raffinement ne
franchisse une frontière dynamique (désérialisation, FFI).

Pour la grammaire et les détails formels, consultez
[language/refinement-types](/fr/docs/language/refinement-types). Cette page est
le catalogue des recettes.

## Bornes numériques {#numeric-bounds}

```verum
type Positive<T: Numeric>  is T { self > T.zero() };
type NonZero<T: Numeric>   is T { self != T.zero() };
type NonNeg<T: Numeric>    is T { self >= T.zero() };
type Negative<T: Numeric>  is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

L’arithmétique préserve les raffinements partout où le solveur SMT sait le prouver :

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // toujours positif ; le compilateur vérifie
}
```

Pour les opérations qui ne préservent pas évidemment l’invariant, le compilateur
demande une preuve — généralement un `@verify(formal)` ou un `ensures` explicite.

## Collections indexées par la longueur {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // l'indexation est sûre — le raffinement le prouve
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // division sûre — len > 0
}
```

### Vecteurs indexés par la longueur {#length-indexed-vectors}

Pour les vecteurs de taille statique, utilisez un type tableau plutôt qu’une
liste raffinée :

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // aucune vérification de longueur
}
```

`[Float; 3]` est un type distinct de `List<Float>` ; la longueur réside dans le
type, pas dans un prédicat.

## Invariants structurels {#structural-invariants}

```verum
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

Certains de ces prédicats (`is_sorted`, `is_unique`) ne sont pas natifs en SMT —
ils nécessitent la réflexion ; consultez
[verification/refinement-reflection](/fr/docs/verification/refinement-reflection).

## Texte validé par motif {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

Les littéraux étiquetés `rx#` sont validés à la compilation (voir
[language/tagged-literals](/fr/docs/language/tagged-literals)) ; l’expression
régulière elle-même est garantie bien formée, et le solveur SMT raisonne sur
l’appartenance via la théorie des expressions régulières.

## Raffinements inter-paramètres {#cross-parameter-refinements}

Lorsqu’un paramètre en contraint un autre :

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` signifie « `hi` ne doit pas être inférieur à `lo` ».
Le raffinement de retour exprime le résultat borné.

Pour les contraintes inter-paramètres complexes, utilisez `requires` :

```verum
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

L’obligation SMT sur chaque site d’appel est `0 ≤ start ∧ start + len ≤ s.len()` ;
manquez à l’une ou l’autre et la compilation échoue.

## Invariants au niveau de l’enregistrement {#record-level-invariants}

Un raffinement sur un type enregistrement contraint la valeur dans son ensemble
en reliant les champs entre eux :

```verum
type BankAccount is {
    balance:       Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:         NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

La clause `where` finale est un prédicat sur l’ensemble de l’enregistrement :
« si le solde est nul, une `last_activity` doit être enregistrée » — le genre
d’invariant qui ne peut être exprimé que sur plusieurs champs.

### Raffinements de tuples {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // non négatif par raffinement
}
```

## Invariants qui survivent aux opérations {#invariants-that-survive-operations}

Utilisez `where ensures` sur les méthodes mutantes pour préserver les raffinements :

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Le solveur SMT décharge la preuve : l’insertion à `partition_point` préserve le
tri, et la longueur augmente de 1.

### Observation en lecture seule {#read-only-observation}

Les méthodes qui se contentent d’*observer* une valeur raffinée sont gratuites :

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
        self.last()                      // le dernier élément est le max (trié)
    }
}
```

## Raffinement sur les résultats de fonction {#refinement-on-function-results}

Annotez le type de retour :

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

Le raffinement `{ self => u.email.is_some() }` sur un retour `Bool` signifie :
« si le résultat est vrai, `u.email.is_some()` est vérifié ». Pratique pour les
*prédicats raffinés* — renvoyer à la fois un drapeau et un invariant.

## Utiliser des raffinements que le solveur comprend déjà {#using-refinements-the-solver-already-understands}

Parfois le prédicat est déjà natif pour SMT — arithmétique, indexation,
quantificateurs bornés — et ne nécessite aucune réflexion :

```verum
type NonNegative is Float { self >= 0.0 };              // natif SMT
type Bounded     is Int   { 0 <= self && self <= 100 }; // natif SMT
type Power2      is Int   { self & (self - 1) == 0 };   // binaire, natif SMT
```

`is_sorted()`, `is_palindrome()`, `is_cyclic()` nécessitent quant à eux la
réflexion — écrivez l’auxiliaire de sorte qu’il remplisse les conditions (pur,
une seule expression) :

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

Voir [verification/refinement-reflection](/fr/docs/verification/refinement-reflection).

## Conversion et coercition {#conversion-and-coercion}

Les types raffinés sont des **sous-types** de leur type de base. Vous pouvez
élargir automatiquement ou restreindre par filtrage :

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // élargissement automatique
}
```

Pour restreindre (`Int → Positive`), vous devez prouver le prédicat :

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // vérifié par le solveur
    else     { Maybe.None }
}
```

La branche `if x > 0` fournit au solveur SMT le fait dont il a besoin pour
prouver que `x` satisfait le prédicat `self > 0`.

## Pièges courants {#pitfalls}

### Surcontraindre coûte cher {#overconstraining-is-expensive}

Une fonction prenant `NonEmpty<T>` exige de chaque appelant qu’il prouve à la
compilation que la liste est non vide. Réservez les raffinements aux invariants
véritablement porteurs.

Privilégiez les raffinements lorsque :
- L’invariant est une précondition de sûreté (indexation, division).
- L’invariant est essentiel à la correction métier (solde ≥ 0).
- La frontière de type est précisément l’endroit où l’invariant importe.

Évitez les raffinements lorsque :
- L’invariant est opportuniste (indice de performance).
- L’invariant est facile à prouver localement mais difficile à prouver globalement.
- La vérification a un coût négligeable à l’exécution (`if` + retour anticipé).

### Raffinements non monotones {#non-monotone-refinements}

`Sorted<T>` n’est préservé par `.push` que si le nouvel élément est `>=` au
dernier. Si vous ajoutez fréquemment des éléments arbitraires, utilisez
`List<T>` et convertissez avec `.sort()` uniquement lorsque le tri est requis.

### Raffinements sur un état partagé mutable {#refinements-on-mutable-shared-state}

Les raffinements sur `&mut T` suivent les invariants d’une observation à
l’autre, mais un `Shared<Mutex<T>>` contenant un `T` raffiné ne vérifie le
raffinement qu’à la libération du verrou — entre `lock().await` et `drop(guard)`,
la valeur peut être transitoirement hors spécification. Concevez les raffinements
pour qu’ils tiennent aux **points de libération**, et non au milieu d’une mutation.

### Coût à la compilation {#cost-at-compile-time}

Les raffinements lourds ralentissent le moteur SMT. Si les temps de compilation
explosent, annotez les points chauds avec `@verify(fast)` ou utilisez
`@verify(runtime)` sur les chemins non critiques.

## Voir aussi {#see-also}

- **[language/refinement-types](/fr/docs/language/refinement-types)** —
  la référence syntaxique.
- **[verification/refinement-reflection](/fr/docs/verification/refinement-reflection)** —
  quelles fonctions sont réfléchies, et ce qu’elles deviennent.
- **[language/dependent-types](/fr/docs/language/dependent-types)** —
  quand un raffinement nécessite une valeur dans le type.
- **[verification/smt-routing](/fr/docs/verification/smt-routing)** —
  comment les raffinements difficiles sont répartis.
- **[tutorials/refinement-types](/fr/docs/tutorials/refinement-types)** —
  un exemple détaillé.
- **[tutorials/verified-data-structure](/fr/docs/tutorials/verified-data-structure)** —
  des raffinements qui survivent aux mutations.
