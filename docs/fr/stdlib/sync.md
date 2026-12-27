---
sidebar_position: 2
title: sync
description: Opérations atomiques, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitives de synchronisation des threads.
status: partial
status_detail: "Les API de synchronisation disposent d'une couverture partielle des backends. La durée de vie du garde de Mutex reste incomplète dans les deux backends d'exécution. OnceLock natif prend en charge la publication et la lecture d'un entier depuis des threads concurrents sur macOS. Les appels d'initialiseurs génériques et certains wrappers qui transmettent un enregistrement emprunté ont une prise en charge native limitée."
status_defects:
  - area: "MutexGuard"
    summary: "L'interpréteur peut signaler un verrou comme libéré alors que son garde est encore dans la portée. Le nettoyage natif en sortie de portée est également incomplet."
  - area: "Condvar"
    summary: "Un worker ThreadBuilder qui appelle lock ou notify_one peut être rejeté lors de la vérification des types. Le nettoyage natif du garde et la prise en charge futex spécifique à la cible limitent les attentes bloquantes."
  - area: "OnceLock"
    summary: "La compilation native peut rejeter les appels passant par un initialiseur générique. Un wrapper qui transmet une référence vers un enregistrement stocké peut échouer lorsque son appelant lit un champ."
locale: "fr"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/fr/docs/stdlib/sync"
---

# `core.sync` — Primitives de synchronisation {#core-sync-synchronisation-primitives}

Opérations atomiques, types de verrouillage, variables de condition, barrières
et protocoles marqueurs `Send`/`Sync`.

### Hiérarchie en anneaux et chemins d’importation {#ring-layering-and-mount-paths}

`core.sync` couvre deux anneaux de la bibliothèque standard parce que les primitives atomiques résident à la frontière matériel/appels système tandis que les conteneurs de verrouillage résident dans la couche de données :

