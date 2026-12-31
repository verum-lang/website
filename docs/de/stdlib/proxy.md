---
sidebar_position: 39
title: "core.net.proxy — L7-Reverse-Proxy-Toolkit"
description: "Upstream-Verbindungspools, aktive Health Checks, Load Balancer (Round-Robin, Random, Weighted Least-Conn), Circuit Breaker im Hystrix-Stil, Retry-Layer mit Budgets sowie Token-/Leaky-/Sliding-Window-Rate-Limiter."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen in 6 von 7 Suiten unter core-tests/net/proxy (Dachmodul, upstream_pool, loadbalancer, circuit_breaker, health_check und retry); rate_limit besteht seine Regressionssuite, während die Unit-Suite an einer generischen Hash-Schranke in KeyedRateLimiter.from_fn blockiert bleibt. Live-Uhr- und Upstream-Transport-Fixtures sowie native AOT-Parität werden gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/de/docs/stdlib/proxy"
---

# `core.net.proxy` — L7-Reverse-Proxy-Toolkit {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` ist die komponierbare Resilienz-Hälfte von Verums
Reverse-Proxy-Stack (**Ring 5 — domain** in `core/rings.toml`). Während
[`core.net.weft`](/de/docs/stdlib/net/weft/overview) das HTTP-Server-Framework
bereitstellt (Routing, Middleware-Pipeline, Request-/Response-Typen,
Verbindungsverwaltung), liefert `core.net.proxy` die Resilienzbausteine, die
API-Gateways und Service-Mesh-Datenebenen benötigen: Upstream-Pools, aktive
Health Checks, Load Balancer, Circuit Breaker, Retry-Layer mit Budgets und
eigenständige Rate-Limiter.

Jedes Primitiv lässt sich für sich verwenden — zum Beispiel, um einen
Backend-Client mit `CircuitBreakerLayer` zu ummanteln oder Pro-Aufrufer-Kontingente
mit `TokenBucket` durchzusetzen —, und die Layer-Typen lassen sich über
`core.net.weft.service.{Layer, ServiceBuilder}` direkt in einen
Weft-Middleware-Stack komponieren.

## Ein Proxy-Primitiv wählen {#choosing-a-proxy-primitive}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Wiederverwendung inaktiver TCP-Streams je Origin mit begrenzten Leases und TTL-Verdrängung | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Periodische Hintergrund-Probes und gemeinsam genutzter atomarer Gesundheitszustand | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Anfragen auf gesunde Upstreams verteilen (Round-Robin, Random, Weighted Least-Conn) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Fehlerhafte Backends mit einem dreizuständigen Open-/Half-Open-/Closed-Breaker isolieren | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Transiente Fehler unter einem gemeinsamen Budget und einer Idempotenzrichtlinie wiederholen | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Zulassungskontingente pro Anfrage oder pro Schlüssel durchsetzen (Token Bucket, Leaky Bucket, Sliding Window) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Vollständiges HTTP-Server-Routing, Extraktoren und Middleware-Pipelines | [`core.net.weft`](/de/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Schnellstart {#quick-start}

