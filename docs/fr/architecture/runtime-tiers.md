---
sidebar_position: 4
title: "Niveaux et profils d’exécution"
description: "Modes d’exécution (interpréteur vs AOT), niveaux de sûreté CBGR et les six profils d’exécution selon lesquels la stdlib est organisée — avec indication de ce qui est implémenté sur chaque axe."
locale: "fr"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/fr/docs/architecture/runtime-tiers"
---

# Niveaux et profils d’exécution {#runtime-tiers-and-profiles}

Trois axes indépendants déterminent la manière dont un programme Verum s’exécute. Ils sont
souvent confondus ; cette page les maintient séparés.

| Axe                    | Ce qu’il sélectionne                                       | Où il vit                                |
|------------------------|------------------------------------------------------------|------------------------------------------|
| **Mode d’exécution**   | VBC interprété vs natif compilé ahead-of-time              | `--interp` / `--aot`, `[codegen].tier`   |
| **Niveau de sûreté CBGR** | quelle proportion de vérification mémoire à l’exécution est émise | Syntaxe des références et analyse du compilateur |
| **Profil d’exécution** | quel sous-ensemble du runtime votre cible peut supporter   | `@cfg(runtime = "...")` à la compilation |

La suite de la page traite chaque axe tour à tour, puis
décrit comment ils se combinent.

## Démarrage rapide {#quick-start}

