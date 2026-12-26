---
sidebar_position: 16
title: Fehlerbehandlung
description: "Verum-Dokumentation: Fehlerbehandlung."
locale: "de"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/de/docs/language/error-handling"
---

# Fehlerbehandlung {#error-handling}

Verum bietet eine fünfstufige Verteidigung gegen Fehler:

1. **Mit Typen verhindern** — Verfeinerungen machen ganze Fehlerklassen nicht darstellbar.
2. **Statische Verifikation** — SMT beweist Verpflichtungen bereits vor der Laufzeit.
3. **Explizite Behandlung** — `Result<T, E>` und `Maybe<T>` sind Werte.
4. **Fehlertoleranz** — Supervision, Neustart, Circuit Breaker.
5. **Panic-Eingrenzung** — `panic` als letzter Ausweg, isoliert.

## `Result<T, E>` {#result}

Der kanonische Fehlertyp:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Weiterleiten mit `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // bei Err vorzeitig zurückkehren
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` entpackt `Result.Ok` oder `Maybe.Some`. Außerhalb eines `try`-Blocks in demselben aufrufbaren Konstrukt kehrt ein Fehlschlag vorzeitig aus der nächstgelegenen umschließenden Funktion oder Closure zurück. Deren Rückgabetyp wählt die `FromResidual`-Konvertierung aus. Ein Record-Feld, Funktionsargument oder annotierter lokaler Wert kann einen erwarteten Typ für einen Ausdruck vorgeben; diese Rückkehrgrenze ändert sich dadurch nicht.

Eine Callback-Schranke wie `F: fn(Int) -> Result<Int, E>` liefert den Fehlertyp `E` der Closure aus dem ausgewählten Aufruf. Ein verschachtelter Callback leitet `?` über seinen eigenen Ergebnistyp weiter.

Eine benannte generische Funktion kann ebenfalls die Wiederherstellungsoperation bereitstellen. Bei gegebenem `value: Result<T, ParseError>` wählt die Übergabe von `recover<X>(ParseError) -> Result<X, FrameError>` an `value.or_else(recover)` `X = T` und erzeugt `Result<T, FrameError>`. Jeder Typparameter der benannten Funktion muss durch den Aufruf bestimmt sein.

Verwenden Operand und Rückgabetyp unterschiedliche Fehlertypen, wird `Result<_, F>` über `E.from(error)` mit der Schranke `E: From<F>` in `Result<_, E>` weitergeleitet. Das Weiterleiten von `Maybe.None` in ein `Result` erfordert `E: Default` und gibt `Result.Err(E.default())` zurück. Umgekehrt gibt das Weiterleiten eines `Result.Err` in `Maybe` den Wert `Maybe.None` zurück und verwirft den Fehler. Verwenden Sie `ok_or` oder `ok_or_else` vor `?`, wenn ein fehlender Wert einen spezifischen Fehler erfordert.

