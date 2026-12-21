---
sidebar_position: 6
title: "Відновлення QUIC (RFC 9002)"
description: "Виявлення втрат, оцінювання RTT, відкладення PTO та контролери перевантаження NewReno / CUBIC / BBR."
locale: "uk"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/uk/docs/stdlib/net/quic/recovery"
---

# Відновлення QUIC — RFC 9002 {#quic-recovery-rfc-9002}

Модуль `core.net.quic.recovery` реалізує дисципліну виявлення втрат і керування
перевантаженням у QUIC. Він поділяється на три напрями:

- **Виявлення втрат** — визначення, які надіслані пакети втрачено.
- **Оцінювання RTT** — згладжений RTT, дисперсія та мінімальний RTT.
- **Керування перевантаженням** — бюджет доступних байтів і пейсинг.

Структура модуля відповідає специфікації:

| Файл | Специфікація | Роль |
|------|--------------|------|
| `recovery/pn_space.vr` | §2-§3 | Стан `PnSpace` для простору номерів пакетів, облік надісланих пакетів і ACK |
| `recovery/rtt.vr` | §5.3 | Експоненційно зважений оцінювач RTT |
| `recovery/loss_detection.vr` | §6 | Таймер PTO і виявлення втрачених пакетів |
| `recovery/cc/mod.vr` | §7 | Протокол `CongestionCtrl` і константи вікна |
| `recovery/cc/new_reno.vr` | §7 | Обов'язковий алгоритм RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Необов'язковий контролер |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Необов'язковий контролер |

## Простір номерів пакетів {#packet-number-space}

