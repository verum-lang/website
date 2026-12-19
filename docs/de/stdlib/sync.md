---
sidebar_position: 2
title: sync
description: "Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — Primitive zur Thread-Synchronisation."
status: partial
status_detail: "Synchronisations-APIs verfügen nur über eine teilweise Backend-Abdeckung. Die Lebensdauer von Mutex-Guards ist in beiden Ausführungs-Backends noch unvollständig. Natives OnceLock unterstützt das Veröffentlichen und Lesen einer Ganzzahl aus konkurrierenden Threads unter macOS. Generische Initialisierer-Aufrufe und einige Wrapper, die einen entliehenen Record weiterreichen, werden nativ nur eingeschränkt unterstützt."
status_defects:
  - area: "MutexGuard"
    summary: "Der Interpreter kann melden, dass eine Sperre freigegeben wurde, während ihr Guard noch im Gültigkeitsbereich ist. Auch die native Bereinigung beim Verlassen des Gültigkeitsbereichs ist unvollständig."
  - area: "Condvar"
    summary: "Ein ThreadBuilder-Worker, der lock oder notify_one aufruft, kann während der Typprüfung abgelehnt werden. Native Guard-Bereinigung und zielspezifische Futex-Unterstützung schränken blockierendes Warten ein."
  - area: "OnceLock"
    summary: "Die native Kompilierung kann Aufrufe über einen generischen Initialisierer ablehnen. Ein Wrapper, der eine Referenz auf einen gespeicherten Record weiterreicht, kann fehlschlagen, wenn der Aufrufer ein Feld liest."
locale: "de"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/de/docs/stdlib/sync"
---

# `core.sync` — Synchronisationsprimitive {#core-sync-synchronisation-primitives}

Atomare Operationen, Sperrtypen, Bedingungsvariablen, Barrieren und
`Send`/`Sync`-Markerprotokolle.

| Datei | Inhalt |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), Alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Top-Level-Re-Exporte + `Send`/`Sync`-Markerprotokoll-Implementierungen + `prelude` |

Alle Sperren in diesem Modul sind **Futex-gestützt**: Bei Konkurrenz
(Contention) wird der Thread (oder Task auf asynchronen Runtimes)
geparkt, statt aktiv zu warten (Busy-Spinning).

## Modulstatus {#module-status}

