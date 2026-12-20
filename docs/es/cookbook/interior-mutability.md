---
title: Mutabilidad interior
description: Mutar a través de una referencia inmutable — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock y OnceLock.
locale: "es"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/es/docs/cookbook/interior-mutability"
---

# Mutabilidad interior {#interior-mutability}

A veces necesitas mutar a través de un `&T` — cachés, inicialización
perezosa, conteo de referencias, memoización y estado compartido mutable
ocasional. Verum incluye una celda para cada escenario.

La regla general: **prefiere la propiedad ordinaria; usa una celda solo cuando no
puedas**. La mutabilidad interior es una vía de escape explícita frente a las reglas habituales de
inmutabilidad, y cada escape añade coste cognitivo y en tiempo de ejecución.

## Matriz de decisión {#decision-matrix}

| Celda             | ¿Sync? | Cuándo usarla                                                |
|-------------------|--------|--------------------------------------------------------------|
| `Cell<T>`         | No     | `T: Copy`, monohilo, solo intercambiar valores.              |
| `RefCell<T>`      | No     | Monohilo, préstamos comprobados en tiempo de ejecución.      |
| `OnceCell<T>`     | No     | Monohilo, **escritura única**.                             |
| `LazyCell<T>`     | No     | Monohilo, inicializar en el primer acceso.                   |
| `AtomicU64`, …    | Sí     | Multihilo, de tipo primitivo.                                |
| `Mutex<T>`        | Sí     | Multihilo, cualquier `T: Send`; un escritor a la vez.        |
| `RwLock<T>`       | Sí     | Multihilo, predominio de lecturas.                           |
| `OnceLock<T>`     | Sí     | Multihilo, escritura única.                                  |
| `AtomicArc<T>`    | Sí     | Multihilo, intercambiar valores completos atómicamente.      |

## `Cell<T>` — intercambio por copia {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Observa `inc(&self)` — toma una referencia compartida, no `&mut`. `set` /
`get` de `Cell` funcionan a través de `&self` porque la celda es la exclusión explícita.

**`T` debe implementar `Copy`** para `.get()`. Para `Clone`, usa `.take()`
(reemplaza el valor de la celda por `Default.default()`) + restaurar.

```verum
let v: Text = cell.take();               // extrae por movimiento, deja ""
process(&v);
cell.set(v);                              // restaura
```

## `RefCell<T>` — comprobación de préstamos en tiempo de ejecución {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // entra en pánico si hay préstamo concurrente
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` hace cumplir **un `borrow_mut` o muchos `borrow`** en tiempo de ejecución.
Su violación provoca pánico. Mantén los ámbitos de préstamo pequeños; descarta explícitamente (`drop`) si
hace falta:

```verum
let r = cell.borrow_mut();
// ... actualiza r ...
drop(r);
// ... el siguiente préstamo ya es legal ...
```

Alternativas sin pánico:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — inicializar una sola vez {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` es idempotente — el inicializador se ejecuta como máximo
una vez y el resultado queda en caché.

### `.set()` vs. `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — establece si no está inicializado; en caso contrario devuelve `Err(v)`.
- `.get_or_init(|| compute())` — inicializa si es necesario y devuelve `&T`.
- `.get_or_try_init(|| compute_result())` — ídem, pero con
  `Result<T, E>`.

## `LazyCell<T>` — perezoso + en caché {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Como `OnceCell.get_or_init`, pero el inicializador viene integrado en la
celda. Útil para cálculos costosos que quizá nunca necesites.

## Equivalentes seguros para hilos (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Monohilo Cell<u64>   →   multihilo AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Monohilo RefCell<T>  →   multihilo Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Monohilo OnceCell<T> →   multihilo OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Estado compartido con predominio de lecturas → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Las formas de las API se reflejan mutuamente de forma deliberada — el código pasa de
monohilo a multihilo sustituyendo tipos y
(ocasionalmente) esperando con `await`.

## Atómicos {#atomics}

Las operaciones atómicas de tamaño primitivo pasan por los tipos `AtomicT` en
`core.sync.atomic`:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Los ordenamientos de memoria — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — siguen el modelo de C++. Usa `SeqCst` si no sabes
qué ordenamiento necesitas; es la opción conservadora.

