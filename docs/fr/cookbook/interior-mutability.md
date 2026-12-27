---
title: "Mutabilité intérieure"
description: "Muter à travers une référence immuable — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "fr"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/fr/docs/cookbook/interior-mutability"
---

# Mutabilité intérieure {#interior-mutability}

Il arrive parfois que vous deviez muter à travers un `&T` — caches,
initialisation paresseuse, comptage de références, mémoïsation et état
partagé mutable occasionnel. Verum propose une cellule adaptée à chaque scénario.

La règle d'or : **préférez la possession simple ; n'utilisez une cellule que lorsque vous
ne pouvez pas faire autrement**. La mutabilité intérieure est une dérogation explicite aux règles
habituelles d'immutabilité, et chaque dérogation ajoute un coût cognitif et à l'exécution.

## Démarrage rapide {#quick-start}

Mutez un état partagé à travers `&self` en combinant `AtomicInt` pour des
compteurs sans verrou, `Mutex<T>` pour des mises à jour protégées et
`OnceLock<T>` pour une configuration à écriture unique :

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## Matrice de décision {#decision-matrix}

| Cellule           | Sync ? | Quand l'utiliser                                             |
|-------------------|--------|--------------------------------------------------------------|
| `Cell<T>`         | Non    | `T: Clone`, mono-thread, remplacement de valeurs.            |
| `RefCell<T>`      | Non    | Mono-thread, emprunts vérifiés à l'exécution.                |
| `OnceCell<T>`     | Non    | Mono-thread, **écriture unique**.                            |
| `LazyCell<T>`     | Non    | Mono-thread, initialisation au premier accès.                |
| `AtomicInt`, `AtomicU64`, … | Oui | Multi-thread, scalaire de type primitif ou pointeur brut. |
| `Mutex<T>`        | Oui    | Multi-thread, tout `T: Send` ; un seul détenteur à la fois.  |
| `RwLock<T>`       | Oui    | Multi-thread, majoritairement en lecture.                      |
| `OnceLock<T>`     | Oui    | Multi-thread, écriture unique.                               |

## `Cell<T>` — remplacement de valeur {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Notez `inc(&self)` — elle prend une référence partagée, pas `&mut`. Les méthodes
`get`, `set`, `replace`, `update` et `swap` de `Cell` fonctionnent à travers `&self`
car la cellule constitue la dérogation.

**`T` doit implémenter `Clone`** pour les opérations de `Cell<T>` (`.get()`
renvoie une valeur clonée). Lorsque vous souhaitez extraire une valeur `Default`
et la muter sans cloner, utilisez `.take()` (remplace la valeur de la cellule
par `T.default()`) puis restaurez-la avec `.set()` :

```verum
let mut v: Text = cell.take();            // extrait la valeur, laisse ""
process(&mut v);
cell.set(v);                              // restaure
```

## `RefCell<T>` — vérification d'emprunt à l'exécution {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // panique en cas d'emprunt concurrent
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` impose **un seul `borrow_mut` ou plusieurs `borrow`** à l'exécution.
Toute violation déclenche une panique. Gardez les portées d'emprunt courtes ; libérez explicitement si
nécessaire :

```verum
let mut r = cell.borrow_mut();
// ... mettre à jour r ...
drop(r);
// ... l'emprunt suivant est maintenant autorisé ...
```

Alternatives sans panique :

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — initialisation unique {#oncecell-initialise-once}

```verum
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` est idempotent — l'initialiseur s'exécute au plus
une fois, le résultat est mis en cache et la méthode renvoie `T` par valeur
(ce qui requiert `T: Clone`). Utilisez `OnceLock<T>` (`core.sync.once`) pour
des variables globales thread-safe ou une initialisation faillible.

### Opérations sur `OnceCell` {#oncecell-operations}

- `.set(v)` — définit la valeur si elle n'est pas initialisée ; renvoie
  `Result.Ok(())`, ou `Result.Err(v)` si elle est déjà définie.
- `.get()` — renvoie `Maybe<T>` (en clonant lorsqu'elle est initialisée ; `T: Clone`).
- `.get_or_init(|| compute())` — initialise si vide et renvoie `T` par valeur
  (`T: Clone`).
- `.take()` — extrait `Maybe<T>` et réinitialise la cellule à vide (`T: Clone`).

`OnceCell` ne fournit pas `get_or_try_init`. Lorsque l'initialisation peut
échouer et que vous avez besoin de `Result<&T, E>`, utilisez
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — paresseux et mis en cache {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Clone par valeur (requiert Data: Clone) :
    public fn get(&self) -> Data { self.data.force() }

    // Emprunt par référence via Deref (ne requiert pas Clone) :
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Semblable à `OnceCell.get_or_init`, mais l'initialiseur est intégré directement dans la
cellule. `force()` renvoie `T` par valeur (`T: Clone`) ; le déréférencement
(`*cell` / `&*cell`) force l'évaluation au premier accès et emprunte `&T`
sur place sans requérir `Clone`.

## Équivalents thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Mono-thread Cell<UInt64>   →  multi-thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Mono-thread RefCell<T>     →  multi-thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Mono-thread OnceCell<T>    →  multi-thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// État partagé en lecture majoritaire → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Les formes d'API se répondent délibérément — le code passe du
mono-thread au multi-thread en substituant les types de `core.base.cell`
par leurs homologues dans `core.sync`.

## Atomiques {#atomics}

Les opérations atomiques de taille primitive passent par les types dans
`core.sync.atomic` :

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int signé sur 64 bits
    AtomicU8,      // Byte non signé sur 8 bits
    AtomicU16,     // UInt16 non signé sur 16 bits
    AtomicU32,     // UInt32 non signé sur 32 bits
    AtomicU64,     // UInt64 non signé sur 64 bits
    AtomicBool,    // Bool
    AtomicPtr,     // pointeur brut (&unsafe T)
    MemoryOrdering,
};
```

