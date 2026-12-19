---
sidebar_position: 8
title: Cartographie des crates
description: "Documentation Verum : Cartographie des crates."
locale: "fr"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/fr/docs/architecture/crate-map"
---

# Cartographie des crates {#crate-map}

Chaque crate de l’espace de travail du compilateur Verum — 39 membres à ce
jour, tous nommés ci-dessous — avec son rôle et ses points d’entrée
représentatifs. L’espace de travail est un espace Cargo unique sous
`crates/` ; la partition `Couche 0 → Couche 4` reflète l’ordre des
dépendances de compilation, et non l’arborescence des répertoires.

## Couche 0 — Fondation {#layer-0-foundation}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_common` | Primitives de types sémantiques partagées (`List`, `Text`, `Map`, `Maybe`, …), constantes de disposition mémoire sur le tas, décalages d’en-tête d’allocation — toutes les autres crates en dépendent. | `core.rs`, `layout.rs` |
| `verum_error`  | Hiérarchie d’erreurs centralisée : un unique `VerumError` accessible depuis chaque crate, afin que les erreurs inter-crates se composent sans `Box<dyn Error>`. | `error.rs` |

## Couche 1 — Analyse syntaxique {#layer-1-parsing}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_lexer`        | Analyse lexicale via `logos`. | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | Analyseur syntaxique principal par descente récursive — directement vers l’AST, sans surcoût d’arbre sans perte. L’analyseur actif utilisé par chaque pipeline. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | L’analyseur syntaxique pour IDE : sans perte (`syntax_bridge::LosslessParser`) et incrémental (`IncrementalDocument`). N’est PAS sur le chemin de compilation — qui utilise `verum_fast_parser` — mais n’est pas obsolète pour autant : `verum_lsp` s’appuie dessus pour le formatage, les diagnostics et les jetons sémantiques, et `verum_types` ainsi que `verum_vbc` en dépendent également. 11,7k lignes. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | Définitions des nœuds de l’AST. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | Infrastructure d’arbre syntaxique sans perte (rouge–vert) utilisée par le formateur, l’IDE et les outils d’édition structurée. | `lib.rs` |

## Couche 1.5 — Types de protocoles partagés {#layer-1-5-shared-protocol-types}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_protocol_types` | **Uniquement les définitions de types** fondamentales pour les protocoles / GAT / prédicats CBGR / treillis de spécialisation, sans logique de vérification. Se situe entre `verum_ast` et les crates de types/SMT afin que `verum_types` et `verum_smt` puissent toutes deux en dépendre sans circularité. | `lib.rs` |