Definieren Sie ein Upstream-Backend und lassen Sie eine Anfrage über einen Token-Bucket-Rate-Limiter zu:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Modulaufbau {#module-layout}

| Submodul | Mount-Pfad | Zentrale Typen & Rolle |
| --- | --- | --- |
| Upstream-Pool | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — Wiederverwendung inaktiver TCP-Verbindungen je Origin |
| Health Checks | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Load Balancer | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Circuit Breaker | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — dreizuständiger Fehler-Breaker |
| Retry | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Rate Limiting | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Upstream-Verbindungspool (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identifiziert ein Origin über `(scheme, host, port)` zusammen mit
einem optionalen menschenlesbaren `name` und einem Scheduling-`weight`
(Standard `1`). `PartialEq` vergleicht `(scheme, host, port)`, sodass eine
Änderung von `name` oder `weight` den Pool-Schlüssel nicht verändert.

`UpstreamPool.acquire(&upstream)` entnimmt einen frischen inaktiven TCP-Stream
für dieses Origin oder baut asynchron bei freigegebenem Pool-Mutex einen neuen
`TcpStream` auf. Das zurückgegebene affine `ConnectionLease` besitzt den Stream
exklusiv, bis es verworfen oder explizit geschlossen wird.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Das Verwerfen von `lease` gibt den Stream an den Pool zurück.
    // Nach einem Protokollfehler verwerfen statt zurückzugeben:
    lease.close();
    Result.Ok(())
}
```

### Aufbewahrungssemantik des Pools {#pool-retention-semantics}

- `UpstreamPool.default()` behält bis zu 100 inaktive Streams insgesamt, 10 je
  Origin, und lässt inaktive Streams nach 90 Sekunden ablaufen (mit unbegrenzter
  maximaler Lebensdauer bei `max_lifetime_ms <= 0`).
- Kapazität null (`max_idle <= 0`, `max_per_host <= 0` oder `idle_timeout_ms <= 0`)
  deaktiviert die Aufbewahrung.
- Erreicht ein Origin seine Pro-Host-Obergrenze, verdrängt die Rückgabe einer
  Verbindung den ältesten inaktiven Stream dieses Origins. Ist die globale
  Obergrenze bei einem Origin unterhalb seiner Pro-Host-Grenze ausgeschöpft,
  wird der eingehende Stream beim Verwerfen geschlossen.
- `acquire` verwirft Einträge, deren Inaktivitätsalter `idle_timeout_ms` oder
  deren Lebensalter seit dem Öffnen `max_lifetime_ms` erreicht hat (beides
  gemessen auf dem monotonen `Instant`).
- `idle_count(&origin)` meldet die aktuell für dieses Origin gespeicherten
  inaktiven Streams. Wenden Sie TLS separat an, wenn ein Origin einen
  verschlüsselten Transport erfordert.

## Health Checks (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` koppelt ein `Upstream` und einen geteilten
`ProxyHealthStatus` (geklont über `status.clone_handle()`, sodass Load Balancer
dieselben Atomics beobachten) an eine `HealthCheck`-Richtlinie (`Disabled`,
`Active { ... }` oder `Passive { ... }`).

Aufrufer stellen einen Transport bereit, der `HealthProbe` implementiert:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Geben Sie `Result.Ok(true)` für eine gesunde 2xx-Antwort zurück,
  `Result.Ok(false)` für einen ungesunden HTTP-Status und
  `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`)
  für Fehler auf Transportebene.
- `ActiveHealthChecker.tick(&probe)` erhöht `probes_attempted()`, führt eine
  Prüfung aus, zeichnet das Ergebnis über `record_outcome` auf und gibt
  Transportfehler an den Aufrufer zurück.
- `ActiveHealthChecker.run(&probe)` läuft im Takt `period_ms` und behandelt
  Transportfehler als fehlgeschlagene Prüfungen, sodass vorübergehende
  Netzwerkstörungen die Schleife nicht anhalten. `stop()` fordert ein
  geordnetes Beenden an. Die Richtlinien `Disabled` und `Passive` kehren aus
  `run` sofort zurück.
- `HealthCheck.active(period_ms, path)` nutzt ein Timeout von `1000` ms,
  markiert den Upstream nach `3` aufeinanderfolgenden Fehlschlägen als ungesund
  und stellt ihn nach `2` aufeinanderfolgenden Erfolgen wieder her.

## Load Balancing (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Strategie | Auswahlregel | Wann verwenden |
| --- | --- | --- |
| `RoundRobin` | Atomarer Cursor modulo Poolgröße, sucht den ersten gesunden Eintrag | Gleichmäßige Last über homogene Upstreams |
| `Random` | Deterministischer Offset aus vom Aufrufer übergebenem `req_salt`, sucht nach gesunden Einträgen | Schiefe Lastverteilung ohne geteilte Cursor-Konkurrenz |
| `WeightedLeastConn` | Minimiert `(in_flight * 1000) / max(weight, 1)` über gesunde Einträge | Flotten mit gemischter Kapazität oder variabler Anfrage-Latenz |

`LbPool.pick(req_salt)` gibt `Maybe<Int>` als Index in `entries` zurück oder
`Maybe.None`, wenn der Pool leer ist oder keine gesunden Einträge hat.
`LbPool.entry(index)` leiht `&UpstreamEntry` aus (und liefert `Maybe.None` bei
Indizes außerhalb des Bereichs). Rufen Sie `entry.mark_acquire()` beim
Absenden einer Anfrage und `entry.mark_release()` bei deren Abschluss auf.

:::note{title="Hinweis zur nativen Spezialisierung"}
Unter dem Interpreter aktualisiert das Markieren von Einträgen nachfolgende
gewichtete Auswahlen wie erwartet. Die native macOS-AOT-Spezialisierung der
geteilten atomaren Zähler in `LbPool.new` weist derzeit eine
Codegen-Einschränkung auf.
:::

