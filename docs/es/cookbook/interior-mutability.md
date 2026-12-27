---
title: "Mutabilidad interior"
description: "Mutar a través de una referencia inmutable — Cell, RefCell, OnceCell, LazyCell, atómicos, Mutex, RwLock y OnceLock."
locale: "es"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/es/docs/cookbook/interior-mutability"
---

# Mutabilidad interior {#interior-mutability}

A veces necesitas mutar a través de un `&T` — cachés, inicialización
perezosa, conteo de referencias, memoización y estado compartido mutable
ocasional. Verum incluye una celda para cada escenario.

La regla general: **prefiere la propiedad ordinaria; usa una celda solo cuando
no puedas**. La mutabilidad interior es una vía de escape explícita frente a
las reglas habituales de inmutabilidad, y cada escape añade coste cognitivo y
en tiempo de ejecución.

## Inicio rápido {#quick-start}

Muta el estado compartido a través de `&self` combinando `AtomicInt` para
contadores libres de bloqueos, `Mutex<T>` para actualizaciones protegidas y
`OnceLock<T>` para configuración de escritura única:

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

## Matriz de decisión {#decision-matrix}

| Celda             | ¿Sync? | Cuándo usarla                                                |
|-------------------|--------|--------------------------------------------------------------|
| `Cell<T>`         | No     | `T: Clone`, monohilo, reemplazo de valores.                  |
| `RefCell<T>`      | No     | Monohilo, préstamos comprobados en tiempo de ejecución.      |
| `OnceCell<T>`     | No     | Monohilo, **escritura única**.                             |
| `LazyCell<T>`     | No     | Monohilo, inicializar en el primer acceso.                   |
| `AtomicInt`, `AtomicU64`, … | Sí | Multihilo, escalar de tipo primitivo o puntero en bruto. |
| `Mutex<T>`        | Sí     | Multihilo, cualquier `T: Send`; un titular a la vez.         |
| `RwLock<T>`       | Sí     | Multihilo, predominio de lecturas.                           |
| `OnceLock<T>`     | Sí     | Multihilo, escritura única.                                  |

## `Cell<T>` — reemplazo de valores {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Observa `inc(&self)` — recibe una referencia compartida, no `&mut`. Los métodos
`get`, `set`, `replace`, `update` y `swap` de `Cell` funcionan a través de
`&self` porque la celda es la excepción explícita.

**`T` debe implementar `Clone`** para las operaciones de `Cell<T>` (`.get()`
devuelve un valor clonado). Cuando quieras mover un valor `Default` hacia fuera
y mutarlo sin clonar, usa `.take()` (reemplaza el valor de la celda con
`T.default()`) y restaura con `.set()`:

```verum
let mut v: Text = cell.take();            // extrae por movimiento, deja ""
process(&mut v);
cell.set(v);                              // restaura
```

## `RefCell<T>` — comprobación de préstamos en tiempo de ejecución {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // pánico en préstamo concurrente
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` impone **un `borrow_mut` o muchos `borrow`** en tiempo de ejecución.
Su infracción provoca un pánico. Mantén los ámbitos de préstamo pequeños;
descarta explícitamente si es necesario:

```verum
let mut r = cell.borrow_mut();
// ... actualizar r ...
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

`.get_or_init(|| ...)` es idempotente — el inicializador se ejecuta como
máximo una vez, el resultado se almacena en caché y el método devuelve `T` por
valor (requiriendo `T: Clone`). Usa `OnceLock<T>` (`core.sync.once`) para
globales seguros entre hilos o inicialización falible.

### Operaciones de `OnceCell` {#oncecell-operations}

- `.set(v)` — asigna si no está inicializada; devuelve `Result.Ok(())`, o
  `Result.Err(v)` si ya estaba asignada.
- `.get()` — devuelve `Maybe<T>` (clonando cuando está inicializada; `T: Clone`).
- `.get_or_init(|| compute())` — inicializa si está vacía y devuelve `T` por
  valor (`T: Clone`).
- `.take()` — extrae `Maybe<T>` y restablece la celda a vacía (`T: Clone`).

`OnceCell` no proporciona `get_or_try_init`. Cuando la inicialización puede
fallar y necesitas `Result<&T, E>`, usa `core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — perezosa y en caché {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Clon por valor (requiere Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Préstamo por referencia mediante Deref (no requiere Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Igual que `OnceCell.get_or_init`, pero el inicializador viene integrado en la
celda. `force()` devuelve `T` por valor (`T: Clone`); desreferenciar
(`*cell` / `&*cell`) fuerza la evaluación en el primer acceso y toma prestado
`&T` en el sitio sin requerir `Clone`.

## Equivalentes seguros entre hilos (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Monohilo Cell<UInt64>       →  multihilo AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Monohilo RefCell<T>        →  multihilo Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Monohilo OnceCell<T>       →  multihilo OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Estado compartido de lecturas mayoritarias → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Las formas de las API se reflejan entre sí deliberadamente: el código pasa de
monohilo a multihilo sustituyendo los tipos de `core.base.cell` por sus
homólogos en `core.sync`.

## Atómicos {#atomics}

Las operaciones atómicas de tamaño primitivo pasan por los tipos de
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int con signo de 64 bits
    AtomicU8,      // Byte sin signo de 8 bits
    AtomicU16,     // UInt16 sin signo de 16 bits
    AtomicU32,     // UInt32 sin signo de 32 bits
    AtomicU64,     // UInt64 sin signo de 64 bits
    AtomicBool,    // Bool
    AtomicPtr,     // puntero en bruto (&unsafe T)
    MemoryOrdering,
};
```

