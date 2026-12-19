---
sidebar_position: 9
title: Environnement d'exécution (θ+)
description: Comment la mémoire, les capacités, la reprise sur erreur et la concurrence s'unifient dans une même structure d'exécution — les rouages internes du runtime de Verum, documentés d'après l'implémentation.
locale: "fr"
canonicalId: "architecture/execution-environment"
canonicalSha256: "ea6c06aade91374f"
slug: "/fr/docs/architecture/execution-environment"
---

# Environnement d'exécution unifié (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` contient les paramètres mémoire, les liaisons de
capacités, l'état de reprise et l'identité de tâche d'un environnement
d'exécution explicitement créé. `ExecutionEnv.new()` crée une racine autonome.
`core.runtime.run` fournit une nouvelle racine à une fonction de rappel synchrone
en tant que `&mut ExecutionEnv`. Conservez l'emprunt à l'intérieur de la
fonction de rappel. `fork()` crée un enfant doté de sa propre identité et d'un
lien vers l'identifiant parent.

## Champs de l'environnement {#environment-fields}

| Section | Contenu |
| --- | --- |
| En-tête | Identifiant d'environnement, horodatage de création, identifiant parent, drapeaux |
| `MemoryContext` | Niveau CBGR, allocateur, suivi de génération, état de frontière d'envoi |
| `CapabilityContext` | Emplacements de contexte et liaisons dynamiques |
| `RecoveryContext` | Superviseur, disjoncteurs, politiques de réessai, gestionnaires différés |
| `ConcurrencyContext` | Ordonnanceur, pilote d'E/S, isolation, parallélisme et identité de tâche |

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

Une racine autonome n'a pas d'allocateur attaché. Un environnement configuré
emprunte l'allocateur de son profil propriétaire.

### Niveaux de sûreté à l'exécution (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` choisit le paramètre d'environnement pour la compilation
courante.