Jedes `core.sync.*`-Modul trägt einen expliziten Konformitätsstatus —
derselbe Vertrag wie bei [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) und
[`core.time`](./time.md#module-status). Die Statuszeile ist die
Wahrheitstabelle über die öffentliche API des Moduls, die durch
`core-tests/sync/<module>/` für den Interpreter (Stufe 0) und natives
AOT (Stufe 1) getestet wird. Lesen Sie die Abdeckung jeder Zeile zusammen
mit den unten stehenden Backend-Einschränkungen; ein Interpreter-Ergebnis
ist keine Garantie für native Parität. Statusnamen folgen der
[gemeinsamen Konvention](./status-convention.md#status-keywords).

| Modul | Status | Konformitätssuite |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 Unit- + 14 Eigenschafts- + 10 Regressionstests. Paarweise Disjunktheit der 5 Varianten von `MemoryOrdering` + Injektivität des kanonischen Tokens von `name()` + `Eq`-Gesetze. Einthread-Round-Trip für `AtomicInt`/`AtomicBool` mit `load`/`store`/`fetch_add` in der Regressionssuite. Echte atomare Konkurrenz nach `vcs/specs/L2-standard/sync/atomic/` verschoben. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — Konstruktions- und Poison-Status-Prüfungen belegen nicht die Guard-Lebensdauer. Siehe die Backend-Einschränkungen unten. |
| `rwlock.vr` | **partial** | Der Quellcode definiert Schreiber-Präferenz, Poison-Wiederherstellung und getrennte Warteschlangen. Gleichzeitige Guard-Übergabe benötigt noch End-to-End-Laufzeitvalidierung. [RwLock-Audit](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 Unit- + 8 Eigenschafts- + 4 Regressionstests. Vollständiger sequenzieller Zyklus aus `try_acquire` / `release` / `try_acquire_many` / `release_many`. Dualer Zuwachs von `add_permits` (Kapazität UND Verfügbarkeit) + asymmetrisches Schrumpfen von `forget_permit` + `binary() ≡ new(1)` in der Regression verankert. Echte Konkurrenz auf L2. |
| `condvar.vr` | **partial** | Die öffentliche API unterstützt Prädikat-Warten, Timeouts und Guard-Wiederherstellung. Blockierende Zustellung weist die unten beschriebenen Interpreter- und nativen Einschränkungen auf. [Bedingungsvariable](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 Unit- + 8 Eigenschafts- + 8 Regressionstests, davon 15 mit `@ignore` (Audit § 3.1 sekundär — dieselbe Futex-FFI-Symbol-Lücke auf Stufe 0; `Phaser.register`/`terminate` und `CountDownLatch.count_down`-auf-Null berühren `futex_wait`/`wake`). Der aktive Pfad (`Barrier.new` + Accessoren + `BarrierWaitResult`-Form + `Default` + `Phaser.new` + atomare Accessoren + `CountDownLatch.new` + Fast-Path bei sofort entleertem Null-Zähler) vollständig GRÜN. Echte Multi-Thread-Rendezvous- + Futex-Pfade auf L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 Unit- + 7 Eigenschafts- + 4 Regressionstests. **§A in dieser Runde geschlossen**: Handle-Tabelle im Stufe-0-Interpreter unter `crates/verum_vbc/src/interpreter/waitgroup.rs` ersetzt wirkungslose No-op-Stubs. **§B in dieser Runde geschlossen**: Duration-voreingenommener `"add"`-Abfang auf `Int`-Empfängern unter `method_dispatch.rs:4059` entfernt — löste für jeden entpackten Einfeld-Record-Empfänger aus. Gleichzeitiges `wait()` + `done()` auf L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 Unit- + 11 Eigenschafts- + 6 Regressionstests. Paarweise Disjunktheitsmatrix der 4 Varianten von `OnceState` + kanonische Tokens von `name()` (`"New"` / `"InProgress"` / `"Done"` / `"Poisoned"`) + `Eq`-Reflexivität / -Ungleichheit. Echtes `Once.call_once` / `call_once_force` über mehrere Threads auf L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 Unit- + 8 Regressionstests. Top-Level-Re-Export-Auflösung + Äquivalenz zum direkten Submodul (`Mutex` / `RwLock` / `MemoryOrdering` / `OnceState` lösen über `core.sync.X` und `core.sync.<sub>.X` identisch auf) + Auflösung des kuratierten Preludes (`Mutex` / `MutexGuard` / `RwLock` / `AtomicInt` / `AtomicBool` / `Send` / `Sync`). |

Die Statustabelle ist die Laufzeitwahrheit, nicht die
`lifecycle`-Annotation der Datei: `lifecycle: Lifecycle.Theorem("v0.1")`
ist der *Spezifikations*-Lebenszyklus (was der Vertrag verspricht); die
obige Tabelle ist der *Implementierungs*-Lebenszyklus (was die Runtime
derzeit liefert). Wenn beide auseinanderlaufen, ist die Tabelle für
Aufrufer die maßgebliche Quelle.

---

## Atomics {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // Alias für atomare Kontexte
```

`MemoryOrdering` implementiert `name() -> Text` + `Display` + `Debug` +
`Eq` — nützlich für Zusicherungen auf Zustandsmaschinen:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomare Ganzzahltypen {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` und
`AtomicBool` stellen Operationen auf skalaren Werten bereit. Die
verfügbaren Operationen hängen vom Werttyp ab.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitweise
a.fetch_max(value, order) / fetch_min                   // monoton
a.get_mut() -> &mut V                                   // eindeutiger Zugriff
a.into_inner() -> V                                     // konsumierend
```

Auf einem `AtomicU16` geben `swap`, `fetch_add`, `fetch_sub`, `fetch_and`
und `fetch_or` den vorherigen 16-Bit-Wert zurück. Addition und Subtraktion
laufen modulo 65.536 über (Wrap-around). Ein erfolgreiches
`compare_exchange` liefert den vorherigen Wert in `Ok`. Ein
fehlgeschlagener Vergleich liefert den beobachteten Wert in `Err` und
lässt den Zähler unverändert. Jede Operation greift auf den adressierten
Zähler zu.

### Speicherbarriere {#memory-fence}

```verum
fence(order)              // eigenständige Barriere (mfence/lfence/sfence unter x86_64;
                          // dmb-Varianten unter aarch64)
compiler_fence(order)     // verhindert nur Compiler-Umordnung
```

### Leitfaden zur Speicherordnung {#ordering-guide}

| Ordnung | Wann verwenden |
|---|---|
| `Relaxed` | Zähler, Statistiken — keine Ordnung zwischen Threads erforderlich |
| `Acquire` | Laden, das vorherige `Release`-Schreibzugriffe sehen muss (Leseseite einer Sperre) |
| `Release` | Speichern, das vorherige Schreibzugriffe veröffentlicht (Schreibseite einer Sperre) |
| `AcqRel`  | Read-Modify-Write, das sowohl erwirbt (Acquire) als auch freigibt (Release) |
| `SeqCst`  | totale Ordnung über alle `SeqCst`-Operationen (am stärksten; im Zweifel verwenden) |

### Heap-Eigentümerschaft und atomare Zeiger {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` erzeugt einen leeren Adress-Slot. `Heap.new(value)`
erzeugt einen Eigentümer für den allokierten Wert.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` erwartet eine erwartete Adresse und eine
Ersatzadresse, beide vom Typ `&unsafe T`. Ein erfolgreicher Austausch
veröffentlicht die Adresse. Der Aufrufer muss die Allokation am Leben
halten, bis alle Leser fertig sind. Das Zurückgewinnen einer Allokation
über `Heap.from_raw(raw)` kann im Interpreter mit einer
Null-Dereferenzierung in `AllocationHeader.load_generation` fehlschlagen,
selbst wenn `raw` direkt aus `Heap.new(42).into_raw()` stammt.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // beratend — explizit (nicht panikgetrieben; siehe Audit §3.2)
m.clear_poison()
m.is_locked() -> Bool                    // Best-Effort

m.get_mut() -> LockResult<&mut T>        // eindeutige Ausleihe, ohne Sperre
m.into_inner() -> LockResult<T>          // konsumierend
```

`MutexGuard<T>` implementiert `Deref<Target=T>` + `DerefMut`. Sein
Vertrag besagt, die Sperre bis zum Drop des Guards zu halten und sie bei
der Zerstörung freizugeben.

**Bekannte Einschränkung:** Dieser Lebensdauervertrag ist in keinem der
beiden Backends bereits zuverlässig. Der Interpreter kann einen
entsperrten Mutex melden, während sein Guard noch im Gültigkeitsbereich
ist; die native Guard-Bereinigung kann beim Verlassen des
Gültigkeitsbereichs die Freigabe der Sperre versäumen. Verlassen Sie sich
nicht auf das folgende beabsichtigte Scope-Exit-Muster als verifizierte
Synchronisationsgarantie.

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // beabsichtigter Freigabepunkt; siehe Lebensdauereinschränkung oben
```

### Poisoning ist in Verum beratend {#poisoning-is-advisory-in-verum}

Anders als Rust führt Verum KEIN automatisches Poisoning bei einer Panik
während des Guard-Drops durch — die Sprache stellt noch kein Prädikat
„aktuell im Unwinding“ bereit. Aufrufer, die einen inkonsistenten Zustand
feststellen, während sie den Guard halten, MÜSSEN `mutex.poison()`
explizit aufrufen, bevor sie auslösen. Dokumentiert unter
`core/sync/mutex.vr:91-104`; verankert in [der Regressionssuite](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Mehrere Leser können die Sperre gemeinsam halten. Ein Schreiber benötigt
exklusiven Zugriff. Sobald ein Leser einen wartenden Schreiber in der
Warteschlange bemerkt, wartet er, bis er einen Guard erwerben kann, ohne
diesen Schreiber zu verzögern. Der letzte Leser weckt einen wartenden
Schreiber. Ein Schreiber gibt die Sperre frei und signalisiert beiden
Warteschlangen, sodass berechtigte Leser gemeinsam fortfahren können. Die
Planung (Scheduling) bestimmt, wie lange ein einzelner Schreiber wartet.

Eine erfolgreiche Erwerbung liefert einen Guard. Eine vergiftete
(poisoned) Erwerbung liefert einen Fehler, der den Guard enthält. Nutzen
Sie `into_inner()` auf dem Poison-Fehler, um den geschützten Wert zu
inspizieren oder zu reparieren. `try_read()` und `try_write()` geben bei
Konkurrenz `WouldBlock` zurück. [RwLock-Implementierung](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — einmalige Initialisierung {#once-one-time-initialisation}

`Once.call_once(f)` führt einen synchronen Initialisierer aus. Ein
Aufrufer, der während der Initialisierung eintrifft, wartet auf deren
Abschluss. Ein Aufrufer, der ein abgeschlossenes `Once` sieht, kehrt
sofort zurück. `state()` meldet `OnceState.New`, `InProgress`, `Done` oder
`Poisoned`.

Wenn der Initialisierer eine Panik auslöst, erhält der Aufrufer die Panik
und ein späteres `call_once` meldet, dass die Zelle vergiftet (poisoned)
ist. `call_once_force` kann eine vergiftete Zelle übernehmen und einen
Wiederherstellungs-Initialisierer ausführen. `try_call_once` akzeptiert
auch einen Initialisierer, der `Result` zurückgibt. Die Rückgabe von
`Err(e)` gibt den Fehler an den Aufrufer weiter und macht die Zelle für
einen weiteren Versuch verfügbar.

`OnceLock<T>` speichert den Wert, den der erfolgreiche Initialisierer
erzeugt hat. `get()` liefert `Maybe<&T>`. Verwenden Sie `get_or_init(f)`,
um den gespeicherten Wert auszuleihen oder ihn zuerst zu initialisieren.
Die Ausleihe muss enden, bevor `take(&mut self)` den Wert herausbewegt
und den Slot wieder verfügbar macht.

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

`set(value)` liefert `Ok(())`, wenn es den Wert einsetzt.
`try_get_or_set(value)` liefert `Ok(&T)` an den gewinnenden Aufrufer.
Beide geben den vom Aufrufer gelieferten Wert in `Err(value)` zurück,
wenn der Slot bereits initialisiert ist. `get_or_try_init(f)` lässt den
Slot verfügbar, wenn der Initialisierer einen Fehler zurückgibt. Nach der
Panik eines Initialisierers löscht exklusives `take()` das Poisoning.

Unter macOS können konkurrierende Aufrufe von `set` und `try_get_or_set`
eine Ganzzahl veröffentlichen, die jeder Thread anschließend über `get()`
liest. Die native Kompilierung kann weiterhin einen Aufruf über einen
generischen Initialisierer ablehnen. Das Weiterreichen eines entliehenen
Records durch einen Wrapper kann ebenfalls fehlschlagen, wenn der Aufrufer
ein Feld liest. [Runtime-Abdeckung](./runtime.md#submodule-status-overview)

---

## `Semaphore` — Zähl-Genehmigungen {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // Alias für new(1)

sem.acquire()                            // blockiert per Futex bis verfügbar
sem.try_acquire() -> Bool                // nicht-blockierend
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // auf nicht-negativ geklemmt
sem.max_permits() -> Int
sem.add_permits(n)                       // erhöht Kapazität UND Verfügbarkeit
sem.forget_permit()                      // verringert Kapazität dauerhaft
```

`SemaphoreGuard` gibt die gehaltenen Genehmigungen beim Drop frei.

### Begründung der Speicherordnung gegen verpasste Weckrufe {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` verwenden `Release`-Ordnung auf
`waiters.fetch_add`, damit die Registrierung des Wartenden mit dem
`Acquire`-Laden in `release()` / `release_many()` / `add_permits()`
synchronisiert (`synchronises-with`). Bei `Relaxed` könnte ein
gleichzeitiger Freigebender `waiters == 0` lesen, bevor das Inkrement des
Wartenden sichtbar wird, und das `futex_wake` überspringen. Siehe
`core/sync/semaphore.vr:78-87`.

---

## `Condvar` — Bedingungsvariable {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // bedingungslos — kein `if waiters > 0`-Gate
cv.notify_all()
cv.waiter_count() -> Int
```

Ein Wartender erstellt einen Schnappschuss einer 32-Bit-Sequenz, während
er den Mutex hält, gibt den Guard frei und parkt, falls die Sequenz noch
übereinstimmt. Jede Benachrichtigung erhöht die Sequenz vor dem Wecken
der Wartenden. Dies deckt auch einen Erzeuger ab, der den Prädikat-Mutex
vor der Benachrichtigung freigibt. `wait_while` prüft das Prädikat nach
jedem Aufwachen unter dem wiedererlangten Mutex.

`wait_timeout` gibt den wiedererlangten Guard und ein Timeout-Flag
zurück. Eine nicht-positive Dauer fordert ein sofortiges Wiedererlangen
an. Ein vergifteter Mutex liefert einen `PoisonError`, der den Guard und
das Timeout-Flag mitführt.

Der Interpreter vergleicht die Sequenz und registriert den Wartenden
unter einer gemeinsamen Warteschlangensperre. Das Wecken einer leeren
Adresse liefert null. Ein Broadcast erreicht nur Threads, die unter
dieser Adresse registriert sind. Ein `ThreadBuilder.spawn`-Callback, der
`Mutex.lock` oder `Condvar.notify_one` aufruft, kann abgelehnt werden,
weil dem Compiler der Nachweis synchroner Eigenschaften für die
importierte Methode fehlt. Das native Blockieren hängt außerdem von der
Guard-Bereinigung und der Futex-Implementierung des Ziels ab. Der native
Futex-Emitter erzeugt Darwin-Operationen, ohne das Zielbetriebssystem
auszuwählen. [Interpreter-Parking-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Native Futex-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` nimmt
// entgegen, was auch immer geschützt werden soll. Es gibt kein bloßes `Queue`
// in der Bibliothek — `Deque` ist die doppelseitige Variante.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Erzeuger
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Verbraucher
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: vorne, nicht hinten
}
```

---

## `Barrier` — N-Thread-Rendezvous {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: genau einer pro Synchronisation
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // näherungsweise
barrier.generation() -> Int               // steigt bei jedem Durchlauf
```

`Barrier` ist wiederverwendbar — `generation` wird jedes Mal erhöht,
wenn alle N Threads eingetroffen sind, und die Barriere setzt sich für
den nächsten Durchgang zurück.

### `Phaser` — wiederverwendbare, wachsende, beendbare Barriere {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // liefert aktuelle Phase
phaser.arrive_and_await() -> Int          // liefert soeben abgeschlossene Phase
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Gepackte Zustandskodierung** (siehe `core/sync/barrier.vr:262-298`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 Bit = ~1,07 Milliarden Phasen)
Bit  62:    terminated
Bit  63:    UNBENUTZT (Vorzeichenbit — trug historisch terminated, was
            die Phasendekodierung durch arithmetischen Rechts-Shift
            stillschweigend verfälschte; das Flag liegt nun auf Bit 62)
```

Der Phasenfortschritt unter gleichzeitigem `register` / `arrive_and_await`
nutzt eine CAS-Schleife, die `TERMINATED_BIT` bewahren MUSS — geht es
verloren, hebt dies die Beendigung des Phasers bei der nächsten Ankunft
stillschweigend wieder auf. Dieselbe Datenverlustklasse wie beim
`arrive_and_deregister`-Fix; beide verankert in
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — einmalige Herunterzähl-Barriere {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` schleift über das Prädikat unter dem Mutex und
berechnet in jeder Iteration `remaining_ns` gegen eine absolute monotone
Frist neu. Fehlauslösungen (Spurious Wakeups) müssen das Prädikat erneut
prüfen, statt einen Timeout zu melden. Siehe
`core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — Task-Abschluss-Barriere im Go-Stil {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // blockiert bis Zähler == 0
wg.try_wait() -> Bool                     // nicht-blockierend
```

### Handle-Tabelle im Stufe-0-Interpreter {#tier-0-interpreter-handle-table}

Der Interpreter unter `crates/verum_vbc/src/interpreter/waitgroup.rs`
stellt eine echte, threadsichere Handle-Tabelle für `WaitGroup` bereit.
Vor der Behebung waren die Intrinsiken (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`) wirkungslose
No-op-Stubs, die immer `0`/`1` zurückgaben — jeder Konformitätstest
lief stillschweigend gegen einen falschen Zählerstand durch (`try_wait`
lieferte sogar bei einer nicht entleerten Gruppe `true`). Die
Handle-Tabelle vergibt bei jedem `new()` frische, monoton steigende
Handles, verfolgt einen Zähler pro `WaitGroup` unter einem `Mutex` und
klemmt `done()` bei einem bereits entleerten Zähler (statt zu
unterlaufen).

### `"add"`-Abfang für Einfeld-Records entfernt {#single-field-record-add-intercept-removed}

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
enthielt einen Duration-voreingenommenen `"add"`-Abfang, der für jeden
`is_int()`-Empfänger auslöste und `v + other` berechnete. In Verbindung
mit Verums Entpackungs-Optimierung für Einfeld-Records führte dies dazu,
dass `WaitGroup { handle: Int }.add(delta)` den Aufruf des
zugrundeliegenden Intrinsiks `__waitgroup_add_raw` stillschweigend
verwarf und stattdessen ein bloßes `handle + delta` zurückgab — was
jeden Konformitätstest beschädigte, der eine Zählererhöhung erwartete.
Der Abfang wurde entfernt; `Add.add` von `Duration` dispatcht weiterhin
über seinen Verum-seitigen Rumpf + das Intrinsik `time_duration_add`.
Dieselbe Defektfläche wie im
[Duration-Record-Entpackungs-Audit](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` und `Sync` {#send-and-sync}

Markerprotokolle, importiert aus `core.base.protocols`. Automatisch
abgeleitet für Primitive, `Heap<T>`, `Shared<T>`, `List<T>`,
`Map<K,V>`, `Set<T>`, `Channel<T>`, `Mutex<T>`, `Maybe<T>`,
`Result<T,E>`, `AtomicInt`, `AtomicBool` unter den entsprechenden
Einschränkungen `T: Send` / `T: Send + Sync`.

```verum
type Send is protocol {};      // Werte können über Threads hinweg übertragen werden
type Sync is protocol {};      // &T kann über Threads hinweg geteilt werden
```

### Tabelle der automatischen Ableitung {#auto-derivation-table}

| Typ | `Send` wenn | `Sync` wenn |
|---|---|---|
| Primitive (Int / Float / Bool / Byte / Char / Text) | immer | immer |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (die Sperre garantiert Exklusivität) |
| `Maybe<T>` / `Result<T, E>` | alle Mitglieder `Send` | alle Mitglieder `Send + Sync` |
| `AtomicInt` / `AtomicBool` | immer | immer |

### Abwählen (Opt-out) {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // in einer generischen Schranke
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Prelude {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

In Ihre Datei einbinden mit:

```verum
mount core.sync.*;              // kein `prelude`-Submodul — `mod.vr`
                                // re-exportiert 35 Namen direkt
```

---

## Querverweise {#cross-references}

- **[base → Cell/RefCell](/de/docs/stdlib/base)** — nicht-threadsichere Entsprechungen (Mutation ohne Sperre).
- **[async](/de/docs/stdlib/async)** — der Executor, der async-fähige Sperren trägt.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/de/docs/stdlib/runtime)** — Bootstrapping des globalen Laufzeitkontexts (verwendet `Once`).