| Couche | Module | Anneau | Réexporté par `core.sync` ? |
|---|---|---|---|
| **Atomiques et verrous bas niveau** | `core.sync.atomic` | **Anneau 1 (`platform`, cohésif)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` sont réexportés ; importez `SpinLock` et `FutexLock` explicitement depuis `core.sync.atomic`. |
| **Primitives de plus haut niveau** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Anneau 2 (`data`)** | Les types principaux sont réexportés par `core.sync` ; importez `OnceLock` explicitement depuis `core.sync.once`, et `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` depuis `core.sync.mutex`. |

| Fichier | Anneau | Contenu |
|---|---|---|
| `atomic.vr` | Anneau 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Anneau 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Anneau 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Anneau 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Anneau 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Anneau 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Anneau 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Anneau 2 | `WaitGroup` |
| `mod.vr` | Anneau 2 | Réexportations de haut niveau + implémentations des protocoles marqueurs `Send`/`Sync` + `prelude` |

Tous les verrous de ce module sont **adossés à futex** : la contention met le thread en attente
(ou la tâche sur les moteurs d'exécution asynchrones) plutôt que d'effectuer une attente active.

## Démarrage rapide {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Choisir une primitive de synchronisation {#choosing-a-primitive}

| Besoin | Primitive | Notes |
|---|---|---|
| Compteur, drapeau ou pointeur unique sans verrou | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Surcoût minimal ; choisissez explicitement `MemoryOrdering`. |
| Exclusion mutuelle sur un état mutable partagé | `Mutex<T>` | Accès exclusif ; empoisonnement consultatif (`mutex.poison()`). |
| État partagé à lectures fréquentes et écritures occasionnelles | `RwLock<T>` | Lecteurs concurrents, écritures exclusives avec priorité aux rédacteurs. |
| Initialisation paresseuse unique | `Once` / `OnceLock<T>` | Exécute un initialiseur une seule fois ; `OnceLock<T>` stocke le résultat. |
| Permis de concurrence bornée | `Semaphore` / `SemaphoreGuard` | Comptage de permis ; `Semaphore.binary()` équivaut à `new(1)`. |
| Attendre qu'un prédicat devienne vrai | `Condvar` + `Mutex<T>` | Revérifiez le prédicat en boucle via `wait_while`. |
| Rendez-vous à N threads / phases à taille fixe | `Barrier` / `Phaser` / `CountDownLatch` | Un seul `is_leader()` par génération de `Barrier`. |
| Attendre la fin d'un groupe dynamique de tâches | `WaitGroup` | `add(n)` avant le lancement, `done()` par travailleur, `wait()` pour joindre. |
| Tâches asynchrones non bloquantes sur un exécuteur | [`core.async`](/fr/docs/stdlib/async) | Préférez les canaux asynchrones, `AsyncSemaphore` et `Nursery` plutôt que de bloquer des threads OS. |

## État des modules {#module-status}

Chaque module `core.sync.*` porte un statut de conformité explicite — selon le même
contrat que [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) et
[`core.time`](./time.md#module-status). La ligne de statut constitue la table de vérité
sur l'API publique du module exercée par `core-tests/sync/<module>/`
pour l'interpréteur (Niveau 0) et l'AOT natif (Niveau 1). Lisez la couverture de chaque ligne
conjointement avec les limitations des backends ci-dessous ; un résultat de l'interpréteur
ne garantit pas la parité native. Les noms de statut suivent la
[convention partagée](./status-convention.md#status-keywords).

| Module | Statut | Suite de conformité |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — disjonction des variantes de `MemoryOrdering`, injectivité du jeton canonique de `name()`, et lois de `Eq` ; allers-retours load/store/fetch_add mono-thread de `AtomicInt`/`AtomicBool`. La contention atomique en conditions réelles est couverte dans la suite de conformité au niveau du langage. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — la construction et les vérifications d'état d'empoisonnement n'établissent pas la durée de vie du garde. Voir les limitations des backends ci-dessous. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — le code source définit la priorité aux rédacteurs, la récupération après empoisonnement et des files d'attente distinctes ; le transfert concurrent des gardes nécessite encore une validation d'exécution de bout en bout. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — cycles séquentiels `try_acquire`/`release`/`try_acquire_many`/`release_many`, mises à jour de capacité et de disponibilité de `add_permits`, `forget_permit`, et équivalence de `binary()` avec `new(1)`. La contention en conditions réelles figure dans les spécifications L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — l'API publique prend en charge les attentes sur prédicat, les délais d'expiration et la récupération du garde. La livraison bloquante présente des limitations dans l'interpréteur et en natif décrites ci-dessous. [Variable de condition](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, accesseurs, `BarrierWaitResult`, `Default`, `Phaser.new`, accesseurs atomiques et chemin rapide à compteur nul de `CountDownLatch.new` réussissent ; les chemins d'attente dépendant de futex sont couverts en L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — adossé à la table de handles de l'interpréteur de Niveau 0 dans `crates/verum_vbc/src/interpreter/waitgroup.rs` ; la couverture concurrente réelle de `wait()`/`done()` est en L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — disjonction des variantes de `OnceState`, jetons canoniques de `name()` (`New` / `InProgress` / `Done` / `Poisoned`), et lois de `Eq`. La couverture multi-thread de `Once.call_once` / `call_once_force` est en L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — résolution des réexportations de haut niveau, équivalence directe des sous-modules et résolution du prélude curé (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Le tableau de statut ci-dessus consigne la conformité d'exécution actuelle indépendamment
de la déclaration source `@arch_module(..., lifecycle: Lifecycle.Definition)` de chaque
fichier. Pour évaluer ce que fournit un backend aujourd'hui, appuyez-vous sur le tableau
ci-dessus et sur les suites de conformité liées.

---

## Opérations atomiques {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias pour les contextes atomiques
```

