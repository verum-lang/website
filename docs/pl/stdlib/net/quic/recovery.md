---
sidebar_position: 6
title: "Odzyskiwanie pakietów QUIC (RFC 9002)"
description: "Wykrywanie utraty pakietów, szacowanie RTT, wycofywanie PTO, kontrolery przeciążenia NewReno, CUBIC i BBR, pacing oparty na kubełku żetonów, zakresy ACK oraz DPLPMTUD."
status: partial
status_detail: "Wykrywanie utraty, śledzenie przestrzeni PN, szacowanie RTT, zakresy ACK, kontrolery przeciążenia NewReno/CUBIC/BBR, pacing oraz PmtuTracker mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/pl/docs/stdlib/net/quic/recovery"
---

# Odzyskiwanie pakietów QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementuje wykrywanie utraty pakietów QUIC,
szacowanie RTT, planowanie PTO oraz wymienną kontrolę przeciążenia, uzupełnione
przez `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges`
oraz `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Podmoduł | Specyfikacja | Rola |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Śledzenie wysłanych/potwierdzonych ACK w przestrzeni `PnSpace` oraz monotoniczny przydział PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Wykładniczo ważony `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Progi `LossDetection` oraz timer PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protokół `CongestionCtrl` i stałe okna |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Referencyjny kontroler `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Kontroler przeciążenia `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Kontroler przeciążenia `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` z kubełkiem żetonów |
| `core.net.quic.path_mtu` | RFC 8899 | Samodzielna maszyna stanowa `PmtuTracker` DPLPMTUD |

## Szybki start {#quick-start}

Przekaż próbki RTT do `RttEstimator` (RFC 9002) i sprawdź wygładzone oraz minimalne RTT:

```verum
mount core.net.quic.recovery.rtt.{RttEstimator};

fn main() {
    let mut rtt = RttEstimator.new();
    assert(!rtt.has_first_sample());
    rtt.on_rtt_sample(20_000_u64, 0_u64);
    rtt.on_rtt_sample(25_000_u64, 2_000_u64);
    assert(rtt.has_first_sample());
    assert(rtt.min_rtt().as_micros() <= rtt.smoothed().as_micros());
    print(f"quic rtt ok: srtt={rtt.smoothed().as_micros()}us, min={rtt.min_rtt().as_micros()}us\n");
}
```

## Przestrzenie numerów pakietów (`pn_space`) {#packet-number-spaces-pnspace}

Każda przestrzeń szyfrowania (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) niezależnie śledzi wysłane pakiety, odebrane
zakresy ACK, liczniki ECN oraz monotoniczne numery pakietów:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Wszystkie pola są prywatne i dostępne poprzez metody `PnSpace`.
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
(`pn_monotonic_ok()` weryfikuje `next_pn > largest_acked_sent`). Gdy klucze
Initial lub Handshake zostają wycofane, `LossDetection.on_keys_discarded(kind)`
wywołuje `PnSpace.discard()`, czyszcząc `sent_packets`, resetując `ack_ranges`
i usuwając timery odzyskiwania tej przestrzeni.

## Estymator RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` inicjalizuje `smoothed_us = 333_000` (333 ms) oraz
`rttvar_us = 166_500` (166,5 ms). Pierwsze wywołanie `on_rtt_sample(latest_us, ack_delay_us)`
ustawia `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` oraz
`min_rtt_us = latest_us`. Kolejne próbki aktualizują `min_rtt_us` i stosują
EWMA z RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Akcesory `smoothed()`, `rttvar()`, `min_rtt()` i `latest()` zwracają
`Duration`; `has_first_sample()` informuje, czy zapisano jakąkolwiek próbkę.

## Wykrywanie utraty i PTO (§6) {#loss-detection-and-pto-6}

Niepotwierdzony pakiet o `packet_number <= largest_acked` zostaje uznany za
utracony, gdy spełniony jest którykolwiek z progów:

