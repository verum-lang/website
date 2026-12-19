---
sidebar_position: 10
title: "Backpressure & Lastabwurf"
description: "Dreistufiges Backpressure (poll_ready / begrenzte Kanäle / Flusskontrolle). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (Verweilzeit-Zulassung), mandantenfähiges WFQ."
locale: "de"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/de/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Drei Schichten Backpressure, keine davon verbergbar, jede einzelne
typisiert und explizit.

Quellen:

- `core/net/weft/backpressure.vr` — Schichten mit festen Grenzen und
  CoDel-Verweilzeit-Zulassung.
- `core/net/weft/adaptive.vr` — adaptive Parallelität nach Vegas.

## Drei-Achsen-Modell {#three-axis-model}

| Achse | Ort | Mechanismus |
|-------|-----|-------------|
| 1. `Service.poll_ready` | Ebene des Service-Protokolls | Gibt `Pending` (Kapazität) oder `Err(Overloaded)` (Zurückweisung) zurück. |
| 2. Begrenzte Nursery-Kanäle | Kommunikation zwischen Tasks | Der Erzeuger blockiert, wenn die nachgelagerte Warteschlange voll ist. |
| 3. Transport-Flusskontrolle | Wire-Ebene | HTTP/2 `WINDOW_UPDATE`, HTTP/3-Stream-Credits, TCP-Empfangsfenster. |

Versteckte Warteschlangen (unbegrenzte `mpsc`, unkontrolliertes Spawn-and-Forget) lassen sich
konstruktionsbedingt **unmöglich** einführen — Verums begrenzter Kanal
ist der Standard, und die unbegrenzte Variante ist nicht in der
öffentlichen Standardbibliothek enthalten.

## Schicht 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Begrenzt verfügbare Anfragen auf eine feste Ganzzahl.

```verum
// Ein aktives Semaphor, keine gespeicherte Obergrenze: die Schicht hält die Permits,
// sodass die In-Flight-Anzahl die des Semaphors ist und nichts daneben
// synchron gehalten werden muss.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Verhalten:

- Verfolgt die aktuell verfügbare Anzahl.
- `poll_ready` gibt `Pending` zurück, wenn die Obergrenze erreicht ist.
- `call` erhöht vor dem Dispatch und verringert danach.

Anwendungsfall: Schutz eines nachgelagerten Dienstes mit bekanntem Parallelitätslimit
(z. B. einer Datenbank mit kleinem Verbindungspool).

## Schicht 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Token-Bucket-Ratenbegrenzer.

```verum
// Es gibt kein `RateConfig`. Die beiden Zahlen sind Konstruktorargumente,
// und die Schicht hält den laufenden Bucket.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Verhalten:

- Füllt Tokens mit `rps` pro Sekunde auf.
- Begrenzt den Bucket auf `burst`.
- `poll_ready` gibt `Pending` zurück, bis ein Token verfügbar ist.
- `call` verbraucht ein Token.

Die `Pending`-Semantik bedeutet, dass ein Backpressure-fähiger Client (oder eine
vorgelagerte Schicht) das Limit als Warteschlange sieht, nicht als Zurückweisung. Um
stattdessen zurückzuweisen, umschließen Sie den inneren Dienst mit `LoadShedLayer`.

## Schicht 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Wandelt `Pending` der inneren Schicht sofort in `Err(Overloaded)` um.