`MemoryOrdering` implémente `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— utile pour les assertions sur les machines à états :

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Types entiers atomiques {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` et
`AtomicBool` exposent des opérations sur des valeurs scalaires (tous implémentent
`Default` et `Debug` ; `AtomicPtr`, `SpinLock` et `FutexLock` implémentent également
`Default`). `AtomicBool` expose `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` et `get_mut` (aucune méthode
`fetch_*`) ; `AtomicInt` fournit en plus `increment(order)` et
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit à bit (fetch_xor sur AtomicU8 uniquement)
a.fetch_max(value, order) / fetch_min                   // monotone (AtomicInt)
a.get_mut() -> &mut V                                   // accès unique
```

Sur un `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` et
`fetch_or` renvoient la valeur 16 bits précédente. L'addition et la soustraction rebouclent
modulo 65 536. Un `compare_exchange` réussi renvoie la valeur précédente
dans `Ok`. Une comparaison échouée renvoie la valeur observée dans `Err` et laisse
le compteur inchangé. Chaque opération accède au compteur adressé.

Les opérations atomiques de lecture, d'écriture, de comparaison-échange et de
lecture-modification-écriture fonctionnent uniformément à travers les frontières
d'appel aussi bien sur les registres scalaires locaux exposés que sur les champs
d'enregistrements aux niveaux 0 et 1, tout en rejetant proprement avant tout
accès mémoire les supports incompatibles (en-têtes d'objets gérés du tas,
largeurs scalaires incompatibles, adresses retirées de registres exposés,
opérandes non entiers et écritures via des emprunts en lecture seule).

### Barrière mémoire {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // barrière matérielle autonome (mfence/lfence/sfence sur x86_64 ;
                                       // variantes dmb sur aarch64)
compiler_fence(MemoryOrder.SeqCst);    // empêche uniquement le réordonnancement par le compilateur (importé depuis core.intrinsics)
```

`core.sync` réexporte `fence(order: MemoryOrdering)` depuis `core.sync.atomic`, tandis que `compiler_fence(order: MemoryOrder)` n’est pas réexporté par `core.sync` et doit être importé explicitement depuis `core.intrinsics` (ou `core.intrinsics.atomic`).

### Guide des ordres mémoire {#ordering-guide}

| Ordre | Quand l'utiliser |
|---|---|
| `Relaxed` | compteurs, statistiques — aucun ordre inter-threads requis |
| `Acquire` | lecture devant voir les écritures `Release` précédentes (côté lecture du verrou) |
| `Release` | écriture qui publie les écritures précédentes (côté écriture du verrou) |
| `AcqRel`  | lecture-modification-écriture qui acquiert et libère à la fois |
| `SeqCst`  | ordre total sur toutes les opérations `SeqCst` (le plus strict ; à utiliser en cas de doute) |

### Propriété sur le tas et pointeurs atomiques {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` crée un emplacement d'adresse vide. `Heap.new(value)` crée
un propriétaire pour la valeur allouée.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` prend une adresse attendue et une adresse de remplacement,
toutes deux de type `&unsafe T`. Un échange réussi publie l'adresse.
L'appelant doit maintenir l'allocation en vie jusqu'à ce que tous les lecteurs aient terminé,
et récupérer chaque allocation cédée via `Heap.into_raw()` exactement une fois au moyen de
`unsafe { Heap.from_raw(raw) }` avec son type d'élément d'origine.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // consultatif — explicite, non déclenché par panique
m.clear_poison()
m.is_locked() -> Bool                    // au mieux
m.get_mut() -> LockResult<&mut T>        // emprunt unique, sans verrou
m.into_inner() -> LockResult<T>          // consomme
```

`MutexGuard<T>` implémente `Deref<Target=T>` + `DerefMut`. Son contrat
est de maintenir le verrou jusqu'à la destruction du garde et de le libérer lors de celle-ci.

