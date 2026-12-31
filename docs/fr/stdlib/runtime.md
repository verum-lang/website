---
sidebar_position: 3
title: runtime
description: "core.runtime — le runtime Verum (ExecutionEnv, exécuteur, supervision, pool de threads, récupération, temporisateurs, TLS) documenté d’après l’implémentation dans core/runtime."
status: partial
status_detail: "L’accès au superviseur sous l’interpréteur fonctionne ; l’utilisation en mode natif de résultats empruntés via des accesseurs à initialisation paresseuse peut échouer. La durée de vie des gardes de mutex et la libération générale des ressources en mode natif restent incomplètes. Consultez les limitations de l’API et des sous-modules ci-dessous."
status_defects:
  - area: "threads natifs dans l’interpréteur"
    summary: "La création, la jonction et le détachement pthread sont explicitement refusés. L’interpréteur ne fournit pas d’exécution concurrente isolée pour les rappels de threads natifs."
  - area: "pool de threads"
    summary: "La soumission de tâches et la jonction de résultats entiers via PoolTaskHandle.join fonctionnent sous l’interpréteur ; les valeurs de retour génériques typées passent toujours les résultats par un canal."
  - area: "pont de contextes"
    summary: "Les emplacements de contexte se lisent et s’écrivent correctement depuis une tâche. L’écriture parallèle du même emplacement par deux tâches n’est pas cohérente ; confinez un contexte à la tâche qui l’a fourni."
  - area: "allocation sur la pile"
    summary: "Les allocateurs sont autonomes et disponibles, mais une méthode sur un bloc implement paramétré par un générique constant ne se résout pas, ce qui recouvre la majeure partie de l’interface ergonomique. Appelez directement les fonctions libres."
  - area: "texte"
    summary: "Une paire de catégorie de casse Unicode est mal classifiée. Tout le reste de la surface texte du runtime est correct."
  - area: "opérations asynchrones"
    summary: "La mesure du temps écoulé à travers un sleep n’est pas fiable sous l’interpréteur. Lisez directement l’horloge de part et d’autre à la place."