Exécutez le même noyau numérique déterministe au Niveau 0 (`verum run --interp`) et au Niveau 1 (`verum run --aot`) pour confirmer des résultats identiques au bit près d’un niveau d’exécution à l’autre :

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Axe 1 — Mode d’exécution {#axis-1-execution-mode}

Verum propose l’interprétation VBC et la compilation native ahead-of-time (AOT).
`verum check` vérifie le source sans l’exécuter ; ce n’est pas un troisième
niveau d’exécution.

| Mode | Commande | Résultat |
|---|---|---|
| Interpréteur | `verum run --interp app.vr` | Compiler vers le VBC et l’exécuter dans l’interpréteur. |
| AOT | `verum run --aot app.vr` | Compiler un exécutable natif via LLVM et l’exécuter. |
| Vérification seule | `verum check app.vr` | Signaler les diagnostics du source sans exécuter le programme. |

Pour l’exécution d’un projet, un mode CLI explicite prévaut sur
`[codegen].tier`. La valeur par défaut du projet est `"aot"`, y compris lorsque
la section ou sa clé `tier` est omise. Définissez `tier = "interpret"` ou
passez `--interp` pour exécuter un projet via l’interpréteur. `--release`
sélectionne les paramètres de compilation ; il ne remplace pas le mode d’exécution configuré.

Une invocation explicite sur un fichier telle que `verum run app.vr` utilise par défaut
l’interpréteur. Utilisez des options explicites lorsque vous comparez les backends.

**Limitation connue :** les comportements de l’interpréteur et du natif
ne sont pas entièrement interchangeables. Les chaînes d’appelables génériques,
les informations de types importées, la gestion des paniques et le nettoyage des ressources
possédées présentent encore des cas d’échec. Une exécution réussie dans l’interpréteur ne valide pas
le programme natif. Les changements en attente dans le compilateur ne constituent pas une garantie
de parité publiée.

### Interpréteur — VBC {#interpreter-vbc}

L’interpréteur VBC exécute le bytecode sans étape de compilation LLVM.
Il est utile pour le développement interactif, le REPL et les vérifications au niveau
source. Le coût de démarrage et d’exécution dépend du programme et de la quantité
de code de bibliothèque standard qu’il charge.

L’interpréteur déclare son hypothèse de confiance à la construction. Un
chargement **permissif** (lenient) s’applique au bytecode qui vient de sortir du compilateur
dans le même processus ; un chargement **validé** exécute le validateur de bytecode
instruction par instruction ainsi que la vérification des empreintes de contenu et de dépendances
sur le bytecode provenant du disque, du réseau ou d’une archive cog partagée.
Voir **[Bytecode VBC → Frontière de confiance au chargement de module](/fr/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Couche d’interception native {#native-intercept-layer}

L’interpréteur résout certains appels de la stdlib nativement avant
d’exécuter leurs corps en bytecode. Deux classes de surfaces passent
par cette couche :

  - *Surfaces en forme d’appels système* — E/S fichiers, opérations sur les variables d’environnement, stdin /
    stdout, lancement de processus shell, réseau. L’interpréteur
    traite ces appels via des gestionnaires d’exécution côté hôte. Certains
    utilisent `std` Rust et la libc, y compris pour le réseau. C’est autorisé
    pour l’interpréteur hôte, sous réserve de la compatibilité du CLI sur cible vierge
    et d’une sémantique d’API identique à l’AOT. L’interception native ne signifie pas
    un appel système direct ; voir les [contrats distincts de l’hôte et de l’AOT](/fr/docs/architecture/no-libc-architecture).
  - *Fabriques canoniques de la stdlib* — constructeurs bien connus
    dont le contrat est figé (`Path.new`, `Text.new`,
    `Text.with_capacity`, `Text.from_str`, `Text.from_char`,
    …). L’interpréteur renvoie la valeur canonique sans
    parcourir à nouveau le corps de la stdlib.

Surfaces traitées par la couche d’interception native :

| Surface             | Exemples                                               |
|---------------------|--------------------------------------------------------|
| Shell               | `sh#"..."`, `sh_check`, `sh`                           |
| Système de fichiers | fonctions libres `core.io.fs.*`                        |
| Environnement       | `core.env.var`, `set_var`, `remove_var`                |
| Stdin               | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf      | `Path.new`, `PathBuf.from`, méthodes inhérentes de chemin |
| Fabriques de Text   | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Processus           | `Process.spawn`, `Command.*`                           |

Ces interceptions sont conçues pour implémenter les mêmes contrats d’API que
les corps en bytecode. Un résultat de l’interpréteur peut néanmoins exercer une
implémentation différente du code natif ; validez les deux lorsque la
distinction importe.

:::note{title="Ensemble de repli de l’interpréteur"}

Par conception, l’interpréteur renvoie `NotImplemented` pour trois familles de
fonctionnalités qui nécessitent des chaînes d’outils natives :

- **Dispatch GPU** — lancement effectif de noyaux `@device(GPU)`. Utilisez
  `verum run --aot --gpu` ou `verum build` avec le backend GPU
  approprié (`metal`, `cuda`, `rocm`, `vulkan`).
- **Résolution FFI dynamique** — recherche de symboles de style `dlopen`/`LoadLibrary`.
  Les déclarations statiques `extern "C"` résolues à l’édition de liens
  fonctionnent en AOT.
- **ML `vmap` / `pmap`** — JITs de noyaux vectorisés/mappés en parallèle.
  Utilisez l’AOT avec le chemin de compilation d’opérations tensorielles.

D’autres fonctionnalités nécessitent également une validation spécifique au backend. En particulier,
voir le [contrat actuel d’évaluation asynchrone](/fr/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

Le chemin natif abaisse le VBC via LLVM et lie un exécutable.
Utilisez-le pour évaluer le déploiement natif, la génération de code et le comportement
des ressources. L’optimisation LLVM, le support des cibles et la configuration de liaison
sont décrits dans [codegen](/fr/docs/architecture/codegen).

**Comportement vérifié :** lorsqu’une exécution AOT est
demandée explicitement, un échec de compilation renvoie une erreur au lieu
d’exécuter le source dans l’interpréteur. Pour l’acceptation native,
vérifiez le code de sortie et les diagnostics, et confirmez qu’un exécutable nouvellement compilé
a bien été exécuté. La sortie d’un repli sur l’interpréteur dans une ancienne compilation
ne valide pas le chemin natif.

## Compilation à double chemin (CPU vs GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR n’est pas un niveau. Il est utilisé **uniquement pour le chemin GPU**. Le code CPU
est abaissé directement via LLVM :

```mermaid
flowchart TD
    VBC[["Bytecode VBC"]]
    CPU["Chemin CPU<br/>VBC → LLVM IR → natif x86_64 / aarch64"]
    GPU["Chemin GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>déclencheur :</b> @device(GPU) ou seuil d’op. tensorielles"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Voir **[codegen](/fr/docs/architecture/codegen)** pour la pile de dialectes MLIR
et les tailles de tuiles par cible.

## Pourquoi deux modes d’exécution {#why-two-execution-modes}

L’interprétation offre un chemin de développement sans compilation native ;
l’AOT produit un exécutable pour la plateforme cible. Ce sont les
choix d’exécution CLI pris en charge. Leur disponibilité n’implique pas
que chaque fonctionnalité du langage possède une couverture identique entre backends.

Un JIT MLIR expérimental est conservé pour le développement interne. Ce n’est
pas un troisième choix `--tier`. Voir [codegen](/fr/docs/architecture/codegen)
pour les chemins du compilateur et les backends cibles.

## Axe 2 — Niveaux de sûreté CBGR {#axis-2-cbgr-safety-tiers}

La sûreté des références est indépendante de l’exécution interprétée ou native.
Les types `ReferenceTier` et `CbgrTier` du compilateur utilisent trois variantes :

| Référence | Niveau compilateur | Obligation de sûreté |
|---|---|---|
| `&T`, `&mut T` | Niveau 0 | Validation CBGR à l’exécution là où l’analyse statique ne peut pas l’éliminer. |
| `&checked T`, `&checked mut T` | Niveau 1 | Validité de durée de vie et d’accès prouvée par le compilateur. |
| `&unsafe T`, `&unsafe mut T` | Niveau 2 | Le programmeur fournit l’argument de sûreté. |

Un niveau d’exécution nommé « Niveau 1 » désigne donc la compilation native,
tandis qu’un niveau de référence nommé « Niveau 1 » désigne une référence prouvée par le compilateur.
Sélectionner l’AOT ne transforme pas toutes les références en références vérifiées.

La bibliothèque standard possède également un enum de politique globale à la compilation dans
`core/runtime/env.vr`, exposé via `MemoryContext.cbgr_tier`. Ses
quatre noms (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen` et
`Tier3_Unchecked`) appartiennent à cette structure d’exécution. Ce ne sont pas les
choix par référence du compilateur et ils ne doivent pas servir à interpréter
`&checked T` ou `&unsafe T`.

### Sélection de niveau dans le compilateur {#tier-selection-in-the-compiler}

L’analyse CBGR prend en compte les faits d’échappement, de durée de vie, d’aliasing et de flot
de contrôle. Une référence gérée peut être promue lorsque ces faits prouvent ses
utilisations sûres. Une analyse non concluante conserve la vérification à l’exécution.

`&checked T` exprime une exigence de preuve ; `&unsafe T` transfère
l’obligation au programmeur. Aucune de ces annotations ne constitue une garantie de possession
ou de nettoyage de ressource. Voir [références](/fr/docs/language/references)
pour la syntaxe et les limitations actuelles de durée de vie.

## Axe 3 — Profils d’exécution {#axis-3-runtime-profiles}

Le troisième axe nomme **quel sous-ensemble du runtime** un fragment de code
est destiné à utiliser. La bibliothèque standard marque ces groupes avec des
attributs `@cfg(runtime = "…")`.

:::caution{title="Sélection de profil d’exécution"}

**Limitation connue :** la bibliothèque standard annote les modules avec des
attributs `@cfg(runtime = "...")`, mais `verum_cli` n’expose aucun sélecteur
de profil. `TargetConfig::matches` évalue `target_os`, `target_arch`,
`target_family`, `target_pointer_width`, `target_endian`, `target_env`,
`target_vendor` et `feature`, et délègue toutes les autres clés à une table
`custom` remplie uniquement via `CompilerOptions::with_cfg_custom`.
`verum_cli` ne dispose pas d’option `--cfg`, et `[build]` dans `Verum.toml`
n’a pas de champ `runtime` (ses champs sont `target`, `opt_level`,
`incremental`, `lto`, `codegen_units`, `panic`, `windows_subsystem` et `strict_codegen`).

Lors de la précompilation de la bibliothèque standard,
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` dans
`verum_compiler::module_utils` exclut les fichiers portant ces deux
étiquettes de profil d’après la valeur d’attribut, tandis que les quatre
autres profils restent compilés dans l’archive.
:::

| Profil           | Exécuteur               | Tas                   | Threads       | Pilote d’E/S                | Cas d’usage                              |
|------------------|-------------------------|-----------------------|---------------|-----------------------------|------------------------------------------|
| `full`           | Vol de travail          | Allocateur système    | Threads OS    | `io_uring` / `kqueue` / IOCP | Serveurs, CLI, applications de bureau    |
| `single_thread`  | Coopératif              | Allocateur système    | Courant seul  | Réacteur monothread         | WASM, navigateur, embarqué monocœur      |
| `no_async`       | —                       | Allocateur système    | Threads OS    | POSIX / Windows bloquant    | Outils par lots, CLI sans futures        |
| `no_heap`        | Coopératif              | Pile uniquement       | Courant seul  | Scrutation uniquement       | Temps réel, sûreté critique              |
| `embedded`       | —                       | Pile uniquement       | Courant seul  | MMIO / registres uniquement | Microcontrôleurs, freestanding           |
| `none`           | —                       | Pile uniquement       | Courant seul  | Aucun                       | Aucun runtime du tout — `core/sys/no_runtime.vr` |

L’application des profils à la compilation — telle que le refus de lier une
allocation transitive sur `Heap<T>` sous `no_heap` — n’est pas effectuée par
`verum build`. Écrire `runtime = "..."` sous `[build]` dans `verum.toml` est
sans effet, et `core/collections` est compilé pour tous les profils non
exclus au lieu d’être remplacé par un module `core/stack` distinct.

## Ordonnanceur asynchrone {#async-scheduler}

Le runtime utilise un exécuteur à vol de travail :

- **Threads de travail par cœur** : nombre = `num_cpus()` par défaut
  (`async_worker_threads = 0` dans `[runtime]`).
- Chaque travailleur dépile sa tâche la plus récente. Un voleur prend la tâche la plus ancienne. Un retrait
  réussi transfère la possession de la tâche à l’appelant, qui peut la conserver
  après la destruction de l’emplacement du travailleur. Lorsque la file locale est pleine, un ajout
  renvoie la tâche soumise à l’appelant.
- **File globale** : pour les tâches engendrées depuis l’extérieur de l’exécuteur.
- **Réacteur d’E/S** : un thread pilotant `io_uring` (Linux) / `kqueue`
  (macOS/BSD) / `IOCP` (Windows).

Le runtime de tâches transporte le contexte d’exécution à travers les frontières de tâches.
Distinguez cela de l’évaluation directe d’une `async fn` : un appel avide ne
devient pas une tâche suspendable du simple fait qu’il apparaît à côté de `.await`.
Voir [asynchrone et concurrence](/fr/docs/language/async-concurrency).

## Mémoire : arène CBGR unifiée {#memory-unified-cbgr-arena}

Le modèle de gestion mémoire utilise les métadonnées CBGR pour suivre les allocations
et la validité des références. Partager ce modèle ne rend pas des valeurs
arbitraires de l’interpréteur et du natif compatibles au niveau ABI. Utilisez la frontière
d’embarquement ou FFI déclarée lors du passage d’un runtime à l’autre. Voir [fonctionnement interne
de l’allocation](/fr/docs/language/memory-model#allocation-internals).

## Sélection du mode d’exécution {#selecting-the-execution-mode}

### Par invocation {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # compiler le projet courant
```

`--interp`, `--aot` et `--tier` sont des sélecteurs alternatifs. Les noms
`--tier` acceptés sont `interpret` (également `interpreter`) et `aot`.
`--tier check` est rejeté : utilisez la commande `check`.

### Par projet (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot pour verum run
```

Un sélecteur CLI explicite prévaut sur cette valeur. Omettre la section ou
la clé `tier` sélectionne toujours sa valeur par défaut, `"aot"`. Les anciens
paramètres `[profile.dev].tier` et `[profile.release].tier` ne sont consultés
que lorsque la valeur effective de codegen n’est pas reconnue ; omettre la
clé n’active pas ce repli. `[build].tier` n’est pas le
paramètre de mode d’exécution.

Bien que le modèle de configuration reconnaisse aussi `"check"`,
`verum run` refuse `[codegen].tier = "check"` car il ne peut pas exécuter
une compilation limitée à la vérification.

## Coût d’une vérification CBGR, par mode d’exécution {#cost-of-a-cbgr-check-by-execution-mode}

Une vérification de référence, le dispatch du bytecode et le travail effectué par le
programme sont des coûts distincts. Mesurez l’ensemble de la charge de travail dans le backend
choisi avant de décider si l’élimination des vérifications de référence importe.

### Interpréteur {#interpreter}

L’interpréteur effectue le dispatch des instructions et la comptabilité d’exécution.
Un microbenchmark natif du chemin rapide CBGR ne prédit pas le coût
d’un accès à un champ ou d’un appel de méthode interprété.

### AOT {#aot}

L’abaissement sensible au niveau peut omettre la validation à l’exécution pour les références prouvées.
Les vérifications subsistantes sur les références gérées effectuent toujours la validation. La part
de travail éliminée dépend de ce que l’analyse prouve pour ce programme ;
ce n’est pas un pourcentage fixe choisi par le profil debug ou release.

### Transitions entre niveaux {#cross-tier-transitions}

Les API d’embarquement peuvent franchir une frontière interpréteur/natif. Leurs conventions
d’appel, dispositions de valeurs et règles de durée de vie des références doivent concorder ;
ne déduisez pas une transition à coût nul du fait que les deux backends
consomment du VBC.

## Coûts mémoire entre niveaux {#memory-costs-across-tiers}

Les deux backends utilisent le modèle de gestion mémoire de Verum, mais l’abaissement et
la représentation à l’exécution affectent les coûts d’allocation et d’accès. Mesurez
la plateforme cible et la charge de travail au lieu de traiter un temps d’allocation ou de
déréférencement comme une garantie du langage.

### État partagé vs par niveau {#shared-vs-per-tier-state}

Les caches de code et l’état de spécialisation dépendent du backend d’exécution.
L’API choisie détermine quelles ressources d’exécution sont partagées. Voir
[environnement d’exécution](/fr/docs/architecture/execution-environment) pour
les structures d’exécution et [modèle mémoire](/fr/docs/language/memory-model)
pour la possession et l’allocation.

## Voir aussi {#see-also}

- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — l’IR que les deux
  niveaux partagent.
- **[Codegen](/fr/docs/architecture/codegen)** — pipeline LLVM AOT plus
  double chemin GPU MLIR.
- **[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** — références
  entre niveaux, la rangée d’opcodes 0x70–0x77.
- **[Stdlib → runtime](/fr/docs/stdlib/runtime)** — configuration d’exécution.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
