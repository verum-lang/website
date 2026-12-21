---
title: Grundlagen von Async / Await
description: Eagere Async-Aufrufe, explizite Futures, gespawnte Tasks und die korrekte Behandlung des Abschlusses.
locale: "de"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/de/docs/cookbook/async-basics"
---

# Grundlagen von Async / Await {#async-await-basics}

Die aktuelle Implementierung besitzt unterschiedliche Abschlusspfade für `async fn`-Aufrufe,
explizite Werte, die `Future` implementieren, und Tasks, die mit `spawn` erzeugt werden.
Die unten stehenden Einschränkungen sind beim Kombinieren dieser Pfade wichtig. Zur Syntax siehe
[Async und Nebenläufigkeit](/de/docs/language/async-concurrency).

## Eine `async fn` {#an-async-fn}

**Aktuelle Implementierungseinschränkung:** Der Aufruf einer `async fn` führt ihren
Rumpf eager aus und gibt direkt ihr Ergebnis zurück. Das Lowering erzeugt kein
pausiertes Future, das zum Starten auf `.await` wartet. Der Modifikator `async`
erlaubt Await-Punkte innerhalb der Funktion; er verzögert die Seiteneffekte des Aufrufs nicht.

Ein `spawn`-Block legt die Operation in eine Kind-Task. Das Warten auf das
Task-Handle des Schlüsselworts ruft das Ergebnis dieser Task ab:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Erwartete Ausgabe:

```text
before call
double ran
after call
double ran
async-basics: ok
```

