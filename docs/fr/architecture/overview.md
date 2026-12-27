---
sidebar_position: 1
title: "Vue d’ensemble de l’architecture"
description: "L’architecture en couches du compilateur Verum — VBC en premier, routage SMT par capacités et distinction des deux sens du terme « niveau »."
locale: "fr"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/fr/docs/architecture/overview"
---

# Vue d’ensemble de l’architecture {#architecture-overview}

Verum est un compilateur **orienté VBC (Verum Bytecode)** : chaque programme est abaissé vers du bytecode Verum, et le VBC s’exécute via **deux niveaux d’exécution de production** — l’**interpréteur VBC de Niveau 0** ou le **code natif LLVM AOT de Niveau 1**. Un chemin compagnon **MLIR AOT** compile à l’avance les noyaux `@device(gpu)` en binaires GPU intégrés à l’exécutable final. Des points d’entrée JIT expérimentaux (`execute_llvm_jit` et `run_mlir_jit` dans `verum_compiler::pipeline`, activés derrière `CompilationMode::Jit` et `CompilationMode::MlirJit`) existent pour le développement interactif et le rechargement à chaud, mais le JIT n’est pas un niveau d’exécution de production.

**« Niveau » (*tier*) désigne deux notions différentes dans cette base de code, et les confondre constitue la méprise la plus fréquente à la lecture de cette page.** Les niveaux d’exécution sont le Niveau 0 (interpréteur VBC) et le Niveau 1 (compilateur natif LLVM AOT). Les niveaux CBGR (références générationnelles à capacités) correspondent aux trois types de références — `&T` (vérifiée à l’exécution), `&checked T` et `&unsafe T` (surcoût nul de vérification au déréférencement en mode AOT) — et ce sont eux que nomme `CbgrTier::Tier0/1/2` dans `verum_vbc`. Le compilateur est un espace de travail Rust de 43 membres organisé en cinq couches, plus une fine couche 1.5 de définitions de types de protocole partagés destinée à rompre ce qui serait autrement une dépendance circulaire entre le système de types et le backend SMT.

## Démarrage rapide {#quick-start}

