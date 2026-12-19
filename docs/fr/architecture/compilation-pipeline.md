---
sidebar_position: 2
title: Pipeline de compilation
description: "Documentation Verum : Pipeline de compilation."
locale: "fr"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "c4024abc35d269df"
slug: "/fr/docs/architecture/compilation-pipeline"
---

# Pipeline de compilation {#compilation-pipeline}

Le compilateur adopte une **architecture VBC d’abord** (*VBC-first*) :
chaque programme s’abaisse en bytecode VBC (Verum Bytecode), puis le VBC
est soit interprété (Niveau 0), soit compilé en code natif via LLVM
(Niveau 1). L’orchestration réside dans `verum_compiler::pipeline::Pipeline`.

## Vue d’ensemble {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph FE["FRONTEND · phases 0–4"]
        direction TB
        F0["0 · préparation de la stdlib<br/><i>VBC embarqué, mis en cache entre compilations</i>"]
        F1["1 · analyse lexicale → syntaxique<br/><i>verum_fast_parser</i>"]
        F2["2 · registre méta + enregistrement AST"]
        F29["2.9 · porte de sûreté<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · expansion de macros + traitement des littéraux"]
        F3A["3a · vérification des contrats (SMT)"]
        F3B["3b · re-vérification de la porte de sûreté"]
        F4["4 · analyse sémantique<br/><i>inférence de types · CBGR</i>"]
        F4A["4a · compilation autodiff"]
        F4B["4b · validation du système de contextes"]
        F4C["4c · validation Send/Sync"]
        F4D["4d · analyse des dépendances"]
        F4E["4e · validation des frontières FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · phases 5–7"]
        direction TB
        B5["5 · génération de code VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorphisation VBC"]
        B7{{"7 · exécution (deux modes)"}}
        B7A["Interpréteur<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → natif<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · édition de liens finale (AOT uniquement)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Exécutable (AOT) / résultat interprété"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Cartographie des phases {#phase-map}

| # | Phase | Parallèle ? | Fichiers clés |
|---|---|---|---|
| 0   | Préparation de la stdlib               | une fois par compilation | `phases/phase0_stdlib.rs` |
| 1   | Analyse lexicale et syntaxique         | par fichier              | `verum_lexer`, `verum_fast_parser` |
| 2   | Registre méta et enregistrement AST    | séquentielle             | `phases/meta_registry_phase.rs` |
| 2.9 | Porte de sûreté                        | par module               | `phases/safety_gate.rs` — rejette `unsafe` / `@ffi` selon la config `[safety]` |
| 3   | Expansion de macros et littéraux       | séquentielle             | `phases/macro_expansion.rs` |
| 3a  | Vérification des contrats (SMT)       | par obligation           | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Re-vérification porte de sûreté        | par module               | Même porte qu’en 2.9, ré-exécutée dans `phase_type_check` pour la défense en profondeur |
| 4   | Analyse sémantique (types + CBGR)      | par module               | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4a  | Compilation autodiff                   | par `@differentiable`    | `phases/autodiff_compilation.rs` |
| 4b  | Validation du système de contextes     | par fonction             | `phases/context_validation.rs` — contrôlée par `[context].enabled` |
| 4c  | Validation Send/Sync                   | par module               | `phases/send_sync_validation.rs` |
| 4d  | Analyse des dépendances                | par module               | `phases/dependency_analysis.rs` — application du profil cible (`no_std` / `no_alloc`) |
| 4e  | Validation des frontières FFI          | par module               | `phases/ffi_boundary.rs` — contrôlée par `[safety].ffi` |
| 4f  | Détection du point d’entrée            | une fois par compilation | `phases/entry_detection.rs` — choisit `fn main` ou l’enveloppe de script |
| 4g  | Enregistrement des contrats vérifiés   | une fois par compilation | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` côté preuves) |
| 4h  | Vérification de décharge des ponts     | par pont                 | `phases/bridge_discharge_check.rs` — décharge les axiomes IOU Diakrisis |
| 5   | Génération de code VBC                 | par fonction             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Construction du CFG                    | par fonction             | `phases/cfg_constructor.rs` (voie vérification uniquement) |
| 5b  | Expansion des délégations              | par fonction             | `phases/delegate_expansion.rs` (voie compilation) |
| 6   | Monomorphisation VBC                   | par spécialisation       | `phases/vbc_mono.rs` |
| 6a  | Optimisation (voie vérification)       | par fonction             | `phases/optimization.rs` sur la MIR de `phases/mir_lowering.rs` — élimination de bornes / élimination CBGR / obligations SMT-VC vivent ici, PAS sur le chemin principal |
| 6b  | Phase de vérification                  | par obligation           | `phases/verification_phase.rs` — pilote le gradient de vérification graduelle + le routage par capacités |
| 7   | Exécution — Niveau 0 (interpréteur)    | par cible                | `pipeline::phase_interpret` |
| 7   | Exécution — Niveau 1 (AOT)             | par cible                | `pipeline::run_native_compilation`, `phases/codegen_tiers.rs` |
| 7.5 | Édition de liens finale                | séquentielle             | `phases/linking.rs` + LLD embarqué |

:::note{title="MIR n’est *pas* dans le pipeline principal"}
Le compilateur contient une infrastructure MIR, mais elle n’est utilisée que
par les sous-systèmes de **vérification** et d’**optimisation avancée**
(génération d’obligations SMT, élimination de vérifications de bornes guidée
par les raffinements). Le chemin de compilation principal suit
**TypedAST → VBC → exécution**, sans jamais passer par la MIR.
:::

## Phase 0 — Préparation de la stdlib {#phase-0-stdlib-preparation}

La compilation normale utilise les métadonnées embarquées de la bibliothèque
standard pour la vérification de types et une archive VBC précompilée pour
la génération de code. Les registres de modules complets basés sur
l’archive peuvent être réutilisés au sein du processus du compilateur ; un
registre restreint à une seule fermeture d’importations n’est pas mis en
cache comme registre complet.

Une arborescence source de bibliothèque standard sélectionnée explicitement
est analysée et enregistrée dans la session de compilation courante, en
préservant les identités de ses fichiers source. `verum check` charge les
déclarations de la bibliothèque standard et vérifie les types sans générer
ni exécuter de VBC.

## Phase 1 — Analyse lexicale et syntaxique {#phase-1-lexical-parsing}

- Tokenisation via `verum_lexer` (automate DFA généré par `logos`).
- Analyse syntaxique par descente récursive via `verum_fast_parser` → un
  AST en arbre vert sans perte préservant commentaires et espaces.
- Découverte des points d’entrée (`main`, `@test`, `@bench`).

L’analyse au niveau fichier se parallélise sur les cœurs disponibles.

## Phase 2 — Registre méta et enregistrement de l’AST {#phase-2-meta-registry-ast-registration}

Enregistre chaque `@derive`, gestionnaire de littéral étiqueté, attribut
`@verify` et `meta fn` défini par l’utilisateur dans un `MetaRegistry`
global. Cela rend la Phase 3 indépendante de l’ordre de déclaration — une
macro peut référencer un type défini plus loin dans le même fichier.

## Phase 3 — Expansion de macros et traitement des littéraux {#phase-3-macro-expansion-literal-processing}

- Macros procédurales (`@derive`, fonctions enregistrées avec `@meta_macro`).
- Analyse des littéraux étiquetés (`json#`, `sql#`, `rx#`, `url#`, …).
  Chaque étiquette valide son contenu à la compilation ; un contenu invalide
  produit une **erreur de compilation**, jamais un échec à l’exécution.
- Application de l’hygiène `quote` / splice / `lift` (voir
  **[métaprogrammation](/fr/docs/language/meta/quote-and-hygiene)**).

Les littéraux de contrat (`contract#"..."`) sont analysés ici et vérifiés
en Phase 3a.

## Phase 3a — Vérification des contrats {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  obligation SMT-LIB  →  solveur  →  vérifié
```

- Collecte les obligations de contrat issues des littéraux `contract#`.
- Traduit en SMT-LIB via `verum_smt::expr_to_smtlib`.
- Envoie à un solveur unique ou à l’exécuteur de portefeuille selon le
  mode `@verify(...)` de la fonction.
- Fait échouer la compilation avec un contre-exemple en cas de violation.

Cette étape s’exécute entre la Phase 3 et la Phase 4 parce que la preuve
d’un contrat peut référencer des prédicats reflétés enregistrés en Phase 2,
tout en devant être déchargée avant que le vérificateur de types ne voie la
fonction annotée.

## Phase 4 — Analyse sémantique {#phase-4-semantic-analysis}

L’admission de la bibliothèque standard et l’API commune du compilateur
partagent un exécuteur ordonné de travailleurs de vérification des sources.
Le graphe complet des déclarations est enregistré avant le début de la
vérification. Chaque propriétaire de source reçoit son propre état
d’inférence et de solveur ; les travailleurs partagent le graphe des
déclarations, non les liaisons inférées. Les échecs de modules indépendants
sont collectés dans l’ordre des sources, y compris lorsque la vérification
utilise plusieurs travailleurs.

Les appelants embarquant le compilateur configurent
`CommonPipelineConfig.source_threads` avec une limite de travailleurs non
nulle. Sa valeur par défaut est un, permettant à une application hôte de
coordonner des requêtes de compilation concurrentes. La production de la
bibliothèque standard utilise `verum stdlib precompile --threads N`. Ces
contrôles parallélisent la vérification des sources ; l’abaissement VBC et
la publication de l’archive restent séquentiels. Les traces des travailleurs
conservent le souscripteur `tracing` de l’appelant et nomment le module
source.

- **Inférence bidirectionnelle** (`verum_types::infer`).
- **Types de raffinement** — affinés par l’analyse de flot lorsque c’est
  possible ; les prédicats non résolus deviennent des obligations SMT à
  cette phase. Le `DependentVerifier` s’exécute ici, en tant que sous-étape
  de l’analyse sémantique, et non comme une phase ultérieure autonome.
- **Clauses de contexte** — `using [...]` résolues ; sous-typage des
  capacités vérifié.
- **Analyse CBGR** — chaque `&T` reçoit une annotation de niveau (géré /
  vérifié / non sûr) via la suite multi-modules d’analyse des références
  documentée dans
  **[fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Pont cubique** — les valeurs `Type.Eq` sont traduites via
  `verum_types::cubical_bridge` en termes cubiques avant l’unification.

Les résultats de vérification qui alimentent les phases ultérieures sont
produits ici en tant que **sous-étape de raffinement / DependentVerifier de
la Phase 4**, qui avec la sous-étape de contrats de la Phase 3a couvre tout
ce que la couche SMT est chargée de décharger. Voir
**[pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
pour les mécanismes internes côté solveur.

## Phase 4a — Compilation autodiff {#phase-4a-autodiff-compilation}

La [phase autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
lit les modules de l’AST source, construit des graphes de calcul pour les
fonctions `@differentiable` prises en charge et émet des fonctions dérivées
sous forme de déclarations AST. Cette transformation du compilateur est
distincte de l’enregistrement à l’exécution de l’arithmétique scalaire par
l’interpréteur et de l’abaissement GPU via MLIR.

Voir [différentiation automatique](/fr/docs/stdlib/math#layer-6-automatic-differentiation)
pour l’API et [gradients scalaires dans l’interpréteur](/fr/docs/stdlib/math#scalar-gradients-in-the-interpreter)
pour le comportement borné des appels. Un résultat de gradient dans
l’interpréteur ne valide ni les fonctions dérivées compagnes générées ni
la différentiation native.

## Phase 4b — Validation du système de contextes {#phase-4b-context-system-validation}

Valide que chaque clause `using [...]` dispose d’un `provide` correspondant
sur chaque chemin d’appel, applique l’atténuation des capacités et rejette
les contextes interdits déclarés via des contraintes négatives de style
`!IO`.

Exécute également la vérification `Send`/`Sync` pour les valeurs traversant
`spawn`.

Les contrats `extern "C"` / `ffi { ... }` sont validés ici — les contrats
de frontière (`memory_effects`, `errors_via`, `@ownership`) doivent être
cohérents avec la signature déclarée.

Les Phases 4a et 4b s’exécutent en parallèle après la vérification de types
principale de la Phase 4.

## Phase 5 — Génération de code VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` abaisse le TypedAST en bytecode VBC fonction par
fonction. Chaque fonction du programme — stdlib incluse — aboutit en VBC.

- **Opcodes** : le jeu d’instructions VBC — 250 opcodes primaires (1113
  avec les tables de sous-opcodes étendues)
  (voir [bytecode VBC](/fr/docs/architecture/vbc-bytecode)).
- **Opcodes CBGR** : l’abaissement sensible au niveau émet `Ref` / `RefMut`
  pour les références de Niveau 0, `RefChecked` pour le Niveau 1 (prouvées
  sûres par le compilateur) et `RefUnsafe` pour le Niveau 2.
- **Effacement cubique** : les termes de chemin, transport et univalence
  s’abaissent en identité / no-op (l’effacement des preuves est activé par
  défaut via `[codegen] proof_erasure = true`).

## Phase 6 — Monomorphisation VBC {#phase-6-vbc-monomorphization}

Les fonctions génériques se spécialisent selon les types d’arguments
concrets. Les instanciations dupliquées sont dédupliquées par hachage
structurel, et le cache de monomorphisation
(`[codegen] monomorphization_cache = true`) réutilise les spécialisations
entre compilations incrémentales.

## Phase 7 — Exécution (modèle à deux niveaux v2.1) {#phase-7-execution-two-tier-model-v2-1}

### Niveau 0 — interprétation {#tier-0-interpretation}

`phase_interpret` exécute le VBC directement avec toutes les vérifications
de sûreté. Utilisé par `verum run` (par défaut), `verum test`,
`verum bench`, l’exécution dans Verum Studio et l’évaluation des `meta fn`
dans les Phases 2–4.

### Niveau 1 — AOT {#tier-1-aot}

`run_native_compilation` abaisse le VBC → LLVM IR via
`verum_codegen::llvm::VbcToLlvmLowering`, exécute le pipeline
d’optimisation de LLVM, émet des fichiers objet et passe la main à
l’**édition de liens Phase 7.5** ci-dessous. Déclenché par `verum build`,
`verum run --aot`, ou `[profile.release] tier = "1"`.

:::note{title="Barrière de synchronisation avant LLVM"}
LLVM initialise paresseusement son registre de passes backend via des
variables statiques locales aux fonctions. Pour garder cette initialisation
exempte de courses de données à travers le pool parallèle de phases, le
pipeline initialise la cible sur le thread principal avant de lancer le
moindre travailleur, puis émet une barrière fan-out / fan-in juste avant
la génération de code afin que chaque travailleur ait terminé sa phase
précédente au moment où LLVM est sollicité. Cela garantit le déterminisme
des compilations AOT répétées sur chaque hôte pris en charge.
:::

### Double chemin : GPU via MLIR {#dual-path-gpu-via-mlir}

Les fonctions annotées `@device(GPU)` (ou sélectionnées automatiquement
lorsque les opérations tensorielles dépassent un seuil de coût) passent
plutôt par `verum_codegen::mlir::VbcToMlirGpuLowering` : VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR n’est utilisé que pour le GPU** — le code CPU passe toujours par
LLVM.

## Phase 7.5 — Édition de liens finale (AOT uniquement) {#phase-7-5-final-linking-aot-only}

Verum inclut **LLD embarqué** et dispose également de chemins d’édition de
liens via le pilote de compilation. Les dépendances finales dépendent du
chemin sélectionné et des entrées de la cible.

- **Contrat sans libc AOT** : les intrinsèques d’exécution émis doivent
  utiliser des appels système directs sous Linux/FreeBSD, `libSystem` sous
  macOS et `kernel32`/`ntdll` sous Windows, sans glibc, musl ni CRT
  Windows. Les chemins d’exécution et d’édition de liens actuels ne
  satisfont pas encore tous cette exigence ; auditez la sortie réelle.
  Voir **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**.
- **Variantes LLD** : ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO** : `thin` par défaut (configurable dans `[linker]` / `[lto]`).
- **Cibles** : x86_64, aarch64, riscv64, wasm32, ainsi que des profils
  embarqués tels que `thumbv7em` et `riscv32imac`.

## Stratégie de parallélisation {#parallelisation-strategy}

| Phase  | Travail                      | Granularité                          |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | une fois par compilation             |
| 1      | analyse syntaxique           | par fichier                          |
| 2      | registre méta                | séquentielle                         |
| 3      | expansion                    | séquentielle                         |
| 3a     | vérification des contrats    | par obligation (pool SMT)            |
| 4      | sémantique + CBGR            | par module                           |
| 4a     | autodiff                     | par fonction `@differentiable`       |
| 4b     | contexte / ffi / Send-Sync   | par fonction                         |
| 5      | génération de code VBC       | par fonction                         |
| 6      | monomorphisation             | par spécialisation                   |
| 7      | exécution (interp. ou AOT)   | par cible                            |
| 7.5    | édition de liens             | séquentielle (LTO requiert tout le programme) |

```mermaid
flowchart TD
    P0["Phase 0 · stdlib<br/><i>une fois</i>"]
    P1["Phase 1 · analyse syntaxique<br/><i>par fichier</i>"]
    P2["Phase 2 · registre méta<br/><i>séquentielle</i>"]
    P3["Phase 3 · expansion<br/><i>séquentielle</i>"]
    P3A["Phase 3a · vérif. contrats<br/><i>par obligation, pool SMT</i>"]
    P4["Phase 4 · sémantique + CBGR<br/><i>par module</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contexte / ffi / Send-Sync"]
    P5["Phase 5 · codegen VBC<br/><i>par fonction</i>"]
    P6["Phase 6 · monomorphisation<br/><i>par spécialisation</i>"]
    P7["Phase 7 · exécution<br/><i>par cible</i>"]
    P75["Phase 7.5 · édition de liens<br/><i>séquentielle, programme complet</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilation incrémentale {#incremental-compilation}

Voir **[compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
pour la stratégie complète. Points clés :

- **Empreinte (fingerprinting)** : hachage source + type + dépendances +
  configuration par fonction.
- **Emplacement du cache** : `target/.verum-cache/{functions,stdlib,smt}/`.
- **Taux de succès** : recompilation 10–15× plus rapide après modification
  d’une seule fonction sur des projets de 50 kLOC.

## Diagnostics du pipeline {#pipeline-diagnostics}

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, smt-backend)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Démarrage à froid — la part qui n’est pas votre programme {#cold-start-the-part-that-is-not-your-program}

Les chiffres par phase ci-dessus représentent ce que coûte *votre code*.
Indépendamment de ceux-ci, chaque invocation paie un coût fixe pour rendre
la bibliothèque standard disponible : le compilateur embarque une archive
de bytecode précompilée avec ses métadonnées de vérification de types et
son index du graphe d’appels, qui sont chargés avant même que votre source
ne soit examiné.

Ce plancher explique pourquoi un programme de quatre lignes ne se compile
pas en un temps proportionnel à quatre lignes, et pourquoi un débit
(LOC/seconde sur un grand module) et le temps horloge d’un petit programme
sont deux mesures distinctes. Citez les deux, et mesurez-les séparément :
le débit sur une grande entrée, le démarrage à froid sur un `main` vide.

Ce qui fait varier ce plancher, dans l’ordre d’importance :

* **Ce que nomme votre programme.** Le chargeur parcourt le graphe
  d’appels à partir des noms référencés par votre module et ne décode que
  les entrées de l’archive qu’il atteint. Un programme qui ne touche à rien
  ne charge qu’une poignée d’entrées ; un programme qui construit une `List`
  en charge davantage ; `mount core.*` en charge beaucoup (voir
  [modules](/fr/docs/language/modules)).
* **L’index du graphe d’appels est précalculé** au moment de la construction
  du compilateur et lu tel quel en octets, afin de ne pas être reconstruit à
  chaque invocation.
* **Les métadonnées de vérification de types sont décodées à la première
  utilisation**, et non par fichier.

Si vous cherchez à diagnostiquer une compilation lente, séparez les deux
avant d’optimiser : compilez un `main` vide pour mesurer le plancher, puis
votre vrai module. Si le programme vide représente l’essentiel du temps,
le correctif ne se trouve pas dans votre code.

### Fil d’Ariane en cas d’échec {#breadcrumbs-on-failure}

Chaque phase empile un fil d’Ariane RAII (`verum_error::breadcrumb`) afin
que, si le pipeline panique ou plante sur un signal fatal, le rapport émis
dans `~/.verum/crashes/` nomme la dernière phase en cours d’exécution et
son contexte propre (fichier en cours de compilation, nom du module, etc.).
Voir **[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)**
pour la structure du rapport et le flux de travail `verum diagnose`.

## Voir aussi {#see-also}

- **[Pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — les mécanismes internes SMT des Phases 3a / 4.
- **[Compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — empreintes, stratégie de cache, performances.
- **[Environnement d’exécution (θ+)](/fr/docs/architecture/execution-environment)**
  — comment mémoire / capacités / reprise / concurrence s’unifient à
  l’exécution.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — sortie de la Phase 5.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — le
  modèle Niveau 0 / Niveau 1 dans lequel s’exécute la Phase 7.
- **[Génération de code](/fr/docs/architecture/codegen)** — les détails
  LLVM / MLIR derrière l’AOT de la Phase 7.