API :

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Les ordres mémoire — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — suivent le modèle C++. Utilisez `SeqCst` si vous ne savez pas
quel ordre il vous faut ; c'est le choix conservateur.

## `Mutex<T>` — détenteur unique, plusieurs consommateurs {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // le garde est détruit, verrou relâché
```

`core.sync.Mutex` est un **verrou synchrone adossé au futex du système**. `lock()`
bloque le thread appelant jusqu'à ce que le verrou soit disponible et renvoie
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Utilisez `try_lock()` pour une tentative non bloquante. Gardez les sections
critiques courtes et ne conservez jamais un `MutexGuard` à travers un point `.await` ;
pour un état qui doit rester verrouillé pendant un travail asynchrone, utilisez un
acteur sur un canal (voir [Partage d'état entre tâches](/fr/docs/cookbook/shared-state)).

### Empoisonnement {#poisoning}

`Mutex` porte un drapeau consultatif d'empoisonnement. L'appel à `mutex.poison()`
marque le verrou comme empoisonné afin que les appels ultérieurs à `lock()` et
`try_lock()` renvoient `Result.Err(PoisonError)` (transportant le garde via
`.into_inner()`, `.get_ref()` ou `.get_mut()`) jusqu'à l'appel de
`mutex.clear_poison()`. `MutexGuard.drop` n'empoisonne pas automatiquement lors
d'un déroulement sur panique ; les appelants qui détectent un état incohérent
avant de paniquer ou d'abandonner une opération doivent appeler `mutex.poison()`
explicitement.

## `RwLock<T>` — plusieurs lecteurs, un écrivain {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

Comme `Mutex.lock()`, `RwLock.read()` et `RwLock.write()` sont synchrones et
renvoient `LockResult<RwLockReadGuard<T>>` et `LockResult<RwLockWriteGuard<T>>`.
Plusieurs gardes en lecture peuvent coexister, tandis qu'un garde en écriture est
exclusif. `core.sync.RwLock` utilise une équité à préférence écrivain afin que
les lecteurs entrants cèdent le passage lorsqu'un écrivain est en file d'attente.

## Échanger des valeurs entières — état majoritairement en lecture {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> n'existe pas"}
`core.sync.atomic` fournit `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` et `AtomicPtr<T>` — des cellules scalaires
et un pointeur brut. Il n'existe pas de pointeur partagé échangeable atomiquement,
donc il n'existe pas de chemin de lecture sans attente (*wait-free*) pour une
valeur complète.
:::

Ce que vous fournit la bibliothèque, c'est `RwLock<Shared<T>>` : les lecteurs partagent, l'écrivain
remplace le descripteur, et l'ancienne valeur reste en vie tant qu'un
lecteur détient encore son `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Lecteur — partagé et peu coûteux, mais pas wait-free :
{
    let snapshot = config.read().unwrap().clone(); // clone le descripteur Shared, pas Config
    process(&snapshot);
}

// Écrivain — rare, remplace tout le descripteur :
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Cloner le `Shared` à l'intérieur du garde en lecture et relâcher le garde
immédiatement est tout l'intérêt : le travail dans `process` s'exécute ensuite hors du
verrou, de sorte qu'un lecteur lent ne bloque pas l'écrivain.

## Pièges {#pitfalls}

### Deux `borrow_mut` sur `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIQUE — deuxième emprunt mutable
```

Gardez les portées d'emprunt courtes ; terminez-les (`drop(r);`) avant le prochain
`borrow_mut`. Ou restructurez le code pour éviter entièrement la mutation imbriquée.

### Conserver un garde `Mutex` à travers un `.await` {#holding-a-mutex-guard-across-await}

```verum
// À NE PAS FAIRE — retient un verrou OS synchrone à travers un point de suspension asynchrone
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Cela bloque tous les autres appelants jusqu'à la fin des E/S et peut provoquer
un interblocage d'un thread de travail. Restructurez pour calculer hors du verrou :

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` pour des types volumineux ou non-`Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` requiert `T: Clone`, et `.get()` clone la valeur stockée à chaque
lecture. Pour les grandes structures ou les types non-`Clone`, préférez
`RefCell<T>` afin que les lecteurs puissent emprunter `&T` sur place sans cloner.

### Panique de l'initialiseur de `OnceLock` vs retour de `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Si la fermeture passée à `OnceLock.get_or_init` panique, le `Once` sous-jacent
passe à `OnceState.Poisoned` et les appels suivants à `get_or_init` paniquent
avec `"Once initializer panicked"`. Seul un accès exclusif via
`OnceLock.take(&mut self)` réinitialise la cellule à l'état non initialisé.

Si l'initialisation peut échouer de manière récupérable et que vous souhaitez que
les appelants ultérieurs puissent réessayer, utilisez
`OnceLock.get_or_try_init(|| ...)` et renvoyez `Result.Err` : renvoyer une erreur
réinitialise la cellule à l'état non initialisé afin qu'un appelant suivant
puisse tenter à nouveau.

## Voir aussi {#see-also}

- **[`stdlib/base`](/fr/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/fr/docs/stdlib/sync)** — primitives thread-safe.
- **[État partagé](/fr/docs/cookbook/shared-state)** — stratégies de partage
  multi-tâches.
- **[Propriété partagée](/fr/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/fr/docs/language/memory-model)** — le
  fondement de propriété auquel déroge la mutabilité intérieure.