API:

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

Los ordenamientos de memoria —`Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst`— siguen el modelo de C++. Usa `SeqCst` si no sabes qué ordenamiento
necesitas; es la opción conservadora.

## `Mutex<T>` — un titular, múltiples consumidores {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard se descarta, bloqueo liberado
```

`core.sync.Mutex` es un **bloqueo síncrono respaldado por futex del SO**.
`lock()` bloquea el hilo invocador hasta que el bloqueo esté disponible y
devuelve `LockResult<MutexGuard<T>>`
(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`). Usa `try_lock()` para
un intento no bloqueante. Mantén las secciones críticas cortas y nunca
mantengas un `MutexGuard` a través de un punto `.await`; para estado que deba
permanecer bloqueado a lo largo de trabajo asíncrono, usa un actor sobre un
canal (consulta [Compartir estado entre tareas](/es/docs/cookbook/shared-state)).

### Envenenamiento {#poisoning}

`Mutex` lleva una bandera consultiva de envenenamiento. Llamar a
`mutex.poison()` marca el bloqueo como envenenado para que las llamadas
posteriores a `lock()` y `try_lock()` devuelvan `Result.Err(PoisonError)`
(portando el guarda mediante `.into_inner()`, `.get_ref()` o `.get_mut()`)
hasta que se llame a `mutex.clear_poison()`. `MutexGuard.drop` no envenena
automáticamente al desenrollar un pánico; quienes llamen y detecten un estado
inconsistente antes de lanzar un pánico o abortar una operación deben llamar a
`mutex.poison()` explícitamente.

## `RwLock<T>` — muchos lectores, un escritor {#rwlock-many-readers-one-writer}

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

Al igual que `Mutex.lock()`, `RwLock.read()` y `RwLock.write()` son síncronos
y devuelven `LockResult<RwLockReadGuard<T>>` y `LockResult<RwLockWriteGuard<T>>`.
Pueden coexistir muchos guardas de lectura, mientras que un guarda de
escritura es exclusivo. `core.sync.RwLock` usa equidad con preferencia al
escritor para que los lectores entrantes cedan cuando hay un escritor en cola.

## Intercambio de valores completos — estado de lecturas intensivas {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> no existe"}
`core.sync.atomic` proporciona `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` y `AtomicPtr<T>` — celdas escalares y un
puntero en bruto. No existe ningún puntero compartido intercambiable
atómicamente, por lo que no hay una ruta de lectura libre de espera para un
valor completo.
:::

Lo que te ofrece la biblioteca es `RwLock<Shared<T>>`: los lectores comparten,
el escritor reemplaza el manejador y el valor antiguo sigue vivo mientras algún
lector conserve su `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Lector — compartido y económico, aunque no libre de espera:
{
    let snapshot = config.read().unwrap().clone(); // clona el manejador Shared, no Config
    process(&snapshot);
}

// Escritor — infrecuente, reemplaza el manejador completo:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Clonar el `Shared` dentro del guarda de lectura y descartar el guarda de
inmediato es la clave: el trabajo en `process` se ejecuta entonces fuera del
bloqueo, de modo que un lector lento no bloquea al escritor.

## Trampas habituales {#pitfalls}

### Dos `borrow_mut` sobre `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PÁNICO — segundo préstamo mutable
```

Mantén los ámbitos de préstamo pequeños; termínalos (`drop(r);`) antes del
siguiente `borrow_mut`. O reestructura para evitar por completo la mutación
anidada.

### Mantener un guarda de `Mutex` a través de `.await` {#holding-a-mutex-guard-across-await}

```verum
// NO HAGAS ESTO — mantiene un bloqueo síncrono del SO a través de un punto de suspensión asíncrono
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Esto detiene a todos los demás llamadores hasta que termina la E/S y puede
bloquear indefinidamente (*deadlock*) un hilo trabajador. Reestructura para
calcular fuera del bloqueo:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` para tipos grandes o que no implementan `Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` requiere `T: Clone`, y `.get()` clona el valor almacenado en cada
lectura. Para estructuras grandes o tipos sin `Clone`, prefiere `RefCell<T>`
para que los lectores puedan tomar prestado `&T` en su lugar sin clonar.

### Pánico del inicializador de `OnceLock` frente a devolver `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Si el cierre pasado a `OnceLock.get_or_init` entra en pánico, el `Once`
subyacente pasa a `OnceState.Poisoned` y las llamadas posteriores a
`get_or_init` entran en pánico con `"Once initializer panicked"`. Solo el
acceso exclusivo mediante `OnceLock.take(&mut self)` restablece la celda a sin
inicializar.

Si la inicialización puede fallar de forma recuperable y quieres que
llamadores posteriores lo reintenten, usa `OnceLock.get_or_try_init(|| ...)` y
devuelve `Result.Err`: devolver un error restablece la celda a sin inicializar
para que un llamador posterior pueda intentarlo de nuevo.

## Véase también {#see-also}

- **[`stdlib/base`](/es/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/es/docs/stdlib/sync)** — primitivas seguras entre hilos.
- **[Estado compartido](/es/docs/cookbook/shared-state)** — estrategias para
  compartir entre múltiples tareas.
- **[Propiedad compartida](/es/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/es/docs/language/memory-model)** — la base de
  propiedad de la que la mutabilidad interior prescinde explícitamente.
