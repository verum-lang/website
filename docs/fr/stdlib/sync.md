---
sidebar_position: 2
title: sync
description: "Atomiques, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitives de synchronisation de threads."
status: partial
status_detail: "Les API de synchronisation disposent d’une couverture partielle des backends. La durée de vie du garde de Mutex reste incomplète dans les deux backends d’exécution. OnceLock natif prend en charge la publication et la lecture d’un entier depuis des threads concurrents sur macOS. Les appels à des initialiseurs génériques et certains wrappers qui transmettent un enregistrement emprunté bénéficient d’une prise en charge native limitée."
status_defects:
  - area: "MutexGuard"
    summary: "L’interpréteur peut signaler un verrou libéré alors que son garde est encore dans la portée. Le nettoyage natif à la sortie de portée est également incomplet."
  - area: "Condvar"
    summary: "Un worker ThreadBuilder qui appelle lock ou notify_one peut être rejeté lors de la vérification de types. Le nettoyage natif du garde et le support futex spécifique à la cible limitent les attentes bloquantes."
  - area: "OnceLock"
    summary: "La compilation native peut rejeter les appels passant par un initialiseur générique. Un wrapper qui transmet une référence vers un enregistrement stocké peut échouer lorsque son appelant lit un champ."
locale: "fr"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/fr/docs/stdlib/sync"
---

# `core.sync` — Primitives de synchronisation {#core-sync-synchronisation-primitives}

Opérations atomiques, types de verrouillage, variables de condition, barrières
et protocoles marqueurs `Send`/`Sync`.

| Fichier | Contenu |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Réexports de premier niveau + implémentations des protocoles marqueurs `Send`/`Sync` + `prelude` |

Tous les verrous de ce module sont **basés sur futex** : en cas de contention,
le thread (ou la tâche sur les runtimes asynchrones) est mis en attente plutôt
que de faire une attente active.

## Statut des modules {#module-status}

