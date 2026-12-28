---
sidebar_position: 8
title: "Carte des crates"
description: "Documentation Verum : Carte des crates."
locale: "fr"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/fr/docs/architecture/crate-map"
---

# Carte des crates {#crate-map}

Chaque crate de l’espace de travail du compilateur Verum — les 43 membres déclarés dans
le `Cargo.toml` racine — avec son rôle et ses points d’entrée représentatifs.
L’espace de travail est un espace de travail Cargo unique ancré à la racine du dépôt ; le
découpage `Couche 0 → Couche 4` ci-dessous reflète l’ordre des dépendances de compilation
plutôt que l’organisation des répertoires.

## Démarrage rapide {#quick-start}

Exécutez un petit module qui sollicite l’ensemble de la pile de crates du compilateur — de `verum_lexer` et `verum_fast_parser` jusqu’à `verum_vbc` en passant par `verum_types` :

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Couche 0 — Fondation {#layer-0-foundation}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_common` | Primitives de types sémantiques partagées (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), constantes canoniques de disposition CBGR (références générationnelles à capacités) et décalages d’en-tête d’allocation — dont dépend chaque autre crate du compilateur. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Hiérarchie d’erreurs centralisée : un unique `VerumError` accessible depuis chaque crate, afin que les erreurs inter-crates se composent sans mise en boîte dynamique des erreurs. | `error.rs`, `unified.rs`, `context.rs` |

## Couche 1 — Analyse syntaxique {#layer-1-parsing}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_lexer`        | Analyseur lexical natif écrit à la main, sans dépendance externe et à pile bornée en O(1), plus analyse lexicale sans perte des éléments triviaux pour l’outillage IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Parseur récursif descendant principal — directement vers l’AST sans surcoût d’arbre sans perte. Le parseur actif utilisé par le pipeline de compilation. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Le parseur de l’IDE : sans perte (`syntax_bridge::LosslessParser`) et incrémental (`IncrementalDocument`). Absent du chemin de compilation — `verum_fast_parser` assure la compilation — mais utilisé par `verum_lsp` pour le formatage, les diagnostics et les jetons sémantiques, ainsi que par `vtest` et les tests d’intégration. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Définitions des nœuds d’AST, registre des méta-fonctions (`meta_fn.rs`) et encodage structurel des définitions sources. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate de macro procédurale (`#[derive(DefinitionNode)]`) générant des encodeurs de champs superficiels et structurellement bornés pour l’identité des définitions de `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infrastructure d’arbre syntaxique sans perte (rouge-vert) utilisée par le formateur, l’IDE et les outils d’édition structurée. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Couche 1.5 — Types de protocole partagés {#layer-1-5-shared-protocol-types}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_protocol_types` | **Définitions de types uniquement** pour les fondations de protocole / GAT / prédicats CBGR / treillis de spécialisation, sans aucune logique de vérification. Se situe entre `verum_ast` et les crates de typage/SMT afin que `verum_types` et `verum_smt` puissent tous deux en dépendre sans circularité. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Couche 2 — Système de types et vérification {#layer-2-type-system-verification}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_types`        | Inférence de types, unification, types de raffinement, types dépendants, types cubiques, cohérence des protocoles, exhaustivité, résolution du système de contextes, propriétés computationnelles, inférence de sortes, variance, suivi d’usage QTT et indexation fragmentée des métadonnées `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Suite d’analyse de références à trois niveaux (CBGR — références générationnelles à capacités). Ensemble des analyses à la compilation qui décident si une référence `&T` peut être promue du Niveau 0 (par défaut, vérifié à l’exécution) au Niveau 1 (prouvé sûr). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Couche SMT routée par capacités : exécuteur en portefeuille au-dessus d’un trait d’adaptateur de solveur enfichable, dépôt de certificats, passerelle de rejeu de preuves, backends de raffinement / types dépendants / exhaustivité, tactiques cubiques, passerelle vers le noyau de séparation. L’interface du backend est indépendante du solveur ; les adaptateurs concrets résident derrière des drapeaux de fonctionnalité. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logique de Hoare, VCGen (génération de conditions de vérification), niveaux de vérification graduelle, évaluation de tactiques, vérifieur dépendant, rejeu de certificats, point d’entrée de re-vérification par le noyau. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Vérifieur de termes de preuve natif portable, `#![forbid(unsafe_code)]`, sans aucune dépendance envers le compilateur ni envers un solveur SMT. Détient les vérifieurs de certificats `verum-native/1` (et `verum-native-funext/1`) à double substitution (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`), l’admission bornée de rejeu et l’isolation en processus travailleur, l’exportation Lean et le binaire autonome `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Cœur du noyau de preuve de confiance de style LCF.** Réexporte les vérifieurs à double substitution + NbE de `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) et fournit le vérifieur de relèvement méta-univers, les arbres de preuve, le registre d’axiomes, la batterie de règles canoniques, le registre différentiel de noyaux, le routage d’intrinsèques, la vérification de types architecturale ATS-V, la logique de séparation et les exportateurs de schémas de validité qui émettent le catalogue abstrait à 38 règles de validité du noyau pour Lean, Coq, Isabelle (fragment structurel) et Agda (inventaire) — distinct de `verum export`, qui refuse à défaut sûr l’exportation de théorèmes vers des assistants de preuve externes avec le code de sortie `106`. Budget d’audit : un seul relecteur en une session. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Vérification de preuves source hors processus et élaboration bornée (binaire `verum-source-replay`). Élabore la source Verum exacte via `verum_fast_parser` en jugements natifs portables `verum_proof` et exécute le rejeu non fiable à l’intérieur d’un processus travailleur hôte aux ressources bornées. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR typée du pipeline — le contrat stable entre `verum_ast` et `verum_kernel`, extrait afin que les étapes de vérification partagent une même IR plutôt que de re-dériver des faits à partir des nœuds d’AST bruts. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formatage des erreurs, plages sources, étiquettes, extraits de code annotés et moteurs de rendu de diagnostics enrichis. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Résolution de modules, chargeur parallèle, vérifieur de cohérence, résolveur de cogs, gestion du montage de fichiers, propagation des informations de raffinement, tables de visibilité et d’exportation. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Couche 3 — Exécution (VBC en premier) {#layer-3-execution-vbc-first}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_vbc`     | VBC (Verum Bytecode) : jeu d’instructions, sérialiseur/désérialiseur, format d’archive (`.vbca`), interpréteur (Niveau 0), génération de code VBC depuis la source/IR typée, monomorphiseur, registre des intrinsèques, marshalling/trampolines FFI, éditeur de liens en mémoire, vérifications CBGR à l’exécution. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends LLVM (CPU, Niveau 1 AOT) et MLIR (GPU, `@device(gpu)`). Abaisse directement le VBC vers l’IR LLVM (plus les modules d’intrinsèques `.ll` embarqués — zéro couche intermédiaire C/C++) ou vers les dialectes GPU MLIR ; le côté LLVM couvre le filtrage par triplet cible, le registre d’appels système, l’IR de registres/SIMD/MMIO/interruptions et les assistants d’IR d’exécution ; le côté MLIR couvre l’émission de binaires GPU AOT, l’assemblage des dialectes et le JIT expérimental. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Couche 4 — Orchestration et outils {#layer-4-orchestration-tools}

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `verum_compiler`    | Orchestration du pipeline de compilation : phases, derives, hygiène, chargeur de contexte d’archive, amorçage de la stdlib embarquée, chargement des fichiers annexes de métadonnées `VRMETA2`, stockage adressé par le contenu, compilateur incrémental, chemin mono-module, pipeline par étapes, moteur de lint, requête sémantique, spécification de cible, configuration d’éditeur de liens, système de profils. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binaire autonome qui produit `target/precompiled-stdlib/runtime.vbca` et son fichier compagnon de métadonnées `VRMETA2`. Invoqué par `verum_compiler/build.rs` lorsque la somme de contrôle BLAKE3 de l’archive en cache est obsolète. Reste en dehors de `verum_cli` afin d’éviter le cercle vicieux d’une CLI qui aurait besoin d’une archive embarquée pour pouvoir être compilée. | `main.rs` |
| `verum_lsp`         | Implémentation du protocole LSP (Language Server Protocol 3.17) : complétion, diagnostics, infobulles au survol, actions de code, jetons sémantiques, validation des raffinements, indications d’exhaustivité, indications CBGR, valeurs en ligne, hiérarchie des types, index d’espace de travail, analyse en mode script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Serveur Debug Adapter Protocol (DAP). | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Hôte Verum Studio, analyse de projet, opérations d’agent contrôlées, intégration des preuves source hors processus et interface web de l’espace de travail. | `src/`, `ui/` |
| `verum_cli`         | Interface en ligne de commande (binaire `verum`). Héberge toutes les sous-commandes : `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Suite de tests d’intégration de bout en bout à l’échelle de l’espace de travail. | `lib.rs` |
| `verum_test_support` | Outils auxiliaires partagés sur lesquels s’appuient les suites de tests, afin que les fixtures et les harnais de mesure temporelle soient écrits une seule fois plutôt que par crate. | `lib.rs` |

## Exécuteurs de conformité (`vcs/`) {#conformance-runners-vcs}

Cinq membres de l’espace de travail résident en dehors de `crates/`. Ils font partie de la
compilation de l’espace de travail Cargo plutôt que d’un dépôt séparé.

| Crate | Rôle | Fichiers clés |
|-------|------|---------------|
| `vtest`  | L’exécuteur de la suite de conformité. Lit les directives `@test:` / `@level:` / `@tier:` en tête de chaque spécification `.vr` et exécute la phase nommée par chacune — analyse syntaxique, vérification de types, vérification formelle, compilation, exécution ou exécution différentielle entre niveaux. | `vcs/runner/vtest` |
| `vbench` | Exécuteur de bancs de test pour le niveau `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (binaire `vfuzz`) | Harnais de fuzzing basé sur les propriétés sur le corpus de conformité. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importe un graphe de théorie Isabelle, pour le chemin de validation croisée par prouveur externe. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Harnais différentiel comparant les moteurs de méta-exécution à la compilation sur une même entrée. | `vcs/differential/meta_engines` |

## Liaisons externes {#external-bindings}

Le sous-espace de travail `crates/llvm/` contient les liaisons LLVM/MLIR
internes au dépôt — Verum n’utilise **ni** `inkwell` **ni** `melior` ; la
surface LLVM/MLIR est maintenue dans le dépôt afin que le compilateur puisse fixer
exactement l’API LLVM 23.1.8 sur laquelle il s’appuie.

| Crate | Rôle |
|-------|------|
| `verum_llvm_sys`      | Liaisons FFI bas niveau vers LLVM et LLD, compilées depuis les sources locales. |
| `verum_llvm`          | Enveloppe Rust sûre au-dessus de `verum_llvm_sys` offrant un contrôle fin de l’optimisation. |
| `verum_llvm_derive`   | Macros procédurales pour `verum_llvm`. |
| `verum_mlir_sys`      | Liaisons FFI bas niveau vers l’API C de MLIR. |
| `verum_mlir`          | Liaisons Rust sûres au-dessus de `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macros procédurales pour `verum_mlir`. |
| `verum_tblgen`        | Liaisons Rust sûres vers TableGen. |

Deux membres supplémentaires de l’espace de travail (`crates/cvc5-sys` et
`crates/z3-src`, portant le total de l’espace de travail à 43 membres en plus
des 41 crates listées dans les tableaux ci-dessus) fournissent des liaisons
internes vers les solveurs SMT consommées exclusivement par `verum_smt`. La
couche publique de vérification reste indépendante du solveur et ne lie la
sémantique du langage à aucun éditeur de solveur externe.

## Ordre de compilation {#build-order}

`cargo` résout automatiquement le graphe orienté acyclique des dépendances ; l’ordre
conceptuel est le suivant :

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (outil à la compilation, invoqué par verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Le sous-espace de travail LLVM/MLIR sous `crates/llvm/` se compile selon son
propre ordre interne (`*_sys` → `*_derive` / `*_macro` → enveloppes
sûres) et est consommé par `verum_codegen` (et `verum_mlir` par
`verum_vbc`).

## Voir aussi {#see-also}

- **[Vue d’ensemble de l’architecture](/fr/docs/architecture/overview)** — comment les
  crates s’assemblent dans le pipeline en cinq couches.
- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — les phases dans l’ordre d’exécution.
- **[Noyau de confiance](/fr/docs/architecture/trusted-kernel)** —
  ce qui relève ou non de la TCB, et comment `verum_proof` et `verum_kernel`
  gardent le cœur de vérification compact tout en exportant le catalogue
  abstrait à 38 règles de validité du noyau pour Lean, Coq, Isabelle (fragment
  structurel) et Agda (inventaire) (distinct de `verum export`, qui refuse
  l’exportation de théorèmes vers des assistants de preuve externes avec le
  code de sortie `106`).
- **[Mécanismes internes de CBGR](/fr/docs/architecture/cbgr-internals)** —
  la suite d’analyses à l’intérieur de `verum_cbgr`.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** —
  le format et l’interpréteur au cœur de `verum_vbc`.
