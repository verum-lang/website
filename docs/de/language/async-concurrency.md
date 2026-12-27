---
sidebar_position: 15
title: Asynchronität & Nebenläufigkeit
description: "Verum-Dokumentation: Asynchronität & Nebenläufigkeit."
locale: "de"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/de/docs/language/async-concurrency"
---

# Asynchronität und Nebenläufigkeit {#async-and-concurrency}

Verum bietet `async` / `.await`-Syntax, explizite Futures, gestartete Tasks (`spawn`) und strukturierte Nebenläufigkeit. Um diese korrekt zu kombinieren, unterscheiden Sie zwischen einer Operation, die bereits gelaufen ist, und einem Wert, der noch gepollt werden muss.

## `async`-Funktionen {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Der Aufruf einer `async fn` führt ihren Rumpf sofort (eager) aus und gibt das deklarierte Ergebnis zurück. Dies ist das Aufrufmodell der Sprache im Interpreter und im nativen Lowering. Der `async`-Marker verpackt dieses Ergebnis nicht in ein Future, und das Anhängen von `.await` an einen direkten Aufruf verzögert die bereits geleistete Arbeit nicht.

Ein `async { … }`-Block folgt derselben Eager-Regel: Er wird unmittelbar ausgeführt und besitzt den Typ des Ergebnisses seines Rumpfes. Er erlaubt `.await` innerhalb des Blocks, ohne die umschließende Funktion zu einem Async-Kontext zu machen. Vom Block zurückgegebene Referenzen behalten ihre gewöhnlichen Borrowing- und Lebensdauerbeschränkungen; `async` verlängert die Lebensdauer eines lokalen Werts nicht. Verwenden Sie `spawn { … }`, wenn die Arbeit zu einem separaten Task gehören soll.

Explizite Futures und mit `spawn` gestartete Tasks haben getrennte Abschlussmechanismen. Ihre Planung (Scheduling), ihr Abbruch (Cancellation) und Einschränkungen über Ausführungsstufen hinweg werden unten beschrieben; das Eager-Aufrufgesetz belegt nicht, dass jene Mechanismen vollständig wären.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // Der Eager-Aufruf liefert direkt Int.
    print(takes_int(answer()));
}
```

Dies ist wichtig, wenn Arbeit an ein Timeout, eine Abbruchgrenze oder einen Panic-Handler übergeben wird: Argumente werden ausgewertet, bevor die empfangende Funktion läuft. Ein Wrapper, der ein bereits berechnetes `Result` erhält, kann die Arbeit, die es erzeugt hat, weder unterbrechen noch abfangen. Verwenden Sie die verzögerte Operationsform der API (eine Closure oder ein explizites Future), wenn die Grenze die Operation selbst umschließen muss. Das Aufschieben des Aufrufs ist jedoch nur die erste Voraussetzung für ein Timeout: Eine blockierende Closure kann ihren Thread trotzdem bis zur Rückkehr belegen. Die Operation und die Timeout-API müssen kooperatives Polling oder einen anderen expliziten Unterbrechungsmechanismus unterstützen.

## `.await` {#await}

Es gibt drei verschiedene Fälle:

| Erwarteter Ausdruck (`await`) | Was den Abschluss vorantreibt |
|---|---|
| Ein expliziter Wert, der `Future` implementiert | Seine Methode `poll` gibt `Poll.Pending` oder `Poll.Ready(value)` zurück; `.await` liefert das deklarierte `Output`. |
| Ein aus dem Schlüsselwort `spawn` inferiertes Handle | Abschluss des gestarteten Tasks, der das Ergebnis seines Rumpfes liefert. |
| Ein direkter Aufruf einer `async fn` | Sein eager berechnetes Ergebnis; der Aufruf selbst erzeugt kein Future. |

Das explizite Protokoll ist in `core.async.future` deklariert. Sein `Output` ist ein assoziierter Typ, sodass ein Future einen Skalar, einen Record oder `Result<T, E>` liefern kann. `Poll.Ready(Result.Err(error))` bedeutet, dass das Future mit einem Fehler abgeschlossen wurde; dies unterscheidet sich von `Poll.Pending`.

Eigentumsbesitzende archivierte Futures, deren `Output` über generische oder umbenannte Typaliase expandiert — wie `WriteFuture<TcpStream>` mit dem Ergebnis `IoResult<Int>` — lösen ihr eigenes Ausgabelayout direkt bei `.await` auf, während Futures, die entliehene Referenzen über Aussetzungs- oder Rückgabegrenzen hinweg tragen, durch die Ausleihprüfung (`E312`) abgewiesen werden.

**Bekannte Einschränkung:** Beliebige verschachtelte generische Future-Ausgaben und benutzerdefinierte Kombinationen assoziierter Typen außerhalb geprüfter besitzender Wrapper erfordern eine Überprüfung in dem von Ihrer Anwendung genutzten Ausführungsmodus.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` erzeugt ein Task-Handle. Verwenden Sie einen Block, wenn die Operation selbst innerhalb des Kind-Tasks ausgeführt werden muss:

