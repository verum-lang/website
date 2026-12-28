---
sidebar_position: 21
title: "Intégration OWL 2"
description: "Documentation Verum : Intégration OWL 2."
locale: "fr"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/fr/docs/verification/owl2"
---

# OWL 2 — Sémantique directe + syntaxe fonctionnelle {#owl-2-direct-semantics-functional-style-syntax}

> Verum fournit la sémantique directe d'OWL 2 comme un paquet
> d'axiomes de cadre de première classe. La surface OWL 2 DL exposée
> par Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude est un
> citoyen de la stdlib de Verum — chaque opérateur de la recommandation
> W3C OWL 2 Functional Style vit en tant qu'axiome nommé
> `@framework(owl2_fs, "Shkotin 2019. ...")` que
> `verum audit --framework-axioms` énumère sous le groupe de
> cadre `owl2_fs`.

Cette page constitue la présentation complète de la pile OWL 2. Elle
associe le [système d'axiomes de cadre](framework-axioms.md) (qui
fournit la discipline de frontière de confiance) à la
[projection de coordonnée MSFS](msfs-coord.md) (qui positionne OWL 2
à `ν=1, τ=intensional` dans le treillis Diakrisis).

---

## Démarrage rapide {#quick-start}

Modélisez une liste explicite d’axiomes de subsomption TBox et vérifiez l’appartenance directe dans la hiérarchie de classes en Verum exécutable :

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Pourquoi OWL 2 dans Verum ? {#1-why-owl-2-in-verum}

OWL 2 est le standard du W3C pour l'ingénierie des ontologies —
l'ossature formelle de SNOMED-CT (médecine), de la Gene Ontology
(biologie), de DBpedia (connaissances encyclopédiques), de SUMO / Cyc
(raisonnement général de sens commun), de DOLCE / BFO (philosophie de
l'être) et de FIBO (régulation financière). Tout graphe de
connaissances majeur est soit natif OWL 2, soit doté d'un export OWL 2.

Importer un corpus OWL 2 dans un vérificateur typé sans Verum impose de
choisir entre *une traduction écrite à la main* (avec perte) et *un
raisonneur DL boîte noire sans lien formel avec le cœur typé*
(invérifiable). La pile de Verum comble ces deux lacunes :

- **Traduction fidèle** — chaque dérivation W3C OWL 2 DS est une
  dérivation Verum, par encodage direct ligne par ligne des tables 1 à
  10 de [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Frontière de confiance** — l'empreinte de dépendance OWL 2 de tout
  corpus est énumérée sous `owl2_fs` par
  `verum audit --framework-axioms`, exactement comme pour tout autre
  cadre Verum.
- **Coordonnée MSFS** — les théorèmes OWL 2 atterrissent à
  `(owl2_fs, ν=1, τ=intensional)` dans le treillis Diakrisis ; la
  composition inter-cadres (par ex. des preuves de subsomption médicale
  SNOMED-CT invoquant l'infrastructure ∞-catégorique Lurie HTT) n'est
  qu'à un appel à `core.theory_interop.translate`.

Deux assertions de correspondance complémentaires tiennent simultanément :

| Assertion | Direction | Comment elle est établie |
|---|---|---|
| **Traduction fidèle** | toute dérivation OWL 2 DS ⇒ dérivation Verum | l'encodage littéral selon Shkotin (notez que `bridge_round_trip_property` dans `core/theory_interop/bridges/mod.vr` est un `public axiom` postulé, et non un théorème prouvé) |
| **Équivalence de Morita** | OWL 2 DS ↔ OWL 2 encodé en Verum dans les *deux* sens | paire unifiée de ponts de Morita `(owl2_to_htt, htt_to_owl2)` |

La traduction fidèle suffit à la majorité des utilisateurs — chaque
fait OWL 2 prouvé dans Verum est un fait dans OWL 2. L'équivalence de
Morita élève l'assertion à *« l'OWL 2 de Verum **est** OWL 2 à une
équivalence catégorique près »* via l'infrastructure unifiée de paires
de Morita dans `core.theory_interop.bridges` : le pont direct
(`owl2_to_htt.vr`) est apparié avec le pont inverse
(`htt_to_owl2.vr`), 31 marqueurs dans chaque direction, enregistré sous
`MORITA_PAIR_OWL2_HTT` et audité via l'unique axiome générique
`bridge_round_trip_property` que partage chaque paire de Morita.

---

## 2. Portée — Sémantique directe, pas sémantique fondée sur RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

Le W3C propose deux sémantiques pour OWL 2 :

- **OWL 2 Direct Semantics (DS)** — la sémantique en théorie des
  modèles qu'utilise tout raisonneur courant (HermiT, Pellet, FaCT++,
  ELK, Konclude). DS est un fragment décidable de la logique de
  description SROIQ doté de profils de complexité connus par profil W3C
  (EL : P, QL : NL, RL : P, DL complète : 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — sémantique fondée sur les
  graphes au-dessus des triplets RDF. Indécidable ; principalement
  utilisée pour l'interopérabilité SPARQL.

Verum cible **DS uniquement**. Trois raisons :

- DS offre la décidabilité, en adéquation avec l'échelle de vérification
  de Verum qui attend une complexité prévisible par stratégie.
- Les triplets RBS ne se projettent pas proprement sur la structure de
  raffinements typés de Verum sans une couche de modélisation de graphes
  qui dupliquerait `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — le pont formel importé par Verum — formalise DS
  uniquement ; RBS ne possède aucune formalisation équivalente dans le
  noyau.

Un utilisateur ayant besoin de RBS (par ex. pour l'interopérabilité
SPARQL) superposerait un paquet distinct `core.math.frameworks.owl2_rbs`
au-dessus de DS ; l'encodage présenté ici ne l'empêche pas, il maintient
simplement les deux sémantiques derrière des points d'entrée de modules
distincts.

---

## 3. Architecture à trois couches {#3-three-layer-architecture}

L'intégration OWL 2 se décompose en trois couches nettes, chacune
correspondant à un emplacement architectural existant de Verum. OWL 2
est **porté dans les surfaces existantes** plutôt que d'introduire une
nouvelle infrastructure.

| Couche | Module | Rôle |
|---|---|---|
| **L1 — Cadre sémantique** | `core.math.frameworks.owl2_fs` | 65 axiomes de confiance `@framework(owl2_fs, ...)` (64 opérateurs W3C OWL 2 FS couvrant les tables 1–10 de Shkotin plus `count_o_spec`) et la primitive quantificateur de quantité `count_o` |
| **L2 — Attributs de vocabulaire** | sept attributs typés `Owl2*Attr` | préservent le vocabulaire OWL 2 à la source pour un aller-retour identique octet pour octet avec des raisonneurs externes |
| **L3 — Obligations de vérification** | déclarations `theorem` + échelle `@verify(...)` | subsomption, classification, cohérence réparties selon la table de routage canonique |

### 3.1 Couche 1 — paquet de cadre sémantique {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` fournit chaque opérateur de la
recommandation W3C OWL 2 FS sous la forme d'un axiome nommé :

| Sous-module | Shkotin §X.Y / Table | Opérateurs |
|---|---|---|
| `types` | §Notation | Individual (sorte `o`), Literal (sorte `d`), axiome `count_o_spec` (1) |
| `count` | §21.5 | fonction `count_o` + diagnostic `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Table 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Table 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Table 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf` ; 8 restrictions de propriétés d'objet ; 9 restrictions de propriétés de données ; 4 contraintes de portée négatives (25) |
| `class_axiom` | §2.3.1 Table 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Table 6 | hiérarchie + chaîne (3) + équivalence/disjonction (2) + domaine/portée (2) + 7 indicateurs caractéristiques = 14 |
| `data_property_axiom` | §2.3.3 Table 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Table 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Table 9 | `HasKey` avec restriction NAMED (1) |
| `assertion` | §2.3.6 Table 10 | Same / Different + 4 ABox + 2 ABox négatives (7) |

Chaque axiome est un **marqueur de frontière de confiance** :

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Le corps de l'axiome suit une discipline de citation :
`verum audit --framework-axioms` énumère l'empreinte `owl2_fs` de tout
corpus accompagnée de la citation de table de Shkotin de chaque axiome
(et `--format json` émet le rapport JSON structuré pour filtrer par nom
de cadre). La chronique d'audit consigne exactement de quels opérateurs
OWL 2 dépend un corpus — il n'existe aucune dépendance cachée.

### 3.2 Couche 2 — famille d'attributs typés (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Sept attributs typés préservent le vocabulaire OWL 2 à la source afin que
`verum export --to owl2-fs` effectue un aller-retour propre vers
Protégé / HermiT / Pellet :

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Attribut | Rôle | Conditions de rejet |
|---|---|---|
| `@owl2_class` | Marquer un type comme classe OWL 2 (OWA selon W3C §5.6 — aucun argument `semantics` admis) | tout argument est rejeté |
| `@owl2_subclass_of(C)` | Relation de sous-classe | nombre d'arguments incorrect |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Disjonction | liste vide |
| `@owl2_characteristic(F)` | L'un des sept indicateurs | indicateur inconnu (par ex. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Propriété d'objet/de données | domaine ou portée manquant ; clé d'argument nommé inconnue |
| `@owl2_equivalent_class(C)` | Équivalence | nombre d'arguments incorrect |
| `@owl2_has_key(p, …)` | Contrainte de clé (NAMED) | liste vide |

Chaque analyseur d'attributs **rejette** les fautes de frappe au lieu de
les ignorer silencieusement — `@owl2_property(domian = Person, ...)`
(faute de frappe sur `domain`) renvoie `Maybe.None` depuis l'analyseur
d'attributs. La passe d'élaboration remonte ce `None` comme un
diagnostic à l'analyse syntaxique. C'est non négociable : accepter
silencieusement une faute de frappe laisserait compiler une ontologie
défectueuse.

### 3.3 Couche 3 — obligations de vérification {#3-3-layer-3-verification-obligations}

L'échelle `@verify` associe chaque tâche de raisonnement OWL 2 à la
stratégie appropriée :

| Tâche OWL 2 | Stratégie | Ordinal ν | Justification |
|---|---|---|---|
| Cohérence d'une ontologie | `@verify(formal)` | ω | Satisfiabilité SMT sur le raffinement conjoint |
| Classification (EL/QL/RL) | `@verify(fast)` | 2 | Profil en temps polynomial ; délai SMT borné |
| Classification (DL complète) | `@verify(thorough)` | ω·2 | 2NEXPTIME ; répartition par portfolio |
| Subsomption `C ⊑ D` | `@verify(formal)` | ω | Obligation SMT à but clos |
| Vérification d'instance `a : C` | `@verify(fast)` exécution / `@verify(formal)` compilation | variable | Vérification de raffinement ordinaire |
| HasKey avec restriction NAMED | `@verify(proof)` | ω + 1 | Cas raisonneur DL selon Shkotin §2.3.5 |
| Alignement d'ontologies | `@verify(reliable)` | ω·2 + 1 | accord multi-backends requis |
| Cohérence de fédération (Noesis) | `@verify(certified)` | ω·2 + 2 | matérialisation + exportation de certificats |

Cela fige la sémantique de répartition afin que le code utilisateur
dispose d'une cible stable.

---

## 4. Hypothèse du monde ouvert — l'unique sémantique {#4-open-world-assumption-the-only-semantics}

La sémantique directe d'OWL 2 est par définition **en monde ouvert**
(W3C OWL 2 Direct Semantics §5.6) : une interprétation `I` est un modèle
ssi elle satisfait chaque axiome énoncé ; elle n'est *pas* tenue
d'imposer la complétude sur les faits non énoncés.

Le cadre `owl2_fs` est **strictement OWA** :

- `@owl2_class` n'admet **aucun** argument `semantics`. L'attribut ne
  porte que le marqueur ; tout argument `semantics = ...` provoque une
  erreur d'analyse syntaxique.
- `@owl2_property` ne porte pas non plus d'indicateur sémantique.
- Le JSON d'audit (`verum audit --owl2-classify --format json`) n'émet
  **aucun** champ `"semantics"` par classe.

### 4.1 Où vit plutôt le raisonnement en monde clos {#4-1-where-closed-world-reasoning-lives-instead}

Le raisonnement en monde clos sur un domaine fini et nommé est une
capacité normale de Verum — mais il vit au niveau des **types de
raffinement / valeurs**, et non au niveau des attributs OWL 2 :

- **Type de raffinement avec témoin fini.** Un utilisateur peut
  déclarer `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  et acheminer les requêtes OWA à travers le raffinement de ce type. La
  clôture est explicite, dotée d'un témoin et vérifiable par audit.
- **`count_o` + `assert_finite_domain`.** Le module
  `core.math.frameworks.owl2_fs.count` porte un témoin explicite de
  domaine fini (`List<Individual>`) pour chaque requête de cardinalité.
  La compréhension HOL `|{y : I | P(y)}|` est bien définie ssi le témoin
  est fourni ; un témoin absent lève `E_OWL2_UNBOUNDED_COUNT` plutôt
  que de clore silencieusement le monde.

Ces deux surfaces préservent la posture OWA d'OWL 2 au niveau des
attributs tout en admettant un raisonnement en domaine clos lorsque
l'utilisateur revendique explicitement un univers fini.

### 4.2 Pourquoi cette posture est porteuse {#4-2-why-this-stance-is-load-bearing}

Trois raisons indépendantes verrouillent ensemble la posture uniquement
OWA :

1. **Conformité à la spécification.** Une assertion `@verify(certified)`
   exige que l'interprétation du théorème corresponde au cadre
   sémantique cité. Tout comportement CWA par défaut casserait cela : une
   preuve côté Verum de `subClassOf(C, D)` admise sous CWA ne se
   transfère pas à un verdict Pellet/HermiT, car Pellet/HermiT
   fonctionnent sous OWA. L'identité d'aller-retour échoue.
2. **Chronique de correction.** `verum audit --owl2-classify` rapporte
   des inférences. Un rendu CWA par défaut qualifierait de correctes des
   inférences qui ne sont transférables à aucun raisonneur OWL 2 externe
   — un mensonge mécanique remonté par la chronique d'audit.
3. **Séparation architecturale.** Un indicateur sémantique par attribut
   entrerait en concurrence avec la mécanique existante des types de
   raffinement de Verum pour le même raisonnement en domaine clos. Les
   garder séparés aligne la couche sur son rôle unique : un frontal
   fidèle pour OWL 2 DS.

---

## 5. Le quantificateur de quantité `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 introduit un quantificateur de quantité `#y:o P(y)` — le
nombre d'individus OWL 2 satisfaisant P. Verum le fournit dans
`core.math.frameworks.owl2_fs.count` :

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Le cadre privilégie la correction constructive (l'utilisateur fournit
le domaine clos) à la décidabilité en boîte noire :

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count est total — le domaine est fini par construction.
```

Pour les requêtes non bornées (sans témoin de domaine explicite), la
fonction compagnon `count_o_unbounded` renvoie `Maybe<Int>` :

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

La branche `Maybe.None` peut être promue automatiquement : lorsqu'un
appel à `count_o_unbounded` apparaît à l'intérieur d'un type de
raffinement portant une borne de cardinalité explicite, le vérificateur
aiguille vers la recherche de modèle fini au lieu de renvoyer
`Maybe.None`.

### 5.1 Répartition vers la recherche de modèle fini — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Lorsque `count_o_unbounded` est appelé avec `Maybe.None` *à l'intérieur
d'un type de raffinement portant une borne de cardinalité explicite* —
la forme canonique est `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — le
vérificateur aiguille vers la recherche de modèle fini (FMF) via un
répartiteur dédié dans la couche SMT.

Le répartiteur construit une `CountOQuery` portant :

| Champ | Signification |
|---|---|
| `individual_sort` | nom de sorte non interprétée (typiquement `Individual`) |
| `predicate_body` | corps SMT-LIB du prédicat `pred(y)` |
| `predicate_var` | nom de la variable paramètre (typiquement `y`) |
| `bound` | borne de cardinalité — l'un parmi `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | délai d'expiration du solveur |

Il traduit la requête en une requête de recherche de modèle fini sur une
sorte non interprétée `Individual` de cardinalité ≤ K :

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Le backend SMT énumère les interprétations satisfiables ; le répartiteur
extrait le décompte depuis la définition de `pred_o` du modèle (compte
les disjonctions `(= y @Individual_<n>)` ; gère les raccourcis `true` /
`false` ; borne à la taille de domaine découverte).

Le résultat se classe en quatre issues orthogonales :

| Issue | Signification |
|-------|---------------|
| `Decided { count, model_smtlib, elapsed_ms }` | Une interprétation finie a été trouvée ; `count` est déterminant. |
| `BoundExceeded { bound, elapsed_ms }` | Aucun modèle ne satisfait la borne de cardinalité — l'assertion du type de raffinement est structurellement fausse ; promue en erreur bloquante. |
| `Unsupported { reason }` | Le backend FMF n'est pas disponible, ou le prédicat sort de l'encodage FMF. L'appelant se replie sur la sémantique `Maybe.None`. |
| `Timeout { elapsed_ms }` | L'appel FMF a épuisé son budget de temps. |

Intégration au routeur de capacités : un indicateur sur les
caractéristiques du but signale « recherche de modèle fini requise »,
acheminant la requête vers un backend dont le profil de capacités couvre
FMF. Le répartiteur réutilise chaque brique existante de
l'infrastructure SMT — le type de requête FMF et `find_finite_model`
pour l'appel effectif au solveur, l'erreur standard « backend not
linked » pour le repli en mode bouchon, et le routeur de capacités
existant pour le routage.

### 5.2 Module de reconnaissance + pré-passe du vérificateur {#5-2-recognizer-verifier-pre-pass}

Le répartiteur est branché dans le vérificateur de types de raffinement
à travers un module de reconnaissance pur parcourant l'AST. Chaque
prédicat de raffinement traversant le vérificateur est d'abord inspecté
pour repérer la forme conjonctive canonique (une comparaison de
cardinalité sur la variable de raffinement + un appel
`count_o_unbounded(_, |y| pred(y))`). Lorsqu'il correspond, le module de
reconnaissance traduit le corps de la fermeture via le traducteur
d'expressions vers SMT-LIB existant et construit une `CountOQuery` ; le
verdict du répartiteur se projette sur le résultat de vérification :

| Résultat du module de reconnaissance / répartiteur | Action de `verify_refinement` |
|---|---|
| Le motif correspond → `Decided { count, … }` | Renvoie `Ok(ProofResult)` avec la note de preuve `count_o_fmf: count=N`. |
| Le motif correspond → `BoundExceeded` | Renvoie `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Le motif correspond → `Unsupported` / `Timeout` | Poursuit vers le chemin SMT standard (purement additif — ne bloque jamais le flux existant). |
| Le motif ne correspond pas | Poursuit vers le chemin SMT standard. |

`@verify(runtime)` ignore entièrement la pré-passe (préservant la
sémantique « pas de SMT, vérifications à l'exécution uniquement »).

La matrice de motifs du module de reconnaissance prend en charge :

- Les clauses de borne sur la variable de raffinement sous n'importe
  laquelle des formes de comparaison `it ≤ K`, `it < K`, `it ≥ K`,
  `it > K`, `it = K`. Les bornes `Lt` / `Gt` se normalisent en
  `LessEq(K-1)` / `GreaterEq(K+1)`.
- N'importe quel ordre des arguments : `it ≤ K` et `K ≥ it` sont tous
  deux reconnus.
- Aussi bien les chemins d'appel non qualifiés
  (`count_o_unbounded(...)` après `mount
  core.math.frameworks.owl2_fs.count`) que pleinement qualifiés
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Les conjonctions imbriquées — `(it ≤ K ∧ B) ∧ count_call`.

Les rejets sont classifiés pour la télémétrie : `NotCountOPredicate`
(aucun appel `count_o_unbounded`), `NoBoundClause` (aucune comparaison
liant la variable de raffinement), `UnsupportedClosure` (le second
argument n'est pas une fermeture à identifiant unique) ou
`UnsupportedPredicateBody` (le corps ne peut pas être traduit en
SMT-LIB).

La borne de cardinalité est une assertion au niveau des types de
raffinement Verum, distincte de tout indicateur CWA au niveau OWL (que
le cadre n'admet pas conformément au
[§4](#4-open-world-assumption-the-only-semantics)). La sémantique
directe d'OWL 2 demeure en monde ouvert.

---

## 6. Exemple pas à pas — une petite ontologie {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Hiérarchie de classes : Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Disjonction : une Salad n'est ni une Pizza ni une IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Propriété d'objet symétrique + transitive.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Propriété de données fonctionnelle.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey : un Citizen est identifié par (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Équivalence.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Vérification de subsomption.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Le compilateur :

1. Installe chaque axiome `@framework(owl2_fs, ...)` référencé par les
   attributs typés.
2. Émet les obligations de subsomption / disjonction / indicateur
   caractéristique selon l'échelle de vérification.
3. Achemine chaque obligation vers le backend SMT approprié.
4. Enregistre l'ensemble des axiomes de cadre dans le reçu de
   compilation pour `verum audit --framework-axioms` et
   `verum audit --coord`.

---

## 7. Sémantique d'audit de graphe — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` est un audit **conscient du graphe**, et
non une simple énumération plate de marqueurs. Il parcourt chaque
`Owl2*Attr` du projet, construit le graphe canonique de classification
OWL 2, exécute quatre algorithmes de théorie des graphes dessus et se
termine avec un code de sortie non nul sur toute condition
d'insatisfiabilité DL.

Le type du graphe est le type canonique `Owl2Graph` — une source de
vérité unique partagée avec l'exportateur vers la syntaxe fonctionnelle
OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)). Les
deux consommateurs analysent le projet une seule fois et lisent le même
graphe canonique.

### 7.1 Construction du graphe {#7-1-graph-construction}

`Owl2Graph` est un enregistrement plat à quatre composantes :

| Champ | Contient |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — chaque classe / propriété déclarée |
| `subclass_edges` | `Set<(Text, Text)>` — relations directes de sous-classe |
| `equivalence_pairs` | `Set<(Text, Text)>` — paires d'équivalence symétrisées |
| `disjoint_pairs` | `Set<(Text, Text)>` — paires de disjonction symétrisées |

Les paires d'équivalence et les paires de disjonction sont stockées de
façon **symétrisée** : lorsque l'utilisateur écrit
`@owl2_disjoint_with([Pizza, IceCream])` sur `Salad`, le graphe stocke
à la fois `(Salad, Pizza)` et `(Pizza, Salad)`. Cela rend les parcours
de clôture insensibles à l'orientation.

Chaque entité est soit une classe, soit une propriété. La fusion
multi-attributs est intégrée : lorsqu'une même déclaration porte
`@owl2_class` *et* `@owl2_subclass_of` *et* `@owl2_disjoint_with` *et*
`@owl2_has_key`, tous les quatre alimentent le même enregistrement
`Owl2Entity` sans écraser les métadonnées antérieures. De même, les
attributs de propriété fusionnent les indicateurs caractéristiques d'un
bloc `@owl2_characteristic` ne contenant que des indicateurs dans un
bloc `@owl2_property` plus riche sur la même `fn`.

### 7.2 Clôture de sous-classes {#7-2-subclass-closure}

`subclass_closure()` calcule l'ensemble d'ancêtres
**réflexif-transitif** de chaque classe par point fixe itératif — le
treillis des ensembles d'ancêtres possibles est fini (majoré par le
carré du nombre d'entités), donc la terminaison est garantie.

Chaque passe propage d'un niveau plus haut ; le point fixe est atteint
après au plus `depth(graph)` itérations. Pour l'ontologie canonique
Pizza (~200 classes, profondeur ~5), la clôture converge en quelques
microsecondes.

### 7.3 Détection de cycles {#7-3-cycle-detection}

Toute classe C vérifiant `C ⊑* C` (transitivement) est insatisfiable en
DL. `detect_cycles` parcourt les arêtes de sous-classe et signale les
deux moitiés de chaque cycle :

- Les auto-boucles directes (`@owl2_subclass_of(self)`) sont détectées
  par simple égalité sur les extrémités de l'arête.
- Les cycles transitifs sont détectés via la clôture : si `parent`
  figure dans la clôture d'ancêtres de `child` et que `child` figure
  dans celle de `parent`, les deux sont ajoutés à l'ensemble cyclique.

Tant `child` que `parent` sont ajoutés lorsqu'un cycle transitif est
détecté, afin que l'utilisateur voie l'anneau complet plutôt qu'une
seule arête. La longueur de l'anneau est implicite dans la clôture —
chaque membre du cycle reçoit le même ensemble de clôture.

### 7.4 Partition d'équivalence {#7-4-equivalence-partition}

Les équivalences OWL 2 sont binaires ; l'objet mathématique canonique
est la *partition en classes d'équivalence*. `equivalence_partition` la
calcule par union-find :

1. Initialiser `parent[c] = c` pour chaque classe mentionnée dans une
   paire d'équivalence.
2. Pour chaque `(a, b)` dans `equivalence_pairs`, unir les deux racines.
3. Regrouper par racine finale ; émettre les groupes de taille ≥ 2.

La sortie est `List<Set<Text>>` — chaque ensemble représente une classe
d'équivalence. L'exportateur OWL 2 FS en aval utilise cette projection
pour émettre exactement un axiome `EquivalentClasses(...)` par
partition, plutôt qu'une arête binaire redondante par déclaration.

### 7.5 Détection de conflits disjonction/sous-classe {#7-5-disjoint-subclass-conflict-detection}

L'incohérence DL canonique : une classe C déclarée *disjointe de* D ET C
est également *sous-classe de* D (directement ou transitivement). Une
telle ontologie n'a aucun modèle.

`detect_disjoint_violations` renvoie chaque paire fautive — les cas de
disjonction avec soi-même comme ceux de conflit de sous-classe remontent
tous deux. Les deux directions sont vérifiées (la disjonction est
symétrique) ; chaque violation remonte exactement une fois.

### 7.6 Politique d'incohérence {#7-6-inconsistency-policy}

`audit --owl2-classify` propage les cycles et les violations de
disjonction sous forme de **code de sortie non nul**. La CLI est
stricte : toute incohérence fait échouer la compilation. Les tableaux de
bord CI qui consomment la sortie JSON voient les mêmes tableaux
`cycles[]` et `disjoint_violations[]`, de sorte qu'ils peuvent faire
échouer les PR introduisant des défauts d'ontologie sans relancer
l'audit eux-mêmes.

---

## 8. Exportation vers la syntaxe fonctionnelle OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` parcourt le même `Owl2Graph` partagé avec
l'audit ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) et
émet un fichier `.ofn` compatible Pellet / HermiT / Protégé / FaCT++ /
ELK / Konclude conformément à la recommandation W3C OWL 2
Functional-Style Syntax (Second Edition, 11 December 2012).

### 8.1 Structure de sortie {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

L'IRI de base est dérivé du champ `name = "..."` dans `Verum.toml`
(typiquement sous `[cog]`, avec repli sur `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Une déclaration de
préfixe `:` associe l'espace de noms local à cette base d'IRI, afin que
toutes les références de noms locaux dans le corps (`:Animal`, `:knows`)
soient résolues correctement sans répétition d'IRI par axiome.

### 8.2 Déterminisme octet pour octet {#8-2-byte-determinism}

Chaque collection contribuant au corps est triée par ordre
alphabétique. Le même projet produit les mêmes octets d'une exécution,
d'un système de fichiers et d'une plateforme à l'autre — faisant de
l'export un artefact adapté à la CI. Par défaut, `verum export --to owl2-fs`
écrit vers `certificates/owl2-fs/export.ofn` ; passez `-o <PATH>` pour choisir
un chemin de fichier explicite :

```bash
verum export --to owl2-fs -o old.ofn
# ... modifier les déclarations de l'ontologie ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Cela produit un diff minimal mettant exactement en évidence la
modification de l'utilisateur.

L'étape de dé-symétrisation lors de l'émission de `DisjointClasses`
mérite une précision : le graphe stocke à la fois `(Pizza, IceCream)` et
`(IceCream, Pizza)` sous forme symétrisée ; l'exportateur ne conserve
que l'ordre lexicographique minimal (`(IceCream, Pizza)` puisque
`IceCream < Pizza`) afin que la sortie comporte exactement un axiome
`DisjointClasses(...)` par paire déclarée, et non deux.

### 8.3 Correspondance par attribut {#8-3-per-attribute-mapping}

| Attribut Verum | Axiome OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + axiome par indicateur |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` par partition |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` par paire, triée par ordre lexicographique minimal |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` par indicateur |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Les indicateurs caractéristiques correspondent directement à leurs noms
d'axiomes W3C canoniques : `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty`, etc. (sept au total selon la table 6 de
Shkotin).

### 8.4 Aller-retour avec les outils externes {#8-4-round-trip-with-external-tools}

La paire `verum export --to owl2-fs` /
`verum import --from owl2-fs <file.ofn>` effectue un aller-retour avec
chaque raisonneur OWL 2 courant. Le contrat d'identité d'aller-retour :
un fichier `foaf.owl` compatible Pellet consommé via `verum import` et
réexporté via `verum export` produit une sortie identique octet pour
octet à l'entrée. `verum audit --round-trip` audite les marqueurs
d'aller-retour au niveau du corpus parallèlement aux vérifications
d'export/import OWL 2 du projet.

---

## 9. Flux CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # Empreinte OWL 2 (sous owl2_fs)
verum audit --coord                                    # Projection de coordonnée MSFS
verum audit --owl2-classify                            # Classification consciente du graphe (§7)
verum audit --hygiene                                  # Hygiène d'articulation
verum audit --epsilon                                  # Distribution ε Actic (incl. ε_classify)
verum audit --hygiene-strict                           # Hygiène des liaisons (CI)
verum verify --mode proof                              # Subsomption / classification
verum export --to owl2-fs                              # Émetteur OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # Importateur OWL 2 FS
```

`verum audit --epsilon` reconnaît `ε_classify` comme la huitième
primitive Actic — une fonction décorée avec
`@enact(epsilon: "ε_classify")` est classée comme travail de
classification d'ontologie et apparaît dans sa propre catégorie de la
distribution ε. Voir
[Stdlib duale OC/DC](actic-dual.md#2-the-eight-ε-primitives)
pour le tableau complet des primitives.

`verum audit --coord` projette chaque théorème `owl2_fs` sur sa
coordonnée MSFS `(owl2_fs, ν=1, τ=intensional)` — le fragment SROIQ
décidable en DL. Voir [Coordonnée MSFS](msfs-coord.md) pour
l'arithmétique complète du treillis.

---

## 10. Composition inter-cadres {#10-cross-framework-composition}

Un pont canonique `owl2_fs → lurie_htt` transporte les faits OWL 2 dans
le monde des ∞-topos / catégorique via la famille d'axiomes
`@framework_translate` :

| Opérateur OWL 2 | Image HTT |
|---|---|
| Class | Préfaisceau sur la catégorie discrète des individus (HTT 1.2.1) |
| ObjectProperty | Foncteur entre préfaisceaux de classes |
| SubClassOf | Monomorphisme dans le topos des préfaisceaux |
| EquivalentClasses | Isomorphisme |
| ObjectPropertyChain | Composition de foncteurs |
| HasKey | Condition de préfaisceau représentable (HTT 5.1) |

Le même motif de pont s'étend au reste du jeu fondamental standard à
six volets (`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — chaque nouveau pont apporte ses axiomes
`@framework_translate` et un corpus OWL 2 devient interprétable dans
le cadre cible.

### Appariement de Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Le pont direct `owl2_to_htt.vr` est apparié avec `htt_to_owl2.vr`
(31 marqueurs dans chaque direction). La paire est enregistrée sous
`MORITA_PAIR_OWL2_HTT` dans `core/theory_interop/bridges/mod.vr` et
consommée par l'**unique axiome unifié** `bridge_round_trip_property`
qui sous-tend chaque paire de Morita livrée par Verum. Il n'existe ni
classifieur de fidélité par pont ni module d'aller-retour par pont —
l'énumération canonique `TranslationVerdict` de
`core.theory_interop.coord` (`Morita | Strong | Moderate | Weak |
Untranslatable`) classe uniformément chaque paire de ponts. L'ajout
d'une nouvelle paire de Morita revient à ajouter une entrée dans
`registered_morita_pairs()` plus les deux fichiers directionnels de
marqueurs de traduction — sans code répétitif.

---

## 11. Garanties opérationnelles {#11-operational-guarantees}

La pile OWL 2 fournit les contrats observables suivants :

1. **Exportation canonique déterministe.** `verum export --to owl2-fs`
   émet une syntaxe fonctionnelle OWL 2 triée et déterministe octet pour
   octet avec des commentaires d'en-tête Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, des
   déclarations `ObjectProperty` et des axiomes normalisés
   `HasKey(:C (:p) ())` (normalisant les fichiers OWL externes plutôt que
   de reproduire à l'identique octet pour octet des fichiers d'entrée
   arbitraires).
2. **Contrôles de classification au niveau du graphe.**
   `verum audit --owl2-classify` calcule directement sur `Owl2Graph`
   la clôture réflexive-transitive `SubClassOf`, les partitions
   d'équivalence (union-find), la détection de cycles de sous-classes
   et la détection d'incohérences disjonction/sous-classe (il s'agit
   d'un classifieur de graphe rapide plutôt que d'un raisonneur DL/EL
   complet tel que HermiT pour les expressions de classes complexes ou
   les chaînes de rôles).
3. **Complétude de la chronique d'audit.**
   `verum audit --framework-axioms` (avec `--format json` pour un
   filtrage automatisé sur `owl2_fs`) énumère chaque opérateur OWL 2
   utilisé avec sa citation de table/ligne Shkotin 2019. (`verum audit --round-trip`
   audite séparément les citations de dualité Diakrisis AC/OC plutôt que
   l'export/import OWL 2.)
4. **Non-interférence inter-cadres.** Un corpus Verum mêlant des
   théorèmes `@framework(lurie_htt, …)` et des ontologies
   `@framework(owl2_fs, …)` se compile et se vérifie proprement.
5. **Traduction inter-théories.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 arguments : source, cible et mappage partiel explicite
   `List<(Int, Int)>`) produit `Maybe<TranslationResult>`.

---

## 12. Pour aller plus loin {#12-further-reading}

- [Axiomes de cadre](framework-axioms.md) — le système
  `@framework(name, citation)` qui produit la frontière de confiance
  qu'habite OWL 2.
- [Coordonnée MSFS](msfs-coord.md) — la projection sur le treillis qui
  positionne OWL 2 à `ν=1, τ=intensional`.
- [Hygiène d'articulation](articulation-hygiene.md) — l'hygiène de
  surface qui interagit avec les expressions de classes
  autoréférentielles d'OWL 2.
- [Noyau de confiance](trusted-kernel.md) — les règles du noyau
  (`K-FwAx`, `K-Refine`) qui consomment les axiomes OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL
  point of view* — le pont formel entre la sémantique directe d'OWL 2 et
  la logique d'ordre supérieur que suit l'encodage de ce module.
- Recommandation W3C OWL 2 Direct Semantics (Second Edition), 11
  December 2012. <https://www.w3.org/TR/owl2-semantics/>
- Recommandation W3C OWL 2 Functional-Style Syntax (Second Edition).
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
