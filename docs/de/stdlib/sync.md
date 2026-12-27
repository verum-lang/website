---
sidebar_position: 2
title: sync
description: "Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — Primitive zur Thread-Synchronisation."
status: partial
status_detail: "Synchronisations-APIs verfügen über eine teilweise Backend-Abdeckung. Die Lebensdauer von Mutex-Guards ist in beiden Ausführungs-Backends noch unvollständig. Natives OnceLock unterstützt das Veröffentlichen und Lesen einer Ganzzahl aus konkurrierenden Threads unter macOS. Generische Initialisiereraufrufe und einige Wrapper, die einen entliehenen Record weiterleiten, werden nativ nur eingeschränkt unterstützt."
status_defects:
  - area: "MutexGuard"
    summary: "Der Interpreter kann eine Sperre als freigegeben melden, während ihr Guard noch im Gültigkeitsbereich ist. Auch die native Bereinigung beim Verlassen des Gültigkeitsbereichs ist unvollständig."
  - area: "Condvar"
    summary: "Ein ThreadBuilder-Worker, der lock oder notify_one aufruft, kann während der Typprüfung abgelehnt werden. Die native Guard-Bereinigung und zielspezifische Futex-Unterstützung schränken blockierendes Warten ein."
  - area: "OnceLock"
    summary: "Die native Kompilierung kann Aufrufe über einen generischen Initialisierer ablehnen. Ein Wrapper, der eine Referenz auf einen gespeicherten Record weiterleitet, kann fehlschlagen, wenn der Aufrufer ein Feld liest."
locale: "de"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/de/docs/stdlib/sync"
---

# `core.sync` — Synchronisationsprimitive {#core-sync-synchronisation-primitives}

Atomare Operationen, Sperrtypen, Bedingungsvariablen, Barrieren sowie
die Marker-Protokolle `Send`/`Sync`.

### Ring-Schichtung und Mount-Pfade {#ring-layering-and-mount-paths}

`core.sync` erstreckt sich über zwei Standardbibliotheks-Ringe, da atomare Primitive an der Hardware-/Syscall-Grenze liegen, während Sperr-Container in der Datenschicht angesiedelt sind:

| Schicht | Modul | Ring | Von `core.sync` re-exportiert? |
|---|---|---|---|
| **Atomics & Low-Level-Sperren** | `core.sync.atomic` | **Ring 1 (`platform`, kohäsiv)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering` und `fence` werden re-exportiert; `SpinLock` und `FutexLock` müssen explizit aus `core.sync.atomic` eingebunden werden. |
| **Höhere Primitive** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Kerntypen werden von `core.sync` re-exportiert; `OnceLock` muss explizit aus `core.sync.once` und `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` aus `core.sync.mutex` eingebunden werden. |

| Datei | Ring | Inhalt |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), `AtomicOrdering`-Alias, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Re-Exporte auf oberster Ebene + Implementierungen der Marker-Protokolle `Send`/`Sync` + `prelude` |

Alle Sperren in diesem Modul sind **futex-basiert**: Bei Konkurrenz wird
der Thread (oder Task auf asynchronen Laufzeiten) geparkt, anstatt aktives
Warten (Busy-Spinning) zu betreiben.

## Schnellstart {#quick-start}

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

### Synchronisationsprimitiv auswählen {#choosing-a-primitive}

| Bedarf | Primitiv | Hinweise |
|---|---|---|
| Einzelner lock-freier Zähler, Flag oder Zeiger | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Geringster Overhead; explizite `MemoryOrdering` wählen. |
| Wechselseitiger Ausschluss für gemeinsamen veränderlichen Zustand | `Mutex<T>` | Exklusiver Zugriff; hinweisendes Poisoning (`mutex.poison()`). |
| Leseintensiver gemeinsamer Zustand mit gelegentlichen Schreibern | `RwLock<T>` | Nebenläufige Leser, exklusive schreiberbevorzugte Schreibzugriffe. |
| Einmalige verzögerte Initialisierung | `Once` / `OnceLock<T>` | Führt einen Initialisierer einmal aus; `OnceLock<T>` speichert das Ergebnis. |
| Begrenzte Nebenläufigkeits-Berechtigungen | `Semaphore` / `SemaphoreGuard` | Zählende Berechtigungen; `Semaphore.binary()` entspricht `new(1)`. |
| Warten, bis ein Prädikat wahr wird | `Condvar` + `Mutex<T>` | Prädikat in einer Schleife über `wait_while` erneut prüfen. |
| N-Thread-Rendezvous fester Größe / Phasen | `Barrier` / `Phaser` / `CountDownLatch` | Ein `is_leader()` pro `Barrier`-Generation. |
| Warten auf den Abschluss einer dynamischen Task-Gruppe | `WaitGroup` | `add(n)` vor dem Start, `done()` pro Worker, `wait()` zum Zusammenführen. |
| Nicht-blockierende asynchrone Tasks auf einem Executor | [`core.async`](/de/docs/stdlib/async) | Bevorzugen Sie asynchrone Kanäle, `AsyncSemaphore` und `Nursery` statt blockierender OS-Threads. |

## Modulstatus {#module-status}

Jedes `core.sync.*`-Modul trägt einen expliziten Konformitätsstatus —
denselben Vertrag wie [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) und
[`core.time`](./time.md#module-status). Die Statuszeile ist die
Wahrheitstabelle über die öffentliche API des Moduls, die von
`core-tests/sync/<module>/` für den Interpreter (Stufe 0) und natives AOT
(Stufe 1) geprüft wird. Lesen Sie die Abdeckung jeder Zeile zusammen mit den
unten aufgeführten Backend-Einschränkungen; ein Interpreter-Ergebnis ist
keine Garantie für native Parität. Statusnamen folgen der
[gemeinsamen Konvention](./status-convention.md#status-keywords).

| Modul | Status | Konformitätssuite |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — Disjunktheit der `MemoryOrdering`-Varianten, Injektivität der kanonischen Token von `name()` und `Eq`-Gesetze; Single-Thread-Roundtrips für `AtomicInt`/`AtomicBool` (`load`/`store`/`fetch_add`). Aktive atomare Konkurrenz wird in der Konformitätssuite auf Sprachebene abgedeckt. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — Konstruktions- und Poison-Zustandsprüfungen belegen noch keine Guard-Lebensdauer. Siehe die Backend-Einschränkungen unten. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — der Quellcode definiert Schreiberpriorität, Poison-Wiederherstellung und getrennte Warteschlangen; gleichzeitige Guard-Übergaben benötigen noch eine durchgängige Laufzeitvalidierung. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — sequenzielle `try_acquire`/`release`/`try_acquire_many`/`release_many`-Zyklen, Kapazitäts- und Verfügbarkeitsaktualisierungen durch `add_permits`, `forget_permit` sowie Äquivalenz von `binary()` zu `new(1)`. Aktive Konkurrenz befindet sich in den L2-Spezifikationen. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — die öffentliche API unterstützt Prädikat-Warten, Timeouts und Guard-Wiederherstellung. Die blockierende Zustellung unterliegt den unten beschriebenen Einschränkungen im Interpreter und im nativen Backend. [Bedingungsvariable](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, Accessors, `BarrierWaitResult`, `Default`, `Phaser.new`, atomare Accessors und der Null-Zähler-Fast-Path von `CountDownLatch.new` bestehen; futex-abhängige Wartepfade sind auf L2 abgedeckt. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — gestützt durch die Handle-Tabelle des Stufe-0-Interpreters in `crates/verum_vbc/src/interpreter/waitgroup.rs`; aktive gleichzeitige Abdeckung von `wait()`/`done()` befindet sich auf L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — Disjunktheit der `OnceState`-Varianten, kanonische Token von `name()` (`New` / `InProgress` / `Done` / `Poisoned`) und `Eq`-Gesetze. Multi-Thread-Abdeckung für `Once.call_once` / `call_once_force` befindet sich auf L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — Auflösung von Re-Exporten auf oberster Ebene, direkte Submodul-Äquivalenz und kuratierte Prelude-Auflösung (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Die obige Statustabelle dokumentiert die aktuelle Laufzeitkonformität unabhängig
von der Quelldeklaration `@arch_module(..., lifecycle: Lifecycle.Definition)` der
einzelnen Dateien. Stützen Sie sich bei der Beurteilung dessen, was ein Backend
aktuell liefert, auf die obige Tabelle und die verlinkten Konformitätssuiten.

---

## Atomics {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // Alias für atomare Kontexte
```

