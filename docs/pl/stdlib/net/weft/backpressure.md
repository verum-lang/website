---
sidebar_position: 10
title: "Przeciwciśnienie i zrzucanie obciążenia"
description: "Trójwarstwowe przeciwciśnienie (poll_ready / ograniczone kanały / sterowanie przepływem). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (dopuszczenie na podstawie czasu przebywania), WFQ z obsługą najemców."
locale: "pl"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/pl/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Trzy warstwy przeciwciśnienia — żadnej z nich nie da się ukryć, każda
jest typowana i jawna.

Źródła:

- `core/net/weft/backpressure.vr` — warstwy ze stałym limitem oraz
  dopuszczenie CoDel oparte na czasie przebywania.
- `core/net/weft/adaptive.vr` — adaptacyjna współbieżność
  Vegas.

## Model trójosiowy {#three-axis-model}

| Oś | Gdzie | Mechanizm |
|---|---|---|
| 1. `Service.poll_ready` | Poziom protokołu usługi | Zwraca `Pending` (pojemność) lub `Err(Overloaded)` (odrzucenie). |
| 2. Ograniczone kanały żłobka (nursery) | Komunikacja między zadaniami | Producent blokuje się, gdy kolejka odbiorcy jest pełna. |
| 3. Sterowanie przepływem transportu | Poziom sieciowy | HTTP/2 `WINDOW_UPDATE`, kredyty strumieni HTTP/3, okno odbioru TCP. |

Ukrytych kolejek (nieograniczone `mpsc`, zachłanne uruchamianie zadań bez śledzenia)
**nie da się** wprowadzić z samej konstrukcji — ograniczony kanał Verum jest
domyślny, a wariant nieograniczony nie występuje w publicznej bibliotece standardowej.

## Warstwa 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Ogranicza liczbę dostępnych żądań do ustalonej liczby całkowitej.

```verum
// Aktywny semafor, a nie zapisane ograniczenie: warstwa przechowuje pozwolenia,
// więc liczba żądań w locie należy do semafora i nic nie musi być z nim
// synchronizowane osobno.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Zachowanie:

- Śledzi bieżącą liczbę dostępnych pozwoleń.
- `poll_ready` zwraca `Pending` po osiągnięciu limitu.
- `call` zwiększa licznik przed wysłaniem i zmniejsza po zakończeniu.

Przypadek użycia: ochrona usługi podrzędnej o znanym limicie współbieżności
(np. bazy danych z niewielką pulą połączeń).

## Warstwa 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Ogranicznik przepustowości oparty na wiadrze żetonów (token bucket).

```verum
// Nie ma typu `RateConfig`. Dwie liczby są argumentami konstruktora,
// a warstwa przechowuje działające wiadro żetonów.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Zachowanie:

- Uzupełnia żetony w tempie `rps` na sekundę.
- Ogranicza pojemność wiadra do `burst`.
- `poll_ready` zwraca `Pending` do czasu pojawienia się wolnego żetonu.
- `call` zużywa jeden żeton.

Semantyka `Pending` oznacza, że klient (lub warstwa nadrzędna) świadomy
przeciwciśnienia widzi limit jako kolejkę, a nie odrzucenie. Aby zamiast
tego odrzucać, opakuj warstwę wewnętrzną za pomocą `LoadShedLayer`.

## Warstwa 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Zamienia `Pending` z warstwy wewnętrznej w natychmiastowy błąd `Err(Overloaded)`.

```verum
// Nie jest generyczna i nie opakowuje usługi wewnętrznej — to prosta
// wartość polityki, którą sprawdza stos, przechowująca Retry-After, jakie
// ogłosi przy zrzucaniu obciążenia.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 sekunda
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Stan `poll_ready == Pending` z usługi wewnętrznej przekłada się natychmiast
na `call(req) -> Err(Overloaded)`. Odpowiedzią szkieletu jest `503 Service
Unavailable` z wartością `retry_after_seconds` jako nagłówkiem `Retry-After`.

Przypadek użycia: serwery brzegowe preferujące szybkie odrzucenie zamiast
nieskończonego kolejkowania. Klient ponawia próbę po sugerowanym opóźnieniu,
zwalniając serwer z utrzymywania głębokiej kolejki.

## Warstwa 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Przeniesiony algorytm concurrency-limits z biblioteki Netflix (Vegas).

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Zachowanie:

- Nieustannie mierzy minimalny czas RTT (`alpha`) oraz bieżący RTT.
- Jeśli bieżący RTT rośnie względem `alpha` — co sugeruje narastanie kolejki
  w usłudze podrzędnej — zawęża limit współbieżności.
- Jeśli bieżący RTT jest równy lub mniejszy niż `alpha` — przepustowość nie
  jest wąskim gardłem — poszerza limit.
- Limity skalują się w górę do pułapu i w dół do dolnej granicy z tłumionym krokiem.

Samostrojenie: brak ręcznego `max` do dostrajania. Łącz z `LoadShedLayer` w
zastosowaniach brzegowych, gdzie pod przeciążeniem odrzucanie jest lepsze od
kolejkowania.

## Warstwa 1: `CoDelLayer` — dopuszczenie na podstawie czasu przebywania {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel w warstwie aplikacji.

```verum
// Nie ma `CoDelConfig` ani dolnego progu `min_concurrency`. Dwa parametry
// strojenia znajdują się na samej warstwie obok bieżącego stanu.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Zachowanie:

