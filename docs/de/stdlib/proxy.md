---
title: "core.net.proxy — L7-Reverse-Proxy-Toolkit"
description: "Upstream-Verbindungspools, aktive Health Checks, Load Balancer (Round-Robin, Random, Weighted Least-Conn), Circuit Breaker im Hystrix-Stil, Retry-Layer mit Budgets sowie Token-/Leaky-/Sliding-Window-Rate-Limiter. Die Bausteine für API-Gateways und Service-Mesh-Datenebenen."
status: partial
locale: "de"
canonicalId: "stdlib/proxy"
canonicalSha256: "63d9925787427192"
slug: "/de/docs/stdlib/proxy"
---

# `core.net.proxy` — Reverse-Proxy-Toolkit {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` ist die *komponierbare Middleware*-Hälfte von Verums
Reverse-Proxy-Stack. Während `core.net.weft` das vollständige serverseitige
Framework bereitstellt (Routing, Middleware-Pipeline, Request-/Response-Typen,
Arena-Verwaltung), liefert `core.net.proxy` die einzelnen Resilienzprimitive,
die in jedem produktiven Proxy vorkommen: Upstream-Pools, Health Checks,
Load Balancer, Circuit Breaker, Retry-Layer und Rate-Limiter.

Jedes Modul ist eigenständig nutzbar — der Circuit Breaker kann einen
Datenbanktreiber umschließen, der Rate-Limiter kann nach authentifiziertem Benutzer
schlüsseln —, aber alle lassen sich über die gemeinsamen Protokolle `Layer` /
`Handler` sauber in einer Weft-Middleware-Pipeline kombinieren.

## Design-Begründung {#design-rationale}

Die Aufteilung in sechs Bausteine (Rate-Limit, Retry, Timeout,
Upstream-Pool, Health-Check, Circuit-Breaker) ist die konvergente
Form, bei der jeder produktive L7-Proxy ankommt — Envoy, HAProxy und
Pingora stellen denselben Satz unter verschiedenen Namen bereit. Dieses
gemeinsame Vokabular (Zustände, Schwellwerte, Budgets) macht die
Verum-Proxy-Komponenten auf Betriebsebene direkt austauschbar:
Betreiber, die ein Envoy-Runbook lesen, können den Verum-Stack steuern,
ohne Konzepte neu erlernen zu müssen.

## Modulaufbau {#module-layout}

