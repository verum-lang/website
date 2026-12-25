---
sidebar_position: 6
title: "QUIC kurtarma (RFC 9002)"
description: "Kayıp algılama, RTT kestirimi, PTO geri çekilmesi ve NewReno / CUBIC / BBR tıkanıklık denetleyicileri."
locale: "tr"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/tr/docs/stdlib/net/quic/recovery"
---

# QUIC kurtarma — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery`, QUIC’in kayıp algılama ve tıkanıklık kontrolü
disiplinini uygular. Üç sorumluluk alanına ayrılır:

- **Kayıp algılama** — gönderilen hangi paketlerin kaybolduğuna karar verme.
- **RTT kestirimi** — düzeltilmiş RTT + varyans + minimum RTT.
- **Tıkanıklık kontrolü** — kullanılabilir bayt bütçesi ve hız düzenleme (pacing).

Modül yapısı belirtimi yansıtır:

| Dosya | Belirtim | Rol |
|-------|----------|-----|
| `recovery/pn_space.vr` | §2-§3 | Uzay başına `PnSpace` durumu, gönderilen/ACK takibi |
| `recovery/rtt.vr` | §5.3 | Üstel ağırlıklı RTT kestiricisi |
| `recovery/loss_detection.vr` | §6 | PTO zamanlayıcısı + kayıp paket algılama |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` protokolü + pencere sabitleri |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 zorunlu algoritması |
| `recovery/cc/cubic.vr` | RFC 9438 | İsteğe bağlı denetleyici |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | İsteğe bağlı denetleyici |

## Paket numarası uzayı {#packet-number-space}

Her PN uzayı (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`), `PnSpace` (`core.net.quic.recovery.pn_space`)
içinde bağımsız paket numarası ve ACK takibi yürütür:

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

