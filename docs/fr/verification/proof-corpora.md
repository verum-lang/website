---
sidebar_position: 8
title: "Corpus de preuves"
description: "Comment les corpus de preuves à grande échelle sont structurés sous Verum — organisation, stratification, suivi d'état et CI à porte de publication."
locale: "fr"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/fr/docs/verification/proof-corpora"
---

# Corpus de preuves {#proof-corpora}

L'infrastructure de vérification de Verum — la répartition en couches
`@verify(...)`, l'attribution d'axiomes `@framework(name, "citation")`,
le noyau `verum_kernel` de style LCF, `verum audit --framework-axioms`,
`verum audit --proof-honesty` et `verum check-proof` — est conçue pour
prendre en charge **tout** corpus de preuves à grande échelle.

Cette page décrit à quoi ressemble un corpus de preuves sous Verum :
l'organisation de son cog, la manière dont il stratifie les théorèmes
par niveau de confiance, les inventaires d'audit appliqués en CI et le
flux de publication qui garantit la rejouabilité de chaque hypothèse de
confiance et de chaque certificat.

## Démarrage rapide {#quick-start}

Exécutez un fichier de corpus stratifié minimal contenant un lemme de base et un théorème dérivé vérifiés conjointement :

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Ce qu'est un corpus de preuves {#what-a-proof-corpus-is}

Un corpus de preuves est un projet externe — un cog dans le registre
de paquets de Verum — qui :

1. Déclare une collection d'éléments `theorem`, `lemma`, `corollary` et
   `axiom` couvrant un domaine mathématique ou scientifique défini.
2. Stratifie ses déclarations à l'aide de balises `@framework(name, …)`
   afin que la frontière de confiance soit énumérable via
   `verum audit --framework-axioms` et contrôlée pour sa cohérence
   mutuelle via `verum audit --framework-conflicts`.
3. Active la stratégie `@verify(certified)` pour les théorèmes soumis
   à la porte de publication et des stratégies inférieures (`fast` /
   `static` / `formal` / `proof` / `thorough`) pour les lemmes internes.
4. Rejoue des certificats de preuve natifs (`verum-native/1`, `.vproof`)
   à travers le noyau de confiance (`verum check-proof`), en gardant
   explicites chaque hypothèse admise et chaque correspondance avec les
   sources.

Un corpus n'est pas une extension de la stdlib — c'est un
*consommateur* de Verum. La stdlib de Verum fournit les primitives
(`core.math`, `core.theory_interop`, `core.proof.tactics`,
`core.verify`) ; les corpus les assemblent en bibliothèques de
théorèmes propres à chaque discipline.

## Organisation type {#typical-layout}

Un corpus de preuves Verum est un cog ordinaire doté de conventions
d'organisation supplémentaires :

