---
sidebar_position: 6
title: "Восстановление в QUIC (RFC 9002)"
description: "Обнаружение потерь, оценка RTT, экспоненциальная отсрочка PTO и контроллеры перегрузки NewReno / CUBIC / BBR."
locale: "ru"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/ru/docs/stdlib/net/quic/recovery"
---

# Восстановление в QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` реализует правила обнаружения потерь и управления перегрузкой в QUIC. Модуль разделён на три направления:

- **Обнаружение потерь** — определение того, какие отправленные пакеты потеряны.
- **Оценка RTT** — сглаженный RTT, дисперсия и минимальный RTT.
- **Управление перегрузкой** — бюджет доступных байтов и пейсинг.

Структура модулей отражает структуру спецификации:

| Файл | Спецификация | Назначение |
|------|------|------|
| `recovery/pn_space.vr` | §2–§3 | Состояние PN по пространству, множество доступных пакетов |
| `recovery/rtt.vr` | §5.3 | Экспоненциально взвешенный оценщик RTT |
| `recovery/loss_detection.vr` | §6 | Таймер PTO + обнаружение потерянных пакетов |
| `recovery/cc/mod.vr` | §7 | Протокол `CongestionCtrl` |
| `recovery/cc/new_reno.vr` | §7 | Обязательный алгоритм RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Необязательный контроллер |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Необязательный контроллер |

## Пространство номеров пакетов {#packet-number-space}

Каждое пространство номеров пакетов (Initial, Handshake, Application) ведёт независимое состояние обнаружения потерь и управления перегрузкой:

```verum
public type PnSpaceState is {
    largest_acked: Maybe<UInt64>,
    sent_packets:  Map<UInt64, SentPacketInfo>,
    ack_ranges:    AckRanges,
    next_pn:       UInt64,
    keys:          Maybe<AeadKeys>,
    discarded:     Bool,
};
```

Теорема V4 ([`v4_pn_monotonic_theorem`](#references)) доказывает, что `next_pn > largest_acked` и что шаг увеличения на единицу строг в пределах каждого пространства.

Когда этап завершается (Initial → Handshake при получении ServerHello, Handshake → Application при Finished / HANDSHAKE_DONE), более старое пространство *сбрасывается* (discarded): его ключи зануляются, таблица неподтверждённых пакетов удаляется, а дальнейшие пакеты с его PN молча игнорируются.

## Оценщик RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

Начальное состояние (`kInitialRtt`): `smoothed = 333 мс`, `rttvar = 166 мс`. Первая выборка перезаписывает оба значения напрямую. Последующие выборки применяют стандартное экспоненциально взвешенное скользящее среднее (EWMA):

```
rttvar  = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

где `adjusted = max(min_rtt, latest - ack_delay)`. См. [`rtt_ewma_progression`](#references).

## Обнаружение потерь (§6) {#loss-detection-6}

Пакет признаётся потерянным по одному из двух сигналов:

1. **Порог по номеру пакета:** подтверждён более новый пакет с номером `PN ≥ pkt.pn + kPacketThreshold` (по умолчанию `kPacketThreshold = 3`).
2. **Порог по времени:** `now - pkt.time_sent > max(kTimeThreshold * max(smoothed_rtt, latest_rtt), kGranularity)` при `kTimeThreshold = 9/8`.

Таймер PTO (Probe Timeout) срабатывает, когда в ожидаемом окне RTT не поступило ни одного подтверждения ACK:

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

При срабатывании отправитель посылает один или два зондирующих пакета (как минимум один фрейм `PING`, чтобы вызвать ACK), увеличивает `pto_count` и заново взводит таймер. При получении любого ACK `pto_count = 0`.

API:

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // отправить зондирующие пакеты
}
```

См. [`loss_detection_surface`](#references) и [`loss_detection_pto`](#references).

## Протокол управления перегрузкой {#congestion-control-protocol}

Все три реализации удовлетворяют общему интерфейсу:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // бюджет доступных байтов
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // байт/сек
    fn bytes_in_flight(&self) -> UInt32;
};
```

Выбор выполняется через `QuicConfig.with_new_reno()` / `with_cubic()` / `with_bbr()`; по умолчанию используется NewReno.

### NewReno (§7) {#newreno-7}

Константы:

```
MAX_DATAGRAM_SIZE    = 1200
kInitialWindow       = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow       = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

Состояния: в фазе **медленного старта (slow start)** окно растёт как `cwnd += acked_bytes` на каждый ACK до первой потери или срабатывания PTO, после чего переходит в фазу **избегания перегрузки (congestion avoidance)** с ростом `cwnd += acked_bytes * max_datagram_size / cwnd`. Потеря в любом состоянии уменьшает `cwnd` вдвое с нижней границей `kMinimumWindow`.

Теорема V5 ([`v5_newreno_window_theorem`](#references)) доказывает, что `cwnd ≥ kMinimumWindow` сохраняется при каждом переходе состояний. Трассирующие тесты KAT ([`new_reno_state_machine`](#references), [`rfc9002_newreno_traces`](#references)) побайтово воспроизводят сценарии из приложения A к RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

Функция кубического роста с β = 0.7: `W_cubic(t) = C*(t-K)^3 + W_max`, где `K = cbrt(W_max * (1-β) / C)` и `C = 0.4`. См. [`cubic_surface`](#references), [`cubic_typecheck`](#references), [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

Конечный автомат фаз Probe-BW / Probe-RTT / Startup, управляемый измерениями скорости доставки. См. [`bbr_state_machine`](#references), [`bbr_surface`](#references), [`bbr_typecheck`](#references).

`Bbr.phase()` возвращает собственный снимок состояния. В фазе `ProbeBw` цикл усиления проходит шесть крейсерских позиций (cruise), одну позицию повышения (up) и одну позицию снижения (down). Когда зондирование полосы пропускания входит в `ProbeRtt`, контроллер удерживает эту фазу не менее 200 миллисекунд. Подтверждение, полученное по истечении этого интервала, возвращает его в первую крейсерскую позицию.

Отдельный `PmtuTracker` сохраняет предлагаемый размер дейтаграммы на протяжении двух потерь. Третья потеря завершает поиск. Подтверждение ожидающего зонда до достижения этого предела повышает подтверждённый MTU пути.

## Пейсер (§7.7) {#pacer-7-7}

Ограничитель скорости на основе ведра токенов (token-bucket) разделяет условия «окно перегрузки позволяет» и «отправить прямо сейчас». Это предотвращает образование очередей на узком месте из-за пачечной отправки пакетов.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // потолок всплеска и начальное число токенов
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Интерфейс и ПОРЯДОК аргументов — сначала байты, затем момент времени. Метода `next_send` нет:

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // начинает полным, скорость 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

См. [`pacer_surface`](#references) и [`pacer_refill_progression`](#references).

## Диапазоны ACK (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` создаёт пустое множество номеров пакетов. Потребляющая операция `insert_pn(pn)` поддерживает диапазоны в порядке убывания и объединяет смежные записи. Вставка дубликата оставляет множество неизменным. Например, вставка 9, 5, 6, 4 и 5 формирует замкнутые интервалы `[9, 9]` и `[4, 6]`.

`contains(pn)` проверяет принадлежность. `is_valid()` проверяет порядок границ интервалов, порядок убывания интервалов и промежуток между соседями. `PnSpace.build_ack_frame(delay)` делает снимок полученных интервалов для передачи. Пустое множество возвращает `Maybe.None`. [RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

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
