---
sidebar_position: 39
title: "core.net.proxy — zestaw narzędzi odwrotnego proxy L7"
description: "Pule połączeń wychodzących (upstream), aktywne kontrole kondycji, moduły równoważenia obciążenia (round-robin, losowy, ważony least-conn), wyłączniki automatyczne (circuit breaker) w stylu Hystrix, warstwy ponowień z budżetami oraz ograniczniki przepustowości (token bucket, leaky bucket, okno przesuwne)."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą w 6 z 7 zestawów w core-tests/net/proxy (moduł zbiorczy, upstream_pool, loadbalancer, circuit_breaker, health_check i retry); rate_limit przechodzi swój zestaw regresji, natomiast jego zestaw jednostkowy pozostaje zablokowany przez ograniczenie generyczne Hash w KeyedRateLimiter.from_fn. Fikstury zegara w czasie rzeczywistym i transportu upstream oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/pl/docs/stdlib/proxy"
---

# `core.net.proxy` — Zestaw narzędzi odwrotnego proxy L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` to część stosu odwrotnego proxy Verum odpowiedzialna za
komponowalną odporność (**Pierścień 5 — domain** w `core/rings.toml`). Podczas
gdy [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) dostarcza szkielet
serwera HTTP (trasowanie, potok middleware, typy żądań i odpowiedzi, zarządzanie
połączeniami), `core.net.proxy` zapewnia bloki niezawodnościowe wymagane przez
bramy API i płaszczyzny danych siatek usług (service mesh): pule połączeń
wychodzących, aktywne kontrole kondycji, moduły równoważenia obciążenia,
wyłączniki automatyczne, warstwy ponowień z budżetami oraz samodzielne
ograniczniki przepustowości.

Każdy prymityw może być używany samodzielnie — na przykład opakowując klienta
backendu za pomocą `CircuitBreakerLayer` albo egzekwując limity dla wywołujących
poprzez `TokenBucket` — a typy warstw komponują się bezpośrednio wewnątrz stosu
middleware Weft przez `core.net.weft.service.{Layer, ServiceBuilder}`.

## Wybór prymitywu proxy {#choosing-a-proxy-primitive}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Ponowne użycie bezczynnych strumieni TCP na pochodzenie z ograniczonymi dzierżawami i usuwaniem po upływie TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Okresowe sondy w tle i współdzielony atomowy stan kondycji | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Rozdzielanie żądań między zdrowe backendy wychodzące (round-robin, losowy, ważony least-conn) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Izolowanie zawodzących backendów za pomocą trójstanowego wyłącznika (otwarty/półotwarty/zamknięty) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Ponawianie przejściowych awarii w ramach współdzielonego budżetu i polityki idempotentności | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Egzekwowanie limitów przepustowości na żądanie lub na klucz (token bucket, leaky bucket, okno przesuwne) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Pełne trasowanie serwera HTTP, ekstraktory i potoki middleware | [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Szybki start {#quick-start}

Zdefiniuj backend wychodzący (upstream) i przepuść żądanie przez ogranicznik przepustowości oparty na wiadrze żetonów (token bucket):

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

## Układ modułu {#module-layout}

| Podmoduł | Ścieżka montowania | Główne typy i rola |
| --- | --- | --- |
| Pula upstream | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — ponowne użycie bezczynnych połączeń TCP dla danego pochodzenia (origin) |
| Kontrole kondycji | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Równoważenie obciążenia | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Wyłącznik automatyczny | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — trójstanowy wyłącznik awarii |
| Ponawianie | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Ograniczanie przepustowości | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Pula połączeń wychodzących (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identyfikuje źródło za pomocą `(scheme, host, port)` wraz z
opcjonalną czytelną dla człowieka nazwą `name` oraz wagą szeregowania `weight`
(domyślnie `1`). `PartialEq` porównuje `(scheme, host, port)`, więc zmiana
`name` lub `weight` nie zmienia klucza puli.

`UpstreamPool.acquire(&upstream)` pobiera świeży bezczynny strumień TCP dla
tego pochodzenia lub nawiązuje nowy `TcpStream` asynchronicznie ze zwolnionym
muteksem puli. Zwrócony afiniczny uchwyt `ConnectionLease` posiada strumień na
wyłączność aż do porzucenia lub jawnego zamknięcia.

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

    // Porzucenie `lease` zwraca strumień do puli.
    // Po błędzie protokołu odrzuć połączenie zamiast je zwracać:
    lease.close();
    Result.Ok(())
}
```

### Semantyka przechowywania w puli {#pool-retention-semantics}

- `UpstreamPool.default()` utrzymuje łącznie do 100 bezczynnych strumieni, 10 na
  pochodzenie, oraz wygasza bezczynne strumienie po 90 sekundach (z
  nieograniczonym maksymalnym czasem życia, gdy `max_lifetime_ms <= 0`).
- Zerowa pojemność (`max_idle <= 0`, `max_per_host <= 0` lub `idle_timeout_ms <= 0`)
  wyłącza przechowywanie połączeń.
- Gdy pochodzenie osiągnie limit na hosta, zwrot połączenia usuwa najstarszy
  bezczynny strumień dla tego pochodzenia. Gdy globalny limit jest pełny dla
  pochodzenia poniżej jego limitu na hosta, przychodzący strumień jest zamykany
  przy porzuceniu.
- `acquire` odrzuca wpisy, których czas bezczynności osiągnął `idle_timeout_ms`
  lub których czas od otwarcia osiągnął `max_lifetime_ms` (oba mierzone na
  monotonicznym `Instant`).
- `idle_count(&origin)` zwraca liczbę aktualnie przechowywanych bezczynnych
  strumieni dla tego pochodzenia. Jeśli pochodzenie wymaga transportu
  szyfrowanego, zastosuj TLS osobno.

## Kontrole kondycji (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` łączy `Upstream` i współdzielony `ProxyHealthStatus`
(klonowany przez `status.clone_handle()`, aby moduły równoważenia obciążenia
obserwowały te same operacje atomowe) z polityką `HealthCheck` (`Disabled`,
`Active { ... }` lub `Passive { ... }`).

