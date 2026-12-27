---
title: Audits de cohérence des coordonnées et de solidité des cadres
sidebar_position: 19
description: "Documentation Verum : Audits de cohérence des coordonnées et de solidité des cadres."
locale: "fr"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/fr/docs/verification/coord-consistency-audit"
---

# Audits de cohérence des coordonnées et de solidité des cadres {#coord-consistency-framework-soundness-audits}

Ces sous-commandes inspectent la syntaxe des déclarations et les
métadonnées des cadres. Elles ne prouvent pas les propositions,
n’établissent pas la cohérence et ne remplacent pas la vérification de
preuves.

| Audit | Entrées | Ce qu’il met au jour |
|---|---|---|
| `verum audit --framework-soundness` | Syntaxe des propositions d’axiomes et honnêteté des contrats | Substituts littéraux `true`, échos `requires == ensures` ou préconditions contradictoires et erreurs d’analyse |
| `verum audit --coord-consistency` | Citations de cadres et annotations de vérification | Annotations de vérification sans lignée de cadre enregistrée, ainsi que classifications de coordonnées |

Les deux commandes prennent en charge la sortie texte et JSON sur la
sortie standard. Redirigez le JSON lorsqu’un fichier de rapport est
nécessaire. L’audit des coordonnées échoue sur les lignes sans cadre
enregistré ; l’audit des cadres échoue sur les erreurs d’analyse (les
fichiers `.vr` inanalysables ne sont jamais ignorés silencieusement) et
rapporte les classifications d’axiomes sans échouer sur les espaces
réservés.

## Démarrage rapide {#quick-start}

Vérifiez un invariant transitif d’ordre de rang représentatif des propriétés de cohérence contrôlées par `verum audit --coord-consistency` :

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Parcourt chaque déclaration `axiom` du projet et classe sa proposition et
ses clauses de contrat via `check_axiom_honesty` et `expr_is_trivially_true` :

| Classification | Clé JSON `totals` | Définition | Ce qu’elle signifie |
|---|---|---|---|
| `sound` | `sound` | Proposition non triviale sans écho d’hypothèse ni préconditions contradictoires | Une classification syntaxique ; la vérité et la cohérence ne sont pas établies |
| `trivial-placeholder` | `trivial_placeholder` | La proposition vaut `true` (ou une chaîne de `&&` de littéraux `true`) ou est signalée comme contrat trivial | La proposition ne porte aucune affirmation au-delà de `true` ; examinez le sens visé |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (écho d’hypothèse) ou clauses `requires` contradictoires | L’axiome est vacuitairement vrai par forme de contrat ; renforcez-le ou reformulez-le |

L’implémentation réside dans `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` et `expr_is_trivially_true`), qui
appelle `verum_verification::contract_honesty::check_axiom_honesty`. Elle
n’invoque pas les vérifications `AxiomRegistry::register` du noyau. Même le
littéral `false` reçoit la classification `sound` parce qu’il ne s’agit ni
d’une expression `true` triviale ni d’un écho d’hypothèse ; cette étiquette
n’est pas un verdict de preuve.

### Sortie illustrative {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Schéma JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpréter les lignes d’espace réservé {#interpreting-placeholder-rows}

Un espace réservé peut marquer une définition, une citation de source ou
une frontière de confiance voulue. Son nom ou sa citation n’établit pas
la loi mathématique associée. Un marqueur dont la proposition est `true`
ne prouve que `true`. Avant de revendiquer la loi, énoncez sa
proposition réelle et fournissez une preuve vérifiée ou une hypothèse
explicite et examinée.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Dans `verum audit --coord --format json` (schéma 3), `frameworks[].origin` indique l’origine de chaque étiquette. Si toutes les références portent la valeur `catalogue`, `per_theorem[].dependency_max` contient le plus grand ν cité sous forme de chaîne. `inferred_nu` tient aussi compte de `@verify` dans ce maximum. `inferred_tau` est la conjonction des valeurs τ citées.

Une seule référence portant `unregistered` ou `meta_classifier` met les trois champs à `null`, même en présence de `@verify`. Dans `--coord-consistency`, chaque ligne incrémente un seul compteur.

| Classification | Définition | Ce qu’elle signifie |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | La stratégie conserve le maximum |
| `verify_lift` | `inferred_nu > dependency_max` | La stratégie augmente le maximum |
| `unclassified` | `unregistered` / `meta_classifier` | À titre indicatif. Vérifiez les étiquettes citées |
| `missing_framework` | Le théorème porte `@verify(...)` mais **aucune** citation `@framework(...)` | **Violation** — l’affirmation du théorème n’a aucune lignée de cadre enregistrée |

L’audit des métadonnées reste distinct de la vérification de preuves.
`infer_with_full_context` dans `crates/verum_kernel/src/infer.rs`
transporte la coordonnée du théorème à travers les obligations de typage
récursives et vérifie chaque référence d’axiome lorsque les deux
coordonnées sont disponibles. Les définitions transparentes conservent
l’exigence de citation la plus forte de leur type et de leur corps, afin
qu’un alias ne puisse pas l’effacer. Les axiomes non annotés et les
appelants sans coordonnée de théorème ne reçoivent pas ce contrôle de
politique de coordonnées ; une classification d’audit seule n’établit
pas la validité d’une preuve.

### Sortie illustrative {#coord-consistency-output}

Extraits des deux rapports

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Le parcours se termine avec le code de sortie 1 si des lignes
`missing_framework` sont trouvées.

### Lire les classifications {#reading-the-classifications}

Chaque ligne de `per_theorem` indique `minimum_depth: null` et `minimum_status: "unproven"`. Certifier le minimum exige un témoin commun à cette profondeur et une preuve de son absence à toute profondeur inférieure.

Soient `k` un entier naturel quelconque, `n` la profondeur et `w` un booléen. Posons `P(n,w) = (w = false ∨ k ≤ n)` et `Q(n,w) = (w = true)`. À profondeur nulle, `false` satisfait P et `true` satisfait Q. Le seul témoin commun possible est `true`. La profondeur minimale commune vaut donc `k`, y compris lorsque `k = 0`.

## Modèle de porte CI {#ci-gate-pattern}

Les deux audits s’intègrent dans le `Makefile` côté corpus :

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` renvoie un code de sortie non nul en cas de
violation — `make audit-coord-consistency` fait échouer la compilation.
`audit-framework-soundness` émet le rapport mais n’échoue pas (l’ensemble
d’espaces réservés triviaux devrait être non nul sur un corpus contenant
de tels marqueurs).

## Surfaces connexes {#related-surfaces}

* **[Audit d’honnêteté des preuves](./proof-honesty.md)** — parcours
  `verum audit --proof-honesty` pour la classification de forme des
  corps de preuve.
* **[`verum audit --coord`](./msfs-coord.md)** — coordonnée MSFS
  `(Framework, ν, τ)` par théorème (le substrat que cet audit valide).
* **[`verum audit --coherent`](./coherence.md)** — cohérence
  opérationnelle (correspondance α-cert ⟺ ε-cert).
* **[Noyau de confiance](./trusted-kernel.md)** — le cœur LCF + porte
  d’admission `K-FwAx` dans le module `axiom`.
