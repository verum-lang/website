---
title: Innere Veränderlichkeit
description: Durch eine unveränderliche Referenz hindurch mutieren — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "de"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/de/docs/cookbook/interior-mutability"
---

# Innere Veränderlichkeit {#interior-mutability}

Manchmal müssen Sie durch ein `&T` hindurch mutieren — Caches, verzögerte
Initialisierung, Referenzzählung, Memoisation und gelegentlicher
veränderlicher gemeinsamer Zustand. Verum liefert für jedes Szenario eine
passende Zelle.

Die Faustregel: **Bevorzugen Sie regulären Besitz (Ownership); verwenden Sie
eine Zelle nur, wenn es nicht anders geht.** Innere Veränderlichkeit ist ein
bewusstes Ausweichen aus den üblichen Unveränderlichkeitsregeln, und jedes
Ausweichen verursacht zusätzlichen kognitiven Aufwand und Laufzeitkosten.

## Schnellstart {#quick-start}

Mutieren Sie gemeinsamen Zustand über `&self`, indem Sie `AtomicInt` für
sperrfreie Zähler, `Mutex<T>` für geschützte Aktualisierungen und `OnceLock<T>`
für einmalig beschreibbare Konfiguration kombinieren:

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

## Entscheidungsmatrix {#decision-matrix}

| Zelle             | Sync? | Wann verwenden                                               |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | Nein  | `T: Clone`, Single-Thread, Werte austauschen.                |
| `RefCell<T>`      | Nein  | Single-Thread, zur Laufzeit geprüfte Ausleihen (Borrows).    |
| `OnceCell<T>`     | Nein  | Single-Thread, **einmaliges Schreiben**.                     |
| `LazyCell<T>`     | Nein  | Single-Thread, Initialisierung beim ersten Zugriff.          |
| `AtomicInt`, `AtomicU64`, … | Ja | Multi-Thread, primitiv typisierter Skalar oder roher Zeiger. |
| `Mutex<T>`        | Ja    | Multi-Thread, beliebiges `T: Send`; ein Inhaber zugleich.    |
| `RwLock<T>`       | Ja    | Multi-Thread, überwiegend lesend.                            |
| `OnceLock<T>`     | Ja    | Multi-Thread, einmaliges Schreiben.                          |

## `Cell<T>` — Werte austauschen {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Beachten Sie `inc(&self)` — es nimmt eine geteilte Referenz entgegen, kein
`&mut`. `get`, `set`, `replace`, `update` und `swap` von `Cell` funktionieren
über `&self`, weil die Zelle das Opt-out verkörpert.

**`T` muss `Clone` implementieren** für Operationen auf `Cell<T>` (`.get()`
liefert einen geklonten Wert). Wenn Sie einen `Default`-Wert herausbewegen und
ohne Klonen mutieren möchten, verwenden Sie `.take()` (ersetzt den Zellenwert
durch `T.default()`) und stellen ihn mit `.set()` wieder her:

```verum
let mut v: Text = cell.take();            // bewegt heraus, hinterlässt ""
process(&mut v);
cell.set(v);                              // wiederherstellen
```

## `RefCell<T>` — Laufzeit-Borrow-Prüfung {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // Panic bei nebenläufiger Ausleihe
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` erzwingt **entweder ein `borrow_mut` oder viele `borrow`** zur
Laufzeit. Ein Verstoß löst einen Panic aus. Halten Sie Borrow-Geltungsbereiche
klein; geben Sie bei Bedarf explizit mit `drop` frei:

```verum
let mut r = cell.borrow_mut();
// ... r aktualisieren ...
drop(r);
// ... nächste Ausleihe nun zulässig ...
```

Nicht-panikende Alternativen:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — einmalig initialisieren {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` ist idempotent — der Initialisierer läuft höchstens
einmal, das Ergebnis wird zwischengespeichert, und die Methode gibt `T` per
Wert zurück (erfordert `T: Clone`). Verwenden Sie `OnceLock<T>` (`core.sync.once`)
für threadsichere globale Variablen oder fehlbare Initialisierung.

### `OnceCell`-Operationen {#oncecell-operations}

- `.set(v)` — setzt den Wert, wenn uninitialisiert; gibt `Result.Ok(())` zurück,
  oder `Result.Err(v)`, falls bereits gesetzt.
