---
sidebar_position: 6
title: "Pemulihan QUIC (RFC 9002)"
description: "Deteksi kehilangan paket, estimasi RTT, back-off PTO, serta pengontrol kemacetan NewReno / CUBIC / BBR."
locale: "id"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/id/docs/stdlib/net/quic/recovery"
---

# Pemulihan QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` mengimplementasikan disiplin deteksi kehilangan paket dan kontrol kemacetan QUIC. Modul ini dibagi menjadi tiga bagian:

- **Deteksi kehilangan paket** — menentukan paket terkirim mana yang hilang.
- **Estimasi RTT** — RTT yang dihaluskan (smoothed RTT) + varians + RTT minimum.
- **Kontrol kemacetan** — anggaran byte yang tersedia dan pacing.

Struktur modul mencerminkan spesifikasinya:

| Berkas | Spesifikasi | Peran |
|--------|-------------|-------|
| `recovery/pn_space.vr` | §2-§3 | Status `PnSpace` per ruang, pelacakan terkirim/ACK |
| `recovery/rtt.vr` | §5.3 | Estimator RTT berbobot eksponensial |
| `recovery/loss_detection.vr` | §6 | Pewaktu PTO + deteksi paket hilang |
| `recovery/cc/mod.vr` | §7 | Protokol `CongestionCtrl` + konstanta jendela |
| `recovery/cc/new_reno.vr` | §7 | Algoritme wajib RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Pengontrol opsional |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Pengontrol opsional |

## Ruang nomor paket {#packet-number-space}

Setiap ruang PN (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) menjalankan pelacakan nomor paket dan ACK secara independen di dalam `PnSpace` (`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` mengalokasikan nomor paket yang meningkat secara ketat dan memeriksa `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Teorema V4 ([`v4_pn_monotonic_theorem`](#references)) memverifikasi bahwa penambahan `next_pn` mempertahankan sifat monotonik ketat per ruang.

Saat suatu tahap jabat tangan selesai (Initial → Handshake, Handshake → Application), `LossDetection.on_keys_discarded(kind)` memanggil `PnSpace.discard()` — mengatur `discarded = true`, mengosongkan `sent_packets`, mereset `ack_ranges` menjadi `AckRanges.empty()`, dan membersihkan status pewaktu ruang tersebut — sementara mesin status koneksi membuang kunci perlindungan paket yang bersesuaian.

## Estimator RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Status awal (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) dan `rttvar_us = 166_500` (166,5 ms). Pemanggilan pertama `on_rtt_sample(latest_us, ack_delay_us)` menetapkan `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1`, dan `min_rtt_us = latest_us`. Sampel-sampel berikutnya memperbarui `min_rtt_us` dan menerapkan EWMA standar:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Getter `smoothed()`, `rttvar()`, `min_rtt()`, dan `latest()` mengonversi field mikrodetik menjadi `Duration`; `has_first_sample()` melaporkan apakah suatu sampel telah dicatat. Lihat [`rtt_ewma_progression`](#references).

## Deteksi kehilangan (§6) {#loss-detection-6}

Dua sinyal menandai paket yang belum diakui dengan `packet_number <= largest_acked` sebagai hilang:

1. **Ambang paket:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Ambang waktu:** waktu yang telah berlalu sejak `packet.time_sent` setidaknya sebesar `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) / K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` dengan `K_TIME_THRESHOLD_NUM = 9`, `K_TIME_THRESHOLD_DEN = 8`, dan `K_GRANULARITY_US = 1_000` (1 ms).

PTO (Probe Timeout) terpicu ketika tidak ada ACK yang tiba dalam jendela RTT yang diharapkan:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Saat pewaktu kedaluwarsa, `on_timer` menaikkan `pto_count` (dibatasi hingga `MAX_PTO_BACKOFF = 8`), memberi tahu pengontrol kemacetan melalui `cc.on_pto(now)`, menyetel ulang pewaktu, dan mengembalikan `Maybe.Some(kind)` untuk ruang yang harus memancarkan paket probe (seperti bingkai `PING`). ACK apa pun yang baru mengakui paket pemicu-ACK (ack-eliciting) akan mereset `pto_count = 0`.

API (pemanggil eksternal menyusun daftar rentang ACK melalui `AckRanges.empty().insert_pn(...)` dan meneruskan `ranges.as_list()` ke `on_ack_received`; field `SentPacketInfo` bersifat privat untuk `core.net.quic.recovery.pn_space`, dan `on_packet_sent` digerakkan oleh `core.net.quic` melalui `SentPacketInfo.from_sent_frames`):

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
    // kirim paket probe di `space`
}
```

