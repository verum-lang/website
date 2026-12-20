---
title: Innere Veränderlichkeit
description: Durch eine unveränderliche Referenz hindurch mutieren — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "de"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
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

## Entscheidungsmatrix {#decision-matrix}

| Zelle             | Sync? | Wann verwenden                                               |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | Nein  | `T: Copy`, Single-Thread, einfach Werte austauschen.         |
| `RefCell<T>`      | Nein  | Single-Thread, zur Laufzeit geprüfte Ausleihen (Borrows).    |
| `OnceCell<T>`     | Nein  | Single-Thread, **einmaliges Schreiben**.                     |
| `LazyCell<T>`     | Nein  | Single-Thread, Initialisierung beim ersten Zugriff.          |
| `AtomicU64`, …    | Ja    | Multi-Thread, primitive Typen.                               |
| `Mutex<T>`        | Ja    | Multi-Thread, beliebiges `T: Send`; ein Schreibender zugleich. |
| `RwLock<T>`       | Ja    | Multi-Thread, überwiegend lesend.                            |
| `OnceLock<T>`     | Ja    | Multi-Thread, einmaliges Schreiben.                          |
| `AtomicArc<T>`    | Ja    | Multi-Thread, ganze Werte atomar austauschen.                |

## `Cell<T>` — Kopie tauschen {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Beachten Sie `inc(&self)` — es nimmt eine geteilte Referenz entgegen, kein
`&mut`. `set` und `get` von `Cell` funktionieren über `&self`, weil die
Zelle das Opt-out verkörpert.

**`T` muss `Copy` implementieren** für `.get()`. Verwenden Sie bei `Clone`
`.take()` (ersetzt den Zellenwert durch `Default.default()`) + Wiederherstellen.

```verum
let v: Text = cell.take();               // bewegt heraus, hinterlässt ""
process(&v);
cell.set(v);                              // wiederherstellen
```

## `RefCell<T>` — Laufzeit-Borrow-Prüfung {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` ist idempotent — der Initialisierer läuft höchstens
einmal, das Ergebnis wird zwischengespeichert.

### `.set()` vs. `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — setzt den Wert, wenn uninitialisiert; gibt andernfalls `Err(v)` zurück.
- `.get_or_init(|| compute())` — initialisiert bei Bedarf und gibt `&T` zurück.
- `.get_or_try_init(|| compute_result())` — ebenso, jedoch mit `Result<T, E>`.

## `LazyCell<T>` — verzögert + zwischengespeichert {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Wie `OnceCell.get_or_init`, nur dass der Initialisierer fest in die Zelle
eingebaut ist. Gut geeignet für aufwendige Berechnungen, die Sie womöglich
nie benötigen.

## Threadsichere Entsprechungen (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Single-Thread Cell<u64>   →   Multi-Thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Single-Thread RefCell<T>  →   Multi-Thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Single-Thread OnceCell<T> →   Multi-Thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Überwiegend lesend geteilter Zustand → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Die API-Formen spiegeln einander bewusst wider — Code wechselt von
Single-Thread zu Multi-Thread, indem Typen ersetzt und (gelegentlich)
`await`-Aufrufe ergänzt werden.

## Atomics {#atomics}

Atomare Operationen in Primitivgröße laufen über die `AtomicT`-Typen in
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

Speicherordnungen (Memory Orderings) — `Relaxed`, `Acquire`, `Release`,
`AcqRel`, `SeqCst` — folgen dem C++-Modell. Verwenden Sie `SeqCst`, wenn Sie
nicht wissen, welche Ordnung Sie benötigen; das ist die konservative Wahl.

## `Mutex<T>` — ein Schreibender, mehrere Konsumenten {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // Guard wird verworfen, Sperre freigegeben
```

In Verum sind **Mutexe standardmäßig asynchron** — das Anfordern einer
umkämpften Sperre unterbricht den aktuellen Task, statt den OS-Thread zu
blockieren. Verwenden Sie `.lock_blocking()` nur in nicht-asynchronem Code
(und überlegen Sie es sich zweimal).

### Vergiftung (Poisoning) {#poisoning}

Wenn ein Task in einen Panic gerät, während er einen `Mutex` hält, ist der
Mutex **vergiftet (poisoned)**. Nachfolgende `lock()`-Aufrufe geben
`Err(PoisonError)` zurück, das den weiterhin zugänglichen (aber
möglicherweise inkonsistenten) inneren Wert trägt. Sie entscheiden, ob Sie
ihn wiederherstellen.

## `RwLock<T>` — viele Lesende, ein Schreibender {#rwlock-many-readers-one-writer}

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

Der konkrete Wert wird dort geliefert, wo der Kontext bereitgestellt wird,
nicht in der `using`-Klausel — `provide Settings = Shared.new(RwLock.new(...));`.
Eine `using`-Klausel benennt Kontexte (optional mit `as` umbenannt); sie
bindet nicht deren Typen.

`read()` gibt einen Nur-Lese-Guard zurück; viele können gleichzeitig
existieren. `write()` gibt einen exklusiven Guard zurück. Ein Verhungern der
Schreibenden (Writer Starvation) wird durch die Standard-Scheduling-Strategie
verhindert.

## Ganze Werte austauschen — leselastiger Zustand {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` existiert nicht"}
`core/sync/atomic.vr` enthält `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` und `AtomicPtr<T>` — skalare Zellen und einen rohen Zeiger. Es
gibt keinen atomar austauschbaren geteilten Zeiger und somit keinen
wartefreien (wait-free) Lesepfad für einen ganzen Wert.
:::

Was die Bibliothek Ihnen bietet, ist `RwLock<Shared<T>>`: Lesende teilen
sich den Zugriff, der Schreibende ersetzt das Handle, und der alte Wert
bleibt so lange am Leben, wie noch irgendein Lesender sein `Shared<_>` hält.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Lesender — geteilt und günstig, aber nicht wartefrei:
{
    let snapshot = config.read().clone();     // klont das Handle, nicht die Config
    process(&snapshot);
}

// Schreibender — selten, ersetzt das gesamte Handle:
let fresh = Config.new();          // der Konstruktor, den diese Seite oben deklariert
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // HÄLT MUTEX über IO hinweg
guard.insert(key, resp);
```

Das blockiert jeden anderen Aufrufer, bis die HTTP-Anfrage abgeschlossen ist.
Strukturieren Sie um, um außerhalb der Sperre zu rechnen:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` für Typen ohne `Copy` und ohne `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` mit `Large: !Copy` erzwingt `.take() + restore` — unhandlich.
Bevorzugen Sie für solche Typen `RefCell`.

### Panik im `OnceLock`-Initialisierer {#oncelock-initialiser-panicking}

Wenn der an `OnceLock.get_or_init` übergebene Initialisierer in einen Panic
gerät, **bleibt die Zelle uninitialisiert** — der nächste Aufruf versucht es
erneut. Wenn Sie „dauerhaft fehlgeschlagen“ wünschen, verwenden Sie
`OnceLock.get_or_try_init(|| ...)` und behandeln Sie `Err`.

## Siehe auch {#see-also}

- **[`stdlib/base`](/de/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/de/docs/stdlib/sync)** — threadsichere Primitive.
- **[Geteilter Zustand](/de/docs/cookbook/shared-state)** —
  Sharing-Strategien über mehrere Tasks hinweg.
- **[Geteilter Besitz](/de/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/de/docs/language/memory-model)** — das
  Ownership-Fundament, aus dem innere Veränderlichkeit gezielt ausbricht.
