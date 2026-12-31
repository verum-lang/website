---
sidebar_position: 3
title: "Interopérabilité des théories"
description: "Registre de théories, traduction par extension de Kan, audit de cohérence de descente, protocole d'échange JSON-RPC, coordonnées MSFS, fermeture de congruence de Nieuwenhuis-Oliveras et ponts de Morita inter-cadres."
status: partial
status_detail: "Les tests de conformité sous l’interpréteur réussissent sur l’ensemble des 5 sous-modules de core-tests/theory_interop : bridges est complete (oc_dc_bridge disposant de sa propre suite partielle), tandis que core, protocol, congruence_closure, coord et coord_ordinal bénéficient d’une couverture partielle ; la parité AOT native et les suites MsfsCoord/MsfsTheoremCoord sont suivies séparément."
locale: "fr"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/fr/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitives d’échange de théories {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` organise, traduit et audite des **théories représentées
formellement** en tant qu’objets dans un ∞-topos. Il est destiné aux
infrastructures de preuve et aux outillages externes (ponts vers des assistants
de preuve, extensions IDE et traducteurs assistés par LLM) qui échangent ou
comparent des théories formelles entre systèmes.

- **Couche d’anneaux :** Anneau 5 (`domain`) dans `core/rings.toml` ; le
  sous-module léger en dépendances `core.theory_interop.coord` réside plus bas
  dans l’**Anneau 3 (`runtime`)** afin que `core.math.frameworks.registry` et
  les outils d’audit puissent résoudre des coordonnées sans importer toute la
  couche ∞-topos ni le serveur JSON-RPC.
- **Chemin d’importation :** `core.theory_interop` (sous-modules `core`,
  `protocol`, `coord`, `congruence_closure` et `bridges`).

:::caution{title="Public visé"}
Si vous écrivez du code applicatif ordinaire, vous n’avez pas besoin de ce
module. Si vous construisez des outils de vérification, des ponts vers des
assistants de preuve ou des services automatisés de comparaison de théories
par-dessus Verum, poursuivez votre lecture.
:::

## Organisation du module {#module-layout}

| Sous-module | Anneau | Opérations |
| --- | --- | --- |
| `core.theory_interop.core` | Anneau 5 | Charger des théories, traduire des assertions (manuellement ou avec oracle), vérifier la cohérence de descente, auditer les graphes de dépendances et classer les verdicts |
| `core.theory_interop.protocol` | Anneau 5 | Types filaires JSON-RPC 2.0, analyseurs de paramètres typés, serveur à état et répartiteur de méthodes |
| `core.theory_interop.coord` | Anneau 3 | Classification des verdicts d’obstruction (`TranslationVerdict`), algèbre d’ordinaux dénombrables `Ordinal` et coordonnées MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Anneau 5 | Fermeture de congruence de Nieuwenhuis–Oliveras sur des DAG finis de termes clos |
| `core.theory_interop.bridges` | Anneau 5 | Registre de ponts de Morita inter-cadres (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) et marqueurs directionnels de traduction |

## Pile architecturale {#architecture-stack}

`core.theory_interop` constitue la **couche applicative** au-dessus du
fondement mathématique dans [`core.math`](/fr/docs/stdlib/math). Les autres
consommateurs de `core.math` — vérification, méta-théorèmes de sûreté du noyau
et logique de séparation — ne paient pas le coût d’importation d’un serveur
JSON-RPC ou d’un registre de ponts.

```text
Couche applicative theory-interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — serveur JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Anneau 3)
 ├── congruence_closure.vr — fermeture de congruence sur termes clos de Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, registre MoritaBridgePair
        │
        ▼