Siehe [die Konvertierungstabelle der Standardbibliothek](/de/docs/stdlib/base#controlflow-and-try) für die Verträge von `Try` und `FromResidual`.

### Ergebnisse sammeln und partitionieren {#collecting-and-partitioning-results}

`collect_results` gibt die erfolgreichen Werte in ihrer Reihenfolge zurück und stoppt, sobald es auf einen Fehler stößt. `partition_results` konsumiert die gesamte Eingabe und behält die ursprüngliche Reihenfolge innerhalb jeder seiner beiden Ausgabelisten bei.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Benutzerdefinierte träge Quellen implementieren `core.base.iterator.ConsumingIterator`. Deklarieren Sie dessen `Item` als `Result<T, E>`. Jeder Aufruf von `into_next(self) -> Maybe<(Self.Item, Self)>` konsumiert den aktuellen Cursor. Geben Sie `Maybe.Some((item, next_cursor))` für ein Element und `Maybe.None` am Ende zurück. So kann ein Sammler jedes Element behalten, während er den Rest des Cursors vorantreibt oder verwirft. Eine zurückgegebene Referenz muss einen Referenten haben, der den konsumierten Cursor überlebt. Die optionale Methode `remaining_lower_bound` liefert einen Kapazitätshinweis und liefert standardmäßig null.

## `throws` {#throws}

Manche Funktionen deklarieren eine typisierte Fehlergrenze:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // kann ParseError werfen
    resolve(text_addr)?                    // kann DnsError werfen
}
```

- `throws(E)` deklariert die vorgesehenen geworfenen Fehlertypen. Ein `throw` außerhalb von `try/recover` bei fehlender oder inkompatibler `throws`-Deklaration erzeugt derzeit eine Warnung. Diese Annotation beweist nicht, dass jeder Fehlschlag behandelt wird.
- `throw ErrorValue` konstruiert und leitet weiter.
- Mehrere Fehlertypen werden als `throws(A | B | C)` geschrieben — der Compiler synthetisiert den Summentyp.

## `try` / `recover` / `finally` {#try-recover-finally}

Strukturierte Fehlerbehandlung:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — Block, der werfen kann.
- `recover` — Pattern Matching über den Fehler.
- `finally` — läuft immer (Erfolg, Fehlschlag oder vorzeitige Rückkehr).

Eine Variante im Closure-Stil:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Jeder Wiederherstellungs-Handler besitzt seine eigenen Musterbindungen. Sie stehen in der Guard-Bedingung und im Rumpf dieses Handlers zur Verfügung und sind in Geschwister-Handlern oder nach `recover` nicht verfügbar. Eine Guard-Bedingung muss den Typ `Bool` haben, unabhängig davon, ob der Typ des umgebenden Ausdrucks inferiert oder annotiert ist. Ein Handler darf eine äußere Bindung verschatten, ohne sie nach dem Verlassen des Handlers zu ersetzen.

Verlässt eine Ausnahme einen Gültigkeitsbereich, räumt die Bereinigung die lebenden Eigentümer ab, bevor der umschließende Handler die Ausnahme erhält. Löst ein synchroner `Drop.drop`-Destruktor beim regulären Verlassen eines Gültigkeitsbereichs ein explizites `throw` aus — ob als Skalarwert oder als einmalig besessener Record, einschließlich `Heap<T>`-Drops und Geschwister-Drops von Tupeln —, bleibt der geworfene Wert über `try ... recover` sowohl auf Quell- als auch auf serialisierten VBC-Images erhalten, getrennt von Laufzeit-`PanicInfo`-Paketen aus `panic(...)`. Benannte besessene lokale Variablen, die an `throw` übergeben werden, sowie besessene Bindungen, die von `recover` erfasst werden, werden jeweils genau einmal sauber verworfen. Löst eine `Drop`-Methode aus, während bereits eine frühere Ausnahme abgerollt wird, meldet die Laufzeitumgebung den sekundären Fehler auf der Standardfehlerausgabe, setzt die Bereinigung fort und liefert die ursprüngliche Ausnahme an `recover`.


### Verschachtelte aufrufbare Konstrukte und Wiederherstellung {#nested-callables-and-recovery}

Innerhalb eines `try`-Blocks leitet `?` einen Fehlschlag an den Wiederherstellungs-Handler in diesem aufrufbaren Konstrukt weiter. Eine verschachtelte Funktion oder Closure besitzt ihren eigenen Wiederherstellungsbereich: Das Deklarieren einer Closure innerhalb eines äußeren `try` führt nicht dazu, dass das äußere `recover` das eigene `?` der Closure abfängt. Ohne ein lokales `try` gibt eine Closure, die ein `Result` zurückgibt, ihren Fehler an ihren Aufrufer zurück, auch dann, wenn sie erst nach Beendigung des umgebenden `try` aufgerufen wird.

Ein `try` innerhalb der Closure behandelt Fehlschläge lokal. Das umgebende aufrufbare Konstrukt behält seinen eigenen Handler für nachfolgende Ausdrücke. Wendet der Aufrufer innerhalb seines eigenen `try` den Operator `?` auf das zurückgegebene `Result` der Closure an, nutzt diese separate Weiterleitung den Wiederherstellungs-Handler des Aufrufers.

## Fehler mit Verfeinerungen verhindern {#preventing-errors-with-refinements}

Verfeinerungstypen machen ganze Fehlerkategorien unerreichbar:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Es gibt keinen `Err(DivByZero)`-Fall, weil `b` nicht null sein kann — es ist ein Typfehler, `divide` mit einem `b` aufzurufen, das null sein könnte.

## Supervision {#supervision}

Für langlebige nebenläufige Systeme überwacht `SupervisorHandle` (als
Implementierung des `Supervisor`-Protokolls in `core.runtime.supervisor`)
fehlgeschlagene Kind-Tasks und startet sie gemäß einer
`SupervisionStrategy` neu:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` akzeptiert eine Future-Fabrik (`fn() -> F`), sodass der
Supervisor bei jedem Neustart ein frisches Future erzeugen kann, gepaart
mit einer `ChildSpec`, die mit einer `SupervisorRestartStrategy`
(`Permanent`, `Transient` oder `Temporary`) konfiguriert ist. Rufen Sie
`sup.shutdown().await` auf, um den Supervisor und alle überwachten
Kind-Tasks sauber zu beenden.

Supervisions-Strategien (`SupervisionStrategy`):
- `OneForOne` — nur den fehlgeschlagenen Kind-Task neu starten, Geschwister-Tasks weiterlaufen lassen.
- `OneForAll` — den fehlgeschlagenen Kind-Task und alle seine Geschwister-Tasks neu starten.
- `RestForOne` — den fehlgeschlagenen Kind-Task und alle danach gestarteten Kind-Tasks neu starten.

## Circuit Breaker {#circuit-breakers}

