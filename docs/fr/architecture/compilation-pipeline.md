---
sidebar_position: 2
title: Pipeline de compilation
description: "Phases de bout en bout du compilateur VBC-first de Verum — analyse syntaxique directe vers l'AST, enregistrement méta, vérification, analyse sémantique, abaissement VBC, monomorphisation, exécution et édition de liens."
locale: "fr"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/fr/docs/architecture/compilation-pipeline"
---

# Pipeline de compilation {#compilation-pipeline}

Le compilateur adopte une **architecture VBC-first** : chaque programme
est abaissé en bytecode VBC (Verum Bytecode), puis le VBC est soit
interprété (Niveau 0), soit compilé en code natif via LLVM (Niveau 1).
L'orchestration réside dans `verum_compiler::pipeline::CompilationPipeline`.

## Démarrage rapide {#quick-start}

Compilez et exécutez un module mono-fichier doté d'un type de raffinement afin que chaque étape du pipeline — analyse syntaxique, résolution, vérification des types, vérification, abaissement VBC et exécution — s'exécute de bout en bout :

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Débogage par phase {#debugging-by-phase}

| Symptôme d'échec | Phase du pipeline | Crate responsable | Commande / option de diagnostic |
|---|---|---|---|
| Erreur de syntaxe / jeton inattendu / mot réservé (`E071`) | Phase 1 (Lex & Parse) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` inconnu, évaluation méta ou littéral étiqueté | Phases 2–3 (Méta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Échec de raffinement / `requires` / `ensures` (`E500`) | Phase 3a (Vérification) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Incompatibilité de type (`E400`), protocole (`E405`) ou emprunt (`E312`) | Phase 4 (Sémantique) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Erreur d'échappement `&checked T` (`E310`) ou vérification CBGR inattendue | Phase 4 (Échappement CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Contexte non défini (`E605`) ou rejet `Send`/`Sync` | Phases 4b–4c | `verum_types` | `verum check` |
| Abaissement VBC / piège de l'interpréteur ou génération LLVM AOT | Phases 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Vue d'ensemble {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph FE["FRONTEND · phases 0–4"]
        direction TB
        F0["0 · préparation de la stdlib<br/><i>VBC embarqué, mis en cache entre les builds</i>"]
        F1["1 · analyse lexicale → syntaxique<br/><i>verum_fast_parser</i>"]
        F2["2 · registre méta + enregistrement AST"]
        F29["2.9 · barrière de sûreté<br/><i>[safety] unsafe/ffi/capacités</i>"]
        F3["3 · expansion des macros + littéraux"]
        F3A["3a · vérification des contrats (SMT)"]
        F3B["3b · re-vérification de sûreté"]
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

## Carte des phases {#phase-map}

| # | Phase | Parallèle ? | Fichiers clés |
|---|---|---|---|
| 0   | Préparation de la stdlib                   | une fois par build     | `phases/phase0_stdlib.rs` |
| 1   | Analyse lexicale et syntaxique             | par fichier            | `verum_lexer`, `verum_fast_parser` |
| 2   | Registre méta et enregistrement de l'AST   | séquentiel             | `phases/meta_registry_phase.rs` |
| 2.9 | Barrière de sûreté                         | par module             | `phases/safety_gate.rs` — rejette `unsafe` / `@ffi` selon la config `[safety]` |
| 3   | Expansion des macros et littéraux          | séquentiel             | `phases/macro_expansion.rs` |
| 3a  | Vérification des contrats (SMT)            | par obligation         | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Re-vérification de la barrière de sûreté   | par module             | Même contrôle qu'en 2.9, ré-exécuté dans `phase_type_check` par défense en profondeur |
| 4   | Analyse sémantique (types + CBGR)          | par module             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Vérification des types architecturaux | par module            | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — vérifie les déclarations `@arch_module(...)` via `verum_kernel::arch_phase` |
| 4a  | Compilation autodiff                       | par `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Validation du système de contextes         | par fonction           | `phases/context_validation.rs` — conditionnée par `[context].enabled` |
| 4c  | Validation Send/Sync                       | par module             | `phases/send_sync_validation.rs` |
| 4d  | Analyse des dépendances                    | par module             | `phases/dependency_analysis.rs` — application du profil cible (`no_std` / `no_alloc`) |
| 4e  | Validation des frontières FFI              | par module             | `phases/ffi_boundary.rs` — conditionnée par `[safety].ffi` |
| 4f  | Détection du point d'entrée                | une fois par build     | `phases/entry_detection.rs` — sélectionne `fn main` ou l'enveloppe de script |
| 4g  | Enregistrement des contrats vérifiés       | une fois par build     | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` pour le volet preuve) |
| 4h  | Vérification de décharge des ponts         | par pont               | `phases/bridge_discharge_check.rs` — décharge les axiomes IOU Diakrisis |
| 5   | Génération de code VBC                     | par fonction           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Construction du CFG                        | par fonction           | `phases/cfg_constructor.rs` (piste de vérification uniquement) |
| 5b  | Expansion des délégués                     | par fonction           | `phases/delegate_expansion.rs` (piste de compilation) |
| 6   | Monomorphisation VBC                       | par spécialisation     | `phases/vbc_mono.rs` |
| 6a  | Optimisation (piste de vérification)       | par fonction           | `phases/optimization.rs` sur le MIR de `phases/mir_lowering.rs` — l'élimination de bornes / CBGR / obligations VC-SMT vivent ici, PAS sur le chemin principal |
| 6b  | Phase de vérification                      | par obligation         | `phases/verification_phase.rs` — pilote le gradient de vérification graduelle + le routeur de capacités |
| 7   | Exécution — Niveau 0 (interprétation)      | par cible              | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Exécution — Niveau 1 (AOT)                 | par cible              | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Édition de liens finale                    | séquentiel             | `phases/linking.rs` + LLD embarqué |

:::note{title="Le MIR n'est *pas* dans le pipeline principal"}
Le compilateur contient une infrastructure MIR, mais elle n'est utilisée
que par les sous-systèmes de **vérification** et d'**optimisation avancée**
(génération d'obligations SMT, élimination de bornes guidée par les types
de raffinement). Le chemin de compilation principal suit
**TypedAST → VBC → exécution**, sans jamais passer par le MIR.
:::

## Phase 0 — Préparation de la bibliothèque standard {#phase-0-stdlib-preparation}

La compilation normale utilise les métadonnées embarquées de la bibliothèque
standard pour la vérification de types et une archive VBC précompilée pour
la génération de code. Des registres de modules complets fondés sur
l'archive peuvent être réutilisés au sein du processus du compilateur ; un
registre restreint à une seule clôture d'importation n'est pas mis en
cache comme registre complet.

Une arborescence source de bibliothèque standard explicitement sélectionnée
est analysée et enregistrée dans la session de compilation courante, en
préservant l'identité de ses fichiers sources. `verum check` charge les
déclarations de la bibliothèque standard et vérifie les types sans générer
ni exécuter de VBC.

## Phase 1 — Analyse lexicale et syntaxique {#phase-1-lexical-parsing}

- Tokenisation via `verum_lexer` (analyseur lexical natif écrit à la main, sans dépendance externe et à pile bornée en O(1)).
- Analyse syntaxique prédictive par descente récursive via `verum_fast_parser`
  directement vers l'AST du compilateur (`verum_ast::Module`).
- Découverte des points d'entrée (`main`, `@test`, `@bench`).

L'analyse syntaxique au niveau des fichiers est parallélisée sur les cœurs.

:::note{title="AST du chemin de compilation vs arbre syntaxique sans perte de l'IDE"}
`verum_fast_parser` analyse directement vers l'AST du compilateur et ne
construit **pas** d'arbre syntaxique rouge-vert sans perte. Les arbres
rouge-vert incrémentaux et sans perte (`verum_parser` / `verum_syntax`, via
`LosslessParser` et `IncrementalDocument`) sont réservés à l'IDE/LSP
(`verum_lsp`) et ne font pas partie du pipeline de compilation.
:::

## Phase 2 — Registre méta et enregistrement de l'AST {#phase-2-meta-registry-ast-registration}

Enregistre chaque `@derive`, gestionnaire de littéral étiqueté, attribut
`@verify` et `meta fn` défini par l'utilisateur dans un `MetaRegistry`
global. Cela rend la Phase 3 indépendante de l'ordre de déclaration — une
macro peut ainsi référencer un type défini plus loin dans le même fichier.

Les méta-fonctions intégrées en position d'expression `@name(...)` sont
validées par rapport au registre unique faisant autorité `verum_ast::meta_fn`,
qui consigne l'arité de chaque nom, les attentes par position d'argument et
le statut d'implémentation. L'analyseur syntaxique (`verum_fast_parser`),
le vérificateur de types (`verum_types`) et le générateur de code VBC
(`verum_vbc`) consultent tous cette même table ; les attributs de
déclaration sont validés séparément. Une méta-fonction réservée dont le
statut est `Unimplemented` est refusée au site d'appel plutôt que typée
ou silencieusement abaissée.

## Phase 3 — Expansion des macros et traitement des littéraux {#phase-3-macro-expansion-literal-processing}

- Macros procédurales (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` et `@interpolation_handler`).
- Analyse des littéraux étiquetés (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). Sur le
  pipeline CLI par défaut, `json#` et `sh#` font l'objet de vérifications structurelles
  à l'analyse syntaxique et `sh#` s'abaisse avec échappement automatique des arguments
  shell ; les autres étiquettes requièrent des gestionnaires explicites à la compilation
  ou des analyseurs au niveau bibliothèque plutôt qu'un rejet automatique par le pipeline
  (voir **[littéraux étiquetés](/fr/docs/language/tagged-literals)**).
