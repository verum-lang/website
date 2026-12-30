---
sidebar_position: 1
title: async
description: Futures, Tasks, Kanäle, Streams, Timer, Nursery, Select, Parallel.
status: partial
status_detail: "Die Konformitätsabdeckung variiert je nach API und Backend. Einige asynchrone Programme lassen sich nativ kompilieren und ausführen, was jedoch keine Parität für jeden Executor-, Frist-, Abbruch- oder Bereinigungspfad belegt. Die auf dieser Seite vorgeschriebene LocalExecutor-Sequenz löst eine Panic aus, sobald ein Task abzuarbeiten ist, und auch block_on schlägt fehl; spawn zusammen mit dem Awaiten des Handles funktioniert — siehe den Abschnitt LocalExecutor."
locale: "de"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/de/docs/stdlib/async"
---

# `core.async` — Asynchrone Ausführung {#core-async-asynchronous-execution}

**Backend-Prüfungen:** HTTP-Prüfungen im Interpreter decken binäre
Antworten, Header-Fristen, den Abbruch vor dem Lesen sowie eine
Gesamtfrist über langsam eintreffende Header hinweg ab. Derselbe vollständige
HTTP-Pfad verfügt über keine native AOT-Validierung. Native Prüfungen decken erfolgreiche
Eager-Handler, typisierte Fehler und abgefangene Panics ab; sie belegen weder
die allgemeine Abbruch- noch die Ressourcenbereinigungskorrektheit. Siehe
[Eager-Async-Auswertung](/de/docs/language/async-concurrency#async-functions)
und [Guard-Lebensdauer](/de/docs/language/async-concurrency#mutex-rwlock).

Vollständiges Async-Toolkit in **Ring 3 (`runtime`)**: `Future`-Protokoll,
Executoren, Kanäle, asynchrone Streams, Timer und Intervalle, strukturierte
Nebenläufigkeit (`nursery`), Racing (`select`), asynchrone E/A-Protokolle,
Panic-Grenzen, Diagnosefunktionen, Circuit Breaker, Retry-Richtlinien und
parallele Hilfsfunktionen.

## Ein Async-Primitiv wählen {#choosing-an-async-primitive}

Beginnen Sie mit dem High-Level-Primitiv, das zu Ihrem Koordinationsmuster passt; greifen Sie auf `Poll<T>` und `Waker` weiter unten nur dann zurück, wenn Sie eigene Futures oder Streams implementieren.

| Bedarf | Verwenden | Modul |
|---|---|---|
| Einzelne asynchrone Operation | `async fn` + `.await` | Sprach-Builtin + `core.async.future` |
| Nebenläufige Kind-Tasks an einen Scope gebunden | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Losgelöster Hintergrund-Task | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Punkt-zu-Punkt-Nachrichtenübermittlung (MPSC / begrenzt) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Eins-zu-viele-Fan-out-Ereignisse | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Mehrere asynchrone Zweige gegeneinander antreten lassen | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Asynchrone Wertefolge | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Gleichzeitige Operationen begrenzen | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Schlafen, Timeout oder periodischer Tick | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Panics innerhalb eines expliziten Futures isolieren | `panic_safe(future)` | `core.async.panic_fence` |

## Schnellstart {#quick-start}

Schreiben Sie `async fn` und `.await` direkt oder setzen Sie typisierte `Poll<T>`-Zustandsautomaten zusammen, wenn Sie eigene Futures implementieren:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Modulstatus {#module-status}

Jedes `core.async.*`-Modul trägt einen expliziten Konformitätsstatus, der die
gemessene Abdeckung und den Backend-Umfang jeder API-Oberfläche beschreibt.
Der Status ist die Wahrheitstabelle über die API-Oberfläche
des Moduls, wie sie von `core-tests/async/<module>/` sowohl unter
`verum test --interp` (Stufe 0 VBC-Interpreter) als auch unter
`verum test --aot` (Stufe 1 LLVM AOT, `--test-threads 1`) geprüft wird.

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, zuzüglich des Abdeckungsniveaus, das das Konformitätsinventar für die höchste Einstufung vorgibt: algebraische Gesetze durch Property-Tests abgesichert, modulübergreifende Stdlib-Integration verifiziert und die Audit-Befunde des Moduls umgesetzt oder weitergeleitet. Vollständigkeit erfordert zudem End-to-End-Prüfungen sowohl im Interpreter als auch im nativen AOT-Backend; **stable** allein impliziert dies nicht. |
| **stable** | Die abgedeckte Suite besteht im Interpreter. Native Abdeckung muss gesondert angegeben werden; dieser Status begründet keine Backend-Parität. Siehe die [gemeinsame Statuskonvention](./status-convention.md#status-keywords). |
| **partial** | Nur eine Teilmenge der API verfügt über gemessene Abdeckung. Konsultieren Sie vor der Verwendung die Backend-spezifischen Einschränkungen; ein einzelner bestandener oder nicht ignorierter Test ist für sich genommen keine Garantie für Produktionssicherheit. |
| **regression-only** | Das Modul ist durch vorgelagerte Stdlib- oder Sprachdefekte blockiert. Tests der öffentlichen API bestehen nicht; lediglich mit `@ignore` markierte Regressionstests halten die bekannten Fehlerformen fest. In der Produktion meiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul ist nicht durch die Konformitätssuite `core-tests/` geführt; konsultieren Sie die Quelldeklarationen für Laufzeitdetails. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul nicht ausgeführt, sodass nichts in dieser Zeile eine Messung darstellt. Zu unterscheiden von **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber im Konformitätsinventar ist kein Ergebnis aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — Unit-, Property-, Integrations- und Regressions-als-Leitplanke-Suiten decken die Zwei-Zustands-Algebra ab. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` vergleicht die Datenadresse und die beiden Wake-Callbacks. Ein Klon gilt als gleich zu seiner Quelle. Zwei unabhängig erzeugte `noop_waker()`-Werte können im Interpreter als ungleich verglichen werden. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — Konstruktion, `SelectResult`-Varianten und `Maybe`-Interoperabilität. Selbsttreibende Futures können einen besessenen Wert oder eine für den Aufrufer gehaltene Referenz zurückgeben. Generisches `join` und `select` unterliegen zusätzlichen Eigentumsbeschränkungen. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy`-Varianten, Match-Abdeckung sowie die von `random_u64` gestützten Jitter-Verzögerungsgeneratoren von `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) bestehen unter `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — Task-Identitäten und die Join-Fehler-Algebra sind gezielt abgedeckt; vollständige Scheduler-Ausführung bleibt durch die Laufzeitintegration begrenzt. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState`-Lebenszyklusvarianten, Partitionierung, Klassifizierung von Endzuständen und `List`-Histogramme. Reines Datentyp-Modul — keine Laufzeitabhängigkeit. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — ein wartender Beobachter kann seinen Waker ersetzen oder sich beim Drop abmelden. Ein Abbruch weckt registrierte Beobachter und veröffentlicht den Grund, bevor Callbacks aufgerufen werden. |
| `channel.vr`       | **partial** | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — Varianten-Algebra von `TrySendError` und `TryRecvError`, Payload-Wiederherstellung und Klassifizierung von Wiederholungssignalen. |
| `broadcast.vr`     | **partial** | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` und `Maybe`-Interoperabilität. |
| `select.vr`        | **partial** | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` und Buchführung über Race-Ergebnisse. |
| `nursery.vr`       | **partial** | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior`-Richtlinien sowie Prioritäts- und Schweregradsortierung. |
| `spawn_config.vr`  | **partial** | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, `Priority`-Sortierung und Neustart-Klassifizierung. |
| `spawn_with.vr`    | **partial** | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — Lebenszyklus des `CircuitState`-Breakers (`Closed` → `Open` → `HalfOpen` → `Closed`) und Versuchsklassifizierung. |
| `executor.vr`      | **partial** (Konfigurationsoberfläche) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — die Konfigurationsoberfläche besteht unter `--interp`: `RuntimeBuilder`-Konstruktion, seine Setter und vollständige Builder-Ketten, die `AsyncRuntimeConfig`-Voreinstellungen (`default` / `cpu_bound` / `io_bound`) sowie deren Setter-Oberfläche, Sammelcontainer von Buildern und die algebraischen Gesetze, denen die Voreinstellungen gehorchen. Live-Roundtrips mit `block_on(future)` verfügen über keine Parität der nativen Laufzeitumgebung. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken die `size_hint`-Gesetze an den Grenzen `empty` / `once` / `repeat`, die Endgültigkeit der Erschöpfung in Poll-Schleifen, generatorgesteuerte Beendigung über `stream_from_fn`, das Leeren einer `List` über einen manuellen Poll-Treiber sowie das Klonen generischer Elemente ab. Die Abdeckung verketteter Adapter (`map` / `filter` / `take` übereinander) bleibt beim Dispatch über eingeschränkte `implement`-Blöcke partiell. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — laufzeitgebunden; erfordert Abdeckung durch die Executor-Testumgebung |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — die Konstruktionsoberfläche für `Sleep`, `SleepUntil` und `Delay`, die Unterscheidung zwischen sofortigem und erstem Tick bei `TimerInterval`, Zustandsautomaten-Roundtrips für Debounce und Throttle, Zurückweisung eines nicht-monotonen `Instant`, Zurücksetzen und erneutes Erwerben über repräsentative Intervalle sowie `TimeoutError`-Gleichheit. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — Drift-Kompensation von blockierendem `Interval.tick()`, `AsyncInterval`-Konstruktoren, `reset()` und Begrenzung negativer Perioden; Live-Polling von `AsyncInterval`-Streams erfordert einen aktiven Executor. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` und besessenes `WriteFuture<W>`-Polling über ausstehenden Zustand, Teilfortschritt, `WriteZero` und E/A-Fehler hinweg. |
| `parallel.vr` | **partial** (Interpreter) | Die Collection-Hilfsfunktionen verarbeiten Elemente der Reihe nach. Der Interpreter unterstützt besessene Captures und lehnt veränderliche Stack-Captures in einem Visitor ab. [Collection-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (Interpreter) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — umschließt ein explizites Future mit `panic_safe(future)`. Ein wartender Poll kann wiederholt werden. Ein bereiter Poll liefert `Result.Ok(value)`, und eine Panic während des inneren Polls liefert `Result.Err(info)` mit seiner Nachricht und optionalem Ort. Beide Ergebnisse schließen das Fence ab. Ein erneutes Pollen löst eine Panic aus. Das Fence behält sein inneres Future bis zum Drop des Fence, sodass ein bereiter Wert es ausleihen kann. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — warteschlangenbasierter Erwerb, Abbruch, Permit-Rückgabe und Schließen. |
| `async_iterator.vr`| **complete** (Protokolloberfläche) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — Unit-, Property-, Integrations- und Regressionssuiten bestehen im Interpreter. Deckt das Einbinden von `AsyncIterator` und `IntoAsyncIterator`, protokollgebundene Generics (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), die Blanket-Selbstkonvertierung für `IntoAsyncIterator`, die Projektion assoziierter Typen `B.IntoAsyncIter` an Funktionsgrenzen sowie Roundtrip-Signaturen für `List<A: AsyncIterator>` ab. Eine Blanket-Implementierung `Stream`→`AsyncIterator` wird nicht bereitgestellt; jeder `Stream`-artige Typ trägt seine eigene direkte `AsyncIterator`-Implementierung in seinem besitzenden Modul. |
| `intrinsics.vr`    | **partial**  | [Polling-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) decken bereite Payloads, ein wartendes Future und vom Aufrufer bereitgestellte Wake-Benachrichtigungen ab. Die Spawn- und Sleep-Operationen erfordern einen konfigurierten Executor. |

### Backend-Abdeckung {#backend-coverage}

Ein einfaches Eager-Async-Programm kompiliert zu einer nativen ausführbaren Datei:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` erzeugt eine native Binärdatei, deren aufgezeichnete Ausgabe
`async=42` lautet. Diese Kontrolle belegt grundlegende Eager-Async-Ausführung,
jedoch keine vollständige Executor- oder Ressourcenbereinigungskorrektheit.

Ein erworbenes Semaphor-Permit belegt einen Slot. Sowohl explizite Freigabe
als auch das Verlassen des Gültigkeitsbereichs geben diesen Slot einmal zurück.
Wartende erwerben in Warteschlangenreihenfolge. Wird ein benachrichtigter
Wartender verworfen, bevor er das Permit übernimmt, wird der nächste aktive
Wartende geweckt. Das Schließen des Semaphors weckt wartende Erwerber mit
`SemaphoreError.Closed`.

## `Poll<T>` — die Zwei-Zustands-Algebra {#poll-the-two-state-algebra}

> **Status: partial.**
> Abgedeckt durch Unit-, Property-, Integrations- und
> Regressions-als-Leitplanke-Suiten im Interpreter (`--interp`) und AOT
> (`--aot --test-threads 1`).
> Deckt die `Functor`-artigen Gesetze (Identität, Komposition, `Pending` als
> absorbierendes Element), den `Maybe`-Isomorphismus-Roundtrip sowie die
> Protokolle `Eq` / `Clone` / `Default` über eine repräsentative `Int`-Payload-Domäne ab.
> Konformitätssuite:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Die grundlegende Poll-Zustands-Algebra. Jede asynchrone Oberfläche in der
Stdlib (`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`,
Abbruchprüfungen, …) gibt `Poll<T>` als ihr Abschluss-Signal auf dem Hot Path
zurück.

```verum
public type Poll<T> is
    | Ready(T)      // Berechnung mit Wert abgeschlossen
    | Pending;      // unvollständig — der Aufrufer muss erneut pollen
```

### Prädikate {#predicates}

```verum
p.is_ready() -> Bool         // O(1), geinlined
p.is_pending() -> Bool       // O(1), geinlined; is_ready ⊕ is_pending = true ∀ p
```

### Funktor-Map {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` ist das absorbierende Element: `Pending.map(f) == Pending` für jedes
`f`; die Closure wird niemals aufgerufen. `Ready(t).map(f)` materialisiert
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Extraktion {#extraction}

```verum
p.unwrap(self)            -> T                  // löst Panic aus, falls Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` ist die kanonische Brücke zu `Maybe<T>`: `Ready(t) ↔ Some(t)`
und `Pending ↔ None`. Die Gegenrichtung ist die unten stehende
`From<Maybe<T>>`-Implementierung; beide zusammen bilden auf der beobachtbaren
Oberfläche einen strukturellen Isomorphismus zwischen `Poll<T>` und `Maybe<T>`.

### Konvertierungen {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Konstruktion von `Poll.Ready`.** Es wird ausschließlich `From<Maybe<T>> for Poll<T>`
> bereitgestellt, sodass die Konvertierung aus `Maybe<U>` niemals mit einer generischen
> Blanket-Implementierung `From<T>` überlappt. Schreiben Sie direkt `Poll.Ready(value)`,
> um einen konkreten Wert einzupacken; das ist explizit, eindeutig und wird direkt auf
> den Variantenkonstruktor abgesenkt.

### `Poll<Result<T, E>>` — Async-Result-Komposition {#poll-async-result-composition}

`map_ok` / `map_err` liegen auf der Form `Poll<Result<T, E>>`, sodass
asynchrone Funktionen mit dem `Output` `Result<T, E>` ohne Zwischen-Destrukturierung
komponiert werden können.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Kurzform für Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Kurzform für Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` bleibt auf beiden Zweigen das absorbierende Element:
`Pending.map_ok(f) == Pending` und `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (kein erneutes Einpacken);
symmetrisch für `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Protokollimplementierungen {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // strukturell auf Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Algebraische Gesetze {#algebraic-laws}

Alle durch `core-tests/async/poll/property_test.vr` festgeschrieben:

| Gesetz | Aussage |
|---|---|
| **Funktor-Identität** | `p.map(\|x\| x) == p` |
| **Funktor-Komposition** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbiert map** | `Pending.map(f) == Pending` |
| **Maybe-Roundtrip** | `Poll.from(p.ready()) == p` |
| **Result-Zweigerhalt** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; symmetrisch für `map_err` |
| **Eq reflexiv / symmetrisch / transitiv** | Standard-Gleichheitsgesetze auf dem Zwei-Varianten-Träger |
| **Default-Invarianz** | `Poll.default() = Pending` für jeden Payload-Typ |

### Pattern Matching {#pattern-matching}

`Poll<T>` ist über zwei Zweige erschöpfend; für die gängigen zusammengesetzten
Muster verschachteln Sie mit `Maybe` oder `Result`:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future`-Protokoll {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` ruft seinen Callback einmal auf, sobald das Eingabe-Future
`Ready` liefert. Liefert beispielsweise `reading` zweimal `Pending` und danach
`Ready(41)`, und addiert `adjust` den Wert `32` auf eine Ganzzahl, dann gibt
`reading.map(adjust).await` den Wert `73` zurück.

`FutureExt.block()` konsumiert das Future und pollt es mit einem No-op-Waker.
Nach `Pending` gibt es den aktuellen Thread frei und pollt erneut. Verwenden Sie
es für Futures, die bei aufeinanderfolgenden Polls Fortschritt erzielen.
Verwenden Sie die Async-Laufzeit für Futures, die ein I/O-Ereignis, einen Timer
oder einen Kanal zum Aufwecken benötigen.

Ein Future kann eine von seinem Aufrufer bereitgestellte Referenz zurückgeben.
Beispielsweise kann ein Future, das `source: &Int` hält, `Pending` zurückgeben,
während es ein `Bool`-Feld aktualisiert, und dann `Poll.Ready(self.source)`
liefern. Der Aufrufer muss die ursprüngliche Ganzzahl am Leben halten, solange
er das Ergebnis verwendet. Eine Referenz auf ein eigenes Feld des konsumierten
Futures oder auf den temporären Polling-Kontext kann `block()` nicht verlassen.

Wenn ein konkretes Future eine vom Aufrufer bereitgestellte Referenz
zurückgibt, bewahrt `.await` die Lebensdauer dieser Referenz über `Pending` und
`Ready` hinweg. Wenn `poll` `&self.value` zurückgibt, halten Sie das Future in
einer lokalen Bindung. Verwenden Sie die Referenz, bevor Sie das Future erneut
pollen oder verändern.

Im Interpreter wird ein temporäres Future beim Awaiten einmal gedroppt, sobald
das Polling `Ready` zurückgibt oder eine Ausnahme wirft. Der Aufrufer erhält
den ursprünglichen geworfenen Wert. Das Awaiten eines benannten Futures hält
dieses am Leben, bis sein Eigentümer es droppt.

Das Awaiten eines Parameters vom Typ `F: Future` ruft dessen ausgewählte
`poll`-Methode auf. Eine generische asynchrone Funktion kann das Future
weiterreichen und `F.Output` zurückgeben. Bei einem Ergebnis, das einen Wert
des Aufrufers ausleiht, muss dieser Wert bis zur letzten Verwendung des
Ergebnisses am Leben bleiben. Im nativen Code kann das Dereferenzieren einer
von einem `select`-Zweig erfassten Referenz deren Adresse zurückgeben.

Eine generische Funktion kann offenlegen, welches Future sie awaited.
Beispielsweise kann `async fn finish<F: Future>(job: F) -> F.Output { job.await }`
importiert und mit einem Future aufgerufen werden, das eine vom Aufrufer
bereitgestellte Referenz zurückgibt. Der Aufrufer benötigt den Nachweis, dass
das ausgewählte `poll` diese Referenz zurückgibt. Ein Ergebnis, das in das
konsumierte Future oder dessen temporären Polling-Kontext zeigt, erhält `E312`.
Eine Funktion, die lediglich einen separaten Fallback-Wert zurückgibt, kann
dasselbe Future annehmen, ohne es zu pollen.

Eine importierte Implementierung, deren Archiv nur die Deklaration von `poll`
bereitstellt, kann für ein Referenzergebnis `E312` auslösen — einschließlich
eines Ergebnisses, das von `Poll.Ready(self.source)` zurückgegeben wird. Der
Checker benötigt den Ursprung dieser Referenz.

### Fabriken {#factories}

```verum
ready(value) -> ReadyFuture<T>             // sofort abgeschlossen
pending<T>() -> PendingFuture<T>         // schließt niemals ab
lazy(|| compute()) -> Lazy<F, T>           // verzögerte Closure
```

### Kombinatoren (auch auf `FutureExt` verfügbar) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // für Kind-Futures mit Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // Fail-Fast bei Err
select(fut1, fut2)             -> Select2                 // das zuerst abgeschlossene gewinnt
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // Gewinner; Verlierer abgebrochen
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` pollt die Futures in Eingabereihenfolge, bis
eines bereit ist. Sein `value` und der nullbasierte `index` identifizieren den
Gewinner. Die Liste `remaining` überträgt die übrigen Futures in ihrer
ursprünglichen Reihenfolge an den Aufrufer. Eine leere Eingabe liefert
`SelectError.EmptyInput`.

`core.async.select.try_first` awaited jedes Future in Eingabereihenfolge, bis
eines erfolgreich ist. Es gibt diesen Wert zurück und gibt die nicht gepollten
Futures frei. Schlägt jedes Future fehl, liefert es `TryFirstError.LastError`
mit dem letzten Fehler. Eine leere Eingabe liefert
`TryFirstError.EmptyInput`.

`try_join_all(futures).await` pollt die Kind-Futures in Eingabereihenfolge.
Liefert ein Kind-Future einen Fehler, gibt der Aufruf diesen Fehler sofort
zurück und gibt die übrigen Kind-Futures frei. Bei Erfolg erscheinen die Werte
in Eingabereihenfolge, selbst wenn spätere Kind-Futures zuerst abschließen.
Eine leere Eingabe ist mit einer leeren Liste erfolgreich.

`join(left, right).await` bewahrt die Reihenfolge der beiden Eingaben. Gibt
jedes Kind eine vom Aufrufer bereitgestellte Referenz zurück, enthält das Paar
diese beiden Referenzen. Beide Referenzen zeigen weiterhin auf die
ursprünglichen Ganzzahlen. Beispielsweise ergibt das Dereferenzieren der
Ergebnisse für Eingaben, die auf `41` und `32` verweisen, eine Summe von `73`.

Ein wartender Poll hält beide Kind-Futures am Leben. Schließen beide beim
nächsten Poll ab, gibt `join` ihre Ausgaben zurück und gibt jedes Kind-Future
einmal frei. Wenn bei `select` das linke Kind noch wartet und das rechte Kind
`73` zurückgibt, lautet das Ergebnis `SelectResult.Right(73)`. Beide
Kind-Futures sind freigegeben, sobald dieser Poll zurückkehrt.

`core.async.future.select(left, right).await` pollt zuerst das linke Kind.
Sind beide bereit, gibt es `SelectResult.Left` zurück und droppt das rechte
Kind. Das gewinnende Kind kann eine Referenz auf einen vom Aufrufer besessenen
Wert zurückgeben. Jedes Kind muss Referenzen auf seine eigenen Felder und auf
den Polling-Kontext innerhalb seines Polls belassen. Kann der Checker diese
Lebensdauer nicht nachweisen, erhält der Aufruf `E312`.

---

## Tasks {#tasks}

Die Task-APIs sind in
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)
deklariert. Beziehen Sie eine `TaskId` über `Task.id()`, `JoinHandle.id()`
oder `TaskId.new()` (ihr Feld `public id: Int` ist direkt oder über `as_int()`
lesbar) und vergleichen oder hashen Sie Bezeichner über `PartialEq`, `Eq`,
`Hash` und `Debug`. `JoinError` implementiert `PartialEq`, `Eq`, `Debug` und
`Display`; seine Varianten sind `Cancelled` und `Panicked`.

| Operation | Ergebnis / Verhalten |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` für das übergebene Future |
| `spawn_blocking(f)` | `JoinHandle<T>` für eine blockierende Funktion mit Rückgabetyp `T` |
| `spawn_detached(future)` | Startet einen Task ohne Join-Handle |
| `yield_now()` | `YieldNow`, ein kooperatives Scheduling-Future |
| `h.cancel()` | Fordert den Abbruch eines `JoinHandle` an |
| `h.detach()` | Löst das Handle ab, sodass der Task unabhängig weiterläuft |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` über die `Future`-Implementierung des Handles |

Ein blockierender Callback kann einen besessenen Wert an seinen Worker
übertragen. Übergeben Sie eine benannte synchrone Funktion oder direkt eine
`move`-Closure an `spawn_blocking`. Die erfassten Werte sowie das Ergebnis
müssen `Send` implementieren. Besitzt beispielsweise `input` einen
`Send`-Record mit `n` gleich `74`, dann erzeugt
`spawn_blocking(move || { input.n + 3 })` ein Handle, das mit `Result.Ok(77)`
abschließt. Das Erfassen einer Referenz auf eine lokale Variable des Aufrufers
schlägt bei der Transferprüfung fehl.

Seine `Future`-Implementierung fügt das Join-Ergebnis hinzu: Für einen Task,
dessen `T` gleich `Result<Value, WorkError>` ist, lautet sein `Output`
`Result<Result<Value, WorkError>, JoinError>`. Ein Anwendungsfehler und ein
Join-Fehler liegen auf unterschiedlichen Ebenen; `Cancelled` und `Panicked`
besitzen keine Payload.

**Bekannte Einschränkung:** Das Schlüsselwort `spawn` besitzt auch einen
Compiler-Task-Handle-Pfad, der das Ergebnis des Task-Rumpfes direkt liefert.
Die Methoden des Bibliotheks-Records und `Future.Output` dürfen nicht für jedes
Schlüsselwort-Handle vorausgesetzt oder durch Hinzufügen einer Annotation
vorausgesetzt werden. Siehe
[Task-Abschlussverträge](/de/docs/cookbook/async-basics#task-results-and-join-errors),
bevor Sie Handles in einer Collection oder einem generischen Wrapper speichern.

### `JoinSet<T>` — dynamische Task-Sammlung {#joinset-dynamic-task-collection}

Binden Sie `JoinSet` explizit aus `core.async.task` ein (das Wurzelmodul `core.async` re-exportiert es nicht):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` IST das Future — `implement<T> Future for JoinSet<T>`
// mit `Output = Result<T, JoinError>`. Das Awaiten liefert den ERSTEN
// abgeschlossenen Task und entfernt ihn aus der Menge, sodass die
// Schleifenbedingung Leerheit ist. Es gibt kein `join_next`.
// Bietet außerdem `len()`, `cancel_all()` und `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // keine Payload
    }
}
```

---

## Kanäle {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Jeder Endpunkt ist affin. Das Verschieben eines Senders in einen Record
überträgt diesen Sender auf den Record. Rufen Sie `tx.clone()` auf, wenn zwei
Eigentümer senden müssen. Das Droppen eines Senders lässt seine Peers verbunden.
Nachdem der letzte Sender gedroppt wurde, kann der Empfänger noch eingereihte
Nachrichten leeren; danach meldet `try_recv()` `TryRecvError.Disconnected`.
Das Droppen des Empfängers bewirkt, dass `try_send(value)` den ungesendeten
Wert in `TrySendError.Disconnected(value)` zurückgibt.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // unbegrenzt (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // Alias in `core.async.channel`
bounded_channel<T>(cap)                                 // Alias in `core.async.channel`

// Synchrone API
tx.send(value)  -> Result<(), SendError<T>>               // blockiert (Futex), wenn begrenzt voll
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // mit Frist

// Asynchrone API — awaitbar mit Waker-basiertem Rückstau
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; schließt beim Schließen ab

// Inspektion
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Empfänger (implementiert auch Future<Output = Maybe<T>> und AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // synchron blockierend
rx.recv_fut() -> RecvFut<T>                               // explizites asynchrones Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // Batch-Leerung in buf unter einer Sperre
rx.recv_batch(max) -> List<T>                             // Batch-Leerung mit Rückgabe von List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implementiert Stream<Item = T> — funktioniert mit `for await msg in rx { ... }`
// und allen StreamExt-Kombinatoren (map, filter, take usw.).
```

### Asynchroner Rückstau {#async-backpressure}

Der Sende-Endpunkt kann geklont werden. Der Empfangs-Endpunkt hat einen
Eigentümer und kann verschoben werden. Ein begrenzter Kanal akzeptiert
`send_async(value)` sofort, sobald Platz vorhanden ist. Ein bereites Senden
schließt ab, ohne seinen Waker zu klonen. Ist die Warteschlange voll,
registriert das Polling den Waker des Senders. Wird während der Registrierung
Platz frei oder schließt der Empfänger, plant der Sender einen weiteren Poll
ein. Das Entnehmen einer Nachricht weckt wartende Sender für einen neuen
Versuch. Das Droppen eines wartenden Sendevorgangs entfernt seine Registrierung.

Jeder Aufruf von `rx.recv_fut()` erzeugt ein Future mit eigener
Wake-Registrierung. Mehrere Empfangs-Futures können auf demselben Endpunkt
warten. Das Droppen eines Futures bricht dessen Warten ab und lässt die anderen
Leser registriert. Erneutes Pollen eines wartenden Empfangs ersetzt seinen
Waker. Eine gepufferte Nachricht wird einmal zugestellt, und ein geschlossener,
geleerter Kanal liefert `Maybe.None`. Beide bereiten Pfade überspringen das
Klonen des Wakers.

Das Schließen des Empfängers weckt wartende Sendevorgänge. Der nächste Poll
gibt `Result.Err(SendError(value))` mit dem ursprünglichen ungesendeten Wert
zurück. Eine in der Nachricht gespeicherte Referenz behält die Lebensdauer
ihres Referenten. Bereits in der Warteschlange befindliche Nachrichten bleiben
für den Empfänger verfügbar. Ein synchrones `send(value)` wartet über ein
OS-Wait-Word auf dieselbe Kapazitätsbedingung.

### Abbruch-Integration {#cancellation-integration}

Beide asynchronen Varianten akzeptieren einen Parameter `&CancellationToken`
über `*_cancellable` — bei Auslösung des Tokens löst das Future sofort mit
`Err(CancellationError)` oder `Err(CancellableSendError.Cancelled(..))` auf,
meldet seinen Waker ab und gibt die Kontrolle zurück. Muster:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // Kanal geschlossen
        Err(_)      => return,   // Shutdown ausgelöst
    },
    _ = idle_timeout.await => return,
}
```

### One-Shot — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Jeder Endpunkt hat einen Eigentümer. `oneshot<T>()` synchronisiert das
Veröffentlichen (`OneshotSender.send`), das Schließen beim Droppen des Senders
(`Drop for OneshotSender<T>`), das Abfragen des Empfängers
(`Future for OneshotReceiver<T>`) und das Droppen des Empfängers
(`Drop for OneshotReceiver<T>`) unter einer einzigen Zustandssperre, sodass
nebenläufige Aufrufer keinen fälschlichen `RecvError` beobachten, während ein
Sender veröffentlicht, und ein gesendeter Wert höchstens einmal konsumiert
wird. Das Droppen eines ungesendeten Senders weckt einen wartenden Empfänger
mit `Err(RecvError)`. Wurde der Empfänger bereits gedroppt, gibt `send(value)`
den ungesendeten Wert in `Err(value)` zurück. Das Droppen von `OneshotReceiver`
gibt sowohl einen ausstehenden Waker als auch einen unkonsumierten gesendeten
Wert sofort frei, und alle Waker-Rückrufe sowie Nutzlast- und Waker-Drops
laufen außerhalb des Mutex-Guards.

### Broadcast (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Sender
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // gibt Anzahl der Zuhörer zurück
tx.clone() -> BroadcastSender<T>                           // Multi-Producer
tx.subscribe() -> BroadcastReceiver<T>                     // neuer Empfänger ab jetzt
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Empfänger — implementiert Future UND Stream
rx.recv() -> BroadcastRecv<T>                              // awaitbares Future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Lag-Richtlinien — `LagPolicy` {#lag-policies-lagpolicy}

Ein Empfänger wendet seine Lag-Richtlinie beim nächsten Poll oder Aufruf von
`try_recv()` an, nachdem der Ringpuffer eine ungelesene Nachricht überschrieben
hat.

| Variante | Semantik |
|---|---|
| `LagTolerant` (Standard) | Gibt `BroadcastRecvError.Lagged(n)` zurück; rückt zur ältesten verfügbaren Nachricht vor. |
| `DropOldest` | Rückt stillschweigend vor; gibt niemals `Lagged` zurück. Sender blockieren nie. |
| `DropSlowReceiver` | Schließt dieses Abonnement und dekrementiert den Zähler aktiver Empfänger einmal. Weitere Empfänge liefern `Closed`. |

Jeder Endpunkt ist affin. Die Zuweisung an eine neue Bindung überträgt das
Handle. Rufen Sie `tx.clone()` für einen zweiten Producer und `tx.subscribe()`
für einen Empfänger mit eigenem Cursor auf. Ein neuer Empfänger startet an der
aktuellen Veröffentlichungsposition.

Jeder Empfang übernimmt eine typisierte Kopie des veröffentlichten Werts.
`Text`-Leser besitzen ihren Text, und Kopien von `Shared<T>` behalten dieselbe
Allokation. Um den Zugriff auf ein affines Objekt aufzufächern, veröffentlichen
Sie ein `Shared<T>`-Handle darauf. Das Lesen eines ungewrappten affinen Werts
aus einem Broadcast-Kanal schlägt bei der Eigentumsprüfung fehl.

`BroadcastReceiver<T>` implementiert sowohl `Future<Output = Result<T, BroadcastRecvError>>`
(direktes `.await`) als auch `Stream<Item = Result<T, BroadcastRecvError>>`
(`for await`-Schleifen und Kombinatoren). Das Droppen des letzten Senders
schließt den Kanal und weckt wartende Empfänger. Jeder Empfänger kann seine
verbleibenden Werte leeren, bevor er `Closed` beobachtet. Waker laufen, nachdem
der Kanal seine Veröffentlichungs- und Registrierungssperren freigegeben hat.

---

## Streams {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` erzeugt ein Future für das nächste Element. Nach
einem wartenden Poll gibt das Droppen des Futures seine Ausleihe des Streams
frei. Ein neues Future kann das Polling desselben Streams fortsetzen.

### Fabriken {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // erfordert I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // unendlich (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // leichtgewichtiger Stream-Platzhalter; für zeitgesteuerte Intervalle core.async.interval.interval(Duration) verwenden
```

`once_future(fut)` pollt nach `Pending` dasselbe Future weiter. Es liefert bei
Abschluss ein Element. Spätere Polls melden das Ende des Streams. Das
übergebene Future bleibt bis zum Drop des Streams am Leben.

`stream_repeat_n(item, n)` ruft für die ersten `n - 1` Elemente `clone()` auf
und verschiebt den gespeicherten Wert beim letzten Poll heraus. Eine nicht
positive Anzahl ergibt einen leeren Stream mit einem exakten `size_hint` von
null.

`stream_unfold(initial, step)` ruft `step` mit dem aktuellen Zustand auf und
pollt das zurückgegebene Future. `Maybe.Some((item, next_state))` liefert das
Element und speichert den nächsten Zustand. Jeder Cursor behält seinen eigenen
Schritt über `Pending` hinweg. Das Droppen eines Cursors droppt auch seinen
wartenden Schritt. Sobald ein Schritt `Maybe.None` zurückgibt, melden spätere
Polls Erschöpfung, ohne die Fabrik erneut aufzurufen.

### Adapter (geben neue Streams zurück) {#adapters-return-new-streams}

`first.chain(second)` akzeptiert zwei Stream-Typen mit demselben Elementtyp.
Gibt der erste Stream `Pending` zurück, bleibt der zweite Stream untätig. Das
Droppen des Adapters an diesem Punkt gibt beide Cursor frei. Sobald der erste
Stream Erschöpfung meldet, droppt der Adapter ihn und pollt den zweiten im
selben Aufruf.

Ein `Peekable`-Stream behält ein bereites Element, bis `poll_next` es an den
Aufrufer überträgt. Wiederholte Aufrufe von `peek` leihen dasselbe Element aus.
Das Droppen des Cursors gibt ein gepuffertes Element frei. Der Cursor speichert
auch das Ende des Streams zwischen. Nach `Pending` pollt das nächste `peek`
die Quelle erneut.

`then(make)` pollt jeweils ein abgebildetes Future auf einmal. Gibt dieses
Future `Pending` zurück, setzt der nächste Poll es fort, bevor ein weiteres
Quellelement angefordert wird. Das Droppen des Adapters gibt sein wartendes
Future frei.

Eine wartende Quelle lässt den Skip-Zähler unverändert. Bei der Eingabe `3`,
`5`, `7`, `9` liefert `skip(2)` die Werte `7` und `9`. Ein
`skip_while`-Prädikat, das prüft, ob ein Element unter `6` liegt, untersucht
`3`, `5` und `7`. Es liefert `7` und `9` und beendet nach drei
Prädikat-Aufrufen.

`intersperse(separator)` liefert einen Klon des Trennzeichens zwischen
benachbarten Elementen. Für eine Quelle, die `2` liefert, pausiert und dann `3`
und `5` liefert, erzeugt `0` als Trennzeichen `2, 0, 3, 0, 5`. Nach dem
Liefern eines Trennzeichens hält der Adapter das nächste Element, bis der
Aufrufer erneut pollt oder den Cursor droppt.

`fuse()` droppt seine Quelle beim ersten Stream-Ende. Spätere Polls geben
sofort `Poll.Ready(Maybe.None)` zurück. Das Droppen des Cursors, während seine
Quelle wartet, gibt die Quelle ebenfalls frei.

`filter`, `take_while`, `find`, `any` und `all` übergeben jedes verfügbare
Element per geteilter Referenz an das Prädikat. Eine wartende Quelle lässt das
Prädikat unberührt. Bei einem Stream aus `41`, `6` und `8` lässt ein Prädikat
für gerade Zahlen `filter` die Werte `6` und `8` der Reihe nach liefern. Bei
derselben Eingabe liefert `find` den Wert `6`, nachdem zwei Elemente untersucht
wurden. `take_while` stoppt bei `41`, und nachfolgende Polls lassen das
Prädikat unberührt.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` ruft für jedes äußere Element einmal `into_stream()` auf. Es behält
den inneren Cursor über `Pending` hinweg und pollt ihn bis zum Abschluss, bevor
es den äußeren Stream weiterschaltet. Das Droppen des Adapters droppt auch
seinen aktiven inneren Cursor. `flat_map(f)` wendet `f` auf jedes äußere
Element an, konvertiert dessen Ergebnis in einen Stream und behält diesen
Cursor über `Pending` hinweg.

`inspect` beobachtet jedes bereite Element und liefert es anschließend
unverändert weiter. Bei den Eingaben `2`, `3` und `5` liefert ein
`scan`-Callback, der bei `10` startet, jedes Element addiert und
`Maybe.Some(total)` zurückgibt, die Werte `12`, `15` und `20`. Ein wartender
Quell-Poll lässt beide Callbacks untätig.

`buffered(capacity)` liest bis zu `capacity` Elemente voraus und liefert sie in
Quellreihenfolge. Die Kapazität muss positiv sein. Gibt die Quelle `Pending`
zurück, kann der Adapter dennoch ein gepuffertes Element liefern. Er leert den
Puffer, bevor er das Ende des Streams meldet.

`StreamExt` besitzt keine Methoden `buffer_unordered` oder `timeout_each`.
Für eine Frist pro Element wickeln Sie jedes Future in ein `timeout`.

### Konsumenten (abschließend) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` gibt ein `StreamNext<Self>`-Future zurück, dessen
`Output` `Maybe<Self.Item>` ist (auf `StreamExt` gibt es keine Methode
`try_next`; für fehlbare Streams prüfen Sie das innerhalb von `Maybe.Some`
zurückgegebene `Result<T, E>`).

`for_each_concurrent(limit, f)` gibt ein Future zurück, das `f` für jedes
Element aufruft und die entstehenden Futures pollt. Jedes muss `()`
zurückgeben. Verwenden Sie `Maybe.Some(n)` mit positivem `n`, um die Anzahl
unvollendeter Futures zu begrenzen. `Maybe.None` lässt diese Anzahl unbegrenzt.

Gibt die Quelle `Pending` zurück, bleibt der Konsument auch dann wartend, wenn
keine Kind-Futures laufen. Er schließt ab, sobald die Quelle beendet ist und
alle Kinder abgeschlossen haben. Bei manchen Callbacks kann der Compiler
wiederholte Aufrufe von `StreamForEachConcurrent.poll` mit `E312` ablehnen. Die
Polling-Logik liegt in `core/async/stream.vr`.

### Beispiel {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Generatoren {#generators}

Die Konstruktoren in `core.async.generator` erzeugen Elemente bei Bedarf. Alle
synchronen Generatortypen (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` und
`SuccessorGenerator<T, F>`) implementieren sowohl `Iterator` als auch
`IntoIterator`, sodass sie direkt in `for`-Schleifen durchlaufen werden können. Ein
an `Generator.from_fn` oder `generator_from_fn` übergebener synchroner Callback
liefert jeweils `Maybe.Some(item)`. Das erste `Maybe.None` gibt den Callback
und seine Captures frei. `AsyncGenerator.from_fn` akzeptiert einen
Poll-Callback mit der Signatur `fn(&mut Context) -> Poll<Maybe<T>>`. Er erhält
bei jedem Poll den Kontext des Aufrufers. `Pending` hält den Callback aktiv, und
`Ready(None)` beendet den Stream. `close()` gibt einen aktiven Callback
vorzeitig frei. Nachfolgende Polls melden Erschöpfung.

| Konstruktor | Sequenz |
| --- | --- |
| `generator_range(start, end)` | Ganzzahlen von `start` bis zum exklusiven `end`. Ein leerer oder absteigender Bereich liefert keine Elemente. |
| `generator_repeat(value)` | Klone des Startwerts, bis `close()` ihn freigibt. |
| `generator_successors(first, step)` | Der Startwert, dann die aufeinanderfolgenden Ergebnisse von `step`. Das Element implementiert `Copy`, und der Callback übernimmt es per Wert. |
| `generator_unfold(initial, step)` | Jeder Aufruf übernimmt das Eigentum am Zustand und gibt `(item, next_state)` zurück. Dies akzeptiert affinen Zustand. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` gibt 15 zurück. Eine `for`-Schleife kann einen
Callback-tragenden Iterator durch mehrere Elemente treiben. Zwei getrennte
`next()`-Ausdrücke auf derselben Callback-tragenden lokalen Variable können
während der Lebensdauerprüfung abgelehnt werden, selbst bei einer
benannten Funktion ohne Captures.

Bei einem Bereichsgenerator kann das Verketten von `filter` und `map` während
der Methodensuche fehlschlagen. Das Einsammeln eines `take`-Adapters in eine
Liste kann im Interpreter fehlschlagen, wenn `FromIterator` aufgelöst wird.

### Generator-Funktionssyntax {#generator-function-syntax}

Mit `fn*` deklarierte Generatorfunktionen verwenden einen suspendierten
Sprach-Frame. Der Bytecode-Interpreter kann die erste Fortsetzung einer
Funktion wie `fn* numbers(seed: Int) -> Int { yield seed; }` mit
`incompatible owned parameter calling conventions` ablehnen. Die obigen
Callback-Konstruktoren laufen über gewöhnliche Iterator- und Stream-Methoden.
[Generatorsyntax und Beispiele](/de/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — synchroner Generator; gibt `Iterator<Item=T>` zurück.
- `async fn* name(...) -> T` — asynchroner Generator; gibt `AsyncIterator<Item=T>` (einen `Stream<T>`) zurück.

Innerhalb eines Generators:

```verum
yield value;                // ausgeben
// `return` (ohne Wert) beendet den Generator
```

Asynchrone Generatoren unterstützen `.await`:

```verum
// `Http.get_streaming` und `body.next_chunk()` existieren nicht —
// `Response` hält seinen Body als Feld vom Typ `List<Byte>`, und eine Antwort ist
// vollständig empfangen, sobald Sie sie halten. Das `.await`, das ein Generator
// verwenden kann, ist die Anfrage selbst.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — strukturierte Nebenläufigkeit {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // Feldname entspricht der Oberflächensyntax
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // Fehler eines einzelnen Tasks
    | Multiple(List<Heap<Error>>)            // WaitAll hat mehrere Fehler gesammelt
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Builder
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // Alias für new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Scoped-Funktionen der Standardbibliothek:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` übergibt dem Callback ein `Shared<Nursery>`. Rufen Sie
`scope.get().try_spawn(future)` auf, um ein Kind-Future an die aktive Laufzeit
zu übermitteln. Das Future und seine Ausgabe müssen `Send` erfüllen. Ein
erfolgreicher Aufruf gibt ein `TaskHandle<T>` zurück, um auf das Ergebnis zu
awaiten oder mit `abort()` den Abbruch anzufordern. Das Droppen dieses Handles
belässt die Verantwortung für das Kind bei der Nursery.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Alle Kopien des Handles beobachten denselben Aufnahmezustand. Nach normalem
Abschluss des Gültigkeitsbereichs gibt `try_spawn` `NurseryError.Closed` zurück.
Ein Abbruch gibt `NurseryError.Cancelled` zurück. Das Erreichen eines
konfigurierten Nebenläufigkeitslimits gibt
`NurseryError.TaskLimitExceeded { limit, attempted }` zurück. Die
Komfortmethode `spawn` löst bei diesen Fehlern eine Panic aus.

### Eine Frist auf einer lexikalischen Nursery {#a-deadline-on-a-lexical-nursery}

Im Interpreter gibt diese Funktion 504 zurück. Der schlafende Task wird an
seinem nächsten Aussetzungspunkt unterbrochen, und die Nursery wartet vor der
Rückkehr auf ihn. Das Budget verwendet ganzzahlige Millisekunden. Eine
blockierende Operation kann das Warten verlängern.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garantien {#guarantees}

- Die Scoped-Funktionen warten, bis jeder aufgenommene Producer abschließt,
  fehlschlägt oder den Abbruch bestätigt. Das Droppen einer direkt besessenen
  `Nursery` fordert den Abbruch für ihre verbleibenden Kinder an.
- `spawned_count()` zählt Aufnahmen. `pending_count()` und `completed_count()`
  spiegeln das Ausscheiden von Producern unabhängig vom Konsum der Ergebnisse
  wider.
- `CancelAll` fordert beim ersten beobachteten Fehler den Abbruch der
  Geschwister-Tasks an. `WaitAll` sammelt alle Fehler. `FailFast` bewahrt den
  ersten beobachteten Fehler, bricht die verbleibenden Kinder ab und leert sie,
  bevor es zurückkehrt.
- Ein Timeout zeichnet die Zählerstände der wartenden und abgeschlossenen Tasks
  auf und startet den Abbruch. Die Scoped-Funktionen warten dann auf das
  Ausscheiden der verbleibenden Producer.
- Gestartete Tasks erben den Kontext-Stack.

---

## Abbruch {#cancellation}

Kooperativer Abbruch wird durch `core.async.cancellation` implementiert.
Ein abgebrochener Task läuft weiter, bis er auf einen *Abbruchpunkt* trifft —
ein `.await` auf einem abbruchbewussten Future, eine explizite Prüfung mit
`throw_if_cancelled` oder das Verlassen eines `CancelScope`.

### Kerntypen {#core-types}

```verum
// Quelle für ein Abbruch-Flag.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // statischer Konstruktor; Kind-Quelle, propagiert vom Elternteil
  .token()     -> CancellationToken                  // Beobachter-Handle (günstig zu klonen)
  .cancel()                                          // mit Standard CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle zum Beobachten oder Abbrechen des geteilten Flags.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // synchroner Callback; RAII-Abmeldung
  .child_source() -> CancellationTokenSource          // Ausbreitungsbaum
  .combine(&[t1, t2, ...]) -> CancellationToken       // Any-of-Aggregation (statische fn)
  .with_timeout(Duration) -> CancellationToken        // automatischer Abbruch (statische fn)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // Sentinel; löst niemals aus
```

`CancellationTokenSource.token()` gibt einen besessenen Beobachter zurück. Sie
können ihn zusammen mit seiner Quelle zurückgeben oder behalten, nachdem die
Quelle den Gültigkeitsbereich verlässt. Das von
`core.net.shutdown.GracefulShutdown.token()` (in [`core.net`](/de/docs/stdlib/net),
nicht `core.async.cancellation`) zurückgegebene Token teilt das Flag ebenfalls,
ohne den Controller auszuleihen.

### Geteilter Zustand — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` ist der öffentliche atomare Zustands-Record, der über
`Shared<CancellationFlag>` zwischen jedem `CancellationToken`, jeder
`CancellationTokenSource` und jedem `CancelScope` einer Abbruchgruppe geteilt
wird:

| Methode | Signatur | Verhalten |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Erstellt ein aktives (nicht abgebrochenes) Flag mit leeren Registries für Wartende, Callbacks und schwache Kind-Flags. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Sperrfreie `Acquire`-Prüfung auf dem Abbruch-Zustandswort. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Gibt einen Klon des gewinnenden Abbruchgrunds zurück, oder `Maybe.None`, solange das Flag aktiv ist. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Wechselt einmalig von aktiv zu abgebrochen, leert Wartende, synchrone Callbacks und schwache Kind-Flags außerhalb ihrer Sperren und gibt nur für den gewinnenden Aufrufer `true` zurück. |

`CancellationToken` implementiert `Clone`. Das Original und seine Kopien
teilen sich ein einziges Abbruch-Flag, einschließlich dann, wenn ein Token
innerhalb von `Maybe<CancellationToken>` kopiert wird. Der Aufruf von
`cancel()` auf einem dieser Handles setzt `is_cancelled()` für alle von ihnen
auf `true`. Ein separates `CancellationToken.new()` hat ein eigenes Flag.

### Strukturierte Gründe {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`
und stellt `message(&self) -> Maybe<&Text>` sowie `is_timeout(&self) -> Bool`
bereit. Kinder eines abgebrochenen Elternteils sehen `ParentCancelled` — nicht den
eigenen Grund des Elternteils. Dies macht strukturierte Nachvollziehbarkeit
explizit.

### Awaitbare Integration {#awaitable-integration}

`token.cancelled()` gibt ein `CancelledFuture` zurück, das mit dem
`CancelReason` des Tokens abschließt. Komposition mit `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Wiederholte wartende Polls mit einem äquivalenten Waker behalten eine einzige
Registrierung bei. Ändert sich die Datenadresse oder ein Wake-Callback, ersetzt
der nächste Poll den vorherigen Waker. Das Abbrechen des Tokens weckt den
aktuellen Waker einmal. Das Droppen des wartenden Futures entfernt seine
Registrierung.

### Synchrone Callback-Brücke — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... Arbeit erledigen ...
// Der Drop von `reg` meldet ab, BEVOR ein Abbruch ausgelöst wird. Ist der Abbruch
// bereits erfolgt, wurde der Callback synchron innerhalb von `register()` ausgeführt.
```

### Gültigkeitsbereichs-Abbruch — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... Arbeit ...
// Das Droppen von `scope` bricht `token` ab (sofern nicht `scope.dismiss()` aufgerufen wurde).
```

Scope-Varianten:

```verum
CancelScope.new()                              // automatischer Abbruch beim Drop
CancelScope.linked_to(&parent_token)           // Kind-Quellen-Muster
CancelScope.with_timeout(Duration)             // automatischer Abbruch + Timeout
scope.dismiss()                                // Drop-Abbruch deaktivieren
scope.cancel()                                 // explizit
```

### Ausbreitungsregeln (normativ) {#propagation-rules-normative}

1. **Elternteil → Kind**: `source.cancel()` breitet sich auf jedes über
   `child_source()` / `linked_to()` verknüpfte Token aus. Kinder lösen mit
   `CancelReason.ParentCancelled` aus.
2. **Kombinieren**: Tokens aus `CancellationToken.combine(&inputs)` lösen aus,
   sobald eine beliebige Eingabe auslöst.
3. **Idempotent**: Nachfolgende Aufrufe von `cancel_with()` nach einem Abbruch
   sind No-ops; der Grund des ersten Aufrufs gewinnt.
4. **Registrierte Callbacks und Waker** werden unter einer Sperre geleert und
   anschließend ohne gehaltene Sperre aufgerufen (keine Wiedereintrittsfähigkeit).
5. **Gedroppte Registrierungen / Futures** melden sich automatisch ab.

## Asynchrone Signal-Abonnements — `core.signal` {#async-signal-subscription-core-signal}

Unter Linux und macOS warten `ctrl_c()`, `terminate()` und `hup()` jeweils auf
SIGINT, SIGTERM bzw. SIGHUP. Alle drei geben `Result<(), SignalStreamError>`
zurück. Dienste, die mehrere Shutdown-Signale behandeln, können das
zurückgegebene Signal verwenden, um zu entscheiden, ob neu geladen oder beendet
werden soll.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Für wiederholte Benachrichtigungen erzeugt `signal_stream(&signals)?` einen
`AsyncIterator` über `Result<Signal, SignalStreamError>`. Jeder Abonnent kann
eine Zustellung unabhängig beobachten, und Ankünfte desselben Signals können
zusammengefasst werden. Siehe die [Referenz zu Signal-Abonnements](./signal.md).

## Timer {#timers}

Monotone asynchrone Timer liegen in `core.async.timer`, und periodische
Intervalltypen liegen in `core.async.interval` (sowie `TimerInterval` in
`core.async.timer`).

### Sleep, Delay und Timeout (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Beachten Sie, dass **`delay` und `timeout` zuerst `duration` und als Zweites `future` entgegennehmen**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Zustandsstrukturen `Debounce` und `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` und `Throttle` sind zustandsbehaftete Ratensteuerungs-Records (keine
freien Funktionen, die ein einzelnes Future umschließen):

| Typ | Konstruktoren & Methoden | Semantik |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Jeder Aufruf von `trigger()` schiebt die Frist um `delay` hinaus; `settled().await` schließt ab, sobald `delay` ohne neueren Trigger verstreicht. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Erlaubt höchstens eine Operation pro `interval`; der erste Aufruf ist sofort erfolgreich, nachfolgende Aufrufe warten bis `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // läuft beim ersten Aufruf sofort
    limiter.acquire().await;   // wartet bis 100 ms nach dem vorherigen Aufruf
}
```

### Vergleich der Intervalltypen {#interval-types-comparison}

Über `core.async` hinweg existieren vier Intervalltypen für unterschiedliche
Ausführungsmodelle — wählen Sie den Typ, der dazu passt, ob Sie eine
blockierende Schleife, ein asynchrones `.tick().await` oder einen komponierbaren
`Stream` benötigen:

| Typ / Fabrik | Modul | API-Form | Verhalten |
|---|---|---|---|
| `Interval` | `core.async.interval` | Blockierendes `tick(&mut self) -> Int` | Legt den **aufrufenden Thread** über `Time.sleep` schlafen; gibt die Anzahl verstrichener Perioden zurück (`1` im Normalfall, `> 1` bei verpassten Ticks) und holt ohne Drift auf. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Nicht-blockierender Stream, der alle `period` ein `()` liefert (negative Perioden auf `0` begrenzt); lässt sich mit `StreamExt`-Kombinatoren verketten. |
| `TimerInterval` | `core.async.timer` | Asynchrones `tick(&mut self).await -> Instant` | Asynchrone Methode, die den geplanten monotonen `Instant` jedes Ticks mittels `sleep_until` zurückgibt. Konstruktoren: `TimerInterval.new(period)` und `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Leichtgewichtiger Stream-Platzhalter auf Basis ganzer Millisekunden, dessen `poll_next` derzeit sofort `Poll.Ready(Maybe.Some(()))` liefert; bevorzugen Sie `core.async.interval.interval(Duration)` oder `TimerInterval` für echte zeitgesteuerte Taktung. |

### Periodische Intervalle (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Blockierender Thread-Ticker (gibt verstrichene Tick-Anzahl zurück)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Asynchroner Methoden-Ticker (gibt geplanten Instant zurück)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Stream-basierter Ticker (komponierbar mit StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Typ | Konstruktoren & Methoden |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Laufzeit und Executor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` definiert außerdem `SelectTimeoutError` als Alias `TimeoutError`)
// ExecutionEnv liegt in `core.runtime.env` (`core.runtime`), nicht in `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // es existiert keine Frist-Variante
```

Innerhalb einer laufenden `AsyncRuntime` übergibt `.await` auf einem `Future`
diesem einen Waker. Solange dieses Future wartet, bedient die Laufzeit
eingereihte Tasks und fällige Timer. Ein Task kann das `JoinHandle` eines
Geschwister-Tasks unmittelbar nach dessen Start awaiten. Außerhalb einer
registrierten Laufzeit pollt das Awaiten eines eigenständigen Futures dieses
nach kooperativen Yields weiter.

### Globale Hilfsfunktionen {#global-helpers}

```verum
block_on(future) -> Output                 // eigenständige Polling-Schleife mit noop_context(); betritt keine AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Single-Threaded-Executor für `!Send`-Futures:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` nimmt KEIN Future entgegen und gibt
// die Anzahl der abgearbeiteten Tasks zurück. Zuerst alles spawnen, dann treiben.
// Es gibt kein `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Bekannte Einschränkung:** Die obige Sequenz löst eine Panic aus, sobald ein
Task abzuarbeiten ist.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Jeder Aufruf für sich ist unauffällig — `new()`, ein einzelnes `spawn_local`
und `run_until_complete` auf einem leeren Executor kehren alle zurück. Die Panic
erfordert einen gespawnten Task, der tatsächlich angetrieben wird, sodass eine
Prüfung, die davor anhält, die API als intakt melden würde. Auch `block_on`
schlägt fehl, jedoch anders:
`method 'poll' not found on receiver of runtime kind Int`.

**Ein Future mit `spawn` und `.await` antreiben:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` gibt ein Handle zurück, und das Awaiten des Handles treibt den Task bis
zum Abschluss — das Awaiten funktioniert aus einer synchronen `fn main`. Dies ist
der unterstützte Einstiegspunkt zum Antreiben asynchroner Tasks.

:::

---

## Spawn-Konfiguration {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` übermittelt ein Future an die
aktive Laufzeit und gibt ein `JoinHandle` für seine Ausgabe zurück. Sowohl das
Future als auch seine Ausgabe müssen `Send` implementieren. Das Scheduling
verwendet die Standardwerte der aktiven Laufzeit. Die Einstellungen für
Priorität, Isolation, Wiederherstellung, Neustart, Timeout und Name haben über
diese Funktion keine Auswirkung auf das Scheduling.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Retry und Circuit Breaker {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` ruft eine synchrone
Operation auf, die `Result<T, Text>` zurückgibt. Nach jedem Fehlschlag wartet
es die Basisverzögerung multipliziert mit der Anzahl der fehlgeschlagenen
Versuche ab. Es gibt das erste erfolgreiche Ergebnis oder den letzten Fehler
zurück. Ein leeres Versuchsbudget gibt sofort einen Fehler zurück.

`execute_with_retry_config(f, config)` wendet exponentielles Backoff an.
`RetryConfig.new` übernimmt die Gesamtanzahl der Versuche, die anfängliche
Verzögerung in Millisekunden, die maximale Verzögerung in Millisekunden und
den ganzzahligen Wachstumsfaktor. Das Maximum gilt für jede Verzögerung,
einschließlich der ersten. Der Standard erlaubt drei Versuche mit 100 ms
Anfangsverzögerung, Faktor zwei und einer Obergrenze von 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Circuit Breaker {#circuit-breaker}

`CircuitBreakerConfig.new` akzeptiert die Anzahl aufeinanderfolgender
Fehlschläge, die den Circuit öffnen, die Abkühlzeit in Millisekunden und die
maximale Anzahl von Probeaufrufen während der Wiederherstellung. Alle drei
Werte müssen nichtnegativ sein. Eine Fehlerschwelle von null öffnet den
Circuit beim ersten Fehlschlag. Ein Probelimit von null verhindert, dass ein
offener Circuit Wiederherstellungsaufrufe zulässt.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Nach der Abkühlzeit reserviert jede erfolgreiche Prüfung mit
`is_call_allowed()` einen Probeaufruf. Weitere Prüfungen geben `false` zurück,
sobald das Probelimit erreicht ist. Ein erfolgreicher Probeaufruf schließt den
Circuit. Ein fehlgeschlagener Probeaufruf startet eine weitere Abkühlzeit. Ein
gemeldeter Erfolg, während der Circuit bereits offen ist, lässt ihn offen.

---

## Parallele Hilfsfunktionen {#parallel-helpers}

Die Hilfsfunktionen konsumieren eine Liste in Eingabereihenfolge. `parallel_map`
gibt einen Wert pro Eingabe zurück, `parallel_filter_map` behält jede
`Some`-Payload, und `parallel_for_each` ruft seinen Visitor einmal pro Element
auf. Ein Mapper kann einen besessenen Wert oder eine Referenz auf ein externes
Argument zurückgeben, das lange genug lebt. Der Interpreter unterstützt einen
Visitor, der ein `Shared<AtomicInt>` per Wert erfasst. Er lehnt einen Visitor
ab, der eine erfasste Stack-Variable verändert.

`parallel_reduce` führt ein Links-Fold aus und gibt für eine leere Liste
`Maybe.None` zurück. Diese vier Hilfsfunktionen verarbeiten ihre Eingabe für
jede Worker-Anzahl, einschließlich null, sequenziell.

`parallel_scan_exclusive` (eingebunden aus `core.async.parallel`) nimmt eine assoziative Operation und einen
Anfangswert entgegen. Seine erste Ausgabe ist der Anfangswert, und jede
nachfolgende Ausgabe schließt die vorhergehenden Eingaben ein. Eine leere Liste
erzeugt eine leere Liste. Eine nicht-leere Länge muss eine Zweierpotenz sein.
Andere Längen lösen eine Panic aus.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Low-Level-Intrinsics (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // re-exportiert aus core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` liest den Thread-Local-Kontextslot `0` (`SLOT_RUNTIME = 0`)
über `core.sys.common.ctx_get(0_u8)` und liefert `Maybe.Some(ExecutorHandle { handle: ptr as Int })`,
wenn eine `AsyncRuntime` auf dem Thread aktiv ist, sowie andernfalls `Maybe.None`.
`ExecutorHandle.in_async_context()` gibt `ExecutorHandle.current().is_some()` zurück.

`future_poll_sync` pollt ein `Future` einmal. Es gibt bei Abschluss
`Maybe.Some(output)` und im wartenden Zustand `Maybe.None` zurück. Das Future
erhält den Waker aus dem `Context` des Aufrufers. Für eine manuelle
Poll-Schleife halten Sie den Waker am Leben und erzeugen für jeden Poll einen
Kontext daraus. Eine ausgeliehene Ausgabe folgt der Lebensdauer ihrer Quelle.
`yield_now()` gibt ein `IntrinsicsYieldNow`-Future zurück, das bei seinem
ersten Poll `cx.waker().wake_by_ref()` aufruft und `Poll.Pending` liefert,
und beim nächsten Poll `Poll.Ready(())`.

---

## `Waker` und `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operation | Signatur / Verhalten |
|---|---|
| `noop_waker()` | `-> Waker` — erzeugt einen No-Op-Waker |
| `noop_context()` | `-> Context` — erzeugt einen von einem No-Op-Waker gestützten Poll-Kontext |
| `Context.from_waker(waker: &Waker)` | `-> Context` — umschließt einen ausgeliehenen Waker für das Polling |
| `cx.waker()` | `-> &Waker` — leiht den Waker aus `Context` aus |
| `waker.wake()` | konsumiert den Waker und reiht den Task ein |
| `waker.wake_by_ref()` | reiht den Task ein, ohne den Waker zu konsumieren |
| `waker.will_wake(&other)` | `-> Bool` — meldet, ob zwei Waker auf denselben Task verweisen |
| `waker.clone()` | `-> Waker` — klont das Benachrichtigungs-Handle |

Ein Klon besitzt sein Benachrichtigungs-Handle und kann den ursprünglichen
Waker oder den Poll-Kontext überleben. Adapter, die rohe Callbacks
implementieren, konstruieren einen Waker mit `unsafe { Waker.from_raw(raw) }`.
Der Aufrufer überträgt ein aktives Handle und garantiert, dass jeder Klon
gültige Daten und Callbacks behält. `wake_by_ref` bewahrt das Handle. Entweder
`wake` oder `drop` konsumiert es.

---

## Kontextvererbung über `.await` und `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` bewahrt den aktuellen Kontext-Stack wortgetreu.
- `spawn` erstellt beim Spawn-Zeitpunkt eine Momentaufnahme des Eltern-Kontext-Stacks.
- `nursery { spawn ... }` — Tasks erben die Kontexte der Nursery.
- Kanäle propagieren Kontexte **nicht** (sie sind reine Datenleitungen).

Siehe **[Sprache → Kontextsystem](/de/docs/language/context-system)** für die Regeln.

---

## `semaphore` — kooperativer Task-Limiter {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Verwenden Sie `try_acquire()`, um den Erwerb ohne Warten zu versuchen.
Übertragen Sie das Permit auf die Operation, die den Slot besitzt, oder rufen
Sie `permit.release()` auf, um es vorzeitig zurückzugeben. `add_permits(n)`
erhöht die verfügbare Kapazität. Das Schließen des Semaphors lehnt neue
Erwerbungen ab und weckt wartende Threads bzw. Tasks.

Typische Einsatzszenarien:

  - begrenzter ausgehender Fan-out (N gleichzeitige HTTP-Abrufe)
  - Ausleihe aus einem DB-Verbindungspool
  - Ratenbegrenzung asynchroner CPU-gebundener Tasks (N parallele Inferenzen)
  - Producer/Consumer-Rückstau ohne Kanal

## `backoff` — Retry-Verzögerungsrichtlinien {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Vier branchenübliche Strategien:

| Strategie | Formel | Hinweise |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | deterministisch |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS-Standard |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS-Whitepaper; optimal für große Flotten |
| `FibonacciFullJitter` | `base × F(n+1)` mit Jitter | sanfterer Anstieg |

Überlaufgeschützte Ganzzahlarithmetik über Mikrosekunden. Sobald
`base × 2^attempt` `UInt64` überlaufen würde, sättigt der Rohwert bei `cap_us`
— pathologische Werte für `max_attempts` bilden an der konfigurierten
Obergrenze ein Plateau, anstatt umzuschlagen.

---

## Asynchrone E/A-Protokolle (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Poll-basierte asynchrone E/A-Protokolle und besessene One-Shot-Future-Adapter
(einschließlich Re-Export von `IoResult`, `IoErrorKind` und `StreamError` aus
`core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adapter / Fabrik | Signatur | Verhalten |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; pollt `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; iteriert über Teil-Schreibvorgänge, bis alle Bytes geschrieben sind, und meldet `WriteZero` bei einem Null-Schreibvorgang für nicht-leere Eingabe sowie `InvalidData` bei einer Byte-Anzahl außerhalb des gültigen Bereichs. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; pollt `writer.poll_flush(cx)`. |

Siehe [`core.io`](/de/docs/stdlib/io) für die synchronen Protokolle
`Read`/`Write`/`Seek`/`BufRead` sowie konkrete Datei- und Stream-Wrapper.

---

## Asynchrone Panic-Grenze (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` umschließt ein explizites `Future`, sodass während `F.poll`
ausgelöste Panics abgefangen und in `Result.Err(IntrinsicPanicInfo)` umgewandelt
werden, statt den Executor-Task stillschweigend abzuwickeln:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Wiederholbar im wartenden Zustand:** `Poll.Pending` setzt das Abschluss-Flag zurück, sodass nachfolgende Polls das innere Future regulär vorantreiben.
- **Einmaliger Abschluss:** Sowohl `Poll.Ready(Result.Ok(value))` als auch eine abgefangene Panic (`Poll.Ready(Result.Err(info))`) schließen das Fence ab; ein erneutes Pollen löst eine Panic mit `"PanicFence polled after completion"` aus.
- **Eigentum an Ort und Stelle:** Das Fence hält `inner` am Leben, bis das Fence selbst gedroppt wird, sodass ein bereiter Wert aus `inner` oder dem Kontext des Aufrufers ausleihen kann.
- **Explizite `Future`-Grenze:** Übergeben Sie einen expliziten `Future`-Wert; gewöhnliche Eager-`async fn`-Aufrufe werden bereits zum Aufrufzeitpunkt ausgeführt und benötigen eine Grenze an der Aufrufstelle. Beschränken Sie `panic_safe` auf Handler-Grenzen pro Anfrage oder pro Verbindung, statt die gesamte Executor-Infrastruktur pauschal einzuhüllen.

---

## Laufzeitdiagnose (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Nur-lesende Introspektions-Schnappschüsse des Zustands asynchroner Tasks ohne
Mutations-Oberfläche und ohne ausbrechende Fortsetzungen (Gegenstück zu
`core.mem.diagnostics` und `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Implementiert `Display` (Kleinschreibung `"pending"`..`"failed"`), `Debug`, `PartialEq` und `Eq`:

| Variante | Endzustand? | Bedeutung |
|---|---|---|
| `Pending` | Nein | Gestartet, aber noch nicht gepollt. |
| `Running` | Nein | Wird derzeit auf einem Executor ausgeführt. |
| `Parked` | Nein | Hat `Poll.Pending` zurückgegeben; wartet auf einen `Waker`. |
| `Completed` | Ja | Regulär mit einem Wert abgeschlossen. |
| `Cancelled` | Ja | Vor Erzeugung eines Werts explizit abgebrochen. |
| `Failed` | Ja | Während der Ausführung in eine Panic gelaufen (Nachricht in `last_error`). |

### `TaskInfo` {#taskinfo}

Implementiert `Display` (einzeilige Log-Zusammenfassung) und `Debug` (mehrzeiliger Post-Mortem-Dump):

| Element | Signatur / Typ | Beschreibung |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Erstellt einen Task-Schnappschuss. |
| `id` | `fn id(&self) -> &TaskId` | Stabiler Task-Bezeichner. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` für `Completed`, `Cancelled` oder `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Um zwei Leerzeichen eingerückter Panic-Kontextblock mit `id`, `state`, `name`, `poll_count` und optionalem `last_error`. |

---

## Siehe auch {#see-also}

- **[sync](/de/docs/stdlib/sync)** — Atomics, Mutexe und Condition-Variablen, die von asynchronem Code verwendet werden.
- **[runtime](/de/docs/stdlib/runtime)** — `ExecutionEnv`, Supervision.
- **[time](/de/docs/stdlib/time)** — `Duration`, `Instant`, Zeit-Intrinsics.
- **[Sprache → Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** — Oberflächensyntax (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architektur → Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — Interna des Executors.