Für unzuverlässige nachgelagerte Abhängigkeiten:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Der Breaker umschließt Closures nicht direkt — prüfen Sie die Zulässigkeit vor dem Aufruf.
// Er beantwortet, ob ein Aufruf zulässig ist, und wird darüber informiert, wie der Aufruf ausging.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` entspricht demselben Objekt mit den oben gezeigten Werten. Nach `failure_threshold` aufeinanderfolgenden Fehlschlägen öffnet der Breaker; `is_call_allowed` antwortet mit `false`, bis `reset_timeout_ms` vergangen sind, und lässt dann `half_open_max_calls` Prüfaufrufe zu, bevor er wieder schließt.

Entscheidung und Rückmeldung getrennt zu halten, ist bewusst gewählt: Der Breaker besitzt zu keinem Zeitpunkt das Future, sodass er für einen asynchronen Aufruf, einen blockierenden Aufruf oder einen selbst gezählten Batch identisch funktioniert.

## Wiederholungsversuche {#retries}

Übergeben Sie die Richtlinie als veränderliche Referenz und liefern Sie eine Funktion, die pro Versuch ein Future erzeugt. Das Future gibt den Wert oder Fehler dieses Versuchs zurück.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` und `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` löst ein Panic aus, wenn `cond` falsch ist (oder wird in Release-Builds mit `@cfg(release)` + `@verify(static)`-Beweis entfernt).
- `panic(msg)` wickelt den aktuellen Task ab (Unwinding). In einem überwachten Kontext entscheidet der Supervisor, wie zu reagieren ist. Außerhalb eines Supervisors bricht `panic` den Prozess ab.

`unreachable()` und `todo()` sind Panics mit der üblichen Semantik.

## Kein `panic` für Kontrollfluss verwenden {#don-t-use-panic-for-control-flow}

Panics sind für „Das darf niemals passieren“ gedacht. Verwenden Sie `Result` / `Maybe` für „Das könnte fehlschlagen“.

## Fehler und `Drop` {#errors-and-drop}

Behandeln Sie `Drop.drop` im API-Design als unfehlbare Bereinigung. Obwohl ein explizites `throw` während eines regulären synchronen Drops an den umschließenden `recover`-Handler propagiert wird (und ein sekundärer Destruktorfehler beim Abrollen auf der Standardfehlerausgabe gemeldet wird, während die ursprüngliche Ausnahme primär bleibt), sollte eine Bereinigung, die legitim fehlschlagen kann, eine fehlbare Methode `close()` mit `Result`-Rückgabe bereitstellen, damit Aufrufer Fehler explizit behandeln.

## Ausgearbeitetes Beispiel — Komposition der fünf Ebenen {#worked-example-composing-the-five-layers}

Ein fehlertoleranter Client für einen unzuverlässigen entfernten Dienst berührt jede Ebene in der richtigen Reihenfolge:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry ist eine FREIE Funktion, die eine Konfiguration entgegennimmt, keine Methode auf einem
        // `retry`-Objekt: `execute_with_retry_config(f, config)` in
        // `core.async.spawn_with`. Sie kehrt nach `max_retries` zurück, sodass
        // ERSCHÖPFUNG DAS `Err` IST — es gibt kein `retry.exhausted()`-
        // Prädikat zum Abfragen, und die Wiederholungsversuche finden im Inneren statt.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Ebene für Ebene:

1. **Verhindern** — `events: NonEmpty<Event>` eliminiert den Grenzfall eines leeren Batches bereits an der Aufrufgrenze.
2. **Verifizieren** — das Wiederholungsbudget steckt in `RetryConfig`, sodass der Compiler weiß, dass der Zweig erst nach Ausschöpfung des Wiederholungsbudgets erreichbar ist.
3. **Behandeln** — `Result` wird durchgereicht, ohne `?`-Abkürzungen, die das Circuit-Open-Signal verdecken würden.
4. **Tolerieren** — `CircuitBreaker` und `RetryConfig` greifen ineinander; ein Supervisor oberhalb dieser Funktion würde sie bei einem Panic neu starten.
5. **Eingrenzen** — nirgendwo ein `panic`; der Aufrufer sieht stets ein typisiertes `Error`.

Siehe **[Kochbuch → Resilienz](/de/docs/cookbook/resilience)** für die Einbindung des Supervision-Baums rund um diese Funktion.

## Siehe auch {#see-also}

- **[Funktionen](/de/docs/language/functions)** — `throws`, `ensures`, `requires`.
- **[Stdlib → base](/de/docs/stdlib/base)** — `Result`, `Maybe`, Fehlertypen.
- **[Verifikation → Verträge](/de/docs/verification/contracts)** — wie Verträge Fehler in Verpflichtungen zur Kompilierzeit verwandeln.
- **[Kochbuch → Resilienz](/de/docs/cookbook/resilience)** — Retry + Circuit Breaker + Supervision in einer vollständigen Pipeline.
- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** — wie strukturierte Nebenläufigkeit und Abbruch mit dem Fehlerfluss zusammenwirken.
