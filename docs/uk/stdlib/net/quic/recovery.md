---
sidebar_position: 6
title: "Відновлення QUIC (RFC 9002)"
description: "Виявлення втрат, оцінювання RTT, затримка PTO, контролери перевантаження NewReno, CUBIC і BBR, пейсинг на основі маркерного відра, діапазони ACK та DPLPMTUD."
status: partial
status_detail: "Виявлення втрат, відстеження просторів номерів пакетів (PN), оцінювання RTT, діапазони ACK, контролери перевантаження NewReno/CUBIC/BBR, пейсинг і PmtuTracker мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/uk/docs/stdlib/net/quic/recovery"
---

# Відновлення QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` реалізує виявлення втрат QUIC, оцінювання RTT, планування PTO та підключуване керування перевантаженням, доповнені модулями `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` і `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Підмодуль | Специфікація | Роль |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Окремий для простору `PnSpace`: відстеження надісланого/ACK і монотонне виділення PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Експоненційно зважений `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Пороги `LossDetection` і таймер PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Протокол `CongestionCtrl` і константи вікна |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Еталонний контролер `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Контролер перевантаження `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Контролер перевантаження `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` із маркерним відром |
| `core.net.quic.path_mtu` | RFC 8899 | Автономний скінченний автомат `PmtuTracker` DPLPMTUD |

## Швидкий старт {#quick-start}

Передайте вибірки RTT до `RttEstimator` згідно з RFC 9002 та перевірте згладжений і мінімальний RTT:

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

## Простори номерів пакетів (`pn_space`) {#packet-number-spaces-pnspace}

Кожен простір шифрування (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) незалежно відстежує надіслані пакети, отримані діапазони ACK, лічильники ECN і монотонні номери пакетів:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Усі поля приватні й доступні через методи `PnSpace`.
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

`PnSpace.next_packet_number()` виділяє суворо зростаючі номери пакетів (`pn_monotonic_ok()` перевіряє `next_pn > largest_acked_sent`). Коли ключі Initial або Handshake вилучаються, `LossDetection.on_keys_discarded(kind)` викликає `PnSpace.discard()`, очищуючи `sent_packets`, скидаючи `ack_ranges` і відкидаючи таймери відновлення цього простору.

## Оцінювач RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` ініціалізує `smoothed_us = 333_000` (333 мс) і `rttvar_us = 166_500` (166.5 мс). Перший виклик `on_rtt_sample(latest_us, ack_delay_us)` задає `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` і `min_rtt_us = latest_us`. Наступні вибірки оновлюють `min_rtt_us` та застосовують EWMA з RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Отримувачі `smoothed()`, `rttvar()`, `min_rtt()` і `latest()` повертають `Duration`; `has_first_sample()` повідомляє, чи було зафіксовано бодай одну вибірку.

## Виявлення втрат і PTO (§6) {#loss-detection-and-pto-6}

Непідтверджений пакет із `packet_number <= largest_acked` оголошується втраченим, коли виконується хоча б один із двох порогів:

1. **Поріг за пакетами:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Поріг за часом:** час, що минув від `time_sent`, становить щонайменше `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` мкс).

Таймаут зондування (Probe Timeout, PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Після завершення таймера `on_timer` збільшує `pto_count` (обмежений зверху `MAX_PTO_BACKOFF = 8`), викликає `cc.on_pto(now)`, перевзводить таймер і повертає `Maybe.Some(space)` для надсилання зондувальних пакетів. Нове підтвердження пакета, що вимагає ACK, скидає `pto_count` у `0`.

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
        // Надіслати зондувальні пакети у вказаному просторі номерів пакетів.
    }
}
```

## Керування перевантаженням (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` і `Bbr.new()` реалізують `CongestionCtrl`; передавайте їх як `&mut dyn CongestionCtrl` у методи `LossDetection` та як спільне `&dyn CongestionCtrl` у `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Константи в `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) і коефіцієнт зменшення при втраті вдвічі `1/2`. Повільний старт додає `acked_bytes`, доки `cwnd < ssthresh`; втрата зменшує `cwnd` удвічі до нижньої межі `MIN_WINDOW_BYTES`, встановлює `ssthresh = cwnd` і переходить у відновлення, доки `exit_recovery_if_appropriate(acked_time_sent)` не виведе з нього; уникнення перевантаження збільшує `cwnd` на `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` перевіряє інваріант нижньої межі за RFC 9002 §7.2.

### `Cubic` (RFC 9438) і `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** реалізує кубічне зростання за RFC 9438 із `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` і `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** реалізує фази `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8-кроковий цикл: шість `Cruise(0..=5)`, один `Up`, один `Down`) і `ProbeRtt` (утримується щонайменше `PROBE_RTT_DURATION = 200` мс) із використанням віконного `BandwidthFilter`, `RttFilter` та обліку 2% втрат за епоху RTT. Запитуйте стан через `phase()`, `estimated_bandwidth()` та `estimated_min_rtt()`.

## Пейсинг (`core.net.quic.pacer`) і DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` відокремлює допустимість за вікном перевантаження від пачкової передачі пакетів:

```verum
// Усі поля приватні й доступні через методи `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Конструюйте через `Pacer.new(capacity_bytes)` або `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), налаштовуйте швидкість через `set_rate(rate_bps)` (`0` = без обмеження), перевіряйте готовність без споживання через `check(bytes_requested, now)` та списуйте надіслані байти через `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) реалізує RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Він утримує запропонований розмір протягом двох втрачених зондів, переходить у `PmtuState.ErrorDown` після третьої послідовної втрати й підвищує `plpmtu()`, коли `on_probe_acked` успішне. `PmtuTracker` наразі є автономним скінченним автоматом, іще не підключеним безпосередньо до циклу надсилання з’єднання.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` відстежує отримані номери пакетів у суворо спадних, злитих замкнутих інтервалах із проміжком ≥ 2. `AckRanges.empty().insert_pn(pn)` вставляє та зливає суміжні номери (дублікати ідемпотентні); `contains(pn)`, `largest() -> Maybe<UInt64>` та `is_valid() -> Bool` інспектують множину, а `PnSpace.build_ack_frame(delay)` будує мережевий кадр (повертаючи `Maybe.None`, коли множина порожня).

## Див. також {#see-also}

- [Огляд `core.net.quic`](/uk/docs/stdlib/net/quic/) — мапа модулів і статус відповідності.
- [Кадри QUIC](/uk/docs/stdlib/net/quic/frames) — мережевий формат кадру `ACK` і предикати вимоги ACK.
- [Пакети QUIC](/uk/docs/stdlib/net/quic/packets) — усічення номерів пакетів і відновлення.
