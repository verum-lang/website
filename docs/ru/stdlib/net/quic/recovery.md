---
sidebar_position: 6
title: "Восстановление в QUIC (RFC 9002)"
description: "Обнаружение потерь, оценка RTT, экспоненциальная отсрочка PTO и контроллеры перегрузки NewReno / CUBIC / BBR."
locale: "ru"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/ru/docs/stdlib/net/quic/recovery"
---

# Восстановление в QUIC — RFC 9002 {#quic-recovery-rfc-9002}

Модуль `core.net.quic.recovery` реализует механизмы обнаружения потерь и
управления перегрузкой в QUIC. Он делится на три задачи:

- **Обнаружение потерь** — определение того, какие отправленные пакеты потеряны.
- **Оценка RTT** — сглаженный RTT, дисперсия и минимальный RTT.
- **Управление перегрузкой** — бюджет доступных байтов и пейсинг.

Структура модуля повторяет спецификацию:

| Файл | Спецификация | Роль |
|------|--------------|------|
| `recovery/pn_space.vr` | §2-§3 | Состояние `PnSpace` для пространства номеров пакетов, учёт отправленных пакетов и ACK |
| `recovery/rtt.vr` | §5.3 | Экспоненциально взвешенный оценщик RTT |
| `recovery/loss_detection.vr` | §6 | Таймер PTO и обнаружение потерянных пакетов |
| `recovery/cc/mod.vr` | §7 | Протокол `CongestionCtrl` и константы окна |
| `recovery/cc/new_reno.vr` | §7 | Обязательный алгоритм RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Необязательный контроллер |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Необязательный контроллер |

## Пространство номеров пакетов {#packet-number-space}

Каждое пространство номеров пакетов (`PnSpaceKind.Initial`,
`PnSpaceKind.Handshake`, `PnSpaceKind.Application`) ведёт независимый учёт
номеров пакетов и подтверждений ACK в `PnSpace`
(`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` выделяет строго возрастающие номера пакетов и
проверяет `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Теорема V4
([`v4_pn_monotonic_theorem`](#references)) проверяет, что инкремент `next_pn`
сохраняет строгую монотонность в пределах пространства.

По завершении этапа рукопожатия (Initial → Handshake, Handshake → Application)
метод `LossDetection.on_keys_discarded(kind)` вызывает `PnSpace.discard()`,
устанавливая `discarded = true`, очищая `sent_packets`, сбрасывая `ack_ranges` в
`AckRanges.empty()` и очищая состояние таймера пространства, в то время как
конечный автомат соединения отбрасывает соответствующие ключи защиты пакетов.

## Оценщик RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Начальное состояние (`RttEstimator.new()`): `smoothed_us = 333_000` (333 мс) и
`rttvar_us = 166_500` (166,5 мс). Первый вызов `on_rtt_sample(latest_us,
ack_delay_us)` задаёт `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` и
`min_rtt_us = latest_us`. Последующие выборки обновляют `min_rtt_us` и применяют
стандартное экспоненциально взвешенное скользящее среднее (EWMA):

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Методы доступа `smoothed()`, `rttvar()`, `min_rtt()` и `latest()` преобразуют
поля в микросекундах в `Duration`; `has_first_sample()` сообщает, была ли уже
зафиксирована хотя бы одна выборка. См. [`rtt_ewma_progression`](#references).

## Обнаружение потерь (§6) {#loss-detection-6}

Неподтверждённый пакет с `packet_number <= largest_acked` помечается как
потерянный по двум сигналам:

1. **Порог по числу пакетов:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Временной порог:** время с момента `packet.time_sent` составляет не менее
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)`, где `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8`, а `K_GRANULARITY_US = 1_000` (1 мс).

Таймер PTO (Probe Timeout) срабатывает, если за ожидаемое окно RTT не пришёл ни
один ACK:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

При истечении таймера `on_timer` увеличивает `pto_count` (с ограничением
`MAX_PTO_BACKOFF = 8`), уведомляет контроллер перегрузки через `cc.on_pto(now)`,
перезапускает таймер и возвращает `Maybe.Some(kind)` для пространства, в котором
нужно отправить пробные пакеты (например, фрейм `PING`). Любой ACK, впервые
подтверждающий ack-eliciting пакет, сбрасывает `pto_count = 0`.

API (внешние вызывающие модули формируют списки диапазонов ACK через
`AckRanges.empty().insert_pn(...)` и передают `ranges.as_list()` в
`on_ack_received`; поля `SentPacketInfo` приватны для
`core.net.quic.recovery.pn_space`, а `on_packet_sent` вызывается из
`core.net.quic` через `SentPacketInfo.from_sent_frames`):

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
    // send probe packet(s) in `space`
}
```

См. [`loss_detection_surface`](#references) и
[`loss_detection_pto`](#references).

## Протокол управления перегрузкой {#congestion-control-protocol}

Все три реализации удовлетворяют протоколу `CongestionCtrl` из
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // bytes-available budget
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/sec; 0 = unlimited
};
```

