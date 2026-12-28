---
title: Strukturierte Nebenläufigkeit mit nursery
description: Kind-Tasks gruppieren, am Blockende zusammenführen und einen typisierten Fehler abfangen.
locale: "de"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/de/docs/cookbook/nursery"
---

# Strukturierte Nebenläufigkeit mit `nursery` {#structured-concurrency-with-nursery}

Eine **nursery** gruppiert Kind-Tasks. Der Interpreter führt sie bei
jedem Verlassen des Rumpfes zusammen, solange dessen lokale Werte noch
leben. Ein Kind kann einen typisierten Fehler an den umgebenden
`recover`-Block melden.

Verums nursery-Grammatik:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Fehler eines Kind-Tasks abfangen {#recover-a-child-failure}

Worker und Aufrufer teilen sich die `NurseryError`-Deklaration. Der
Aufrufer prüft die konkrete Meldung und gibt `37` zurück.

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

## Scheduling-Optionen {#scheduling-options}

Ein ganzzahliges Timeout legt das Budget in Millisekunden fest. Der
Interpreter prüft die monotone Frist, wenn ein Kind pausiert (`yield`)
oder auf Arbeit wartet (`await`). Läuft die Zeit ab, unterbricht die
nursery ausstehende Arbeit und wartet auf deren Beendigung. Ein Kind,
das die Unterbrechung abfängt oder seinen Thread blockiert, kann diese
Wartezeit verlängern. Der Interpreter erfasst `max_tasks` und
`on_error`. Deren Scheduling-Verhalten ist in der Sprachreferenz
beschrieben. [Nursery-Optionen](/de/docs/language/async-concurrency#options)

## Begrenzte Parallelität {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Verwendung:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) liefert das nicht-blockierende
Parallelitätslimit; `Mutex.lock()` (`core.sync.mutex`) ist synchron und wird
erst nach Abschluss von `.await` angefordert. Beim regulären Verlassen führt die
nursery alle Kind-Tasks zusammen.

## Fire-and-Forget mit Supervision {#fire-and-forget-with-supervision}

Für langlebige Hintergrund-Tasks, die Neustart-Semantik benötigen —
verwenden Sie `Supervisor` statt `nursery`:

`Supervisor` ist ein **Protokoll** ohne Implementor im Codebaum;
`SupervisorHandle` ist die konkrete Implementierung. Die Startfunktion
eines Kindes ist ein Argument an `supervise`, kein Feld seiner
Spezifikation — `ChildSpec` trägt nur Richtlinien: `name`, `restart`,
`shutdown_timeout_ms`, `max_restarts`, `restart_window_secs`,
`priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 Neustarts pro 60 s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Supervisoren erweitern die nursery-Semantik um Neustart-Richtlinien —
siehe [`stdlib/runtime`](/de/docs/stdlib/runtime).

## Handler {#handlers}

Verwenden Sie `recover |error| { ... }`, um den Fehlschlag eines
Kind-Tasks zu behandeln. Der Rumpf und sein Recovery-Ausdruck müssen
denselben Typ liefern. Ein geworfener `NurseryError` behält seine
Variante und Nutzlast. Hat die nursery keinen Recovery-Handler, erhält
die umgebende Funktion den Fehler.

Ein vorzeitiges `return` wartet auf die Kind-Tasks, bevor lokale Werte
freigegeben werden. Externe Abbrüche über `on_cancel` erfordern
Unterstützung durch den Scheduler.

## Fallstricke {#pitfalls}

### Greifen Sie nicht aus der nursery nach außen auf Ressourcen zu, die sie verwaltet {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Eine nursery kann einen Task mittendrin abbrechen; der Zugriff nach
„außen“ kann halbfertigen Zustand hinterlassen:

```verum
// Falsch: `result` kann bei Abbruch inkonsistenten Teilzustand enthalten
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (syntaktisch abgelehnt: `result` wird ohne Mutex veränderlich geteilt)

// Richtig: `result` auf den Rumpf der nursery beschränken und erst nach `.await` sperren
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Verwenden Sie `Supervisor` für Neustarts {#use-a-supervisor-for-restart}

`nursery`-Tasks werden bei einem Fehlschlag nicht neu gestartet. Für
langlebige Dienste nach dem Prinzip *„Wenn der Worker abstürzt, starte
einen neuen“* verwenden Sie `SupervisorHandle`.

### Ein `spawn` ohne `nursery` ist weiterhin zulässig {#a-spawn-without-a-nursery-is-still-legal}

Ein bloßes `spawn` ohne umschließende nursery gibt ein `JoinHandle`
zurück, auf das der Aufrufer warten (`await`) muss. Das eignet sich für
Ad-hoc-Joins zweier Tasks (`let h = spawn work(); ...; h.await;`), macht
aber die Garantie unmöglich, dass der Task seinen Aufrufer nicht
überleben kann.

### Verschachtelte Nurseries {#nesting-nurseries}

Eine innere nursery führt ihre eigenen Kind-Tasks zusammen. Wenn ein
Kind eine eigene nursery erzeugt, wartet der äußere Bereich auf dieses
Kind als einzelnen Task.

## Siehe auch {#see-also}

- **[async → nursery](/de/docs/stdlib/async)** — vollständige API.
- **[runtime → supervision](/de/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/de/docs/language/async-concurrency)** —
  Grammatik und normative Referenz.
- **[Resilienz](/de/docs/cookbook/resilience)** — Wiederholungsversuche,
  Circuit Breaker und Bulkheads auf Basis von Nurseries.
- **[Kanäle](/de/docs/cookbook/channels)** — für die Kommunikation
  zwischen Tasks innerhalb einer nursery.
- **[Tutorial: Asynchrone Pipeline](/de/docs/tutorials/async-pipeline)**
  — produktionsnahes Beispiel.
