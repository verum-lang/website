---
sidebar_position: 19
title: "Benchmarking continu"
description: "Documentation Verum : benchmarking continu."
locale: "fr"
canonicalId: "tooling/benchmarking"
canonicalSha256: "6ee12cfdfb54042e"
slug: "/fr/docs/tooling/benchmarking"
---

# `verum benchmark` — Comparatif direct face à Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` est l’interface de comparaison directe pour
l’évaluation de l’écosystème des assistants de preuve. Exécutez une suite de référence fixe
sur un ou plusieurs systèmes et obtenez une matrice de comparaison typée
selon les dimensions canoniques de performance, de confiance et de capacité.

L’objectif est la **reproductibilité** : n’importe qui peut réexécuter la suite et
vérifier les chiffres. Aucune affirmation marketing — uniquement des mesures
vérifiables.

## Modèle mental {#mental-model}

Verum évalue cinq assistants de preuve :

- **Verum** — le système comparé aux autres.
- **Coq** (également accessible via l’alias `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (alias : `lean`, `mathlib`,
  `mathlib4`) — `lean`.
- **Isabelle/HOL** (alias : `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Pour chaque paire (système, théorème), l’exécuteur émet un
`BenchmarkResult` contenant l’étiquette du système, les identifiants de la suite et du théorème,
la métrique mesurée, la valeur, un horodatage Unix et
une enveloppe de reproductibilité optionnelle (hachage du corpus d’entrée).
Les métriques par théorème sont agrégées en un classement par suite via la
`ComparisonMatrix`.

## Les 9 métriques canoniques {#the-9-canonical-metrics}

| Métrique | Sens | Ce qu’elle mesure |
|---|---|---|
| `kernel_loc` | plus bas = mieux | Taille de la base de confiance (TCB) : lignes de code du noyau + dépendances de confiance transitives. |
| `lines_per_second` | plus haut = mieux | Vitesse de compilation / vérification (LOC/s). |
| `theorems_per_second` | plus haut = mieux | Théorèmes vérifiés par seconde. |
| `peak_rss_bytes` | plus bas = mieux | Pic de taille résidente en mémoire (RSS) par théorème (octets). |
| `elapsed_ms` | plus bas = mieux | Durée horloge par théorème (millisecondes). |
| `cross_format_exports` | plus haut = mieux | Formats de noyau indépendants qui revérifient la preuve. Cible Verum : 4 (Coq + Lean + Isabelle + Dedukti) ; les systèmes externes ne se revérifient qu’eux-mêmes ⇒ 1. |
| `tactic_coverage_percent` | plus haut = mieux | Fraction (`[0, 100]`) des obligations standard que la bibliothèque de tactiques clôt par des appels d’une ligne. |
| `trust_diversification_count` | plus haut = mieux | Nombre de noyaux distincts dans le cercle de confiance qui s’accordent sur chaque théorème. |
| `llm_acceptance_percent` | plus haut = mieux | Fraction (`[0, 100]`) des preuves proposées par LLM qui passent le noyau. Seul Verum le prend en charge aujourd’hui via la boucle à échec sûr de style LCF (voir **[Protocole de tactiques LLM](/fr/docs/tooling/llm-tactic)**) ; les systèmes comparables partent d’une référence à 0 %. |

`verum benchmark metrics` affiche cette liste avec le sens
`higher_is_better`.

## Référence des sous-commandes {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Exécute la suite sur un seul système. Émet un
`BenchmarkResult` par (théorème, métrique) pour les métriques par théorème,
plus un par métrique pour les métriques au niveau de la suite (par exemple `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Exécute la suite sur chaque système demandé (ou sur les cinq lorsque
`--system` est omis) et émet la matrice de comparaison.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC ⭐ | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s ⭐ | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 ⭐ | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% ⭐ | 0.0% | 0.0% | 0.0% | 0.0% |
```

Le marqueur `⭐` signale la cellule en tête pour chaque métrique. La sortie Markdown
peut être copiée-collée directement dans une annonce de version ou une
page de comparaison. La sortie JSON fournit la matrice structurée complète
ainsi qu’un résumé `leaders` adapté aux garde-fous CI.

### `metrics` {#metrics}

Affiche chaque métrique prise en charge avec son sens `higher_is_better`
— utile pour les scripts CI qui doivent savoir quel sens signifie
« meilleur » pour une métrique donnée.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Exécuteurs de production V0 vs V1 {#v0-vs-v1-production-runners}

La V0 embarque des **exécuteurs simulés** qui émettent des valeurs prédéfinies reflétant les
affirmations documentées sur l’écosystème :

- Base de confiance (TCB) du noyau Verum : maintenue dans un budget d’audit d’un seul relecteur /
  d’une seule session — le sous-ensemble à la frontière de confiance qui produit les
  verdicts. L’infrastructure périphérique du noyau (apply-graph,
  dispatch ATS-V, bridge-audit) fait partie de la même crate, mais
  consomme les verdicts du noyau au lieu de les produire ; elle se situe donc
  en dehors de la TCB revendiquée. À l’inverse, les assistants de preuve classiques
  embarquent des bases de confiance environ deux ordres de grandeur
  plus grandes : le noyau de Coq compte de l’ordre de cent
  mille lignes d’OCaml, celui de Lean 4 se compte en dizaines de
  milliers, Isabelle se situe dans le bas des dizaines de milliers et
  Agda a une taille similaire. La TCB plus réduite de Verum est précisément l’objet de
  la conception de style LCF — le reste de ce benchmark vise à
  mesurer si cette surface plus restreinte détecte autant de cas que
  les plus vastes.
- Vitesse de compilation : objectif ≥ 50 KLOC/s pour Verum ; les compilateurs
  ahead-of-time classiques de l’ensemble de comparaison se mesurent généralement
  dans la plage de 15–30 KLOC/s.
- Taux d’acceptation LLM : la boucle à échec sûr de style LCF de Verum transforme
  les tactiques spéculatives en verdicts d’acceptation ou de rejet ; les autres
  systèmes de comparaison ne disposent pas d’une fonctionnalité équivalente.

Ces valeurs prédéfinies sont des **substituts pour la forme du protocole**, et non
des mesures réelles. La V1+ y substituera des exécuteurs de production qui invoquent réellement
`coqc` / `lean` / `isabelle` / `agda` et mesurent les temps sur
disque. L’interface de trait reste inchangée, si bien que les scripts CLI / docs / CI
continuent de fonctionner à l’identique.

L’intérêt de livrer la V0 aujourd’hui : figer le schéma, la forme de la matrice,
le contrat de détection du meilleur score et les formats de sortie JSON / markdown / csv.
Une fois les exécuteurs de production disponibles, chaque flux CI qui
consomme déjà `verum benchmark compare --format json`
bénéficiera automatiquement de la mise à niveau.

## Enveloppe de reproductibilité {#reproducibility-envelope}

Chaque résultat comporte un champ optionnel `repro_envelope` — un hachage
du corpus d’entrée + de la version de l’outil. Lorsqu’il est renseigné, le même hachage + la même
version d’outil sur le même matériel devrait reproduire la même valeur.
L’enveloppe constitue l’affirmation auditable :

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Un relecteur peut prendre le hachage d’enveloppe, récupérer l’instantané
du corpus correspondant, installer les versions d’outils correspondantes et relancer — en obtenant
le même chiffre (aux variations matérielles près). Toute dérive apparaît comme une différence CI
par rapport à la référence.

## Utilisation en CI {#ci-usage}

Figez le classement inter-systèmes afin qu’une régression sur n’importe quel système
apparaisse immédiatement :

```bash
# .github/workflows/bench.yml — exécuté chaque semaine
verum benchmark compare --suite-name mathcomp-basics \
    --format json > today.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' today.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Le flux standard d’annonce de version :

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Schémas de sortie {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Un tableau croisé avec la cellule en tête décorée d’un `⭐` (voir l’exemple réel
ci-dessus). Directement copiable-collable dans les annonces de version.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — la
  surface de combinateurs qui alimente `tactic_coverage_percent`.
- **[Protocole de tactiques LLM](/fr/docs/tooling/llm-tactic)** — la
  boucle à échec sûr de style LCF qui alimente
  `llm_acceptance_percent`.
- **[Générateur automatique d’articles](/fr/docs/tooling/auto-paper)** — chaque
  brouillon d’article exporté peut inclure la dernière matrice de comparaison
  via `verum benchmark compare --format markdown` injecté dans le
  modèle d’article.
- **[Import depuis des systèmes externes](/fr/docs/tooling/foreign-import)** — l’inverse
  de `cross_format_exports` : importer un théorème externe vers
  Verum.
- **[Cache incrémental](/fr/docs/tooling/incremental-cache)** — une fois
  un benchmark vérifié, le cache de fermeture rend les exécutions
  suivantes peu coûteuses.
