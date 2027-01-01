---
sidebar_position: 9
title: "zk — bukti tanpa pengetahuan Halo2 + STARK"
description: "Halo2 + KZG10 (bergaya Plonk di atas BLS12-381) dan STARK + FRI (aman pascakuantum, penyiapan transparan). Dua sistem bukti tanpa pengetahuan yang saling melengkapi dengan desain circuit-DSL yang sama."
status: partial
status_detail: "Ring 5 (domain). Mesin Halo2 + KZG10 dan STARK + FRI murni-Verum; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} dan core-tests/security/zk/stark/{air, prover} lulus di bawah interpreter, sementara core-tests/security/zk/stark/verifier tetap belum terverifikasi dan kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/id/docs/stdlib/security/zk"
---

# `core.security.zk` — sistem bukti tanpa pengetahuan {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — Mesin bukti Halo2 + KZG10 dan STARK + FRI murni-Verum**

Modul ini menyertakan mesin **Halo2 + KZG10** dan **STARK + FRI** dalam Verum murni
(`core/security/zk/halo2/engine.vr` dan `core/security/zk/stark/engine.vr`)
tanpa shim C/C++ maupun intrinsik runtime yang tidak terdaftar. Keduanya menyediakan
pembangun sirkuit/AIR, evaluator iteratif, pembuktian (proving), dan verifikasi. Tabel
berikut merangkum karakteristik sistem bukti yang mendasarinya.

| Sistem | Penyiapan | Aman pascakuantum | Ukuran bukti | Waktu verifikator | Paling cocok untuk |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS universal (satu seremoni, sirkuit apa pun) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | bukti rollup, agregasi rekursif, bukti berumur pendek |
| **STARK + FRI** | transparan (hanya pilihan medan + hash) | ✓ (hanya ketahanan tumbukan) | ~50–200 KB | ~5–15 ms | atestasi berumur panjang, deployment pascakuantum |

Kedua sistem berbagi **pola desain circuit-DSL**: pengguna
membangun deskripsi imutabel dari relasi yang akan dibuktikan
(`Circuit` untuk Halo2, `Air` untuk STARK), lalu memanggil pembukti (prover)
dengan masukan saksi (witness). Artefak di sisi verifikator (`VerifyingKey` /
`AirVk`) dialamatkan berdasarkan kontennya.

---

## Kapan memilih yang mana {#choosing-a-proof-system}

### Pilih Halo2 jika {#choose-halo2-if}

* Anda membutuhkan **bukti berukuran sangat kecil** di jaringan (1–2 KB dibanding 50–200 KB).
* Anda membutuhkan **komposisi bukti rekursif** — membuktikan N bukti dalam
  satu bukti luar yang ringkas, seperti yang digunakan oleh agregator rollup.
* Model kepercayaan Anda menerima seremoni SRS universal satu kali.
* Anda membutuhkan kecepatan verifikator maksimal untuk volume bukti yang tinggi.

### Pilih STARK jika {#choose-stark-if}

* Anda membutuhkan **keamanan pascakuantum** secara langsung. STARK hanya
  bergantung pada ketahanan tumbukan (collision-resistance) dari fungsi hash yang mendasarinya; asumsi kisi (lattice) dan
  pasangan kurva (pairing) tidak berlaku.
* Anda membutuhkan **penyiapan transparan** — tanpa seremoni, tanpa limbah beracun (toxic waste).
* Anda mengoptimalkan throughput pembukti pada GPU komoditas.
* Verifikator Anda mampu menyerap 50–200 KB per bukti.

Kedua sistem ini tidak saling meniadakan — deployment hibrida
menggunakan Halo2 untuk jalur rollup panas (hot path) dan STARK untuk
atestasi arsip berumur panjang.

---

## Tata letak sirkuit Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` mengekspor `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey`, dan `precompute`.
Konfigurasi menetapkan indeks berurutan secara independen untuk kolom advice,
instance, fixed, dan selector. `build(k)` mengonsumsi konfigurasi tersebut dan
mengembalikan kolom, selector, gerbang (gate), serta lookup sesuai urutan deklarasinya.
Jumlah baris adalah `2^k` dan harus muat dalam tipe `Int` bertanda.

### Mulai cepat {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Setiap gerbang membutuhkan setidaknya satu kendala (constraint). Sebuah lookup membutuhkan
selector yang telah dialokasikan dan satu kolom tabel tetap untuk setiap ekspresi masukan.
`set_membership_constraint` menambahkan lookup satu kolom dan menolak tabel dengan jenis yang salah.
`gate_count()`, `lookup_count()`, `selector_count()`, dan `column_count()` memeriksa
tata letak yang tersimpan.

