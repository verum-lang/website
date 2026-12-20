---
title: "Mutabilité intérieure"
description: "Muter à travers une référence immuable — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "fr"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/fr/docs/cookbook/interior-mutability"
---

# Mutabilité intérieure {#interior-mutability}

Il arrive parfois que vous deviez muter à travers un `&T` — caches,
initialisation paresseuse, comptage de références, mémoïsation et état
partagé mutable occasionnel. Verum propose une cellule adaptée à chaque scénario.

La règle d'or : **préférez la possession simple ; n'utilisez une cellule que lorsque vous
ne pouvez pas faire autrement**. La mutabilité intérieure est une dérogation explicite aux règles
habituelles d'immutabilité, et chaque dérogation ajoute un coût cognitif et à l'exécution.

## Matrice de décision {#decision-matrix}

| Cellule           | Sync ? | Quand l'utiliser                                             |
|-------------------|--------|--------------------------------------------------------------|
| `Cell<T>`         | Non    | `T: Copy`, mono-thread, simple échange de valeurs.           |
| `RefCell<T>`      | Non    | Mono-thread, emprunts vérifiés à l'exécution.                |
| `OnceCell<T>`     | Non    | Mono-thread, **écriture unique**.                            |
| `LazyCell<T>`     | Non    | Mono-thread, initialisation au premier accès.                |
| `AtomicU64`, …    | Oui    | Multi-thread, types primitifs.                               |
| `Mutex<T>`        | Oui    | Multi-thread, tout `T: Send` ; un seul écrivain à la fois.   |
| `RwLock<T>`       | Oui    | Multi-thread, majoritairement en lecture.                      |
| `OnceLock<T>`     | Oui    | Multi-thread, écriture unique.                               |
| `AtomicArc<T>`    | Oui    | Multi-thread, échange atomique de valeurs entières.          |

## `Cell<T>` — échange par copie {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Notez `inc(&self)` — elle prend une référence partagée, pas `&mut`. Les méthodes
`set` / `get` de `Cell` fonctionnent à travers `&self` car la cellule constitue la dérogation.

**`T` doit implémenter `Copy`** pour `.get()`. Pour `Clone`, utilisez `.take()`
(remplace la valeur de la cellule par `Default.default()`) + restauration.

```verum
let v: Text = cell.take();               // extrait la valeur, laisse ""
process(&v);
cell.set(v);                              // restaure
```

## `RefCell<T>` — vérification d'emprunt à l'exécution {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` est idempotent — l'initialiseur s'exécute au plus
une fois, et le résultat est mis en cache.

### `.set()` vs `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — définit la valeur si elle n'est pas initialisée ; renvoie `Err(v)` sinon.
- `.get_or_init(|| compute())` — initialise si nécessaire, renvoie `&T`.
- `.get_or_try_init(|| compute_result())` — idem, mais avec
  `Result<T, E>`.

## `LazyCell<T>` — paresseux + mis en cache {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Semblable à `OnceCell.get_or_init`, mais l'initialiseur est intégré directement dans la
cellule. Pratique pour des calculs coûteux dont vous pourriez ne jamais avoir besoin.

## Équivalents thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Mono-thread Cell<u64>     →   multi-thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Mono-thread RefCell<T>    →   multi-thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Mono-thread OnceCell<T>   →   multi-thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// État partagé en lecture majoritaire → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Les formes d'API se répondent délibérément — le code passe du
mono-thread au multi-thread en substituant les types et
(occasionnellement) en utilisant `await`.

## Atomiques {#atomics}

Les opérations atomiques de taille primitive passent par les types `AtomicT` dans
`core.sync.atomic` :

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API :

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Les ordres mémoire — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — suivent le modèle C++. Utilisez `SeqCst` si vous ne savez pas
quel ordre il vous faut ; c'est le choix conservateur.

## `Mutex<T>` — un écrivain, plusieurs consommateurs {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // le garde est détruit, verrou relâché
```

En Verum, **les mutex sont asynchrones par défaut** — acquérir un verrou
contesté suspend la tâche courante plutôt que de bloquer le thread du système d'exploitation.
N'utilisez `.lock_blocking()` que dans du code non asynchrone (et réfléchissez-y à deux fois).

### Empoisonnement {#poisoning}

Si une tâche panique tout en détenant un `Mutex`, le mutex est **empoisonné**.
Les appels suivants à `lock()` renvoient `Err(PoisonError)` transportant la
valeur interne encore accessible (mais potentiellement incohérente). Vous décidez
de la récupérer ou non.

## `RwLock<T>` — plusieurs lecteurs, un écrivain {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

La valeur concrète est fournie à l'endroit où le contexte est injecté, et non dans la
clause `using` — `provide Settings = Shared.new(RwLock.new(...));`. Une
clause `using` nomme des contextes (éventuellement renommés avec `as`) ; elle ne
lie pas leurs types.

`read()` renvoie un garde en lecture seule ; plusieurs peuvent coexister. `write()`
renvoie un garde exclusif. La famine des écrivains est évitée par la
politique d'ordonnancement par défaut.

## Échanger des valeurs entières — état majoritairement en lecture {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` n'existe pas"}
`core/sync/atomic.vr` possède `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` et `AtomicPtr<T>` — des cellules scalaires et un pointeur brut. Il
n'existe pas de pointeur partagé échangeable atomiquement, donc il n'existe pas de chemin
de lecture sans attente (*wait-free*) pour une valeur complète.
:::

Ce que vous fournit la bibliothèque, c'est `RwLock<Shared<T>>` : les lecteurs partagent, l'écrivain
remplace le descripteur, et l'ancienne valeur reste en vie tant qu'un
lecteur détient encore son `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Lecteur — partagé et peu coûteux, mais pas wait-free :
{
    let snapshot = config.read().clone();     // clone le descripteur, pas le Config
    process(&snapshot);
}

// Écrivain — rare, remplace tout le descripteur :
let fresh = Config.new();          // le constructeur que cette page déclare ci-dessus
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // RETIENT LE MUTEX pendant les E/S
guard.insert(key, resp);
```

Cela bloque tous les autres appelants jusqu'à la fin de la requête HTTP. Restructurez
pour calculer hors du verrou :

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` pour des types ni `Copy` ni `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` où `Large: !Copy` impose `.take() + restore` —
peu pratique. Préférez `RefCell` pour de tels types.

### Panique de l'initialiseur dans `OnceLock` {#oncelock-initialiser-panicking}

Si l'initialiseur passé à `OnceLock.get_or_init` panique, la
cellule **reste non initialisée** — l'appel suivant réessaye. Si vous voulez un état
« en échec définitif », utilisez `OnceLock.get_or_try_init(|| ...)` et
gérez `Err`.

## Voir aussi {#see-also}

- **[`stdlib/base`](/fr/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/fr/docs/stdlib/sync)** — primitives thread-safe.
- **[État partagé](/fr/docs/cookbook/shared-state)** — stratégies de partage
  multi-tâches.
- **[Propriété partagée](/fr/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/fr/docs/language/memory-model)** — le
  fondement de propriété auquel déroge la mutabilité intérieure.