**Limitation connue :** ce contrat de durée de vie n'est pas
encore fiable dans aucun des deux backends. L'interpréteur peut signaler un mutex
déverrouillé alors que son garde est encore dans la portée ; le nettoyage natif du garde peut échouer
à libérer le verrou en sortie de portée. Ne vous fiez pas au motif suivant de sortie de portée
prévu comme à une garantie de synchronisation vérifiée.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // point de libération prévu ; voir la limitation de durée de vie ci-dessus
```

### L'empoisonnement est consultatif en Verum {#poisoning-is-advisory-in-verum}

Contrairement à Rust, Verum n'empoisonne PAS automatiquement lors d'une panique pendant la destruction du garde —
le langage n'expose pas encore de prédicat « actuellement en cours de déroulement de pile ». Les appelants
qui détectent un état incohérent tout en détenant le garde DOIVENT invoquer
`mutex.poison()` explicitement avant de lever une erreur. Voir `core/sync/mutex.vr` et [la suite de régression](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Plusieurs lecteurs peuvent détenir le verrou simultanément. Un rédacteur nécessite un accès exclusif. Dès qu'un lecteur observe un rédacteur en file d'attente, il attend jusqu'à pouvoir acquérir un garde sans retarder ce rédacteur. Le dernier lecteur réveille un rédacteur en attente. Un rédacteur libère le verrou et signale les deux files afin que les lecteurs éligibles puissent poursuivre ensemble. L'ordonnancement détermine la durée d'attente d'un rédacteur individuel.

Une acquisition réussie renvoie un garde. Une acquisition empoisonnée renvoie une erreur contenant le garde. Utilisez `into_inner()` sur l'erreur d'empoisonnement pour inspecter ou réparer la valeur protégée. `try_read()` et `try_write()` renvoient `WouldBlock` en cas de contention. [Implémentation de RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — initialisation unique {#once-one-time-initialisation}

`Once.call_once(f)` exécute un initialiseur synchrone. Un appelant qui arrive pendant l'initialisation attend qu'elle se termine. Un appelant qui observe un `Once` terminé revient immédiatement. `state()` indique `OnceState.New`, `InProgress`, `Done` ou `Poisoned`, et `is_completed()` indique si l'initialisation est terminée.

Si l'initialiseur panique, l'appelant reçoit la panique et un appel ultérieur à `call_once` indique que la cellule est empoisonnée. `call_once_force` peut réclamer une cellule empoisonnée et exécuter un initialiseur de récupération. `try_call_once` accepte également un initialiseur qui renvoie `Result`. Renvoyer `Err(e)` retransmet l'erreur à l'appelant et rend la cellule disponible pour une nouvelle tentative.

`OnceLock<T>` stocke la valeur produite par l'initialiseur gagnant (`is_initialized()` vérifie la présence sans emprunter). `get()` renvoie `Maybe<&T>`. Utilisez `get_or_init(f)` pour emprunter la valeur stockée ou l'initialiser d'abord. L'emprunt doit se terminer avant que `take(&mut self)` ne déplace la valeur hors de la cellule et ne rende l'emplacement de nouveau disponible.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` renvoie `Ok(())` lorsqu'il installe la valeur. `try_get_or_set(value)` renvoie `Ok(&T)` à l'appelant gagnant. Les deux renvoient la valeur fournie par l'appelant dans `Err(value)` si l'emplacement est déjà initialisé. `get_or_try_init(f)` laisse l'emplacement disponible lorsque l'initialiseur renvoie une erreur. Après la panique d'un initialiseur, `take()` exclusif efface l'empoisonnement.

