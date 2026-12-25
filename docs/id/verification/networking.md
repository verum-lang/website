---
sidebar_position: 12
title: "Jaringan bertipe penyempurnaan — V1–V10"
description: "Bagaimana tumpukan warp TLS 1.3 + QUIC + X.509 menuntaskan sepuluh kewajiban verifikasi melalui lapisan SMT."
locale: "id"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/id/docs/verification/networking"
---

# Jaringan bertipe penyempurnaan — V1–V10 {#refinement-typed-networking-v1-v10}

Tumpukan TLS 1.3 + QUIC + X.509 Verum murni (nama kode **warp**) hadir
dengan **sepuluh** kewajiban verifikasi yang disyaratkan oleh rancangannya agar berlaku.
Masing-masing bertipe penyempurnaan di situs pemanggilan, sehingga lapisan SMT menuntaskannya
pada waktu kompilasi — semuanya bukan asersi waktu jalan, bukan pula pengujian unit.

Kesepuluh kewajiban tersebut berasal dari kontrak kebenaran protokol yang harus
dijaga tumpukan terhadap jaringan di sekitarnya: keterbentukan baik mesin status jabat tangan
TLS 1.3, monotonisitas nomor paket QUIC,
batas jendela kendali kemacetan yang tidak merosot, pencatatan anti-amplifikasi,
monotonisitas ketat urutan AEAD, batas parameter transpor,
dan validasi rantai X.509. Matriks di bawah menamai masing-masing kewajiban
dan menautkan buktinya.

Halaman ini memetakan setiap kewajiban ke berkas teoremanya, tipe yang
membawa kontrak, dan taktik bukti yang digunakan penyelesai.

## Matriks penuntasan {#discharge-matrix}

| Teorema | Subjek | Berkas | Waktu bukti |
|:------:|---------|------|:----------:|
| V1 | Keterbedaan label `derive_secret` TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | Monotonisitas generasi KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Pelestarian invarian `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | `next_pn > largest_acked` per ruang PN | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Jumlah CID aktif ≤ batas | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Amplifikasi jalur ≤ 3× byte yang diterima | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | Monotonik ketat `seq` AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Batas parameter transpor | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | Validasi rantai X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Cara sebuah teorema dituntaskan {#how-a-theorem-is-discharged}

Ambil **V3** — invarian rentang ACK — sebagai pola kanonik.

Tipe `AckRanges` membawa invariannya dalam sebuah penyempurnaan:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // menurun ketat, celah ≥ 2
```

:::note{title="Sintaks `forall` terkuantifikasi vs penuntasan berpasangan"}

Kuantor universal menggunakan sintaks `forall i in 0..n. p` tanpa awalan di dalam
`requires`, `ensures`, klausa `where` tipe, dan blok `@verify(...)` (tidak pernah
`@forall`). Meskipun bentuk terkuantifikasi diurai dan diperiksa tipenya secara langsung,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` menyatakan langkah invarian
berpasangan `(i, i + 1)` secara eksplisit atas rentang berdekatan yang konkret sehingga
pemverifikasi formal menuntaskan kewajiban secara andal tanpa batas waktu habis
instansiasi kuantor.

:::

`AckRanges.insert(pn)` membawa prakondisi pasca:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` mendeklarasikan kewajiban tersebut:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` adalah predikat `forall` yang sama dengan yang dibawa oleh tipe tersebut.
Pemverifikasi mengambil AST dari `insert` (yang berada di
`core/net/quic/ack_ranges.vr`), menyandikannya melalui `verum_smt::backend`,
dan memancarkan kondisi verifikasi
atas `(ranges, pn)`. Kompilator merutekan melalui strategi
`refinement_reflection` dari
[`verification/smt-routing`](/id/docs/verification/smt-routing) dan
mengembalikan `unsat` (negasi dari prakondisi pasca tidak dapat dipenuhi),
yang merupakan bukti keabsahannya.

## V7 secara rinci — anti-amplifikasi {#v7-in-detail-anti-amplification}

`Path` melacak `bytes_sent` dan `bytes_received` serta membatasi pengiriman
keluar:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 menyatakan: selama jalur belum tervalidasi, tidak ada `can_send` yang dapat mengembalikan
`Ok(_)` jika itu akan mendorong `bytes_sent` melampaui batas atas 3×.
Penyelesai menuntaskan ini dengan membuktikan implikasi: `requested ≤
3*bytes_received - bytes_sent` (satu-satunya cabang yang mengembalikan Ok).

Pendamping waktu jalan: `path_anti_amp.vr` menguji properti yang sama
melalui puluhan urutan penyisipan sebagai pertahanan berlapis yang dapat dibaca langsung
oleh manusia.

## V10 — Rantai X.509 {#v10-x-509-chain}

Yang paling struktural di antara kesepuluhnya. `VerifiedChain` membawa:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Tiga sub-kondisi: tidak kosong, setiap sisi berdekatan memiliki tanda tangan yang sah,
jangkar berada dalam penyimpanan tepercaya. `chain.validate(chain, &trust)` adalah
fungsi konstruktif yang tipe kembaliannya adalah `VerifiedChain` yang disempurnakan
— sehingga memanggilnya dan membukanya adalah artefak bukti itu sendiri.

## Dependensi {#dependencies}

Setiap pemanggilan verifikasi dirutekan melalui lapisan SMT atas QF_AUFLIA modulo
penyandian AST-bertipe dari bahasa ini. Latar belakang:

- [Alur verifikasi](/id/docs/architecture/verification-pipeline)
- [Perutean SMT](/id/docs/verification/smt-routing) — kapan menggunakan SMT vs
  refleksi penyempurnaan vs interpreter abstrak cadangan.
- [Contoh penyangkal](/id/docs/verification/counterexamples) — cara
  membaca kegagalan `unsat` ketika salah satu teorema ini gagal
  dituntaskan setelah perubahan kode.

## Mereproduksi secara lokal {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Jika salah satu dari kesepuluhnya berubah menjadi `verify-fail` setelah perubahan pada
modul dasarnya, perubahan tersebut ditolak pada waktu kompilasi — disiplin yang sama
seperti galat tipe. Gerbang CI menjalankan setiap kewajiban terhadap
korpus jaringan `warp` pada setiap komit.

## Lihat juga {#see-also}

- [Referensi QUIC](/id/docs/stdlib/net/quic/) — struktur modul yang diterapkan
  setiap teorema.
- [Referensi TLS 1.3](/id/docs/stdlib/net/tls/) — sisi jabat tangan.
