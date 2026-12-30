---
sidebar_position: 6
title: "QUIC kurtarma (RFC 9002)"
description: "Kayıp algılama, RTT kestirimi, PTO geri çekilmesi, NewReno, CUBIC ve BBR tıkanıklık denetleyicileri, belirteç kovası hız düzenleme (pacing), ACK aralıkları ve DPLPMTUD."
status: partial
status_detail: "Kayıp algılama, PN alanı izleme, RTT kestirimi, ACK aralıkları, NewReno/CUBIC/BBR tıkanıklık denetleyicileri, hız düzenleme (pacing) ve PmtuTracker core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} genelinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/tr/docs/stdlib/net/quic/recovery"
---

# QUIC kurtarma — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery`; `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` ve `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD) ile tamamlanan QUIC kayıp algılama, RTT kestirimi, PTO zamanlama ve takılabilir tıkanıklık kontrolünü uygular.

| Alt modül | Belirtim | Rol |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Uzay başına `PnSpace` gönderilen/ACK takibi ve monotonik PN ayırma |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Üstel ağırlıklı `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` eşikleri ve PTO zamanlayıcısı |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` protokolü ve pencere sabitleri |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` referans denetleyicisi |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` tıkanıklık denetleyicisi |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` tıkanıklık denetleyicisi |
| `core.net.quic.pacer` | RFC 9002 §7.7 | Belirteç kovası `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | Bağımsız `PmtuTracker` DPLPMTUD durum makinesi |

## Hızlı başlangıç {#quick-start}

RFC 9002 `RttEstimator` tahmincisine RTT örnekleri besleyin ve düzleştirilmiş ile en düşük RTT değerlerini inceleyin:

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

## Paket numarası uzayları (`pn_space`) {#packet-number-spaces-pnspace}

Her şifreleme uzayı (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) gönderilen paketleri, alınan ACK aralıklarını, ECN sayaçlarını ve monotonik paket numaralarını bağımsız olarak izler:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Tüm alanlar özeldir ve `PnSpace` yöntemleri aracılığıyla erişilir.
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

`PnSpace.next_packet_number()` kesinlikle artan paket numaraları ayırır (`pn_monotonic_ok()`, `next_pn > largest_acked_sent` koşulunu doğrular). Initial veya Handshake anahtarları emekliye ayrıldığında `LossDetection.on_keys_discarded(kind)` işlevi `PnSpace.discard()` çağırarak `sent_packets` listesini temizler, `ack_ranges` aralıklarını sıfırlar ve o uzayın kurtarma zamanlayıcılarını bırakır.

## RTT kestiricisi (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()`, `smoothed_us = 333_000` (333 ms) ve `rttvar_us = 166_500` (166.5 ms) ile ilklendirir. İlk `on_rtt_sample(latest_us, ack_delay_us)` çağrısı `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` ve `min_rtt_us = latest_us` ayarlar. Sonraki örnekler `min_rtt_us` değerini günceller ve RFC 9002 §5.3 EWMA uygular:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

`smoothed()`, `rttvar()`, `min_rtt()` ve `latest()` erişicileri `Duration` döndürür; `has_first_sample()` herhangi bir örneğin kaydedilip kaydedilmediğini bildirir.

## Kayıp algılama ve PTO (§6) {#loss-detection-and-pto-6}

`packet_number <= largest_acked` olan onaylanmamış bir paket, iki eşikten biri sağlandığında kayıp ilan edilir:

1. **Paket eşiği:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Zaman eşiği:** `time_sent` anından beri geçen süre en az `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` kadardır (`K_GRANULARITY_US = 1_000` µs).

