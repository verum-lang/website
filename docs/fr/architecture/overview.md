---
sidebar_position: 1
title: "Vue d’ensemble de l’architecture"
description: "L’architecture en couches du compilateur Verum — VBC d’abord, SMT routé par capacités et séparation des deux sens du terme « niveau »."
locale: "fr"
canonicalId: "architecture/overview"
canonicalSha256: "c847fcc92a982bea"
slug: "/fr/docs/architecture/overview"
---

# Vue d’ensemble de l’architecture {#architecture-overview}

Verum est un compilateur **VBC d’abord** : chaque programme est abaissé vers le
Verum Bytecode (VBC), puis le VBC est soit interprété, soit compilé en code natif via
LLVM. Un chemin MLIR distinct émet des binaires GPU pour le code `@device(gpu)`,
et LLVM comme MLIR disposent également d’un point d’entrée JIT
(`execute_llvm_jit`, `run_mlir_jit` dans `verum_compiler::pipeline`).

**« Niveau » (Tier) désigne deux choses différentes dans cette base de code, et les confondre
est l’erreur de lecture la plus fréquente sur cette page.** Les niveaux d’EXÉCUTION sont
l’interpréteur et le compilateur AOT. Les niveaux CBGR sont les trois
sortes de références — `&T` (vérifiée à l’exécution), `&checked T` et
`&unsafe T` (toutes deux sans coût) — et c’est ce que `CbgrTier::Tier0/1/2` dans
`verum_vbc` nomme. Le compilateur est un workspace Rust organisé
en cinq couches, plus une fine couche 1.5 de définitions de types de protocoles
partagées afin de rompre ce qui serait autrement une dépendance circulaire
entre le système de types et le backend SMT.

## Parcours de lecture {#reading-paths}

Selon ce qui vous amène ici :

- **Vous voulez simplement utiliser Verum ?** Passez cette section. Allez à
  [vue d’ensemble du langage](/fr/docs/language/overview).
- **Curieux des rouages internes ?** Lisez cette page, puis
  [pipeline de compilation](/fr/docs/architecture/compilation-pipeline),
  puis [bytecode VBC](/fr/docs/architecture/vbc-bytecode).
- **Vous contribuez au compilateur ?** Lisez cette page, puis la
  [carte des crates](/fr/docs/architecture/crate-map),
  puis la crate dont vous touchez le domaine.
- **Vous déboguez un problème du compilateur ?** Trouvez la crate probable dans la
  [carte des crates](/fr/docs/architecture/crate-map) et suivez sa colonne
  `Key files`.
- **Vous écrivez un outil (fuzzer, linter, traducteur) ?** Lisez
  [bytecode VBC](/fr/docs/architecture/vbc-bytecode) — le VBC est
  l’intermédiaire stable.

