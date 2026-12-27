---
sidebar_position: 7
title: Registre des ponts Diakrisis
description: Surface de la frontière de confiance — admissions explicites et nommées exposant les résultats de théorie des types bloqués par prépublication dans le noyau Verum.
locale: "fr"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/fr/docs/verification/diakrisis-bridge-roster"
---

# Registre des ponts Diakrisis {#diakrisis-bridge-roster}

Le mécanisme des **ponts Diakrisis** rend les dépendances de
prépublication dans le noyau Verum **explicites à la surface du noyau**
plutôt que silencieuses dans les corps de preuve. Chaque admission de
pont nomme un résultat Diakrisis spécifique (paragraphe + numéro de
théorème) et est exposée via la piste d’audit
[`BridgeAudit`](#bridgeaudit-api).

## Démarrage rapide {#quick-start}

Modélisez un enregistrement du registre des ponts associant chaque identifiant de pont à son verdict de décharge :

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Pourquoi des ponts ? {#why-bridges}

Lorsqu’un noyau de preuve rencontre une obligation de théorie des types hors
de son fragment décidable, un choix binaire entre **rejeter** (la preuve échoue)
et **admettre silencieusement** (une hypothèse implicite décharge le but) n’est
pas acceptable pour un assistant de preuve auditable.

Les admissions de pont nommées offrent une troisième option : le noyau consigne
QUEL résultat Diakrisis est admis, classe son régime algorithmique de
décidabilité, produit une piste d’audit structurée et expose la dépendance aux
auditeurs en aval via `verum audit --bridge-admits`.

## Registre {#roster}

L’inventaire complet des admissions de pont dans
`verum_kernel::diakrisis_bridge::BridgeId` respecte la trichotomie de
décidabilité de Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness`
et `ConditionalAxiom`) :

| `BridgeId` | Chaîne d’audit | Régime de décidabilité | Résultat Diakrisis | Consommateur du noyau |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Théorèmes 16.5 & 16.10 (confluence de réécriture modale sur `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Théorèmes 16.5 & 16.10 (sélecteur canonique de quotient restreint à `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Théorème 16.7 (indécidabilité générale de `~_gauge`) + Théorème 16.6 (vérification `Σ₁` de témoin) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Théorème 14.3 (triple adjonction cohésive `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiome A-3 (témoin `τ` de `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemme 131.L4 (réflexion de Drake étendue au-delà de `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Confluence de la réécriture modale {#diakrisis-16-10-confluence-of-modal-rewrite}

**Énoncé** (prépublication, paraphrasé) : le système de réécriture sur les
opérateurs modaux `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalités
cohésives) est confluent et canonisable sur le fragment convergent `D_conv`
(Définition 16.3a, Théorèmes 16.5 & 16.10). Deux réductions distinctes d’un
terme modal dans `D_conv` se rejoignent sur un réduit commun ultérieur.

**Pourquoi bloqué par la prépublication** : la preuve repose sur l’interaction
de la triple adjonction cohésive `(∫ ⊣ ♭ ⊣ ♯)` avec la règle de nécessitation
`Box`/`Diamond`, qui ne dispose pas d’un algorithme structurel de réduit commun
dans le noyau. La prépublication Diakrisis contient la preuve ; le noyau
enregistre une admission de pont explicite tant que l’algorithme structurel
demeure externe.

**Lieu d’invocation** : `verum_kernel::round_trip::canonical_form` — lorsque le
budget d’itérations (`CANONICALIZE_ITERATION_BUDGET = 64`) est épuisé,
`admit_confluence_of_modal_rewrite` enregistre
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Chemin de promotion** : remplacer le corps de
`admit_confluence_of_modal_rewrite` par le calcul structurel du réduit commun
fait passer les sites d’appel précédemment admis de `audit = {diakrisis-16.10}`
à `audit = {}`, réduisant de manière monotone la frontière de confiance.

### Diakrisis 16.10 (`D_conv`) — Représentant canonique de quotient {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Énoncé** : sélection décidable de représentant canonique pour
`Quotient(base, equiv)` **strictement restreinte au fragment convergent
`D_conv`** (Définition 16.3a, Théorèmes 16.5 & 16.10).

**Frontière critique** : ce pont NE DOIT PAS citer le Théorème 16.7. Le
Théorème 16.7 prouve l’inverse — que l’équivalence générale `~_gauge` est
algorithmiquement indécidable même pour des théories finiment axiomatisées (via
Novikov–Boone / Adian–Rabin). Les présentations finiment axiomatisées générales
et récursivement énumérables sont rejetées avec
`QuotientSelectionError::UndecidableOutsideDConv` sans modifier `BridgeAudit`.

**Préconditions (`ConvergentFragmentCert`)** : `check_d_conv_membership` et
`admit_quotient_canonical_representative` vérifient les trois exigences de la
Définition 16.3a avant d’enregistrer `diakrisis-16.10-dconv` :

1. `presentation` est `EquationalPresentation::GroundCongruenceClosure` ou un
   `EquationalPresentation::ConvergentTrs` certifié (règles orientées,
   certificat de confluence non vide et mesure de terminaison bien fondée) —
   jamais `GeneralFinitelyAxiomatized` ni `RecursivelyEnumerable`.
2. `finite_skeleton_objects` est un squelette fini non vide d’objets pour
   `Syn_fin(α)`.
3. `gauge_orbit_bound` est une borne supérieure finie positive sur
   `|Orb_D(α)|`.

**Lieu d’invocation** : `admit_quotient_canonical_representative` et le point
d’entrée unifié `select_quotient_representative` sous
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Témoin d’équivalence de jauge générale {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Énoncé** : hors de `D_conv`, l’équivalence générale `~_gauge` est
algorithmiquement indécidable (Théorème 16.7) et au plus `Σ₁`-semi-décidable
par vérification d’un certificat fini explicite d’équivalence (Théorème 16.6).

**Validation (`GaugeEquivalenceWitness`)** : les appelants hors de `D_conv`
fournissent un `GaugeEquivalenceWitness` portant les extrémités `(lhs, rhs)`,
des morphismes `forward_morphism` / `inverse_morphism` non vides et des
témoins de 2-cellules inversibles `left_round_trip_cell` /
`right_round_trip_cell` (les formations `CoreTerm::PathTy` non prouvées et les
extrémités `Refl(_)` incompatibles sont rejetées via
`QuotientSelectionError::InvalidGaugeWitness` sans modifier `BridgeAudit`).

**Lieu d’invocation** : `admit_general_gauge_equivalence_with_witness` et
`select_quotient_representative` sous
`QuotientSelectionGate::ExplicitGaugeWitness`, enregistrant
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Unité/co-unité de l’adjonction cohésive {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Énoncé** : naturalité d’unité/co-unité pour le triplet d’adjonction cohésive
`(∫ ⊣ ♭ ⊣ ♯)`.

**Pourquoi bloqué par la prépublication** : nécessaire à la réduction de
`Flat(Sharp(x))` et `Sharp(Flat(x))` du côté d’adjonction approprié.
Diakrisis 14.3 contient la preuve.

**Lieu d’invocation** : `admit_cohesive_adjunction_unit_counit` (non câblé dans
`canonical_form` ; réservé aux réécritures d’adjonction cohésive).

### Diakrisis A-3 — Témoin τ de K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Énoncé** : construction du témoin `τ` de `σ_α / π_α` pour la règle de
naturalité `K-Eps-Mu` (Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiome A-3).
Concrètement : étant donnés un 2-foncteur `M` et une articulation `α`,
construire l’équivalence naturelle `τ : ε ∘ M ≃ A ∘ ε`.

**Pourquoi bloqué par la prépublication** : le témoin associe le morphisme
`Code_S` et la naturalité de `Perform_{ε_math}` via l’Axiome A-3. La
prépublication contient la construction complète ; sa mécanisation dans le
noyau est en attente.

**Lieu d’invocation** : `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
enregistre `EpsMuTauWitness` (`diakrisis-A-3`) pour les carrés canoniques de
naturalité non identités après acceptation par les portes structurelles
décidables.

**Couverture des portes décidables** : les portes de préservation de profondeur,
de préservation des variables libres et d’invariance par β-normalisation sont
décidables et n’invoquent pas le pont ; elles couvrent le fragment décidable
central ainsi que les sous-cas d’identité de `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Réflexion de Drake étendue {#diakrisis-131-l4-extended-drake-reflection}

**Énoncé** : réflexion de Drake `κ_n → κ_n` à des niveaux inaccessibles
arbitraires `n ≥ 3`, au-delà de la borne serrée `κ_2` du Théorème 134.T.

**Pourquoi bloqué par la prépublication** : le Théorème 134.T établit que
l’univers `κ_2` suffit pour le modèle de `(∞,2)`-champs ; le Lemme 131.L4
étend la clôture par réflexion de Drake aux niveaux supérieurs de la tour `κ`
au moyen d’un argument d’ascension multi-étapes qui demeure non mécanisé dans
le noyau.

**Lieu d’invocation** : `verum_kernel::universe_ascent::check_universe_ascent_v2`
admet cette étape pour toute ascension impliquant `KappaN(n)` avec `n ≥ 3` ou
des sauts multi-étapes `κ_s → κ_t` avec `t > s + 1`.

## API de BridgeAudit {#bridgeaudit-api}

La piste d’audit est `verum_kernel::diakrisis_bridge::BridgeAudit`.
Sa surface :

`BridgeAudit` est un collecteur d’audit opaque offrant les opérations
suivantes :

| Opération | Effet |
|---|---|
| `new()` | Construit un audit vide. |
| `record(bridge, context)` | Enregistre l’admission de `bridge` à `context`. Idempotent sur les paires `(bridge, context)`. |
| `admits()` | Renvoie les entrées `BridgeAdmit` enregistrées dans l’ordre d’insertion. |
| `is_decidable()` | Renvoie `true` si et seulement si la piste d’audit est vide (aucune admission de pont enregistrée). |
| `bridges()` | Renvoie la liste triée et dédupliquée des identifiants `as_audit_str()` enregistrés dans cette piste. |

**Invariant d’idempotence** : `record(bridge, ctx)` est idempotent sur les
paires `(bridge, context)`. Un même pont invoqué depuis le même site d’appel
n’est consigné qu’une fois.

**Invariant de décidabilité** : `audit.is_decidable() == audit.admits().is_empty()`.
Une exécution qui se termine dans le fragment décidable laisse l’audit vide.

## Invariant strictement plus fort {#strict-stronger-invariant}

Tout vérificateur étendu par ponts est **strictement plus fort** que le
fragment décidable central :

> ∀ paire `p` acceptée par le vérificateur décidable central, `p` est également
> acceptée par le vérificateur étendu par ponts avec un audit vide
> (`audit.is_decidable() == true`).

Les paires qui requièrent une admission de pont produisent des **pistes d’audit
non vides**. La frontière de confiance rétrécit de manière monotone à mesure
que les ponts sont remplacés par des algorithmes structurels dans le noyau.

## Flux de travail de l’auditeur {#auditor-workflow}

Les auditeurs externes utilisent `verum audit --bridge-admits` (JSON de schéma
version 1) pour recenser chaque théorème d’un corpus dépendant d’une admission
de pont. Une exécution propre indique :

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Une empreinte non vide :

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Frontière d’export des preuves externes {#foreign-proof-export-boundary}

`verum export` **refuse** actuellement les cibles de preuves externes (`lean`,
`coq`, `agda`, `dedukti` et `metamath`) avant de créer ou de modifier tout
fichier de sortie (code de sortie `106`), car la traduction de projet
préservant exactement l’énoncé n’est pas encore activée. Voir
[Export de preuves](proof-export.md) pour les exigences d’admission et les
cibles actuellement activées (`typed-ir` et `owl2-fs`).

À l’intérieur des composants internes de rendu `verum_codegen::proof_export`,
les admissions de pont sont représentées comme des hypothèses explicites au
niveau cible plutôt que comme des dérivations cachées :

| Moteur de rendu cible | Représentation d’une admission de pont |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (symbole sans corps) |
| Metamath | Énoncé d’axiome `$a` à l’étiquette correspondante |

Tant que l’export de preuves externes ne satisfera pas à une préservation
complète des énoncés et au rejeu par le vérificateur cible,
`verum audit --bridge-admits` fait foi comme piste d’audit pour les
hypothèses de pont.

## Promouvoir un pont vers un algorithme structurel {#v3-promotion-roadmap}

Lorsqu’un pont Diakrisis devient mécanisable, sa promotion en algorithme
interne au noyau constitue un changement localisé :

1. Remplacer le corps de `admit_<bridge>` par l’algorithme structurel.
2. La mécanique de `BridgeAudit` reste inchangée — chaque site d’appel qui
   consignait auparavant une admission se termine sans appeler `audit.record`.
3. Le parcours `verum audit --bridge-admits` rapporte `0` pour le pont
   déchargé.
4. Les pistes d’audit en aval et tout futur exportateur de preuves externes ne
   transportent plus d’hypothèse de pont pour cette règle.

La frontière de confiance rétrécit de manière monotone.

## Rapports d’audit {#audit-reports}

L’audit des admissions de pont émet du JSON analysable par machine
(`schema_version: 1`) sur la sortie standard lorsqu’il est invoqué avec
`--format json` (redirigeable vers un fichier tel que
`audit-reports/bridge-admits.json`). Exemple :

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Consommation en CI :

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Comparer à la référence ; échouer si un compteur de pont a augmenté.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Voir aussi {#see-also}

- [Noyau de confiance](trusted-kernel.md) — référence des règles K centrales
- [Honnêteté des preuves](proof-honesty.md) — audit des corps de
  théorèmes à l’échelle du corpus
- [Export de preuves](proof-export.md) — cibles d’export activées, refus des
  cibles de preuves externes et frontières des certificats
- [Axiomes de cadre](framework-axioms.md) — attribution
  `@framework(name, "citation")`