Кожен простір номерів пакетів (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) веде незалежний облік номерів пакетів і підтверджень
ACK у `PnSpace` (`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` виділяє строго зростаючі номери пакетів і
перевіряє `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Теорема V4
([`v4_pn_monotonic_theorem`](#references)) верифікує, що інкремент `next_pn`
зберігає строгу монотонність у межах простору.

Після завершення етапу рукостискання (Initial → Handshake, Handshake →
Application) метод `LossDetection.on_keys_discarded(kind)` викликає
`PnSpace.discard()` — встановлює `discarded = true`, очищує `sent_packets`,
скидає `ack_ranges` в `AckRanges.empty()` і очищує стан таймера простору — тоді
як скінченний автомат з'єднання відкидає відповідні ключі захисту пакетів.

## Оцінювач RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Початковий стан (`RttEstimator.new()`): `smoothed_us = 333_000` (333 мс) та
`rttvar_us = 166_500` (166,5 мс). Перший виклик `on_rtt_sample(latest_us,
ack_delay_us)` встановлює `smoothed_us = latest_us`, `rttvar_us = latest_us >>
1` і `min_rtt_us = latest_us`. Наступні вибірки оновлюють `min_rtt_us` і
застосовують стандартне експоненційно зважене ковзне середнє (EWMA):

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Гетери `smoothed()`, `rttvar()`, `min_rtt()` і `latest()` перетворюють поля в
мікросекундах на `Duration`; `has_first_sample()` повідомляє, чи вже було
зафіксовано хоча б одну вибірку. Див. [`rtt_ewma_progression`](#references).

## Виявлення втрат (§6) {#loss-detection-6}

Непідтверджений пакет із `packet_number <= largest_acked` позначається як
втрачений за двома сигналами:

1. **Поріг за кількістю пакетів:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Часовий поріг:** час із моменту `packet.time_sent` становить не менше
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)`, де `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8`, а `K_GRANULARITY_US = 1_000` (1 мс).

Таймер PTO (Probe Timeout) спрацьовує, коли за очікуване вікно RTT не надійшов
жоден ACK:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Після спрацювання таймера `on_timer` збільшує `pto_count` (з обмеженням
`MAX_PTO_BACKOFF = 8`), сповіщає контролер перевантаження через `cc.on_pto(now)`,
перезапускає таймер і повертає `Maybe.Some(kind)` для простору, у якому слід
надіслати пробні пакети (наприклад, кадр `PING`). Будь-який ACK, що вперше
підтверджує ack-eliciting пакет, скидає `pto_count = 0`.

API (зовнішні викликачі будують списки діапазонів ACK через
`AckRanges.empty().insert_pn(...)` і передають `ranges.as_list()` до
`on_ack_received`; поля `SentPacketInfo` приватні в
`core.net.quic.recovery.pn_space`, а `on_packet_sent` викликається з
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

Див. [`loss_detection_surface`](#references) та
[`loss_detection_pto`](#references).

## Протокол керування перевантаженням {#congestion-control-protocol}

Усі три реалізації задовольняють протокол `CongestionCtrl` у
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

`core.net.quic.connection_sm` типово створює екземпляр `NewReno`.
`NewReno.new()`, `Cubic.new()` і `Bbr.new()` реалізують `CongestionCtrl` і
можуть передаватися безпосередньо як `&mut dyn CongestionCtrl` у `LossDetection`
та `AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Константи в `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Стани: у фазі **повільного старту (slow start)** вікно зростає на
`cwnd += acked_bytes` за кожен ACK, доки `cwnd < ssthresh`. Втрата пакета
зменшує `cwnd` удвічі з нижньою межею `MIN_WINDOW_BYTES`, встановлює
`ssthresh = cwnd` і переводить контролер у **відновлення (recovery)** (ігноруючи
повторні скорочення при втратах, доки зовнішній цикл відновлення не викличе
`exit_recovery_if_appropriate(acked_time_sent)`). Після виходу з відновлення у
фазі **уникнення перевантаження (congestion avoidance)** вікно зростає на
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` за кожен ACK. `on_pto` не
змінює `cwnd`; стійке перевантаження проходить через `on_packets_lost`.

`NewReno.window_min_ok()` перевіряє `cwnd >= MIN_WINDOW_BYTES`. Теорема V5
([`v5_newreno_window_theorem`](#references)) підтверджує, що `cwnd >=
MIN_WINDOW_BYTES` зберігається під час створення та ділення вікна навпіл.
Трасувальні KAT ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) перевіряють сценарії Додатка A
RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) реалізує кубічну функцію зростання з
`CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` і коефіцієнтом швидкої збіжності
`CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max`, де
`K = cbrt(W_max * (1 - β) / C)`. Див. [`cubic_surface`](#references),
[`cubic_typecheck`](#references) та [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) реалізує скінченний автомат
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt`, керований віконними
оцінками швидкості доставки (`BandwidthFilter`) та мінімального RTT
(`RttFilter`), а також обліком втрат по епохах RTT
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`), що обмежує `inflight_hi`. Див.
[`bbr_state_machine`](#references), [`bbr_surface`](#references) і
[`bbr_typecheck`](#references).

`Bbr.phase()` повертає власний знімок `BbrPhase`; `estimated_bandwidth()` і
`estimated_min_rtt()` відкривають поточні значення фільтрів. У фазі `ProbeBw`
8-кроковий цикл підсилення проходить шість позицій `Cruise(0..=5)`, одну позицію
`Up` та одну позицію `Down`. Коли зондування пропускної здатності переходить у
`ProbeRtt`, контролер утримує цю фазу щонайменше 200 мілісекунд
(`PROBE_RTT_DURATION`). Підтвердження, отримане в цей момент або пізніше,
повертає його до `ProbeBw(ProbeBwPhase.Cruise(0))`.

Окремий тип `PmtuTracker` у `core.net.quic.path_mtu` реалізує RFC 8899 DPLPMTUD
(`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Він зберігає
запропонований розмір дейтаграми при двох втратах проб і переходить до
`PmtuState.ErrorDown` на третій втраті; підтвердження проби до цього порога
підвищує підтверджений `plpmtu()`. `PmtuTracker` є автономним скінченним
автоматом і ще не підключений безпосередньо до циклу відправлення з'єднання.

## Пейсер (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (повторно експортується з `core.net.quic`) надає
обмежувач швидкості на основі кошика токенів, що відокремлює «cwnd дозволяє» від
«надіслати просто зараз», аби запобігти сплесковому формуванню черг у вузькому
місці.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Методи (зверніть увагу на порядок аргументів — спочатку байти, потім `Instant`;
`check` не витрачає токени, а `on_packet_sent` списує їх):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Див. [`pacer_surface`](#references) та [`pacer_refill_progression`](#references).

## Діапазони ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` надає `AckRanges`. `AckRanges.empty()` створює
порожню множину номерів пакетів. Поглинальна операція `insert_pn(pn)` утримує
діапазони в порядку спадання та об'єднує суміжні записи. Вставлення дубліката не
змінює множину. Наприклад, вставлення 9, 5, 6, 4 і 5 утворює замкнені інтервали
`[9, 9]` і `[4, 6]`.

`contains(pn)` перевіряє належність, `largest()` повертає `Maybe<UInt64>`, а
`is_valid()` перевіряє порядок меж, строго спадний порядок інтервалів і розрив
щонайменше 2 між сусідами. `PnSpace.build_ack_frame(delay)` бере знімок
отриманих інтервалів для передавання; порожня множина дає `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Посилання {#references}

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