## Couche 2 — Système de types et vérification {#layer-2-type-system-verification}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_types`        | Inférence de types, unification, types de raffinement, types dépendants, types cubiques, cohérence de protocoles, exhaustivité, résolution de contextes, inférence de sortes (kinds), variance, suivi d’utilisation QTT. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Suite d’analyses de références à trois niveaux (CBGR — Capability/Bounds/Generation/Region, références générationnelles à capacités). Toutes les analyses à la compilation qui décident si une référence `&T` peut être promue du Niveau 0 (par défaut, vérifié à l’exécution) au Niveau 1 (prouvé sûr). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Couche SMT routée par capacités : exécuteur de portefeuille au-dessus d’un trait d’adaptateur de solveur enfichable, dépôt de certificats, pont de rejeu de preuves, backends de raffinement / types dépendants / exhaustivité, tactiques cubiques, pont vers le noyau de séparation. L’interface du backend est agnostique au solveur ; les adaptateurs concrets sont placés derrière des feature flags. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logique de Hoare, VCGen, niveaux de vérification graduelle, évaluation de tactiques, vérificateur dépendant, rejeu de certificats, point d’entrée de revérification par le noyau. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **Noyau de confiance de style LCF — unique membre de la TCB.** Vérificateur de termes de preuve (`proof_checker.rs` + variantes NbE / méta), registre d’axiomes, registre de citations de cadres IOU, batterie de règles canoniques, répartition d’intrinsèques, exportateurs de sûreté pour Lean / Coq / Isabelle / Agda, vérificateur différentiel, logique de séparation, primitives cubiques. Budget d’audit : un seul relecteur en une seule session. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (backends lean / coq / isabelle / agda + export de corpus) |
| `verum_core`         | IR typée du pipeline — le contrat stable entre `verum_ast` et `verum_kernel`. A été extraite pour éviter que les étapes de vérification ne redérivent les mêmes faits de niveau IR à partir des nœuds bruts de l’AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formatage des erreurs, plages source (spans), étiquettes, extraits de code. | `diagnostic.rs` |
| `verum_modules`      | Résolution de modules, chargeur parallèle, vérificateur de cohérence, résolveur de cogs, gestion de `file-mount`, propagation des informations de raffinement, tables de visibilité et d’exportation. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Couche 3 — Exécution (VBC d’abord) {#layer-3-execution-vbc-first}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_vbc`     | Verum Bytecode (VBC) : jeu d’instructions, sérialiseur/désérialiseur, format d’archive (`.vbca`), interpréteur (Niveau 0), génération de code par cible à partir de l’IR typée, monomorphiseur, table d’intrinsèques, shims FFI, éditeur de liens en mémoire, vérifications CBGR à l’exécution. | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends LLVM (CPU, Niveau 1) et MLIR (GPU, `@device(gpu)`). Abaisse le VBC vers l’un ou l’autre chemin ; côté LLVM : registre d’appels système, filtrage par triplet cible, IR de registres/SIMD/MMIO/interruptions, helpers d’exécution côté codegen ; côté MLIR : AOT, JIT, plomberie de dialectes, émission de binaires GPU. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Couche 4 — Orchestration et outils {#layer-4-orchestration-tools}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_compiler`    | Orchestration du pipeline de compilation : phases, dérivations, hygiène, chargeur de contexte d’archive, amorçage de la stdlib embarquée, stockage adressé par contenu, compilateur incrémental, chemin mono-module, pipeline par étapes, moteur de lint, requête sémantique, spécification de cible, configuration de l’éditeur de liens, système de profils. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binaire autonome qui produit `target/precompiled-stdlib/runtime.vbca` et son compagnon `core_metadata`. Invoqué par `verum_compiler/build.rs` lorsque la somme de contrôle blake3 de l’archive en cache est obsolète. Reste hors de `verum_cli` pour éviter le problème de l’œuf et de la poule d’une CLI qui aurait besoin d’une archive embarquée pour se compiler. | `main.rs` |
| `verum_lsp`         | Implémentation du Language Server Protocol (LSP 3.17) : complétion, diagnostics, survol, actions de code, jetons sémantiques, validation de raffinements, indications d’exhaustivité, indications CBGR, valeurs en ligne, hiérarchie de types, index d’espace de travail, analyse syntaxique en mode script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Serveur Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Hôte de Verum Studio, analyse de projet, opérations d’agents révisées et espace de travail navigateur. | `src/`, `ui/` |
| `verum_cli`         | Interface en ligne de commande (binaire `verum`). Regroupe toutes les sous-commandes : `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Suite de tests d’intégration de bout en bout sur l’ensemble de l’espace de travail. | — |
| `verum_test_support` | Helpers partagés sur lesquels s’appuient les suites de tests, afin qu’une fixture soit écrite une seule fois plutôt que par crate. Utilisé comme dépendance par `verum_types`, `verum_smt` et `verum_verification`. | — |

## Exécuteurs de conformité (`vcs/`) {#conformance-runners-vcs}

Cinq membres de l’espace de travail vivent en dehors de `crates/`. Ils font
partie de la compilation, et non d’un répertoire annexe, ce qui explique
leur présence ici.

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `vtest`  | L’exécuteur de la suite de conformité. Lit les directives `@test:` / `@level:` / `@tier:` en tête de chaque spécification `.vr` et exécute la phase nommée — analyse syntaxique, vérification de types, vérification formelle, compilation, exécution, ou comparaison différentielle entre niveaux. | `vcs/runner/vtest` |
| `vbench` | Exécuteur de benchmarks pour le niveau `L4-performance`. | `vcs/runner/vbench` |
| `vfuzz`  | Harnais de fuzzing sur le même corpus. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importe un graphe de théories Isabelle, pour le chemin de recoupement avec un prouveur externe. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Harnais différentiel qui exécute plusieurs moteurs sur la même entrée et compare les résultats. | `vcs/differential/meta_engines` |

## Liaisons externes {#external-bindings}

Le sous-espace de travail `crates/llvm/` contient les liaisons LLVM/MLIR
internes à l’arborescence — Verum n’utilise **pas** `inkwell` ni `melior` ;
la surface LLVM/MLIR est gérée directement dans le dépôt afin que le
compilateur puisse figer exactement l’API LLVM 21.x sur laquelle il s’appuie.

| Crate | Rôle |
|-------|------|
| `cvc5-sys`            | Liaisons FFI vers l’un des backends de solveur SMT externes, avec édition de liens statique vendored optionnelle. Les adaptateurs côté solveur sont conditionnés par feature flags ; la couche SMT elle-même est agnostique au solveur. |
| `verum_llvm_sys`      | Liaisons FFI bas niveau vers LLVM et LLD, compilées depuis les sources locales. |
| `verum_llvm`          | Enveloppe Rust sûre au-dessus de `verum_llvm_sys` offrant un contrôle fin des optimisations. |
| `verum_llvm_derive`   | Macros procédurales pour `verum_llvm`. |
| `verum_mlir_sys`      | Liaisons FFI bas niveau vers l’API C de MLIR. |
| `verum_mlir`          | Liaisons Rust sûres au-dessus de `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macros procédurales pour `verum_mlir`. |
| `verum_tblgen`        | Liaisons Rust sûres vers TableGen. |

La version actuelle embarque des adaptateurs de solveurs pour deux backends
SMT externes dans une configuration en portefeuille ; il s’agit d’un choix
d’implémentation et non d’une garantie du langage — une version future
passera à un solveur interne à l’arborescence et le jeu d’adaptateurs
pourra se réduire en conséquence.

## Ordre de compilation {#build-order}

`cargo` résout automatiquement le DAG de dépendances ; l’ordre conceptuel
est le suivant :

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  (outil de compilation, invoqué par verum_compiler/build.rs)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

Le sous-espace de travail LLVM/MLIR sous `crates/llvm/` se compile dans
son propre ordre interne (`*_sys` → `*_derive` / `*_macro` → enveloppes
sûres) et est consommé par `verum_codegen`. `cvc5-sys` est consommé par
`verum_smt` et conditionné par feature flag afin qu’une compilation sans
l’arborescence source de CVC5 compile tout de même en mode stub.

## Voir aussi {#see-also}

- **[Vue d’ensemble de l’architecture](/fr/docs/architecture/overview)** — comment
  les crates se composent dans le pipeline à cinq couches.
- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — les phases dans l’ordre d’exécution.
- **[Noyau de confiance](/fr/docs/architecture/trusted-kernel)** —
  ce qui fait partie ou non de la TCB, et comment `verum_kernel` reste
  compact malgré la prise en charge de la revérification Lean / Coq /
  Isabelle / Agda.
- **[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** —
  la suite d’analyses à l’intérieur de `verum_cbgr`.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** —
  le format et l’interpréteur au cœur de `verum_vbc`.