`UniversalSrs.capacity_exponent()` memberikan eksponen dimensi yang didukungnya. `precompute`
memvalidasi eksponen tersebut terhadap sirkuit sebelum menurunkan kunci pembuktian dan
kunci verifikasi. Mesin Halo2 dalam Verum murni (`core/security/zk/halo2/engine.vr`)
mengimplementasikan NTT/INTT radix-2 Cooley-Tukey dan coset LDE pada `F_r` BLS12-381,
seremoni SRS KZG10 universal (`setup`, `setup_with_entropy`, `verify`,
`serialize`, `load`) di atas `G1`/`G2` BLS12-381, perata dan evaluator `GateConstraint`
iteratif (tanpa rekursi), gerbang kustom, kebulean selector,
argumen permutasi copy-constraint Plonk, argumen lookup Halo2, pemotongan kuosien (quotient chunking),
serta pembukaan KZG10 multi-titik terbatch dan verifikasi batch.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP dengan uji derajat rendah FRI. Aman pascakuantum
di bawah asumsi ketahanan tumbukan fungsi hash. Penyiapan
transparan. Digunakan oleh StarkWare, RISC Zero, Plonky3, serta desain
zk-VM rekursif.

### Sub-modul {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (polinom atas sel jejak) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Mesin STARK + FRI Verum murni (medan, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Algebraic Intermediate Representation {#air-algebraic-intermediate-representation}

Dalam sebuah STARK, klaim pembukti adalah "terdapat suatu *jejak* (trace, yaitu
barisan N baris yang masing-masing terdiri atas K elemen medan) sedemikian rupa sehingga:

1. setiap baris kecuali baris terakhir memenuhi *kendala transisi* (transition constraint)
   terhadap penerusnya;
2. beberapa sel tertentu memenuhi *kendala batas* (boundary constraints)."

AIR adalah *bahasa* yang digunakan untuk mengekspresikan kedua jenis kendala tersebut:
polinom multivariat berderajat rendah atas kolom-kolom jejak.

### Pilihan medan {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — ramah SIMD, keluarga M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — ramah NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Permukaan API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` mengonsumsi pembangun (builder). Metode ini memeriksa jumlah baris berupa pangkat dua,
jumlah kolom positif, panjang byte yang dapat direpresentasikan, dan aritas masukan publik.
Setiap transisi dapat merujuk baris saat ini atau baris berikutnya. Kolom, baris batas, dan eksponen polinom
diperiksa sebelum AIR dikembalikan. `prove()` memeriksa jumlah masukan dan bentuk jejak
sebelum meminta pembuatan bukti. Baris akhir yang parsial
melaporkan panjang jejak aktual dalam byte dan jumlah byte yang diperlukan per baris.


### Parameter bukti {#proof-params}

`ProofParams.{fast, production}` adalah anggaran bawaan untuk kompromi antara soundness
dan ukuran:

* `fast()` — soundness 100-bit, pembukti cepat. Cocok untuk testnet,
  lingkungan pengembangan, dan bukti berisiko rendah.
* `production()` — soundness 128-bit, pembukti lebih lambat, bukti lebih besar.

Atau bangun literal rekaman secara langsung (`ProofParams { blowup_factor, num_queries, grinding_factor }`; ketiga field bersifat `public`).

### Pembuatan dan verifikasi bukti {#proof-generation-and-verification}

Mesin STARK Verum murni (`core/security/zk/stark/engine.vr`) mengimplementasikan
seluruh alur pembuktian dan verifikasi langsung dalam Verum tanpa pengikatan
pembukti eksternal:

- **Medan hingga**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), perluasan kuadratik Mersenne31 `F_{p^2}` (2-adisitas 32), dan modulus prima kustom sembarang melalui `BigUint`.
- **Aritmetika polinom & jejak**: NTT/INTT radix-2 Cooley-Tukey iteratif, perluasan derajat rendah coset, serta evaluasi `AirTerm` urutan prefiks iteratif dan pembatasan derajat (tanpa rekursi).
- **Komitmen & FRI**: Pohon Merkle BLAKE3 berpemisah domain RFC 6962, transkrip spons Fiat-Shamir, polinom komposisi DEEP-ALI, pelipatan FRI, grinding proof-of-work, serta verifikasi tunggal/batch.

## Modul terkait {#related-modules}

* [`core.security.ecc.bls12_381`](/id/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — backend pairing untuk Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/id/docs/stdlib/hash#blake3) —
  backend komitmen Merkle untuk STARK.

---

## Referensi {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