Sur macOS, des appels concurrents à `set` et `try_get_or_set` peuvent publier un entier que chaque thread lit ensuite via `get()`. La compilation native peut encore rejeter un appel via un initialiseur générique. La transmission d'un enregistrement emprunté via un wrapper peut également échouer lorsque l'appelant lit un champ. [Couverture d'exécution](./runtime.md#submodule-status-overview)

---

## `Semaphore` — comptage de permis {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias pour new(1)

sem.acquire()                            // bloque via futex jusqu'à disponibilité
sem.try_acquire() -> Bool                // non bloquant
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // borné à >= 0
sem.max_permits() -> Int
sem.add_permits(n)                       // augmente la capacité ET la disponibilité
sem.forget_permit()                      // réduit la capacité de façon permanente
```

`SemaphoreGuard` libère les permis détenus lors de sa destruction (appelez `guard.forget()` pour consommer le garde sans restituer les permis).

### Justification de l'ordre mémoire contre les réveils manqués {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` utilisent un ordre `Release` sur
`waiters.fetch_add` afin que l'enregistrement du thread en attente se synchronise avec
le chargement `Acquire` dans `release()` / `release_many()` / `add_permits()`. Avec
`Relaxed`, un thread libérant des permis en parallèle pourrait lire `waiters == 0` avant que
l'incrément du thread en attente ne devienne visible et omettre le `futex_wake`. Voir
`core/sync/semaphore.vr`.

---

## `Condvar` — variable de condition {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // inconditionnel — aucun garde `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Un thread en attente capture un instantané d'une séquence sur 32 bits tout en détenant le mutex, libère le garde et se met en attente si la séquence correspond toujours. Chaque notification incrémente la séquence avant de réveiller les threads en attente. Cela couvre également un producteur qui libère le mutex du prédicat avant de notifier. `wait_while` vérifie le prédicat sous le mutex réacquis après chaque réveil.

`wait_timeout` renvoie `LockResult<(MutexGuard<T>, Bool)>` : le garde réacquis apparié directement à un indicateur booléen d’expiration (`true` en cas d’expiration, `false` lors d’une notification ou d’un réveil intempestif). Une durée non positive demande une réacquisition immédiate. Un mutex empoisonné renvoie une `PoisonError<(MutexGuard<T>, Bool)>` contenant à la fois le garde et l’indicateur d’expiration. `core.sync.condvar` exporte également `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) et `CondvarNotifyGuard` (garde RAII qui appelle `notify_one()` ou `notify_all()` lors de sa destruction).

L'interpréteur compare la séquence et enregistre le thread en attente sous un seul verrou de file d'attente. Réveiller une adresse vide renvoie zéro. Une diffusion n'atteint que les threads enregistrés à cette adresse. Un rappel `ThreadBuilder.spawn` qui appelle `Mutex.lock` ou `Condvar.notify_one` peut être rejeté parce que le compilateur manque de preuve de propriété synchrone pour la méthode importée. Le blocage natif dépend également du nettoyage du garde et de l'implémentation futex de la cible (sélectionnant `__ulock_wait`/`__ulock_wake` de Darwin sous macOS et `SYS_futex` direct sous Linux via des vérifications de triplet cible). [Implémentation du parcage dans l'interpréteur](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implémentation futex native](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` prend
// tout ce que vous souhaitez protéger. Il n'existe pas de `Queue` nu dans la bibliothèque —
// `Deque` est la file à double extrémité.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Producteur
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Consommateur
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO : en tête, pas en queue
}
```

---

## `Barrier` — rendez-vous à N threads {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader : exactement un par synchronisation
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // approximatif
barrier.generation() -> Int               // s'incrémente à chaque passage
```

`Barrier` est réutilisable — `generation` s'incrémente à chaque fois que tous les N threads
sont arrivés, et la barrière se réinitialise pour accepter le lot suivant.

### `Phaser` — barrière réutilisable, extensible et terminable {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // renvoie la phase courante
phaser.arrive_and_await() -> Int          // renvoie la phase qui vient de s'achever
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Encodage à état compacté** (voir `core/sync/barrier.vr`) :

```
Bits 0-15 :  participants (≤ 0xFFFF)
Bits 16-31 : arrivés (≤ 0xFFFF)
Bits 32-61 : phase (30 bits = ~1,07 milliard de phases)
Bit  62 :    terminée
Bit  63 :    INUTILISÉ (bit de signe — contenait historiquement l'indicateur terminated,
             ce qui corrompait silencieusement le décodage de phase via le décalage
             arithmétique à droite ; le drapeau réside désormais au bit 62)
```