Le niveau par référence que le compilateur assigne réellement est l'énumération à
trois variantes `CbgrTier` dans `crates/verum_cbgr` ; voir
[niveaux d'exécution](/fr/docs/architecture/runtime-tiers) pour comprendre
pourquoi les deux ne coïncident pas. Les quatre variantes ci-dessous constituent
la propre énumération de ce champ :

| Variante          | Surcoût par déréférencement                     | Garantie                                     |
|-------------------|-------------------------------------------------|----------------------------------------------|
| `Tier0_Full`      | ≤ 15 ns cible (1,2–1,7 ns pour gén+époque)      | CBGR complet : génération + époque + bornes  |
| `Tier1_Epoch`     | 1,2–1,7 ns                                      | Génération + époque uniquement               |
| `Tier2_Gen`       | < Tier1_Epoch                                   | Génération uniquement                        |
| `Tier3_Unchecked` | 0 ns                                            | Aucune vérification à l'exécution (`unsafe` requis) |

Le compilateur sélectionne le niveau minimal dont il peut prouver la correction
pour chaque référence. Voir [rouages internes CBGR](/fr/docs/architecture/cbgr-internals)
pour l'analyse d'échappement qui pilote cette sélection.

### Sémantique de fork (tâches enfants) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // nouvelle génération
        send_boundary:       true,                // marque le franchissement inter-tâches
        send_boundary_count: 0,
    }
}
```

Un enfant hérite de l'allocateur et démarre avec son propre suivi de génération.
Le `fork` positionne son drapeau `send_boundary`.

Chaque allocation `Shared<T>` porte ses propres compteurs fort et faible. Un
nouveau propriétaire démarre avec un compteur fort de un. Cloner le propriétaire
porte ce compteur à deux. Lorsque le propriétaire cloné quitte son bloc, le
compteur revient à un.

## Pilier 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fournir et récupérer une valeur {#providing-and-retrieving-a-value}

Créez un `CapabilityLoan<T>` à partir d'une valeur existante et passez une
référence à ce détenteur à `provide`. Une liaison maintient le détenteur
emprunté. Le détenteur et sa valeur doivent tous deux vivre au-delà de la
dernière utilisation de l'environnement. `get<T>()` renvoie `Maybe<&T>` et
vérifie le type demandé par rapport à celui enregistré par le détenteur. Un
autre enregistrement ayant des champs identiques est un type différent. La
compilation native de cette recherche vérifiée s'arrête actuellement au test de
type à l'exécution. L'interpréteur la prend en charge dans le bytecode compilé à
partir des sources et dans le bytecode enregistré.

### Emplacements numérotés {#numbered-slots}

`set_slot` installe un détenteur typé à un indice explicite. `get_slot<T>`
vérifie les bornes de l'emplacement et le type enregistré. Les entrées
numérotées et les entrées dynamiques disposent de tables séparées. Une
recherche peut renvoyer `Maybe.None` sans accéder à une valeur.

### Duplication des liaisons lors du fork {#forking-bindings}

`fork()` copie les deux tables de liaisons. Le parent et l'enfant peuvent lire la
même valeur fournie. Remplacer une liaison de l'enfant laisse la table du parent
intacte. Le détenteur d'origine doit rester en vie tant que l'une des deux
tables y fait référence.

## Pilier 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolérance aux pannes, intégrée à l'arbre de supervision. Le détail essentiel est
que les cas courants sont stockés **en ligne**, et non sur le tas : le chemin
chaud ne paie aucune allocation.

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

### `InlineCircuitBreaker` — 64 octets {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // nom en ligne jusqu'à 24 caractères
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

Chaque environnement possède huit emplacements compacts de disjoncteur et une
table de débordement. Un emplacement compact peut contenir un nom jusqu'à 24
octets UTF-8, des compteurs d'échecs et d'essais sur 16 bits, ainsi qu'un délai
d'attente sur 32 bits en millisecondes. Les politiques plus larges, les noms plus
longs et les entrées supplémentaires utilisent la table. La recherche d'un nom
non enregistré renvoie `Maybe.None`.

### `InlineRetryPolicy` — 32 octets {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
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

Quatre emplacements contiennent des politiques de réessai en ligne. La table de
débordement optionnelle appartient à l'environnement.

### Règles d'héritage {#inheritance-rules}

Un enfant hérite du superviseur et des paramètres de réessai. Il démarre avec
une table de disjoncteurs et une pile de `defer` vides. Le parent conserve ses
propres tables.

### Gestionnaires différés {#deferred-handlers}

`push_defer` enregistre une `fn()` sur cet environnement. `run_defers()` retire
les gestionnaires dans l'ordre inverse de leur enregistrement et appelle chacun
une fois. Cette pile explicite peut être exercée indépendamment du `defer`
lexical du langage.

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

Un environnement nouvellement créé possède son propre identifiant de tâche. Un
fork enregistre l'identité du parent, hérite des services configurés et démarre
avec son propre stockage local à la tâche. Une racine autonome laisse
l'exécuteur et le pilote d'E/S vides.

## Modèles d'isolation {#isolation-models}

`Shared`, `SendOnly` et `Full` sont des paramètres d'environnement. Définir une
surcharge d'isolation ou de priorité dans un `SupervisorSpawnConfig` décrit un
enfant à portée délimitée. L'API de soumission détachée renvoie actuellement le
futur à l'appelant pour les paramètres que son ordonnanceur ne peut pas
appliquer.

## Profils d'exécution {#runtime-profiles}

`core/runtime/mod.vr` expose **cinq profils d'exécution** sélectionnés via
`@cfg(runtime = "…")`. Chaque profil substitue une implémentation d'exécuteur
différente, mais chaque profil repose sur un θ+ sous-jacent.

| Profil           | Cas d'utilisation                        | Contraintes                                |
|------------------|------------------------------------------|--------------------------------------------|
| `full`           | Serveurs, applications multicœurs        | Exécuteur à vol de travail, fils, tas      |
| `single_thread`  | WASM, navigateur, déploiements monofils  | Exécuteur monofil, tas                     |
| `no_async`       | Outils batch, CLI                        | E/S bloquantes uniquement, pas de futurs   |
| `no_heap`        | Temps réel, systèmes critiques           | Allocation sur pile uniquement, pas de tas |
| `embedded`       | Microcontrôleurs, autonome               | Intrinsèques minimaux, pas de stdlib hors core |

Un programme exigeant davantage que ce que prend en charge le profil sélectionné
produit une **erreur de compilation**, et non une défaillance à l'exécution.
`verum build` refuse d'éditer les liens avec `runtime = "no_heap"` si une
dépendance transitive utilise `Heap<T>`.

## Portée et cycle de vie des tâches {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` indique si le fil appelant est entré dans une
portée d'environnement explicite. `run` et `run_operation` détiennent un jeton
de cadre jusqu'à la fin de la fonction de rappel synchrone. Les portées
imbriquées entrent dans leurs propres cadres. Au retour ou lors d'un déroulement
de pile, l'interpréteur restaure les emplacements de contexte locaux au fil
précédents. Un déroulement natif peut encore échouer avant d'atteindre la
fonction de rappel.

