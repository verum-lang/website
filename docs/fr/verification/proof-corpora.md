---
sidebar_position: 8
title: "Corpus de preuves"
description: "Comment les corpus de preuves à grande échelle sont structurés sous Verum — organisation, stratification, suivi d'état et CI à porte de publication."
locale: "fr"
canonicalId: "verification/proof-corpora"
canonicalSha256: "a11516a24f50859d"
slug: "/fr/docs/verification/proof-corpora"
---

# Corpus de preuves {#proof-corpora}

L'infrastructure de vérification de Verum — la répartition en couches
`@verify(...)`, l'attribution d'axiomes `@framework(name, "citation")`,
le noyau `verum_kernel` de style LCF,
`verum audit --framework-axioms` et `verum export
--to {dedukti, coq, lean, metamath}` — est conçue pour prendre en
charge **tout** corpus de preuves à grande échelle.

Cette page décrit à quoi ressemble un corpus de preuves sous Verum :
l'organisation de son cog, la manière dont il stratifie les théorèmes
par niveau de confiance, la carte de suivi d'état imposée par la porte
CI et le flux de publication qui transforme un corpus en un artefact
vérifiable entre outils.

## Ce qu'est un corpus de preuves {#what-a-proof-corpus-is}

Un corpus de preuves est un projet externe — un cog dans le registre
de paquets de Verum — qui :

1. Déclare une collection de théorèmes, lemmes et corollaires couvrant
   un domaine mathématique ou scientifique défini.
2. Stratifie ses théorèmes à l'aide de balises `@framework(name, …)`
   afin que la frontière de confiance soit énumérable via
   `verum audit --framework-axioms`.
3. Active la stratégie `@verify(certified)` pour les théorèmes soumis
   à la porte de publication et des stratégies inférieures (`Fast` /
   `Static` / `Formal` / `Thorough`) pour les lemmes internes.
4. Émet des certificats rejoués par le noyau qui font l'objet d'une
   vérification croisée avec au moins un assistant de preuve externe
   (Lean / Coq / Dedukti / Metamath).

Un corpus n'est pas une extension de la stdlib — c'est un
*consommateur* de Verum. La stdlib de Verum fournit les primitives
(`core.math`, `core.theory_interop`, `core.proof.tactics`,
`core.verify`) ; les corpus les assemblent en bibliothèques de
théorèmes propres à chaque discipline.

## Organisation type {#typical-layout}

Un corpus de preuves Verum est un cog ordinaire doté de conventions
d'organisation supplémentaires :

