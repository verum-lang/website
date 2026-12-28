---
sidebar_position: 15
title: "Environnement d’exécution (θ+)"
description: "Comment la mémoire, les capacités, la reprise sur erreur et la concurrence s’unifient dans une même structure d’exécution — les rouages internes du runtime de Verum, documentés d’après l’implémentation."
locale: "fr"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/fr/docs/architecture/execution-environment"
---

# Environnement d’exécution unifié (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` contient les paramètres mémoire, les liaisons de capacités,
l’état de reprise sur erreur et l’identité de tâche d’un environnement d’exécution créé explicitement.
`ExecutionEnv.new()` crée une racine autonome. `core.runtime.run` fournit une
racine fraîche à un rappel synchrone sous la forme `&mut ExecutionEnv`. Conservez l’emprunt
à l’intérieur du rappel. `fork()` crée un enfant doté de sa propre identité et d’un lien
vers l’identifiant parent.

## Démarrage rapide {#quick-start}

Fournissez une valeur de contexte explicite et lisez-la à travers une frontière d’appel pour observer en action le modèle de dépendances de l’environnement d’exécution de Verum :

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Champs de l’environnement {#environment-fields}

| Section | Contenu |
| --- | --- |
| En-tête | Identifiant d’environnement, heure de création, identifiant parent, drapeaux |
| `MemoryContext` | Niveau CBGR (références générationnelles à capacités), allocateur, suivi de génération, état de frontière d’envoi |
| `CapabilityContext` | Emplacements de contexte et liaisons dynamiques |
| `RecoveryContext` | Superviseur, disjoncteurs, politiques de nouvelle tentative, gestionnaires différés |
| `ConcurrencyContext` | Ordonnanceur, pilote d’E/S, isolation, parallélisme et identité de tâche |

## Pilier 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Une racine autonome ne possède pas d’allocateur attaché. Un environnement configuré emprunte l’allocateur à son profil propriétaire.

### Niveaux de sûreté à l’exécution (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` dans `core/runtime/env.vr` choisit le paramètre
d’environnement pour la compilation courante : `Tier0_Full` sous
`@cfg(debug_assertions)`, `Tier3_Unchecked` sous `@cfg(runtime = "embedded")`,
et `Tier1_Epoch` sinon.

Le niveau par référence que le compilateur attribue réellement est l’énumération
à trois variantes `CbgrTier` dans `crates/verum_cbgr` ; voir
[niveaux d’exécution](/fr/docs/architecture/runtime-tiers) pour comprendre pourquoi les deux
ne correspondent pas exactement. Les quatre variantes ci-dessous constituent l’énumération propre à ce champ :

| Variante          | Budget de conception par déréférencement | Garantie                                        |
|-------------------|------------------------------------------|-------------------------------------------------|
| `Tier0_Full`      | objectif < 15 ns                         | CBGR complet : génération + époque + bornes     |
| `Tier1_Epoch`     | budget ~8 ns                             | Génération + époque uniquement                  |
| `Tier2_Gen`       | budget ~3 ns                             | Génération uniquement                           |
| `Tier3_Unchecked` | 0 ns                                     | Aucune vérification à l’exécution (requiert `unsafe`) |

Pour chaque référence individuelle, le compilateur choisit le `CbgrTier`
minimal qu’il peut prouver sûr. Voir [rouages internes de CBGR](/fr/docs/architecture/cbgr-internals)
pour l’analyse d’échappement qui guide cette sélection.

### Sémantique de bifurcation (tâches enfants) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // nouvelle génération
        send_boundary:       true,                // marque le passage inter-tâches
        send_boundary_count: 0,
    }
}
```

Un enfant hérite de l’allocateur et démarre avec son propre suivi de génération.
La bifurcation active son drapeau `send_boundary`.

Chaque allocation `Shared<T>` porte ses propres compteurs de références fortes et faibles. Un nouveau
propriétaire démarre avec un compteur fort égal à un. Cloner le propriétaire fait passer ce compteur
à deux. Lorsque le propriétaire cloné quitte son bloc, le compteur revient à un.

## Pilier 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fournir et récupérer une valeur {#providing-and-retrieving-a-value}

Créez un `CapabilityLoan<T>` à partir d’une valeur existante et passez une référence vers
ce détenteur à `provide`. Une liaison maintient l’emprunt sur le détenteur. Le détenteur
et sa valeur doivent tous deux vivre au-delà de la dernière utilisation de l’environnement. `get<T>()`
renvoie `Maybe<&T>` et vérifie que le type demandé correspond à celui enregistré
par le détenteur. Un autre type enregistrement ayant des champs identiques reste un type distinct.
La compilation native de cette recherche vérifiée s’arrête au test de type
à l’exécution. L’interpréteur la prend en charge dans le bytecode compilé depuis les sources comme dans le bytecode sauvegardé.

### Emplacements numérotés {#numbered-slots}

`set_slot` installe un détenteur typé à un index explicite. `get_slot<T>` vérifie
les bornes de l’emplacement et le type enregistré. Les entrées numérotées et les entrées dynamiques
disposent de tables distinctes. Une recherche peut renvoyer `Maybe.None` sans accéder à aucune valeur.

### Bifurcation des liaisons {#forking-bindings}

`fork()` copie les deux tables de liaisons. Le parent et l’enfant peuvent lire la même
valeur fournie. Remplacer une liaison chez l’enfant laisse la table du parent intacte.
Le détenteur d’origine doit rester en vie tant que l’une ou l’autre table s’y réfère.

## Pilier 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolérance aux pannes, intégrée à l’arbre de supervision. Le point
clé est que les cas courants sont stockés **en ligne** (*inline*), et non sur le tas :
le chemin critique ne paie aucune allocation.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 octets {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // jusqu'à 24 octets UTF-8 en ligne
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // pour l'essai en demi-ouverture
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Chaque environnement possède huit emplacements compacts `EnvInlineCircuitBreaker`
et une table de débordement (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Un emplacement compact stocke un nom de service jusqu’à 24 octets UTF-8, des
compteurs sur 16 bits pour les échecs (`<= 65535`) et essais (`<= 65535`), ainsi
qu’un délai de refroidissement sur 32 bits en millisecondes (`<= 4294967295`). Les
politiques plus larges, les noms plus longs et les entrées supplémentaires basculent
dans la table de débordement ; réenregistrer un service en ligne avec des paramètres
hors limites compactes libère son emplacement en ligne et le migre vers `overflow`.
Les services sont enregistrés via `register_circuit_breaker` et interrogés via
`get_circuit_breaker`, qui renvoie `Maybe.None` pour un nom non enregistré.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 octets {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // utilisé pour la recherche par type d'erreur
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Quatre emplacements hébergent des politiques de nouvelle tentative en ligne
(`EnvInlineRetryPolicy` dans `RecoveryContext` dans `core/runtime/env.vr`,
selon la disposition ci-dessus avec `backoff_strategy`, `jitter_factor` et
`_padding: [Byte; 12]` ; `core/runtime/recovery.vr` définit un type distinct
`InlineRetryPolicy` de 32 octets doté des champs `backoff_type`, `jitter_type`,
`jitter_value` et `_padding: [Byte; 11]`). La table optionnelle
`retry_policies_overflow` appartient à l’environnement.

### Règles d’héritage {#inheritance-rules}

Un enfant hérite du superviseur et des paramètres de nouvelle tentative. Il démarre avec une table de
disjoncteurs et une pile `defer` vides. Le parent conserve ses propres tables.

### Gestionnaires différés {#deferred-handlers}

`push_defer` enregistre une fonction `fn()` sur cet environnement. `run_defers()` retire
les gestionnaires dans l’ordre inverse de leur enregistrement et appelle chacun une fois. Cette pile
explicite peut être utilisée indépendamment du `defer` lexical du langage.

## Pilier 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Un environnement nouvellement créé possède son propre identifiant de tâche. Une bifurcation enregistre l’identité
parente, hérite des services configurés et démarre avec son propre stockage local à la tâche.
Une racine autonome laisse l’exécuteur et le pilote d’E/S vides.

## Modèles d’isolation {#isolation-models}

`Shared`, `SendOnly` et `Full` sont des paramètres d’environnement. Définir un remplacement d’isolation
ou de priorité dans un `SupervisorSpawnConfig` décrit un enfant à portée restreinte.
L’API de soumission détachée renvoie la future à l’appelant pour les paramètres
que son ordonnanceur ne peut pas appliquer.

## Profils d’exécution {#runtime-profiles}

La bibliothèque standard est organisée autour de **six profils d’exécution** annotés avec
`@cfg(runtime = "...")` dans `core/runtime/` et `core/sys/`. La taxonomie
correspond à **[Niveaux et profils d’exécution](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)** :

:::caution{title="Sélection du profil d’exécution"}
Ces six profils définissent la taxonomie prévue pour la bibliothèque standard, et
les modules portent les attributs `@cfg(runtime = "...")` en conséquence. Aucune
option CLI ni clé `[build] runtime` dans le manifeste ne permet de sélectionner un
profil, et le rejet à la compilation des fonctionnalités non prises en charge
(comme refuser de lier `Heap<T>` sous `no_heap`) n’est pas implémenté. Le
précompilateur de la stdlib exclut les profils `embedded` et `none` via
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` dans
`verum_compiler::module_utils`, tandis que les quatre autres restent compilés.
:::