Yoklama Zaman Aşımı (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Zamanlayıcı dolduğunda `on_timer`, `pto_count` sayacını (`MAX_PTO_BACKOFF = 8` ile sınırlı) artırır, `cc.on_pto(now)` çağırır, zamanlayıcıyı yeniden kurar ve yoklama paketleri yaymak için `Maybe.Some(space)` döndürür. ACK tetikleyen bir paketin yeni onaylanması `pto_count` değerini `0`'a sıfırlar.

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
        // Belirtilen paket numarası uzayında yoklama paketleri yayınlayın.
    }
}
```

## Tıkanıklık kontrolü (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` ve `Bbr.new()` türlerinin tümü `CongestionCtrl` uygular; bunları `LossDetection` yöntemlerine `&mut dyn CongestionCtrl` olarak ve `AssemblyBudget.from_caps` işlevine paylaşılan bir `&dyn CongestionCtrl` olarak geçirin.

### `NewReno` (§7) {#newreno-7}

`core.net.quic.recovery.cc` içindeki sabitler: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) ve kayıp yarılanma faktörü `1/2`. Yavaş başlangıç `cwnd < ssthresh` iken `acked_bytes` ekler; kayıp `cwnd` değerini `MIN_WINDOW_BYTES` tabanına kadar yarıya indirir, `ssthresh = cwnd` ayarlar ve `exit_recovery_if_appropriate(acked_time_sent)` çıkana kadar kurtarmaya girer; tıkanıklık kaçınma `cwnd` değerini `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` kadar büyütür. `NewReno.window_min_ok()` RFC 9002 §7.2 taban değişmezini denetler.

### `Cubic` (RFC 9438) ve `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`**, `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` ve `CUBIC_FAST_CONV_FACTOR = 0.85` ile RFC 9438 kübik büyümeyi uygular.
- **`Bbr`**, pencereli `BandwidthFilter`, `RttFilter` ve %2 RTT-dönemi kayıp muhasebesi kullanarak `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8 adımlı döngü: altı `Cruise(0..=5)`, bir `Up`, bir `Down`) ve `ProbeRtt` (en az `PROBE_RTT_DURATION = 200` ms tutulur) aşamalarını uygular. Durumu `phase()`, `estimated_bandwidth()` ve `estimated_min_rtt()` üzerinden sorgulayın.

## Hız düzenleme (`core.net.quic.pacer`) ve DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer`, tıkanıklık penceresi uygunluğunu patlamalı paket iletiminden ayırır:

```verum
// Tüm alanlar özeldir ve `Pacer` yöntemleri aracılığıyla erişilir.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- `Pacer.new(capacity_bytes)` veya `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`) ile oluşturun, `set_rate(rate_bps)` (`0` = sınırsız) ile hızı yapılandırın, `check(bytes_requested, now)` ile tüketmeden hazırlığı sınayın ve `on_packet_sent(bytes_sent, now)` ile gönderilen baytları düşün.
- `PmtuTracker` (`core.net.quic.path_mtu`), RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`) uygular. İki kayıp yoklama boyunca önerilen bir boyutu korur, üçüncü ardışık kayıpta `PmtuState.ErrorDown` durumuna geçer ve `on_probe_acked` başarılı olduğunda `plpmtu()` değerini yükseltir. `PmtuTracker` şu anda henüz doğrudan bağlantı gönderme pompasına bağlanmamış bağımsız bir durum makinesidir.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges`, alınan paket numaralarını boşluk ≥ 2 olacak şekilde kesinlikle azalan, birleştirilmiş kapalı aralıklarda izler. `AckRanges.empty().insert_pn(pn)` bitişik numaraları ekler ve birleştirir (yinelenenler eşgüçlüdür); `contains(pn)`, `largest() -> Maybe<UInt64>` ve `is_valid() -> Bool` kümeyi inceler; `PnSpace.build_ack_frame(delay)` ise tel çerçevesini oluşturur (boşken `Maybe.None` döndürür).

## Ayrıca bakınız {#see-also}

- [`core.net.quic` genel bakış](/tr/docs/stdlib/net/quic/) — modül haritası ve uyumluluk durumu.
- [QUIC çerçeveleri](/tr/docs/stdlib/net/quic/frames) — `ACK` çerçevesi tel yerleşimi ve ack-tetikleyici yüklemler.
- [QUIC paketleri](/tr/docs/stdlib/net/quic/packets) — paket numarası kırpma ve kurtarma.
