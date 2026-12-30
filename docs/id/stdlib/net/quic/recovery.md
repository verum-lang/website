---
sidebar_position: 6
title: "Pemulihan QUIC (RFC 9002)"
description: "Deteksi kehilangan paket, estimasi RTT, back-off PTO, pengontrol kemacetan NewReno, CUBIC, BBR, pacing token-bucket, rentang ACK, dan DPLPMTUD."
status: partial
status_detail: "Deteksi kehilangan paket, pelacakan ruang PN, estimasi RTT, rentang ACK, pengontrol kemacetan NewReno/CUBIC/BBR, pacing, dan PmtuTracker memiliki cakupan kesesuaian interpreter parsial di seluruh core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/id/docs/stdlib/net/quic/recovery"
---

# Pemulihan QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` mengimplementasikan deteksi kehilangan paket QUIC, estimasi RTT, penjadwalan PTO, dan kendali kemacetan yang dapat dipasang-lepas, dilengkapi oleh `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges`, dan `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Submodul | Spesifikasi | Peran |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Pelacakan terkirim/ACK `PnSpace` per ruang dan alokasi PN monotonik |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | `RttEstimator` berbobot eksponensial |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Ambang `LossDetection` dan pewaktu PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protokol `CongestionCtrl` dan konstanta jendela |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Pengontrol referensi `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Pengontrol kemacetan `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Pengontrol kemacetan `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` token-bucket |
| `core.net.quic.path_mtu` | RFC 8899 | Mesin status DPLPMTUD `PmtuTracker` mandiri |

## Mulai cepat {#quick-start}

Masukkan sampel RTT ke `RttEstimator` RFC 9002 dan periksa RTT terhalus (*smoothed*) serta minimum:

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

## Ruang nomor paket (`pn_space`) {#packet-number-spaces-pnspace}

Setiap ruang enkripsi (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) melacak paket terkirim, rentang ACK yang diterima, penghitung ECN, dan nomor paket monotonik secara independen:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Semua bidang bersifat privat dan diakses melalui metode `PnSpace`.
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

`PnSpace.next_packet_number()` mengalokasikan nomor paket yang naik secara ketat (`pn_monotonic_ok()` memverifikasi `next_pn > largest_acked_sent`). Ketika kunci Initial atau Handshake dipensiunkan, `LossDetection.on_keys_discarded(kind)` memanggil `PnSpace.discard()`, membersihkan `sent_packets`, menyetel ulang `ack_ranges`, dan menjatuhkan pewaktu pemulihan ruang tersebut.

## Estimator RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` menginisialisasi `smoothed_us = 333_000` (333 ms) dan `rttvar_us = 166_500` (166,5 ms). `on_rtt_sample(latest_us, ack_delay_us)` pertama menyetel `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1`, dan `min_rtt_us = latest_us`. Sampel berikutnya memperbarui `min_rtt_us` dan menerapkan EWMA RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Pengakses `smoothed()`, `rttvar()`, `min_rtt()`, dan `latest()` mengembalikan `Duration`; `has_first_sample()` melaporkan apakah ada sampel yang telah dicatat.

## Deteksi kehilangan paket dan PTO (§6) {#loss-detection-and-pto-6}

Paket yang belum diakui dengan `packet_number <= largest_acked` dinyatakan hilang ketika salah satu ambang terpenuhi:

1. **Ambang paket**: `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Ambang waktu**: waktu yang berlalu sejak `time_sent` minimal `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Saat pewaktu kedaluwarsa, `on_timer` menaikkan `pto_count` (dibatasi pada `MAX_PTO_BACKOFF = 8`), memanggil `cc.on_pto(now)`, memasang ulang pewaktu, dan mengembalikan `Maybe.Some(space)` untuk memancarkan paket probe. Mengakui paket pemancing-ACK baru menyetel ulang `pto_count` ke `0`.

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
        // Pancarkan paket probe pada ruang nomor paket yang ditunjukkan.
    }
}
```

## Kendali kemacetan (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()`, dan `Bbr.new()` semuanya mengimplementasikan `CongestionCtrl`; teruskan sebagai `&mut dyn CongestionCtrl` ke metode `LossDetection` dan sebagai referensi bersama `&dyn CongestionCtrl` ke `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Konstanta di `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`), dan faktor pembagian dua saat kehilangan `1/2`. Slow start menambahkan `acked_bytes` selama `cwnd < ssthresh`; kehilangan membagi dua `cwnd` hingga batas bawah `MIN_WINDOW_BYTES`, menyetel `ssthresh = cwnd`, dan memasuki pemulihan hingga `exit_recovery_if_appropriate(acked_time_sent)` meninggalkannya; penghindaran kemacetan menumbuhkan `cwnd` sebesar `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` memeriksa invarian batas bawah RFC 9002 §7.2.

### `Cubic` (RFC 9438) dan `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** mengimplementasikan pertumbuhan kubik RFC 9438 dengan `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7`, dan `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** mengimplementasikan `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (siklus 8 langkah: enam `Cruise(0..=5)`, satu `Up`, satu `Down`), dan `ProbeRtt` (ditahan minimal `PROBE_RTT_DURATION = 200` ms) menggunakan `BandwidthFilter` berjendela, `RttFilter`, dan akuntansi kehilangan RTT-epoch 2%. Kueri status melalui `phase()`, `estimated_bandwidth()`, dan `estimated_min_rtt()`.

## Pacing (`core.net.quic.pacer`) dan DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` memisahkan kelayakan jendela kemacetan dari transmisi paket yang meledak-ledak (*bursty*):

```verum
// Semua bidang bersifat privat dan diakses melalui metode `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Konstruksi dengan `Pacer.new(capacity_bytes)` atau `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), konfigurasikan laju melalui `set_rate(rate_bps)` (`0` = tak terbatas), uji kesiapan tanpa mengonsumsi melalui `check(bytes_requested, now)`, dan debit bita terkirim melalui `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) mengimplementasikan DPLPMTUD RFC 8899 (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Tipe ini mempertahankan ukuran yang diusulkan melintasi dua probe yang hilang, bertransisi ke `PmtuState.ErrorDown` pada kehilangan ketiga berturut-turut, dan menaikkan `plpmtu()` saat `on_probe_acked` berhasil. `PmtuTracker` saat ini adalah mesin status mandiri yang belum dihubungkan langsung ke pompa kirim koneksi.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` melacak nomor paket yang diterima dalam interval tertutup yang digabungkan dan menurun secara ketat dengan celah ≥ 2. `AckRanges.empty().insert_pn(pn)` menyisipkan dan menggabungkan angka yang berdekatan (duplikat bersifat idempoten); `contains(pn)`, `largest() -> Maybe<UInt64>`, dan `is_valid() -> Bool` memeriksa himpunan tersebut, dan `PnSpace.build_ack_frame(delay)` membangun bingkai wire (mengembalikan `Maybe.None` bila kosong).

## Lihat juga {#see-also}

- [Ringkasan `core.net.quic`](/id/docs/stdlib/net/quic/) — peta modul dan status kesesuaian.
- [Bingkai QUIC](/id/docs/stdlib/net/quic/frames) — tata letak wire bingkai `ACK` dan predikat pemancing-ACK.
- [Paket QUIC](/id/docs/stdlib/net/quic/packets) — pemotongan nomor paket dan pemulihan.