| Profil | Exécuteur | Tas | Threads | Pilote d’E/S | Cas d’usage |
|---|---|---|---|---|---|
| `full` | Vol de travail | Allocateur système | Threads OS | `io_uring` / `kqueue` / IOCP | Serveurs, CLI, applications de bureau |
| `single_thread` | Coopératif | Allocateur système | Courant uniquement | Réacteur mono-thread | WASM, navigateur, embarqué mono-cœur |
| `no_async` | — | Allocateur système | Threads OS | POSIX / Windows bloquant | Outils batch, CLI sans futures |
| `no_heap` | Coopératif | Pile uniquement | Courant uniquement | Scrutation (*polling*) uniquement | Temps réel, critique pour la sûreté |
| `embedded` | — | Pile uniquement | Courant uniquement | MMIO / registres uniquement | Microcontrôleurs, *freestanding* |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Pile uniquement | Courant uniquement | Aucun | Aucun runtime du tout — `core/sys/no_runtime.vr` |

Dans `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime` et
`SyncRuntime` implémentent `RuntimeIoDriver` via `PlatformIOEngine` (transferts
bloquants bornés pendant `submit` avec file de complétions possédées à remise
unique), tandis que `@cfg(any(runtime = "no_heap", runtime = "embedded"))`
associe `no_heap` et `embedded` à `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Portée et cycle de vie des tâches {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` teste `ctx_has(RUNTIME_SCOPE_SLOT)` (emplacement
`12_u8`) pour indiquer si le thread appelant se trouve dans une portée d’exécution
active. `run`, `run_operation` (via `RuntimeOperation`) et `with_runtime<R, F>`
entrent dans un `RuntimeFrame` affine qui empile une trame de contexte locale au
thread et enregistre son jeton dans `RUNTIME_SCOPE_SLOT`, en renvoyant
`Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` encapsule également le profil initialisé dans un `RuntimeOwner<R>`
affine dont le `Drop` exécute `profile.shutdown()` une fois le rappel et
l’environnement terminés. Les portées imbriquées ouvrent des trames indépendantes
et reçoivent des environnements distincts ; au retour ou lors d’un déroulement
(*unwind*), l’interpréteur restaure les emplacements de contexte locaux au thread
précédents. Un déroulement natif peut échouer avant d’atteindre le rappel.