- Odczytuje nagłówek `x-weft-submitted-at` nadany przez nasłuch (listener),
  aby wyznaczyć czas przebywania dla każdego żądania.
- Śledzi 95. percentyl (p95) czasu przebywania.
- Jeśli p95 przekracza `target_ms` przez `interval_ms` kolejnych sekund,
  zawęża wewnętrzny limit współbieżności o 25 %.
- Jeśli p95 pozostaje poniżej progu przez `interval_ms`, poszerza o 25 %, aż
  do pułapu dopuszczanego przez warstwę wewnętrzną.

Przypadek użycia: ochrona aplikacji przed zjawiskiem bufferbloat w warstwie
aplikacji, niezależnie od zarządzania kolejkami na poziomie jądra systemu.

## Dopuszczenie ważone według najemców {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` tworzy kontroler dopuszczeń. Domyślne
kwantum z `WfqLayer.new()` wynosi 1 000 mikrosekund. Zarejestruj dodatnią wagę
za pomocą `register_tenant(name, weight)`. Aktualizacja wagi zachowuje
zgromadzony kredyt najemcy.

Każde wywołanie `admit(tenant, cost_us)` dodaje `quantum × weight` do kredytu
danego najemcy. Jeśli saldo pokrywa dodatni koszt, kontroler potrąca koszt i
dopuszcza żądanie. W przeciwnym razie zachowuje kredyt na następną próbę.
Niedodatni koszt jest odrzucany. Niezarejestrowani najemcy dzielą saldo
`_default`, gdy wartość domyślna została zarejestrowana. Bez niej żądania
niezarejestrowanych najemców o dodatnim koszcie są dopuszczane.

Procedura obsługi odczytuje `x-weft-tenant` oraz `x-weft-cost-us`. Brak
najemcy wybiera `_default`. Brak lub nieparsowalny koszt wybiera skonfigurowane
kwantum. Odmowa zwraca `WeftError.Overloaded` do wywołującego.

## `select biased` dla pętli zdarzeń procedury obsługi {#select-biased-for-handler-event-loop}

Dla autorów procedur obsługi piszących pętle zdarzeń połączenia:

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

`select biased` sprawdza gałęzie w kolejności deklaracji; bez `biased`
środowisko uruchomieniowe losuje kolejność gałęzi, aby zapobiec głodzeniu.
Używaj `biased` do jawnego priorytetyzowania, a zwykłego `select` dla
sprawiedliwego przydziału.

## Kolejność kompozycji {#composition-order}

Typowy stos przeciwciśnienia serwera brzegowego:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // lub .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // cel 5 ms, interwał 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // początkowy/min/maks
    .layer(LoadShedLayer.default())              // zamienia Pending na Err
    .build();
```

Od zewnątrz do wewnątrz:

1. WFQ szereguje między najemcami — bramka sprawiedliwości.
2. CoDel zawęża wewnętrzną współbieżność przy bufferbloacie — bramka kondycji.
3. Vegas adaptuje limit współbieżności — bramka pojemności.
4. LoadShed zamienia wszelkie pozostałe `Pending` w 503 — bramka szybkiej odmowy.

## Polityka zrzucania obciążenia {#load-shedding-policy}

Gdy `poll_ready() == Err(Overloaded)`, szkielet odpowiada następująco:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` z nagłówkiem
  `Retry-After` (w sekundach).
- WebSocket: ramka `Close` z kodem 1013 (Try Again Later).
- Connect / gRPC: status `RESOURCE_EXHAUSTED` wraz z równoważną
  wskazówką ponowienia.

Wartość `retry-after` pochodzi ze wskazówki warstwy zwracającej błąd lub
przyjmuje stałą domyślną właściwą dla tej warstwy.

## Status {#status}

- **Implementacja**: ConcurrencyLimit, RateLimit, LoadShed, adaptacyjny
  Vegas, CoDel oraz WFQ są zaimplementowane; priorytetyzacja SLA między
  najemcami nie jest jeszcze zaimplementowana.
- **Zgodność**: testy `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` przechodzą pomyślnie.

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — potok HTTP/1.1](./connection)
- [Model błędów](./error)
