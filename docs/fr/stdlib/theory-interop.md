---
sidebar_position: 3
title: "Interopérabilité des théories"
description: "Registre de théories, traduction, audit de cohérence et protocole d’échange JSON-RPC."
status: partial
locale: "fr"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/fr/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitives d’échange de théories {#core-theoryinterop-theory-interchange-primitives}

Un module de la bibliothèque standard orienté recherche qui organise, traduit et
audite des **théories représentées formellement** en tant qu’objets dans un
∞-topos. Destiné aux infrastructures de preuve et aux outillages externes
qui doivent échanger ou comparer des théories entre outils
(ponts vers des assistants de preuve, extensions IDE, traducteurs pilotés par LLM).

:::note{title="Chemin de module canonique"}
Importez les API d’interopérabilité des théories depuis `core.theory_interop`
(ou ses sous-modules `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` et `bridges`).
:::

:::caution{title="Public visé"}
Si vous écrivez du code applicatif, vous n’avez pas besoin de ce module.
Si vous construisez un assistant de preuve par-dessus Verum ou si vous
intégrez des raisonneurs automatisés externes, poursuivez votre lecture.
:::

## Structure des modules {#module-layout}

| Module | Opérations |
|---|---|
| `core` | Charger des théories, traduire des affirmations, vérifier la cohérence et auditer les dépendances |
| `protocol` | Répartir les requêtes et encoder les résultats JSON |
| `coord` | Résoudre des cadres publiés vers des coordonnées |
| `congruence_closure` | Décider l’égalité entre termes avec symboles de fonction non interprétés |
| `bridges` | Traduire entre représentations de théories prises en charge |

## Pile architecturale {#architecture-stack}

`core.theory_interop` est la **couche applicative** d’une pile mathématique bien plus vaste
située sous [`math`](/fr/docs/stdlib/math). L’appelant dispose d’une
API en une ligne ; la théorie des catégories reste hors du site d’appel.

La séparation est délibérée. `core/math/` est le foyer canonique des
primitives mathématiques et est réutilisable de partout ; ce module constitue
la surface utilisateur étroite dédiée à l’interopérabilité des théories. Les autres composants
bâtis sur `core/math/` — vérification, métathéorèmes de correction du noyau,
logique de séparation — n’ont pas à payer le coût d’importation d’un serveur JSON-RPC ou d’un
registre de ponts.

```
Couche applicative Theory-interop (ce module)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — serveur JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Fondation mathématique (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory et couverture finie d’affirmations
 ├── infinity_topos.vr  — ∞-topos, descente, violations de cohérence
 ├── kan_extension.vr   — Lan/Ran, catégories comma, obstruction
 ├── quantum_logic.vr   — états épistémiques quantiques, matrices de densité
 ├── giry.vr            — monade de Giry, oracle LLM
 ├── cohesive.vr        — modalités cohésives (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, extension cognitive
 └── hott.vr            — HoTT cubique, types de chemins, équivalences
```

## Démarrage rapide {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Types fondamentaux {#core-types}

### Registre {#registry}

`new_registry()` retourne un registre vide. `list_theories(&registry)` retourne
les noms dans l’ordre de chargement. `find_theory(&registry, &name)` retourne une entrée
empruntée lorsque ce nom est présent. `load_theory` retourne `None` pour un nom vide ou
déjà enregistré. Le chargement réussi suivant reçoit le descripteur suivant.

### `LoadedTheory` {#loadedtheory}

`handle()` identifie l’entrée. `claim_count()` compte les énoncés et
`dependency_count()` compte les arêtes orientées individuelles. `snapshot()` retourne
un graphe possédé pour des opérations telles que la propagation de statut.

### Chargement {#loading}

`Theory.new(name)` crée un graphe d’affirmations nommé vide. `add_claim(claim)`
accepte chaque identifiant d’affirmation non vide une seule fois. Les identifiants conservent leur ordre
d’insertion, ce qui définit les indices utilisés dans un mappage d’affirmations. `add_dependency(source,
target)` enregistre une arête d’une affirmation connue vers un prérequis. Il refuse
les cibles vides et les arêtes en double. Il conserve une cible manquante pour l’auditeur.

## Traduction {#translation}

### `TranslationResult` {#translationresult}

Chaque cible occupe une place dans le résultat. `optimistic_rank(index)` retourne le
statut le plus fort parmi les affirmations qui y sont mappées. `conservative_rank(index)`
retourne le plus faible. Les deux retournent `None` si la cible n’a aucune contribution ou si
l’indice est hors bornes. `target_count()` inclut les cibles non mappées.

Pour une cible mappée, l’obstruction est la distance absolue entre les rangs
de statut conservateur et original, divisée par le maximum de un et
du rang original, plafonnée à un. Une cible non mappée contribue pour un.
`quality()` vaut un moins l’obstruction moyenne. Une cible vide a une
qualité de un.

### Opérations {#operations}

`translate(&source, &target, &mapping)` retourne `Some(result)` pour une fonction partielle
valide. Chaque paire relie un indice source à un indice cible.
Plusieurs sources peuvent être mappées vers une même cible. Une source répétée ou un indice
hors bornes retourne `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` enregistre également
la correspondance pour les vérifications de cohérence. Un appel réussi remplace
la correspondance précédente pour cette paire ordonnée. Un mappage invalide
laisse l’enregistrement précédent disponible.

## Cohérence {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` rapporte le verdict. `coherence_quality(&result)`
rapporte la qualité globale. Un résultat obstrué expose également
`violation_count()` et `obstruction_severity()`.

### Opérations {#operations-1}

`check_coherence(&registry, &pairs)` examine les traductions enregistrées pour
les paires ordonnées de noms de théories fournies. Les enregistrements manquants produisent des violations.
Pour une paire composable, il vérifie que les affirmations mappées peuvent se poursuivre dans la
théorie suivante. Lorsqu’une traduction directe existe, il compare les cibles réelles
des affirmations et l’écart entre les traductions directe et composée.

## Audit {#auditing}

`audit_theory(&mut theory)` propage les statuts à travers le graphe d’affirmations.
Une affirmation ayant un prérequis plus faible peut être rétrogradée. Le résultat rapporte le
nombre de changements de statut, les cycles de dépendances détectés et les références pendantes,
ainsi que les nombres d’affirmations et d’arêtes. L’opération RPC audite un instantané possédé.
`audit_meta()` audite le graphe intégré à trois affirmations.

## Protocole JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Types d’enveloppe {#envelope-types}

Construisez une requête avec `JsonRpcRequest.new(id, method, params)`. L’identifiant est
un entier et les paramètres sont un texte d’objet JSON. La réponse préserve
l’identifiant. Les réponses réussies portent le texte JSON dans `result()`. En cas d’échec,
`error_code(&response)` retourne le code numérique.

### Enregistrements de paramètres typés {#typed-parameter-records}

Le décodeur lit un document JSON complet et refuse les clés d’objet décodées
en double. Un corps de chargement contient les tableaux optionnels `claims` et `dependencies`.
Une affirmation fournit son `id` unique, `claim_type`, le texte `content`
et `status` en utilisant les noms de variantes de `core.math.epistemic`. Chaque
dépendance est une paire d’identifiants d’affirmation. Une table de traduction contient des paires
d’indices entiers. Une requête de cohérence contient des paires de noms de théories.
Un corps ou un tableau de paires peut également être fourni sous forme de chaîne encodée en JSON.

### Serveur {#server}

`new_server()` retourne un serveur vide. `handle_request(&mut server, request)`
(également réexporté à la racine parapluie sous le nom `serve_request`)
consomme une requête et retourne sa réponse. Une affirmation, un mappage ou une
dépendance mal formé produit l’erreur `-32602` avant que le serveur ne publie le nouvel état.
Charger un nom existant est également une erreur. Une théorie inconnue produit
`1001`. Une requête de cohérence sans traduction enregistrée produit
`1002`. Les méthodes inconnues produisent `-32601`.

### Catalogue des méthodes {#method-catalogue}

| Méthode | Paramètres | Résultat |
|---|---|---|
| `theory/list` | Objet | Noms des théories enregistrées dans l’ordre de chargement |
| `theory/load` | `name`, `body` | Nom enregistré et descripteur |
| `theory/audit` | `theory` | Compteurs, changements de statut, nombres de cycles et de références pendantes, santé |
| `claim/translate` | `source`, `target`, `map` optionnel | Compteurs d’extension, obstruction moyenne et maximale, qualité |
| `theory/coherence` | `pairs` | Verdict de cohérence et qualité globale ou sévérité |
| `meta/audit` | Objet | Résultat d’audit intégré |

## Exemple {#example}

Une requête de chargement peut porter un objet JSON ordinaire comme corps.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Ponts inter-cadres (`bridges/`) {#cross-framework-bridges-bridges}

Traductions concrètes entre cadres externes nommés. Chaque
pont est un artefact porteur enregistré avec des marqueurs
`@framework(...)` et audité par
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — paire de Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

La **paire équivalente de Morita** entre la sémantique directe OWL 2 et la théorie des topos supérieurs (HTT).
Le pont direct (`owl2_to_htt.vr`) associe
chaque opérateur OWL 2 à son image catégorielle dans HTT
(préfaisceaux / monomorphismes / paires adjointes / catégories de foncteurs) ;
le pont inverse (`htt_to_owl2.vr`) associe chaque image HTT
à sa pré-image OWL 2. **31 marqueurs dans chaque direction**, appariés
1-à-1.

**Entrée unique dans le registre.** La paire est enregistrée dans
`bridges/mod.vr` sous le nom `MORITA_PAIR_OWL2_HTT`, consommant
l’enregistrement unifié `MoritaBridgePair` qui capture chaque paire de ponts
livrée par Verum. Il n’existe ni classifieur `Fidelity` par pont
ni module aller-retour par pont : l’énumération canonique
`TranslationVerdict` de `core.theory_interop.coord`
classifie chaque paire uniformément, et un unique axiome
`bridge_round_trip_property` étaye l’assertion de correction
de chaque paire.

**Assertion de correction.** Traduction fidèle selon W3C OWL 2 Direct
Semantics §5.6 — aucune hypothèse de monde clos n’est silencieusement
injectée. L’équivalence de Morita est structurellement garantie par
l’appariement unifié des marqueurs et l’unique axiome
`bridge_round_trip_property` qui étaye chaque paire
enregistrée.

**Renvois croisés :**

- [Vérification → intégration OWL 2](/fr/docs/verification/owl2)
  — la pile OWL 2 complète.
- [Livre de recettes → raisonnement OWL 2](/fr/docs/cookbook/owl2-reasoning)
  — démonstration de bout en bout de style Pizza.
- [Paquet de cadre `owl2_fs`](/fr/docs/verification/framework-axioms)
  — l’inventaire des axiomes de cadre.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Le pont opère sur les enregistrements `Articulation` et `Enactment` de
`core.action`. `translate(articulation)` crée un enactment contenant
l’articulation fournie. `inverse(enactment)` retourne cette articulation
stockée, en préservant son cadre, sa citation et sa lignée.

`canonicalize(articulation)` retourne son entrée. `decide_gauge_on_fragment`
compare des articulations canonicalisées et retourne un `GaugeDecision`
constructif (`Equivalent { canonical_rep }` ou
`Distinct { left_normal, right_normal }`). Le prédicat de jauge
`gauge_verdict_for(&left, &right)` accepte deux articulations et retourne
`GaugeVerdict.SemiDecidable` pour chaque paire. Le module définit également
les enregistrements témoins `RoundTripCertificate`, `Sigma1Certificate` et
`UndecidabilityReduction`, ainsi que les axiomes du cadre Diakrisis sur ces
types. `bridges/mod.vr` enregistre à la fois `MORITA_PAIR_OC_DC` et
`MORITA_PAIR_OWL2_HTT` dans `registered_morita_pairs()`.

---

## Coordonnée MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` retourne un `MsfsCoord` contenant le nom de son cadre,
un ordinal ν et le booléen τ. Un τ vrai s’affiche comme intensionnel
et un τ faux s’affiche comme extensionnel. Le nom du cadre détermine la
coordonnée. Deux articulations ayant le même cadre et des citations
différentes ont la même coordonnée.

| Cadre | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensionnel |
| `petz_classification` | 2 | extensionnel |
| `arnold_catastrophe` | 2 | intensionnel |
| `owl2_fs` | 1 | intensionnel |
| `lurie_htt` | ω | intensionnel |
| `connes_reconstruction` | ω | extensionnel |
| `baez_dolan` | ω + 1 | intensionnel |
| `schreiber_dcct` | ω + 2 | intensionnel |
| Tout autre nom de cadre | 0 | intensionnel |

`Ordinal` stocke un coefficient entier de ω et un décalage fini.
`ord_omega_times_plus(n, k)` construit ω·n + k. `ord_lt` compare d’abord le
coefficient puis le décalage. `theorem_coord` conserve les noms de cadres
dans l’ordre d’entrée et prend le plus grand ordinal. Son τ est intensionnel
lorsque chaque entrée est intensionnelle. Une entrée vide a un ordinal nul et un
τ intensionnel.

`verdict_of(obstruction)` classifie la traduction selon son score d’obstruction.
`verdict_admits` accepte les quatre premiers verdicts du tableau.

| Obstruction | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Supérieure à 0 jusqu’à 0.05 | `Strong` |
| Supérieure à 0.05 jusqu’à 0.20 | `Moderate` |
| Supérieure à 0.20 jusqu’à 0.50 | `Weak` |
| Supérieure à 0.50 | `Untranslatable` |

---

## Fermeture par congruence (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Une machinerie de fermeture par congruence fondée sur union-find pour le fragment
d’égalité des théories importées. Utilisée par le chemin de rejeu SMT lorsque
la base de confiance doit reconnaître des égalités structurelles extraites
de l’objet de preuve du prouveur externe. L’implémentation repose sur
le graphe d’équivalence (E-graph) standard de style Nelson-Oppen et les représentants
de quotient.

---

## Statut {#status}

| Fichier | Statut | Notes |
|---|---|---|
| `core.vr` | **non documenté** | complet : load / translate / check_coherence / audit — aucune suite de conformité dans `core-tests/` |
| `protocol.vr` | **non documenté** | six méthodes JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — aucune suite de conformité dans `core-tests/` |
| `congruence_closure.vr` | **non documenté** | union-find + règle de congruence + saturation — aucune suite de conformité dans `core-tests/` |
| `coord.vr` | **non vérifié** | registre complet + résolveur de coordonnées ordinales — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complet** / mixte | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) couvre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` et `registered_morita_pairs()` ; `htt_to_owl2` couvre le fragment décidable en logique de description sans ∞-groupoïdes |

## Voir aussi {#see-also}

- **[math → infinity_topos](/fr/docs/stdlib/math)** — les constructions
  d’∞-topos sous-jacentes.
- **[math → kan_extension](/fr/docs/stdlib/math)** — la traduction fonctorielle
  préservant les théorèmes.
- **[proof](/fr/docs/stdlib/proof)** — certificats de preuve pour les théorèmes
  traduits.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — comment les
  théorèmes traduits par interopérabilité deviennent des déclarations `theorem` Verum.
- **[Vérification → MSFS coord](/fr/docs/verification/msfs-coord)** —
  la machinerie opérationnelle de cohérence des coordonnées.
- **[Vérification → OWL 2](/fr/docs/verification/owl2)** — le versant OWL 2
  du pont `owl2_to_htt`.
- **[Vérification → actic-dual](/fr/docs/verification/actic-dual)** —
  la dualité AC/OC réalisée par `oc_dc_bridge`.
