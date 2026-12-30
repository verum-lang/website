---
sidebar_position: 6
title: "Восстановление в QUIC (RFC 9002)"
description: "Обнаружение потерь, оценка RTT, экспоненциальная отсрочка PTO, контроллеры перегрузки NewReno, CUBIC и BBR, пейсинг на базе ведра токенов, диапазоны ACK и DPLPMTUD."
status: partial
status_detail: "Обнаружение потерь, отслеживание пространств номеров пакетов (PN), оценка RTT, диапазоны ACK, контроллеры перегрузки NewReno/CUBIC/BBR, пейсинг и PmtuTracker имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/ru/docs/stdlib/net/quic/recovery"
---

# Восстановление в QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` реализует обнаружение потерь в QUIC, оценку RTT, планирование PTO и подключаемое управление перегрузкой, дополненные `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` и `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Подмодуль | Спецификация | Роль |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Попространственный учёт отправленных/подтверждённых пакетов `PnSpace` и монотонный выделение PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Экспоненциально взвешенный оценщик `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Пороги `LossDetection` и таймер PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Протокол `CongestionCtrl` и константы окна |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Эталонный контроллер `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Контроллер перегрузки `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Контроллер перегрузки `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | Пейсер с ведром токенов `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | Автономный конечный автомат `PmtuTracker` DPLPMTUD |

## Быстрый старт {#quick-start}

Передайте выборки RTT в оценщик `RttEstimator` по RFC 9002 и проверьте сглаженный и минимальный RTT:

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

## Пространства номеров пакетов (`pn_space`) {#packet-number-spaces-pnspace}

Каждое пространство шифрования (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) независимо отслеживает отправленные пакеты, полученные диапазоны ACK, счётчики ECN и монотонные номера пакетов:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Все поля приватны и доступны через методы `PnSpace`.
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

`PnSpace.next_packet_number()` выделяет строго возрастающие номера пакетов (`pn_monotonic_ok()` проверяет `next_pn > largest_acked_sent`). Когда ключи Initial или Handshake выводятся из обращения, `LossDetection.on_keys_discarded(kind)` вызывает `PnSpace.discard()`, очищая `sent_packets`, сбрасывая `ack_ranges` и снимая таймеры восстановления этого пространства.

## Оценщик RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` инициализирует `smoothed_us = 333_000` (333 мс) и `rttvar_us = 166_500` (166.5 мс). Первый вызов `on_rtt_sample(latest_us, ack_delay_us)` задаёт `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` и `min_rtt_us = latest_us`. Последующие выборки обновляют `min_rtt_us` и применяют EWMA по RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Методы доступа `smoothed()`, `rttvar()`, `min_rtt()` и `latest()` возвращают `Duration`; `has_first_sample()` сообщает, была ли зафиксирована хотя бы одна выборка.

## Обнаружение потерь и PTO (§6) {#loss-detection-and-pto-6}

Неподтверждённый пакет с `packet_number <= largest_acked` объявляется потерянным при выполнении любого из порогов:

1. **Пакетный порог:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Временной порог:** прошедшее с `time_sent` время не меньше `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` мкс).

Тайм-аут пробы (Probe Timeout, PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

При истечении таймера `on_timer` увеличивает `pto_count` (с потолком `MAX_PTO_BACKOFF = 8`), вызывает `cc.on_pto(now)`, перезапускает таймер и возвращает `Maybe.Some(space)` для отправки пробных пакетов. Новое подтверждение ack-вызывающего пакета сбрасывает `pto_count` в `0`.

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
        // Отправить пробные пакеты в указанном пространстве номеров пакетов.
    }
}
```

## Управление перегрузкой (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` и `Bbr.new()` реализуют `CongestionCtrl`; передавайте их как `&mut dyn CongestionCtrl` в методы `LossDetection` и как разделяемую ссылку `&dyn CongestionCtrl` в `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Константы в `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) и коэффициент уменьшения при потере `1/2`. Медленный старт прибавляет `acked_bytes`, пока `cwnd < ssthresh`; потеря уменьшает `cwnd` вдвое вплоть до минимума `MIN_WINDOW_BYTES`, устанавливает `ssthresh = cwnd` и переходит в фазу восстановления до выхода через `exit_recovery_if_appropriate(acked_time_sent)`; предотвращение перегрузок увеличивает `cwnd` на `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` проверяет инвариант нижнего порога по RFC 9002 §7.2.

### `Cubic` (RFC 9438) и `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** реализует кубический рост RFC 9438 с `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` и `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** реализует фазы `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8-шаговый цикл: шесть `Cruise(0..=5)`, один `Up`, один `Down`) и `ProbeRtt` (удерживается не менее `PROBE_RTT_DURATION = 200` мс) с использованием оконных `BandwidthFilter`, `RttFilter` и 2% учёта потерь за эпоху RTT. Состояние запрашивается через `phase()`, `estimated_bandwidth()` и `estimated_min_rtt()`.

## Пейсинг (`core.net.quic.pacer`) и DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` отделяет допустимость по окну перегрузки от пачкообразной передачи пакетов:

```verum
// Все поля приватны и доступны через методы `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Конструируйте через `Pacer.new(capacity_bytes)` или `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), настраивайте скорость через `set_rate(rate_bps)` (`0` = без ограничений), проверяйте готовность без расходования токенов через `check(bytes_requested, now)` и списывайте отправленные байты через `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) реализует RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Он удерживает предлагаемый размер при двух потерянных пробах, переходит в `PmtuState.ErrorDown` при третьей потере подряд и повышает `plpmtu()`, когда `on_probe_acked` успешен. `PmtuTracker` в настоящее время является автономным конечным автоматом и ещё не встроен напрямую в цикл отправки соединения.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` отслеживает полученные номера пакетов в строго убывающих объединённых замкнутых интервалах с зазором ≥ 2. `AckRanges.empty().insert_pn(pn)` вставляет и объединяет смежные номера (дубликаты идемпотентны); `contains(pn)`, `largest() -> Maybe<UInt64>` и `is_valid() -> Bool` инспектируют множество, а `PnSpace.build_ack_frame(delay)` строит проводной фрейм (возвращая `Maybe.None`, если множество пусто).

## См. также {#see-also}

- [Обзор `core.net.quic`](/ru/docs/stdlib/net/quic/) — карта модулей и статус соответствия.
- [Фреймы QUIC](/ru/docs/stdlib/net/quic/frames) — проводной формат фрейма `ACK` и предикаты ack-вызываемости.
- [Пакеты QUIC](/ru/docs/stdlib/net/quic/packets) — усечение номеров пакетов и восстановление.