Exécutez un court programme autonome qui traverse toute la pile du compilateur — analyseur lexical, analyseur syntaxique, vérifieur de types de raffinement, vérification d’emprunt CBGR et exécution VBC :

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Parcours de lecture {#reading-paths}

Selon ce que vous recherchez :

- **Vous voulez simplement utiliser Verum ?** Passez cette section. Rendez-vous sur
  [présentation du langage](/fr/docs/language/overview).
- **Curieux des mécanismes internes ?** Lisez cette page, puis
  [pipeline de compilation](/fr/docs/architecture/compilation-pipeline),
  puis [bytecode VBC](/fr/docs/architecture/vbc-bytecode).
- **Vous contribuez au compilateur ?** Lisez cette page, puis
  [carte des crates](/fr/docs/architecture/crate-map),
  puis la crate correspondant au domaine sur lequel vous intervenez.
- **Vous déboguez un problème du compilateur ?** Identifiez la crate probable dans la
  [carte des crates](/fr/docs/architecture/crate-map) et suivez sa colonne `Key files`.
- **Vous écrivez un outil (fuzzer, linter, traducteur) ?** Lisez
  [bytecode VBC](/fr/docs/architecture/vbc-bytecode) — le VBC est la
  représentation intermédiaire stable.

## Vue globale {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph L0["Couche 0 — Fondation"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Couche 1 — Analyse syntaxique"]
        L1A["Chemin compilation : verum_lexer (scanner natif) → verum_fast_parser → verum_ast"]
        L1B["Chemin IDE : verum_parser · verum_syntax (arbre rouge-vert sans perte)"]
    end

    subgraph L15["Couche 1.5 — Types de protocole partagés"]
        L15A["verum_protocol_types<br/>définitions de types partagées (sans logique)"]
    end

    subgraph L2["Couche 2 — Système de types + vérification"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>suite d’analyse des références (échappement · NLL · Polonius · …)"]
        L2C["verum_smt<br/>couche SMT routée par capacités"]
        L2D["verum_verification<br/>VCGen · Hoare · tactiques"]
        L2E["verum_modules<br/>résolveur · cohérence · chargeur parallèle"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>vérifieurs portables verum-native/1 · noyau de confiance LCF"]
        L2G["verum_core<br/>IR typée du pipeline"]
    end

    subgraph L3["Couche 3 — Exécution (VBC en premier)"]
        L3A["verum_vbc<br/>bytecode · interpréteur Niveau 0 · génération de code"]
        L3B["verum_codegen<br/>LLVM AOT Niveau 1 (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Couche 4 — Orchestration & outils"]
        L4A["verum_compiler<br/>pipeline · derives · hygiène"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>espace de travail Studio · outils d’agent"]
        L4D["verum_stdlib_precompiler<br/>archive stdlib construite à la compilation"]
    end

    OUT[["Exécutable / résultat interprété"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR typée" --> L3
    L3 --> L4 --> OUT
```

## Aperçu des crates principales {#key-crates-at-a-glance}

| Crate | Rôle |
|-------|------|
| `verum_common`         | Primitives de types sémantiques (`List`, `Text`, `Map`, …) et constantes de disposition mémoire partagées. |
| `verum_fast_parser`    | Parseur récursif descendant principal — directement vers l’AST sur le chemin de compilation. |
| `verum_ast`            | Définitions des nœuds d’AST et registre des méta-fonctions. |
| `verum_syntax`         | Arbre rouge-vert sans perte pour le formateur et l’IDE (absent du chemin de compilation). |
| `verum_protocol_types` | Définitions de types partagées pour les protocoles / GAT / prédicats CBGR (sans logique). |
| `verum_types`          | Inférence, unification, types de raffinement, types cubiques, types dépendants, exhaustivité, propriétés computationnelles. |
| `verum_cbgr`           | Suite d’analyse des niveaux de référence (analyse d’échappement, NLL, Polonius, points-to, alias SMT, …). |
| `verum_smt`            | Couche SMT routée par capacités — exécuteur en portefeuille avec validation croisée entre adaptateurs de solveurs. |
| `verum_verification`   | Logique de Hoare, VCGen, évaluateur de tactiques, vérifieur dépendant, rejeu de certificats. |
| `verum_proof`          | Vérifieurs portables autonomes `#![forbid(unsafe_code)]` `verum-native/1` à double substitution + NbE pour certificats. |
| `verum_kernel`         | Noyau de preuve de confiance de style LCF encapsulant `verum_proof`, plus méta-vérifieur, axiomes et exportateurs vers prouveurs. |
| `verum_source_proof`   | Élaboration de preuves source hors processus et travailleur de rejeu borné (`verum-source-replay`). |
| `verum_core`           | IR typée du pipeline — le contrat stable entre l’AST et le noyau. |
| `verum_modules`        | Résolution de modules, cohérence, chargeur parallèle, résolveur de cogs. |
| `verum_vbc`            | Bytecode, interpréteur (Niveau 0), génération de code VBC, monomorphisation, format d’archive. |
| `verum_codegen`        | Backends LLVM AOT (CPU, Niveau 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orchestration des phases, derives, hygiène, stdlib embarquée, compilateur incrémental. |
| `verum_lsp`            | Serveur LSP 3.17. |
| `verum_dap`            | Serveur Debug Adapter Protocol. |
| `verum_workbench`      | Hôte Studio, analyse de projet partagée et opérations d’agent vérifiées. |
| `verum_cli`            | Interface en ligne de commande (binaire `verum`). |

Le tableau met en avant les composants principaux. Les crates de support comprennent :

- `verum_lexer`, `verum_ast_derive` et `verum_stdlib_precompiler` ;
- `verum_error` et `verum_diagnostics` — types d’erreurs et de diagnostics ;
- `verum_parser` — le parseur incrémental sans perte utilisé par
  `verum_lsp`, `vtest` et les tests d’intégration (absent du chemin de
  compilation, qui passe directement par `verum_fast_parser`) ;
- `verum_test_support`, `verum_integration_tests` ;
- les sept crates internes de liaisons LLVM / MLIR sous `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — le projet n’utilise ni `inkwell` ni `melior` ;
- deux crates internes de liaisons vers des solveurs SMT (`cvc5-sys`,
  `z3-src`) derrière `verum_smt` ;
- les cinq crates d’exécution sous `vcs/` : `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Voir **[carte des crates](/fr/docs/architecture/crate-map)** pour la carte complète
des crates de l’espace de travail avec leurs fichiers clés et points d’entrée.

## Résumé du pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · analyse syntaxique (verum_fast_parser)"]
    P2["2 · registre méta"]
    P3["3 · expansion"]
    P3A["3a · contrats (SMT)"]
    P4["4 · sémantique + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contexte"]
    P5["5 · codegen VBC"]
    P6["6 · monomorphisation"]
    P7["7 · exécution<br/>interp Niveau 0 · AOT Niveau 1"]
    P75["7.5 · édition de liens (AOT uniquement)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

La MIR ne se trouve **pas** dans le pipeline principal — elle n’existe que
pour servir le vérifieur SMT et les passes d’optimisation avancées. Détail
complet des phases :
**[pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**.

## Maturité des fonctionnalités {#capability-maturity}

### En production {#production}

- Inférence de types bidirectionnelle avec affinement sensible au flux de données.
- Types de raffinement avec décharge SMT. `@verify(...)` accepte 27
  orthographes qui se projettent sur trois niveaux — `runtime`, `static` et
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` et les trois variantes `coherent_*` se replient tous sur
  `proof` ; la stratégie plus fine qu’ils nomment est dispatchée en aval par
  `VerifyStrategy`, et non par le niveau (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Types dépendants — Π, Σ, types de chemins, univalence computationnelle.
- Normaliseur cubique avec primitives HoTT et HIT.
- Couche SMT routée par capacités qui classe les obligations selon leur
  signature de théorie et choisit le meilleur adaptateur de solveur ; les
  obligations marquées haute assurance peuvent être validées de manière croisée
  en exécutant plusieurs adaptateurs en parallèle.
- Bytecode VBC doté d’un interpréteur de Niveau 0 à table de dispatch.
- Génération de code LLVM AOT de Niveau 1 avec abaissement CBGR sensible au
  niveau (`Ref` / `RefChecked` / `RefUnsafe`) et modules intrinsèques directs
  en LLVM IR / `.ll` sans aucun shim C/C++ écrit par le projet.
- Sûreté mémoire CBGR — une suite d’analyse multi-modules (analyse
  d’échappement, NLL, Polonius, points-to, alias SMT, propriété, durée de vie,
  concurrence, …) alimentant les décisions de niveau par référence.
- Système de modules : sept visibilités — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected`, et privé par
  défaut (`verum_ast::decl::Visibility`) — plus cohérence (orphelin +
  chevauchement + spécialisation), classement des stratégies de rupture de
  cycles et chargement parallèle.
- Concurrence structurée : `async`, `await`, `spawn`, `nursery`,
  exécuteur à vol de travail.
- Types de ressources comptés par le compilateur : `type affine T` (au plus
  une fois) et `type linear T` (exactement une fois). L’obligation exactement
  une fois est vérifiée à chaque `return` ainsi qu’à la fin d’un corps ; les
  paramètres propres d’une fonction en sont exemptés, car un paramètre arrive
  par déplacement et la fin de sa portée est l’endroit où il est détruit.
- Atténuation de capacités au niveau des types : `T with [Read, Write]` peut
  être passé là où `T with [Read]` est requis, et non l’inverse
  (`error<E411>`). Un `T` sans restriction satisfait toute restriction — il
  n’énonce aucune restriction, donc le passer constitue en soi une
  atténuation. Notez que le mot « capacité » est ici distinct de « SMT routé
  par capacités », qui désigne le routage par théories des solveurs SMT.
- Serveur LSP 3.17, serveur de débogage DAP, espace de travail Studio, REPL.
- Une CLI couvrant l’ensemble du cycle de vie d’un projet (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Validé {#validated}

- Chemin MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) déclenché par `@device(gpu)`.
- Archives VBC porteuses de preuves avec rejeu de preuves `verum-native/1` à
  double substitution + NbE (`verum_proof`). `verum export` prend en charge
  `typed-ir` et `owl2-fs` et refuse à défaut sûr l’exportation de théorèmes
  vers des assistants de preuve externes (code de sortie `106`), tandis que
  `verum audit --kernel-soundness` et `--external-prover-replay` exportent le
  catalogue abstrait à 38 règles de schémas de validité du noyau pour Lean,
  Coq, Isabelle (fragment structurel) et Agda (inventaire).
- Génération de différentiation automatique (VJP) pour les fonctions `@differentiable`.
- Types coinductifs avec analyse de productivité.

### Expérimental {#experimental}

- Modes d’exécution JIT expérimentaux (`CompilationMode::Jit` via LLVM
  `ExecutionEngine` et `CompilationMode::MlirJit` via MLIR
  `ExecutionEngine`) pour les flux interactifs de rechargement à chaud — il ne
  s’agit pas de niveaux d’exécution de production.
- Chemin CPU via MLIR (LLVM demeure le backend CPU de production).
- Réflexion de raffinement avancée avec indices d’instanciation de quantificateurs.
- Extensions en logique de séparation dans `verum_verification`.

## Invariants du système {#invariants-of-the-system}

Ces invariants tiennent sur chaque chemin de code et dans chaque phase. Si
vous trouvez une exception, il s’agit presque certainement d’un bogue :

### 1. Le VBC est le point de passage intermédiaire unique {#1-vbc-is-the-single-intermediate}

Chaque programme source se compile vers le VBC. Ni l’interpréteur de Niveau 0
ni le backend LLVM AOT de Niveau 1 ne consomme directement l’AST brut pour
exécuter un programme. Contourner le VBC fragmenterait la sémantique entre les
niveaux et constitue une orientation de conception proscrite.

### 2. La vérification est monotone le long de l’échelle {#2-verification-is-monotone-up-the-ladder}

Si une fonction réussit `@verify(proof)`, elle réussit tous les niveaux plus
souples (`static`, `runtime`). Monter d’un niveau ne rend jamais une fonction
subitement valide — uniquement invalide — si bien que les appelants peuvent
s’appuyer sur les garanties plus strictes de leurs appelés.

Il s’agit d’une propriété de conception, non d’une revérification à l’exécution.
`VerificationLevel` (`Runtime`, `Static`, `Proof`) ne dérive pas `Ord`, et rien
dans le pipeline ne réexécute une fonction à un niveau plus souple pour
confirmer l’implication. Cela tient parce que les niveaux sont imbriqués par
construction — les analyses plus souples sont des obligations strictement plus
faibles sur les mêmes conditions de vérification (VC) — et chaque passe de
vérification préserve cette monotonie.

### 3. Les rétrogradations CBGR sont explicites {#3-cbgr-demotions-are-explicit}

Le compilateur peut **promouvoir** silencieusement `&T` vers `&checked T`
lorsque l’analyse d’échappement réussit. Il ne peut jamais **rétrograder**
silencieusement — une référence de niveau 2 `&unsafe T` exige toujours un
bloc `unsafe` au niveau du code source.

Compiler `fn read(r: &unsafe Cell) -> Int { r.n }` et l’appeler via
`read(&unsafe c)` en dehors d’un bloc `unsafe` est rejeté :

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Les contextes se propagent ; ils ne sont jamais ambiants {#4-contexts-propagate-they-are-never-ambient}

La clause `using [...]` d’une fonction fait autorité. Un appelé ne peut pas
acquérir un contexte que l’appelant n’a pas fourni. Une tâche engendrée par
`spawn` hérite par défaut de la pile de contextes du parent, tandis qu’un
transfert explicite (`spawn using [...]`) écarte tout le reste.

### 5. Aucune allocation cachée {#5-no-hidden-allocation}

Utilisez `Heap.new(value)` pour un propriétaire unique et `Shared.new(value)`
pour un propriétaire à comptage de références. Les collections peuvent réserver
du stockage avec `with_capacity(n)`. Les arènes exposent leur propre API
d’allocation.

### 6. L’exhaustivité est vérifiée là où elle est décidable {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Un `match` sur un type somme ou un `Bool`, sans garde sur aucune branche,
doit couvrir chaque cas ; un cas manquant produit `error<E0601>`, et non une
panique à l’exécution. Les motifs actifs sont opaques — un cas attrape-tout
`_ => …` est requis lorsqu’ils constituent les seules alternatives.

Ce qui n’est délibérément pas vérifié pour l’exhaustivité :

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // accepté — une branche porte une garde,
}                            // et Shade.Blue n’est pas couvert du tout

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // accepté — Int n’a pas d’ensemble fini
}                            // de constructeurs sur lequel être exhaustif
```

Une garde rend la couverture statique imprécise (le vérifieur ne peut pas
décider en général si `Red if n > 0` couvre `Red`), et `Int`, `Float` et
`Text` n’ont pas d’ensemble fini de constructeurs à énumérer. La vérification
d’exhaustivité s’applique spécifiquement aux `match` sans garde sur des types
sommes finis et sur `Bool`.

### 7. Les propriétés computationnelles et les contextes sont visibles dans le type {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum sépare deux mécanismes orthogonaux et expose les deux dans chaque
signature de fonction :

- **Système de contextes (injection de dépendances à l’exécution)** — déclaré
  avec `context`, installé avec `provide` et demandé via
  `using [Logger, Database, ...]`. Les contextes de la bibliothèque standard
  dans `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, plus `Random` réexporté
  depuis `core/context/random.vr`) et les contextes définis par l’utilisateur
  ne sont jamais ambiants ; un site d’appel voit chaque dépendance d’exécution
  requise dans la signature.
- **Propriétés computationnelles (suivi des effets de bord à la compilation)** —
  `Pure`, `IO`, `Async`, `Fallible` et `Mutates` sont suivies à la compilation
  avec un surcoût nul à l’exécution (`verum_types/src/computational_properties.rs`)
  et apparaissent dans des signatures telles que `async fn` et `throws(E)`.

Les primitives intégrées telles que `print`, `assert` et `panic` ne
requièrent pas de clause `using [...]`, tandis que les contextes définis par
l’utilisateur et ceux de la bibliothèque standard l’exigent toujours.

### 8. Une obligation de ressource est comptée, pas suggérée {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` vaut au plus une fois et `type linear T` vaut exactement une
fois, et les deux sont imposés par le compilateur plutôt que par un simple
avertissement de linter. Abandonner une valeur `linear` — atteindre la fin
d’une fonction ou un `return` en la détenant encore — produit
`error<E303>: linear value '...' must be consumed exactly once`. Les
paramètres propres d’une fonction sont exemptés : un paramètre est arrivé par
déplacement et la fin de sa portée est l’endroit où il est détruit, ce qui
autorise des consommateurs canoniques tels que `fn close(h: Handle) { }`.

Consommer une valeur dans chaque branche d’un `match` est accepté car
exactement une branche s’exécute ; la consommer dans une branche et la
réutiliser après le `match` est rejeté.

### 9. Une capacité peut être cédée, jamais acquise {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` peut être passé là où `T with [Read]` est requis.
L’inverse produit `error<E411>`, en nommant ce que porte la valeur et ce qui
était requis. Un `T` sans restriction satisfait toute restriction — il
n’énonce aucune restriction, c’est-à-dire tous les droits, donc le passer
constitue en soi une atténuation.

Une capacité restreint ce qui peut être fait avec une valeur ; elle ne change
pas ce qu’est la valeur, si bien qu’un type enregistrement restreint reste un
enregistrement et ses champs demeurent accessibles — `fn narrow(s: Store with [Read]) -> Int { s.n }`
compile, et les appelants passant soit `Store with [Read, Write]` soit un
`Store` sans restriction y satisfont proprement.

## Flux de données entre les couches {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr source"]
    RG["Arbre rouge-vert<br/>syntaxe sans perte (verum_parser · verum_syntax)"]
    AST["Arbre syntaxique abstrait<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST résolu par noms"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST expansé"]
    VBC["Modules VBC"]
    OUT["Exécutable / archive .cog"]
    LSP[["verum_lsp · renommage · formatage ·<br/>éditions structurées"]]
    CBGR[["Analyse CBGR<br/>(parallèle)"]]
    MONO[["monomorphisation<br/>(parallèle)"]]
    T0[["Niveau 0 : interpréteur VBC"]]
    T1[["Niveau 1 AOT : LLVM IR → natif · MLIR → GPU"]]

    SRC -- "analyse directe vers AST (chemin compilation)" --> AST
    SRC -. "analyse incrémentale sans perte (chemin IDE)" .-> RG
    RG -.-> LSP
    AST -- "résolution + modules" --> NR
    NR -- "inférence de types" --> TA
    TA -.-> CBGR
    TA -- "raffinement + SMT" --> VA
    VA -- "expansion de macros<br/>+ hygiène" --> EA
    EA -.-> MONO
    EA -- "abaissement VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Le chemin de compilation analyse le code source `.vr` directement vers
l’AST via `verum_lexer` et `verum_fast_parser`, sans allocation d’arbre
rouge-vert. L’arbre rouge-vert sans perte (`verum_parser` / `verum_syntax`)
s’exécute sur une branche IDE distincte dédiée à `verum_lsp`, au formatage et
aux opérations incrémentales d’éditeur. Les flèches en pointillés à l’intérieur
du pipeline de compilation indiquent les passes parallèles qui alimentent
l’abaissement.

## Choix de conception clés (et pourquoi) {#key-design-decisions-and-why}

### Pourquoi le VBC comme IR stable ? {#why-vbc-as-the-stable-ir}

Un bytecode stable apporte :
- Un **abaissement unique** du source à l’exécution ; aucune divergence entre
  chemins interprété et compilé.
- Une **surface d’outillage** pour les inspecteurs, désassembleurs, fuzzers
  et caches inter-cogs.
- Une **distribution porteuse de preuves** — les cogs sont livrés sous forme
  d’archives `.cog` contenant le VBC ainsi que des certificats de preuve
  optionnels ; les validateurs peuvent revérifier sans réanalyser le source
  Verum.

### Pourquoi un SMT routé par capacités ? {#why-capability-routed-smt}

Différentes implémentations de solveurs ont des forces différentes — certaines
sont meilleures sur l’arithmétique linéaire et les fragments sans
quantificateurs, d’autres sur les chaînes de caractères, les vecteurs de bits
avec interprétation, la recherche de modèles finis ou certaines combinaisons
de théories. Le routeur par capacités classe chaque obligation selon sa
signature de théorie et la dirige vers l’adaptateur le mieux adapté.
L’exécuteur en portefeuille peut également effectuer une validation croisée en
exécutant plusieurs adaptateurs en parallèle pour les obligations à haute
assurance. L’interface est indépendante des solveurs, de sorte que les
adaptateurs peuvent être échangés sans toucher au pipeline de vérification.

### Pourquoi trois niveaux CBGR ? {#why-three-cbgr-tiers}

Un niveau unique impose un compromis : soit payer la vérification à chaque
déréférencement partout, soit reporter la sûreté manuelle des durées de vie
sur des pointeurs bruts. Trois niveaux permettent au compilateur de promouvoir
automatiquement là où l’analyse d’échappement prouve la sûreté, de conserver
par défaut les vérifications générationnelles à l’exécution lorsque les
références s’échappent, et de ne payer le coût de la sûreté que là où elle
est nécessaire.

### Pourquoi un orchestrateur de phases unifié dans `verum_compiler` ? {#why-unified-verumcompiler-phase-orchestrator}

Les phases ont des dépendances non triviales — CBGR a besoin des types, mais
aussi des types affinés par les gardes ; l’expansion de macros peut produire de
nouveaux types qui relancent l’inférence. Un orchestrateur unique doté d’un
DAG déclaratif de phases est plus simple à raisonner que des implémentations
de phases dispersées par crate.

## Documents de cette section {#documents-in-this-section}

- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — les phases 0 à 7.5 en détail.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — carte des opcodes,
  format de module, interpréteur.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** —
  interpréteur Niveau 0 vs AOT Niveau 1, double chemin GPU, ordonnanceur asynchrone.
- **[Mécanismes internes CBGR](/fr/docs/architecture/cbgr-internals)** —
  disposition d’en-tête, bits de capacité, opcodes de niveau VBC, dialecte MLIR.
- **[Génération de code](/fr/docs/architecture/codegen)** — backends LLVM AOT
  (CPU) et MLIR AOT (GPU).
- **[Contrats d’intrinsèques et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts)**
  — autorité de dispatch des intrinsèques VBC, abaissement sans shim C,
  contrats de référence retournée et de tampon d’octets FFI.
- **[Architecture en anneaux de la stdlib](/fr/docs/architecture/stdlib-ring-architecture)**
  — anneaux en couches de la bibliothèque standard `core/` et frontières de dépendances.
- **[Architecture sans libc](/fr/docs/architecture/no-libc-architecture)**
  — frontières OS de l’AOT Niveau 1 et règles d’audit d’édition de liens.
- **[Noyau de confiance](/fr/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` et frontières de la TCB.
- **[Intégration SMT](/fr/docs/architecture/smt-integration)** — comment les
  adaptateurs de solveurs sont câblés.
- **[Pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — mécanismes internes des solveurs des Phases 3a et 4.
- **[Compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — empreintes et stratégie de cache.
- **[Environnement d’exécution (θ+)](/fr/docs/architecture/execution-environment)**
  — mémoire unifiée / capacités / récupération / concurrence par tâche.
- **[Carte des crates](/fr/docs/architecture/crate-map)** — toutes les 43
  crates de l’espace de travail avec fichiers clés et ordre de construction.
