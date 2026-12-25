---
sidebar_position: 6
title: Odzyskiwanie pakietów QUIC (RFC 9002)
description: Wykrywanie utraty pakietów, szacowanie RTT, wycofywanie PTO oraz kontrolery przeciążenia NewReno / CUBIC / BBR.
locale: "pl"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/pl/docs/stdlib/net/quic/recovery"
---

# Odzyskiwanie pakietów QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementuje mechanizmy wykrywania utraty pakietów
i kontroli przeciążenia w protokole QUIC. Dzieli się na trzy obszary:

- **Wykrywanie utraty** — decydowanie, które wysłane pakiety zostały utracone.
- **Szacowanie RTT** — wygładzone RTT + wariancja + minimalne RTT.
- **Kontrola przeciążenia** — budżet dostępnych bajtów i wygładzanie tempa wysyłania (pacing).

Struktura modułu odzwierciedla specyfikację:

| Plik | Specyfikacja | Rola |
|------|--------------|------|
| `recovery/pn_space.vr` | §2-§3 | Stan przestrzeni `PnSpace`, śledzenie pakietów wysłanych i potwierdzeń ACK |
| `recovery/rtt.vr` | §5.3 | Wykładniczy ważony estymator RTT |
| `recovery/loss_detection.vr` | §6 | Licznik PTO + wykrywanie utraconych pakietów |
| `recovery/cc/mod.vr` | §7 | Protokół `CongestionCtrl` + stałe okna |
| `recovery/cc/new_reno.vr` | §7 | Obowiązkowy algorytm z RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Opcjonalny kontroler |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Opcjonalny kontroler |

## Przestrzeń numerów pakietów {#packet-number-space}

Każda przestrzeń PN (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) prowadzi niezależne śledzenie numerów pakietów
i potwierdzeń ACK w `PnSpace` (`core.net.quic.recovery.pn_space`):

```verum
public type PnSpaceKind is Initial | Handshake | Application;

public type PnSpace is {
    kind:                   PnSpaceKind,
    next_pn:                UInt64,
    largest_acked_received: Maybe<UInt64>,
    ack_ranges:             AckRanges,
    ecn_ect0:               UInt64,
    ecn_ect1:               UInt64,
    ecn_ce:                 UInt64,
    largest_acked_sent:     Maybe<UInt64>,
    sent_packets:           List<SentPacketInfo>,
    discarded:              Bool,
};
```

`PnSpace.next_packet_number()` przydziela ściśle rosnące numery pakietów
i sprawdza `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Twierdzenie V4
([`v4_pn_monotonic_theorem`](#references)) weryfikuje, że inkrementacja
`next_pn` zachowuje ścisłą monotoniczność w ramach przestrzeni.

Gdy etap uzgadniania dobiega końca (Initial → Handshake, Handshake →
Application), `LossDetection.on_keys_discarded(kind)` wywołuje
`PnSpace.discard()` — ustawiając `discarded = true`, czyszcząc `sent_packets`,
resetując `ack_ranges` do `AckRanges.empty()` i czyszcząc stan licznika
przestrzeni — podczas gdy maszyna stanów połączenia odrzuca odpowiednie
klucze ochrony pakietów.

## Estymator RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Stan początkowy (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) oraz
`rttvar_us = 166_500` (166,5 ms). Pierwsze wywołanie `on_rtt_sample(latest_us,
ack_delay_us)` ustawia `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1`
oraz `min_rtt_us = latest_us`. Kolejne próbki aktualizują `min_rtt_us`
i stosują standardową średnią wykładniczą EWMA:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Metody odczytu `smoothed()`, `rttvar()`, `min_rtt()` i `latest()` konwertują
pola mikrosekundowe na `Duration`; `has_first_sample()` informuje, czy
zarejestrowano już próbkę. Zobacz [`rtt_ewma_progression`](#references).

## Wykrywanie utraty (§6) {#loss-detection-6}

Dwa sygnały oznaczają niepotwierdzony pakiet spełniający
`packet_number <= largest_acked` jako utracony:

1. **Próg pakietowy:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Próg czasowy:** czas, jaki upłynął od `packet.time_sent`, wynosi co najmniej
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` przy `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` oraz `K_GRANULARITY_US = 1_000` (1 ms).

