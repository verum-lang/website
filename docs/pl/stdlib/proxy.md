---
title: "core.net.proxy — zestaw narzędzi odwrotnego proxy L7"
description: "Pule połączeń wychodzących (upstream), aktywne kontrole kondycji, moduły równoważenia obciążenia (round-robin, losowy, ważony least-conn), wyłączniki automatyczne (circuit breaker) w stylu Hystrix, warstwy ponowień z budżetami oraz ograniczniki przepustowości (token bucket, leaky bucket, okno przesuwne). Elementy składowe bram API i płaszczyzn danych siatek usług (service mesh)."
status: partial
locale: "pl"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/pl/docs/stdlib/proxy"
---

# `core.net.proxy` — zestaw narzędzi odwrotnego proxy {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` to część stosu odwrotnego proxy Verum złożona z *komponowalnych warstw pośredniczących (middleware)*. Podczas gdy `core.net.weft` zapewnia pełny szkielet serwerowy (trasowanie, potok middleware, typy żądań i odpowiedzi, zarządzanie arenami), `core.net.proxy` dostarcza poszczególne prymitywy niezawodnościowe występujące w każdym produkcyjnym serwerze proxy: pule połączeń wychodzących, kontrole kondycji, moduły równoważenia obciążenia, wyłączniki automatyczne, warstwy ponowień oraz ograniczniki przepustowości.

Każdy moduł może być używany niezależnie — wyłącznik automatyczny może opakować sterownik bazy danych, a ogranicznik przepustowości może być kluczowany według uwierzytelnionego użytkownika — lecz wszystkie bezproblemowo komponują się w potoku middleware Weft za pośrednictwem wspólnych protokołów `Layer` / `Handler`.

## Uzasadnienie projektu {#design-rationale}

Podział na sześć bloków konstrukcyjnych (ograniczanie przepustowości, ponawianie, limit czasu, pula upstream, kontrola kondycji, wyłącznik automatyczny) to zbieżna struktura, do której dochodzi każde produkcyjne proxy L7 — Envoy, HAProxy i Pingora udostępniają ten sam zestaw pod różnymi nazwami. Współdzielenie tego słownictwa (stany, progi, budżety) sprawia, że komponenty proxy w Verum są operacyjnie kompatybilne na zasadzie bezpośredniego zamiennika: operatorzy znający procedury Envoy mogą obsługiwać stos Verum bez ponownej nauki pojęć.

## Struktura modułu {#module-layout}

