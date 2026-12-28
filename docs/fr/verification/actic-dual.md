---
sidebar_position: 19
title: "Bibliothèque standard duale OC / DC (Actic)"
description: "Documentation Verum : Bibliothèque standard duale OC / DC (Actic)."
locale: "fr"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/fr/docs/verification/actic-dual"
---

# Centré-objet vs centré-dépendance — la bibliothèque standard duale {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Selon Diakrisis 108.T (dualité de Morita AC/OC), toute articulation
> α possède une actualisation canonique ε(α). Verum fournit la dualité
> comme une couche de bibliothèque standard de première classe : `core.math.*`
> (OC, articulations) et `core.action.*` (DC, actualisations). L'adjonction
> α ⊣ ε est réalisée par la paire `epsilon` / `alpha_of`, avec l'identité
> d'unité imposée par le noyau et l'identité de co-unité attestée à une
> canonisation de jauge près.

---

## 1. La dualité, en bref {#1-the-duality-briefly}

Une **théorie mathématique** peut être présentée de deux manières
complémentaires :

- **Centrée-objet (OC, Object-Centric)** — ce qui *existe* : les objets,
  les morphismes, les axiomes, l'univers du discours.
- **Centrée-dépendance (DC, Dependency-Centric)** — ce qui *est fait* :
  les pratiques, les étapes suivies par un agent, la trace opérationnelle
  d'une dérivation.

Les assistants à la preuve classiques (Coq, Lean, Agda, F\*, …) livrent
le versant OC : théorèmes, types, tactiques. Le versant DC — la trace
indiquant quelle ε-primitive (math, compute, observe, prove, decide,
translate, construct) a été activée pour quelle articulation — est laissé
à l'utilisateur / à l'IDE / à l'outillage. Diakrisis 108.T (le théorème
de dualité de Morita AC/OC) montre que les deux versants sont
catégoriquement équivalents : toute articulation auto-induit une
actualisation canonique, et toute actualisation porte une articulation
unique.

Verum est le premier assistant à la preuve à fournir **les deux** moitiés
de la dualité dans sa bibliothèque standard. Le versant DC permet :

- Un audit par fonction des coordonnées ε (`verum audit --epsilon`).
- Une projection par théorème de la coordonnée MSFS `(Framework, ν, τ)`.
- Un raisonnement compositionnel sur *quelle* ε-primitive a été activée
  à quelle étape d'une chaîne — une granularité inaccessible dans les
  systèmes purement OC.

---

## 2. Les huit ε-primitives {#2-the-eight-ε-primitives}

`core.action.primitives` fournit sept actes primitifs canoniques de
Diakrisis ainsi que l'extension de catalogue `ε_classify` pour la
classification ontologique et les vérifications de subsomption. Tous
huit sont des feuilles du dual Actic :

| Primitive | Nom en surface | Intention Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Raisonnement mathématique pur (intuitionniste, propositions-comme-types). |
| `EpsilonCompute` | `ε_compute` | Évaluation de fonction totale calculable. |
| `EpsilonObserve` | `ε_observe` | Observation en lecture seule d'un état externe. |
| `EpsilonProve` | `ε_prove` | Production d'un témoin de preuve via tactique / re-vérification par le noyau. |
| `EpsilonDecide` | `ε_decide` | Branchement sur un prédicat décidable. |
| `EpsilonTranslate` | `ε_translate` | Traduction d'articulation inter-cadres (extension de Kan). |
| `EpsilonConstruct` | `ε_construct` | Preuve d'existence constructive produisant un témoin. |
| `EpsilonClassify` | `ε_classify` | Classification ontologique / subsomption / vérification d'instance (extension de la surface de vérification). |