`MemoryOrdering` implementiert `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— nützlich für Zusicherungen in Zustandsmaschinen:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomare Ganzzahltypen {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` und
`AtomicBool` stellen Operationen auf skalaren Werten bereit (alle implementieren
`Default` und `Debug`; `AtomicPtr`, `SpinLock` und `FutexLock` implementieren
ebenfalls `Default`). `AtomicBool` stellt `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` und `get_mut` bereit (keine
`fetch_*`-Methoden); `AtomicInt` bietet zusätzlich `increment(order)` und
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
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitweise (fetch_xor nur auf AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monoton (AtomicInt)
a.get_mut() -> &mut V                                   // eindeutiger Zugriff
```

Auf einem `AtomicU16` geben `swap`, `fetch_add`, `fetch_sub`, `fetch_and` und
`fetch_or` den vorherigen 16-Bit-Wert zurück. Addition und Subtraktion laufen
modulo 65.536 über. Ein erfolgreiches `compare_exchange` gibt den vorherigen
Wert in `Ok` zurück. Ein fehlgeschlagener Vergleich gibt den beobachteten Wert
in `Err` zurück und lässt den Zähler unverändert. Jede Operation greift auf
den adressierten Zähler zu.

Atomare Lade-, Speicher-, Compare-Exchange- und Read-Modify-Write-Operationen
funktionieren über Aufrufgrenzen hinweg einheitlich sowohl auf freigelegten
lokalen Skalarregistern als auch auf Datensatzfeldern auf Ebene 0 und Ebene 1,
während inkompatible Träger (Header verwalteter Heap-Objekte, abweichende
Skalarbreiten, zurückgezogene Adressen freigelegter Register, nicht-ganzzahlige
Operanden und Schreibvorgänge über Nur-Lese-Ausleihen) sauber vor dem
Speicherzugriff abgewiesen werden.

### Speicherbarriere {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // eigenständige Hardware-Barriere (mfence/lfence/sfence auf x86_64;
                                       // dmb-Varianten auf aarch64)
compiler_fence(MemoryOrder.SeqCst);    // verhindert nur Umordnung durch den Compiler (aus core.intrinsics eingebunden)
```

`core.sync` re-exportiert `fence(order: MemoryOrdering)` aus `core.sync.atomic`, während `compiler_fence(order: MemoryOrder)` nicht von `core.sync` re-exportiert wird und explizit aus `core.intrinsics` (oder `core.intrinsics.atomic`) eingebunden werden muss.

### Leitfaden zur Speicherordnung {#ordering-guide}

| Ordnung | Wann verwenden |
|---|---|
| `Relaxed` | Zähler, Statistiken — keine Ordnung zwischen Threads erforderlich |
| `Acquire` | Laden, das vorherige `Release`-Schreibzugriffe sehen muss (Leseseite einer Sperre) |
| `Release` | Speichern, das vorherige Schreibzugriffe veröffentlicht (Schreibseite einer Sperre) |
| `AcqRel`  | Read-Modify-Write, das sowohl erwirbt als auch freigibt |
| `SeqCst`  | Totale Ordnung über alle `SeqCst`-Operationen hinweg (am stärksten; im Zweifel verwenden) |

### Heap-Eigentümerschaft und atomare Zeiger {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` erzeugt einen leeren Adressplatz. `Heap.new(value)`
erzeugt einen Eigentümer für den allokierten Wert.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` erwartet eine erwartete Adresse und eine
Ersatzadresse, beide vom Typ `&unsafe T`. Ein erfolgreicher Austausch
veröffentlicht die Adresse. Der Aufrufer muss die Allokation am Leben halten,
bis alle Leser fertig sind, und jede über `Heap.into_raw()` ausgegebene Allokation
genau einmal mittels `unsafe { Heap.from_raw(raw) }` mit ihrem ursprünglichen
Elementtyp wieder freigeben.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // hinweisend — explizit, nicht Panic-gesteuert
m.clear_poison()
m.is_locked() -> Bool                    // Best-Effort

m.get_mut() -> LockResult<&mut T>        // eindeutige Ausleihe, keine Sperre
m.into_inner() -> LockResult<T>          // konsumiert
```

`MutexGuard<T>` implementiert `Deref<Target=T>` + `DerefMut`. Sein Vertrag
besteht darin, die Sperre bis zum Drop des Guards zu halten und sie bei der
Zerstörung freizugeben.

**Bekannte Einschränkung:** Dieser Lebensdauervertrag ist in keinem der beiden
Backends bereits zuverlässig. Der Interpreter kann einen entsperrten Mutex
melden, während sein Guard noch im Gültigkeitsbereich ist; die native
Guard-Bereinigung kann die Sperre beim Verlassen des Gültigkeitsbereichs
nicht freigeben. Verlassen Sie sich nicht auf das folgende beabsichtigte
Muster beim Verlassen des Gültigkeitsbereichs als verifizierte
Synchronisationsgarantie.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // beabsichtigter Freigabepunkt; siehe Lebensdauer-Einschränkung oben
```

### Poisoning ist in Verum hinweisend {#poisoning-is-advisory-in-verum}

Anders als Rust betreibt Verum beim Panic während des Guard-Drops KEIN
automatisches Poisoning — die Sprache stellt noch kein Prädikat für „wird
gerade abgewickelt“ (currently unwinding) bereit. Aufrufer, die einen
inkonsistenten Zustand feststellen, während sie den Guard halten, MÜSSEN vor
dem Auslösen eines Fehlers explizit `mutex.poison()` aufrufen. Siehe `core/sync/mutex.vr` und [die Regressionssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Mehrere Leser können die Sperre gleichzeitig halten. Ein Schreiber benötigt
exklusiven Zugriff. Sobald ein Leser einen wartenden Schreiber beobachtet,
wartet er, bis er einen Guard erwerben kann, ohne diesen Schreiber zu
verzögern. Der letzte Leser weckt einen wartenden Schreiber. Ein Schreiber
gibt die Sperre frei und signalisiert beide Warteschlangen, sodass berechtigte
Leser gemeinsam fortfahren können. Die Ablaufplanung (Scheduling) bestimmt,
wie lange ein einzelner Schreiber wartet.

Ein erfolgreicher Erwerb liefert einen Guard zurück. Ein vergifteter Erwerb
(Poisoned Acquisition) liefert einen Fehler zurück, der den Guard enthält.
Verwenden Sie `into_inner()` auf dem Poison-Fehler, um den geschützten Wert
zu inspizieren oder zu reparieren. `try_read()` und `try_write()` geben bei
Konkurrenz `WouldBlock` zurück. [RwLock-Implementierung](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — einmalige Initialisierung {#once-one-time-initialisation}

`Once.call_once(f)` führt einen synchronen Initialisierer aus. Ein Aufrufer,
der während der Initialisierung eintrifft, wartet auf deren Abschluss. Ein
Aufrufer, der ein abgeschlossenes `Once` vorfindet, kehrt sofort zurück.
`state()` meldet `OnceState.New`, `InProgress`, `Done` oder `Poisoned`, und
`is_completed()` meldet, ob die Initialisierung abgeschlossen ist.

Wenn der Initialisierer in ein Panic läuft, erhält der Aufrufer das Panic,
und ein späteres `call_once` meldet, dass die Zelle vergiftet (`Poisoned`)
ist. `call_once_force` kann eine vergiftete Zelle beanspruchen und einen
Wiederherstellungs-Initialisierer ausführen. `try_call_once` akzeptiert
ebenfalls einen Initialisierer, der `Result` zurückgibt. Die Rückgabe von
`Err(e)` gibt den Fehler an den Aufrufer zurück und macht die Zelle für
einen weiteren Versuch verfügbar.

`OnceLock<T>` speichert den vom gewinnenden Initialisierer erzeugten Wert
(`is_initialized()` prüft das Vorhandensein ohne Ausleihe). `get()` gibt
`Maybe<&T>` zurück. Verwenden Sie `get_or_init(f)`, um den
gespeicherten Wert auszuleihen oder ihn zuerst zu initialisieren. Die Ausleihe
muss enden, bevor `take(&mut self)` den Wert herausbewegt und den Platz
wieder verfügbar macht.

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

`set(value)` gibt `Ok(())` zurück, wenn es den Wert einsetzt.
`try_get_or_set(value)` gibt `Ok(&T)` an den gewinnenden Aufrufer zurück.
Beide geben den vom Aufrufer gelieferten Wert in `Err(value)` zurück, wenn der
Platz bereits initialisiert ist. `get_or_try_init(f)` belässt den Platz
verfügbar, wenn der Initialisierer einen Fehler zurückgibt. Nach dem Panic
eines Initialisierers löscht ein exklusives `take()` das Poisoning.

Unter macOS können konkurrierende Aufrufe von `set` und `try_get_or_set` eine
Ganzzahl veröffentlichen, die jeder Thread anschließend über `get()` liest.
Die native Kompilierung kann weiterhin einen Aufruf über einen generischen
Initialisierer ablehnen. Das Weiterleiten eines entliehenen Records über
einen Wrapper kann ebenfalls fehlschlagen, wenn der Aufrufer ein Feld liest.
[Laufzeitabdeckung](./runtime.md#submodule-status-overview)

---

## `Semaphore` — zählende Berechtigungen {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // Alias für new(1)

sem.acquire()                            // blockiert über Futex bis verfügbar
sem.try_acquire() -> Bool                // nicht-blockierend
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // auf nicht-negative Werte geklemmt
sem.max_permits() -> Int
sem.add_permits(n)                       // erhöht Kapazität UND Verfügbarkeit
sem.forget_permit()                      // verringert Kapazität dauerhaft
```

`SemaphoreGuard` gibt die gehaltenen Berechtigungen beim Drop frei (rufen Sie `guard.forget()` auf, um den Guard zu konsumieren, ohne Berechtigungen zurückzugeben).

### Begründung der Speicherordnung gegen verpasste Aufwecksignale {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` verwenden die Ordnung `Release` auf
`waiters.fetch_add`, sodass die Registrierung des Wartenden mit dem
`Acquire`-Ladevorgang in `release()` / `release_many()` / `add_permits()`
synchronisiert (*synchronises-with*). Bei `Relaxed` könnte ein gleichzeitig
freigebender Thread `waiters == 0` lesen, bevor das Inkrement des Wartenden
sichtbar wird, und das `futex_wake` überspringen. Siehe
`core/sync/semaphore.vr`.

---

## `Condvar` — Bedingungsvariable {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // bedingungslos — kein `if waiters > 0`-Guard
cv.notify_all()
cv.waiter_count() -> Int
```

Ein Wartender erstellt einen Schnappschuss einer 32-Bit-Sequenz, während er
den Mutex hält, gibt den Guard frei und parkt, falls die Sequenz weiterhin
übereinstimmt. Jede Benachrichtigung inkrementiert die Sequenz, bevor Wartende
geweckt werden. Dies deckt auch einen Erzeuger (Producer) ab, der den
Prädikat-Mutex vor der Benachrichtigung freigibt. `wait_while` prüft das
Prädikat nach jedem Aufwachen unter dem erneut erworbenen Mutex.

`wait_timeout` gibt `LockResult<(MutexGuard<T>, Bool)>` zurück: den erneut erworbenen Guard direkt gepaart mit einem booleschen Timeout-Flag (`true` bei Timeout, `false` bei Benachrichtigung oder Spurious Wakeup). Eine nicht-positive Dauer fordert den sofortigen Neuerwerb an. Ein vergifteter Mutex gibt einen `PoisonError<(MutexGuard<T>, Bool)>` zurück, der sowohl den Guard als auch das Timeout-Flag trägt. `core.sync.condvar` exportiert außerdem `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) und `CondvarNotifyGuard` (RAII-Guard, der beim Drop `notify_one()` oder `notify_all()` aufruft).