```verum
// Nicht generisch und umschließt den inneren Service nicht — es ist ein einfacher
// Policy-Wert, den der Stack abfragt und der das Retry-After mitführt, das er
// beim Lastabwurf ankündigt.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 Sekunde
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Ein `poll_ready == Pending` des inneren Service führt unmittelbar zu
`call(req) -> Err(Overloaded)`. Die Antwort des Frameworks lautet
503 Service Unavailable, mit `retry_after_seconds` als `Retry-After`-Header.

Anwendungsfall: Edge-Server, die schnelles Fehlschlagen (Fast-Fail) gegenüber unbegrenztem Einreihen bevorzugen.
Der Client versucht es nach der vorgeschlagenen Verzögerung erneut und entlastet den Server
vom Halten einer Warteschlangentiefe.

## Schicht 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Portierung des Algorithmus `concurrency-limits` (Vegas) von Netflix.

```verum
public type AdaptiveConcurrencyLayer is { /* opak */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Verhalten:

- Misst kontinuierlich die Minimal-RTT (`alpha`) und die aktuelle RTT.
- Steigt die aktuelle RTT relativ zu `alpha` — was auf Warteschlangenbildung
  im Downstream hindeutet —, wird das Parallelitätslimit verengt.
- Liegt die aktuelle RTT auf oder unter `alpha` — die Kapazität ist nicht der
  Engpass —, wird das Limit erweitert.
- Limits skalieren mit gedämpftem Schritt bis zu einer Obergrenze hoch und bis zu einer Untergrenze herunter.

Selbstabstimmend: kein manuelles `max` zu justieren. Kombinieren Sie dies mit `LoadShedLayer` für
Edge-Anwendungsfälle, in denen bei Überlastung Zurückweisung gegenüber Einreihen bevorzugt wird.

## Schicht 1: `CoDelLayer` — Verweilzeit-Zulassung {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel auf Anwendungsebene.

```verum
// Es gibt kein `CoDelConfig` und keine Untergrenze `min_concurrency`. Die beiden
// Stellschrauben liegen neben dem laufenden Zustand direkt auf der Schicht.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // Ziel 5 ms, Intervall 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Verhalten:

- Liest den vom Listener gesetzten Header `x-weft-submitted-at`,
  um die Verweilzeit je Anfrage zu berechnen.
- Verfolgt die p95-Verweilzeit.
- Überschreitet p95 den Wert `target_ms` für `interval_ms` aufeinanderfolgende Sekunden,
  verengt dies das innere Parallelitätslimit um 25 %.
- Bleibt p95 über `interval_ms` darunter, erweitert es um 25 %, bis zu
  jener Obergrenze, welche die innere Schicht zulässt.

Anwendungsfall: Schutz der Anwendung vor Bufferbloat auf der
Anwendungsebene, unabhängig von der Warteschlangenverwaltung auf Kernel-Ebene.

## Mandantengewichtete Zulassung {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` erstellt einen Zulassungscontroller. Das
Standardquantum von `WfqLayer.new()` beträgt 1.000 Mikrosekunden. Registrieren Sie ein
positives Gewicht mit `register_tenant(name, weight)`. Eine Aktualisierung eines Gewichts
bewahrt das angesammelte Guthaben des Mandanten.

Jeder Aufruf von `admit(tenant, cost_us)` addiert `quantum × weight` zum Guthaben dieses
Mandanten. Deckt der Kontostand die positiven Kosten, zieht der Controller die
Kosten ab und lässt die Anfrage zu. Andernfalls behält er das Guthaben für den nächsten
Versuch. Nicht-positive Kosten werden abgelehnt. Nicht registrierte Mandanten teilen sich das
Guthaben `_default`, sofern ein Standard registriert wurde. Ohne Standard werden
Anfragen nicht registrierter Mandanten mit positiven Kosten zugelassen.

Der Handler liest `x-weft-tenant` und `x-weft-cost-us`. Ein fehlender Mandant
wählt `_default`. Fehlende oder nicht parsbare Kosten wählen das konfigurierte
Quantum. Eine Ablehnung gibt `WeftError.Overloaded` an den Aufrufer zurück.

## `select biased` für Handler-Event-Loops {#select-biased-for-handler-event-loop}

Für Autorinnen und Autoren von Handlern, die Verbindungs-Event-Loops schreiben:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` prüft Zweige in Deklarationsreihenfolge; ohne `biased`
randomisiert die Laufzeitumgebung die Reihenfolge der Zweige, um Verhungern zu verhindern. Verwenden Sie `biased`
für explizite Priorisierung, einfaches `select` für Fairness.

## Kompositionsreihenfolge {#composition-order}

Ein typischer Backpressure-Stack für Edge-Server:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // oder .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 5 ms Ziel, 100 ms Intervall
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // Initial/Min/Max
    .layer(LoadShedLayer.default())              // wandelt Pending in Err um
    .build();
```

Von außen nach innen:

1. WFQ plant über Mandanten hinweg — Fairness-Schranke.
2. CoDel verengt die innere Parallelität bei Bufferbloat — Gesundheitsschranke.
3. Vegas passt das Parallelitätslimit an — Kapazitätsschranke.
4. LoadShed wandelt jedes verbleibende `Pending` in 503 um — Fast-Fail-Schranke.

## Richtlinie zum Lastabwurf {#load-shedding-policy}

Bei `poll_ready() == Err(Overloaded)` antwortet das Framework wie folgt:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` mit einem
  `Retry-After`-Header (Sekunden).
- WebSocket: `Close`-Frame mit Code 1013 (Try Again Later).
- Connect / gRPC: Status `RESOURCE_EXHAUSTED` plus dem entsprechenden
  Wiederholungshinweis.

Der `Retry-After`-Wert stammt aus dem Hinweis der fehlschlagenden Schicht oder
fällt auf eine schichtspezifische Konstante zurück.

## Status {#status}

- **Implementierung**: ConcurrencyLimit, RateLimit, LoadShed, Vegas
  adaptiv, CoDel, WFQ — alle vollständig.
- **Konformität**: Tests `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` bestehen.
- **Phase**: 2 abgeschlossen; mandantenübergreifende SLA-Priorisierung ist eine
  Phase-6-Folgeaufgabe.

## Verwandte Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1-Pipeline](./connection)
- [Fehlermodell](./error)