Chaque module `core.sync.*` porte un statut de conformité explicite — même
contrat que [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) et
[`core.time`](./time.md#module-status). La ligne de statut est la table de
vérité sur l’API publique du module exercée par `core-tests/sync/<module>/`
pour l’interpréteur (Niveau 0) et l’AOT natif (Niveau 1). Lisez la couverture
de chaque ligne conjointement avec les limitations des backends ci-dessous ; un
résultat de l’interpréteur ne garantit pas la parité native. Les noms de statut
suivent la [convention partagée](./status-convention.md#status-keywords).

| Module | Statut | Suite de conformité |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 tests unitaires + 14 de propriétés + 10 de régression. Disjonction deux à deux des 5 variantes de `MemoryOrdering` + injectivité par jetons canoniques de `name()` + lois d’`Eq`. Aller-retour monothread load/store/fetch_add pour `AtomicInt`/`AtomicBool` dans la suite de régression. La contention atomique en direct est différée à `vcs/specs/L2-standard/sync/atomic/`. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — la construction et les vérifications d’état d’empoisonnement n’établissent pas la durée de vie du garde. Voir les limitations des backends ci-dessous. |
| `rwlock.vr` | **partial** | Le code source définit la préférence aux rédacteurs, la reprise après empoisonnement et des files d’attente séparées. Le passage de témoin concurrent des gardes nécessite encore une validation runtime de bout en bout. [Audit RwLock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 tests unitaires + 8 de propriétés + 4 de régression. Cycle séquentiel complet `try_acquire` / `release` / `try_acquire_many` / `release_many`. Double incrément d’`add_permits` (capacité ET disponibilité) + réduction asymétrique de `forget_permit` + équivalence `binary() ≡ new(1)` figés en régression. Contention en direct en L2. |
| `condvar.vr` | **partial** | L’API publique prend en charge les attentes sur prédicat, les délais d’expiration et la récupération du garde. La délivrance bloquante présente des limitations dans l’interpréteur et en natif décrites ci-dessous. [Variable de condition](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 tests unitaires + 8 de propriétés + 8 de régression, dont 15 marqués `@ignore` (audit § 3.1 secondaire — même lacune de symbole FFI futex au Niveau 0 ; `Phaser.register`/`terminate` et `CountDownLatch.count_down`-à-zéro touchent `futex_wait`/`wake`). Le chemin actif (`Barrier.new` + accesseurs + forme de `BarrierWaitResult` + `Default` + `Phaser.new` + accesseurs atomiques + `CountDownLatch.new` + chemin rapide immédiat à compteur nul) est entièrement VERT. Rendez-vous multithread en direct + chemins futex en L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 tests unitaires + 7 de propriétés + 4 de régression. **§A clôturé lors de cette passe** : la table de handles de l’interpréteur Niveau 0 dans `crates/verum_vbc/src/interpreter/waitgroup.rs` remplace les bouchons inopérants. **§B clôturé lors de cette passe** : l’interception `"add"` biaisée vers `Duration` sur les récepteurs `Int` à `method_dispatch.rs:4059` a été supprimée — elle se déclenchait pour tout récepteur d’enregistrement à champ unique déballé. `wait()` + `done()` concurrents en direct en L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 tests unitaires + 11 de propriétés + 6 de régression. Matrice de disjonction deux à deux des 4 variantes de `OnceState` + jetons canoniques de `name()` (`"New"` / `"InProgress"` / `"Done"` / `"Poisoned"`) + réflexivité / inégalité d’`Eq`. `Once.call_once` / `call_once_force` multithread en direct en L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 tests unitaires + 8 de régression. Résolution des réexports de premier niveau + équivalence directe des sous-modules (`Mutex` / `RwLock` / `MemoryOrdering` / `OnceState` se résolvent tous de façon identique via les chemins `core.sync.X` et `core.sync.<sub>.X`) + résolution du prélude curaté (`Mutex` / `MutexGuard` / `RwLock` / `AtomicInt` / `AtomicBool` / `Send` / `Sync`). |

Le tableau de statut fait foi sur le comportement réel à l’exécution, et non
l’annotation `lifecycle` du fichier : `lifecycle: Lifecycle.Theorem("v0.1")`
correspond au cycle de vie de la *spécification* (ce que promet le contrat) ;
le tableau ci-dessus correspond au cycle de vie de l’*implémentation* (ce que
le runtime fournit actuellement). Lorsque les deux divergent, le tableau fait
autorité pour les appelants.

---

## Atomiques {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias pour les contextes atomiques
```

`MemoryOrdering` implémente `name() -> Text` + `Display` + `Debug` + `Eq` —
utile pour les assertions sur les machines à états :

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Types entiers atomiques {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` et
`AtomicBool` exposent des opérations sur les valeurs scalaires. Les opérations
disponibles dépendent du type de valeur.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit à bit
a.fetch_max(value, order) / fetch_min                   // monotone
a.get_mut() -> &mut V                                   // accès unique
a.into_inner() -> V                                     // consomme
```

Sur un `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` et
`fetch_or` retournent la valeur précédente sur 16 bits. L’addition et la
soustraction bouclent modulo 65 536. Un `compare_exchange` réussi retourne la
valeur précédente dans `Ok`. Une comparaison échouée retourne la valeur
observée dans `Err` et laisse le compteur inchangé. Chaque opération accède au
compteur adressé.

### Barrière mémoire {#memory-fence}

```verum
fence(order)              // barrière autonome (mfence/lfence/sfence sur x86_64 ;
                          // variantes dmb sur aarch64)
compiler_fence(order)     // empêche uniquement le réordonnancement du compilateur
```

### Guide d’ordonnancement {#ordering-guide}

| Ordonnancement | Utiliser quand |
|---|---|
| `Relaxed` | compteurs, statistiques — aucun ordonnancement inter-threads requis |
| `Acquire` | lecture devant voir les écritures `Release` précédentes (côté acquisition d’un verrou) |
| `Release` | écriture publiant les écritures précédentes (côté libération d’un verrou) |
| `AcqRel`  | lecture-modification-écriture qui acquiert et libère à la fois |
| `SeqCst`  | ordre total sur toutes les opérations `SeqCst` (le plus fort ; à utiliser en cas de doute) |

### Propriété sur le tas et pointeurs atomiques {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` crée un emplacement d’adresse vide. `Heap.new(value)` crée
un propriétaire pour la valeur allouée.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` prend une adresse attendue et une adresse de
remplacement, toutes deux de type `&unsafe T`. Un échange réussi publie
l’adresse. L’appelant doit maintenir l’allocation en vie jusqu’à ce que tous
les lecteurs aient terminé. Récupérer une allocation via `Heap.from_raw(raw)`
peut échouer dans l’interpréteur par un déréférencement nul dans
`AllocationHeader.load_generation`, même lorsque `raw` provient directement de
`Heap.new(42).into_raw()`.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // consultatif — explicite (non déclenché par panic ; voir audit §3.2)
m.clear_poison()
m.is_locked() -> Bool                    // au mieux

m.get_mut() -> LockResult<&mut T>        // emprunt unique, sans verrou
m.into_inner() -> LockResult<T>          // consomme
```

`MutexGuard<T>` implémente `Deref<Target=T>` + `DerefMut`. Son contrat est de
maintenir le verrou jusqu’à la destruction du garde et de le libérer lors de
celle-ci.

**Limitation connue :** ce contrat de durée de vie n’est pas encore fiable dans
les deux backends. L’interpréteur peut signaler un mutex déverrouillé alors que
son garde est encore dans la portée ; le nettoyage natif du garde peut échouer
à libérer le verrou à la sortie de portée. Ne vous fiez pas au motif suivant de
sortie de portée comme à une garantie de synchronisation vérifiée.

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // point de libération prévu ; voir la limitation de durée de vie ci-dessus
```

### L’empoisonnement est consultatif en Verum {#poisoning-is-advisory-in-verum}

Contrairement à Rust, Verum n’empoisonne PAS automatiquement en cas de panic
pendant la destruction d’un garde — le langage n’expose pas encore de prédicat
« en cours de déroulement de pile ». Les appelants qui détectent un état
incohérent pendant qu’ils détiennent le garde DOIVENT appeler explicitement
`mutex.poison()` avant de lever une erreur. Documenté dans
`core/sync/mutex.vr:91-104` ; figé dans [la suite de régression](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Plusieurs lecteurs peuvent détenir le verrou simultanément. Un rédacteur a
besoin d’un accès exclusif. Dès qu’un lecteur observe un rédacteur en file
d’attente, il attend jusqu’à pouvoir acquérir un garde sans retarder ce
rédacteur. Le dernier lecteur réveille un rédacteur en attente. Un rédacteur
libère le verrou et signale les deux files afin que les lecteurs éligibles
puissent poursuivre ensemble. L’ordonnancement détermine combien de temps un
rédacteur individuel attend.

Une acquisition réussie retourne un garde. Une acquisition empoisonnée retourne
une erreur contenant le garde. Utilisez `into_inner()` sur l’erreur
d’empoisonnement pour inspecter ou réparer la valeur protégée. `try_read()` et
`try_write()` retournent `WouldBlock` en cas de contention. [Implémentation RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — initialisation unique {#once-one-time-initialisation}

`Once.call_once(f)` exécute un initialiseur synchrone. Un appelant qui arrive
pendant l’initialisation attend qu’elle se termine. Un appelant qui observe un
`Once` terminé retourne immédiatement. `state()` rapporte `OnceState.New`,
`InProgress`, `Done` ou `Poisoned`.

Si l’initialiseur déclenche un panic, l’appelant reçoit le panic et un
`call_once` ultérieur signale que la cellule est empoisonnée.
`call_once_force` permet de prendre une cellule empoisonnée et d’exécuter un
initialiseur de reprise. `try_call_once` accepte également un initialiseur qui
retourne `Result`. Retourner `Err(e)` transmet l’erreur à l’appelant et rend
la cellule disponible pour une autre tentative.

`OnceLock<T>` stocke la valeur produite par l’initialiseur gagnant. `get()`
retourne `Maybe<&T>`. Utilisez `get_or_init(f)` pour emprunter la valeur
stockée ou l’initialiser d’abord. L’emprunt doit se terminer avant que
`take(&mut self)` n’extraie la valeur et ne rende l’emplacement de nouveau
disponible.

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

`set(value)` retourne `Ok(())` lorsqu’il installe la valeur.
`try_get_or_set(value)` retourne `Ok(&T)` à l’appelant gagnant. Les deux
retournent la valeur fournie par l’appelant dans `Err(value)` si l’emplacement
est déjà initialisé. `get_or_try_init(f)` laisse l’emplacement disponible
lorsque l’initialiseur retourne une erreur. Après le panic d’un initialiseur,
un appel exclusif à `take()` efface l’empoisonnement.

Sur macOS, des appels concurrents à `set` et `try_get_or_set` peuvent publier
un entier que chaque thread lit ensuite via `get()`. La compilation native peut
encore rejeter un appel passant par un initialiseur générique. Transmettre un
enregistrement emprunté à travers un wrapper peut également échouer lorsque
l’appelant lit un champ. [Couverture du runtime](./runtime.md#submodule-status-overview)

---

## `Semaphore` — comptage de permis {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias pour new(1)

sem.acquire()                            // bloque via futex jusqu’à disponibilité
sem.try_acquire() -> Bool                // non bloquant
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // borné >= 0
sem.max_permits() -> Int
sem.add_permits(n)                       // augmente la capacité ET la disponibilité
sem.forget_permit()                      // réduit la capacité de manière permanente
```

`SemaphoreGuard` libère les permis détenus lors de sa destruction.

### Justification de l’ordonnancement contre les réveils manqués {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` utilisent l’ordonnancement `Release` sur
`waiters.fetch_add` afin que l’enregistrement du thread en attente se
synchronise avec le chargement `Acquire` dans `release()` / `release_many()` /
`add_permits()`. Avec `Relaxed`, un libérateur concurrent pourrait lire
`waiters == 0` avant que l’incrément du thread en attente ne devienne visible
et omettre le `futex_wake`. Voir `core/sync/semaphore.vr:78-87`.

---

## `Condvar` — variable de condition {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // inconditionnel — pas de garde `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Un thread en attente capture une séquence sur 32 bits tout en détenant le
mutex, libère le garde, et se met en sommeil si la séquence correspond
toujours. Chaque notification incrémente la séquence avant de réveiller les
threads en attente. Cela couvre également le cas d’un producteur qui libère le
mutex du prédicat avant de notifier. `wait_while` vérifie le prédicat sous le
mutex réacquis après chaque réveil.

`wait_timeout` retourne le garde réacquis et un indicateur de dépassement de
délai. Une durée négative ou nulle demande une réacquisition immédiate. Un
mutex empoisonné retourne une `PoisonError` portant le garde et l’indicateur
de dépassement de délai.

L’interpréteur compare la séquence et enregistre le thread en attente sous un
seul verrou de file d’attente. Réveiller une adresse vide retourne zéro. Une
diffusion n’atteint que les threads enregistrés à cette adresse. Une fonction
de rappel `ThreadBuilder.spawn` qui appelle `Mutex.lock` ou
`Condvar.notify_one` peut être rejetée parce que le compilateur manque de
preuve de propriété synchrone pour la méthode importée. Le blocage natif
dépend également du nettoyage du garde et de l’implémentation futex de la
cible. L’émetteur futex natif génère des opérations Darwin sans sélectionner
le système d’exploitation cible. [Implémentation de mise en sommeil de l’interpréteur](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implémentation futex native](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` prend
// ce que vous souhaitez protéger. Il n’y a pas de `Queue` nue dans la bibliothèque —
// `Deque` est la file double-bout.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Producteur
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Consommateur
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO : front, pas back
}
```

---

## `Barrier` — rendez-vous à N threads {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader : exactement un par synchro
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // approximatif
barrier.generation() -> Int               // s’incrémente à chaque passage
```

`Barrier` est réutilisable — `generation` s’incrémente chaque fois que les N
threads sont arrivés, et la barrière se réinitialise pour accepter le lot
suivant.

### `Phaser` — barrière réutilisable, extensible et terminable {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // retourne la phase courante
phaser.arrive_and_await() -> Int          // retourne la phase qui vient de se terminer
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Encodage d’état compacté** (voir `core/sync/barrier.vr:262-298`) :

```
Bits 0-15 :  parties (≤ 0xFFFF)
Bits 16-31 : arrived (≤ 0xFFFF)
Bits 32-61 : phase (30 bits = ~1,07 milliard de phases)
Bit  62 :    terminated
Bit  63 :    INUTILISÉ (bit de signe — portait historiquement terminated, ce qui
             corrompait silencieusement le décodage de phase par décalage arithmétique
             à droite ; l’indicateur réside désormais au bit 62)
```

L’avancement de phase sous `register` / `arrive_and_await` concurrents
utilise une boucle CAS qui DOIT préserver `TERMINATED_BIT` — le perdre annule
silencieusement la terminaison du phaser à l’arrivée suivante. Même classe de
perte de données que le correctif d’`arrive_and_deregister` ; les deux sont
figés dans [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barrière à décompte à usage unique {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` boucle sur le prédicat sous le mutex, en recalculant
`remaining_ns` par rapport à une échéance monotone absolue à chaque
itération. Les réveils intempestifs doivent revérifier le prédicat plutôt que
de signaler un dépassement de délai. Voir
`core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — barrière de fin de tâches à la Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // bloque jusqu’à ce que compteur == 0
wg.try_wait() -> Bool                     // non bloquant
```

### Table de handles de l’interpréteur Niveau 0 {#tier-0-interpreter-handle-table}

L’interpréteur dans `crates/verum_vbc/src/interpreter/waitgroup.rs` fournit une
véritable table de handles thread-safe pour `WaitGroup`. Avant le correctif,
les intrinsèques (`__waitgroup_new_raw`, `__waitgroup_add_raw`,
`__waitgroup_done_raw`, `__waitgroup_wait_raw`, `__waitgroup_try_wait_raw`,
`__waitgroup_destroy_raw`) étaient des bouchons inopérants qui retournaient
toujours 0/1 — chaque test de conformité réussissait silencieusement sur un
état de compteur erroné (`try_wait` retournant `true` même sur un groupe non
vidé). La table de handles alloue des handles neufs strictement croissants à
chaque `new()`, suit un compteur par `WaitGroup` sous un `Mutex`, et sature
`done()` sur un compteur déjà nul (au lieu de provoquer un soupassement).

### Suppression de l’interception `"add"` sur enregistrement à champ unique {#single-field-record-add-intercept-removed}

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
contenait une interception `"add"` biaisée vers `Duration` qui se déclenchait
pour tout récepteur `is_int()` et calculait `v + other`. Combiné à
l’optimisation de déballage des enregistrements à champ unique de Verum, cela
amenait `WaitGroup { handle: Int }.add(delta)` à ignorer silencieusement
l’appel à l’intrinsèque sous-jacente `__waitgroup_add_raw` et à retourner un
simple `handle + delta` à la place — corrompant chaque test de conformité qui
attendait une incrémentation de compteur. L’interception a été supprimée ;
`Add.add` de `Duration` continue de répartir via son corps côté Verum +
l’intrinsèque `time_duration_add`. Même surface de défaut que dans l’[audit de
déballage d’enregistrement Duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` et `Sync` {#send-and-sync}

Protocoles marqueurs importés depuis `core.base.protocols`. Dérivés
automatiquement pour les primitives, `Heap<T>`, `Shared<T>`, `List<T>`,
`Map<K,V>`, `Set<T>`, `Channel<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T,E>`,
`AtomicInt`, `AtomicBool` sous les contraintes `T: Send` / `T: Send + Sync`
appropriées.

```verum
type Send is protocol {};      // les valeurs peuvent être transférées entre threads
type Sync is protocol {};      // &T peut être partagé entre threads
```

### Tableau de dérivation automatique {#auto-derivation-table}

| Type | `Send` quand | `Sync` quand |
|---|---|---|
| primitives (Int / Float / Bool / Byte / Char / Text) | toujours | toujours |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (le verrou garantit l’exclusion) |
| `Maybe<T>` / `Result<T, E>` | tous les membres Send | tous les membres Send + Sync |
| `AtomicInt` / `AtomicBool` | toujours | toujours |

### Exclusion explicite {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // dans une contrainte générique
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Prélude {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

Ajoutez-le à votre fichier avec :

```verum
mount core.sync.*;              // pas de sous-module `prelude` — `mod.vr`
                                // réexporte directement 35 noms
```

---

## Références croisées {#cross-references}

- **[base → Cell/RefCell](/fr/docs/stdlib/base)** — équivalents non thread-safe (mutation sans verrouillage).
- **[async](/fr/docs/stdlib/async)** — l’exécuteur qui sous-tend les verrous compatibles async.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/fr/docs/stdlib/runtime)** — amorçage du contexte d’exécution global (utilise `Once`).
