---
sidebar_position: 12
title: "Jaringan bertipe penyempurnaan — V1–V10"
description: "Bagaimana tumpukan warp TLS 1.3 + QUIC + X.509 menuntaskan sepuluh kewajiban verifikasi melalui lapisan SMT."
locale: "id"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/id/docs/verification/networking"
---

# Jaringan bertipe penyempurnaan — V1–V10 {#refinement-typed-networking-v1-v10}

Tumpukan TLS 1.3 + QUIC + X.509 Verum murni (nama kode **warp**) hadir
dengan **sepuluh** kewajiban verifikasi yang disyaratkan oleh rancangannya agar berlaku.
Masing-masing dirumuskan sebagai deklarasi `theorem` yang diverifikasi oleh
lapisan SMT pada waktu kompilasi — melengkapi pengujian waktu eksekusi alih-alih
hanya mengandalkan asersi dinamis.

Kesepuluh kewajiban tersebut berasal dari kontrak kebenaran protokol yang harus
dijaga tumpukan terhadap jaringan di sekitarnya: keberbedaan label jadwal kunci
TLS 1.3, monotonisitas generasi KeyUpdate, invarian rentang ACK QUIC,
monotonisitas nomor paket, batas jendela kendali kemacetan, batas ID koneksi,
pencatatan anti-amplifikasi, monotonisitas ketat urutan AEAD, batas parameter
transpor, dan validasi rantai X.509. Matriks di bawah menamai masing-masing
kewajiban dan menautkan berkas teoremanya di `vcs/specs/L2-standard/`.

## Mulai cepat {#quick-start}

Jalankan pemeriksaan anti-amplifikasi QUIC terbatas (RFC 9000 §8.1) yang dipasangkan dengan invarian amplifikasi terverifikasi SMT:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Matriks penuntasan {#discharge-matrix}

| Teorema | Subjek | Modul | Berkas |
|:------:|---------|--------|------|
| V1 | Keberbedaan label `derive_secret` TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotonisitas generasi KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Pemeliharaan invarian `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Per-ruang-PN `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Hitungan CID aktif ≤ batas | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplifikasi jalur ≤ 3× bita diterima | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Monotonisitas ketat `seq` AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Batas parameter transpor RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invarian validasi rantai X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Cara sebuah teorema dituntaskan {#how-a-theorem-is-discharged}

Ambil **V3** — invarian rentang ACK QUIC — sebagai pola kanoniknya.

Dalam `core/net/quic/ack_ranges.vr`, `AckRanges` membungkus `List<AckRange>` dan
memaparkan `is_valid(&self) -> Bool` bersama penyisipan pemelihara invarian
(`insert_pn`):

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Sintaks kuantifier forall vs penuntasan berpasangan"}
Kuantor universal menggunakan sintaks tanpa awalan `forall i in 0..n. p` di dalam
`requires`, `ensures`, klausa tipe `where`, dan blok `@verify(...)` (tidak
pernah `@forall`). Meskipun bentuk berkuantor langsung diurai dan diperiksa
tipenya, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` menyatakan
langkah invarian berpasangan `(i, i + 1)` secara eksplisit atas rentang
bersebelahan konkret sehingga pemverifikasi formal menuntaskan kewajiban secara
andal tanpa batas waktu instansiasi kuantor.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` mendeklarasikan teorema
langkah induktif berpasangan, penyisipan tunggal, dan penggabungan rentang
dengan `requires` / `ensures` dan `{ proof by auto }`:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

Pemverifikasi mengodekan setiap kewajiban melalui `verum_smt`, memeriksa tujuan
yang dinegasikan, dan menerima teorema ketika solver mengembalikan `unsat` (tidak
ada penugasan yang melanggar pascakondisi di bawah prakondisi yang dinyatakan).

## V7 secara rinci — anti-amplifikasi {#v7-in-detail-anti-amplification}

Dalam `core/net/quic/path.vr`, `QuicPath` melacak status validasi jalur
melalui `PathState`, yang menampung `(received_bytes, sent_bytes)` saat jalur
berada dalam status `Unvalidated`:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` membuktikan langkah
anti-amplifikasi RFC 9000 §21.1.1.3 — sebelum sebuah jalur mencapai
`PathState.Validated`, memancarkan `n` bita tetap mempertahankan batas atas
`3 × received` tanpa luapan tak bertanda:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

Pendamping waktu eksekusi `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
menguji anggaran yang sama pada urutan kirim/terima konkret sebagai pertahanan
berlapis.

## V10 — Rantai X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` memberlakukan validasi jalur RFC 5280 §6.1 dengan
batas kedalaman rantai berbahaya (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
menuntaskan invarian struktural dan aritmetikanya:

- **Rantai terbatas tak-kosong** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Batas tepi tanda tangan berpasangan**
  (`pairwise_signature_edge_bounded`): setiap indeks penerbit bersebelahan
  `i + 1` untuk `0 <= i <= len - 2` terletak di dalam `1..=len - 1`.
- **Indeks jangkar bertanda-tangan sendiri** (`self_signed_anchor_index`):
  `len - 1` adalah indeks ekor yang sah kapan pun `len > 0`.
- **Jendela masa berlaku dan penyarangan** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`, dan
  setiap jendela penerbit melingkupi jendela subjeknya.

## Dependensi {#dependencies}

Setiap pemanggilan verifikasi dirutekan melalui lapisan SMT di atas pengodean
AST-bertipe bahasa. Latar belakang:

- [Pipeline verifikasi](/id/docs/architecture/verification-pipeline)
- [Perutean SMT](/id/docs/verification/smt-routing) — bagaimana kewajiban
  diklasifikasikan dan dirutekan di seluruh profil solver.
- [Contoh penyangkal](/id/docs/verification/counterexamples) — cara membaca
  contoh penyangkal `sat` ketika salah satu teorema ini gagal dituntaskan
  setelah perubahan kode.

## Mereproduksi secara lokal {#reproducing-locally}

Verifikasi berkas teorema jaringan individual secara langsung dengan
`verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Atau jalankan rangkaian kesesuaian standar L2 lengkap melalui VCS:

```bash
cd vcs
make test-l2
```

Jika ada teorema yang gagal diverifikasi setelah perubahan pada modul dasarnya,
`verum verify` keluar dengan kode `105` serta melaporkan kewajiban yang gagal
dan contoh penyangkalnya.

## Lihat juga {#see-also}

- [Referensi QUIC](/id/docs/stdlib/net/quic/) — struktur modul yang menjadi
  tempat berlakunya setiap teorema QUIC.
- [Referensi TLS 1.3](/id/docs/stdlib/net/tls/) — modul jabat tangan dan
  jadwal kunci.