```verum
let handle = spawn { fetch(url).await };
```

Der Abschluss eines Handles und explizites `Future.poll` sind vom Eager-Lowering eines direkten `async fn`-Aufrufs getrennte Mechanismen.

Die Bibliothek `core.async.task.JoinHandle<T>` deklariert ein `Future.Output` vom Typ `Result<T, JoinError>`. Die Task-Repräsentation des Schlüsselworts und dieser Bibliotheks-Record teilen keinen gemeinsamen geprüften Abschlusspfad: Ein inferiertes Schlüsselwort-Handle kann direkt `T` liefern. Eine Typannotation aus der Bibliothek begründet weder Abbruchunterstützung noch fügt sie eine Join-Error-Schicht ein. Siehe [Task-Ergebnisgrenzen](/de/docs/cookbook/async-basics#task-results-and-join-errors) für die Unterscheidung, insbesondere wenn `T` selbst ein `Result` ist.

**Bekannte Einschränkung:** Das zweimalige Awaiten desselben Handles wird derzeit akzeptiert. Verlassen Sie sich nicht darauf, dass die Prüfung eine Single-Consumer-Handle-Disziplin erzwingt. Konsumieren Sie Handles per Wert (by value), wenn Sie Task-Ergebnisse einsammeln.

### Kontext-Weiterleitung {#context-forwarding}

Standardmäßig **erbt ein gestarteter Task den Kontext-Stack des Eltern-Tasks** — der Task sieht dieselben `Database`-, `Logger`-, `Http`- und weiteren Kontexte, die der Eltern-Task beim Aufruf von `spawn` hatte.

Explizite Weiterleitung benennt, welche Kontexte in das Kind übergehen; der Rest wird verworfen:

```verum
spawn using [Database, Logger] async { ... }
// ─ das Kind sieht nur Database und Logger, kein Http / keine Clock / ...
```

Das ist zugleich ein Sicherheitsmerkmal (verhindert Capability-Lecks über Task-Grenzen hinweg) und ein Audit-Werkzeug (jedes `spawn` listet genau auf, was das Kind verwenden darf).

## `select` {#select}

`select` pollt explizite `Future`-Werte oder Handles, die vom Schlüsselwort `spawn` erzeugt wurden. Ein bereiter Zweig liefert sein Ergebnis an den Rumpf des Zweigs. Ein ausstehender (`Pending`) Zweig hindert andere Zweige nicht daran, gepollt zu werden.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Dieses Beispiel gibt `7` aus: Der erste Zweig steht noch aus, während der zweite bereit wird. Jeder Operand muss `.await` verwenden. Ein direktes eager `async fn`-Ergebnis kann nicht teilnehmen, es sei denn, der zurückgegebene Wert implementiert selbst `Future`.

Guards laufen einmalig in Quellcode-Reihenfolge beim Eintritt in die Auswahl. Ein falscher Guard verhindert die Konstruktion des Futures für diesen Zweig. Ein abgeschlossenes Ergebnis, das nicht zu seinem Muster passt, deaktiviert den Zweig dauerhaft für diese Auswahl; er wird nicht erneut gepollt. Ein `else`-Zweig wird nach einem Durchlauf ausgeführt, wenn kein aktivierter Zweig ein passendes bereites Ergebnis liefert. Ohne `else` löst das Ausschöpfen aller infrage kommenden Zweige einen Fehler aus.

Mit `biased` beginnt jeder Durchlauf beim ersten Zweig. Andernfalls wählt `select` einen zufälligen Startzweig und besucht die Zweige zyklisch. Zufällige Reihenfolge bietet keine deterministische Fairness- oder Latenzschranke.

Benannte Futures sowie Futures, die über Felder oder Referenzen erreicht werden, werden ausgeliehen (borrowed): Änderungen durch `poll`, einschließlich des Ersetzens des Empfängers, bleiben für ihren Eigentümer sichtbar. Temporäre Futures gehören der Auswahl. Ihre Bereinigung läuft vor dem ausgewählten Rumpf, und ein verworfenes bereites Ergebnis wird anhand seines deklarierten Ausgabetyps bereinigt. Nicht unterstützte Ownership-Metadaten werden abgewiesen; rekursive Deklarationsgraphen mit Eigentumsübergang werden von diesem Bereinigungspfad nicht unterstützt.

**Ausführungsgrenze:** Der Treiber gibt zwischen ausstehenden Durchläufen kooperativ ab. Er parkt nicht auf Bereitschaftsbenachrichtigungen. Eine blockierende `poll`-Methode blockiert den Treiber, und eine dauerhaft ausstehende Auswahl kann weiter pollen. Vollständiges Async-State-Machine-Lowering und Reactor-Integration sind für eine allgemein skalierbare asynchrone Ausführung erforderlich.

## `nursery` — strukturierte Nebenläufigkeit {#nursery-structured-concurrency}

Eine Nursery begrenzt die Lebensdauer der in ihrem Rumpf gestarteten Tasks. Im Interpreter wartet jeder Austritt auf die Kind-Tasks, bevor die lokalen Werte des Rumpfes freigegeben werden. Das schließt ein frühes `return`, einen Schleifenabbruch und eine Ausnahme ein. Ein gewöhnliches `spawn` innerhalb eines Kindes gehört ebenfalls zu diesem Gültigkeitsbereich. Eine verschachtelte Nursery verfolgt ihre eigenen Kinder und erbt die frühere Frist (Deadline).

Der `recover`-Parameter hat den Typ `core.async.nursery.NurseryError`. Dieses Beispiel gibt `37` zurück. Das Kind liefert die vom Eltern-Task untersuchte Nachricht.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Optionen {#options}

| Option | Akzeptierter Quelltyp oder Werte | Interpreter-Verhalten |
|---|---|---|
| `timeout` | `Duration` oder ganzzahlige Millisekunden | Ein Integer setzt eine monotone Frist in Millisekunden. Ablauf unterbricht ausstehende Kinder an kooperativen Unterbrechungspunkten und meldet `NurseryError.Timeout`, nachdem sie beendet sind. |
| `max_tasks` | `Int` | Zeichnet das konfigurierte Limit auf. Der Interpreter-Scheduler kann mehr Tasks starten. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Zeichnet die Richtlinie auf. Am Ende des Rumpfes wartet der Interpreter auf die Kinder, einschließlich verbleibender Geschwister-Tasks nach einem Fehler. Standard ist `cancel_all`. |

### Abschluss und Wiederherstellung {#completion-and-recovery}

Eine erfolgreiche Nursery gibt den Wert ihres Rumpfes zurück. Bei einem Fehler eines Kindes erhält der Eltern-Task einen `NurseryError`. Ein `recover`-Block kann einen Ersatzwert desselben Typs wie der Rumpf zurückgeben. Eine Nursery ohne `recover`-Block propagiert den Fehler weiter. Ein aus einem Kind entkommendes `throw 37` erscheint als `NurseryError.Panic` mit der Meldung `unhandled exception: 37`.

Das Timeout erfasst, wie viele direkte Kinder noch ausstanden und wie viele erfolgreich abgeschlossen hatten, als der Scheduler den Ablauf beobachtete. Ein Task, der seinen Thread blockiert oder die Unterbrechung abfängt, kann das Warten verlängern. Die ursprüngliche Ausnahme aus dem Rumpf übersteht die Bereinigung. Die `on_cancel`-Syntax erfordert externe Scheduler-Unterstützung für Abbruch, die im Interpreter nicht verfügbar ist.

## Generatoren: `fn*` und `async fn*` {#generators-fn-and-async-fn}

Verum bietet Generatoren als erstklassige Sprachfeatures, orthogonal zu `async`. Ein **synchroner Generator** `fn*` erzeugt einen Iterator; ein **asynchroner Generator** `async fn*` erzeugt einen asynchronen Iterator.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Verarbeitung {#consumption}

```verum
// Synchroner Generator → gewöhnliche for-Schleife:
for i in range(10) { print(i); }

// Asynchroner Generator → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Grammatik {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` ist nur innerhalb eines `fn*`- oder `async fn*`-Rumpfes zulässig.
- Generatoren können kein `return expr` verwenden (nur ein einfaches `return` zum Beenden).
- Alle `yield`-Ausdrücke müssen kompatible Typen liefern.

### Generatoren vs. `cofix` {#generators-vs-cofix}

Generatoren sind die *imperative* Erzeugungsform; `cofix` ist die *beobachtungsbasierte* Erzeugungsform. Siehe [Kopatterns](/de/docs/language/copatterns) für die Entscheidung, wann welche Form besser passt.

## Abbruch (Cancellation) {#cancellation}

Der Abbruch ist kooperativ. Ein Task wird als abgebrochen markiert; das nächste `.await` (oder der nächste Abbruch-Checkpoint) beobachtet das Flag und propagiert den Abbruch. Der Vertrag strukturierter Nebenläufigkeit umfasst Bereinigung und `on_cancel`-Handler. Die native Ressourcenbereinigung unterliegt der unter [Mutex / RwLock](#mutex-rwlock) beschriebenen Einschränkung; die Abbruchsyntax allein belegt nicht, dass ein Guard freigegeben wurde.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` und `join_all` warten auf alle Futures; `try_join`, `try_join3` und `try_join_all` scheitern sofort (fail fast) beim ersten `Err`.

## Kanäle {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Kanalarten nach dem Konstruktor, der sie erstellt:
- `bounded<T>(n)` / `channel<T>()` — MPSC: viele Erzeuger, EIN Verbraucher. Das Paar ist `(Sender<T>, Receiver<T>)`; `Sender` ist klonbar, `Receiver` bewusst nicht.
- `broadcast_channel<T>(n)` — viele Erzeuger, viele Verbraucher (jeder Empfänger sieht jede Nachricht). Das Paar ist `(BroadcastSender<T>, BroadcastReceiver<T>)`, und `tx.subscribe()` gibt weitere Empfänger aus.
- `oneshot<T>()` — einmaliges Senden, einmaliges Empfangen: `(OneshotSender<T>, OneshotReceiver<T>)`. Veröffentlichen, Sender-Drop, Empfänger-Poll und Empfänger-Drop synchronisieren sich unter einer einzigen Zustandssperre, sodass ein gesendeter Wert ohne fälschlichen `RecvError` höchstens einmal konsumiert wird, das Droppen beider Endpunkte ausstehende Waker und unkonsumierte Werte sofort freigibt und alle Waker-Rückrufe sowie Drops außerhalb des Mutex-Guards ablaufen.

`Channel<T>` selbst ist der einfache begrenzte Ringpuffer darunter — konstruieren Sie ihn mit `Channel.new(capacity)`, wenn Sie ein einzelnes Objekt statt eines Sender-/Empfänger-Paares benötigen.

Kanäle sind `Send`-sicher, wenn `T: Send` gilt.

## Send / Sync {#send-sync}

- `Send` — Werte dieses Typs können über Thread-Grenzen hinweg verschoben werden.
- `Sync` — `&T` kann zwischen Threads geteilt werden (äquivalent zu `&T: Send`).

Beide werden automatisch abgeleitet. Verwenden Sie `!Send` / `!Sync`, um explizit auszuschließen.

## Atomics {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` stellt die Standard-Atomic-Typen mit expliziter Speicherordnung (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`) bereit.

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` ist eine **synchrone, blockierende** Operation. Sie gibt `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` zurück; sie wird nicht dadurch asynchron, dass man `.await` hinter den Aufruf schreibt. Vermeiden Sie es, einen kooperativen Executor-Thread zu blockieren, während Sie auf eine umkämpfte Sperre warten.

Ein Guard gewährt über `Deref` Zugriff auf den geschützten Wert. Zugriff und Ressourcenlebensdauer sind getrennte Verträge: Ein erfolgreicher Lesezugriff über einen Guard belegt nicht, dass sein Verwerfen (Drop) den Mutex entsperrt.

**Bekannte Einschränkung:** Die Guard-Lebensdauer ist in beiden Backends unvollständig. Der Interpreter kann einen Mutex als entsperrt melden, während sein Guard im Gültigkeitsbereich verbleibt. Die native Bereinigung kann eine Sperre nach dem Verlassen des Gültigkeitsbereichs gehalten lassen. Überprüfen Sie die Eigentümerschaft sowohl während der Verwendung des Guards als auch bei der Freigabe; allgemeines natives RAII und Abbruchbereinigung sind nicht etabliert. Siehe [Referenzen und Ressourcenlebensdauer](/de/docs/language/references#resource-lifetime).

## Work-Stealing-Executor {#work-stealing-executor}

Die Laufzeitumgebung enthält einen Work-Stealing-Scheduler und plattformspezifische I/O-Treiber. Diese Komponenten machen einen eager Funktionsrumpf jedoch nicht unterbrechbar. Damit eine Operation am kooperativen Polling teilnimmt, muss ihre API tatsächlich ein Future zurückgeben und über dieses Future Bereitschaft melden.

Der Interpreter und das native Backend benötigen für die gewählte API getrennte Validierungen. Siehe [Ausführungsmodi](/de/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Laufzeitkonfigurationen {#runtime-configurations}

Die Scheduler-Konfiguration nutzt den Abschnitt `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # automatische Worker-Anzahl
```

Der Ausführungsmodus wird separat über `[codegen].tier` oder die CLI-Flags gewählt. Die vorgesehenen Laufzeitprofile sind unter [Laufzeitprofile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles) beschrieben; `[runtime] kind = "full"` ist kein unterstützter Profilselektor.

## Ausgearbeitete Muster {#worked-patterns}

### Fan-out / Fan-in mit begrenzter Nebenläufigkeit {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Siehe **[Kochbuch → nursery](/de/docs/cookbook/nursery)** für mehr dazu.

### Producer / Consumer mit Backpressure {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // setzt aus, wenn voll
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Die vollständige Pipeline finden Sie im **[Async-Pipeline-Tutorial](/de/docs/tutorials/async-pipeline)**.

### Wettlauf mit Timeout {#racing-with-timeout}

Starten Sie das Timeout um eine verzögerte Operation herum. Wenn `fetch(url)` eine eager `async fn` ist, wertet die Übergabe von `fetch(url)` an einen Timeout-Helfer den Abruf bereits aus, bevor der Helfer startet. Das Übergeben einer Closure oder eines expliziten Futures ist nur dann sinnvoll, wenn die API dieses Helfers sie akzeptiert und antreibt. Eine Closure, die ohne Yield blockiert, wird nicht allein dadurch unterbrechbar, dass sie als Callback übergeben wird.

Entscheiden Sie bei einer mehrstufigen Operation, ob die Frist die gesamte Operation oder jeden einzelnen Versuch abdeckt. Das Zurücksetzen eines Timeouts nach jedem empfangenen Byte erlaubt es etwa einer langsamen Gegenstelle, die gesamte Anfragezeit unbegrenzt auszudehnen.

Siehe [Kochbuch → Resilienz](/de/docs/cookbook/resilience) für das Kompositionsvokabular und prüfen Sie den Auswertungsvertrag jeder API.

## Siehe auch {#see-also}

- **[Stdlib → async](/de/docs/stdlib/async)** — Futures, Executoren, Timer.
- **[Stdlib → sync](/de/docs/stdlib/sync)** — Atomics, Locks, Barrieren.
- **[Kontextsystem](/de/docs/language/context-system)** — Propagierung.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — wie es funktioniert.
- **[Architektur → Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)** — Kontextstruktur pro Task.
- **[Kochbuch → Async-Grundlagen](/de/docs/cookbook/async-basics)**
- **[Kochbuch → Kanäle](/de/docs/cookbook/channels)**
- **[Kochbuch → Generatoren](/de/docs/cookbook/generators)**
- **[Kochbuch → nursery](/de/docs/cookbook/nursery)**
- **[Kochbuch → Scheduler](/de/docs/cookbook/scheduler)**
- **[Async-Pipeline-Tutorial](/de/docs/tutorials/async-pipeline)**