| Podmoduł | Przeznaczenie |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — ponowne użycie połączeń TCP dla danego pochodzenia (origin) |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — wyniki sond i przejścia stanów kondycji |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — trójstanowy automat skończony (FSM) w stylu Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — wykładnicze wycofywanie (exponential backoff) z budżetem globalnym |
| `core.net.proxy.rate_limit` | Protokół `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pula {#upstream-pool}

`Upstream` identyfikuje punkt docelowy (origin) poprzez schemat, host i port. Jego etykieta oraz waga mogą się zmieniać bez modyfikacji klucza w puli połączeń. `UpstreamPool.acquire` otwiera strumień TCP lub pobiera z puli świeży bezczynny strumień dla danego punktu docelowego. Zwrócony obiekt `ConnectionLease` jest wyłącznym właścicielem strumienia aż do jego zwolnienia.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Zwalnianie strumienia {#releasing-a-stream}

Zwolnienie (drop) dzierżawy (lease) sprawia, że strumień staje się dostępny do ponownego użycia. Po wystąpieniu błędu aplikacji lub protokołu wywołaj `lease.close()`, aby odrzucić strumień. `lease.stream_mut()` pożycza strumień TCP na czas trwania dzierżawy. Gdy punkt docelowy wymaga połączenia szyfrowanego, TLS należy nałożyć oddzielnie.

Domyślna pula przechowuje do 100 bezczynnych strumieni łącznie dla wszystkich punktów docelowych oraz do 10 na jeden punkt docelowy. Zerowa pojemność wyłącza przechowywanie. Gdy pula dla danego punktu docelowego jest pełna, zastępowany jest jej najstarszy bezczynny strumień. Gdy osiągnięty jest limit łączny, zwolnienie połączenia do punktu docelowego będącego poniżej własnego limitu zamyka przychodzący strumień. Metoda `idle_count(&origin)` zwraca liczbę zapisanych wpisów. Pobieranie odrzuca wpisy, których czas bezczynności osiągnął `idle_timeout_ms` lub których czas życia od otwarcia osiągnął skonfigurowany maksymalny czas życia. Oba czasy mierzone są zegarem monotonicznym. Domyślny limit czasu bezczynności wynosi 90 sekund, a zerowy maksymalny czas życia oznacza brak limitu wieku połączenia.

## Kontrole kondycji (health checks) {#health-checks}

`ActiveHealthChecker` łączy obiekt `Upstream` oraz współdzielony stan `ProxyHealthStatus` z polityką `HealthCheck`. Warstwa transportowa implementuje asynchroniczną metodę `HealthProbe.probe(&self, upstream, path, timeout_ms)` zwracającą `Result<Bool, HealthCheckError>`. Pomyślna sonda zwraca `Ok(true)`, odpowiedź niepomyślna zwraca `Ok(false)`, a awaria transportu zwraca `Err`.

Wywołanie `tick` zlicza próbę i rejestruje odpowiedź. Błędy transportowe zwraca ono wywołującemu. Okresowa pętla `run` rejestruje każdy taki błąd jako jedną nieudaną sondę i kontynuuje pracę po upływie skonfigurowanego interwału. Polityka `HealthCheck.active(period_ms, path)` stosuje limit czasu 1000 ms, oznacza usługę upstream jako niesprawną po trzech kolejnych porażkach i przywraca jej status sprawnej po dwóch kolejnych sukcesach. Metoda `stop()` żąda zakończenia pętli. Polityki wyłączone i pasywne natychmiast kończą działanie w `run`.

## Moduły równoważenia obciążenia {#load-balancers}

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

| Polityka | Kiedy stosować |
|--------|-------------|
| `RoundRobin` | Równomierne obciążenie, jednorodne serwery upstream — najprostsza opcja |
| `Random` | Nierównomierne obciążenie; eliminuje koszt koordynacji i efekt stada (thundering herd) na liczniku „następny” |
| `WeightedLeastConn` | Zróżnicowana wydajność; wybiera `argmin(in_flight / weight)` — domyślna strategia w Envoy / HAProxy |

`LbPool.pick(request_salt)` zwraca indeks wybranego wpisu jako `Maybe<Int>`. Pusta pula lub pula bez żadnych zdrowych wpisów zwraca `Maybe.None`. Metoda `entry(index)` pożycza odpowiedni wpis i zwraca `Maybe.None` dla indeksu ujemnego lub wykraczającego poza zakres. Wywołaj `mark_acquire()` przy przydzielaniu żądania oraz `mark_release()` po jego zakończeniu. Ważona metoda najmniejszej liczby połączeń traktuje wagi mniejsze niż jeden jako równe jeden. W interpreterze oznaczenie wpisu aktualizuje kolejny wybór. Budowanie tej puli dla natywnego systemu macOS może zakończyć się niepowodzeniem podczas specjalizacji współdzielonych liczników atomowych w jej konstruktorze.

## Wyłącznik automatyczny (trójstanowy w stylu RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: dowolna awaria
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Klasyfikacja awarii {#failure-classification}

Wyłącznik zlicza wywołanie jako *awarię* wtedy i tylko wtedy, gdy zachodzi **którykolwiek** z warunków:

- Wewnętrzny handler zwrócił `Err(_)`, ORAZ kategoria błędu (`ErrorCategory`) to `Transient` albo `Upstream` (zgodnie z macierzą ponawialności w §5.6 specyfikacji szkieletu sieciowego).
- Status odpowiedzi to `502 / 503 / 504`.

Odpowiedzi 4xx **nie** są awariami — niepoprawne żądanie jednego klienta nie powinno wyzwalać wyłącznika dla wszystkich pozostałych klientów. To kluczowa obserwacja ze specyfikacji, która eliminuje klasę błędów polegających na „ślepym ponawianiu przy 400 Bad Request”.

## Warstwa ponowień z budżetami {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* górny limit ponowień/s */ 100);
// `new` przyjmuje WYŁĄCZNIE limit prób; backoff i budżet to metody budowniczego,
// a nie argumenty konstruktora.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Wykładnicze wycofywanie (exponential backoff): *i*-ta ponowna próba odczekuje `2^i × backoff_base_ms`, z ograniczeniem górnym `backoff_max_ms`. Opcjonalny `RetryBudget` to współdzielone wiadro żetonów zapobiegające *burzom ponowień* — gdy każdy serwer upstream działa w trybie zdegradowanym, ponawianie jedynie potęguje awarię. Typowa konfiguracja to zapas na poziomie 10% bieżącego RPS; budżet uzupełnia się (`refill`) okresowo za pomocą zadania czasowego.

### Podatność na ponowienia {#retryability}

Domyślnie warstwa przekazuje żądanie nieidempotentne, takie jak POST, jednokrotnie i zwraca odpowiedź z upstreamu wraz ze statusem i treścią. W przypadku żądania idempotentnego, takiego jak GET, kody HTTP 502, 503 i 504 oraz błędy z kategorii `Transient` lub `Upstream` kwalifikują się do kolejnej próby. Warstwa sprawdza współdzielony budżet przed odczekaniem czasu backoff. Jeśli budżet jest pusty, zwraca ostatni błąd upstreamu. Dla kodu HTTP 503 tym błędem jest `WeftError.UpstreamIo("upstream 503")`. Udane ponowienie zwraca nową odpowiedź z upstreamu.

## Ograniczanie przepustowości (rate limiting) {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // wartość retry-after dla odpowiedzi 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Trzy klasyczne algorytmy, z których każdy implementuje protokół `RateLimiter`:

| Ogranicznik | Semantyka | Przypadek użycia |
|---------|-----------|----------|
| `TokenBucket` | Pojemność *C*, tempo uzupełniania *R* — dopuszcza skoki (bursts) do *C*, długookresowe tempo *R* | Sprawiedliwe limity z tolerowanymi skokami ruchu (klucze API) |
| `LeakyBucket` | Opróżnianie ze stałą szybkością przez kolejkę o pojemności *C* — wygładza ruch wyjściowy do dokładnie *R* żąd./s | Kształtowanie ruchu wychodzącego, dopasowanie tempa transmisji |
| `SlidingWindow` | *N* zdarzeń w ciągu ostatnich *W* sekund z wygładzonym przejściem między oknami | Ścisłe kwoty „*N* na minutę”, bez skoków |

Parametr `cost` pozwala wywołującym obciążać niejednorodne operacje różnym kosztem: np. `try_admit(cost = 10)` dla ciężkiego punktu końcowego sprawia, że jedno żądanie zużywa dziesięć żetonów z tego samego wiadra.

### Ograniczniki kluczowane {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Pozwalają przypisać osobny ogranicznik do każdego klucza — na adres IP, na uwierzytelnionego użytkownika lub na token API. Przestrzeń kluczy jest ograniczona pojemnością mapy oraz polityką usuwania LRU, dzięki czemu złośliwy klient nie może wyczerpać pamięci za pomocą nowych kluczy.

## Kompozycja w potoku Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` to PROTOKÓŁ (`core/net/weft/service.vr`) i nie ma metody
    // `builder`; typem komponującym warstwy jest `ServiceBuilder`, który
    // opakowuje NAJbardziej wewnętrzną usługę — tutaj handler, który JEST WŁAŚCICIELEM puli —
    // a następnie wywołuje `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Każdy `Layer` implementuje ten sam protokół (opakowuje `Handler` i tworzy nowy `Handler`), zatem powyższa kolejność warstw czytana jest *od wewnątrz na zewnątrz*: najpierw ogranicznik przepustowości, potem wyłącznik automatyczny, następnie ponowienia, a na końcu sam handler odwołujący się do puli upstream.