L’environnement est transmis directement au rappel délimité sous forme de
`&mut ExecutionEnv` plutôt qu’exposé par un accesseur global ambiant ou des
fonctions séparées d’entrée/sortie. `ExecutionEnv` expose `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` et `cleanup()` (également appelé
automatiquement par `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` applique des liaisons typées
et les paramètres d’environnement pris en charge à un enfant à portée restreinte. L’environnement renvoyé
conserve ses emprunts de fournisseurs et demeure dans leur portée. La soumission détachée
utilise l’`AsyncRuntime` actif et un `JoinHandle` typé. Une soumission rejetée
renvoie sa future d’origine via `ConfiguredSpawnError`. Voir la
[référence runtime de la bibliothèque standard](/fr/docs/stdlib/runtime#execution-environment-runtime-env).

L’injection de dépendances au niveau du langage et l’attente asynchrone possèdent leurs propres
API. Une application peut utiliser des liaisons de capacités explicites indépendamment de
`provide` et `using`.

## Bytecode et frontière du système d’exploitation {#zero-ffi-execution-path}

Le runtime modélise les opérations OS via des **intrinsèques VBC (Verum Bytecode) et des opcodes système**
définis dans `crates/verum_vbc/src/instruction.rs`. Les tableaux ci-dessous décrivent
la frontière du bytecode ; ils n’établissent pas à eux seuls comment un gestionnaire d’interpréteur
ou un abaissement natif atteint le système d’exploitation.

### Opcodes système directs (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opcode | Nom | Rôle |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Appel système Linux brut : `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Projeter une région mémoire (`sys.mmap`) |
| `0xE2` | `Munmap` | Libérer une région mémoire projetée (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Lecture atomique (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Écriture atomique (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Comparaison-et-échange atomique (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Barrière mémoire (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Soumettre des opérations d’E/S au moteur d’E/S actif (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Interroger le moteur d’E/S actif pour les complétions |
| `0xE9` | `TlsGet` | Lire un emplacement de stockage local au thread |
| `0xEA` | `TlsSet` | Écrire un emplacement de stockage local au thread |

### Passerelles des familles système étendues (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Les familles système étendues utilisent un encodage enveloppé
`[opcode][sub_op:u8][len:varint][operands...]` :

| Opcode | Passerelle | Énumération de sous-opcodes | Opérations couvertes |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Horloges monotone/temps réel/CPU (`clock_gettime`), `nanosleep`, attente en millisecondes, `rdtscp` x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, environnement/argv, opérations sur emplacements de contexte, attentes de disponibilité E/S, introspection de niveau, traces d’appels |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Opérations Apple/Mach : `vm_allocate` / `vm_deallocate` / `vm_protect`, sémaphores Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` multiplateforme, verrous tournants (*spinlocks*), mise en veille/réveil de thread, groupes d’attente, RMW atomiques, barrières thread/compilateur, opérations sur emplacements TLS |

Le bytecode d’un `cog` et ses capacités déclarées peuvent être validés hors ligne.
Cette validation ne prouve pas les dépendances de l’interpréteur ni celles de
l’exécutable généré. Les gestionnaires de l’interpréteur hôte peuvent utiliser les bibliothèques
de base du système d’exploitation ; le code AOT généré doit respecter la frontière stricte
sans libc de la cible, et aucun niveau ne peut utiliser de couches intermédiaires C/C++ écrites par le projet
pour les opérations Verum. Les deux niveaux doivent implémenter la même sémantique
d’opération déclarée. Voir les
[vérifications distinctes des artefacts hôte et AOT](/fr/docs/architecture/no-libc-architecture).

## Voir aussi {#see-also}

- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — le
  choix entre interpréteur et AOT et la façon dont θ+ interagit avec chacun.
- **[Asynchrone & concurrence](/fr/docs/language/async-concurrency)** —
  l’ordonnancement et la jonction au niveau du langage.
- **[Rouages internes de CBGR](/fr/docs/architecture/cbgr-internals)** —
  sémantique de `MemoryContext`.
- **[Système de contextes](/fr/docs/language/context-system)** —
  sémantique de `CapabilityContext`.
- **[Gestion des erreurs](/fr/docs/language/error-handling)** —
  sémantique de `RecoveryContext` et arbre de supervision.
- **[stdlib → runtime](/fr/docs/stdlib/runtime)** — les API destinées à l’utilisateur
  (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