## Vue globale {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph L0["Couche 0 — Fondations"]
        L0A[verum_common · verum_error]
    end

    subgraph L1["Couche 1 — Analyse syntaxique"]
        L1A["verum_lexer (logos) → verum_fast_parser"]
        L1B["verum_ast · verum_syntax<br/>arbre rouge-vert sans perte"]
    end

    subgraph L15["Couche 1.5 — Types de protocoles partagés"]
        L15A["verum_protocol_types<br/>défs de types partagées (sans logique)"]
    end

    subgraph L2["Couche 2 — Système de types + vérification"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>suite d’analyse de références (échappement · NLL · Polonius · …)"]
        L2C["verum_smt<br/>couche SMT routée par capacités"]
        L2D["verum_verification<br/>VCGen · Hoare · tactiques"]
        L2E["verum_modules<br/>résolveur · cohérence · chargeur parallèle"]
        L2F["verum_kernel<br/>vérificateur de confiance style LCF"]
        L2G["verum_core<br/>IR typé du pipeline"]
    end

    subgraph L3["Couche 3 — Exécution (VBC d’abord)"]
        L3A["verum_vbc<br/>bytecode · interpréteur · codegen"]
        L3B["verum_codegen<br/>LLVM (CPU) · MLIR (GPU)"]
    end

    subgraph L4["Couche 4 — Orchestration et outils"]
        L4A["verum_compiler<br/>pipeline · derives · hygiène"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>espace de travail Studio · outils d’agents"]
        L4D["verum_stdlib_precompiler<br/>archive stdlib à la compilation"]
    end

    OUT[["Exécutable / résultat interprété"]]

    SRC --> L0 --> L1 --> L15 --> L2
    L2 -- "IR typé" --> L3
    L3 --> L4 --> OUT
```

## Les crates clés en un coup d’œil {#key-crates-at-a-glance}

| Crate | Rôle |
|-------|------|
| `verum_common`         | Primitives de types sémantiques (`List`, `Text`, `Map`, …) et constantes de disposition partagées. |
| `verum_fast_parser`    | Parseur principal par descente récursive — directement vers l’AST. |
| `verum_ast`            | Définitions des nœuds de l’AST. |
| `verum_syntax`         | Arbre rouge-vert sans perte pour le formateur et l’IDE. |
| `verum_protocol_types` | Définitions partagées de types de protocoles / GAT / prédicats CBGR (sans logique). |
| `verum_types`          | Inférence, unification, raffinement, cubique, dépendant, exhaustivité. |
| `verum_cbgr`           | Suite d’analyse des niveaux de références (échappement, NLL, Polonius, points-to, alias SMT, …). |
| `verum_smt`            | Couche SMT routée par capacités — exécuteur en portefeuille avec validation croisée entre adaptateurs de solveurs. |
| `verum_verification`   | Logique de Hoare, VCGen, évaluateur de tactiques, vérificateur dépendant, rejeu de certificats. |
| `verum_kernel`         | Noyau de confiance style LCF — unique membre de la TCB. |
| `verum_core`           | IR typé du pipeline — contrat stable entre l’AST et le noyau. |
| `verum_modules`        | Résolution de modules, cohérence, chargeur parallèle, résolveur de cogs. |
| `verum_vbc`            | Bytecode, interpréteur (Niveau 0), codegen VBC, monomorphisation, format d’archive. |
| `verum_codegen`        | Backends LLVM (CPU) + MLIR (GPU). |
| `verum_compiler`       | Orchestration des phases, derives, hygiène, stdlib embarquée, compilateur incrémental. |
| `verum_lsp`            | Serveur LSP 3.17. |
| `verum_dap`            | Serveur Debug Adapter Protocol. |
| `verum_workbench`      | Hôte Studio, analyse partagée de projet et opérations d’agents examinées. |
| `verum_cli`            | Interface en ligne de commande (binaire `verum`). |

Le tableau met en avant les composants principaux. Les crates de support comprennent :

- `verum_lexer` (présente dans le diagramme ci-dessus, absente du tableau) et
  `verum_stdlib_precompiler` (de même) ;
- `verum_error` et `verum_diagnostics` — types d’erreurs et de diagnostics ;
- `verum_parser` — le parseur IDE, sans perte et incrémental. Il ne se trouve
  **pas** sur le chemin de compilation, qui passe par `verum_fast_parser` ;
  `verum_lsp` est son consommateur ;
- `verum_test_support`, `verum_integration_tests`, `cvc5-sys` ;
- les sept crates de liaisons LLVM / MLIR intégrées dans l’arborescence sous `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — le projet n’utilise pas `inkwell` ;
- les cinq crates d’exécuteurs sous `vcs/` : `vtest`, `vbench`, `vfuzz`,
  `isabelle_graph_import`, `meta_engines`.

Voir **[carte des crates](/fr/docs/architecture/crate-map)** pour chaque crate
avec ses fichiers clés et points d’entrée.

## Résumé du pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · analyse syntaxique"]
    P2["2 · registre méta"]
    P3["3 · expansion"]
    P3A["3a · contrats (SMT)"]
    P4["4 · sémantique + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contexte"]
    P5["5 · codegen VBC"]
    P6["6 · monomorphisation"]
    P7["7 · exécution<br/>Niv. 0 interp · Niv. 1 AOT"]
    P75["7.5 · édition de liens (AOT uniquement)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

Le MIR ne se trouve **pas** dans le pipeline principal — il n’existe que pour servir
le vérificateur SMT et les passes d’optimisation avancées. Détail complet des phases :
**[pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**.

## Ce qui est implémenté aujourd’hui {#what-s-implemented-today}

### Prêt pour la production {#production-ready}

- Inférence de types bidirectionnelle avec affinement sensible au flot de données.
- Types de raffinement avec décharge SMT. `@verify(...)` accepte 27
  orthographes qui se projettent sur TROIS niveaux — `runtime`, `static` et
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` et les trois variantes `coherent_*` se réduisent tous à
  `proof` ; la stratégie plus fine qu’ils nomment est distribuée en aval par
  `VerifyStrategy`, et non par le niveau. (`verum_verification::level`,
  `VerificationLevel::from_annotation`.)
- Types dépendants — Π, Σ, types de chemins, univalence computationnelle.
- Normaliseur cubique avec primitives HoTT et HITs.
- Couche SMT routée par capacités qui classe les obligations selon leur signature
  de théorie et choisit le meilleur adaptateur de solveur ; les obligations marquées
  haute assurance peuvent être validées par recoupement en exécutant plusieurs adaptateurs
  en parallèle.
- Bytecode VBC avec tables d’opcodes primaire + étendue et un
  interpréteur à table de dispatch.
- Codegen AOT LLVM avec abaissement CBGR sensible au niveau
  (`Ref` / `RefChecked` / `RefUnsafe`).
- Sûreté mémoire CBGR — une suite d’analyses multi-modules (analyse d’échappement, NLL,
  Polonius, points-to, alias SMT, possession, durée de vie, concurrence, …)
  alimentant les décisions de niveau par référence.
- Système de modules : sept visibilités — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected`, et
  privé par défaut (`verum_ast::decl::Visibility`) — plus la cohérence
  (orphelin + chevauchement + spécialisation), classement des stratégies de rupture de cycles et
  chargement parallèle.
- Concurrence structurée : `async`, `await`, `spawn`, `nursery`,
  exécuteur à vol de travail.
- Types de ressources comptés par le compilateur : `type affine T` (au plus une fois)
  et `type linear T` (exactement une fois). L’obligation « exactement une fois » est
  vérifiée à chaque `return` ainsi qu’à la fin d’un corps ; les propres paramètres
  d’une fonction en sont exemptés, car un paramètre arrive par déplacement en entrée
  et la fin de sa portée est l’endroit où il est détruit.
- Atténuation de capacités en tant que types : `T with [Read, Write]` peut être passé
  là où `T with [Read]` est requis, et non l’inverse
  (`error<E411>`). Un `T` sans restriction satisfait n’importe quelle restriction — il
  n’énonce aucune restriction, donc le passer constitue en soi une atténuation. NOTE :
  le terme est surchargé sur cette page : « SMT routé par capacités » ci-dessous concerne
  la sélection de solveur et n’a rien à voir avec ces capacités-ci.
- Serveur LSP 3.17, serveur de débogage DAP, espace de travail Studio, REPL.
- Un CLI couvrant l’ensemble du cycle de vie d’un projet (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Plus récent mais validé {#newer-but-validated}

- Chemin GPU MLIR (verum.tensor → linalg → gpu → PTX / HSACO / SPIR-V /
  Metal) déclenché par `@device(gpu)`.
- Archives VBC porteuses de preuves avec export Coq / Lean / Dedukti / Metamath.
- Génération d’autodiff (VJP) pour les fonctions `@differentiable`.
- Types coinductifs avec analyse de productivité.

### Expérimental {#experimental}

- Chemin CPU via MLIR (LLVM reste la valeur par défaut pour le CPU).
- Réflexion de raffinement avancée avec indications d’instanciation de quantificateurs.
- Extensions de logique de séparation dans `verum_verification`.

## Invariants du système {#invariants-of-the-system}

Ces invariants valent à travers chaque chemin de code et chaque phase. Si vous
trouvez une exception, il s’agit presque certainement d’un bogue :

### 1. Le VBC est l’intermédiaire unique {#1-vbc-is-the-single-intermediate}

Chaque programme source se compile vers le VBC. Rien — ni l’interpréteur,
ni LLVM, ni le vérificateur — ne regarde l’AST pour produire une sortie.
Contourner le VBC fragmenterait la sémantique et constitue une orientation de
conception strictement proscrite.

### 2. La vérification est monotone le long de l’échelle {#2-verification-is-monotone-up-the-ladder}

Si une fonction réussit `@verify(proof)`, elle réussit tous les niveaux plus lâches
(`static`, `runtime`). Monter d’un niveau ne rend jamais soudainement une fonction
valide — seulement invalide — afin que les appelants puissent s’appuyer sur les garanties
plus strictes de leurs appelés.

CECI EST UNE PROPRIÉTÉ DE CONCEPTION, pas une propriété vérifiée automatiquement. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) ne dérive pas `Ord`, et rien dans
le pipeline ne ré-exécute une fonction à un niveau plus lâche pour confirmer
l’implication. Elle tient parce que les niveaux sont imbriqués par construction —
les analyses plus lâches sont des obligations strictement plus faibles sur les mêmes
conditions de vérification — et elle serait rompue par une analyse plus
lâche de NOM mais posant une question différente. Lisez-la comme un
invariant que les implémentations doivent préserver, non comme un invariant que le compilateur
impose à leur place.

### 3. Les rétrogradations CBGR sont explicites {#3-cbgr-demotions-are-explicit}

Le compilateur peut **promouvoir** `&T` en `&checked T` silencieusement (l’analyse
d’échappement a réussi). Il ne peut jamais **rétrograder** silencieusement — un
`&unsafe T` de niveau 2 exige toujours un bloc `unsafe` au niveau du source.

Vérifié en compilant `fn read(r: &unsafe Box) -> Int { r.n }` et en
l’appelant par `read(&unsafe b)`, ce qui est refusé :

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

— un refus qui, tel qu’imprimé ci-dessus, ne porte aucun code d’erreur, de sorte qu’un contrôle
filtrant sur `error<E…>` attribuerait un score nul à cet invariant.

### 4. Les contextes se propagent ; ils ne sont jamais ambiants {#4-contexts-propagate-they-are-never-ambient}

La clause `using [...]` d’une fonction fait autorité. Un appelé ne peut pas
acquérir un contexte que l’appelant n’a pas fourni. Une tâche engendrée
hérite par défaut de la pile de contextes du parent, mais un transfert explicite
(`spawn using [...]`) supprime tout le reste.

### 5. Aucune allocation cachée {#5-no-hidden-allocation}

Utilisez `Heap.new(value)` pour un propriétaire unique et `Shared.new(value)` pour un
propriétaire à comptage de références. Les collections peuvent réserver de l’espace avec
`with_capacity(n)`. Les pools d’arènes exposent leur propre API d’allocation.

### 6. L’exhaustivité est vérifiée là où elle peut être décidée {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Un `match` sur une VARIANTE ou un `Bool`, sans garde sur aucune branche, doit
couvrir chaque cas ; un cas manquant produit `error<E0601>`, pas une panique à l’exécution.
Les motifs actifs sont opaques — un cas attrape-tout `_ => …` est requis lorsqu’ils
sont les seules alternatives.

CE QUI N’EST PAS VÉRIFIÉ, et c’est délibéré plutôt qu’un oubli :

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

Une garde rend l’analyse imprécise (le vérificateur ne peut pas décider si
`Red if n > 0` couvre `Red`), et `Int`, `Float` et `Text` n’ont aucun
ensemble fini de constructeurs à couvrir. Les deux cas poursuivent vers le comportement
normal d’un `match` à l’exécution lorsque rien ne correspond, de sorte que cet invariant
concerne les VARIANTES, pas tout `match`. Vérifié en compilant les trois
programmes ci-dessus.

### 7. Les effets sont visibles dans le type {#7-effects-are-visible-in-the-type}

`async fn`, `throws(E)`, `using [Logger, Database, ...]` — tous les
effets apparaissent dans le type de la fonction. Un site d’appel sait exactement
ce qu’une fonction fait sans ouvrir son corps. Le système de types
refuse de les cacher. (Les effets intégrés comme `print` / `assert` /
`panic` n’ont pas besoin d’une clause `using` ; les contextes définis par l’utilisateur dans
`core/context/standard.vr` — Logger, Database, Clock, Metrics,
RateLimiter — en ont besoin.)

### 8. Une obligation de ressource est comptée, pas suggérée {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` vaut « au plus une fois » et `type linear T` vaut « exactement une fois »,
et les deux sont décidés par le compilateur plutôt que par un linter. Abandonner une
valeur `linear` — atteindre la fin d’une fonction, ou un `return`, en la détenant
encore — provoque `error<E303>`. Les propres paramètres d’une fonction sont exemptés :
un paramètre est arrivé par déplacement en entrée et la fin de sa portée est l’endroit où il est
détruit, donc exiger qu’il soit de nouveau déplacé rendrait
`fn close(h: Handle) { }` — le consommateur canonique — la seule chose qu’un
type linéaire ne pourrait pas avoir.

Consommer une valeur dans CHAQUE branche d’un `match` est correct et accepté,
car exactement une branche s’exécute. La consommer dans une branche et l’utiliser après
le match est refusé, car une exécution atteint les deux.

Vérifié en compilant trois programmes : une variable locale `linear` abandonnée donne
`error<E303>: linear value 'h' must be consumed exactly once` ; le
`match` de validation-ou-annulation sur une valeur `affine` se compile proprement ; et
l’atténuation plus un argument sans restriction (ci-dessous) se compilent proprement.

### 9. Une capacité peut être cédée, jamais acquise {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` peut être passé là où `T with [Read]` est requis.
L’inverse donne `error<E411>`, nommant ce que la valeur porte et ce qui était
requis. Un `T` sans restriction satisfait n’importe quelle restriction — il n’énonce aucune
restriction, c.-à-d. des droits complets, donc le passer constitue en soi une atténuation.

Une capacité restreint ce qui peut être FAIT avec une valeur ; elle ne change pas
ce que la valeur EST, donc un enregistrement restreint reste un enregistrement et ses
champs sont accessibles — `fn narrow(s: Store with [Read]) -> Int { s.n }`
se compile, et tant `wide` (passant `[Read, Write]`) que `plain` (passant
un `Store` sans restriction) l’appellent sans erreur.

## Flux de données à travers les couches {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC["Source .vr"]
    RG["Arbre rouge-vert<br/>syntaxe sans perte"]
    AST["Arbre syntaxique abstrait"]
    NR["AST à noms résolus"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST expansé"]
    VBC["Modules VBC"]
    OUT["Exécutable / archive .cog"]
    LSP[["LSP · renommage · formatage ·<br/>éditions structurées"]]
    CBGR[["Analyse CBGR<br/>(parallèle)"]]
    MONO[["monomorphisation<br/>(parallèle)"]]
    T0[["Interpréteur : interprétation VBC"]]
    T1[["AOT : LLVM IR → natif · MLIR → GPU"]]

    SRC -- "lexing + parsing (C1)" --> RG
    RG -- "extraction AST" --> AST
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

Chaque flèche correspond à une phase du compilateur implémentée dans la crate
correspondante. Les flèches en pointillés sont des **passes parallèles** qui alimentent
l’abaissement principal.

## Décisions de conception clés (et pourquoi) {#key-design-decisions-and-why}

### Pourquoi le VBC comme IR stable ? {#why-vbc-as-the-stable-ir}

Un bytecode stable offre :
- Un **abaissement unique** du source jusqu’à l’exécution ; aucune divergence entre
  les chemins interprété et compilé.
- Une **surface d’outillage** pour les inspecteurs, désassembleurs, fuzzers et
  caches inter-cogs.
- Une **distribution porteuse de preuves** — les cogs sont distribués sous forme d’archives `.cog`
  contenant le VBC ainsi que des certificats de preuve optionnels ; les validateurs peuvent
  revérifier sans réanalyser le source Verum.

### Pourquoi un SMT routé par capacités ? {#why-capability-routed-smt}

Différentes implémentations de solveurs ont des forces différentes — certaines
sont plus performantes sur l’arithmétique linéaire et les fragments sans quantificateurs,
d’autres sur les chaînes, les vecteurs de bits avec interprétation, la recherche de modèles
finis, ou certaines combinaisons de théories. Le routeur de capacités
classe chaque obligation selon sa signature de théorie et la répartit
vers l’adaptateur le mieux adapté. L’exécuteur en portefeuille peut également
valider par recoupement en exécutant plusieurs adaptateurs en parallèle pour les
obligations à haute assurance. L’interface est agnostique vis-à-vis du solveur afin que
les adaptateurs puissent être remplacés sans toucher au pipeline de
vérification.

### Pourquoi trois niveaux CBGR ? {#why-three-cbgr-tiers}

Un niveau unique impose un compromis : soit payer la vérification à chaque déréférencement
(durées de vie style Rust + vérifications à l’exécution), soit s’en remettre au programmeur
(pointeurs bruts). Trois niveaux permettent au compilateur de promouvoir automatiquement
lorsque c’est sûr, de solliciter le programmeur lorsqu’il ne peut pas prouver la sûreté, et de
facturer le coût de la sûreté uniquement là où il est réellement nécessaire.

### Pourquoi un orchestrateur de phases unifié dans `verum_compiler` ? {#why-unified-verumcompiler-phase-orchestrator}

Les phases présentent des dépendances non triviales — CBGR a besoin des types mais aussi
des types affinés par les gardes ; l’expansion de macros peut produire de nouveaux types
qui relancent l’inférence. Un orchestrateur unique doté d’un DAG de phases
déclaratif est plus facile à raisonner que des implémentations de phases réparties
entre crates.

## Documents de cette section {#documents-in-this-section}

- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — les phases 0 à 7.5 en détail.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — carte des opcodes,
  format de module, interpréteur.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — interpréteur Niveau 0
  vs AOT Niveau 1, double chemin GPU, ordonnanceur asynchrone.
- **[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** — disposition
  des en-têtes, bits de capacité, opcodes de niveau VBC, dialecte MLIR.
- **[Codegen](/fr/docs/architecture/codegen)** — backends LLVM (CPU) et MLIR
  (GPU).
- **[Intégration SMT](/fr/docs/architecture/smt-integration)** — comment les adaptateurs de solveurs sont câblés.
- **[Pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — fonctionnement interne du solveur en Phase 3a + Phase 4.
- **[Compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — empreintes et stratégie de cache.
- **[Environnement d’exécution (θ+)](/fr/docs/architecture/execution-environment)**
  — mémoire unifiée / capacités / reprise / concurrence par tâche.
- **[Carte des crates](/fr/docs/architecture/crate-map)** — chaque crate avec un
  résumé en une ligne.