## Circuit Breaker (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (gespeichert; HalfOpen schließt derzeit nach 1 erfolgreichen Probe)
);
```

### Fehlerklassifizierung {#failure-classification}

`CircuitBreakerHandler` wertet einen Aufruf genau dann als Fehlschlag, wenn:

- Der innere Handler `Result.Err(e)` zurückgegeben hat, wobei
  `e.category().is_retryable()` `true` ist (`Transient` oder `Upstream`), oder
- der Antwortstatus `502`, `503` oder `504` lautet.

Client-Antworten mit `4xx` werden **nicht** als Circuit-Breaker-Fehlschläge
gezählt, sodass fehlerhafte Client-Anfragen den Breaker nicht für andere
Aufrufer auslösen. Im Zustand `Open` schlagen Anfragen sofort mit
`WeftError.Overloaded` fehl, ohne den inneren Handler aufzurufen.

## Retry-Layer mit Budgets (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // maximale Retries pro Nachfüllfenster
// RetryLayer.new übernimmt nur max_attempts; Backoff und Budget sind Builder-Schritte.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Exponentielles Backoff**: Versuch *i* (beginnend bei `1` für den ersten
  Wiederholungsversuch) wartet `2^i * backoff_base_ms`, begrenzt auf
  `backoff_max_ms` (Standardwerte: `50` ms Basis, `5_000` ms Maximum).
- **Retry-Budget**: `RetryBudget` nutzt einen geteilten atomaren Zähler
  (`try_consume` / `refill`), sodass ein flottenweiter Ausfall keinen
  Retry-Sturm auslösen kann. Planen Sie einen periodischen Timer-Task zum
  Aufruf von `budget.refill()` ein. Ist das Budget vor einer Retry-Wartezeit
  erschöpft, gibt der Layer sofort den letzten Upstream-Fehler zurück
  (`WeftError.UpstreamIo("upstream 503")` bei HTTP 503 oder
  `WeftError.Overloaded`, falls keiner aufgezeichnet wurde).
- **Idempotenz**: Standardmäßig (`NonIdempotentPolicy.Disabled`) wiederholen
  nur idempotente HTTP-Methoden (`Method.is_idempotent()`); nicht-idempotente
  Methoden wie `POST` werden einmal weitergeleitet. Aktivieren Sie
  Idempotenzschlüssel-basierte Retries mit `.with_idempotency_key_retry()`
  (prüft `idempotency-key`) oder `.with_idempotency_header(name)`.

## Rate Limiting (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` stellt drei Single-Owner-Rate-Limiting-Algorithmen
(`&mut self`) auf Basis ganzzahliger Mikrosekundenarithmetik bereit:

| Limiter | Konstruktor | Semantik | Anwendungsfall |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Füllt mit `rate_per_s` bis `capacity` auf; Bursts bis `capacity` | Faire Limits mit begrenzten Bursts (API-Schlüssel) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Leert aufgestautes Volumen mit fester `rate_per_s` | Ausgehende Glättung und Egress-Shaping |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Gewichtete Zwei-Bucket-Schätzung über Fensterübergänge in `O(1)` Zeit und Platz | Strikte Pro-Fenster-Kontingente ohne Burst-Spitzen |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Eigentümerschaft und Nebenläufigkeit"}
`TokenBucket`, `LeakyBucket` und `SlidingWindow` sind Single-Owner-Typen
(`&mut self`) ohne interne Atomics oder Locks. Wenn Sie einen Limiter über
nebenläufige Tasks hinweg teilen, kapseln Sie ihn in `Shared<Mutex<TokenBucket>>`,
oder verwenden Sie `core.net.weft.backpressure.RateLimitLayer` für einen
lock-freien atomaren Token-Bucket-Middleware-Layer.
:::