- un fichier `verum.toml` muni d'un manifeste de profil de recherche
  (délais d'expiration, valeurs par défaut de `@verify`, ensemble
  autorisé d'axiomes de cadre) ;
- `src/` découpé en sous-répertoires stratifiés, des fondations vers
  des contenus de plus en plus stratifiés.
  Noms de couches typiques utilisés par les corpus physiques ou
  catégoriques :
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
- une arborescence `tests/` avec des contrôles croisés de régression et
  de référence numérique ;
- une arborescence `certificates/` contenant les sous-répertoires
  `coq/`, `lean/`, `dedukti/` et `metamath/` alimentés par
  `verum export --to {coq, lean, dedukti, metamath}` ;
- un fichier `theorem_index.md` sous forme de carte d'état régénérée
  automatiquement — chaque théorème avec son étiquette de rigueur et
  ses dépendances aux axiomes de cadre.

Tout corpus qui respecte cette organisation est éligible au traitement
CI de porte de publication décrit ci-dessous.

## Stratification {#stratification}

Les corpus qui mêlent contenu de cœur rigoureux et contenu conditionnel
à un cadre stratifient les théorèmes en quatre niveaux :

| Strate                        | Description |
|-------------------------------|-------------|
| **Cœur rigoureux**            | Prouvable à partir des premiers principes au sein de la théorie des types dépendants / de raffinement / cubique de Verum. Le niveau de rigueur le plus élevé ; aucune balise `@framework` sur le théorème lui-même. |
| **Conditionnel à un cadre**   | Repose sur des résultats postulés issus de cadres mathématiques externes (par ex. Lurie HTT, Schreiber DCCT, reconstruction de Connes, classification de Petz, catastrophe d'Arnold–Mather, cohérence de Baez–Dolan). Chaque dépendance de ce type est déclarée via `@framework(name, "citation")`. |
| **Stratifié / interprétatif** | Contenu de rigueur mixte — partiellement rigoureux, partiellement interprétatif ; différé à une formalisation ultérieure. |
| **Divers**                    | Notes historiques, corollaires, dépliages définitionnels. |

Les marqueurs `@framework` rendent les strates vérifiables
mécaniquement : `verum audit --framework-axioms` énumère chaque
théorème conditionnel à un cadre dans le corpus ainsi que ses
citations.

## Pourquoi chaque fonctionnalité de Verum compte pour un corpus {#why-every-verum-feature-matters-for-a-corpus}

| Fonctionnalité Verum        | Rôle dans le corpus |
|-----------------------------|---------------------|
| **Types de raffinement**    | `type FiniteDim is Dimension { self == 7 };` fixe une contrainte de domaine au niveau du type — le solveur SMT décharge la compatibilité à chaque site d'appel sans vérifications à l'exécution. |
| **Σ / Π dépendants**        | Tableaux indexés par la longueur (par ex. d'opérateurs de Kraus) ; types Π pour les constructions en tour ; types Σ pour les données de triplets spectraux. |
| **HoTT cubique**            | Théorèmes à valeurs de chemins (`Path<A>(ρ*, φ(ρ*))` est computationnel, pas axiomatique). Les méta-arguments des problèmes difficiles (positivité de Gödel–Lawvere) nécessitent des types de chemins. |
| **`@framework(...)`**       | Chaque citation issue de Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan est un attribut typé. `verum audit --framework-axioms` en énumère l'ensemble exact. |
| **`verum verify`**          | Décharge les obligations de raffinement + `ensures` via le routeur de capacités SMT. Les contre-exemples remontent automatiquement dans le diagnostic lorsqu'une étape échoue. |
| **`verum export`**          | Émet des certificats Lean / Coq / Dedukti / Metamath en conservant en ligne, sous forme de commentaire, chaque marqueur d'axiome de cadre — des relecteurs externes peuvent rejouer la preuve sous leur propre axiomatisation. |
| **`verum audit`**           | L'auditeur de porte de publication. Liste l'ensemble complet des axiomes de cadre utilisés par tout théorème accessible depuis l'API publique du corpus. |

## Suivi d'état {#status-tracking}

Une carte d'état de mécanisation à l'emplacement `docs/theorem_index.md`
(non générée aujourd'hui — le fichier n'existe pas) est régénérée
automatiquement par un script adossé à `verum audit` et suit, pour
chaque théorème :

- le niveau de rigueur (l'une des quatre strates ci-dessus) ;
- les dépendances `@framework` (le cas échéant) ;
- la stratégie de vérification sous laquelle il se clôt
  (`fast` / `static` / `formal` / `thorough` / `certified`) ;
- l'état d'exportation pour chaque prouveur cible.

La CI à porte de publication fait échouer la compilation si un théorème
du *cœur rigoureux* régresse à `@verify(fast)` ou en dessous, et émet un
avertissement lorsqu'un théorème *conditionnel à un cadre* perd une
balise de cadre (indiquant que la preuve dépend accidentellement d'un
élément extérieur à son cadre déclaré).

## Intégration CI à porte de publication {#release-gate-ci-integration}

Un pipeline CI type pour un corpus de preuves sous Verum exécute
quatre portes :

1. **Analyse syntaxique + vérification de types** — `verum check --strict`.
   Échoue à la moindre erreur de typage.
2. **Vérification complète** — `verum verify --mode proof
   --strategy certified`. Échoue sur toute obligation non prouvée ou
   divergence lors du rejeu par le noyau.
3. **Audit des axiomes de cadre** — `verum audit
   --framework-axioms --format json`. La sortie est comparée à une
   référence validée ; la CI échoue si l'ensemble d'axiomes dérive
   silencieusement.
4. **Aller-retour d'exportation entre outils** — `verum export --to
   lean`, puis invocation de `lean` sur le fichier exporté. Exécuté
   chaque semaine sur une matrice dédiée ; les échecs sont signalés
   sans être bloquants.

La séquence complète s'exécute en moins de 30 minutes pour des corpus
comptant jusqu'à ~300 théorèmes sur un exécuteur GitHub Actions
standard ; les corpus plus volumineux nécessitent un cache de
vérification distribué (`--distributed-cache`) pour rester dans des
budgets CI d'une heure.

## Publication et re-vérification {#publication-and-re-check}

Un corpus est livré sous forme de trois artefacts :

1. **Les sources Verum** (le cog lui-même). Quiconque dispose d'une
   chaîne d'outils Verum peut relancer la vérification et s'attendre au
   même verdict `sat/unsat/verified`.
2. **Les certificats exportés** (l'arborescence `certificates/`).
   Quiconque dispose du noyau du prouveur cible peut re-vérifier
   l'ensemble des énoncés sans exécuter Verum.
3. **Le rapport d'audit** (issu de `verum audit
   --framework-axioms --format json`). Quiconque le lit voit d'un seul
   coup d'œil l'intégralité de la frontière de confiance.

Cette combinaison rend les assertions du corpus vérifiables à trois
couches indépendantes : le noyau de Verum, le noyau de chaque prouveur
cible et l'énumération d'axiomes relisible par un humain.

## Progression de promotion : `@axiom` → `@theorem` {#promotion-progress-axiom-theorem}

L'indicateur phare d'un corpus est la proportion constituée de
*@theorem honnêtes* dotés d'un corps de preuve structuré re-vérifié par
le noyau, par opposition aux emplacements réservés
`() -> Bool ensures true`. `verum audit --proof-honesty` classe chaque
théorème ou axiome public dans l'une des cinq catégories et émet des
totaux par ligne et par lignée vers `audit-reports/proof-honesty.json`.

Le schéma de promotion qui convertit un `@axiom` tautologique en un
`@theorem` paramétré par témoin consiste à :

1. **Identifier le protocole porteur naturel** sur lequel porte
   l'axiome — le corpus verum-msfs-corpus met cela en œuvre sur
   `&LAbsCandidate`, `&DualLAbsCandidate`, `&DiakrisisPrimitive`,
   `&SSMembership`, `&StrictInclusionWitness`, `&OpenQuestion`.
2. **Renforcer la signature de l'axiome** pour qu'elle prenne
   `(p: &Carrier) -> Bool [requires <prereq>] ensures p.<accessor>()`.
3. **Promouvoir les théorèmes en aval** en `@theorem` dotés de corps de
   preuve structurés : `proof { apply <ax_n>(p); apply <ax_m>(p); }`.
   La trace de re-vérification du noyau parcourt chaque axiome cité sur
   chaque site.

Voir **[Audit d'honnêteté des preuves](./proof-honesty.md)** pour le
parcours d'audit, la sémantique de classification, le schéma JSON et
l'inventaire complet des protocoles porteurs livrés sous `core.math.*`.

## Voir aussi {#see-also}

- **[Noyau de confiance](./trusted-kernel.md)** — le cœur LCF par lequel
  passent tous les théorèmes d'un corpus.
- **[Axiomes de cadre](./framework-axioms.md)** — comment
  `@framework(name, "citation")` met en évidence la stratification.
- **[Exportation de preuves](./proof-export.md)** — formats de
  certificats par cible et vérification par aller-retour.
- **[Audit d'honnêteté des preuves](./proof-honesty.md)** — parcours
  `verum audit --proof-honesty` et surface de protocoles porteurs
  `core.math.*` pour les promotions `@axiom` → `@theorem`.
- **[Flux CLI](./cli-workflow.md)** — référence des commandes
  `verum audit`, `verum verify` et `verum export`.