L'avancement de phase sous des appels concurrents à `register` / `arrive_and_await` utilise une boucle CAS
qui DOIT préserver `TERMINATED_BIT` — le perdre annule silencieusement la
terminaison du phaser lors de l'arrivée suivante. Même classe de perte de données que la
correction de `arrive_and_deregister` ; toutes deux épinglées dans
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barrière à décompte à usage unique {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implémente Debug
```

`wait_for_zero_timeout` boucle sur le prédicat sous le mutex,
en recalculant `remaining_ns` par rapport à une échéance monotone absolue à chaque
itération. Les réveils intempestifs doivent revérifier le prédicat plutôt que de signaler
une expiration. Voir `CountDownLatch.wait_for_zero_timeout` dans `core/sync/barrier.vr`.

---

## `WaitGroup` — barrière d'achèvement de tâches de style Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // bloque jusqu'à ce que counter == 0
wg.try_wait() -> Bool                     // non bloquant
wg.destroy();                             // libère explicitement l'emplacement dans la table de handles
```

### Table de handles de l'interpréteur de Niveau 0 {#tier-0-interpreter-handle-table}

L'interpréteur (`crates/verum_vbc/src/interpreter/waitgroup.rs`) fournit une
table de handles thread-safe soutenant `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Elle alloue des handles
neufs et strictement croissants à chaque `new()`, suit le compteur de chaque
groupe sous un `Mutex` et borne `done()` sur un compteur déjà vidé plutôt que
de provoquer un dépassement négatif.

### Distribution de méthodes sur `WaitGroup` à champ unique {#single-field-record-add-intercept-removed}

Même avec le déballage des enregistrements à champ unique,
`WaitGroup.add(delta)` est distribué via le corps propre de `WaitGroup` et
`__waitgroup_add_raw`, tandis que `Add.add` de `Duration` est distribué
séparément via son corps de bibliothèque standard et `time_duration_add`.

---

## `Send` et `Sync` {#send-and-sync}

Protocoles marqueurs importés depuis `core.base.protocols` et réexportés par
`core.sync`. `core/sync/mod.vr` fournit des implémentations pour les types primitifs,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` et `AtomicBool`
sous les contraintes `T: Send` / `T: Send + Sync` appropriées.
Les canaux de passage de messages asynchrones résident dans
[`core.async.channel`](/fr/docs/stdlib/async#channels) (`Sender<T>` et
`Receiver<T>`), et non dans `core.sync`.

```verum
type Send is protocol {};      // les valeurs peuvent être transférées entre threads
type Sync is protocol {};      // &T peut être partagé entre threads
```

### Tableau de dérivation automatique {#auto-derivation-table}

| Type | `Send` lorsque | `Sync` lorsque |
|---|---|---|
| primitifs (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | toujours | toujours |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (le verrou garantit l'exclusion) |
| `Maybe<T>` / `Result<T, E>` | membres tous `Send` | membres tous `Send + Sync` |
| `AtomicInt` / `AtomicBool` | toujours | toujours |

### Désactivation explicite {#opting-out}

```verum
// Exclure Sync dans des contraintes génériques ou des implémentations conditionnelles :
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prélude {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Importez soit le prélude sélectionné, soit le module chapeau complet `core.sync`, soit des types spécifiques aux sous-modules :

```verum
mount core.sync.prelude.*;                              // types principaux de synchronisation et marqueurs Send/Sync
mount core.sync.*;                                      // réexportations du module chapeau
mount core.sync.once.OnceLock;                          // sous-module uniquement (hors du module chapeau core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // verrous bas niveau en sous-module uniquement
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Références croisées {#cross-references}

- **[base → Cell/RefCell](/fr/docs/stdlib/base)** — équivalents non thread-safe (mutation sans verrouillage).
- **[async](/fr/docs/stdlib/async)** — l'exécuteur qui sous-tend les verrous compatibles async.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/fr/docs/stdlib/runtime)** — amorçage du contexte d'exécution global (utilise `Once`).
