---
sidebar_position: 3
title: "Tour d'horizon du langage"
description: "Documentation Verum : tour d'horizon du langage."
locale: "fr"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/fr/docs/getting-started/tour"
---

# Tour d'horizon du langage {#language-tour}

Douze minutes. Douze fonctionnalités. Sans superflu. Un aperçu rapide de la
syntaxe : chaque extrait est du véritable code Verum, pas du pseudocode, mais
plusieurs sont volontairement abrégés pour garder la fonctionnalité présentée au
premier plan (un exemple asynchrone qui omet ses propres types auxiliaires, par
exemple). Considérez cette page comme une carte, et non comme une source à
copier-coller ; suivez le chapitre lié sous chaque section pour la version
complète et opérationnelle.

## 1. Types et fonctions {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` déclare un type enregistrement.
- Les corps de fonction sont des expressions ; la dernière expression est retournée.
- Pas de point-virgule final sur l'expression de retour.

## 2. Types somme {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` déclare un type somme.
- `Heap<T>` est une allocation sur le tas possédée. `Tree<T>` est autoréférentiel
  et donc indirect.
- `match` sur un type somme avec liaison de champs par motif générique `..`.

## 3. Génériques et protocoles {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` définit une interface.
- `implement<T: Bound> P for X { ... }` fournit l'implémentation.
- `&Self` est le type du récepteur ; sans bruit syntaxique de type `self:`.

## 4. Types de raffinement {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // Le solveur SMT valide le raffinement sur le résultat
}
```

Les prédicats de raffinement font partie du type. Ils sont vérifiés aux
frontières où des valeurs passent d'un type non contraint à un type raffiné, et
effacés à l'exécution lorsque la preuve réussit. Le routeur de capacités SMT
(`verum_smt.BackendSwitcher`) choisit le backend — un adaptateur unique ou un
portefeuille — en fonction de la combinaison de théories du prédicat.

## 5. Références à trois niveaux {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* vérification CBGR de 1,2–1,7 ns (mesurée) */ }
fn proven (x: &checked T) { /* 0 ns — vérifié par le compilateur */ }
fn escape (x: &unsafe T)  { /* 0 ns — vous garantissez que c'est sûr */ }
```

Commencez avec `&T`. Profilez. Lorsque l'analyse d’échappement prouve qu'une
référence ne peut pas devenir pendante, passez-la à `&checked T`. N'utilisez
`&unsafe T` que lorsque vous avez une obligation que le compilateur ne peut pas
vérifier et que vous acceptez de la valider par inspection. La vérification
CBGR (références générationnelles à capacités) réside dans `verum_cbgr` et
mesure aujourd'hui 1,2–1,7 ns par rapport à un objectif de conception de 15 ns.

## 6. Contextes explicites {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Aucune variable globale. Aucun `@Autowired`. Les contextes sont déclarés dans
la signature, propagés à travers le graphe d'appels et effacés lorsqu'ils sont
résolus statiquement.

## 7. Asynchrone et concurrence structurée {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` et `.await`.
- `nursery { ... }` est une portée de concurrence structurée : toutes les
  tâches lancées avec `spawn` sont attendues (`join`) ou annulées avant que
  `nursery` ne retourne.
- Les contextes se propagent automatiquement à travers `spawn`.

## 8. Vérification {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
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

- `where ensures ...` est une postcondition.
- `invariant` et `decreases` permettent de prouver automatiquement la boucle.
- `@verify(formal)` demande une vérification de niveau SMT.

## 9. Types dépendants et HoTT cubique {#9-dependent-types-and-cubical-hott}