- un fichier `Verum.toml` muni d'un manifeste de profil de recherche
  (délais d'expiration, valeurs par défaut de `[verify]` et profils
  nommés, ensemble autorisé d'axiomes de cadre) ;
- `src/` découpé en sous-répertoires stratifiés, des fondations vers
  des contenus de plus en plus stratifiés. Noms de couches typiques
  utilisés par les corpus physiques ou catégoriques :
    - **foundations** — les types atomiques, invariants et équations
      d'équilibre du corpus ;
    - **combinatorial** — le contenu énumératif ou de structure finie
      qui sous-tend la couche analytique ;
    - **analytical** — exposants, asymptotiques, convergence (Banach ou
      plus fort) ;
    - **statistical** — entropie, métriques, contenu issu de la théorie
      de l'information ;
    - **categorical** — site de Grothendieck, modalités cohésives,
      clôture en ∞-topos (conditionnelle à un cadre) ;
    - **hott** — auto-référence de type point fixe de Lawvere,
      théorèmes à valeurs de chemins, raisonnement d'identité propre à
      HoTT ;
    - **core_theorems** — résultats principaux autour desquels le corpus
      est organisé ;
    - **fundamental_closures** — les théorèmes phares soumis à la porte
      de publication que les consommateurs citent en aval ;
- une arborescence `tests/` avec des tests de régression, des contrôles
  croisés de référence numérique et des témoins négatifs vérifiant que
  des conclusions altérées sont rejetées ;
- une arborescence `certificates/` contenant les certificats natifs
  `.vproof` vérifiés par `verum check-proof` (ainsi que toute
  exportation d'IR typée ou d'ontologie OWL 2 produite par
  `verum export --to typed-ir` ou `verum export --to owl2-fs`) ;
- des rapports d'audit générés automatiquement par `verum audit` et
  `verum verify --ladder --ladder-format json`.

Tout corpus qui respecte cette organisation est éligible au traitement
CI de porte de publication décrit ci-dessous.

## Stratification {#stratification}

Les corpus qui mêlent contenu de cœur rigoureux et contenu conditionnel
à un cadre stratifient les théorèmes en quatre niveaux :

| Strate                        | Description |
|-------------------------------|-------------|
| **Cœur rigoureux**            | Prouvable à partir des premiers principes au sein de la théorie des types dépendants / de raffinement / cubique de Verum. Le niveau de rigueur le plus élevé ; aucune balise `@framework` sur le théorème lui-même. |
| **Conditionnel à un cadre**   | Repose sur des résultats postulés issus de cadres mathématiques externes (par ex. Lurie HTT, Schreiber DCCT, reconstruction de Connes, classification de Petz, catastrophe d'Arnold–Mather, cohérence de Baez–Dolan). Chaque dépendance de ce type est déclarée via `@framework(name, "citation")`. |
| **Stratifié / interprétatif** | Contenu de rigueur mixte — partiellement rigoureux, partiellement interprétatif ; clairement séparé du cœur certifié. |
| **Divers**                    | Notes historiques, corollaires, dépliages définitionnels. |

Les marqueurs `@framework` rendent les strates vérifiables
mécaniquement : `verum audit --framework-axioms` énumère chaque
déclaration conditionnelle à un cadre dans le corpus ainsi que ses
citations, et `verum audit --framework-conflicts` rejette les
combinaisons de fondations incompatibles (telles que l'association d'UIP
et de l'univalence).

## Pourquoi chaque fonctionnalité de Verum compte pour un corpus {#why-every-verum-feature-matters-for-a-corpus}

| Fonctionnalité Verum        | Rôle dans le corpus |
|-----------------------------|---------------------|
| **Types de raffinement**    | `type FiniteDim is Dimension { self == 7 };` fixe une contrainte de domaine au niveau du type — le moteur de vérification décharge la compatibilité à chaque site d'appel sans vérifications à l'exécution. |
| **Σ / Π dépendants**        | Tableaux indexés par la longueur (par ex. d'opérateurs de Kraus) ; types Π pour les constructions en tour ; types Σ pour les données de triplets spectraux. |
| **HoTT cubique**            | Théorèmes à valeurs de chemins (`Path<A>(ρ*, φ(ρ*))` est computationnel, pas axiomatique). Les méta-arguments des problèmes difficiles (positivité de Gödel–Lawvere) nécessitent des types de chemins. |
| **`@framework(...)`**       | Chaque citation issue de Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan est un attribut typé. `verum audit --framework-axioms` en énumère l'ensemble exact. |
| **`verum verify`**          | Décharge les obligations de raffinement et `ensures` via le routeur de capacités de vérification, et évalue les annotations `@verify(...)` sur l'échelle à 13 stratégies (`--ladder`). Les contre-exemples remontent automatiquement dans le diagnostic lorsqu'une étape échoue. |
| **`verum check-proof`**     | Rejoue des certificats `.vproof` clos via `verum_kernel`, y compris les méta-vérifications d'élévation d'univers (`--meta-mode`). |
| **`verum export`**          | Émet une IR typée versionnée (`--to typed-ir`) et des ontologies en syntaxe fonctionnelle OWL 2 (`--to owl2-fs`). Les cibles de preuve externes (`coq`, `lean`, `dedukti`, `agda`, `metamath`) sont rejetées tant qu'une traduction exacte des preuves préservant les énoncés n'est pas activée ; voir **[Exportation de preuves](./proof-export.md)**. |
| **`verum audit`**           | L'auditeur de porte de publication. Énumère les axiomes de cadre (`--framework-axioms`), détecte les conflits de fondations (`--framework-conflicts`), vérifie les formes syntaxiques des corps de preuve (`--proof-honesty`) et contrôle la monotonie de l'échelle `@verify(...)` (`--verify-ladder`). |

## Suivi d'état {#status-tracking}

Les corpus suivent l'état des théorèmes directement à partir des sorties
CLI lisibles par machine plutôt que par des tableaux maintenus à la main :

- `verum audit --framework-axioms --format json` — chaque dépendance
  `@framework` et sa citation ;
- `verum audit --proof-honesty --format json` — classification
  syntaxique de chaque `axiom`, `theorem`, `lemma` et `corollary` de
  premier niveau (y compris les diagnostics d'analyse syntaxique et de
  source) ;
- `verum verify --ladder --ladder-format json` — verdicts de répartition
  `@verify(strategy)` par déclaration sur l'échelle de vérification.

Un script CI du corpus compare ces rapports JSON aux références validées
afin que toute régression — telle qu'un théorème du cœur rigoureux qui
redescend vers une stratégie `@verify(...)` plus grossière, une nouvelle
dépendance `@framework` silencieuse, ou un `axiom` ou `admit`
inattendu — fasse explicitement échouer la compilation.

## Intégration CI à porte de publication {#release-gate-ci-integration}

Un pipeline CI type pour un corpus de preuves sous Verum exécute
quatre portes :

1. **Analyse syntaxique + vérification de types** — `verum check`.
   Échoue à la moindre erreur d'analyse syntaxique ou de typage.
2. **Vérification complète** — `verum verify --mode proof` (et
   `verum verify --ladder --ladder-format json` pour appliquer la
   stratégie `@verify(...)` déclarée par déclaration). Échoue sur toute
   obligation non prouvée ou tout échec de vérification.
3. **Audit des axiomes de cadre et des conflits** —
   `verum audit --framework-axioms --format json` et
   `verum audit --framework-conflicts`. La sortie est comparée à une
   référence validée ; la CI échoue si l'ensemble des axiomes de
   confiance dérive ou introduit une paire de fondations incompatible.
4. **Inventaire d'honnêteté des preuves + rejeu des certificats** —
   `verum audit --proof-honesty --format json` pour signaler les corps
   de preuve manquants, les admissions ou les contrats vides, couplé à
   `verum check-proof` sur les certificats `.vproof` validés du corpus
   et à des tests témoins négatifs confirmant que des conclusions
   altérées sont rejetées.

Les corpus volumineux peuvent activer le cache par hachage de clôture
par théorème (`verum verify --closure-cache`) ou un cache de
vérification distribué partagé (`verum verify --distributed-cache <URL>`)
pour réutiliser les résultats vérifiés entre les exécutions CI.

## Publication et re-vérification {#publication-and-re-check}

Un corpus est livré sous forme de trois artefacts :

1. **Les sources Verum** (le cog lui-même). Quiconque dispose d'une
   chaîne d'outils Verum peut relancer `verum check` et `verum verify`
   et reproduire exactement les mêmes verdicts de vérification.
2. **Les certificats de preuve natifs** (l'arborescence `certificates/`
   d'artefacts `.vproof` / `verum-native/1`). Les relecteurs peuvent les
   rejouer via `verum check-proof` (y compris avec `--meta-mode`) et
   effectuer des vérifications croisées sur toute exportation compagnon
   `typed-ir` ou `owl2-fs`.
3. **Les rapports d'audit** (issus de
   `verum audit --framework-axioms --format json` et
   `verum audit --proof-honesty --format json`). Quiconque les lit voit
   d'un seul coup d'œil l'intégralité de la frontière de confiance et
   l'inventaire des déclarations.

Cette combinaison maintient chaque assertion vérifiable à travers le
pipeline de vérification de Verum, le vérificateur du noyau de confiance
et l'inventaire d'axiomes relisible par un humain.

## Progression de promotion : `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` fournit un inventaire **purement
syntaxique** (`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`) qui classe chaque `axiom`, `theorem`, `lemma`
et `corollary` de premier niveau en neuf catégories
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) et écrit du texte brut ou du JSON (`--format json`)
sur la sortie standard. Comme il inspecte la syntaxe plutôt que de
rejouer les certificats, utilisez-le pour organiser la relecture plutôt
que comme autorité de preuve.

Promouvoir un `axiom` postulé en un véritable `theorem` exige de :

1. **Énoncer intégralement l'assertion mathématique** — préserver ses
   quantificateurs, sa portée et ses hypothèses explicites plutôt que de
   la réduire à un `ensures true` vide ou à une vérification d'accesseur
   booléen.
2. **Définir les porteurs formels et les relations** — relier les termes
   du théorème aux interfaces livrées sous `core.math.*` (ou aux propres
   modules de fondation du corpus) assorties de véritables invariants.
3. **Construire un terme de preuve vérifié de cet énoncé exact** —
   garder chaque prémisse restante visible dans la signature du théorème
   et décharger la preuve sans admissions silencieuses.
4. **Vérifier par rejeu de certificat et témoins négatifs** — rejouer le
   certificat à travers le noyau et confirmer que des conclusions
   substantiellement altérées ou des prémisses affaiblies sont rejetées.

Voir **[Audit d'honnêteté des preuves](./proof-honesty.md)** pour le
parcours d'audit, les neuf catégories de classification, le schéma JSON
v3 et la frontière entre inventaires syntaxiques et rejeu de certificats.

## Voir aussi {#see-also}

- **[Noyau de confiance](./trusted-kernel.md)** — le cœur LCF par lequel
  passent les certificats de chaque corpus.
- **[Axiomes de cadre](./framework-axioms.md)** — comment
  `@framework(name, "citation")` met en évidence la stratification.
- **[Exportation de preuves](./proof-export.md)** — cibles d'exportation
  admises, formats de certificats natifs et conditions de l'exportation
  de preuves externes.
- **[Audit d'honnêteté des preuves](./proof-honesty.md)** — parcours
  `verum audit --proof-honesty`, classification en neuf catégories et
  discipline de promotion `axiom` → `theorem`.
- **[Flux CLI](./cli-workflow.md)** — référence des commandes
  `verum audit`, `verum verify`, `verum check-proof` et `verum export`.