Lihat [`loss_detection_surface`](#references) dan [`loss_detection_pto`](#references).

## Protokol kontrol kemacetan {#congestion-control-protocol}

Ketiga implementasi memenuhi protokol `CongestionCtrl` di `core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // anggaran byte yang tersedia
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // byte/detik; 0 = tak terbatas
};
```

`core.net.quic.connection_sm` menginstansiasi `NewReno` secara bawaan. `NewReno.new()`, `Cubic.new()`, dan `Bbr.new()` semuanya mengimplementasikan `CongestionCtrl` dan dapat diberikan langsung sebagai `&mut dyn CongestionCtrl` ke `LossDetection` serta `AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Konstanta di `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Status: **slow start** menumbuhkan `cwnd += acked_bytes` per ACK selama `cwnd < ssthresh`. Kehilangan paket membagi dua `cwnd` dengan batas bawah `MIN_WINDOW_BYTES`, menetapkan `ssthresh = cwnd`, dan memasuki **recovery** (mengabaikan pemotongan kehilangan berulang sampai loop pemulihan luar memanggil `exit_recovery_if_appropriate(acked_time_sent)`). Setelah keluar dari pemulihan, **congestion avoidance** menaikkan `cwnd` sebesar `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` per ACK. `on_pto` tidak mengubah `cwnd`; kemacetan persisten mengalir melalui `on_packets_lost`.

`NewReno.window_min_ok()` memeriksa `cwnd >= MIN_WINDOW_BYTES`. Teorema V5 ([`v5_newreno_window_theorem`](#references)) memverifikasi bahwa `cwnd >= MIN_WINDOW_BYTES` tetap berlaku di seluruh konstruksi dan pembagian dua. KAT pelacak ([`new_reno_state_machine`](#references), [`rfc9002_newreno_traces`](#references)) menguji skenario RFC 9002 Lampiran A.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) mengimplementasikan fungsi pertumbuhan kubik dengan `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7`, dan faktor konvergensi cepat `CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max` dengan `K = cbrt(W_max * (1 - β) / C)`. Lihat [`cubic_surface`](#references), [`cubic_typecheck`](#references), dan [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) mengimplementasikan mesin status `Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` yang digerakkan oleh estimasi laju pengiriman berjendela (`BandwidthFilter`) dan RTT minimum (`RttFilter`), ditambah penghitungan kehilangan epoch-RTT (`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) yang membatasi `inflight_hi`. Lihat [`bbr_state_machine`](#references), [`bbr_surface`](#references), dan [`bbr_typecheck`](#references).

`Bbr.phase()` mengembalikan cuplikan `BbrPhase` yang dimiliki; `estimated_bandwidth()` dan `estimated_min_rtt()` memaparkan nilai filter saat ini. Selama `ProbeBw`, siklus penguatan 8 langkah mengunjungi enam posisi `Cruise(0..=5)`, satu posisi `Up`, dan satu posisi `Down`. Ketika penyelidikan bandwidth memasuki `ProbeRtt`, pengontrol mempertahankan fase tersebut setidaknya selama 200 milidetik (`PROBE_RTT_DURATION`). Pengakuan (acknowledgement) pada atau setelah interval tersebut mengembalikannya ke `ProbeBw(ProbeBwPhase.Cruise(0))`.

`PmtuTracker` terpisah di `core.net.quic.path_mtu` mengimplementasikan DPLPMTUD RFC 8899 (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Pelacak ini mempertahankan ukuran datagram yang diusulkan selama dua kali kehilangan probe dan beralih ke `PmtuState.ErrorDown` pada kehilangan ketiga; mengakui probe sebelum batas tersebut menaikkan `plpmtu()` yang terkonfirmasi. `PmtuTracker` adalah mesin status mandiri dan belum terhubung langsung ke pompa pengiriman koneksi.

## Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (diekspor ulang oleh `core.net.quic`) menyediakan pembatas laju token-bucket yang memisahkan "cwnd mengizinkan" dari "kirim sekarang juga" untuk mencegah antrean akibat lonjakan pada bottleneck.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // batas atas lonjakan dan token awal
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Metode (perhatikan urutan argumen — byte terlebih dahulu, lalu `Instant`; `check` tidak mengonsumsi token, dan `on_packet_sent` menguranginya):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // mulai penuh, laju 0 (tak terbatas)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Lihat [`pacer_surface`](#references) dan [`pacer_refill_progression`](#references).

## Rentang ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` menyediakan `AckRanges`. `AckRanges.empty()` membuat himpunan nomor paket kosong. Operasi konsumtif `insert_pn(pn)` menjaga rentang dalam urutan menurun dan menggabungkan entri yang bersebelahan. Penyisipan duplikat mempertahankan himpunan tersebut. Sebagai contoh, penyisipan 9, 5, 6, 4, dan 5 menghasilkan interval tertutup `[9, 9]` dan `[4, 6]`.

`contains(pn)` menguji keanggotaan, `largest()` mengembalikan `Maybe<UInt64>`, dan `is_valid()` memeriksa urutan titik ujung, urutan interval menurun secara ketat, serta celah minimal 2 di antara tetangga. `PnSpace.build_ack_frame(delay)` mengambil cuplikan interval yang diterima untuk transmisi; himpunan kosong menghasilkan `Maybe.None`. [RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Referensi {#references}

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