Der Interpreter vergleicht die Sequenz und registriert den Wartenden unter
einer Warteschlangensperre. Das Aufwecken einer leeren Adresse gibt null
zurück. Ein Broadcast erreicht nur Threads, die an dieser Adresse registriert
sind. Ein `ThreadBuilder.spawn`-Callback, der `Mutex.lock` oder
`Condvar.notify_one` aufruft, kann abgelehnt werden, weil dem Compiler der
Nachweis synchroner Eigenschaften für die importierte Methode fehlt.
Natives Blockieren hängt außerdem von der Guard-Bereinigung und der
Futex-Implementierung des Ziels ab (wobei über Target-Triple-Prüfungen unter
macOS Darwin-`__ulock_wait`/`__ulock_wake` und unter Linux direktes
`SYS_futex` ausgewählt wird).
[Interpreter-Parking-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Native Futex-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` nimmt
// beliebige zu schützende Werte entgegen. Es gibt kein bloßes `Queue` in der
// Bibliothek — `Deque` ist die doppelseitige Variante.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Erzeuger
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Verbraucher
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: vorne, nicht hinten
}
```

---

## `Barrier` — N-Thread-Rendezvous {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: genau einmal pro Synchronisation
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // näherungsweise
barrier.generation() -> Int               // wird bei jedem Durchgang inkrementiert
```

`Barrier` ist wiederverwendbar — `generation` wird jedes Mal inkrementiert,
wenn alle N Threads eingetroffen sind, und die Barriere setzt sich zurück,
um den nächsten Stapel entgegenzunehmen.

### `Phaser` — wiederverwendbare, erweiterbare, beendbare Barriere {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // gibt aktuelle Phase zurück
phaser.arrive_and_await() -> Int          // gibt die gerade abgeschlossene Phase zurück
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Gepackte Zustandskodierung** (siehe `core/sync/barrier.vr`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 Bits = ~1,07 Milliarden Phasen)
Bit  62:    terminated
Bit  63:    UNGENUTZT (Vorzeichenbit — hielt historisch terminated, was
            die Phasendekodierung durch arithmetische Rechtsverschiebung
            stillschweigend verfälschte; das Flag liegt nun auf Bit 62)
```

Das Vorrücken der Phase bei gleichzeitigem `register` / `arrive_and_await`
verwendet eine CAS-Schleife, die das `TERMINATED_BIT` bewahren MUSS — ein
Verlust hebt die Beendigung des Phasers bei der nächsten Ankunft stillschweigend
auf. Dieselbe Datenverlustklasse wie beim Fix für `arrive_and_deregister`;
beide festgeschrieben in
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — einmalige Herunterzähl-Barriere {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implementiert Debug
```

`wait_for_zero_timeout` iteriert über dem Prädikat unter dem Mutex und
berechnet `remaining_ns` in jeder Iteration gegen eine absolute monotone
Frist neu. Falsche Aufwecksignale (Spurious Wakes) müssen das Prädikat erneut
prüfen, anstatt ein Timeout zu melden. Siehe
`CountDownLatch.wait_for_zero_timeout` in `core/sync/barrier.vr`.

---

## `WaitGroup` — Aufgabenabschluss-Barriere nach Go-Vorbild {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // blockiert bis counter == 0
wg.try_wait() -> Bool                     // nicht-blockierend
wg.destroy();                             // Handle-Tabellen-Slot explizit freigeben
```

### Handle-Tabelle des Stufe-0-Interpreters {#tier-0-interpreter-handle-table}

Der Interpreter (`crates/verum_vbc/src/interpreter/waitgroup.rs`) stellt eine
thread-sichere Handle-Tabelle für `WaitGroup` bereit (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Die Tabelle vergibt bei
jedem `new()` frische, monoton steigende Handles, verwaltet den Zähler jeder
Gruppe unter einem `Mutex` und klemmt `done()` bei einem bereits geleerten
Zähler statt eines Unterlaufs.

### Methodendispatch für das Einfeld-Record `WaitGroup` {#single-field-record-add-intercept-removed}

Auch bei aktivem Unboxing von Einfeld-Records wird `WaitGroup.add(delta)` über
den eigenen Methodenrumpf von `WaitGroup` und `__waitgroup_add_raw` aufgelöst,
während `Add.add` von `Duration` separat über seinen Standardbibliotheksrumpf
und `time_duration_add` auflöst.

---

## `Send` und `Sync` {#send-and-sync}

Aus `core.base.protocols` importierte und von `core.sync` re-exportierte
Marker-Protokolle. `core/sync/mod.vr` stellt Implementierungen für Primitive,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`, `Mutex<T>`,
`Maybe<T>`, `Result<T, E>`, `AtomicInt` und `AtomicBool` unter den
entsprechenden Einschränkungen `T: Send` / `T: Send + Sync` bereit.
Asynchrone Message-Passing-Kanäle befinden sich in
[`core.async.channel`](/de/docs/stdlib/async#channels) (`Sender<T>` und
`Receiver<T>`), nicht in `core.sync`.

```verum
type Send is protocol {};      // Werte können zwischen Threads übertragen werden
type Sync is protocol {};      // &T kann zwischen Threads geteilt werden
```

### Tabelle zur automatischen Ableitung {#auto-derivation-table}

| Typ | `Send` wenn | `Sync` wenn |
|---|---|---|
| Primitive (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | immer | immer |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (die Sperre garantiert Exklusivität) |
| `Maybe<T>` / `Result<T, E>` | alle Elemente `Send` | alle Elemente `Send + Sync` |
| `AtomicInt` / `AtomicBool` | immer | immer |

### Abwählen der Ableitung {#opting-out}

```verum
// Sync in generischen Einschränkungen oder bedingten Protokollimplementierungen ausschließen:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prelude {#prelude}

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

Importieren Sie entweder das kuratierte Prelude, das vollständige `core.sync`-Dachmodul oder spezifische Submodul-Typen:

```verum
mount core.sync.prelude.*;                              // kuratierte Synchronisationstypen & Send/Sync-Marker
mount core.sync.*;                                      // Dachmodul-Re-Exporte
mount core.sync.once.OnceLock;                          // nur im Submodul (nicht im core.sync-Dachmodul)
mount core.sync.atomic.{SpinLock, FutexLock};           // Low-Level-Sperren nur im Submodul
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Querverweise {#cross-references}

- **[base → Cell/RefCell](/de/docs/stdlib/base)** — nicht thread-sichere Entsprechungen (Mutation ohne Sperren).
- **[async](/de/docs/stdlib/async)** — der Executor, der async-fähigen Sperren zugrunde liegt.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/de/docs/stdlib/runtime)** — Bootstrapping des globalen Laufzeitkontexts (verwendet `Once`).