`SupervisorSpawnConfig.apply_to_env(parent.fork())` applique les liaisons typées
et les paramètres d'environnement pris en charge à un enfant à portée délimitée.
L'environnement renvoyé conserve ses emprunts de fournisseurs et reste dans leur
portée. La soumission détachée utilise le `AsyncRuntime` actif et un `JoinHandle`
typé. Une soumission rejetée renvoie son futur d'origine via
`ConfiguredSpawnError`. Voir la
[référence d'exécution de la bibliothèque standard](/fr/docs/stdlib/runtime#execution-environment-runtime-env).

L'injection de dépendances au niveau du langage et l'interrogation asynchrone
disposent de leurs propres API. Une application peut utiliser des liaisons de
capacités explicites indépendamment de `provide` et `using`.

## Bytecode et frontière OS {#zero-ffi-execution-path}

Le runtime modélise les opérations OS via des **intrinsèques / codes opération VBC**.
Le tableau décrit la frontière du bytecode ; il n'établit pas comment un
gestionnaire d'interpréteur ou un abaissement natif atteint le système
d'exploitation :

| Sous-système | Intrinsèque                | Code op. VBC |
|-----------|----------------------------|-----------:|
| Mémoire   | `sys.mmap`, `sys.munmap`   | `0xF1`     |
| Synchro   | `sys.futex`, `sys.atomic_*`| `0xF2`     |
| E/S       | `sys.io_uring_enter`, `sys.kqueue`, IOCP | `0xF4` |
| Temps     | `sys.clock_gettime`        | `0xF5`     |

Le bytecode et les capacités déclarées d'un cog peuvent être validés hors ligne.
Cette validation ne prouve pas les dépendances de l'interpréteur ou de
l'exécutable généré. Les gestionnaires de l'interpréteur hôte peuvent utiliser
la libc ; le code AOT généré doit satisfaire la frontière stricte de la cible.
Les deux doivent implémenter la même sémantique d'opération déclarée. Voir les
[vérifications distinctes d'artefacts hôte et AOT](/fr/docs/architecture/no-libc-architecture).

## Voir aussi {#see-also}

- **[Niveaux d'exécution](/fr/docs/architecture/runtime-tiers)** — le choix
  interpréteur/AOT et l'interaction de θ+ avec chacun d'eux.
- **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)** —
  l'ordonnancement et la jointure au niveau du langage.
- **[Rouages internes CBGR](/fr/docs/architecture/cbgr-internals)** —
  sémantique de `MemoryContext`.
- **[Système de contextes](/fr/docs/language/context-system)** —
  sémantique de `CapabilityContext`.
- **[Gestion des erreurs](/fr/docs/language/error-handling)** —
  sémantique de `RecoveryContext` et arbre de supervision.
- **[stdlib → runtime](/fr/docs/stdlib/runtime)** — les API exposées à
  l'utilisateur (`Runtime`, `Supervisor`, `block_on`).