Fondement mathématique (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagation de statut
 ├── infinity_topos.vr  — ∞-topos, descente, violations de cohérence
 ├── kan_extension.vr   — Lan/Ran, catégories virgules, obstruction
 ├── quantum_logic.vr   — états épistémiques quantiques, matrices de densité
 ├── giry.vr            — monade de Giry, LlmOracle, sample_above
 ├── cohesive.vr        — modalités cohésives (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, extension cognitive
 └── hott.vr            — HoTT cubique, types de chemins, équivalences
```

## Choisir un sous-module d’interopérabilité des théories {#choosing-a-theory-interop-submodule}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Charger des graphes d’assertions, exécuter des traductions manuelles ou assistées par oracle, vérifier la cohérence de descente et auditer les cycles/liens pendants | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Exposer le registre de théories, la traduction, l’audit et les contrôles de cohérence sur une frontière JSON-RPC 2.0 stricte | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Résoudre les coordonnées MSFS `(framework, ν, τ)`, comparer des ordinaux dénombrables ou classer les verdicts d’obstruction à l’Anneau 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Décider l’égalité de termes clos sur des DAG finis avec terminaison garantie | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Inspecter les registres bidirectionnels de ponts de Morita (`OC ↔ DC`, `OWL 2 ↔ HTT`) ou exécuter des décisions de jauge constructives | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Utiliser les primitives mathématiques sous-jacentes ou la décharge autonome de preuves du noyau sans JSON-RPC ni ponts | [`core.math`](/fr/docs/stdlib/math), [`core.proof`](/fr/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Démarrage rapide {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Opérations fondamentales (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registre et chargement de théories {#registry-and-theory-loading}

`new_registry()` retourne un `TheoryRegistry` vide. `list_theories(&registry)`
retourne les noms enregistrés dans l’ordre de chargement. `find_theory(&registry,
&name)` retourne `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)`
retourne `Maybe.None` pour un nom vide ou en double sans consommer de
descripteur ; chaque théorie acceptée reçoit le prochain descripteur entier
séquentiel à partir de `1`.

`Theory.new(name)` crée un graphe d’assertions nommé vide. `add_claim(claim)`
accepte chaque identifiant d’assertion non vide une seule fois dans l’ordre
d’insertion (ce qui définit les indices entiers utilisés dans les mappages
d’assertions). `add_dependency(source, target)` enregistre une arête de
prérequis depuis une assertion connue, en refusant les cibles vides et les
arêtes dupliquées tout en conservant les cibles manquantes afin que l’auditeur
puisse les signaler comme références pendantes.

| Type / Fonction | Signature | Sémantique |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Registre en mémoire des théories chargées et des traductions enregistrées |
| `new_registry` | `fn() -> TheoryRegistry` | Crée un registre vide (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Méthodes : `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Enregistre un nom de théorie unique et non vide |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Emprunte une entrée de théorie enregistrée par nom |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Noms enregistrés dans l’ordre d’admission |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` ssi un enregistrement de traduction existe pour `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Valide et enregistre (ou remplace atomiquement) un mappage d’assertions ; les mappages invalides préservent tout enregistrement antérieur |

### Traduction et mappage assisté par oracle {#translation-and-oracle-assisted-mapping}

Chaque assertion cible reçoit un emplacement dans `TranslationResult`.
`optimistic_rank(index)` retourne le rang de statut source le plus fort mappé
vers cette cible, et `conservative_rank(index)` retourne le plus faible (les deux
retournent `Maybe.None` pour les cibles non mappées ou les indices hors plage).
`target_count()` compte toutes les assertions cibles, y compris celles non
mappées.

Pour chaque cible mappée, l’obstruction locale vaut
`min(|conservative - original| / max(original, 1), 1.0)`. Chaque cible non
mappée contribue `1.0`. `quality()` vaut `1.0 - average_obstruction()`, et une
théorie cible vide possède une qualité de `1.0`.

| Type / Fonction | Signature | Sémantique |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Correspondance stockée entre deux théories nommées |
| `TranslationResult` | Méthodes : `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Bornes de statut par cible et statistiques agrégées d’obstruction |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Évalue une fonction partielle de paires `(source_idx, target_idx)` ; retourne `Maybe.None` en cas d’indices sources répétés ou d’indices hors plage |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Interroge `sample_above(oracle, &ctx, confidence)` pour chaque assertion source à l’aide d’un `ContextEmbedding` dérivé de l’identifiant d’assertion, résout les identifiants d’assertions cibles correspondants, ignore les entrées hors vocabulaire ou à faible confiance, et délègue à `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Classe `result.average_obstruction()` via `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` pour tout verdict autre que `TranslationVerdict.Untranslatable` |

### Vérification de cohérence {#coherence-checking}

`check_coherence(&registry, &pairs)` inspecte les traductions enregistrées pour
les paires ordonnées de noms de théories fournies. Les enregistrements manquants
produisent des violations ; pour les paires composables, elle vérifie que les
assertions mappées se poursuivent dans la théorie suivante et compare les
traductions directes aux traductions composées ainsi qu’aux déviations.

`CoherenceResult` implémente `Display` et `Debug` (`Eq` est volontairement omis
car `Obstruction` porte une `List<CoherenceViolation>`).

| Type / Fonction | Signature | Sémantique |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Méthodes : `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Contrôle de cohérence de descente sur les traductions enregistrées |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` pour `Coherent`, `false` pour `Obstruction` (même si `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Retourne `global_quality` lorsque `Coherent`, ou `max(0.0, 1.0 - severity)` lorsque `Obstruction` |

### Audit des dépendances (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propage les statuts à travers le graphe
d’assertions (déclassant les assertions dont les prérequis ont des statuts plus
faibles) et parcourt le graphe de façon itérative pour détecter les cycles et
les références pendantes. La santé est calculée comme
`1.0 - min(total_issues / claim_count, 1.0)` (ou `1.0` lorsque
`claim_count == 0`). `audit_meta()` audite la méta-théorie intégrée à trois
assertions `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Méthodes d’accès sur `AuditResult` (dont les champs sont privés au module) : `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` et `health(&self) -> Float`.

Théorèmes formels internes prouvés (`@verify(formal)`, `proof by auto`,
privés au module dans `core.theory_interop.core`) : `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` et `zero_obstruction_exact`.

## Protocole filaire JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Types d’enveloppe et assistants de réponse {#envelope-types-and-response-helpers}

| Type / Fonction | Signature / Champs | Sémantique |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(champs privés)* | Constructeur `JsonRpcRequest.new(id, method, params)` ; `id = -1` marque les notifications |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(champs privés)* | Accesseurs `id(&self) -> Int`, `result(&self) -> Maybe<Text>` ; exactement un seul de `result` ou `error` est renseigné |
| `JsonRpcError` | `{ code: Int, message: Text }` *(champs privés)* | Implémente `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Constructeur pratique assignant `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` ssi `resp.result` vaut `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` ssi `resp.error` vaut `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Retourne le code d’erreur numérique, ou `0` lorsqu’aucune erreur n’est présente |

### Enregistrements de paramètres typés et analyseurs {#typed-parameter-records-and-parsers}

Les décodeurs de paramètres analysent un document JSON complet via une analyse
JSON stricte (`core.encoding.json.parse_strict`) et rejettent les clés d’objet
en double, les champs inconnus dans les corps de théories ou les identifiants
vides. Un `body` de chargement ou un tableau de paires (`map` / `pairs`) peut
être passé soit directement en JSON, soit imbriqué sous forme de chaîne encodée
en JSON.

| Enregistrement | Champs | Fonction d’analyse |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(champ privé)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — attend `name` et `body` (`claims` et/ou `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(champs privés)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — attend `source`, `target` et `map` optionnel |
| `AuditParams` | `{ theory_name: Text }` *(champ privé)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — attend `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(champ privé)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — attend `pairs` |

Chaque objet assertion dans `body.claims` doit porter exactement quatre champs :
`id`, `claim_type` (un nom de variante de `ClaimType`), `content` et `status`
(un nom de variante de `EpistemicStatus`).

### Serveur et catalogue de méthodes {#server-and-method-catalogue}

`new_server()` retourne un `TheoryInteropServer` vide.
`handle_request(&mut server, req)` (encapsulée par `serve_request`, qui est
réexportée à la racine chapeau `core.theory_interop`) répartit une requête et
retourne sa réponse.

| Méthode | Paramètres | Résultat JSON en cas de succès |
| --- | --- | --- |
| `theory/list` | Objet JSON (`{}`) | Tableau des noms de théories enregistrées dans l’ordre de chargement |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, compteurs (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) et `health` (audite un instantané possédé) |
| `claim/translate` | `source`, `target`, `map` optionnel | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` ou `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Objet JSON (`{}`) | Résultat d’audit intégré de `T_meta` |

**Codes d’erreur retournés par le répartiteur :**

| Code | Signification |
| --- | --- |
| `-32601` | Méthode inconnue |
| `-32602` | Paramètres invalides ou mal formés, nom de théorie en double ou mappage d’assertions hors plage |
| `1001` | Théorie nommée introuvable dans le registre |
| `1002` | La paire de théories demandée n’a aucune traduction enregistrée lors de `theory/coherence` |

Exemple de charge utile de paramètres `theory/load` :

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Ponts inter-cadres (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` enregistre des paquets de marqueurs de traduction
directionnels en tant qu’entrées unifiées `MoritaBridgePair` auditées par
`verum audit --bridge-discharge`.

| Élément | Signature / Valeur | Sémantique |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Enregistrement de métadonnées pour une paire de ponts bidirectionnelle |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` ssi `pair.verdict` vaut `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Délègue à `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` ssi `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Assertion générique de sûreté affirmant un appariement équilibré et un aller-retour admissible |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, marqueurs `1` / `1` | Paire de Morita AC/OC enregistrée |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, marqueurs `31` / `31` | Paire de Morita OWL 2 ↔ HTT enregistrée pour le fragment décidable DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Retourne `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` et `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Le pont direct (`owl2_to_htt.vr`) projette les opérateurs de sémantique directe
OWL 2 (`core.math.frameworks.owl2_fs`) vers les images catégorielles HTT de
Lurie (préfaisceaux, monomorphismes, paires adjointes, limites/colimites et
foncteurs enrichis), et le pont inverse (`htt_to_owl2.vr`) projette ces images
HTT en retour vers les pré-images OWL 2 pour le fragment décidable DL. Les deux
ponts déclarent **31 axiomes publics appariés de traduction** correspondant à
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) répartis
sur six strates : 5 axiomes de niveau classe, 6 axiomes de propriété d’objet,
8 axiomes de drapeaux caractéristiques, 7 axiomes d’expression de classe,
2 axiomes d’individu et 3 axiomes de propriété de données (`DataProperty`,
`DataSomeValuesFrom` et `DataAllValuesFrom`).

Chaque axiome dans `owl2_to_htt.vr` comme dans `htt_to_owl2.vr` est paramétré
par témoins sur le protocole `Interpretation` d’OWL 2 et les expressions sources
avec des clauses `ensures` non vacuitaires conditionnées par `Interpretation`.

:::note{title="Portée du fragment OWL 2 ↔ HTT"}
L’équivalence de Morita est fidèle pour le fragment de sémantique directe
OWL 2 DL sans injecter d’hypothèse de monde clos ; les objets HTT supérieurs
hors du fragment décidable DL ne sont qu’approximés.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Opère sur `Articulation` et `Enactment` depuis `core.action` :

| Élément | Sorte / Signature | Sémantique |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Adjoint à gauche `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Adjoint à droite `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Représentant canonique identité sur le fragment courant |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Témoin constructif d’équivalence/séparation |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Compare constructivement des articulations canonicalisées |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Classification opérationnelle de décidabilité |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Retourne actuellement `GaugeVerdict.SemiDecidable` de façon conservatrice pour toute paire |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Enregistrements témoins | Témoins structurés pour les axiomes du chapitre 16 de Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Coordonnées MSFS et algèbre d’ordinaux (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` encode les ordinaux dénombrables de la forme `ω · n + k` inférieurs à
`ε_0` à l’aide de `{ public omega_coefficient: Int, public finite_offset: Int }`, ordonnés
lexicographiquement. Les deux composantes doivent être positives ou nulles ; les
constructeurs conservent les entrées `Int` brutes à des fins de diagnostic,
tandis que les paires négatives invalides n’ont ni ordre ordinal ni étiquette
valide.

| Fonction | Signature | Sémantique |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinal fini `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Ordre strict lexicographique (`omega_coefficient` puis `finite_offset`) ; `false` si l’un des opérandes possède une composante négative |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Égalité structurelle composante par composante (y compris pour les paires invalides) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Maximum lexicographique ; propage un opérande invalide si l’un des deux côtés est invalide |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` ssi `o` est valide et `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` ssi `o` est valide et `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Rend `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, etc., ou `"invalid"` lorsque l’une des composantes est négative |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` et `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Les déclarations de coordonnées distinguent la provenance de l’étiquette
`(ν, τ)` d’un cadre (`tau == true` pour intensionnel, `false` pour
extensionnel) au lieu de fabriquer une étiquette de repli pour les cadres
inconnus :

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — une étiquette de
  coordonnée `(ν, τ)` valide.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — associe un nom de
  cadre à sa provenance (`msfs_coord(framework, ordinal, tau)` construit une
  entrée `MsfsCoordOrigin.Supplied` ; `coord_of(articulation)` recherche le
  cadre de l’articulation dans le catalogue intégré).
- Accesseurs : `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (renvoie `Maybe.None` pour
  `Unregistered`, `MetaClassifier` ou des ordinaux négatifs invalides fournis),
  `coord_as_text(c) -> Text` et `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` préserve le même `MsfsCoord` (vérifié par
  `auto_induced_epsilon_coord_preserves(c)`).

| Cadre | Origine / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (étiquette non applicable) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | extensionnel (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | extensionnel (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensionnel (`true`) |
| `petz_classification` | `Catalogue(2)` | extensionnel (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensionnel (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensionnel (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | extensionnel (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensionnel (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensionnel (`true`) |
| Tout autre nom de cadre | `Unregistered` (`coord_label` renvoie `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
agrège les dépendances multi-cadres d’un théorème via
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` et les rend via
`theorem_coord_as_text(t)` :

- `dependency_coords(t) -> List<MsfsCoord>` renvoie les coordonnées en entrée
  dans l’ordre (y compris les répétitions et la provenance).
- `dependency_label(t) -> Maybe<MsfsLabel>` renvoie `Maybe.Some` avec le
  maximum ordinal (`ord_max`) et la conjonction de `tau` sur toutes les entrées
  lorsque `coords` est non vide et que chaque dépendance possède une
  `coord_label` valide ; des entrées vides ou toute dépendance sans étiquette
  ou invalide produisent `Maybe.None`. Ce repli calcule une borne supérieure de
  dépendance et n’établit jamais un minimum de jugement
  (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable` ;
implémente `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`) classe un
score d’obstruction via `verdict_of(obstruction: Float)`. `verdict_as_text` rend
les étiquettes minuscules (`"morita"`, `"strong"`, `"moderate"`, `"weak"`,
`"untranslatable"`), et `verdict_admits` retourne `true` pour toute variante
sauf `Untranslatable`.

| Obstruction | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Fermeture de congruence (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implémente la procédure de fermeture de
congruence sur termes clos de **Nieuwenhuis–Oliveras** au-dessus de
`core.collections.union_find.UnionFindInt`. La complétion de Knuth–Bendix est
volontairement évitée car elle peut diverger ; la fermeture de congruence par
table de signatures sur un DAG fini de termes clos termine toujours en au plus
`O(|terms|)` tours (chaque tour hache des signatures de termes non constants
`"symbol|c0,c1,..."` en `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Référence d’API {#api-reference}

| Type / Fonction | Signature / Champs | Sémantique |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(champs privés)* | Nœud dans un DAG de termes clos indexé par entiers (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Construit un terme et met `arity` en cache |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` ssi `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Égalité syntaxique avant fermeture sur `symbol`, `arity` et `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(champs privés)* | Égalité en entrée `lhs ≡ rhs` sur des identifiants de termes |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Construit une équation |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(champs privés)* | Univers fini complet de termes et équations à fermer |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Construit un ensemble d’équations |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(champs privés)* | Classes d’équivalence finales et nombre d’itérations jusqu’au point fixe |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Initialise `UnionFindInt` avec `eqs.equations` et itère les fusions de table de signatures jusqu’au point fixe |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Identifiant du représentant canonique de la classe d’équivalence de `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` ssi `t1_id` et `t2_id` partagent un représentant |

Axiomes de frontière de confiance `@framework(diakrisis, ...)` dans
`congruence_closure.vr` : `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` et
`gauge_decidability_via_congruence_closure`.

### Exemple : dériver `f(a) ≡ f(b)` depuis `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) couvre `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` et les auxiliaires de verdict |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) couvre les analyseurs de paramètres JSON-RPC 2.0, les six méthodes serveur et les chemins d’erreur `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) couvre les constructeurs `Term`, l’égalité syntaxique, la propagation de congruence de Nieuwenhuis–Oliveras et la convergence vers le point fixe |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) et `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) réussissent sous l’interpréteur ; les suites `MsfsCoord` / `MsfsTheoremCoord` sont suivies séparément |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) couvre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` et `registered_morita_pairs()`, et [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) couvre `translate`, `inverse`, `canonicalize` et `decide_gauge_on_fragment` ; `htt_to_owl2` est fidèle sur le fragment décidable DL avec 31 marqueurs inverses paramétrés par témoins appariés 1 à 1 avec `owl2_to_htt` |

## Voir aussi {#see-also}

- **[Stdlib → math](/fr/docs/stdlib/math)** — les constructions sous-jacentes d’∞-topos, d’extension de Kan, épistémiques et de Giry.
- **[Stdlib → action](/fr/docs/stdlib/action)** — types `Articulation` et `Enactment` consommés par `oc_dc_bridge` et `coord`.
- **[Stdlib → proof](/fr/docs/stdlib/proof)** — certificats de preuve pour les théorèmes traduits.
- **[Vérification → proofs](/fr/docs/verification/proofs)** — comment les théorèmes traduits apparaissent comme déclarations `theorem` Verum.
- **[Vérification → MSFS coord](/fr/docs/verification/msfs-coord)** — audits opérationnels de cohérence des coordonnées.
- **[Vérification → OWL 2](/fr/docs/verification/owl2)** — le versant OWL 2 du pont `owl2_to_htt`.
- **[Vérification → framework axioms](/fr/docs/verification/framework-axioms)** — audit des frontières `@framework` et `@framework_translate`.
- **[Vérification → actic-dual](/fr/docs/verification/actic-dual)** — la dualité AC/OC réalisée par `oc_dc_bridge`.
- **[Livre de recettes → raisonnement OWL 2](/fr/docs/cookbook/owl2-reasoning)** — exemple complet de raisonnement ontologique.