PTO (Probe Timeout) wyzwala się, gdy w oczekiwanym oknie RTT nie nadeszło
żadne potwierdzenie ACK:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Po wygaśnięciu licznika `on_timer` inkrementuje `pto_count` (z limitem
`MAX_PTO_BACKOFF = 8`), powiadamia kontroler przeciążenia poprzez
`cc.on_pto(now)`, ponownie uzbraja licznik i zwraca `Maybe.Some(kind)` dla
przestrzeni, która powinna wyemitować pakiety sondujące (takie jak ramka
`PING`). Każde ACK, które na nowo potwierdza pakiet wymagający potwierdzenia
(ack-eliciting), resetuje `pto_count = 0`.

API (zewnętrzni wywołujący budują listy zakresów ACK za pomocą
`AckRanges.empty().insert_pn(...)` i przekazują `ranges.as_list()` do
`on_ack_received`; pola `SentPacketInfo` są prywatne dla
`core.net.quic.recovery.pn_space`, a `on_packet_sent` jest wywoływane przez
`core.net.quic` poprzez `SentPacketInfo.from_sent_frames`):

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

let mut ld = LossDetection.new();
let mut cc = NewReno.new();
let now = Instant.now();

let ranges = AckRanges.empty().insert_pn(1_u64);
let retransmit = ld.on_ack_received(
    PnSpaceKind.Application,
    1_u64,
    ranges.as_list(),
    0_u64,
    now.clone(),
    &mut cc,
);
if let Maybe.Some(space) = ld.on_timer(now, &mut cc) {
    // wyślij pakiet(y) sondujące w `space`
}
```

Zobacz [`loss_detection_surface`](#references) oraz
[`loss_detection_pto`](#references).

## Protokół kontroli przeciążenia {#congestion-control-protocol}

Wszystkie trzy implementacje spełniają protokół `CongestionCtrl`
z `core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // budżet dostępnych bajtów
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bajty/s; 0 = bez limitu
};
```

`core.net.quic.connection_sm` domyślnie tworzy instancję `NewReno`.
`NewReno.new()`, `Cubic.new()` i `Bbr.new()` implementują protokół
`CongestionCtrl` i mogą być przekazane bezpośrednio jako
`&mut dyn CongestionCtrl` do `LossDetection` oraz `AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Stałe w `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Stany: **powolny start (slow start)** zwiększa `cwnd += acked_bytes` przy
każdym ACK, dopóki `cwnd < ssthresh`. Utrata pakietu zmniejsza `cwnd` o połowę
z dolnym ograniczeniem `MIN_WINDOW_BYTES`, ustawia `ssthresh = cwnd` i przechodzi
w stan **odzyskiwania (recovery)** (ignorując kolejne redukcje okna do momentu,
gdy zewnętrzna pętla odzyskiwania wywoła
`exit_recovery_if_appropriate(acked_time_sent)`). Po wyjściu z odzyskiwania
**unikanie przeciążeń (congestion avoidance)** zwiększa `cwnd`
o `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` przy każdym ACK. `on_pto`
nie modyfikuje `cwnd`; trwałe przeciążenie obsługiwane jest poprzez
`on_packets_lost`.

`NewReno.window_min_ok()` sprawdza warunek `cwnd >= MIN_WINDOW_BYTES`.
Twierdzenie V5 ([`v5_newreno_window_theorem`](#references)) weryfikuje, że
nierówność `cwnd >= MIN_WINDOW_BYTES` zachodzi zarówno po konstrukcji, jak
i po zmniejszeniu okna o połowę. Wektory testowe KAT śledzenia stanów
([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) sprawdzają scenariusze z Dodatku A
specyfikacji RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implementuje sześcienną funkcję
wzrostu ze stałymi `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` oraz współczynnikiem
szybkiej zbieżności `CUBIC_FAST_CONV_FACTOR = 0.85`:
`W_cubic(t) = C*(t-K)^3 + W_max`, gdzie `K = cbrt(W_max * (1 - β) / C)`.
Zobacz [`cubic_surface`](#references), [`cubic_typecheck`](#references) oraz
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implementuje maszynę stanów
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` sterowaną
oknowymi estymacjami szybkości dostarczania (`BandwidthFilter`) oraz
minimalnego RTT (`RttFilter`), a także zliczaniem strat w epokach RTT
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`), które ogranicza `inflight_hi`.
Zobacz [`bbr_state_machine`](#references), [`bbr_surface`](#references)
oraz [`bbr_typecheck`](#references).

`Bbr.phase()` zwraca migawkę `BbrPhase` przekazywaną przez własność;
`estimated_bandwidth()` i `estimated_min_rtt()` udostępniają bieżące
wartości filtrów. Podczas fazy `ProbeBw` 8-krokowy cykl wzmocnienia przechodzi
przez sześć pozycji `Cruise(0..=5)`, jedną pozycję `Up` oraz jedną pozycję
`Down`. Gdy próbkowanie pasma wejdzie w `ProbeRtt`, kontroler utrzymuje tę fazę
przez co najmniej 200 milisekund (`PROBE_RTT_DURATION`). Potwierdzenie ACK
w tym czasie lub po nim przywraca stan `ProbeBw(ProbeBwPhase.Cruise(0))`.

Osobny typ `PmtuTracker` w `core.net.quic.path_mtu` implementuje RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Zachowuje on proponowany rozmiar datagramu mimo dwóch utraconych sond
i przechodzi do `PmtuState.ErrorDown` przy trzeciej stracie; potwierdzenie
sondy przed tym limitem podnosi zatwierdzoną wartość `plpmtu()`.
`PmtuTracker` jest samodzielną maszyną stanów i nie jest jeszcze bezpośrednio
podpięty do pętli wysyłania połączenia.

## Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (ponownie eksportowany przez `core.net.quic`) udostępnia
ogranicznik szybkości oparty na wiadrze z tokenami (token bucket), który
rozdziela kwestię „cwnd pozwala” od „wyślij natychmiast”, aby zapobiegać
kolejkowaniu w wąskim gardle spowodowanemu seriami pakietów.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // górny limit serii i początkowa liczba tokenów
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Metody (zwróć uwagę na kolejność argumentów — najpierw bajty, potem `Instant`;
`check` nie zużywa tokenów, natomiast `on_packet_sent` je pobiera):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // startuje pełny, szybkość 0 (bez ograniczeń)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // pojemność = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Zobacz [`pacer_surface`](#references) oraz
[`pacer_refill_progression`](#references).

## Zakresy ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` udostępnia typ `AckRanges`. `AckRanges.empty()`
tworzy pusty zbiór numerów pakietów. Operacja konsumująca `insert_pn(pn)`
utrzymuje zakresy w porządku malejącym i scala sąsiednie wpisy. Wstawienie
duplikatu pozostawia zbiór bez zmian. Na przykład wstawienie 9, 5, 6, 4 i 5
daje domknięte przedziały `[9, 9]` oraz `[4, 6]`.

`contains(pn)` sprawdza przynależność, `largest()` zwraca `Maybe<UInt64>`,
a `is_valid()` weryfikuje porządek końców przedziałów, ściśle malejący
porządek przedziałów oraz przerwę równą co najmniej 2 między sąsiednimi
przedziałami. `PnSpace.build_ack_frame(delay)` wykonuje migawkę odebranych
przedziałów do transmisji; pusty zbiór daje w wyniku `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/quic/recovery_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rtt_ewma_progression.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_surface.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_pto.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_monotonic.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_ack_path.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_discard.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_window_min.vr`
- `vcs/specs/L2-standard/net/quic/rfc9002_newreno_traces.vr`
- `vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr`
- `vcs/specs/L2-standard/net/quic/cubic_surface.vr`
- `vcs/specs/L2-standard/net/quic/cubic_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rfc9438_cubic_traces.vr`
- `vcs/specs/L2-standard/net/quic/bbr_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/bbr_surface.vr`
- `vcs/specs/L2-standard/net/quic/bbr_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/pacer_surface.vr`
- `vcs/specs/L2-standard/net/quic/pacer_refill_progression.vr`
- `vcs/specs/L2-standard/net/quic/pacer_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_invariant.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_insert_invariant.vr`
- `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