Des prédicats classifieurs (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) relèvent chaque primitive vers un Bool afin que le
code utilisateur puisse filtrer par motif sur la *nature* de ε sans
énumérer les huit cas.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Le type Articulation {#3-the-articulation-type}

`core.action.articulation` fournit la projection syntaxique d'une
Articulation — un type enregistrement plat portant le nom du cadre,
la citation et la lignée :

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

L'élément neutre `raw_actic_articulation()` est utilisé par les
actualisations relevées directement depuis une ε-primitive nue — il
capture « ceci est Diakrisis Actic §1 (primitive canonique), aucun
fondement spécifique n'est encore choisi ». `primitive_articulation(p)`
produit l'articulation Actic par primitive ; `articulation_eq(a, b)` est
l'égalité structurelle.

Il s'agit d'une projection *syntaxique* de la notion 2-catégorique de
Diakrisis : une véritable Articulation est un objet de `⟨⟨·⟩⟩` (le
2-champ classifiant `𝔐` des fondements riches, MSFS). L'enregistrement
plat suffit pour l'arithmétique au niveau de la bibliothèque standard ;
la structure 2-catégorique complète vit dans
[`core.theory_interop`](msfs-coord.md).

---

## 4. Actualisations (Enactments) {#4-enactments}

`core.action.enactments` fournit le type Enactment — une suite
d'ε-primitives accompagnée d'un rang d'activation de modalité A, attachée
à l'Articulation qu'elle actualise :

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Constructeurs et opérations élémentaires {#4-1-constructors-and-elementary-operations}

| Opération | Alias canonique Diakrisis | Sémantique |
|---|---|---|
| `primitive_enact(p)` | — | Relève une ε-primitive en un Enactment avec `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Actualisation vide ; rang d'activation 0 ; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Composition séquentielle `a then b`. Les listes d'étapes sont concaténées ; rang d'activation = max ; l'articulation absorbe (brut s'absorbe dans non-brut ; un conflit non-brut retombe sur brut pour signaler un conflit de jauge). |
| `enact_par(a, b)` | — | Composition parallèle `a ‖ b`. Au niveau de la bibliothèque standard, observationnellement identique à `compose` ; conservée comme surface publique distincte afin qu'un futur parallélisme de style CCS puisse se spécialiser sans casser les sites d'appel. |
| `activation(e)` | `activate(e)` | Modalité A appliquée une fois ; incrémente `activation_rank` de 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Itération bornée de la modalité A par un n fini. |
| `is_autopoietic(e)` | — | Prédicat : `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Opération de clôture : `canonicalise(e)` si autopoïétique, sinon `e` inchangé. |

Tant les noms canoniques Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) que les noms historiques Verum
(`compose`, `activation`, `activation_iterate`, `is_autopoietic`) sont
publics et stables ; le code utilisateur peut choisir l'un ou l'autre.

### 4.2 L'adjonction α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

L'adjonction `α ⊣ ε` est réalisée au niveau des *données de base* :

- **L'identité d'unité** `η_α : α ≡ alpha_of(epsilon(α))` est
  **définitionnelle** — le noyau émet une égalité après canonisation.
  La règle de typage `K-Adj-Unit` confère ce statut :

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **L'identité de co-unité** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  est une **2-cellule lâche propre** pour un `e` général —
  `epsilon(alpha_of(e))` est l'auto-actualisation syntaxique de
  l'articulation de `e`, qui ne comporte aucune étape ; un `e` générique
  possède ses propres étapes. Les deux sont *équivalents à jauge près* si
  et seulement si `e` est équivalent à jauge près à son soi syntaxique
  (décidé par `gauge_equivalent`). Lorsqu'ils concordent :

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T énonce la dualité comme une équivalence
(∞, ∞)-catégorique stricte ; la réalisation dans la bibliothèque standard
de Verum est fidèle dans le sens de l'unité (égalité stricte) et lâche
dans le sens de la co-unité (équivalence de jauge). La co-unité lâche
est exactement ce qu'une couche de données de bibliothèque standard peut
attester sans quitter les types du premier ordre — la renforcer vers la
forme stricte exigerait une machinerie de 2-foncteur au niveau du noyau,
dont cette couche reste délibérément à l'écart.

### 4.3 Canonisation de jauge {#4-3-gauge-canonicalisation}

`core.action.gauge` fournit la canonisation qui décide quelles
actualisations sont « identiques à jauge près » :

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` fusionne les séquences d'observations adjacentes
(idempotence de `ε_observe ∘ ε_observe = ε_observe`), préserve
`activation_rank` lorsque `steps` est non vide (réinitialisant
`activation_rank = 0` lorsque `steps` est vide), et préserve
l'articulation. `gauge_equivalent` décide l'équivalence en réduisant
les deux membres à leur forme canonique.

### 4.4 Audit ε {#4-4-ε-audit}

`core.action.verify` fournit l'audit ε opérationnel :

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` vérifie si la coordonnée ε *déclarée* (ce que
l'utilisateur a marqué avec `@enact(epsilon = "ε_prove")`) est cohérente
avec l'actualisation *observée* (la chaîne réelle de primitives
exécutées). Par exemple, déclarer `ε_prove` sans jamais produire de
témoin de preuve donne `TooStrong` ; déclarer `ε_observe` tout en
exécutant une primitive constructive donne `TooWeak`. L'audit est câblé
dans la CLI via `verum audit --epsilon`.

---

## 5. L'annotation `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Trois formes de surface équivalentes :

| Forme | Abaissement |
|---|---|
| `@enact(epsilon: "...")` | argument nommé deux-points ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | argument nommé égal ⇒ même forme `Binary Assign` |
| `@enact("...")` | positionnel ⇒ littéral chaîne nu |

L'analyseur syntaxique `EnactAttr::from_attribute` accepte les trois.
La canonisation accepte à la fois les huit noms de primitives (en
associant les noms de repli ASCII tels que `epsilon_prove` et
`epsilon_decide` à `ε_prove`, `ε_decide`, …) et les coordonnées
ordinales en forme normale de Cantor (`"0"`, `"ω"`, `"ω+k"`, `"ω·n+k"`,
`"ω²"`, `"Ω"`, ainsi que leurs graphies ASCII telles que `"omega"` et
`"omega^2"`).

`verum audit --epsilon` (éventuellement avec `--format json`) parcourt
le projet enraciné dans `verum.toml` et affiche la distribution ε :
combien de déclarations appartiennent à chaque compartiment ε. Les
marqueurs malformés (primitive ou ordinal inconnu, argument manquant)
sont signalés avec la liste des primitives canoniques pour suggérer une
correction.

---

## 6. Recoupement avec la spécification Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

La spécification Diakrisis de la couche DC est structurée en six
chapitres : la primitive duale de base (Ch 02), les sept opérations
canoniques (Ch 03–05), les théorèmes côté Actic (Ch 06), l'argument de
correction (Ch 07–08), et une correspondance vers la bibliothèque
standard Verum (Ch 09). L'implémentation de Verum correspond mot pour mot
au découpage du Ch 09 pour les sept primitives et les noms d'opérations
canoniques ; elle diverge en trois points :

| Aspect | Esquisse Diakrisis | Implémentation Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n est un Ordinal transfini | n est un `Int` fini |
| Sémantique de `enact_par` | « véritable composition parallèle » (style CCS) | observationnellement identique à `compose` (séquentielle) — même trace observable, aucune couche d'ordonnancement CCS |
| Identité de co-unité α ⊣ ε | équivalence (∞, ∞)-catégorique stricte selon 108.T | 2-cellule lâche à canonisation de jauge près |

Ces divergences relèvent d'une stratification délibérée : la couche de
bibliothèque standard fournit autant de la dualité qu'il est possible
d'attester avec des types du premier ordre et une arithmétique finie,
tandis que la couche noyau porte la machinerie pour les formes strictes
et transfinites.

---

## 7. Exemple détaillé — l'actualisation `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Construire une actualisation productrice de preuve sur l'articulation Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // observer le diagramme
        compose(
            primitive_enact(EpsilonMath),   // étape de raisonnement mathématique
            primitive_enact(EpsilonProve),  // produire le témoin
        ),
    );

    // alpha_of renvoie "actic.raw" car la chaîne a été construite à partir de
    // primitives brutes — pour attacher l'articulation Lurie HTT, composer avec
    // epsilon(alpha) :
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Unité de l'adjonction : alpha_of restitue l'articulation à l'identique.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Audit ε : le ε_prove déclaré doit correspondre à la chaîne observée.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