## `Mutex<T>` — escritor único, múltiples consumidores {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // el guardia se descarta, el cerrojo se libera
```

En Verum, **los mutex son asíncronos por defecto** — adquirir un cerrojo en contienda
suspende la tarea actual en lugar de bloquear el hilo del sistema operativo.
Usa `.lock_blocking()` únicamente dentro de código no asíncrono (y piénsalo dos veces).

### Envenenamiento (`poisoning`) {#poisoning}

Si una tarea entra en pánico mientras sostiene un `Mutex`, el mutex queda **envenenado**.
Las llamadas posteriores a `lock()` devuelven `Err(PoisonError)` portando el valor
interno aún accesible (pero posiblemente inconsistente). Tú decides
si recuperarlo.

## `RwLock<T>` — muchos lectores, un escritor {#rwlock-many-readers-one-writer}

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

El valor concreto se suministra donde se provee el contexto, no en la
cláusula `using` — `provide Settings = Shared.new(RwLock.new(...));`. Una
cláusula `using` nombra contextos (opcionalmente con alias mediante `as`); no
vincula sus tipos.

`read()` devuelve un guardia de solo lectura; muchos pueden coexistir. `write()`
devuelve un guardia exclusivo. La inanición de escritores se evita mediante la
política de planificación por defecto.

## Intercambio de valores completos — estado con predominio de lecturas {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` no existe"}
`core/sync/atomic.vr` tiene `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` y `AtomicPtr<T>` — celdas escalares y un puntero crudo. No
existe un puntero compartido intercambiable atómicamente, así que no hay ruta de lector
libre de esperas (`wait-free`) para un valor completo.
:::

Lo que la biblioteca te da es `RwLock<Shared<T>>`: los lectores comparten, el
escritor reemplaza el manejador y el valor antiguo sigue vivo mientras algún
lector conserve su `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Lector — compartido y económico, pero no libre de esperas:
{
    let snapshot = config.read().clone();     // clona el manejador, no el Config
    process(&snapshot);
}

// Escritor — poco frecuente, reemplaza todo el manejador:
let fresh = Config.new();          // el constructor que declara esta página arriba
*config.write() = Shared.new(fresh);
```

Clonar el `Shared` dentro del guardia de lectura y descartar el guardia
de inmediato es la clave: el trabajo en `process` se ejecuta entonces fuera del
cerrojo, por lo que un lector lento no bloquea al escritor.

## Errores frecuentes {#pitfalls}

### Dos `borrow_mut` en `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PÁNICO — segundo préstamo mutable
```

Mantén pequeños los ámbitos de préstamo; finalízalos (`drop(r);`) antes del siguiente
`borrow_mut`. O reestructura para evitar por completo la mutación anidada.

### Mantener un guardia de `Mutex` a través de `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // MANTIENE EL MUTEX a través de E/S
guard.insert(key, resp);
```

Esto detiene a todos los demás llamadores hasta que termina el HTTP. Reestructura
para calcular fuera del cerrojo:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` para tipos que no implementan `Copy` ni `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` donde `Large: !Copy` obliga a usar `.take() + restaurar` —
incómodo. Prefiere `RefCell` para esos tipos.

### Pánico en el inicializador de `OnceLock` {#oncelock-initialiser-panicking}

Si el inicializador pasado a `OnceLock.get_or_init` entra en pánico, la
celda **permanece sin inicializar** — la siguiente llamada lo reintenta. Si quieres
«falló permanentemente», usa `OnceLock.get_or_try_init(|| ...)` y
maneja `Err`.

## Véase también {#see-also}

- **[`stdlib/base`](/es/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/es/docs/stdlib/sync)** — primitivas seguras para hilos.
- **[Estado compartido](/es/docs/cookbook/shared-state)** — estrategias de
  compartición multitarea.
- **[Propiedad compartida](/es/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/es/docs/language/memory-model)** — la base de
  propiedad de la que la mutabilidad interior opta por apartarse.