Der erste Aufruf von `double` läuft, bevor `after call` ausgegeben wird. Der zweite
läuft innerhalb des gespawnten Blocks. `.await` auf einem direkten Async-Aufruf ist ein
Yield-Punkt um einen eager berechneten Wert; `.await` auf dem Handle des Schlüsselworts
wartet auf die Kind-Task. Siehe die
[Semantik von Async-Aufrufen](/de/docs/language/async-concurrency#async-functions)
und den [Await-Handler des Schlüsselworts](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Ein explizites Future antreiben {#driving-an-explicit-future}

Ein explizites Future implementiert `core.async.future.Future`. Seine Methode `poll`
gibt `Poll.Pending` zurück, solange noch Arbeit ansteht, und `Poll.Ready(output)`,
sobald es abgeschlossen ist. `.await` liefert den zugehörigen `Output`-Typ; diese
Ausgabe kann selbst ein `Result` sein.

Das unterscheidet sich von der Zuweisung des Ergebnisses eines eageren Async-Aufrufs an eine
Variable. Das Hinzufügen einer `Future`-Protokollannotation verzögert einen eageren
`async fn`-Aufruf nicht.

`block_on` (`core.async.executor.block_on`) ist eine Executor-API für ein explizites Future.
Übergeben Sie kein bereits berechnetes Async-Ergebnis in der Erwartung, dass der Executor
dessen frühere Seiteneffekte ausführt. Konsultieren Sie die
[Executor-Einschränkungen](/de/docs/stdlib/async#localexecutor), bevor Sie diesen Pfad wählen;
`block_on` und die expliziten Executor-APIs haben nicht dieselbe validierte Abdeckung
wie das Schlüsselwort-Beispiel oben.

## Task-Ergebnisse und Join-Fehler {#task-results-and-join-errors}

Die aktuelle Implementierung legt zwei unterschiedliche Abschlusspfade offen:

| Wert, auf den gewartet wird | Abschlusswert |
|---|---|
| Ein vom Schlüsselwort `spawn` abgeleitetes Handle | Das Ergebnis `T` des Task-Rumpfs auf dem aktuellen Schlüsselwort-Pfad. Gibt der Rumpf `Result<T, E>` zurück, ist genau das Ihr Ergebnis. |
| Das Bibliotheks-`core.async.task.JoinHandle<T>` über seine deklarierte `Future`-Implementierung | `Result<T, JoinError>`. Ist `T` bereits `Result<Value, WorkError>`, besitzt der Abschluss zwei `Result`-Schichten. |

Die Bibliotheksfunktion `core.async.task.spawn(future)` plant den
übergebenen `Future + Send`-Wert auf der aktiven `AsyncRuntime`
(`current_runtime()`) ein und gibt `JoinHandle<F.Output>` zurück. Der
Aufruf von `core.async.task.spawn` außerhalb einer aktiven `AsyncRuntime`
führt explizit zu einer Panic. Im Gegensatz dazu verwendet das ausführbare
Beispiel oben das Schlüsselwort `spawn { ... }`, das über den
Schlüsselwort-Task-Pfad des Compilers läuft und `T` direkt liefert.

Für den Bibliotheksvertrag von `JoinHandle<T>` gilt:
`Result.Ok(Result.Ok(value))` ist Anwendungserfolg,
`Result.Ok(Result.Err(error))` ist Anwendungsablehnung, und
`Result.Err(JoinError.Cancelled)` oder `Result.Err(JoinError.Panicked)`
ist ein Join-Fehler. Die beiden Varianten von `JoinError` haben keine
Nutzlast. Die Abbruchmethode heißt `cancel()`.

**Bekannte Einschränkung:** Die Schlüsselwort-Task-Repräsentation und der
Bibliotheks-Record `JoinHandle<T>` sind nicht austauschbar. Explizite
Annotationen, Record-Felder und importierte generische Wrapper können
einen anderen Prüf- oder Await-Pfad wählen. Fügen Sie einer
Schlüsselwort-Task keine Bibliotheks-Handle-Annotation hinzu, um
Abbruchmöglichkeit oder eine zusätzliche Fehlerschicht zu erhalten.
Insbesondere ist nicht belegt, dass ein Fehler einer Schlüsselwort-Task
als `JoinError` ankommt, nur weil diese Variante in der Bibliothek
deklariert ist. Der Unterschied ist sichtbar in den
[Await-Regeln der Typprüfung](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
dem [Await-Lowering](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
und der [Bibliotheks-Task-Implementierung](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Schlüsselwort-Handles lassen sich in einer inferierten Liste sammeln, etwa einer mit
`let mut pending = List.new()` initialisierten. Behalten Sie den inferierten Handle-Typ bei,
statt die Sammlung mit dem nicht zugehörigen Bibliotheks-Record zu annotieren.

Beim Einsammeln von Task-Ergebnissen wird jedes Handle genau einmal konsumiert. Muss Ihre
Operation jede Kind-Task vor dem Commit von Daten beenden, merken Sie sich Fehler, während
Sie die übrigen Kind-Tasks joinen, und entscheiden erst danach über den Commit. Beim ersten
Anwendungsfehler zurückzukehren belegt nicht, dass Geschwister-Tasks beendet sind. Beispiele,
die nur den Erfolgsfall zeigen, belegen keine Bereinigung bei Panic oder Abbruch; validieren
Sie diese Pfade in dem Ausführungsmodus, den Sie produktiv einsetzen.

## Timeouts und Abbruch {#timeouts-and-cancellation}

Argumente werden ausgewertet, bevor eine Funktion sie erhält. Ein eagerer Async-Aufruf,
der an `timeout`, `join` oder einen anderen Future-Kombinator übergeben wird, wird dadurch
nicht lazy. Verwenden Sie ein explizites Future oder die dokumentierte Form für verzögerte
Operationen der jeweiligen API, wenn die Grenze die Operation umschließen muss.
Selbst ein verzögerter blockierender Aufruf benötigt einen Unterbrechungsmechanismus oder
kooperatives Polling, damit ein Timeout seine Arbeit stoppt.

Ein `.await` ist keine universelle Abbruchprüfung. Abbruch und Bereinigung hängen von
der Operation, dem Executor und dem Backend ab. Halten Sie blockierende Arbeit aus kritischen
Abschnitten heraus und halten Sie keine Sperre, während Sie auf unabhängige E/A warten.
Siehe die [Abbruch-APIs](/de/docs/stdlib/async#cancellation) und die
[Einschränkungen bei Guard-Lebensdauern](/de/docs/language/async-concurrency#mutex-rwlock).

## Verworfene Ergebnisse {#discarded-results}

Das Verwerfen des Ergebnisses eines eageren Async-Aufrufs führt dennoch seinen Rumpf aus.
Das Verwerfen eines expliziten Futures treibt dessen `poll`-Implementierung nicht an, und
das Verwerfen eines Task-Handles belegt nicht, dass die Kind-Task beendet wurde. Behandeln
Sie das Anwendungsergebnis und behalten Sie das betreffende Future oder Task-Handle, bis
die Abschlussanforderungen Ihrer Operation erfüllt sind.

## Siehe auch {#see-also}

- [Async und Nebenläufigkeit](/de/docs/language/async-concurrency) — Syntax und Ausführungsgrenzen.
- [`core.async`](/de/docs/stdlib/async) — API-Signaturen und Backend-Einschränkungen.
- [Nursery](/de/docs/cookbook/nursery) — Task-Scopes.
- [Kanäle](/de/docs/cookbook/channels) — Kommunikation zwischen Tasks.
- [Generatoren](/de/docs/cookbook/generators) — `fn*` und `async fn*`.