L'exemple illustre les trois couches opérationnelles :

1. **Composition de primitives** — enchaînement séquentiel `then` des
   ε-primitives.
2. **Attachement d'articulation** — `compose(epsilon(α), e)` relève une
   chaîne brute vers une chaîne attachée à un fondement riche spécifique.
3. **Audit** — `verify_epsilon` décide si l'intention déclarée
   (`ε_prove`) est cohérente avec la chaîne observée.

---

## 8. Où chercher dans la bibliothèque standard {#8-where-to-look-in-the-standard-library}

| Surface | Source |
|---------|--------|
| Squelette `core.action.*` — types, constructeurs, parcours | `core/action/` |
| Articulation + paire α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Attribut `@enact` et `verum audit --epsilon` | module `audit` |
| `core.theory_interop` Yoneda / Kan / descente — voir aussi [Coordonnée MSFS](msfs-coord.md) | `core/theory_interop/` |
| Alias canoniques Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Pour aller plus loin {#9-further-reading}

- [Cohérence opérationnelle](coherence.md) — `core/verify/coherence.vr` :
  le protocole porteur `CoherenceCert` qui opérationnalise la dualité AC/OC
  au niveau de la couche de stratégie `@verify(coherent)`. Fournit le témoin
  bidirectionnel α-cert ⟺ ε-cert consommé par `verum audit --coherent`.
- [Audits de cohérence des coordonnées et de correction des cadres](coord-consistency-audit.md)
  — parcours d'audit qui recoupent les citations d'Articulation lors de
  l'audit du corpus.
- [Coordonnée MSFS](msfs-coord.md) — `core.theory_interop` et la
  projection de treillis `(Framework, ν, τ)` qui consomme les
  Articulations.
- [Hygiène d'articulation](articulation-hygiene.md) — la vérification
  d'hygiène en surface qui s'associe à la bibliothèque standard OC/DC au
  niveau des types.
- [Axiomes de cadre](framework-axioms.md) — comment les axiomes
  `@framework(name, citation)` installent des Articulations dans le noyau.

## Surface d'implémentation — modules du noyau {#implementation-surface-kernel-modules}

Le système bidirectionnel α/ε vit dans trois modules du noyau
(voir [la carte des modules du noyau](./kernel-module-map.md) pour la
topologie complète de confiance) :

| Module | Rôle |
|--------|------|
| `verum_kernel::eps_mu` | Machinerie de cohérence de style ε-μ ; fournit les prédicats `check_eps_mu_coherence` (strictement à échec fermé), `check_eps_mu_coherence_with_witness` et `check_eps_mu_coherence_v3_final` (avec enregistrement d'audit) invoqués par les stratégies `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Frontière de confiance pour le `canonicalize` universel de K-Round-Trip. Chaque `admit` `BridgeId` nomme un résultat spécifique de prépublication Diakrisis (paragraphe + numéro de théorème) — p. ex. `BridgeId::ConfluenceOfModalRewrite` cite le théorème 16.10 de Diakrisis. Lorsque la prépublication est résolue et que le résultat atterrit sous forme d'algorithme structurel, l'`admit` correspondant est supprimé et les sites d'appel sont re-vérifiés par rapport au lemme désormais dérivable. |
| `verum_kernel::adjoint_functor` | Paires adjointes L ⊣ R — l'infrastructure catégorique qu'instancie la paire α ⊣ ε. |

La porte `verum audit --bridge-admits` énumère chaque `admit` `BridgeId`
actif (`verum_kernel::round_trip::enumerate_bridge_admits`), exposant le
manifeste des reconnaissances de dette (IOU) par version afin que les
utilisateurs puissent suivre quels résultats de prépublication Diakrisis
sont encore admis par rapport à ceux déchargés. Séparément,
`verum audit --bridge-discharge` parcourt les sites d'appel
`apply kernel_*_strict(args)` et rejoue les appels à arguments littéraux
via `verum_kernel::dispatch_intrinsic`. Voir
[Protocole d'audit](../architecture-types/audit-protocol.md).

- Diakrisis Ch 12-actic — la spécification amont que cette couche
  implémente. Chapitres clés : Ch 02 (la primitive AC et la liste des
  ε-primitives), Ch 04 (le théorème de dualité 108.T), Ch 09 (la
  prescription de correspondance avec la bibliothèque standard Verum que
  ce module suit mot pour mot).