### Schlüsselbasierte Limiter (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` erstellt bei der ersten Zulassung verzögert
einen unabhängigen Limiter je Schlüssel (wie Client-IP, Mandant oder API-Token)
und begrenzt die Schlüssel-Kardinalität in O(1)-Zeit über
[`core.collections.lru.LruCache<K, L>`](/de/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Konstruiert einen schlüsselbasierten Limiter mit Kapazität `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Konstruiert einen schlüsselbasierten Limiter mit expliziter LRU-Schranke (`max_keys < 1` wird auf `1` geklemmt) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Konstruiert einen schlüsselbasierten Limiter aus einer einfachen Builder-Funktion ohne Boxing von `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(erfordert `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Aktualisiert die Aktualität und delegiert über `LruCache.get_mut` an den vorhandenen Limiter; erstellt verzögert einen frischen Limiter für ungesehene Schlüssel und verdrängt bei Erreichen von `max_keys` den am längsten nicht genutzten Schlüssel |
| `len` / `keys` | `fn(&self) -> Int` | Gibt die Anzahl der aktuell vorgehaltenen aktiven Schlüssel zurück |
| `max_keys` | `fn(&self) -> Int` | Gibt die konfigurierte LRU-Schlüsselkapazität zurück |
| `evictions` | `fn(&self) -> UInt64` | Gibt die kumulative Anzahl der durch LRU-Kapazitätsdruck verdrängten Schlüssel zurück |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Prüft Zugehörigkeit ohne Änderung der Aktualität |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Entfernt `key` sofort; gibt `true` zurück, wenn er vorhanden war |
| `clear` | `fn(&mut self)` | Verwirft alle verfolgten Schlüssel und setzt die LRU-Reihenfolge zurück, während `evictions()` erhalten bleibt |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Wie die eigenständigen Limiter ist `KeyedRateLimiter` ein Single-Owner-Typ
(`&mut self`); kapseln Sie ihn in `Shared<Mutex<KeyedRateLimiter<K, L>>>`,
wenn er über nebenläufige Tasks hinweg geteilt wird.

## Komposition in einer Weft-Pipeline {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` akzeptiert jeden Layer **per Referenz** (`&L`) und
kapselt Handler von innen nach außen:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Wichtige Architekturgrenzen beim Komponieren von Layern:

- **Rate-Limit-Layer vs. Protokoll**: `core.net.weft.backpressure.RateLimitLayer`
  (`RateLimitLayer.new(rate_per_sec, burst)`) ist der atomare Weft-`Layer`.
  `core.net.proxy.rate_limit.RateLimiter` ist das eigenständige `&mut self`-Protokoll,
  das von `TokenBucket`, `LeakyBucket` und `SlidingWindow` implementiert wird.
- **`ServiceBuilder.layer` leiht `&L` aus**: binden Sie jeden Layer an eine
  Variable, bevor Sie `&layer` an `.layer(&layer)` übergeben.
- **`UpstreamPool` ist kein Layer**: halten Sie `UpstreamPool` innerhalb Ihrer
  innersten `Handler`-Implementierung; Middleware-Layer ummanteln den Handler
  und nicht den Pool.

## Nebenläufigkeits- & Kostenprofil {#concurrency-cost-profile}

| Komponente | Synchronisationsmodell | Hot-Path-Kosten |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Single-Owner `&mut self` (keine Atomics) | Ganzzahlarithmetik + vom Aufrufer geliefertes `Instant` |
| `KeyedRateLimiter.try_admit` | Single-Owner `&mut self` (zum Teilen in `Shared<Mutex<...>>` kapseln) | O(1) im Mittel für `LruCache.get_mut`-Zugriff + O(1) LRU-Verdrängung bei Kapazitätsüberschreitung |
| `RateLimitLayer` (`weft.backpressure`) | Lock-freie atomare CAS-Schleife (`AcqRel` / `Acquire`) | Sub-Token atomares Nachfüllen + CAS-Entnahme |
| `CircuitBreakerLayer` | Geteilte Atomics (`Acquire` / `Release` / `AcqRel`) | `SystemTime.now()`-Abruf + atomares Laden des Zustands bei `Closed` |
| `RetryBudget.try_consume` | Geteiltes `AtomicInt` (`AcqRel` fetch-sub, Wiederherstellung bei Unterlauf) | Ein atomares RMW pro Wiederholungsversuch |
| `UpstreamPool.acquire` (Treffer) | `Mutex<IdlePool>` + Stack-Pop | Lock-Erwerb/-Freigabe + monotone Altersprüfung |
| `UpstreamPool.acquire` (Fehlschlag) | Verbindungsaufbau läuft außerhalb des Mutex | Begrenzt durch OS-TCP-Connect |
| `LbPool.pick` (`WeightedLeastConn`) | Pro-Eintrag `AtomicInt` (`Acquire`) | Linearsuche in `O(upstreams)` |

## Bekannte Einschränkungen {#deferred}

| Funktion | Aktueller Stand |
| --- | --- |
| Maglev / konsistentes Hashing & Power-of-Two-Choices | Nicht implementiert |
| HTTP/2-Multiplexing pro Upstream-Verbindung | Nicht implementiert — `UpstreamPool` verleiht jeweils einen TCP-Stream |
| TLS-Upgrade innerhalb von `UpstreamPool` | Nur unverschlüsseltes TCP; umschließen Sie geliehene Streams mit `core.net.tls.TlsStream` |
| KTLS- / `io_uring`-Zero-Copy-Splice-Übergabe | Nicht implementiert |
| Beobachterbasierte passive Health Checks | Datenkonfiguration existiert (`HealthCheck.Passive`); Live-Traffic-Beobachter-Verdrahtung ist unvollständig |

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.proxy` (Dachmodul) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (Regressionssuite besteht; Unit-Tests für `KeyedRateLimiter.from_fn` bleiben an der generischen `Hash`-Inferenz blockiert) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Siehe auch {#see-also}

- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — typisiertes HTTP-Server- und Middleware-Framework.
- [`core.net.weft.backpressure`](/de/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, atomares `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` und `WfqLayer`.
- [`core.net`](/de/docs/stdlib/net) — TCP-, UDP-, DNS-, TLS-1.3- und HTTP-Basisschichten.
- [`core.metrics`](/de/docs/stdlib/metrics) — Zähler, Pegelstände und Histogramme für Proxy-Telemetrie.
