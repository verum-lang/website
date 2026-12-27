---
title: "Des motifs de raffinement que vous utiliserez vraiment"
description: "Modélisation métier avec les types de raffinement — les idiomes courants et leurs compromis."
locale: "fr"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/fr/docs/cookbook/refinements"
---

# Motifs de raffinement {#refinement-patterns}

Les types de raffinement attachent un prédicat à un type : chaque valeur du
raffinement doit satisfaire le prédicat. Le moteur de vérification formelle
vérifie cela à la compilation ; il n’y a aucun coût à l’exécution à moins que le
raffinement ne soit validé à une frontière dynamique (désérialisation, FFI).

Pour la grammaire et les détails formels, consultez
[language/refinement-types](/fr/docs/language/refinement-types). Cette page est
le catalogue des recettes.

## Démarrage rapide {#quick-start}

Définissez des alias métier bornés (`Port`, `Percentage`) et un prédicat de
paramètre raffiné vérifié directement par le système de types :

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Choisir une forme de raffinement {#choosing-a-refinement-form}

| Forme | Syntaxe | Portée | Idéal pour |
|---|---|---|---|
| Raffinement de type en ligne | `Int { self > 0 }` | Valeur unique ou alias | Scalaires métier réutilisables (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` sur l’ensemble de l’enregistrement | `type R is { ... } where self.head < self.capacity;` | Invariant inter-champs | Enregistrements dont les champs se contraignent mutuellement (tampons circulaires, intervalles) |
| `requires` de fonction | `fn f(a: Int, b: Int) where requires b != 0` | Précondition inter-paramètres | Relations entre deux arguments ou plus |
| `ensures` de fonction | `where ensures result >= lo && result <= hi` | Postcondition sur `result` | Garantir des propriétés de sortie pour les appelants en aval |
| Paramètre `meta` dépendant | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Paramètre de taille à la compilation | Bornes de longueur/dimension paramétrées sans tableaux de taille fixe |

## Bornes numériques {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

L’arithmétique préserve les raffinements partout où le moteur de vérification sait le prouver :

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // toujours positif ; le compilateur vérifie
}
```

Pour les opérations qui ne préservent pas évidemment le prédicat, le compilateur
demande une preuve — généralement `@verify(formal)` ou une clause `ensures` explicite.

## Collections indexées par la longueur {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // l'indexation est sûre — le raffinement le prouve
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // division sûre — len > 0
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
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Les prédicats exprimés au moyen de fonctions définies par l’utilisateur plutôt
que par l’arithmétique intégrée ou des quantificateurs bornés nécessitent la
réflexion ; consultez
[verification/refinement-reflection](/fr/docs/verification/refinement-reflection).

## Texte validé par motif {#pattern-validated-text}

Pour les invariants de longueur et de classes de caractères, raffinez `Text`
directement avec des prédicats décidables :

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Pour les formats complets d’expressions régulières (adresses e-mail, slugs,
UUID), n’appelez **pas** `self.matches(...)` dans un prédicat de raffinement :
`Text.matches` itère sur les occurrences littérales de sous-chaînes au lieu
d’évaluer une expression régulière, et la vérification de raffinement à la
compilation ne décharge pas les appels d’expressions régulières arbitraires à
l’exécution. Validez ces formats une seule fois à la frontière du système avec
`core.text.regex.Regex.new` et enveloppez la valeur validée dans un nouveau type
nominal :

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Consultez [cookbook/regex](/fr/docs/cookbook/regex) et
[cookbook/validation](/fr/docs/cookbook/validation) pour des patrons complets de
validation à la frontière.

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
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

L’obligation de vérification sur chaque site d’appel est
`0 <= start && 0 <= len && start + len <= s.len()` ; si l’une des clauses n’est
pas satisfaite, la compilation rejette l’appel.

## Invariants au niveau de l’enregistrement {#record-level-invariants}

Un raffinement sur un type enregistrement contraint la valeur dans son ensemble
en reliant les champs entre eux :

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

La clause `where` finale est un prédicat sur l’ensemble de l’enregistrement :
« chaque fois que `balance` est non nul, un horodatage `last_activity` doit être
enregistré » — le genre d’invariant qui ne peut être exprimé que sur plusieurs
champs.

### Raffinements de tuples {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // non négatif par raffinement
}
```

## Invariants qui survivent aux opérations {#invariants-that-survive-operations}

Utilisez des clauses `ensures` sur les fonctions mutantes pour préserver les raffinements :

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Le moteur de vérification formelle décharge les postconditions : l’insertion à
`partition_point` préserve le tri, et la longueur augmente de 1.

### Observation en lecture seule {#read-only-observation}

Les méthodes qui se contentent d’*observer* une valeur raffinée sont gratuites :

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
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

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Le raffinement `{ self implies u.email.is_some() }` sur un retour `Bool` signifie :
« si le résultat est vrai, `u.email.is_some()` est vérifié ». Pratique pour les
*prédicats raffinés* — renvoyer à la fois un drapeau et un invariant.

## Utiliser des raffinements que le moteur comprend déjà {#using-refinements-the-engine-already-understands}

Parfois le prédicat relève directement des théories décidables intégrées —
arithmétique, opérations bit à bit, indexation, quantificateurs bornés — et ne
nécessite aucune réflexion :

```verum
type NonNegative is Float { self >= 0.0 };               // arithmétique décidable
type Bounded     is Int   { 0 <= self && self <= 100 };  // arithmétique décidable
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bit à bit
```

Les auxiliaires structurels personnalisés nécessitent la réflexion — écrivez
l’auxiliaire de sorte qu’il remplisse les conditions (pur, une seule expression) :

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Voir [verification/refinement-reflection](/fr/docs/verification/refinement-reflection).

## Conversion et coercition {#conversion-and-coercion}

Les types raffinés sont des **sous-types** de leur type de base. L’élargissement
d’un type raffiné vers son type de base est automatique :

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // élargissement automatique
}
```

Pour restreindre (`Int` → `Positive<Int>`), vous devez prouver le prédicat :

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // la condition de branche prouve self > 0
    else     { Maybe.None }
}
```

La branche `if x > 0` fournit au moteur de vérification le fait dont il a besoin
pour prouver que `x` satisfait `self > 0`. Notez que les vérifications de
raffinement s’appliquent aux paramètres, retours, champs, liaisons `let`,
charges utiles de variantes et types de raffinement nommés — et non aux
prédicats en ligne nus placés dans un argument de type générique (comme
`Result<Int { self >= 0 }, E>`). Placez le raffinement sur un type métier nommé
ou directement sur le type de retour.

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
l’autre, mais un `Shared<Mutex<T>>` contenant un `T` raffiné n’applique
l’invariant qu’aux frontières du verrou — entre l’acquisition du garde via
`lock()` et `drop(guard)`, des mutations intermédiaires peuvent laisser la
valeur interne transitoirement hors spécification. Concevez les raffinements
pour qu’ils tiennent aux **points de libération**, et non au milieu d’une mutation.

### Coût à la compilation {#cost-at-compile-time}

Les raffinements lourds augmentent le temps de vérification. Si les temps de
compilation s’allongent, annotez les points chauds avec `@verify(fast)` ou
utilisez `@verify(runtime)` sur les chemins non critiques.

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
