---
sidebar_position: 7
title: Registre des ponts Diakrisis
description: Surface de la frontière de confiance — admissions explicites et nommées exposant les résultats de théorie des types bloqués par prépublication dans le noyau Verum.
locale: "fr"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "fea6b06226f67b20"
slug: "/fr/docs/verification/diakrisis-bridge-roster"
---

# Registre des ponts Diakrisis {#diakrisis-bridge-roster}

Le mécanisme des **ponts Diakrisis** rend les dépendances de
prépublication dans le noyau Verum **explicites à la surface du noyau**
plutôt que silencieuses dans les corps de preuve. Chaque admission de
pont nomme un résultat Diakrisis spécifique (paragraphe + numéro de
théorème) et est exposée via la piste d’audit
[`BridgeAudit`](#bridgeaudit-api).

## Pourquoi des ponts ? {#why-bridges}

Avant V2, le noyau faisait face à un choix binaire lorsqu’il rencontrait
une obligation de théorie des types hors de son fragment décidable :
**rejeter** (la preuve échoue) ou **admettre silencieusement**
(n’importe quel `axiom` utilisateur décharge implicitement). Aucune des
deux options n’est acceptable pour un assistant de preuve industriel.

La prise en charge des ponts nommés introduit une troisième option :
les **admissions de pont nommées** — le noyau consigne QUEL résultat de
prépublication est admis, produit une piste d’audit structurée et
expose la dépendance aux auditeurs en aval via
`verum audit --bridge-admits`.

## Registre {#roster}

L’inventaire complet des admissions de pont :

| `BridgeId` | Chaîne d’audit | Résultat Diakrisis | Consommateur K-rule |
|------------|----------------|--------------------|---------------------|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | Théorème 16.10 (confluence de la réécriture modale) | K-Round-Trip V2 |
| `QuotientCanonicalRepresentative` | `diakrisis-16.7` | Théorème 16.7 (représentant canonique de quotient) | K-Round-Trip V2 |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | Théorème 14.3 (triple adjonction cohésive) | K-Round-Trip V2 |
| `EpsMuTauWitness` | `diakrisis-A-3` | Axiome A-3 (témoin τ de σ_α / π_α) | K-Eps-Mu V3-final |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | Lemme 131.L4 (réflexion de Drake étendue) | K-Universe-Ascent V2 |

### Diakrisis 16.10 — Confluence de la réécriture modale {#diakrisis-16-10-confluence-of-modal-rewrite}

**Énoncé** (prépublication, paraphrasé) : le système de réécriture sur
les opérateurs modaux `Box`, `Diamond`, `Shape`, `Flat`, `Sharp`
(modalités cohésives) est confluent. Deux réductions distinctes d’un
terme portant des modalités se rejoignent sur un réduit commun ultérieur.

**Pourquoi bloqué par prépublication** : la preuve repose sur
l’interaction de la triple adjonction cohésive `(∫ ⊣ ♭ ⊣ ♯)` avec la
nécessitation `Box`/`Diamond`, qui n’a pas encore atterri sous forme
d’algorithme structurel dans le noyau Verum. La prépublication Diakrisis
contient la preuve complète ; jusqu’à la mécanisation du résultat, V2
l’admet.

**Où invoqué** : `verum_kernel::round_trip::canonical_form` — lorsque le
budget d’itérations (`CANONICALIZE_ITERATION_BUDGET = 64`) est épuisé,
`admit_confluence_of_modal_rewrite` est enregistré.

**Chemin de promotion V3** : remplacer le corps de
`admit_confluence_of_modal_rewrite` par le calcul structurel du réduit
commun. Chaque site d’appel précédemment admis bascule de
`audit = {16.10}` à `audit = {}`, réduisant de manière monotone la
frontière de confiance.

### Diakrisis 16.7 — Représentant canonique de quotient {#diakrisis-16-7-quotient-canonical-representative}

**Énoncé** : égalité décidable des représentants de quotient modulo la
relation d’équivalence, pour `Quotient(base, equiv)`.

**Pourquoi bloqué par prépublication** : le sélecteur de représentant
canonique repose sur le choix d’une section de l’application de
projection, ce qui est non trivial pour les quotients non finis.
Diakrisis 16.7 établit l’existence sous une hypothèse de définissabilité ;
le contenu algorithmique n’a pas encore été mécanisé.

**Où invoqué** : pas encore câblé dans `canonical_form` ; réservé à
l’extension de réécriture de quotients V2.5.

### Diakrisis 14.3 — Unité/co-unité de l’adjonction cohésive {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Énoncé** : naturalité de l’unité et de la co-unité pour le triplet
d’adjonction cohésive `(∫ ⊣ ♭ ⊣ ♯)`.

**Pourquoi bloqué par prépublication** : requise pour l’effondrement de
`Flat(Sharp(x))` et `Sharp(Flat(x))` du côté approprié de l’adjonction.
Diakrisis 14.3 contient la preuve.

**Où invoqué** : pas encore câblé dans `canonical_form` — réservé à
l’extension de réécriture adjacente cohésive.

### Diakrisis A-3 — Témoin τ de K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Énoncé** : construction du témoin τ de σ_α / π_α pour la règle de
naturalité K-Eps-Mu. Concrètement : étant donné un 2-foncteur `M` et une
articulation `α`, construire l’équivalence naturelle `τ : ε ∘ M ≃ A ∘ ε`.

**Pourquoi bloqué par prépublication** : le témoin est le morphisme
`Code_S` combiné à la naturalité de `Perform_{ε_math}` via l’axiome
A-3. La prépublication contient la construction complète ; mécanisation
en attente.

**Où invoqué** : `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
enregistre `EpsMuTauWitness` pour les carrés de naturalité canoniques
non identitaires (après acceptation par les portes incrémentales V3).

**Couverture incrémentale V3** : les portes de préservation de
profondeur, de préservation des variables libres et d’invariance de
β-normalisation sont décidables et n’invoquent pas le pont — elles
couvrent entièrement l’ensemble d’admissions V0/V1 ainsi que les sous-cas
d’identité de K-Adj-Unit/Counit.

### Diakrisis 131.L4 — Réflexion de Drake étendue {#diakrisis-131-l4-extended-drake-reflection}

**Énoncé** : réflexion de Drake `κ_n → κ_n` à des niveaux inaccessibles
arbitraires `n ≥ 3`, au-delà de la borne stricte `κ_2` du théorème
134.T.

**Pourquoi bloqué par prépublication** : le théorème 134.T établit que
l’univers κ_2 suffit pour le modèle de (∞,2)-champ ; le lemme 131.L4
étend la clôture par réflexion de Drake aux niveaux supérieurs de la
tour des κ, mais nécessite un argument de montée multi-étapes qui n’a pas
encore été mécanisé.

**Où invoqué** : `verum_kernel::universe_ascent::check_universe_ascent_v2`
l’admet pour toute montée impliquant `KappaN(n)` avec `n ≥ 3` ou les
sauts multi-étapes `κ_s → κ_t` avec `t > s + 1`.

## API `BridgeAudit` {#bridgeaudit-api}

La piste d’audit est `verum_kernel::diakrisis_bridge::BridgeAudit`. Sa
surface :

`BridgeAudit` est un collecteur d’audit opaque doté des opérations
suivantes :

| Opération        | Effet |
|------------------|-------|
| `new()`          | Construit un audit vide. |
| `record(bridge, context)` | Consigne que `bridge` a été admis dans `context`. Idempotent sur les paires `(bridge, context)`. |
| `admits()`       | Renvoie les admissions enregistrées dans l’ordre d’insertion. |
| `is_decidable()` | `true` ssi chaque admission relève du corpus de ponts décidable. |
| `bridges()`      | Énumère les identifiants de pont statiques connus du corpus. |

**Invariant d’idempotence** : `record(bridge, ctx)` est idempotent sur
les paires `(bridge, context)`. Le même pont invoqué depuis le même site
d’appel n’est consigné qu’une seule fois.

**Invariant de décidabilité** :
`audit.is_decidable() == audit.admits().is_empty()`. Une exécution qui
s’achève dans le fragment décidable V0/V1 laisse l’audit vide.

## Invariant strictement plus fort {#strict-stronger-invariant}

Chaque promotion V2/V3 est **strictement plus forte** que son
prédécesseur V0/V1 :

> ∀ paire `p` admise par V0/V1, `p` est également admise par V2/V3 avec
> un audit vide (`audit.is_decidable() == true`).

Les paires que V2/V3 admet mais que V0/V1 rejette produisent des **pistes
d’audit non vides**. La frontière de confiance rétrécit de manière
monotone à mesure que les ponts sont promus en algorithmes structurels.

## Flux de travail de l’auditeur {#auditor-workflow}

Les auditeurs externes utilisent `verum audit --bridge-admits` (livré
avec JSON schema_v=1) pour énumérer chaque théorème d’un corpus qui
dépend d’une admission de pont. Une exécution propre signale :

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within V0/V1 fragment)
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

## Implications inter-formats {#cross-format-implications}

Le pipeline d’export de preuves à cinq formats
(`verum_codegen::proof_export`) émet des termes **Lean 4 / Coq / Agda /
Dedukti / Metamath** pour chaque théorème exportable. Les admissions de
pont apparaissent dans le terme exporté sous la forme :

| Format   | Admission de pont abaissée en |
|----------|-------------------------------|
| Lean 4   | `axiom diakrisis_16_10 : ...` (avec l’attribut `@axiom`) |
| Coq      | `Axiom diakrisis_16_10 : ...` (`Admitted.` au niveau du module) |
| Agda     | `postulate diakrisis-16-10 : ...` |
| Dedukti  | `diakrisis_16_10 : ...` (sans corps — symbole Dedukti) |
| Metamath | `$a` (étape d’axiome) à l’étiquette correspondante |

Les vérificateurs en aval voient la même surface de frontière de
confiance que l’auditeur Verum — chaque vérification externe revalide la
preuve modulo les mêmes admissions de pont.

## Feuille de route de promotion V3 {#v3-promotion-roadmap}

Lorsqu’un pont Diakrisis devient mécanisable, la promotion V3 est une
modification en **un seul commit** :

1. Remplacer le corps de `admit_<bridge>` par l’algorithme structurel.
2. La machinerie `BridgeAudit` est inchangée — chaque site d’appel qui
   consignait précédemment une admission s’achève désormais
   silencieusement (parce que l’algorithme structurel réussit sans
   invoquer `audit.record`).
3. Le parcours `verum audit --bridge-admits` rapporte `0` pour le pont
   nouvellement déchargé.
4. Les fichiers de vérificateurs externes émis via `proof_export` ne
   référencent plus l’axiome correspondant — l’`axiom` de Lean devient un
   `theorem`, l’`Admitted` de Coq devient `Qed`, le `postulate` d’Agda
   devient une définition.

La frontière de confiance rétrécit de manière monotone.

## Rapports d’audit {#audit-reports}

L’audit des admissions de pont produit du JSON analysable par machine
dans `audit-reports/bridge-admits.json` (schema_v=1) lorsqu’il est
invoqué avec `--format json`. Exemple :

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

- [Noyau de confiance](trusted-kernel.md) — référence des règles K V0/V1
- [Honnêteté des preuves](proof-honesty.md) — audit des corps de
  théorèmes à l’échelle du corpus
- [Export de preuves](proof-export.md) — émission inter-vérificateurs en
  cinq formats
- [Axiomes de cadre](framework-axioms.md) — attribution
  `@framework(name, "citation")`