```verum
/// Paire dépendante : une liste indexée par sa longueur.
type Vec is n: Int, data: [Int; n];

/// Fonction dépendante : le type de retour dépend de la valeur de l'argument.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// Type de chemin issu de HoTT cubique — l'égalité propositionnelle est un type.
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Les types Σ (`n: Int, data: [Int; n]`), les types Π (`[Int; n]` où `n` est une
valeur) et les types de chemins (`HottPath<T>(x, y)` — le type des chemins de
`x` vers `y`) coexistent avec les types de raffinement et le reste du langage
de surface. La couche HoTT du noyau (`Transport`, `HComp`, `Glue`) est reliée à
ses règles de réduction dans `verum_smt.cubical_tactic`.

:::caution{title="La moitié consacrée aux types de chemins ne compile pas encore"}

Le bloc `HottPath` / `refl` / `I` ci-dessus représente la syntaxe de surface
visée, et non un exemple fonctionnel. Copié tel quel dans un fichier et exécuté,
il s'arrête au contrôleur de types :

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**Le problème vient de la stdlib livrée, pas de la fonctionnalité du langage.**
La même forme écrite directement dans votre propre fichier compile et s'exécute :

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

Considérez cela comme un moyen de *voir les opcodes fonctionner*, et non comme un
type de chemin opérationnel : `let x: Int = myrefl(7);` est également accepté et
s'exécute — en affichant `nil`, pas `7`. (Un type normal rejette cette même
ligne : `let x: Int = wrap(7);` sur un enregistrement `Wrapped` produit
`expected 'Int', found 'Wrapped'`.) L'inférence ne possède aucune branche pour ces
noms, si bien que le type de retour déclaré n'est jamais confronté au corps —
c'est précisément le même maillon manquant sur lequel échoue la version importée,
à ceci près qu'il échoue silencieusement au lieu d'échouer bruyamment.

(Cela compile avec `warning<E0410>: unknown meta-function` sur chaque
`@builtin_*` — le registre des méta-fonctions connues de l'analyseur syntaxique
n'a pas été informé de leur existence — et s'exécute tout de même.)

Ce qui échoue, c'est l'archive de `core.math.hott.refl`, dont le type de retour
enregistré revient comme `Unit` : essayez de l'appeler directement avec
`let x: Int = refl(7);` et la réponse est `expected 'Int', found 'Unit'`. Le
reste de la mécanique est présent — la génération de code lie les appels
`@builtin_*` aux sous-opérations VBC (Verum Bytecode) `CubicalExtended`,
l'interpréteur en implémente douze, et `verum_smt.cubical_tactic` raisonne sur
ces types.

Les types Σ, les types Π, `Vec` et `replicate` dans le même bloc ne sont pas
affectés et s'exécutent normalement.

Cette limitation concerne la signature archivée de `core.math.hott.refl` ; la
seule déclaration source ne garantit pas que le type de retour importé soit
préservé.

:::

## 10. Axiomes de cadre {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ NON DÉCLARÉ nulle part dans
//                                              core/. `Site` existe ; le nom
//                                              de l'axiome n'existe pas.

/// Un théorème qui invoque Lurie HTT 6.2.2.7 comme postulat de confiance.
/// La dépendance apparaît automatiquement dans `verum audit --framework-axioms`.
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` marque les axiomes dont la justification
provient de résultats mathématiques externes (Lurie HTT, Schreiber DCCT,
reconstruction de Connes, classification de Petz, catastrophe d'Arnold–Mather,
cohérence de Baez–Dolan). Six paquets de la stdlib livrent 36 axiomes annotés
d'une citation. Exécutez `verum audit --framework-axioms` pour énumérer la
frontière de confiance de n'importe quel corpus de preuves — aucun postulat
caché.

## 11. Métaprogrammation {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` génère des implémentations avec une expansion visible et
  déterministe.
- `meta fn` s'exécute à la compilation ; `quote { ... }` construit des AST de
  manière hygiénique.

## 12. Le noyau de confiance {#12-the-trusted-kernel}

Tout ce qui précède — tactiques, décharge SMT, réductions cubiques, axiomes de
cadre, code généré par `@derive` — produit au bout du compte un terme de preuve.
Ce terme de preuve est re-vérifié par `verum_kernel`, le noyau de style LCF qui
constitue l'**unique** vérificateur de confiance de la pile Verum. Il est
dimensionné pour un budget d'audit d'un seul relecteur en une seule session et
inclut une suite complète de tests de bibliothèque verrouillant chaque règle de
typage.

```bash
$ verum audit --framework-axioms    # énumérer la frontière de confiance
$ cargo test -p verum_kernel        # relancer la suite de tests de la TCB
```

Tout bogue situé en dehors du noyau se manifeste par « programme valide refusé »
ou « rejeu du certificat échoué », jamais par « théorème faux accepté ». Voir
**[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**.

## Pour aller plus loin {#where-to-next}

Chaque fonctionnalité ci-dessus dispose d'un chapitre dédié :

- **Types** : [/docs/language/types](/fr/docs/language/types)
- **Types de raffinement** : [/docs/language/refinement-types](/fr/docs/language/refinement-types)
- **Types dépendants** : [/docs/language/dependent-types](/fr/docs/language/dependent-types)
- **Références et mémoire** : [/docs/language/memory-model](/fr/docs/language/memory-model)
- **Système de contextes** : [/docs/language/context-system](/fr/docs/language/context-system)
- **Asynchrone** : [/docs/language/async-concurrency](/fr/docs/language/async-concurrency)
- **Vérification graduelle** (9 stratégies, répartition à 2 couches) : [/docs/verification/gradual-verification](/fr/docs/verification/gradual-verification)
- **Cubique et HoTT** : [/docs/verification/cubical-hott](/fr/docs/verification/cubical-hott)
- **Axiomes de cadre** (frontière de confiance) : [/docs/verification/framework-axioms](/fr/docs/verification/framework-axioms)
- **Noyau de confiance** (TCB de style LCF) : [/docs/architecture/trusted-kernel](/fr/docs/architecture/trusted-kernel)
- **Métaprogrammation** : [/docs/language/meta/overview](/fr/docs/language/meta/overview)