`core.net.quic.connection_sm` по умолчанию создаёт экземпляр `NewReno`.
`NewReno.new()`, `Cubic.new()` и `Bbr.new()` реализуют `CongestionCtrl` и могут
передаваться напрямую как `&mut dyn CongestionCtrl` в `LossDetection` и
`AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Константы в `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Состояния: в фазе **медленного старта (slow start)** окно растёт на
`cwnd += acked_bytes` с каждым ACK, пока `cwnd < ssthresh`. Потеря пакета
уменьшает `cwnd` вдвое не ниже `MIN_WINDOW_BYTES`, присваивает `ssthresh = cwnd`
и переводит контроллер в **восстановление (recovery)** (игнорируя повторные
сокращения при потерях, пока внешний цикл восстановления не вызовет
`exit_recovery_if_appropriate(acked_time_sent)`). После выхода из восстановления
в фазе **предотвращения перегрузки (congestion avoidance)** окно увеличивается
на `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` за каждый ACK. Вызов
`on_pto` не изменяет `cwnd`; устойчивая перегрузка проходит через
`on_packets_lost`.

`NewReno.window_min_ok()` проверяет `cwnd >= MIN_WINDOW_BYTES`. Теорема V5
([`v5_newreno_window_theorem`](#references)) подтверждает, что `cwnd >=
MIN_WINDOW_BYTES` выполняется при создании и делении окна пополам. Трассировочные
KAT ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) проверяют сценарии из Приложения A
RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) реализует кубическую функцию роста с
`CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` и коэффициентом быстрой сходимости
`CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max`, где
`K = cbrt(W_max * (1 - β) / C)`. См. [`cubic_surface`](#references),
[`cubic_typecheck`](#references) и [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) реализует конечный автомат
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt`, управляемый
оконными оценками скорости доставки (`BandwidthFilter`) и минимального RTT
(`RttFilter`), а также учётом потерь по эпохам RTT
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`), ограничивающим `inflight_hi`. См.
[`bbr_state_machine`](#references), [`bbr_surface`](#references) и
[`bbr_typecheck`](#references).

`Bbr.phase()` возвращает собственный снимок `BbrPhase`; методы
`estimated_bandwidth()` и `estimated_min_rtt()` открывают текущие значения
фильтров. В фазе `ProbeBw` 8-шаговый цикл усиления проходит шесть позиций
`Cruise(0..=5)`, одну позицию `Up` и одну позицию `Down`. Когда зондирование
пропускной способности переходит в `ProbeRtt`, контроллер удерживает эту фазу не
менее 200 миллисекунд (`PROBE_RTT_DURATION`). Подтверждение, полученное в этот
момент или позже, возвращает его в `ProbeBw(ProbeBwPhase.Cruise(0))`.

Отдельный тип `PmtuTracker` в `core.net.quic.path_mtu` реализует RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Он
удерживает предложенный размер дейтаграммы при двух потерях проб и переходит в
`PmtuState.ErrorDown` при третьей потере; подтверждение пробы до этого предела
повышает подтверждённый `plpmtu()`. `PmtuTracker` представляет собой автономный
конечный автомат и ещё не подключён напрямую к циклу отправки соединения.

## Пейсер (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (повторно экспортируется из `core.net.quic`) предоставляет
ограничитель скорости на основе корзины токенов, отделяющий «cwnd позволяет» от
«отправить прямо сейчас», чтобы предотвратить всплесковую постановку в очередь в
узком месте.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Методы (обратите внимание на порядок аргументов — сначала байты, затем
`Instant`; `check` не расходует токены, а `on_packet_sent` списывает их):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

См. [`pacer_surface`](#references) и [`pacer_refill_progression`](#references).

## Диапазоны ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` предоставляет `AckRanges`. `AckRanges.empty()`
создаёт пустое множество номеров пакетов. Поглощающая операция `insert_pn(pn)`
поддерживает диапазоны в порядке убывания и объединяет смежные записи. Вставка
дубликата не изменяет множество. Например, вставка 9, 5, 6, 4 и 5 даёт замкнутые
интервалы `[9, 9]` и `[4, 6]`.

`contains(pn)` проверяет принадлежность, `largest()` возвращает `Maybe<UInt64>`,
а `is_valid()` проверяет порядок границ, строго убывающий порядок интервалов и
разрыв не менее 2 между соседями. `PnSpace.build_ack_frame(delay)` снимает
снимок принятых интервалов для передачи; для пустого множества возвращается
`Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Ссылки {#references}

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
