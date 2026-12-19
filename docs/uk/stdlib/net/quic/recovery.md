---
sidebar_position: 6
title: "Відновлення QUIC (RFC 9002)"
description: "Виявлення втрат, оцінювання RTT, відкладення PTO та контролери перевантаження NewReno / CUBIC / BBR."
locale: "uk"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/uk/docs/stdlib/net/quic/recovery"
---

# Відновлення QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` реалізує дисципліну виявлення втрат і керування перевантаженням у QUIC. Вона поділяється на три напрями:

- **Виявлення втрат** — визначення того, які надіслані пакети втрачено.
- **Оцінювання RTT** — згладжений RTT + дисперсія + мінімальний RTT.
- **Керування перевантаженням** — бюджет доступних байтів і рівномірне дозування надсилання (pacing).

Структура модулів віддзеркалює специфікацію:

| Файл | Специфікація | Роль |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | Стан PN для кожного простору, доступний набір |
| `recovery/rtt.vr` | §5.3 | Експоненційно зважений оцінювач RTT |
| `recovery/loss_detection.vr` | §6 | Таймер PTO + виявлення втрачених пакетів |
| `recovery/cc/mod.vr` | §7 | Протокол `CongestionCtrl` |
| `recovery/cc/new_reno.vr` | §7 | Обов'язковий алгоритм RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Опціональний контролер |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Опціональний контролер |

## Простір номерів пакетів {#packet-number-space}

Кожен простір PN (Initial, Handshake, Application) підтримує незалежний стан виявлення втрат і керування перевантаженням:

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

Теорема V4 ([`v4_pn_monotonic_theorem`](#references)) доводить, що `next_pn > largest_acked` і що збільшення на одиницю є строгим у межах кожного простору.

Коли етап завершується (`Initial → Handshake` на `ServerHello`, `Handshake → Application` на `Finished` / `HANDSHAKE_DONE`), старіший простір *відкидається*: його ключі занулюються, відображення непідтверджених пакетів скидається, а подальші пакети з його PN мовчки ігноруються.

## Оцінювач RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

Початковий стан (`kInitialRtt`): `smoothed = 333 мс`, `rttvar = 166 мс`. Перша вибірка перезаписує обидва значення напряму. Наступні вибірки застосовують стандартне EWMA:

```
rttvar  = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

де `adjusted = max(min_rtt, latest - ack_delay)`. Див. [`rtt_ewma_progression`](#references).

## Виявлення втрат (§6) {#loss-detection-6}

Два сигнали позначають пакет як втрачений:

1. **Поріг пакетів:** підтверджено новіший пакет із `PN ≥ pkt.pn + kPacketThreshold` (типово `kPacketThreshold = 3`).
2. **Часовий поріг:** `now - pkt.time_sent > max(kTimeThreshold * max(smoothed_rtt, latest_rtt), kGranularity)`, де `kTimeThreshold = 9/8`.

PTO (Probe Timeout — тайм-аут зондування) спрацьовує, коли протягом очікуваного вікна RTT не надійшло жодного ACK:

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

При спрацюванні відправник надсилає один або два зондувальні пакети (принаймні один кадр `PING`, щоб викликати ACK), збільшує `pto_count` і перезапускає таймер. Після отримання будь-якого ACK `pto_count = 0`.

Програмний інтерфейс:

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // надіслати зондувальні пакети
}
```

Див. [`loss_detection_surface`](#references) та [`loss_detection_pto`](#references).

## Протокол керування перевантаженням {#congestion-control-protocol}

Усі три реалізації задовольняють спільний інтерфейс:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // доступний бюджет у байтах
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // байтів/сек
    fn bytes_in_flight(&self) -> UInt32;
};
```

Вибір здійснюється через `QuicConfig.with_new_reno()` / `with_cubic()` / `with_bbr()`; типовим є NewReno.

### NewReno (§7) {#newreno-7}

Константи:

```
MAX_DATAGRAM_SIZE   = 1200
kInitialWindow      = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow      = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

Стани: **повільний старт** збільшує `cwnd += acked_bytes` на кожному ACK до першої втрати або PTO, після чого переходить до **запобігання перевантаженню** зі зростанням `cwnd += acked_bytes * max_datagram_size / cwnd`. Втрата в будь-якому стані зменшує `cwnd` удвічі з нижньою межею `kMinimumWindow`.

Теорема V5 ([`v5_newreno_window_theorem`](#references)) доводить, що `cwnd ≥ kMinimumWindow` виконується на кожному переході стану. Трасувальні KAT-тести ([`new_reno_state_machine`](#references), [`rfc9002_newreno_traces`](#references)) побайтово відтворюють сценарії з RFC 9002, додаток A.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

Функція кубічного зростання з `β = 0.7`. `W_cubic(t) = C*(t-K)^3 + W_max`, де `K = cbrt(W_max * (1-β) / C)` і `C = 0.4`. Див. [`cubic_surface`](#references), [`cubic_typecheck`](#references), [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

Скінченний автомат Probe-BW / Probe-RTT / Startup, керований вимірюваннями швидкості доставлення. Див. [`bbr_state_machine`](#references), [`bbr_surface`](#references), [`bbr_typecheck`](#references).

`Bbr.phase()` повертає знімок у власності. Під час `ProbeBw` цикл коефіцієнтів підсилення проходить шість крейсерських позицій (cruise), одну позицію вгору (up) та одну вниз (down). Коли зондування смуги пропускання входить у `ProbeRtt`, контролер утримує цю фазу щонайменше 200 мілісекунд. Підтвердження (ACK) у цей момент або після цього інтервалу повертає його до першої крейсерської позиції.

Окремий `PmtuTracker` зберігає запропонований розмір датаграми впродовж двох втрат. Третя втрата завершує пошук. Підтвердження активного зонда до досягнення цієї межі підвищує підтверджений MTU маршруту.

## Формувач темпу (§7.7) {#pacer-7-7}

Обмежувач швидкості з маркерним кошиком відокремлює «cwnd дозволяє» від «надсилати негайно». Запобігає чергам у вузькому місці через сплески пакетів.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // максимальний розмір сплеску та початкові токени
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Інтерфейс та ПОРЯДОК аргументів — спочатку байти, потім момент часу. Функції `next_send` немає:

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // починає заповненим, швидкість 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

Див. [`pacer_surface`](#references) та [`pacer_refill_progression`](#references).

## Діапазони ACK (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` створює порожній набір номерів пакетів. Поглинальна операція `insert_pn(pn)` підтримує діапазони в спадному порядку та об'єднує суміжні записи. Вставка дубліката зберігає набір незмінним. Наприклад, послідовне додавання 9, 5, 6, 4 і 5 утворює замкнені інтервали `[9, 9]` та `[4, 6]`.

`contains(pn)` перевіряє належність. `is_valid()` перевіряє впорядкованість кінців інтервалів, спадний порядок інтервалів і проміжок між сусідами. `PnSpace.build_ack_frame(delay)` робить знімок отриманих інтервалів для передавання. Порожній набір повертає `Maybe.None`. [RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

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