- Application de l'hygiène `quote` / splice / `lift` (voir
  **[métaprogrammation](/fr/docs/language/meta/quote-and-hygiene)**).

Les littéraux de contrat (`contract#"..."`) sont analysés ici et vérifiés
en Phase 3a.

## Phase 3a — Vérification des contrats {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB obligation  →  solver  →  verified
```

- Collecte les obligations de contrat issues des littéraux `contract#`.
- Traduit en SMT-LIB via `verum_smt::expr_to_smtlib`.
- Envoie vers un solveur unique ou l'exécuteur en portefeuille selon le
  mode `@verify(...)` de la fonction.
- Fait échouer la compilation avec un contre-exemple en cas de violation.

Cette phase s'exécute entre la Phase 3 et la Phase 4 car la preuve d'un
contrat peut référencer des prédicats réfléchis enregistrés en Phase 2,
mais doit être déchargée avant que le vérificateur de types ne voie la
fonction annotée.

## Phase 4 — Analyse sémantique {#phase-4-semantic-analysis}

L'admission de la bibliothèque standard et l'API commune du compilateur
partagent un exécuteur ordonné de travailleurs de vérification des sources.
Le graphe complet des déclarations est enregistré avant le début de la
vérification. Chaque propriétaire de source reçoit son propre état
d'inférence et de solveur ; les travailleurs partagent le graphe des
déclarations, jamais les liaisons inférées. Les échecs de modules
indépendants sont collectés dans l'ordre des sources, y compris lorsque la
vérification mobilise plusieurs travailleurs.