Wywołujący dostarczają transport implementujący `HealthProbe`:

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

- Zwróć `Result.Ok(true)` dla zdrowej odpowiedzi 2xx, `Result.Ok(false)` dla
  niezdrowego statusu HTTP oraz `Result.Err(HealthCheckError)` (`Connect(Text)`,
  `Timeout`, `InvalidResponse`) dla błędów na poziomie transportu.
- `ActiveHealthChecker.tick(&probe)` zwiększa `probes_attempted()`, uruchamia
  jedną sondę, rejestruje wynik przez `record_outcome` i zwraca błędy
  transportu wywołującemu.
- `ActiveHealthChecker.run(&probe)` zapętla się co `period_ms`, traktując błędy
  transportu jako nieudane sondy, aby przejściowe usterki sieci nie zatrzymywały
  pętli. `stop()` żąda łagodnego zatrzymania. Polityki `Disabled` i `Passive`
  powracają z `run` natychmiast.
- `HealthCheck.active(period_ms, path)` używa limitu czasu `1000` ms, oznacza
  upstream jako niezdrowy po `3` kolejnych niepowodzeniach i przywraca go po
  `2` kolejnych sukcesach.

## Równoważenie obciążenia (`loadbalancer`) {#load-balancing-loadbalancer}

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

| Polityka | Reguła wyboru | Kiedy stosować |
| --- | --- | --- |
| `RoundRobin` | Atomowy kursor modulo rozmiar puli, skanujący do pierwszego zdrowego wpisu | Równomierne obciążenie pomiędzy jednorodnymi serwerami upstream |
| `Random` | Deterministyczne przesunięcie z podanego przez wywołującego `req_salt`, skanujące do zdrowego | Nierównomierne obciążenie bez rywalizacji o wspólny kursor |
| `WeightedLeastConn` | Minimalizuje `(in_flight * 1000) / max(weight, 1)` wśród zdrowych wpisów | Floty o zróżnicowanej pojemności lub zmiennym czasie odpowiedzi |

`LbPool.pick(req_salt)` zwraca `Maybe<Int>` indeksujący `entries` albo
`Maybe.None`, gdy pula jest pusta lub nie ma zdrowych wpisów. `LbPool.entry(index)`
pożycza `&UpstreamEntry` (zwracając `Maybe.None` dla indeksów spoza zakresu).
Wywołuj `entry.mark_acquire()` przy wysyłaniu żądania oraz `entry.mark_release()`
po jego zakończeniu.

:::note{title="Uwaga o specjalizacji natywnej"}
W interpreterze oznaczanie wpisów aktualizuje kolejne wybory ważone zgodnie z
oczekiwaniami. Natywna specjalizacja AOT na macOS dla współdzielonych liczników
atomowych wewnątrz `LbPool.new` podlega obecnie ograniczeniu generatora kodu.
:::