| Untermodul | Zweck |
|------------|-------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — TCP-Wiederverwendung pro Origin |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — Probe-Ergebnisse und Zustandsübergänge |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — dreistufiger Zustandsautomat im Hystrix-Stil |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — exponentielles Backoff mit globalem Budget |
| `core.net.proxy.rate_limit` | `RateLimiter`-Protokoll + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + Pool {#upstream-pool}

`Upstream` identifiziert einen Origin anhand von Schema, Host und Port. Sein Label und Gewicht können variieren, ohne den Verbindungspool-Schlüssel zu ändern. `UpstreamPool.acquire` öffnet einen TCP-Stream oder entnimmt einen frischen inaktiven Stream für diesen Origin. Das zurückgegebene `ConnectionLease` besitzt den Stream bis zur Freigabe exklusiv.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Freigabe eines Streams {#releasing-a-stream}

Das Verwerfen des Leases macht dessen Stream wiederverwendbar. Nach einem Anwendungs- oder Protokollfehler rufen Sie `lease.close()` auf, um den Stream zu verwerfen. `lease.stream_mut()` leiht den TCP-Stream aus, solange das Lease aktiv ist. Wenden Sie TLS separat an, wenn ein Origin eine verschlüsselte Verbindung erfordert.

Der Standardpool hält bis zu 100 inaktive Streams über alle Origins und 10 pro Origin. Eine Kapazität von null deaktiviert die Aufbewahrung. Ist ein Origin voll, ersetzt der Pool dessen ältesten inaktiven Stream. Ist die Gesamtkapazität erschöpft, schließt eine Freigabe an einen Origin unterhalb seiner Obergrenze den eingehenden Stream. `idle_count(&origin)` meldet gespeicherte Einträge. Beim Checkout werden Einträge verworfen, deren Leerlaufalter `idle_timeout_ms` oder deren Alter seit dem Öffnen die konfigurierte maximale Lebensdauer erreicht hat. Beide Altersangaben verwenden monotone Zeit. Das Standard-Leerlauf-Timeout beträgt 90 Sekunden, und eine maximale Lebensdauer von null erlaubt ein unbegrenztes Alter.

## Health Checks {#health-checks}

`ActiveHealthChecker` verbindet ein `Upstream` und ein gemeinsam genutztes
`ProxyHealthStatus` mit einer `HealthCheck`-Richtlinie. Ein Transport implementiert
das asynchrone `HealthProbe.probe(&self, upstream, path, timeout_ms)` und gibt
`Result<Bool, HealthCheckError>` zurück. Eine erfolgreiche Probe gibt `Ok(true)`
zurück, eine erfolglose Antwort `Ok(false)` und ein Transportfehler `Err`.

`tick` zählt einen Versuch und zeichnet eine Antwort auf. Transportfehler gibt es
an den Aufrufer zurück. Die periodische `run`-Schleife erfasst jeden solchen Fehler als
eine fehlgeschlagene Probe und fährt nach dem konfigurierten Intervall fort.
`HealthCheck.active(period_ms, path)` verwendet ein Timeout von 1.000 ms, markiert den
Upstream nach drei aufeinanderfolgenden Fehlschlägen als ungesund und stellt ihn nach
zwei aufeinanderfolgenden Erfolgen wieder her. `stop()` fordert das Beenden der Schleife an.
Deaktivierte und passive Richtlinien kehren sofort aus `run` zurück.

## Load Balancer {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Richtlinie | Wann verwenden |
|------------|----------------|
| `RoundRobin` | Gleichmäßige Last, homogene Upstreams — die einfachste Option |
| `Random` | Schiefe Lastverteilung; vermeidet Koordinationskosten und Thundering-Herd auf einem „Next“-Zähler |
| `WeightedLeastConn` | Gemischte Kapazitäten; wählt `argmin(in_flight / weight)` — Standard in Envoy / HAProxy |

`LbPool.pick(request_salt)` gibt den ausgewählten Eintragsindex als `Maybe<Int>` zurück.
Ein leerer Pool oder ein Pool ohne gesunde Einträge gibt `Maybe.None` zurück.
`entry(index)` leiht den entsprechenden Eintrag aus und gibt für einen negativen oder
außerhalb des Bereichs liegenden Index `Maybe.None` zurück. Rufen Sie `mark_acquire()` beim
Zuweisen der Anfrage und `mark_release()` nach deren Abschluss auf. Weighted Least Connections
behandelt Gewichte unter eins als eins. Im Interpreter aktualisiert das Markieren eines
Eintrags die nächste Auswahl. Das Erstellen dieses Pools für natives macOS kann beim
Spezialisieren der geteilten atomaren Zähler in seinem Konstruktor fehlschlagen.

## Circuit Breaker (dreistufig nach RFC-Muster) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: beliebiger Fehler
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Fehlerklassifizierung {#failure-classification}

Der Circuit Breaker zählt einen Aufruf genau dann als *Fehlschlag*, wenn **entweder**:

- Der innere Handler `Err(_)` zurückgegeben hat UND die `ErrorCategory` des Fehlers
  `Transient` oder `Upstream` ist (gemäß der Wiederholbarkeitsmatrix der Net-Framework-Spezifikation §5.6).
- Der Antwortstatus `502 / 503 / 504` ist.

4xx-Antworten sind **keine** Fehlschläge — eine fehlerhafte Client-Anfrage soll
den Circuit Breaker nicht für alle anderen Clients auslösen. Dies ist die zentrale
Spezifikationserkenntnis, die die Fehlerklasse „blindes Wiederholen bei 400 Bad Request“ vermeidet.

## Retry-Layer mit Budgets {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* Obergrenze Retries/Sek. */ 100);
// `new` akzeptiert NUR die Versuchsobergrenze; Backoff und Budget sind Builder-
// Schritte, keine Konstruktorargumente.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Exponentielles Backoff: Der *i*-te Wiederholungsversuch wartet `2^i × backoff_base_ms`,
begrenzt auf `backoff_max_ms`. Das optionale `RetryBudget` ist ein gemeinsam genutzter
Token-Bucket, der *Retry-Stürme* verhindert — wenn jeder Upstream beeinträchtigt ist,
verstärkt das Wiederholen nur den Ausfall. Eine typische Konfiguration sind 10 % der
aktuellen RPS als Spielraum; das Budget wird periodisch über einen Timer-Task mit `refill` aufgefüllt.

### Wiederholbarkeit {#retryability}

Standardmäßig leitet der Layer eine nicht-idempotente Anfrage wie POST einmal weiter und
gibt deren Upstream-Antwort einschließlich Status und Body zurück.
Bei einer idempotenten Anfrage wie GET kommen HTTP 502, 503 und 504 sowie Fehler der
Kategorien `Transient` oder `Upstream` für einen weiteren Versuch infrage.
Der Layer prüft das gemeinsame Budget, bevor er das Backoff abwartet. Ist das Budget
erschöpft, gibt er den letzten Upstream-Fehler zurück. Bei HTTP 503 lautet dieser Fehler
`WeftError.UpstreamIo("upstream 503")`. Ein erfolgreicher Wiederholungsversuch gibt die neue
Upstream-Antwort zurück.

## Rate-Limiting {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after für 429-Antworten

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Drei klassische Algorithmen, die alle `RateLimiter` implementieren:

| Limiter | Semantik | Anwendungsfall |
|---------|----------|----------------|
| `TokenBucket` | Kapazität *C*, Nachfüllrate *R* — erlaubt Bursts bis *C*, langfristige Rate *R* | Faire Limits mit tolerierten Bursts (API-Schlüssel) |
| `LeakyBucket` | Abfluss mit fester Rate durch eine Warteschlange der Kapazität *C* — glättet die Ausgabe auf exakt *R* Req/s | Egress-Shaping, Anpassung der Ausgaberate |
| `SlidingWindow` | *N* Ereignisse in den letzten *W* Sekunden mit geglättetem Übertrag | Strikte „*N* pro Minute“-Kontingente, keine Bursts |

Ein `cost`-Parameter erlaubt es Aufrufern, ungleichförmige Operationen abzurechnen: z. B.
lässt `try_admit(cost = 10)` für einen schweren Endpunkt eine Anfrage zehn Tokens aus
demselben Bucket verbrauchen.

### Schlüsselbasierte Limiter {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Fächern Sie einen Limiter pro Schlüssel auf — pro IP, pro authentifiziertem Benutzer,
pro API-Token. Der Schlüsselraum wird durch eine Kapazität in der Map sowie eine
LRU-Verdrängungsrichtlinie begrenzt, sodass ein böswilliger Aufrufer den Speicher nicht
mit immer neuen Schlüsseln erschöpfen kann.

## Komposition in einer Weft-Pipeline {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` ist ein PROTOKOLL (`core/net/weft/service.vr`) und hat keinen
    // `builder`; der Typ, der Layer komponiert, ist `ServiceBuilder`, und er
    // umschließt den INNERSTEN Service — hier den Handler, der den Pool BESITZT —
    // und ruft dann `build()` auf.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Jeder `Layer` implementiert dasselbe Protokoll (umschließt einen `Handler`, erzeugt
einen neuen `Handler`), sodass die obige Schichtung von *innen nach außen* gelesen wird:
zuerst Rate-Limit, dann Circuit-Breaker, dann Retry, schließlich der Handler, der auf den
Upstream-Pool zugreift.

Die Layer-APIs verwenden diese Deklarationen:

* Der Rate-Limit-Layer ist **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), konstruiert über
  `new(rate_per_sec, burst)`. `RateLimiter` ist das PROTOKOLL, das
  `TokenBucket` und Konsorten implementieren, und es hat keinen
  `token_bucket`-Konstruktor;
* `RetryLayer.new` nimmt **ein** Argument, `max_attempts`. Backoff und
  Budget sind Builder-Methoden — `.with_backoff(base_ms, max_ms)` und
  `.with_budget(..)` — keine Positionsparameter, und der Wrapper ist
  `Maybe.Some`, niemals bloßes `Some`;
* **`UpstreamPool` ist kein Layer.** Er besitzt kein `as_layer`, und ihn in
  den Stack zu setzen beschreibt die Architektur falsch: Der Pool ist eine
  Ressource, die der innerste Handler hält, kein Wrapper um einen Handler. Ein
  Layer umschließt einen `Handler`; der Pool ist der Ort, an den der umschlossene
  Handler schließlich Bytes sendet.

## Hinweise zur Performance {#performance-notes}

| Operation | Kosten |
|-----------|--------|
| `TokenBucket.try_admit` | 1 × atomares Fetch-Sub + Uhrabfrage — ~15 ns |
| `CircuitBreaker`-Durchlauf (Zustand Closed) | 1 × atomares Load — ~5 ns |
| `UpstreamPool.acquire` (Treffer) | 1 × Mutex + FIFO-Pop — ~80 ns |
| `UpstreamPool.acquire` (Fehltreffer, neues TCP öffnen) | begrenzt durch OS — 0,1 ms bis 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 atomares Load / Eintrag |

Alle Atomics verwenden `MemoryOrdering.AcqRel` auf dem Verbrauchspfad und
`Release` auf dem Nachfüllpfad — ausreichend, um Umordnungen zu verhindern,
ohne den Hot-Path mit `SeqCst` zu belasten.

## Aktuelle Einschränkungen {#deferred}

| Funktion | Aktueller Stand |
|----------|-----------------|
| Maglev / konsistentes Hashing | Noch nicht implementiert |
| Power-of-two-choices | Noch nicht implementiert |
| HTTP/2-Multiplexing pro Upstream-Verbindung | Noch nicht implementiert — derzeit eine Anfrage pro TCP-Verbindung |
| KTLS / `io_uring send-zc`-Übergabe | Noch nicht implementiert |
| Observer-basiertes passives Health-Monitoring | Interner Hook verdrahtet; öffentliche Oberfläche noch nicht stabilisiert |

## Siehe auch {#see-also}

- [`stdlib/net/weft`](/de/docs/stdlib/net/weft/overview) — das umfassendere
  Reverse-Proxy-Framework, in das diese Primitive eingebettet sind.
- [`stdlib/net`](/de/docs/stdlib/net) — TCP-, TLS-, HTTP-Basisschichten.
- [`stdlib/metrics`](/de/docs/stdlib/metrics) — jeder Layer hier stellt
  Prometheus-ähnliche Zähler / Histogramme für die Beobachtbarkeit bereit.