Interfejsy API warstw korzystają z następujących deklaracji:

* warstwa ograniczająca przepustowość to **`RateLimitLayer`** (`core/net/weft/backpressure.vr`), konstruowana przez `new(rate_per_sec, burst)`. `RateLimiter` jest PROTOKOŁEM implementowanym przez `TokenBucket` i pokrewne typy i nie posiada konstruktora `token_bucket`;
* `RetryLayer.new` przyjmuje **jeden** argument `max_attempts`. Parametry backoff i budżet to metody budowniczego — `.with_backoff(base_ms, max_ms)` oraz `.with_budget(..)` — a nie parametry pozycyjne, zaś opakowaniem jest `Maybe.Some`, nigdy samo `Some`;
* **`UpstreamPool` nie jest warstwą.** Nie ma metody `as_layer`, a umieszczanie jej w stosie warstw błędnie opisuje architekturę: pula to zasób utrzymywany przez najbardziej wewnętrzny handler, a nie opakowanie wokół handlera. Warstwa opakowuje `Handler`; pula to miejsce, do którego opakowany handler ostatecznie wysyła bajty.

## Uwagi o wydajności {#performance-notes}

| Operacja | Koszt |
|-----------|------|
| `TokenBucket.try_admit` | 1 × atomowe `fetch-sub` + odczyt zegara — ~15 ns |
| Przejście przez `CircuitBreaker` (stan `Closed`) | 1 × atomowy odczyt — ~5 ns |
| `UpstreamPool.acquire` (trafienie) | 1 × `Mutex` + zdjęcie z FIFO — ~80 ns |
| `UpstreamPool.acquire` (chybienie, otwarcie nowego TCP) | ograniczone przez system operacyjny — od 0,1 ms do 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 atomowy odczyt na wpis |

Wszystkie operacje atomowe wykorzystują `MemoryOrdering.AcqRel` na ścieżce konsumpcji oraz `Release` na ścieżce uzupełniania — jest to wystarczające do zapobieżenia zmianie kolejności instrukcji bez obciążania gorącej ścieżki barierą `SeqCst`.

## Ograniczenia {#deferred}

| Funkcjonalność | Status |
|---------|--------|
| Maglev / spójne haszowanie | Niezaimplementowane |
| Power-of-two-choices | Niezaimplementowane |
| Multipleksowanie HTTP/2 na jednym połączeniu upstream | Niezaimplementowane — jedno żądanie na połączenie TCP |
| Przekazywanie przez KTLS / `io_uring send-zc` | Niezaimplementowane |
| Pasywna kontrola kondycji oparta na obserwatorze | Wewnętrzny punkt zaczepienia podłączony; publiczne API niestabilne |

## Zobacz także {#see-also}

- [`stdlib/net/weft`](/pl/docs/stdlib/net/weft/overview) — szerszy szkielet odwrotnego proxy, w którym osadzone są te prymitywy.
- [`stdlib/net`](/pl/docs/stdlib/net) — bazowe warstwy TCP, TLS i HTTP.
- [`stdlib/metrics`](/pl/docs/stdlib/metrics) — każda tutejsza warstwa udostępnia liczniki i histogramy w formacie Prometheus zapewniające obserwowalność.