Les appelants embarqués configurent `CommonPipelineConfig.source_threads`
avec une limite de travailleurs non nulle. Sa valeur par défaut est un,
permettant à une application hôte de coordonner des requêtes de compilation
concurrentes. La production de la bibliothèque standard utilise
`verum stdlib precompile --threads N`. Ces contrôles parallélisent la
vérification des sources ; l'abaissement VBC et la publication d'archive
restent séquentiels. Les traces des travailleurs conservent l'abonné de
traçage de l'appelant et nomment le module source.

- **Inférence bidirectionnelle** (`verum_types::infer`).
- **Types de raffinement** — affinés par analyse de flot lorsque c'est
  possible ; les prédicats non résolus deviennent des obligations SMT lors de
  cette phase. Le `DependentVerifier` s'exécute ici, en tant que sous-étape
  de l'analyse sémantique, et non comme une phase ultérieure autonome.
- **Clauses de contexte** — résolution de `using [...]` et vérification du
  sous-typage de capacités.
- **Analyse CBGR** — chaque `&T` reçoit une annotation de niveau
  (managed / checked / unsafe) via la suite d'analyse de références
  multi-modules documentée dans
  **[architecture interne de CBGR](/fr/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Pont cubique** — valeurs `Type.Eq` traduites via
  `verum_types::cubical_bridge` en termes cubiques avant l'unification.

Les résultats de vérification qui alimentent les phases ultérieures sont
produits ici en tant que **sous-étape de raffinement / DependentVerifier
de Phase 4**, qui couvre avec la sous-étape de contrat de Phase 3a tout
ce que la couche SMT est chargée de décharger. Voir le
**[pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
pour les détails internes côté solveur.

## Phase 4a — Compilation de la différentiation automatique {#phase-4a-autodiff-compilation}

La [phase de différentiation automatique](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
lit les modules AST sources, construit des graphes de calcul pour les
fonctions `@differentiable` prises en charge et émet les fonctions dérivées
sous forme de déclarations AST. Cette transformation du compilateur est
distincte de l'enregistrement à l'exécution de l'arithmétique scalaire par
l'interpréteur ainsi que de l'abaissement GPU MLIR.

Voir [différentiation automatique](/fr/docs/stdlib/math#layer-6-automatic-differentiation)
pour l'API et [gradients scalaires dans l'interpréteur](/fr/docs/stdlib/math#scalar-gradients-in-the-interpreter)
pour le comportement borné des appels. Un résultat de gradient dans
l'interpréteur ne valide ni les dérivées compagnons générées ni la
différentiation native.

## Phase 4b — Validation du système de contextes {#phase-4b-context-system-validation}

Vérifie que chaque clause `using [...]` dispose d'un `provide` correspondant
sur chaque chemin d'appel, applique l'atténuation des capacités et rejette
les contextes d'exécution interdits déclarés via des contraintes négatives `!Context`
(comme `!Network` ou `!Database` ; la pureté à la compilation est vérifiée
séparément via les propriétés de calcul `pure fn`).

Exécute également l'application de `Send`/`Sync` pour les valeurs
franchissant un `spawn`.

Les contrats `extern "C"` / `ffi { ... }` sont validés ici — les contrats
de frontière (`memory_effects`, `errors_via`, `@ownership`) doivent être
cohérents avec la signature déclarée.

Les phases 4a et 4b s'exécutent en parallèle après la vérification de types
principale de la Phase 4.

## Phase 5 — Génération de code VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` abaisse le TypedAST en bytecode VBC fonction par
fonction. Chaque fonction du programme — bibliothèque standard comprise —
finit sous forme de VBC.

- **Opcodes** : le jeu d'instructions VBC (voir [bytecode VBC](/fr/docs/architecture/vbc-bytecode)).
- **Opcodes CBGR** : l'abaissement tenant compte du niveau émet `Ref` /
  `RefMut` pour les références de Niveau 0, `RefChecked` pour le Niveau 1
  (prouvé sûr par le compilateur) et `RefUnsafe` pour le Niveau 2.
- **Effacement cubique** : les termes de chemin, de transport et
  d'univalence s'abaissent en identité / no-op (l'effacement des preuves
  est activé par défaut via `[codegen] proof_erasure = true`).

## Phase 6 — Monomorphisation VBC {#phase-6-vbc-monomorphization}

Les fonctions génériques se spécialisent selon les types concrets des
arguments. Les instanciations dupliquées sont dédupliquées par hachage
structurel, et le cache de monomorphisation
(`[codegen] monomorphization_cache = true`) réutilise les spécialisations
entre les compilations incrémentales.

## Phase 7 — Exécution (modèle à deux niveaux) {#phase-7-execution-two-tier-model}

### Niveau 0 — interprétation {#tier-0-interpretation}

`phase_interpret` exécute directement le VBC avec l'ensemble des contrôles
de sûreté. Utilisé par `verum run app.vr` sur fichier unique,
`verum run --interp`, `verum test --interp`, `verum bench --interp`, les tests `@property` par
défaut, l'exécution dans Verum Studio ainsi que l'évaluation des `meta fn` dans les Phases 2–4.

### Niveau 1 — AOT {#tier-1-aot}

`run_native_compilation` abaisse VBC → LLVM IR via
`verum_codegen::llvm::VbcToLlvmLowering`, exécute le pipeline
d'optimisation de LLVM, émet des fichiers objets et passe la main à
l'**édition de liens de la Phase 7.5** ci-dessous. Déclenché par
`verum build`, `verum run --aot`, les exécutions par défaut de `verum test`
et `verum bench`, ou `[codegen] tier = "aot"` dans
`Verum.toml` (valeur par défaut pour l'exécution de projets ; définissez
`[codegen] tier = "interpret"` ou passez `--interp` pour exécuter un projet
via l'interpréteur ; les drapeaux CLI explicites priment sur les paramètres
du manifeste).

:::note{title="Barrière de synchronisation des workers avant LLVM"}
LLVM initialise son registre de passes backend de manière paresseuse via
des variables statiques locales aux fonctions. Pour que cette
initialisation reste exempte de courses critiques dans le pool parallèle
des phases, le pipeline initialise la cible sur le fil d'exécution principal
avant qu'aucun travailleur ne soit lancé, puis émet une barrière
d'éclatement / regroupement juste avant la génération de code afin que
chaque travailleur ait terminé sa phase précédente au moment où LLVM est
sollicité. Cela garantit le déterminisme des builds AOT répétés sur tout
hôte pris en charge.
:::

### Double voie : GPU via MLIR {#dual-path-gpu-via-mlir}

Les fonctions annotées `@device(GPU)` (ou sélectionnées automatiquement
lorsque les opérations tensorielles dépassent un seuil de coût) passent
plutôt par `verum_codegen::mlir::VbcToMlirGpuLowering` : VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR n'est utilisé que pour le GPU** — le code CPU passe toujours par
LLVM.

## Phase 7.5 — Édition de liens finale (AOT uniquement) {#phase-7-5-final-linking-aot-only}

Verum embarque **LLD intégré** et dispose également de chemins d'édition de
liens via le pilote du compilateur. Les dépendances finales dépendent du
chemin sélectionné et des entrées de la cible.

- **Contrat sans libc en AOT** : les intrinsèques d'exécution émis doivent
  utiliser des appels système directs sous Linux/FreeBSD, `libSystem` sous
  macOS et `kernel32`/`ntdll` sous Windows, sans glibc, musl ni CRT Windows.
  Les chemins d'exécution et d'édition de liens actuels ne satisfont pas
  tous cette exigence ; auditez la sortie réelle. Voir
  **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**.
- **Variantes LLD** : ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO** : *thin* par défaut (configurable dans `[linker]` / `[lto]`).
- **Cibles** : x86_64, aarch64, riscv64, wasm32, ainsi que des profils
  embarqués tels que `thumbv7em` et `riscv32imac`.

## Stratégie de parallélisation {#parallelisation-strategy}

| Phase  | Travail                      | Granularité                          |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | une fois par build                   |
| 1      | analyse syntaxique           | par fichier                          |
| 2      | registre méta                | séquentiel                           |
| 3      | expansion                    | séquentiel                           |
| 3a     | vérification des contrats    | par obligation (pool SMT)            |
| 4      | sémantique + CBGR            | par module                           |
| 4a     | autodiff                     | par fonction `@differentiable`       |
| 4b     | contextes / ffi / Send-Sync  | par fonction                         |
| 5      | génération de code VBC       | par fonction                         |
| 6      | monomorphisation             | par spécialisation                   |
| 7      | exécution (interp ou AOT)    | par cible                            |
| 7.5    | édition de liens             | séquentiel (LTO requiert tout le programme) |

```mermaid
flowchart TD
    P0["Phase 0 · stdlib<br/><i>une fois</i>"]
    P1["Phase 1 · analyse syntaxique<br/><i>par fichier</i>"]
    P2["Phase 2 · registre méta<br/><i>séquentiel</i>"]
    P3["Phase 3 · expansion<br/><i>séquentiel</i>"]
    P3A["Phase 3a · vérification des contrats<br/><i>par obligation, pool SMT</i>"]
    P4["Phase 4 · sémantique + CBGR<br/><i>par module</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contextes / ffi / Send-Sync"]
    P5["Phase 5 · génération VBC<br/><i>par fonction</i>"]
    P6["Phase 6 · monomorphisation<br/><i>par spécialisation</i>"]
    P7["Phase 7 · exécution<br/><i>par cible</i>"]
    P75["Phase 7.5 · édition de liens<br/><i>séquentiel, programme entier</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilation incrémentale {#incremental-compilation}

Voir **[compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
pour les frontières de cache, les clés d'invalidation et les commandes
d'inspection. Chaque étape utilise son propre répertoire de cache et sa
propre vérification de validité plutôt qu'un cache unifié unique :

- **Cache de bytecode de script** (`~/.verum/script-cache/`, géré par
  `verum cache`) : indexé par le condensat du binaire du compilateur, les
  octets source, la clôture de dépendances, les drapeaux de compilation et
  le schéma de bytecode.
- **Cache d'objets AOT natifs** (`target/aot-object-cache/`) : indexé par
  le condensat du binaire du compilateur, le contenu source, les entrées de
  la bibliothèque standard, la cible et la configuration d'abaissement ;
  contourné pour les projets multi-modules fusionnés, le LTO ou l'émission
  directe d'IR.
- **Cache de vérification SMT** (`.verum/verify-cache`, plus
  `target/.verum_cache/closure-hashes/` pour `--closure-cache`) : indexé par
  l'empreinte canonique SMT-LIB de l'obligation et le tuple de version du
  solveur.
- **Cache local de stdlib par projet** (`target/.verum-cache/core/`) : met
  en cache les métadonnées locales de la bibliothèque standard lors d'une
  compilation sur les sources de la stdlib ; les builds normaux embarquent
  l'archive précompilée.
- **Cache de condensats du linter** (`target/lint-cache/`) : indexé par
  `LintConfig` et le hachage de version du compilateur ainsi que le chemin
  et les octets de chaque fichier source.

## Diagnostics du pipeline {#pipeline-diagnostics}

Exemple illustratif du format de sortie de `verum build --timings` :

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Démarrage à froid — la part indépendante de votre programme {#cold-start-the-part-that-is-not-your-program}

Les durées par phase ci-dessus représentent ce que *votre code* coûte.
Indépendamment d'elles, chaque invocation paie un coût fixe pour rendre la
bibliothèque standard disponible : le compilateur embarque une archive de
bytecode précompilée avec ses métadonnées de typage et son index de graphe
d'appels, qui sont chargés avant même l'examen de votre source.

Ce plancher explique pourquoi un programme de quatre lignes ne compile pas
en quatre lignes de temps, et pourquoi un débit (LOC/seconde sur un grand
module) et le temps réel d'un petit programme sont deux mesures distinctes.
Citez les deux et mesurez-les séparément : le débit sur une grande entrée,
le démarrage à froid sur un `main` vide.

Ce qui fait varier ce plancher, par ordre d'importance :

* **Ce que votre programme nomme.** Le chargeur parcourt le graphe d'appels
  à partir des noms référencés par votre module et ne décode que les
  entrées d'archive qu'il atteint. Un programme qui ne touche à rien ne
  charge qu'une poignée d'entrées ; un programme qui construit une `List` en
  charge davantage ; `mount core.*` en charge une grande quantité (voir
  [modules](/fr/docs/language/modules)).
* **L'index du graphe d'appels est précalculé** à la construction et lu
  sous forme d'octets bruts, il n'est donc pas reconstruit à chaque
  invocation.
* **Les métadonnées de typage sont décodées à la première utilisation**,
  et non par fichier.

Si vous enquêtez sur une compilation lente, séparez les deux avant
d'optimiser : compilez un `main` vide pour mesurer le plancher, puis votre
vrai module. Si le programme vide représente l'essentiel du temps, le
correctif ne se trouve pas dans votre code.

### Fil d'Ariane en cas d'échec {#breadcrumbs-on-failure}

Chaque phase empile un fil d'Ariane RAII (`verum_error::breadcrumb`) afin
que, si le pipeline panique ou plante sur un signal fatal, le rapport émis
dans `~/.verum/crashes/` indique la dernière phase en cours d'exécution et
son contexte propre (fichier en cours de compilation, nom de module, etc.).
Voir **[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)**
pour la structure du rapport et le flux `verum diagnose`.

## Voir aussi {#see-also}

- **[Pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — les mécanismes internes SMT de Phase 3a / Phase 4.
- **[Compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — empreintes, stratégie de cache, performances.
- **[Environnement d'exécution (θ+)](/fr/docs/architecture/execution-environment)**
  — comment mémoire / capacités / reprise / concurrence s'unifient à l'exécution.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — sortie de la Phase 5.
- **[Niveaux d'exécution](/fr/docs/architecture/runtime-tiers)** — le modèle Niveau 0 /
  Niveau 1 dans lequel s'exécute la Phase 7.
- **[Génération de code](/fr/docs/architecture/codegen)** — les détails LLVM / MLIR
  derrière l'AOT de la Phase 7.