1. **Próg pakietowy:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Próg czasowy:** czas, jaki upłynął od `time_sent`, wynosi co najmniej `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Po wygaśnięciu timera `on_timer` inkrementuje `pto_count` (ograniczone do
`MAX_PTO_BACKOFF = 8`), wywołuje `cc.on_pto(now)`, ponownie uzbraja timer i
zwraca `Maybe.Some(space)` w celu wyemitowania pakietów sondy. Nowe
potwierdzenie pakietu wywołującego ACK resetuje `pto_count` do `0`.

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

fn step_recovery() {
    let mut ld = LossDetection.new();
    let mut cc = NewReno.new();
    let now = Instant.now();

    let ranges = AckRanges.empty().insert_pn(1_u64);
    let _retransmit = ld.on_ack_received(
        PnSpaceKind.Application,
        1_u64,
        ranges.as_list(),
        0_u64,
        now.clone(),
        &mut cc,
    );
    if let Maybe.Some(_space) = ld.on_timer(now, &mut cc) {
        // Wyemituj pakiety sondy we wskazanej przestrzeni numerów pakietów.
    }
}
```

## Kontrola przeciążenia (`CongestionCtrl`) {#congestion-control-congestionctrl}

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

`NewReno.new()`, `Cubic.new()` i `Bbr.new()` implementują `CongestionCtrl`;
przekazuj je jako `&mut dyn CongestionCtrl` do metod `LossDetection`
oraz jako współdzielone `&dyn CongestionCtrl` do `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Stałe w `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`,
`INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`),
`MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) oraz współczynnik redukcji
po stracie `1/2`. Powolny start dodaje `acked_bytes`, dopóki `cwnd < ssthresh`;
strata zmniejsza `cwnd` o połowę aż do minimum `MIN_WINDOW_BYTES`, ustawia
`ssthresh = cwnd` i przechodzi w odzyskiwanie do momentu opuszczenia go przez
`exit_recovery_if_appropriate(acked_time_sent)`; unikanie przeciążenia zwiększa
`cwnd` o `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`.
`NewReno.window_min_ok()` sprawdza niezmiennik dolnej granicy z RFC 9002 §7.2.

### `Cubic` (RFC 9438) i `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implementuje sześcienny wzrost RFC 9438 ze stałymi `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` oraz `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implementuje fazy `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8-krokowy cykl: sześć `Cruise(0..=5)`, jedno `Up`, jedno `Down`) oraz `ProbeRtt` (utrzymywane przez co najmniej `PROBE_RTT_DURATION = 200` ms) z użyciem okienkowych filtrów `BandwidthFilter`, `RttFilter` oraz 2% rozliczania strat w epoce RTT. Stan odczytuje się przez `phase()`, `estimated_bandwidth()` i `estimated_min_rtt()`.

## Pacing (`core.net.quic.pacer`) i DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` oddziela kwalifikację okna przeciążenia od impulsowego wysyłania
pakietów:

```verum
// Wszystkie pola są prywatne i dostępne poprzez metody `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Konstruuj przez `Pacer.new(capacity_bytes)` lub `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), konfiguruj tempo przez `set_rate(rate_bps)` (`0` = nieograniczone), sprawdzaj gotowość bez zużywania żetonów przez `check(bytes_requested, now)` i rozliczaj wysłane bajty przez `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implementuje DPLPMTUD z RFC 8899 (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Utrzymuje proponowany rozmiar przez dwie utracone sondy, przechodzi do `PmtuState.ErrorDown` przy trzeciej kolejnej stracie i podnosi `plpmtu()`, gdy `on_probe_acked` zakończy się powodzeniem. `PmtuTracker` jest obecnie samodzielną maszyną stanową niepodłączoną jeszcze bezpośrednio do pompy wysyłania połączenia.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` śledzi odebrane numery pakietów w ściśle
malejących, scalonych domkniętych przedziałach o odstępie ≥ 2.
`AckRanges.empty().insert_pn(pn)` wstawia i scala sąsiednie numery (duplikaty
są idempotentne); `contains(pn)`, `largest() -> Maybe<UInt64>` oraz
`is_valid() -> Bool` badają zbiór, a `PnSpace.build_ack_frame(delay)` buduje
ramkę sieciową (zwracając `Maybe.None`, gdy zbiór jest pusty).

## Zobacz także {#see-also}

- [Przegląd `core.net.quic`](/pl/docs/stdlib/net/quic/) — mapa modułów i status zgodności.
- [Ramki QUIC](/pl/docs/stdlib/net/quic/frames) — układ sieciowy ramki `ACK` i predykaty wywołujące ACK.
- [Pakiety QUIC](/pl/docs/stdlib/net/quic/packets) — skracanie numerów pakietów i odzyskiwanie.