## Wyłącznik automatyczny (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold (przechowywane; HalfOpen zamyka się obecnie po 1 udanej próbie)
);
```

### Klasyfikacja awarii {#failure-classification}

`CircuitBreakerHandler` traktuje wywołanie jako awarię wtedy i tylko wtedy, gdy:

- Wewnętrzna procedura obsługi zwróciła `Result.Err(e)`, gdzie
  `e.category().is_retryable()` ma wartość `true` (`Transient` lub `Upstream`),
  lub
- Status odpowiedzi to `502`, `503` lub `504`.

Odpowiedzi klienckie `4xx` **nie** są liczone jako awarie wyłącznika
automatycznego, dzięki czemu błędnie sformułowane żądania klientów nie wyzwalają
wyłącznika dla pozostałych wywołujących. Gdy wyłącznik jest otwarty, żądania
zawodzą natychmiast z błędem `WeftError.Overloaded`, bez dotykania wewnętrznej
procedury obsługi.

## Warstwa ponowień z budżetami (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // maksymalna liczba ponowień na okno uzupełniania
// RetryLayer.new przyjmuje wyłącznie max_attempts; wycofywanie i budżet to kroki konstruktora.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Wykładnicze wycofywanie (backoff)**: próba *i* (począwszy od `1` dla
  pierwszego ponowienia) czeka `2^i * backoff_base_ms`, ograniczone przez
  `backoff_max_ms` (domyślnie: baza `50` ms, maksimum `5_000` ms).
- **Budżet ponowień**: `RetryBudget` używa współdzielonego licznika atomowego
  (`try_consume` / `refill`), aby awaria całej floty nie wywołała burzy
  ponowień. Zaplanuj okresowe zadanie timera wywołujące `budget.refill()`. Jeśli
  budżet jest pusty przed snem ponowienia, warstwa zwraca natychmiast ostatni
  błąd upstream (`WeftError.UpstreamIo("upstream 503")` dla HTTP 503 lub
  `WeftError.Overloaded`, jeśli żaden nie został zarejestrowany).
- **Idempotentność**: domyślnie (`NonIdempotentPolicy.Disabled`) ponawiane są
  wyłącznie idempotentne metody HTTP (`Method.is_idempotent()`); metody
  nieidempotentne, takie jak `POST`, przekazywane są raz. Włącz ponawianie
  kluczowane kluczem idempotentności przez `.with_idempotency_key_retry()`
  (sprawdza `idempotency-key`) lub `.with_idempotency_header(name)`.

## Ograniczanie przepustowości (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` udostępnia trzy algorytmy ograniczania
przepustowości dla jednego właściciela (`&mut self`) wykorzystujące
całkowitoliczbową arytmetykę mikrosekundową:

| Ogranicznik | Konstruktor | Semantyka | Zastosowanie |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Uzupełnia w tempie `rate_per_s` do `capacity`; dopuszcza skoki do `capacity` | Sprawiedliwe limity z ograniczonymi skokami (klucze API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Opróżnia zakolejkowaną objętość ze stałą szybkością `rate_per_s` | Kształtowanie ruchu wychodzącego i wygładzanie |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Dwukubełkowe ważone przybliżenie kroczące w pamięci i czasie O(1) | Ścisłe limity na okno bez skoków obciążenia |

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

:::note{title="Własność i współbieżność"}
`TokenBucket`, `LeakyBucket` i `SlidingWindow` są typami z jednym właścicielem
(`&mut self`), bez wewnętrznych operacji atomowych ani blokad. Gdy współdzielisz
jeden ogranicznik pomiędzy współbieżnymi zadaniami, opakuj go w
`Shared<Mutex<TokenBucket>>` lub użyj `core.net.weft.backpressure.RateLimitLayer`,
aby uzyskać bezblokadową atomową warstwę middleware typu token bucket.
:::

### Ograniczniki kluczowane (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` leniwie tworzy niezależny ogranicznik
dla każdego klucza (takiego jak adres IP klienta, najemca lub token API) przy
pierwszym dopuszczeniu i ogranicza liczność kluczy w czasie O(1) za pomocą
[`core.collections.lru.LruCache<K, L>`](/pl/docs/stdlib/collections#caches):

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

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Tworzy ogranicznik kluczowany o pojemności `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Tworzy ogranicznik kluczowany z jawnym limitem LRU (`max_keys < 1` jest ograniczane do `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Tworzy ogranicznik kluczowany ze zwykłej funkcji budującej bez opakowywania `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(wymaga `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Aktualizuje świeżość i deleguje do istniejącego ogranicznika przez `LruCache.get_mut`; leniwie buduje świeży ogranicznik dla niewidzianych kluczy, wywłaszczając najdawniej używany klucz po osiągnięciu `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Zwraca liczbę aktualnie przechowywanych aktywnych kluczy |
| `max_keys` | `fn(&self) -> Int` | Zwraca skonfigurowaną pojemność kluczy LRU |
| `evictions` | `fn(&self) -> UInt64` | Zwraca skumulowaną liczbę kluczy wywłaszczonych przez presję pojemności LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Sprawdza przynależność bez zmiany świeżości |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Natychmiast usuwa `key`; zwraca `true`, jeśli istniał |
| `clear` | `fn(&mut self)` | Usuwa wszystkie śledzone klucze i resetuje kolejność LRU, zachowując `evictions()` |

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

Podobnie jak samodzielne ograniczniki, `KeyedRateLimiter` jest typem o jednym
właścicielu `&mut self`; przy współdzieleniu między współbieżnymi zadaniami
opakuj go w `Shared<Mutex<KeyedRateLimiter<K, L>>>`.

## Kompozycja w potoku Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` przyjmuje każdą warstwę **przez referencję** (`&L`) i
opakowuje procedury obsługi od środka na zewnątrz:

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

Kluczowe granice architektoniczne przy komponowaniu warstw:

- **Warstwa ograniczania przepustowości a protokół**: `core.net.weft.backpressure.RateLimitLayer`
  (`RateLimitLayer.new(rate_per_sec, burst)`) to atomowa warstwa `Layer` Weft.
  `core.net.proxy.rate_limit.RateLimiter` to samodzielny protokół `&mut self`
  implementowany przez `TokenBucket`, `LeakyBucket` i `SlidingWindow`.
- **`ServiceBuilder.layer` pożycza `&L`**: zwiąż każdą warstwę przed
  przekazaniem `&layer` do `.layer(&layer)`.
- **`UpstreamPool` nie jest warstwą**: przechowuj `UpstreamPool` wewnątrz
  swojej najbardziej wewnętrznej implementacji `Handler`; warstwy middleware
  opakowują procedurę obsługi, a nie pulę.

## Profil współbieżności i kosztów {#concurrency-cost-profile}

| Komponent | Model synchronizacji | Koszt gorącej ścieżki |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Jeden właściciel `&mut self` (bez operacji atomowych) | Arytmetyka całkowita + `Instant` podany przez wywołującego |
| `KeyedRateLimiter.try_admit` | Jeden właściciel `&mut self` (opakuj w `Shared<Mutex<...>>` do współdzielenia) | Średnio O(1) dotknięcie `LruCache.get_mut` + O(1) wywłaszczenie LRU przy przepełnieniu pojemności |
| `RateLimitLayer` (`weft.backpressure`) | Bezblokadowa pętla atomowa CAS (`AcqRel` / `Acquire`) | Atomowe uzupełnianie sub-tokenów + pobranie CAS |
| `CircuitBreakerLayer` | Współdzielone operacje atomowe (`Acquire` / `Release` / `AcqRel`) | Odczyt `SystemTime.now()` + atomowy odczyt stanu, gdy `Closed` |
| `RetryBudget.try_consume` | Współdzielony `AtomicInt` (`AcqRel` fetch-sub, przywrócenie przy niedomiarze) | Jedno atomowe RMW na próbę ponowienia |
| `UpstreamPool.acquire` (trafienie) | `Mutex<IdlePool>` + zdjęcie ze stosu | Pozyskanie/zwolnienie blokady + sprawdzenie wieku monotonicznego |
| `UpstreamPool.acquire` (chybienie) | Nawiązanie połączenia poza muteksem | Ograniczone przez TCP connect systemu operacyjnego |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` na wpis (`Acquire`) | Skanowanie liniowe O(upstreams) |

## Znane ograniczenia {#deferred}

| Funkcja | Obecny stan |
| --- | --- |
| Maglev / spójne haszowanie oraz power-of-two-choices | Niezaimplementowane |
| Multipleksowanie HTTP/2 na pojedynczym połączeniu upstream | Niezaimplementowane — `UpstreamPool` dzierżawi jeden strumień TCP naraz |
| Uaktualnienie do TLS wewnątrz `UpstreamPool` | Wyłącznie czysty TCP; opakowuj dzierżawione strumienie w `core.net.tls.TlsStream` |
| Przekazywanie zero-copy splice przez KTLS / `io_uring` | Niezaimplementowane |
| Pasywne kontrole kondycji oparte na obserwatorze | Konfiguracja danych istnieje (`HealthCheck.Passive`); podłączenie obserwatora ruchu na żywo jest niekompletne |

## Status {#status}

| Podmoduł | Status | Zestaw zgodności |
| --- | --- | --- |
| `core.net.proxy` (moduł zbiorczy) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (zestaw regresji przechodzi; testy jednostkowe `KeyedRateLimiter.from_fn` pozostają zablokowane przez wnioskowanie generycznego `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Zobacz także {#see-also}

- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — typowany serwer HTTP i szkielet middleware.
- [`core.net.weft.backpressure`](/pl/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, atomowy `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` oraz `WfqLayer`.
- [`core.net`](/pl/docs/stdlib/net) — podstawowe warstwy TCP, UDP, DNS, TLS 1.3 i HTTP.
- [`core.metrics`](/pl/docs/stdlib/metrics) — liczniki, wskaźniki i histogramy dla telemetrii proxy.