locale: "fr"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/fr/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Légende des statuts.** Voir le [système de badges de statut de la stdlib](/fr/docs/stdlib/overview#stdlib-status-badge-system).

Le module runtime est l’unique point de rencontre entre le langage et le
système d’exploitation. Tout ce qui repose sur un appel `sys.*` —
ordonnancement, futures, threads, temporisateurs, arènes mémoire, TLS, boucles
de nouvelle tentative — réside ici. `core/runtime/` définit cinq profils de
runtime (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), aux côtés
du profil minimal `none` (`core/sys/no_runtime.vr`) dans la taxonomie à six
profils ; chaque profil substitue une implémentation compatible des interfaces
ci-dessous. Voir
[niveaux du runtime → profils](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
pour savoir quand choisir chaque profil.

Tout ce qui est documenté ici correspond aux sources `.vr` dans
`core/runtime/`. Les éléments marqués *(protocole)* sont des interfaces typées
implémentées par plusieurs profils ; les éléments marqués *(enregistrement)*
sont des types concrets.

## Choisir une surface du runtime {#choosing-a-runtime-surface}

| Objectif | Sous-module | Types clés et points d’entrée |
|---|---|---|
| Transporter les piliers mémoire, capacité, récupération et concurrence par tâche | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Sélectionner un profil de runtime cible (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Superviser des tâches enfants redémarrables et des arbres de supervision | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Réessayer les défaillances transitoires ou interrompre les erreurs en cascade | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Décharger le travail bloquant vers des threads de travailleurs bornés | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Lancer ou inspecter directement des threads OS | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Arènes d’allocation à tampon fixe / sans tas | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Démarrage rapide {#quick-start}

Inspectez les contrats de niveau d’exécution CBGR et l’identité de la tâche racine via `core.runtime.env` :

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Vue d’ensemble du statut des sous-modules {#submodule-status-overview}

Le tableau ci-dessous résume l’état de conformité par sous-module dans
`core-tests/runtime/` (Anneau 3, `runtime.thread` et `runtime.pool` fournissant les primitives de threads OS et de pools de travailleurs sous-jacentes à `core.async`) :

| Module | Statut | Suite de conformité et notes |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — réexportation canonique de la surface d’exécution CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — réexportation légère de `spin_loop_hint` (depuis `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — réexportation canonique légère des intrinsèques d’appels système bruts |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — réexportation légère de `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — réexportations d’emplacements locaux au thread |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrinsèques d’analyse de texte, de formatage, d’encodage UTF-8 et de classification des caractères |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — le temps écoulé mesuré à travers un sleep n’est pas fiable sous l’interpréteur |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — les tests actifs en interpréteur et en natif passent ; les écritures parallèles vers un même emplacement de contexte restent suivies |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit et join s’exécutent ; `ThreadPool` accepte des rappels `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — restreint à `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` ; les threads macOS natifs prennent en charge spawn/join/detach tandis que l’interpréteur refuse la création de threads natifs |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — configuration des profils (`RuntimeConfig`, `IoOp`) ; deux chemins d’affichage incomplets |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — les allocateurs pile, arène et pool fonctionnent en VBC compilé depuis la source et sauvegardé ; la recherche dans l’archive pour les méthodes à génériques constants présente une limitation distincte |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — politiques de nouvelle tentative et disjoncteurs ; un `Drop` étranger sur une garde de portée n’est pas exécuté |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — les tâches détachées configurées nécessitent la prise en charge de leurs options par l’ordonnanceur |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — les files génériques utilisent un mutex par anneau ; la concurrence en mode natif nécessite une validation séparée |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — l’accès au superviseur racine sous l’interpréteur passe ; l’accès emprunté au superviseur racine en mode natif peut échouer |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — les portées synchrones restaurent l’état local au thread dans l’interpréteur ; l’entrée de rappel en mode natif présente une limitation de propriété |

La couverture par backend doit être validée séparément. La réussite des
vérifications sous l’interpréteur n’établit pas l’exactitude des références
renvoyées ni de la durée de vie des ressources en mode natif.

**Limitations connues :** l’accès répété au superviseur racine fonctionne sous
l’interpréteur. En exécution native, l’initialisation paresseuse produit une
fois la valeur attendue, mais l’utilisation du résultat emprunté à travers la
chaîne d’accesseurs employée par `root_supervisor()` peut échouer. La réussite
de l’initialisation seule n’établit pas un accès sûr à la référence renvoyée.

La durée de vie des gardes de mutex reste également incomplète : une
vérification sous l’interpréteur peut signaler le mutex déverrouillé alors que
la garde est encore dans la portée. La destruction générale des ressources
détenues en mode natif et le nettoyage des gardes de verrou restent
incomplets. Voir [limitations des mutex](./sync.md#mutex) et
[durée de vie des ressources](/fr/docs/language/references#resource-lifetime).

## Carte des modules {#module-map}

| Sous-module          | Contenu                                                           |
|----------------------|-------------------------------------------------------------------|
| `runtime.env`        | **`ExecutionEnv` (θ+)** — mémoire / capacités / récupération / concurrence. |
| `runtime.config`     | Protocole `RuntimeConfig` et implémentations spécifiques aux profils. |
| `runtime.executor`   | Protocole `RuntimeExecutor` et `NoopExecutor`.                    |
| `runtime.supervisor` | Arbre de supervision — `Supervisor`, `SupervisorHandle`, `ChildSpec`, stratégies de redémarrage. |
| `runtime.recovery`   | Politiques de nouvelle tentative, disjoncteurs, temporisation et gigue. |
| `runtime.pool`       | Tâches bloquantes, files de travailleurs bornées et handles de résultat (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`     | Threads OS (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`       | Réexporte `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`        | Primitive de stockage local au thread.                            |
| `runtime.stack_alloc`| Allocateurs à tampon fixe `StackAllocator`, `ArenaAllocator` et `PoolAllocator`. |
| `runtime.task_queue` | Files à vol de travail et bornées (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall`    | Importations des intrinsèques `sys.*` de la plateforme.           |
| `runtime.sync`       | Réexportation légère de `spin_loop_hint` uniquement (depuis `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`       | Interface de liaison CBGR-runtime : suivi de génération / époque. |
| `runtime.ctx_bridge` | Pont entre l’accès aux contextes par emplacement et la clause `using [...]` du langage. |
| `runtime.text`       | Réexporte les intrinsèques texte du runtime.                      |
| `runtime.async_ops`  | Implémentation de `await` / `select` au niveau des opcodes.       |
| `runtime.spawn`      | Options d’environnement scopé et soumission typée à l’exécuteur asynchrone actif. |

## Environnement d’exécution — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` crée une racine autonome sans allocateur, exécuteur ni
pilote d’E/S attachés ; `root.fork()` crée un enfant doté d’un identifiant,
d’un suivi de générations, d’une table de disjoncteurs et d’une pile `defer`
neufs tout en héritant des liaisons de capacités, des politiques de nouvelle
tentative et des services runtime configurés. Ses quatre piliers sont
`MemoryContext` (portant `ExecutionTier`), `CapabilityContext`,
`RecoveryContext` et `ConcurrencyContext`
(portant `EnvIsolationLevel` et `RuntimeRestartPolicy`). `ExecutionEnv` expose `id()`,
`parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` et `cleanup()` (appelé automatiquement
par `Drop`).

Pour scoper un environnement à une opération synchrone, appelez
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
ou implémentez le protocole `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
et passez la valeur à `run_operation`. L’entrée dans une portée empile une trame
de contexte locale au thread et enregistre son jeton dans `RUNTIME_SCOPE_SLOT`
(emplacement `12_u8`), de sorte que `core.runtime.is_initialized()` indique si
le thread appelant se trouve dans une portée runtime active ; l’environnement
lui-même est passé explicitement comme `&mut ExecutionEnv` au rappel plutôt que
récupéré via un accesseur global ambiant. Les appels
imbriqués empilent des trames indépendantes et reçoivent des environnements
distincts ; la destruction de la garde affine interne `RuntimeFrame` dépile la
trame aussi bien lors d’un retour normal que lors d’un déroulement dans
l’interpréteur. Les échecs d’initialisation et de trame de contexte renvoient
`RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
L’entrée d’un rappel en mode natif peut échouer lors d’une copie de valeur
détenue.

Un `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) détient un emprunt typé
que `CapabilityBinding.from(&loan)` enregistre dans les tables `slots`
numérotées ou `dynamic_ctx` dynamiques de `CapabilityContext`. Maintenez à la
fois la valeur et le détenteur du prêt en vie pour chaque environnement qui les
emprunte. Cet exemple remplace un quota dans un enfant et relit les deux
quotas. La recherche vérifiée s’exécute dans l’interpréteur ; la compilation
native s’arrête au test de type dynamique.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` stocke en ligne l’état local de tolérance aux pannes de la
tâche afin d’éviter toute allocation sur le tas dans le chemin critique :

- **Disjoncteurs (`EnvCircuitBreakers`) :** huit emplacements en ligne de 64
  octets `EnvInlineCircuitBreaker` stockent les services dont le nom tient sur
  24 octets UTF-8 et dont les bornes satisfont `failures_to_open <= 65535`,
  `trial_limit <= 65535` et `cooldown_ms <= 4294967295`. Les politiques plus
  larges, les noms plus longs et les entrées au-delà de huit basculent vers une
  table sur le tas (`overflow: Maybe<Map<Text, CircuitBreaker>>`) ; réenregistrer
  un service en ligne avec des paramètres hors bornes compactes retire son
  emplacement en ligne et le migre dans `overflow`. Enregistrez et interrogez
  les services via `register_circuit_breaker(name, config)` et
  `get_circuit_breaker(&name)`.
- **Politiques de nouvelle tentative et `defer` :** quatre emplacements en ligne
  de 32 octets `EnvInlineRetryPolicy` avec `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`
  optionnel, plus une pile LIFO `defer_stack` pilotée par `push_defer` /
  `run_defers` (exécutée automatiquement par `ExecutionEnv.cleanup` dans `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (également constructible via
`SpawnConfigBuilder` avec un `PriorityLevel` de tâche) fournit le même type de liaison
à `apply_to_env(parent.fork())`. `spawn_with` détaché accepte une future
`Send` avec une sortie `Send` et renvoie un `Result`. Sa valeur en cas de
succès est le handle de jonction typé de l’exécuteur actif. Chaque erreur
détient la future d’entrée. `NoActiveExecutor` signale l’absence d’exécuteur,
`ScopedEnvironment` un environnement emprunté explicitement actif, et
`UnsupportedConfiguration` une surcharge que l’exécuteur ne peut pas conserver
d’un `poll` à l’autre. Voir [champs d’environnement et sémantique de fork](/fr/docs/architecture/execution-environment).

## Configuration du runtime {#runtime-configuration}

`with_runtime<R, F>(operation)` initialise le profil `R: RuntimeConfig`, ouvre
une trame `RUNTIME_SCOPE_SLOT`, construit un `ExecutionEnv` configuré avec des
emprunts sur l’allocateur du profil (ainsi que l’exécuteur et le pilote d’E/S
lorsque les fonctionnalités `async` / `io` sont actives) et prête
`(&R, &mut ExecutionEnv)` au rappel synchrone. Une garde affine interne
`RuntimeOwner<R>` garantit que `profile.shutdown()` s’exécute une fois après la
fin du rappel et de son environnement, en retour normal comme lors d’un
déroulement dans l’interpréteur. `run` et `run_operation` créent une portée sans
initialiser de profil personnalisé.

Les profils hôtes (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) adossent
leur `RuntimeAllocator` à `TieredAllocator` ou `SimpleAllocator` (associé au
suivi de baux `ProfileTls` par thread sous macOS) ; `EmbeddedRuntime` utilise un
`StackAllocator<4096>` en ligne avec `NoopExecutor` et `NoopDriver`.

`core.runtime.config.RuntimeConfig` associe chaque profil à un allocateur, un
exécuteur et un pilote d’E/S. Tout exécuteur possède un cycle de vie. Le code
générique sur `RuntimeExecutor` peut inspecter son nombre de tâches et
l’arrêter. Par exemple, le profil synchrone ne comporte aucun travail
asynchrone planifié.

Un profil prête ses propres services via `allocator_ref()`,
`executor_handle()` et `io_driver_ref()`. Importez (`mount`) `RuntimeConfig`
pour les appeler. Ces méthodes font partie du protocole dans chaque profil,
même lorsque l’application n’active aucune fonctionnalité de paquet. Les
profils personnalisés implémentent les trois accesseurs. Les profils
synchrones peuvent renvoyer `NoopExecutor` et les profils embarqués peuvent
renvoyer `NoopDriver`. Le service concret détermine quelles opérations
fonctionnent.

Pour préparer une requête, importez `IoOp` depuis `core.runtime.config` (les
pilotes implémentent `RuntimeIoDriver`, produisent `IoCompletion` et signalent
les échecs via `RuntimeIoError`).
Chaque variante expose les champs nécessaires à sa construction. `Read` et
`Write` prennent un descripteur, un tampon emprunté et un décalage. `Connect`
prend un descripteur et une adresse de socket empruntée. `Accept` et `Close`
prennent un descripteur. Construire une requête n’effectue aucune E/S.

Le pilote du profil complet exécute l’opération pendant `submit` et peut
bloquer l’appelant. Une soumission réussie renvoie un `IoHandle` opaque.
Passez-le à `wait` sur le même pilote pour consommer le résultat une seule
fois. Une opération peut échouer même lorsque la soumission a réussi.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Choisir un profil de runtime {#choosing-a-runtime-profile}

La configuration par défaut pour macOS et Linux sur x86-64 ou ARM64, ainsi que
Windows sur x86-64, active `runtime = "full"`. Un réglage explicite du
runtime remplace ce défaut. Le profil utilisé pour préparer une bibliothèque
détermine quelles déclarations son archive contient. Une archive réduite ne
peut pas fournir `FullRuntime` à une application qui le demande.

Les profils `full` et `single_thread` exposent `core.runtime.task_queue`. Un
propriétaire de `WorkDeque` dépile la tâche la plus récente. Un voleur
(`stealer`) prend la plus ancienne. Un anneau occupé renvoie
`StealResult.Retry` à `steal()`. Les opérations qui attendent le mutex de
l’anneau incluent `push`, `pop`, `try_pop` et `steal_retry`. L’exécuteur
utilise une file distincte pour les tâches planifiées.

Le pilote d’E/S de la plateforme dans `full`, `single_thread` et `no_async`
exécute l’opération pendant `submit`. La soumission peut bloquer. Le pilote
met le résultat en file et libère le tampon emprunté de l’appelant avant de
rendre la main. Les lectures et écritures peuvent se terminer partiellement,
avec au plus 4096 octets par soumission. Consommez chaque résultat une seule
fois avec `wait(handle)` ou `poll`. Un handle manquant donne `WouldBlock` tant
que le pilote est ouvert.

`FullRuntime` et `SingleThreadRuntime` utilisent `ProfileExecutor`. Son
contrat `AsyncExecutor` ajoute deux opérations. `block_on(future)` renvoie le
type associé `Output` de la future concrète. `spawn(future)` renvoie un
`JoinHandle<F.Output>` et exige que la future comme sa sortie satisfassent
`Send`. Le code qui nécessite l’une ou l’autre opération peut déclarer une
contrainte `AsyncExecutor`.

## Configuration des travailleurs asynchrones {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` surcharge le nombre de travailleurs
du profil. Zéro maintient l’interrogation (`polling`) sur le thread appelant.
Une valeur positive demande ce nombre de travailleurs. Une valeur négative
renvoie une erreur.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Passez la configuration validée à `AsyncRuntime.with_config`. Le profil
complet demande le nombre de processeurs logiques de l’hôte. Le profil
monothread fixe ce nombre à zéro et désactive le vol de travail.

## Métriques du runtime et benchmarking — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` définit également la façade légère de métriques `Runtime` ainsi
que le harnais de benchmarking intégré utilisé par les fonctions `@bench` :

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Les méthodes de la façade `Runtime` sont des accesseurs de remplacement qui
renvoient `0` (`current_epoch`, `memory_usage`, `allocation_count`) ou restent
sans effet (`advance_epoch`, `validate_all`).

Pour les mesures itératives, `core.runtime` fournit `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), l’utilitaire
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) ainsi que le contexte `Benchmark`
(`new`, `run`, `report`).

`core.runtime` réexporte également des intrinsèques runtime de bas niveau depuis
`core.intrinsics` pour le câblage de l’exécuteur et du superviseur :
`global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` et `supervisor_set_parent`.

## Supervision — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervision de style Erlang/OTP sur des tâches asynchrones. Un superviseur
détient un ensemble d’enfants ; chaque enfant possède un `ChildSpec` qui
déclare comment le superviseur réagit lorsque l’enfant échoue.

### Types clés {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // redémarre uniquement l’enfant défaillant
    | OneForAll          // redémarre tous les enfants à la moindre défaillance
    | RestForOne;        // redémarre l’enfant défaillant et ses successeurs

// PAS `RestartStrategy` — ce nom appartient à un autre type dans
// `runtime.env`. Celui du superviseur est préfixé.
public type SupervisorRestartStrategy is
    | Permanent          // toujours redémarrer
    | Transient          // redémarrer uniquement sur sortie anormale
    | Temporary;         // ne jamais redémarrer

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // redémarrage déclenché par l’opérateur
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Un outil de suivi, pas une paire de réglages : les compteurs sont atomiques et
// vivent dans le type, afin qu’un superviseur lise la fenêtre sans verrou.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Pas de fabrique `start`, pas de liste `modules`, pas de `ty`, pas de `significant` —
// un enfant est nommé et planifié, et le travail est confié à
// `SupervisorHandle.supervise` plutôt que stocké dans la spécification.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // plus élevé démarre plus tôt, s’arrête plus tard
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // annuler, attendre, puis forcer
    | Brutal   { public timeout_ms: UInt32 }   // forcer après un délai minimal
    | Infinite;                                // attendre indéfiniment
```

`ChildSpec.new(name)` produit `Transient` / 5000 ms / 10 redémarrages par
60 s / priorité 100 ; `ChildSpec.permanent(name)` ne diffère que par la
stratégie de redémarrage. `ShutdownStrategy.graceful()` vaut 5000 ms et
`ShutdownStrategy.brutal()` vaut 100 ms.

`ChildSpec` et `SupervisorRestartStrategy` implémentent `Clone`. Cloner une
spécification d’enfant préserve son nom, sa politique de redémarrage, ses
limites, son délai d’expiration et sa priorité. Une configuration peut
également contenir et cloner une spécification d’enfant optionnelle.

### Création d’un superviseur {#creating-a-supervisor}

```verum
// La fenêtre vit ici sous forme de deux nombres simples ; `RestartIntensity`
// est le suiveur d’exécution que le superviseur construit à partir d’eux.
// Il n’y a pas de `AutoShutdownStrategy`, et le nom est un `Text`, pas un `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // et les deux autres
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Passez une fabrique à `supervise` afin que chaque redémarrage crée une future
fraîche. Utilisez `status()` pour inspecter le nombre d’enfants enregistrés et
en cours d’exécution. Pendant `shutdown()`, le superviseur ferme
l’enregistrement et arrête ses enfants par ordre de priorité.

`set_parent(&parent)` conserve un lien faible. Conservez un handle vers le
parent aussi longtemps qu’il doit recevoir des escalades. Tenter de lier un
superviseur à lui-même ou à l’un de ses descendants renvoie
`SupervisorError.InvalidSpec` et préserve son parent existant.

### Raccourcis intégrés {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Escalade {#escalation}

Lorsqu’un superviseur dépasse `RestartIntensity`, il escalade vers son
superviseur parent selon `EscalationPolicy` :

```verum
public type EscalationPolicy is
    | RestartSubtree         // redémarrer tous les enfants de ce superviseur
    | EscalateToParent       // la branche @default
    | Terminate              // arrêter tout l’arbre
    | LogAndIgnore;          // pour les enfants non critiques

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` suit les liens parents actifs jusqu’à atteindre un
superviseur doté d’une autre politique. Si le dernier superviseur de la chaîne
utilise lui aussi `EscalateToParent`, il journalise la défaillance et arrête
ses enfants. Le message d’escalade inclut la défaillance d’origine et les
identifiants des superviseurs qui l’ont relayée.

## Récupération — `runtime.recovery` {#recovery-runtime-recovery}

Boucles de nouvelle tentative, disjoncteurs, temporisation et gigue.
Disponible sur tous les profils (y compris `no_async` — la forme synchrone
utilise les mêmes types).

### Nouvelle tentative {#retry}

Chaque nom de ce module porte un préfixe `Recovery` — `BackoffStrategy` et
`RetryPolicy` sans préfixe ne sont pas déclarés. Les délais sont exprimés en
millisecondes, pas en `Duration`, et il n’existe pas de branche Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // nouvelle tentative immédiate

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // multiplicateur 2
}

// Un type somme, pas un type fonction.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // expirations de délai, réinitialisation de connexion
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // pourcentage 0-100 du délai
    | Fixed(UInt64)                    // plus ou moins ce nombre de ms
    | Full;                            // 0 .. délai

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// La configuration et la politique sont deux types distincts : la politique porte
// l’état d’exécution.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // tentatives enregistrées ; démarre à zéro
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

La politique de nouvelle tentative prend possession du message passé à
`record_retry(message)`. Le dernier message est disponible dans `last_error`.
L’appel à `reset()` l’efface et remet `current_attempt` à zéro. Le compteur
cumulé `total_retries` est conservé.

### Disjoncteur {#circuit-breaker}

```verum
// Trois variantes nues — l’échéance et le nombre d’essais constituent un état
// sur le disjoncteur, pas une charge utile sur l’état.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // en rejet
    | HalfOpen;              // test de rétablissement

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen après ce délai
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* état atomique */ };
public type CircuitBreakerStats is { /* compteurs */ };
public type CircuitBreakerError<E> is
    | Open                     // le disjoncteur a rejeté l’appel ; pas d’erreur interne
    | Failed(E);               // l’appel s’est exécuté et a échoué, transportant E
```

`execute_with_retry` prend une politique mutable et une fonction sans
argument. Chaque tentative appelle cette fonction pour créer une future
fraîche avec `Output = Result<T, E>`. `execute_with_circuit_breaker` prend un
disjoncteur partagé et le même type de fonction. Un disjoncteur ouvert renvoie
`CircuitBreakerError.Open` avant d’invoquer la fonction. Un appel échoué
renvoie `CircuitBreakerError.Failed(error)`, même lorsque le prédicat configuré
exclut cette erreur du compteur de défaillances.

Les deux assistants peuvent renvoyer une référence que la fabrique détient
déjà. Le référent doit survivre au résultat renvoyé. Une future peut se
suspendre puis renvoyer cette référence. Renvoyer une référence vers un champ
détenu par la future temporaire laisserait à l’appelant une référence
pendante, c’est pourquoi le compilateur rejette cette implémentation.

### Les variantes en ligne {#the-inline-variants}

`InlineCircuitBreaker` et `InlineRetryPolicy` sont stockés par valeur afin
d’éviter une allocation sur le tas dans le chemin critique ;
`RecoveryCircuitBreaker` et `RecoveryRetryPolicy` ci-dessus sont destinés à un
état de longue durée partagé entre tâches. `RuntimeRecoveryStrategy` choisit
entre les deux.

## Threads — `runtime.thread` {#threads-runtime-thread}

Threads au niveau du système d’exploitation. Disponibles uniquement sur les
profils disposant du multithreading (`full`, `no_async`). Suspendus sur
`single_thread`, `no_heap`, `embedded`. Le module déclare
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
comme frontière de plateformes prises en charge ; FreeBSD est exclu à la
frontière du module plutôt que de retomber sur une implémentation hôte.

Sur macOS, `ThreadId.current()` et `Thread.current_id()` renvoient
l’identifiant noyau Darwin du thread appelant. L’appel à `yield` préserve cette
identité. `Thread.available_parallelism()` signale le nombre de processeurs
disponibles pour le processus. `Thread.sleep_ms(n)` et `Thread.sleep(duration)`
suspendent le thread appelant. Une durée nulle ou négative rend la main
immédiatement. L’ordonnancement peut faire qu’une attente positive dure plus
longtemps que demandé.

En mode natif sur macOS, `Thread.builder().name("sum").spawn(calculate)`
démarre un thread joignable. Si `calculate` renvoie `19 * 4 - 3`, la jonction
du handle renvoie `Result.Ok(73)`. Le rappel doit être synchrone et ne
capturer aucune valeur. Une fermeture capturant une variable locale ou une
taille de pile rejetée produit `ThreadError.SpawnFailed` avant l’exécution du
rappel. Utilisez `ThreadBuilder.spawn` pour gérer l’échec au démarrage. La
méthode utilitaire `Thread.spawn` panique en cas d’échec. Le constructeur haut
niveau renvoie `SpawnFailed` sur Linux et Windows en mode natif.

Un handle peut être joint une seule fois. Son identifiant devient disponible
lorsque le travailleur démarre. La jonction attend le travailleur et transfère
son résultat à l’appelant. Une panique dans le rappel produit
`ThreadError.Panicked`. Une jonction native échouée produit
`ThreadError.JoinFailed`. Laisser tomber (`drop`) un handle non joint détache
le travailleur. Son résultat est libéré une fois le travailleur terminé.

L’interpréteur signale une opération non prise en charge pour
`pthread_create`, `pthread_join` et `pthread_detach`, y compris pour les
déclarations portant un nom de liaison externe explicite. Il rejette également
les appels système bruts Linux `clone` et `clone3`.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* champs privés */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` enregistre jusqu’à 64 cadres actifs sur le thread
appelant, en commençant par l’appel le plus interne. L’interpréteur fournit
les noms de fonctions et les emplacements sources disponibles. Ses cadres ont
un pointeur d’instruction nul. Les cadres macOS natifs contiennent les adresses
de retour. Leurs champs de symbole et de source sont vides. Les autres cibles
natives peuvent renvoyer une trace vide.

Utilisez `trace.len()` ou `trace.is_empty()` avant d’indexer
`trace.frames()`. Par exemple, `trace.frames()[0].ip` lit l’adresse de retour
la plus interne sur macOS natif. `StackTrace.empty()` construit une trace vide
à tous les niveaux.

## Pools de travailleurs bloquants {#blocking-worker-pools}

Utilisez `ThreadPool` pour du travail bloquant prenant un argument entier.
Utilisez une fonction libre ou une fermeture sans valeurs capturées. La
soumission vérifie l’appelable même lorsqu’il arrive par l’intermédiaire d’une
autre fonction. Un rappel qui capture une valeur ou une référence est refusé
avant que la tâche n’entre dans la file.

Un pool local réutilise ses travailleurs. Le pool global au processus démarre
lors de sa première soumission. `pool.submit(func, arg)` est une méthode d’instance
tandis que `ThreadPool.global_submit(func, arg)` est une méthode **statique** sur
`ThreadPool` ; toutes deux acceptent `fn(Int) -> Int` et renvoient un
`PoolTaskHandle`, afin que les tâches puissent être collectées dans n’importe quel ordre.

| Méthode | Genre | Signature |
|---|---|---|
| `ThreadPool.new` | Statique | `fn new(num_workers: Int) -> ThreadPool` (vaut `4` par défaut lorsque `<= 0`) |
| `ThreadPool.submit` | Instance | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statique | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instance | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statique | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instance | `fn join(&mut self) -> Int` (idempotente ; les appels suivants renvoient `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

L’interpréteur exécute les tâches soumises avec `submit` et `global_submit`
sur le thread appelant. Sur Darwin, les travailleurs natifs exécutent le
rappel sur des threads du système d’exploitation. Les autres cibles natives ne
fournissent pas ce pool. Un nombre de travailleurs positif sélectionne
la taille d’un pool local. Passer zéro ou un nombre négatif sélectionne quatre
travailleurs.

Pour une tâche qui publie elle-même son achèvement, utilisez
`pool.dispatch(callback, arg)` ou `ThreadPool.global_dispatch(callback, arg)`.
Les deux prennent un `fn(Int)` et renvoient `Unit`. Les rappels publics du
pool doivent s’achever sans se suspendre. Sur Darwin, `dispatch` rend la main
lorsque la file accepte la tâche. Une file pleine attend qu’une place se
libère. L’interpréteur exécute un rappel local pendant la soumission et met en
file les rappels globaux imbriqués pour le tour suivant de l’ordonnanceur.
La fermeture d’un pool local draine ses tâches acceptées.

Les travailleurs asynchrones de base de données et les observateurs du système
de fichiers entrent par une opération distincte de l’ordonnanceur.
L’interpréteur met le travailleur en file avant d’exécuter sa première
instruction et préserve ses valeurs locales d’une suspension (`yield`) à
l’autre.

Laisser tomber (`drop`) le pool local joint ses travailleurs. Un handle
d’achèvement peut survivre à ce pool. Son premier `join()` renvoie le résultat
du rappel, et les appels suivants renvoient zéro. Laisser tomber un handle non
collecté attend l’achèvement et rejette le résultat.

## Temps — `runtime.time` {#time-runtime-time}

`runtime.time` est une réexportation légère des déclarations canoniques et
câblées de `core.intrinsics.runtime.time` — une source unique de vérité pour
les deux niveaux, en conservant une unique définition canonique plutôt que de dupliquer les arborescences d’exécution. `Instant`, `Duration`
et les types calendaires résident dans [`core.time`](/fr/docs/stdlib/time),
pas ici.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nanosecondes monotones
    realtime_secs,     // fn() -> Int64  — secondes Unix
    realtime_nanos,    // fn() -> UInt64 — nanosecondes Unix
    num_cpus,          // fn() -> Int    — nombre de CPU logiques
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Les imports côté consommateur préservent la cible qualifiée de chaque
réexportation. `core-tests/runtime/time/` vérifie `monotonic_nanos` et
`num_cpus` à travers cette interface afin qu’ils atteignent leurs
implémentations runtime prévues.

## Stockage local au thread — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` est une réexportation légère de `core.intrinsics.runtime.tls` —
l’API brute d’emplacements au-dessus d’un magasin `user_tls_slots` dédié
(opcodes VBC `TlsGet` `0xE9` / `TlsSet` `0xEA`, sous-opcodes `TlsSlot*`
`0x50–0x54` de `SyncExtended` `0xF3` et `PushContext` / `PopContext`
`0xB3` / `0xB4` ; le système de contextes peuple des emplacements hauts
distincts et ne peut pas entrer en collision).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — paire équilibrée :
    tls_frame_pop,     // fn()                  — dépile le cadre SUPÉRIEUR
    tls_read_ptr, tls_write_ptr,      // <T> accès brut par décalage
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Notez la discipline des cadres : `tls_frame_pop()` ne prend AUCUN argument —
c’est un dépilement de pile équilibrée, et non une restauration adressée par
jeton.

## Allocateurs de pile / d’arène / de pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Allocateurs à latence déterministe sur des tampons fixes `[Byte; SIZE]`.
L’usage PRINCIPAL concerne les profils `no_heap` / `embedded` (l’allocateur
d’`EmbeddedRuntime`). Le module n’est pas conditionné par `cfg` ; ses
implémentations autonomes sont également disponibles sur le runtime complet
(arènes de requête, pools de connexions). La surface réelle de l’API :

```verum
public type StackAllocator<const SIZE: Int> is { /* tampon + sommet de pile + marque haute */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* par blocs */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* liste libre */ };
// Préréglages : TinyStackAllocator (1 Kio) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // LIFO uniquement
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // conserve la marque haute de durée de vie
    public fn reset_all(&mut self);   // réinitialise aussi la marque haute
}
```

Les trois allocateurs implémentent `core.mem.allocator.Alloc`. Les allocations
sur pile alignent l’adresse renvoyée à l’intérieur du tampon sous-jacent. Une
arène passe à un bloc ultérieur lorsque la taille et l’alignement demandés ne
tiennent pas dans le bloc courant. Un pool suit ses blocs libres séparément de
leur contenu, y compris les blocs plus petits qu’un mot machine. Une requête
surdimensionnée ou un épuisement préserve les allocations actives. La
réallocation préserve le préfixe initialisé qui tient dans la nouvelle taille.

Ce pool dispose de place pour un bloc. La deuxième allocation signale
l’épuisement, et l’octet dans le premier bloc reste lisible jusqu’à sa
libération.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Les types concrets et les appels à travers `Alloc` fonctionnent en VBC compilé
depuis la source et sauvegardé. Le chargement d’une méthode à générique constant
à travers l’archive de la bibliothèque standard présente une limitation
distincte de résolution de méthode.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` et `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` encapsulent un
emprunt mutable d’un `StackAllocator` ou d’un `ArenaAllocator` et restaurent
automatiquement leur point de sauvegarde lors du `Drop`. Les alias de
commodité incluent `SmallArena` (4 KiB × 16), `MediumArena` (16 KiB × 32) et
`ConnectionPool` (`PoolAllocator<1024, 128>`).

L’application des profils à la compilation — telle que le rejet de
`Heap.new(v)` sous `no_heap` — n’est pas implémentée ; voir
[niveaux du runtime → profils](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Pont de contextes — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` relie les instructions `CtxGet`, `CtxProvide`, `CtxEnd` et les trampolines de création de tâches émis par AOT au magasin d’emplacements canonique dans `core.sys.common` (emplacements TLS de la plateforme sous AOT ; `ContextStack` de l’interpréteur au Niveau 0).

| Fonction | Signature | Comportement |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Lit le mot brut de l’emplacement `slot_id`, ou `0` s’il est vide ou hors plage. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Installe `value` dans l’emplacement `slot_id` ; panique si `slot_id` est hors de `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Efface l’emplacement `slot_id` à la sortie de portée ; panique si `slot_id` est hors de `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Compte les emplacements de contexte actuellement peuplés dans `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Copie `count` entrées compactées de 16 octets `(slot_id: Int64, value: Int64)` depuis un tampon de création parent vers les emplacements TLS du thread enfant avec gardes contre pointeur nul, compte négatif et débordement. |

## Files à vol de travail et files bornées — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` fournit des files doubles génériques à vol de travail protégées par mutex ainsi qu’une file FIFO MPMC bornée (distinctes du `ChaseLevDeque` interne de taille fixe de l’exécuteur). Les propriétaires dépilent leur tâche la plus récente (`pop_back`) tandis que les voleurs s’emparent de la tâche la plus ancienne (`pop_front`).

| Type | Méthodes principales | Sémantique |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry` ; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Issue d’une tentative de vol non bloquante (`Retry` lorsque le verrou de la file victime est disputé). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | File double côté propriétaire (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implémente `Send` + `Sync` lorsque `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Descripteur de voleur clonable. `steal()` ignore les anneaux occupés avec `Retry` ; `steal_retry()` et `steal_batch()` attendent le verrou. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Ensemble de files par travailleur avec vol entre pairs en tourniquet avançant `start_index` en cas de succès. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | File FIFO MPMC bornée (capacité arrondie à la puissance de deux supérieure, minimum 2). Une file pleine renvoie `Result.Err(value)` sans détruire l’élément. |

## Concurrence typée — `core.concurrency` {#typed-concurrency-core-concurrency}

Pour les modèles de concurrence typée de plus haut niveau au-delà de `core.async` et `core.sync`, voir **[`core.concurrency`](/fr/docs/stdlib/concurrency)** :

- `core.concurrency.process` — algèbre de processus de Hoare-CSP et du π-calcul où des processus concurrents composent via des canaux typés.
- `core.concurrency.session` — protocoles de canaux à types de session de Honda-Vasconcelos-Kubo (`Send`, `Recv`, `End`) vérifiés à la compilation pour prévenir les incohérences de protocole et les interblocages.

Pour l’exécution de processus enfants du système d’exploitation (`Command`, `Child`, `ExitStatus`, `Stdio`), voir **[`core.io`](/fr/docs/stdlib/io)** (`core.io.process`). Pour le contrôle du terminal et des TTY, voir **[`core.term`](/fr/docs/stdlib/term)**.

## Voir aussi {#see-also}

- **[architecture → environnement d’exécution](/fr/docs/architecture/execution-environment)**
  — la disposition et le cycle de vie complets de θ+.
- **[architecture → niveaux du runtime](/fr/docs/architecture/runtime-tiers)**
  — mode d’exécution, niveaux de sûreté CBGR et les six profils du runtime.
- **[stdlib → asynchrone](/fr/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, canaux, flux.
- **[stdlib → concurrence](/fr/docs/stdlib/concurrency)** — algèbre de processus du π-calcul et protocoles à types de session.
- **[stdlib → io](/fr/docs/stdlib/io)** — fichiers, flux et processus enfants (`core.io.process`).
- **[stdlib → synchronisation](/fr/docs/stdlib/sync)** — mutex, rwlocks,
  atomiques, barrières.
- **[stdlib → term](/fr/docs/stdlib/term)** — mise en forme du terminal, disposition et primitives TTY.
- **[langage → asynchrone et concurrence](/fr/docs/language/async-concurrency)**
  — les constructions du langage exposées aux utilisateurs.
- **[langage → gestion des erreurs](/fr/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