- `.get()` — gibt `Maybe<T>` zurück (klont, wenn initialisiert; `T: Clone`).
- `.get_or_init(|| compute())` — initialisiert, falls leer, und gibt `T` per
  Wert zurück (`T: Clone`).
- `.take()` — entnimmt `Maybe<T>` und setzt die Zelle zurück auf leer (`T: Clone`).

`OnceCell` stellt kein `get_or_try_init` bereit. Wenn die Initialisierung
fehlschlagen kann und Sie `Result<&T, E>` benötigen, verwenden Sie
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — verzögert + zwischengespeichert {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Klon per Wert (erfordert Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Ausleihe per Referenz über Deref (erfordert kein Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Wie `OnceCell.get_or_init`, nur dass der Initialisierer fest in die Zelle
eingebaut ist. `force()` gibt `T` per Wert zurück (`T: Clone`); Dereferenzieren
(`*cell` / `&*cell`) erzwingt die Auswertung beim ersten Zugriff und leiht
`&T` direkt aus, ohne `Clone` zu erfordern.

## Threadsichere Entsprechungen (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Single-Thread Cell<UInt64>  →  Multi-Thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Single-Thread RefCell<T>    →  Multi-Thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Single-Thread OnceCell<T>   →  Multi-Thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Überwiegend lesend geteilter Zustand  →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Die API-Formen spiegeln einander bewusst wider — Code wechselt von
Single-Thread zu Multi-Thread, indem Typen aus `core.base.cell` durch ihre
Entsprechungen aus `core.sync` ersetzt werden.

## Atomics {#atomics}

Atomare Operationen in Primitivgröße laufen über die Typen in
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64-Bit vorzeichenbehaftetes Int
    AtomicU8,      // 8-Bit vorzeichenloses Byte
    AtomicU16,     // 16-Bit vorzeichenloses UInt16
    AtomicU32,     // 32-Bit vorzeichenloses UInt32
    AtomicU64,     // 64-Bit vorzeichenloses UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // roher Zeiger (&unsafe T)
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

Speicherordnungen (Memory Orderings) — `Relaxed`, `Acquire`, `Release`,
`AcqRel`, `SeqCst` — folgen dem C++-Modell. Verwenden Sie `SeqCst`, wenn Sie
nicht wissen, welche Ordnung Sie benötigen; das ist die konservative Wahl.

## `Mutex<T>` — ein Inhaber, mehrere Konsumenten {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // Guard wird verworfen, Sperre freigegeben
```

`core.sync.Mutex` ist eine **synchrone, auf OS-Futex gestützte Sperre**. `lock()`
blockiert den aufrufenden Thread, bis die Sperre verfügbar ist, und gibt
`LockResult<MutexGuard<T>>` zurück (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Verwenden Sie `try_lock()` für einen nicht-blockierenden Versuch. Halten Sie
kritische Abschnitte kurz und halten Sie niemals einen `MutexGuard` über einen
`.await`-Punkt hinweg; für Zustand, der über asynchrone Arbeit hinweg gesperrt
bleiben muss, verwenden Sie einen Aktor über einen Channel (siehe
[Zustand zwischen Tasks teilen](/de/docs/cookbook/shared-state)).

### Vergiftung (Poisoning) {#poisoning}

`Mutex` trägt ein beratendes Poison-Flag. Der Aufruf von `mutex.poison()`
markiert die Sperre als vergiftet, sodass nachfolgende `lock()`- und
`try_lock()`-Aufrufe `Result.Err(PoisonError)` zurückgeben (mit Zugriff auf den
Guard über `.into_inner()`, `.get_ref()` oder `.get_mut()`), bis
`mutex.clear_poison()` aufgerufen wird. `MutexGuard.drop` vergiftet bei einem
Panic-Unwind nicht automatisch; Aufrufer, die einen inkonsistenten Zustand vor
einem Panic oder Abbruch einer Operation erkennen, sollten `mutex.poison()`
explizit aufrufen.

## `RwLock<T>` — viele Lesende, ein Schreibender {#rwlock-many-readers-one-writer}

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

Wie `Mutex.lock()` sind `RwLock.read()` und `RwLock.write()` synchron und
geben `LockResult<RwLockReadGuard<T>>` bzw. `LockResult<RwLockWriteGuard<T>>`
zurück. Viele Lese-Guards können nebeneinander bestehen, während ein
Schreib-Guard exklusiv ist. `core.sync.RwLock` nutzt Schreiber-Bevorzugung
(*writer-preference fairness*), sodass neu eintreffende Lesende warten, wenn
ein Schreibender in der Warteschlange steht.

## Ganze Werte austauschen — leselastiger Zustand {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> existiert nicht"}
`core.sync.atomic` stellt `AtomicBool`, `AtomicInt`, `AtomicU8`, `AtomicU16`,
`AtomicU32`, `AtomicU64` und `AtomicPtr<T>` bereit — skalare Zellen und einen
rohen Zeiger. Es gibt keinen atomar austauschbaren geteilten Zeiger und somit
keinen wartefreien (wait-free) Lesepfad für einen ganzen Wert.
:::

Was die Bibliothek Ihnen bietet, ist `RwLock<Shared<T>>`: Lesende teilen
sich den Zugriff, der Schreibende ersetzt das Handle, und der alte Wert
bleibt so lange am Leben, wie noch irgendein Lesender sein `Shared<T>` hält.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Lesender — geteilt und günstig, aber nicht wartefrei:
{
    let snapshot = config.read().unwrap().clone(); // klont das Shared-Handle, nicht Config
    process(&snapshot);
}

// Schreibender — selten, ersetzt das gesamte Handle:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Das Klonen des `Shared` innerhalb des Lese-Guards und das sofortige
Verwerfen des Guards ist der entscheidende Punkt: Die Arbeit in `process`
läuft dann außerhalb der Sperre, sodass ein langsamer Lesender den
Schreibenden nicht blockiert.

## Fallstricke {#pitfalls}

### Zwei `borrow_mut` auf `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — zweite veränderliche Ausleihe
```

Halten Sie Borrow-Geltungsbereiche klein; beenden Sie sie (`drop(r);`) vor
dem nächsten `borrow_mut`. Oder strukturieren Sie den Code um, um die
verschachtelte Mutation vollständig zu vermeiden.

### Einen `Mutex`-Guard über ein `.await` hinweg halten {#holding-a-mutex-guard-across-await}

```verum
// NICHT SO — hält eine synchrone OS-Sperre über einen asynchronen Unterbrechungspunkt hinweg
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Dies blockiert jeden anderen Aufrufer, bis die E/A abgeschlossen ist, und kann
einen Worker-Thread in einen Deadlock führen. Strukturieren Sie um, um außerhalb
der Sperre zu rechnen:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` für große oder nicht-`Clone`-Typen {#cell-for-large-or-non-clone-types}

`Cell<T>` erfordert `T: Clone`, und `.get()` klont den gespeicherten Wert bei
jedem Lesezugriff. Bevorzugen Sie für große Strukturen oder Typen ohne `Clone`
`RefCell<T>`, damit Lesende `&T` direkt ohne Klonen ausleihen können.

### Panik im `OnceLock`-Initialisierer vs. Rückgabe von `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Wenn die an `OnceLock.get_or_init` übergebene Closure in einen Panic gerät,
wechselt das zugrundeliegende `Once` in `OnceState.Poisoned`, und nachfolgende
`get_or_init`-Aufrufe lösen einen Panic mit `"Once initializer panicked"` aus.
Nur exklusiver Zugriff über `OnceLock.take(&mut self)` setzt die Zelle wieder auf
uninitialisiert zurück.

Wenn die Initialisierung behebbar fehlschlagen kann und spätere Aufrufer es
erneut versuchen können sollen, verwenden Sie `OnceLock.get_or_try_init(|| ...)`
und geben Sie `Result.Err` zurück: Die Rückgabe eines Fehlers setzt die Zelle
auf uninitialisiert zurück, sodass ein nachfolgender Aufrufer einen neuen
Versuch unternehmen kann.

## Siehe auch {#see-also}

- **[`stdlib/base`](/de/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/de/docs/stdlib/sync)** — threadsichere Primitive.
- **[Geteilter Zustand](/de/docs/cookbook/shared-state)** —
  Sharing-Strategien über mehrere Tasks hinweg.
- **[Geteilter Besitz](/de/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/de/docs/language/memory-model)** — das
  Ownership-Fundament, aus dem innere Veränderlichkeit gezielt ausbricht.