`PnSpace.next_packet_number()`, kesin artan paket numaraları ayırır ve
`pn_monotonic_ok()` (`next_pn > largest_acked_sent`) koşulunu denetler. V4
teoremi ([`v4_pn_monotonic_theorem`](#references)), `next_pn` değerini
artırmanın her uzay için kesin monotonluğu koruduğunu doğrular.

Bir el sıkışma aşaması tamamlandığında (Initial → Handshake, Handshake →
Application), bağlantı durum makinesi ilgili paket koruma anahtarlarını
düşürürken `LossDetection.on_keys_discarded(kind)` işlevi `PnSpace.discard()`
çağrısını yapar; bu da `discarded = true` ayarlar, `sent_packets` listesini
temizler, `ack_ranges` değerini `AckRanges.empty()` olarak sıfırlar ve uzayın
zamanlayıcı durumunu temizler.

## RTT kestiricisi (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Başlangıç durumu (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) ve
`rttvar_us = 166_500` (166,5 ms). İlk `on_rtt_sample(latest_us, ack_delay_us)`
çağrısı `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` ve
`min_rtt_us = latest_us` atamasını yapar. Sonraki örnekler `min_rtt_us` değerini
günceller ve standart EWMA’yı uygular:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

`smoothed()`, `rttvar()`, `min_rtt()` ve `latest()` alıcı yöntemleri
mikrosaniye alanlarını `Duration` türüne dönüştürür; `has_first_sample()` ise
bir örneğin kaydedilip kaydedilmediğini bildirir. Bkz.
[`rtt_ewma_progression`](#references).

## Kayıp algılama (§6) {#loss-detection-6}

`packet_number <= largest_acked` koşulunu sağlayan ve henüz onaylanmamış bir
paketi kayıp olarak işaretleyen iki sinyal vardır:

1. **Paket eşiği:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Zaman eşiği:** `packet.time_sent` anından itibaren geçen süre en az
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` değerindedir; burada
   `K_TIME_THRESHOLD_NUM = 9`, `K_TIME_THRESHOLD_DEN = 8` ve
   `K_GRANULARITY_US = 1_000` (1 ms) şeklindedir.

PTO (Probe Timeout — Yoklama Zaman Aşımı), beklenen RTT penceresi içinde hiçbir
ACK ulaşmadığında tetiklenir:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Zamanlayıcı süresi dolduğunda `on_timer`, `pto_count` değerini artırır
(`MAX_PTO_BACKOFF = 8` ile sınırlıdır), `cc.on_pto(now)` aracılığıyla
tıkanıklık denetleyicisini bilgilendirir, zamanlayıcıyı yeniden kurar ve yoklama
paketleri (örneğin bir `PING` çerçevesi) göndermesi gereken uzay için
`Maybe.Some(kind)` döndürür. ACK tetikleyici bir paketi yeni onaylayan herhangi
bir ACK, `pto_count = 0` sıfırlamasını yapar.

API (dış çağırıcılar `AckRanges.empty().insert_pn(...)` aracılığıyla ACK aralık
listeleri oluşturur ve `ranges.as_list()` değerini `on_ack_received` işlevine
iletir; `SentPacketInfo` alanları `core.net.quic.recovery.pn_space` modülüne
özeldir ve `on_packet_sent`, `core.net.quic` tarafından
`SentPacketInfo.from_sent_frames` aracılığıyla sürülür):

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
    // `space` uzayında yoklama paket(ler)i gönder
}
```

Bkz. [`loss_detection_surface`](#references) ve
[`loss_detection_pto`](#references).

## Tıkanıklık kontrolü protokolü {#congestion-control-protocol}

Üç uygulamanın tümü `core.net.quic.recovery.cc` içindeki `CongestionCtrl`
protokolünü karşılar:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // kullanılabilir bayt bütçesi
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bayt/sn; 0 = sınırsız
};
```

`core.net.quic.connection_sm` varsayılan olarak `NewReno` örneği oluşturur.
`NewReno.new()`, `Cubic.new()` ve `Bbr.new()` işlevlerinin tümü
`CongestionCtrl` protokolünü uygular ve doğrudan `&mut dyn CongestionCtrl`
olarak `LossDetection` ile `AssemblyBudget.from_caps` yapılarına sağlanabilir.

### NewReno (§7) {#newreno-7}

`core.net.quic.recovery.cc` içindeki sabitler:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Durumlar: **yavaş başlangıç** (`slow start`), `cwnd < ssthresh` iken her ACK
başına `cwnd += acked_bytes` şeklinde büyür. Paket kaybı, tabanı
`MIN_WINDOW_BYTES` olmak üzere `cwnd` değerini yarıya indirir, `ssthresh = cwnd`
olarak ayarlar ve **kurtarma** (`recovery`) durumuna girer (dış kurtarma
döngüsü `exit_recovery_if_appropriate(acked_time_sent)` çağrısı yapana kadar
yinelenen kayıp kesintilerini yoksayar). Kurtarmadan çıkıldığında **tıkanıklıktan
kaçınma** (`congestion avoidance`), her ACK başına `cwnd` değerini
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` kadar artırır. `on_pto`, `cwnd`
değerini değiştirmez; kalıcı tıkanıklık `on_packets_lost` üzerinden işlenir.

`NewReno.window_min_ok()`, `cwnd >= MIN_WINDOW_BYTES` koşulunu denetler. V5
teoremi ([`v5_newreno_window_theorem`](#references)), oluşturma ve yarıya
indirme boyunca `cwnd >= MIN_WINDOW_BYTES` koşulunun korunduğunu doğrular. İz
KAT’ları ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) RFC 9002 Ek A senaryolarını sınar.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`), `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7`
ve hızlı yakınsama çarpanı `CUBIC_FAST_CONV_FACTOR = 0.85` ile kübik büyüme
işlevini uygular: `K = cbrt(W_max * (1 - β) / C)` olmak üzere
`W_cubic(t) = C*(t-K)^3 + W_max`. Bkz. [`cubic_surface`](#references),
[`cubic_typecheck`](#references) ve [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`), pencereli teslimat hızı
(`BandwidthFilter`) ve min-RTT (`RttFilter`) kestirimlerinin yanı sıra
`inflight_hi` değerini sınırlayan RTT dönemi kayıp muhasebesi
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = %2`) ile sürülen bir `Startup` / `Drain` /
`ProbeBw(ProbeBwPhase)` / `ProbeRtt` durum makinesi uygular. Bkz.
[`bbr_state_machine`](#references), [`bbr_surface`](#references) ve
[`bbr_typecheck`](#references).

`Bbr.phase()`, sahip olunan bir `BbrPhase` anlık görüntüsü döndürür;
`estimated_bandwidth()` ve `estimated_min_rtt()` geçerli filtre değerlerini
dışa açar. `ProbeBw` sırasında 8 adımlı kazanç döngüsü altı `Cruise(0..=5)`
konumu, bir `Up` konumu ve bir `Down` konumu ziyaret eder. Bant genişliği
yoklaması `ProbeRtt` aşamasına girdiğinde denetleyici bu aşamayı en az 200
milisaniye (`PROBE_RTT_DURATION`) korur. Bu aralıkta veya sonrasında gelen bir
onay, denetleyiciyi `ProbeBw(ProbeBwPhase.Cruise(0))` aşamasına döndürür.

`core.net.quic.path_mtu` içindeki ayrı bir `PmtuTracker` yapısı, RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`)
mekanizmasını uygular. İki yoklama kaybı boyunca önerilen datagram boyutunu
korur ve üçüncü kayıpta `PmtuState.ErrorDown` durumuna geçer; bu sınırdan önce
yoklamanın onaylanması onaylanmış `plpmtu()` değerini yükseltir. `PmtuTracker`
bağımsız bir durum makinesidir ve henüz doğrudan bağlantı gönderim pompasına
bağlanmamıştır.

## Hız düzenleyici (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (`core.net.quic` tarafından yeniden dışa aktarılır),
darboğazda ani patlama kaynaklı kuyruklamayı önlemek için "cwnd izin verir" ile
"hemen şimdi gönder" kararlarını birbirinden ayıran jeton kovası tabanlı bir
hız sınırlayıcısı sağlar.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // ani patlama tavanı ve başlangıç jetonları
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Yöntemler (argüman sırasına dikkat edin — önce bayt, sonra `Instant`; `check`
jeton tüketmez, `on_packet_sent` ise tüketir):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // dolu başlar, hız 0 (sınırsız)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Bkz. [`pacer_surface`](#references) ve
[`pacer_refill_progression`](#references).

## ACK aralıkları (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges`, `AckRanges` türünü sağlar. `AckRanges.empty()` boş
bir paket numarası kümesi oluşturur. Tüketici `insert_pn(pn)` işlemi aralıkları
azalan sırada tutar ve bitişik girdileri birleştirir. Yinelenen bir değer
eklemek kümeyi korur. Örneğin, 9, 5, 6, 4 ve 5 eklemek `[9, 9]` ve `[4, 6]`
kapalı aralıklarını üretir.

`contains(pn)` üyeliği sınar, `largest()` `Maybe<UInt64>` döndürür ve
`is_valid()` uç nokta sırasını, kesin azalan aralık sırasını ve komşular
arasında en az 2’lik boşluğu denetler. `PnSpace.build_ack_frame(delay)` alınan
aralıkların iletim için anlık görüntüsünü alır; boş bir küme `Maybe.None`
üretir.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Başvurular {#references}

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
