---
sidebar_position: 12
title: "Deterministyczne testowanie symulacyjne (DST)"
description: "Inżynieria jakości klasy TigerBeetle. Zegar z ziarnem, generator RNG, symulowana sieć ze wstrzykiwaniem chaosu, bitowo dokładne odtwarzanie z pojedynczego ziarna. Wykrywa błędy logiczne niedostępne dla testów jednostkowych."
locale: "pl"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/pl/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Deterministyczne testowanie symulacyjne (DST, ang. *Deterministic Simulation
Testing*) to niedoceniany mechanizm zapewniania jakości stojący za
1000-rdzeniowym systemem VOPR w TigerBeetle uruchamiającym 2 symulowane
tysiąclecia dziennie, niemal zerową liczbą błędów przedostających się do
klientów w FoundationDB oraz komercyjnym deterministycznym hiperwizorem Antithesis.

Dla szkieletu weryfikowalnego przez konstrukcję, takiego jak Weft, weryfikator
SMT wykrywa błędy implementacji, a DST wykrywa błędy logiczne w specyfikacji.

Źródło: `core/net/weft/dst.vr`.

## Dlaczego DST? {#why-dst}

Testy jednostkowe dowodzą, że implementacja pasuje do specyfikacji w
przypadkach, o których napisaniu pomyślał autor testu. Przepuszczają jednak:

- Warunki wyścigu w drzewie nadzorcy (OneForAll restartujące dzieci w „złej”
  kolejności przy jednoczesnej awarii).
- Wyciek zadań, gdy okres karencji anulowania upływa pod chaotycznymi opóźnieniami.
- Wyczerpanie pamięci (OOM) na ścieżce przeciwciśnienia, gdy odbiorca jest bardzo
  wolny, a tempo napływu bardzo wysokie.
- Niespójność w ponownym użyciu puli połączeń przy jednoczesnym przekroczeniu
  limitu czasu i zamknięciu.

DST zastępuje trzy źródła niedeterminizmu odpowiednikami sterowanymi ziarnem:

1. **Czas** — `TestClock` zwraca czas symulacji, a nie zegar ścienny.
2. **Losowość** — `SeededRng` zasila każdego konsumenta losowości (jitter
   równoważenia obciążenia, backoff, wybór podprotokołu, decyzje HPACK).
3. **Sieć** — `SimNetwork` podmienia `TcpStream` na symulowany potok z
   pokrętłami wstrzykiwania opóźnień, gubienia pakietów, zmiany kolejności i
   partycjonowania.

Ponadto `TaskSchedule` wymusza, aby każda kolejność zdarzeń `poll` / `yield`
odpowiadała przeplotowi wyznaczonemu przez ziarno — dwa identyczne ziarna
odtwarzają dokładnie to samo wykonanie co do bitu.

## `TestClock` — czas sterowany ziarnem {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Wewnątrz testu DST każde wywołanie `Instant.now()` zwraca czas symulacji.
`TestClock.advance` przesuwa symulację naprzód, wyzwalając wszystkie timery,
których termin mieści się w oknie przesunięcia.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — deterministyczna losowość {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Gwarancja odtwarzalności: to samo ziarno daje ten sam strumień bajtów w
kolejnych uruchomieniach, kompilacjach i na różnych platformach. Symulator
używa pojedynczej instancji RNG i przeprowadza ją przez każdego konsumenta,
więc kolejność pobierania liczb losowych jest częścią deterministycznego harmonogramu.

## `NetworkEvent` — prymitywy chaosu {#networkevent-chaos-primitives}

```verum
// Zdarzenie to to, co przytrafia się JEDNEJ operacji, a nie reguła z
// przypisanym prawdopodobieństwem — prawdopodobieństwa żyją w SimNetworkConfig,
// a strumień już je wylosował.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // porzuć to wysłanie lub odbiór
    | Reorder                         // zamień z następną oczekującą operacją
    | LatencySpike(Duration)          // jednorazowe długie opóźnienie
    | PeerPartition { until_ms: Int } // całkowicie odizoluj od partnera
    | PeerReset;                      // wymuś RST od partnera
```

`PacketLoss` i `Reorder` nie niosą dodatkowych danych: w chwili istnienia
zdarzenia kości dla tej operacji zostały już rzucone. `PeerPartition` izoluje
partnera do określonego terminu zamiast dzielić nazwany zbiór punktów końcowych —
symulator modeluje jedno połączenie, więc nie ma list `side_a` / `side_b`.

Zdarzenia sieciowe są strumieniowane do symulatora. Symulator stosuje je do
dostępnych bajtów w kolejności, deterministycznie.

```verum
// Liczby całkowite w promilach, a nie wskaźniki Float: deterministyczny symulator
// przyjmujący ziarno nie może porównywać liczb zmiennoprzecinkowych przy decyzji o odrzuceniu.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // spokojna: 100 us, brak strat
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0,5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0,1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Planisty {#schedulers}

`TaskSchedule` określa, które zadanie otrzyma następny przydział `poll`:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Test może wybrać planistę (karuzelowy dla sprawiedliwości, losowy dla chaosu)
wraz z ziarnem sterującym całym przeplotem.

## `WeftSimulator` — punkt wejścia {#weftsimulator-the-entry-point}

```verum
// Brak pola `scheduler` — determinizm pochodzi z zegara i generatora rng
// sterowanych ziarnem i nie ma tu TaskSchedule do przekazania.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // spokojna sieć
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // sieć z chaosem
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // uruchom aplikację użytkownika w symulacji
    public fn advance(&self, by: Duration);              // posuń symulację naprzód
    public fn check<F>(&self, predicate: F);             // zarejestruj własność do sprawdzenia
    public fn invariants_ok(&self) -> Bool;              // wszystkie sprawdzenia spełnione przez cały czas
    public fn assert_invariant<F>(&self, predicate: F);  // jednorazowa asercja
}
```

## Wzorzec testu własnościowego {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` ma dokładnie trzy pola — clock, rng, network — i jedno
    // ziarno steruje wszystkimi trzema, co sprawia, że przebieg jest odtwarzalny:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...lub `SimConfig.chaos_from_seed(seed)` dla presetu straty + opóźnienia +
    // zmiana kolejności + partycjonowanie. Aby dostroić ręcznie:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Nie ma `run` ani `assert_invariant`. WYWOŁUJĄCY napędza pętlę:
    // `advance(by: Duration)` przesuwa zegar z ziarnem i podbija licznik
    // taktów, a `check` zapisuje naruszenie bez przerywania.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` przyjmuje domknięcie
    // BEZARGUMENTOWE — nie otrzymuje symulatora, więc predykat domyka
    // potrzebny mu stan.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` tylko ZAPISUJE; zapytaj na końcu i zgłoś liczbę taktów,
    // aby zawodne ziarno można było odtworzyć co do kroku.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Konfiguracja symulatora używa następujących typów i metod:

* pole sieci przyjmuje **`SimNetworkConfig`**, a nie `SimNetwork`.
  `SimNetwork` to inny typ w innym podsystemie
  (`core/net/quic/transport/abstraction.vr`, symulator datagramów QUIC)
  i nie ma metody `with_events`. Pokrętłem DST w Weft jest
  `SimNetworkConfig` z presetami `default()` / `chaos()` oraz
  konstruktorami poszczególnych wymiarów;
* `SimConfig` nie ma **pola `scheduler`**. Polityka planowania jest
  odrębnym obiektem — `RoundRobinSchedule.new()` lub
  `RandomSchedule.new(rng)` — a wygenerowany `TaskSchedule` jest przekazywany
  do uruchomienia, a nie do konfiguracji.

Każda iteracja:

1. Generuje świeże ziarno.
2. Generuje listę zdarzeń i harmonogram na podstawie ziarna.
3. Uruchamia aplikację serwerową użytkownika wewnątrz symulatora.
4. Napędza symulację aż do zakończenia (opróżnione kolejki, brak oczekujących
   timerów, wszystkie uruchomione zadania zakończone).
5. Ocenia niezmiennik. Niepowodzenie zrzuca ziarno do odtworzenia.

## Katalog własności {#property-catalogue}

Moduł DST wstępnie rejestruje normatywne własności szkieletu pod nazwami
symbolicznymi, aby farma CI mogła agregować wskaźniki awarii:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Nowy niezmiennik dołącza do katalogu poprzez dopisanie go tutaj — na tym
polega krok „rejestracji”.

## Odtwarzanie z ziarna {#replay-from-seed}

Gdy własność zawiedzie, symulator zrzuca:

- ziarno,
- ślad harmonogramu,
- strumień zdarzeń sieciowych,
- końcowy zrzut stanu.

Drugie wywołanie z tym samym ziarnem odtwarza awarię co do bitu. Symulator
zawiera przebieg minimalizujący (shrinking), który deterministycznie skraca
listę zdarzeń, zachowując naruszenie własności.

## Cele skali CI {#ci-scale-targets}

Docelowa kadencja:

| Potok | Iteracje | Czas zegarowy | Kadencja |
|---|---|---|---|
| Na każdy PR | 1 000 unikalnych ziaren na własność | ~10 minut | Każdy PR |
| Nocny | 1 000 000 ziaren na własność | ~6 godzin na farmie 64-rdzeniowej | Co noc |
| Ciągły | nieograniczone, rozproszone na farmie 1000-rdzeniowej | W tle 24/7 | Zawsze aktywny |

Kontrprzykłady są zatwierdzane do korpusu regresyjnego, aby przyszłe
kompilacje w pierwszej kolejności powtarzały ziarna podatne na awarie.

## Różnice względem inżynierii chaosu {#differences-from-chaos-engineering}

| Aspekt | Prawdziwy chaos (np. Jepsen) | DST |
|---|---|---|
| Szybkość | Rzeczywisty czas zegarowy | 1000x szybciej (brak I/O) |
| Determinizm | Niedeterministyczny, trudny do odtworzenia | Odtwarzanie co do bitu |
| Koszt zasobów | Klaster węzłów | Pojedynczy proces |
| Zakres | Poziom systemu rozproszonego | Poprawność pojedynczego procesu |
| Najlepsze do | Zachowania operacyjnego, rzeczywistych opóźnień | Niezmienników logicznych, warunków wyścigu |

Oba podejścia są wartościowe. DST jest wcześniej w potoku — wychwytuje to,
co przeoczają testy jednostkowe, zanim jakiekolwiek uruchomienie chaosu
zostanie na to zmarnowane.

## Status {#status}

- **Implementacja**: prymitywy symulatora (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) są zaimplementowane;
  rozproszone wykonanie CI na wielu węzłach, automatyczna kuracja korpusu
  dla poszczególnych własności oraz minimalizacja kontrprzykładów nie są
  jeszcze zaimplementowane.
- **Zgodność**: test `dst_basic` przechodzi pomyślnie.

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Nasłuch (Listener)](./listener)
- [Przeciwciśnienie](./backpressure)
