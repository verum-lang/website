---
sidebar_position: 7
title: Daftar Jembatan Diakrisis
description: "Permukaan batas tepercaya — admit eksplisit bernama yang menampilkan hasil teori tipe yang terblokir pracetak ke dalam kernel Verum."
locale: "id"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/id/docs/verification/diakrisis-bridge-roster"
---

# Daftar Jembatan Diakrisis {#diakrisis-bridge-roster}

Mekanisme **jembatan Diakrisis** membuat ketergantungan pracetak di dalam
kernel Verum menjadi **eksplisit di permukaan kernel** alih-alih diam-diam
di dalam badan bukti. Setiap admit jembatan (bridge admit) menamai hasil
Diakrisis tertentu (paragraf + nomor teorema) dan ditampilkan melalui jejak
audit [`BridgeAudit`](#bridgeaudit-api).

## Mulai cepat {#quick-start}

Modelkan rekaman daftar jembatan yang memasangkan setiap pengidentifikasi jembatan dengan putusan pelunasannya:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Mengapa Jembatan? {#why-bridges}

Ketika kernel pembuktian menemui kewajiban teori tipe di luar fragmennya
yang dapat diputuskan, pilihan biner antara **tolak** (bukti gagal) dan
**terima diam-diam** (asumsi implisit menuntaskan tujuan) tidaklah memadai
bagi asisten pembuktian yang dapat diaudit.

Admit jembatan bernama menyediakan opsi ketiga: kernel mencatat hasil
Diakrisis MANA yang sedang diterima, mengklasifikasikan rezim keterputusan
algoritmiknya, menghasilkan jejak audit terstruktur, dan menampilkan
ketergantungan tersebut kepada auditor hilir melalui `verum audit --bridge-admits`.

## Daftar {#roster}

Inventaris lengkap admit jembatan dalam
`verum_kernel::diakrisis_bridge::BridgeId` mematuhi trikotomi keterputusan
Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness`, dan
`ConditionalAxiom`):

| `BridgeId` | String audit | Rezim keterputusan | Hasil Diakrisis | Konsumen kernel |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Teorema 16.5 & 16.10 (konfluensi penulisan ulang modal pada `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Teorema 16.5 & 16.10 (perwakilan kanonik kuosien dibatasi pada `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Teorema 16.7 (ketakterputusan `~_gauge` umum) + Teorema 16.6 (pemeriksaan saksi `Σ₁`) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Teorema 14.3 (adjungsi rangkap tiga kohesif `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposisi 5.1 [C] / MSFS `(O-AC2)` / Aksioma A-3 (saksi-`τ` `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lema 131.L4 (refleksi Drake diperluas melampaui `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Konfluensi Penulisan Ulang Modal {#diakrisis-16-10-confluence-of-modal-rewrite}

**Pernyataan** (pracetak, diparafrasekan): sistem penulisan ulang atas
operator modal `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalitas kohesif)
bersifat konfluen dan dapat dikanonisasi pada fragmen konvergen `D_conv`
(Definisi 16.3a, Teorema 16.5 & 16.10). Dua reduksi berbeda dari suku
bermodal di dalam `D_conv` bertemu pada hasil reduksi lanjutan yang sama.

**Mengapa terblokir pracetak**: pembuktiannya bergantung pada interaksi
adjungsi rangkap tiga kohesif `(∫ ⊣ ♭ ⊣ ♯)` dengan nesesitasi
`Box`/`Diamond`, yang belum memiliki algoritma struktural hasil-reduksi-bersama
di dalam kernel. Pracetak Diakrisis memuat buktinya; kernel mencatat admit
jembatan eksplisit sementara algoritma strukturalnya masih berada di luar.

**Tempat pemanggilan**: `verum_kernel::round_trip::canonical_form` —
ketika anggaran iterasi (`CANONICALIZE_ITERATION_BUDGET = 64`) habis,
`admit_confluence_of_modal_rewrite` mencatat `BridgeId::ConfluenceOfModalRewrite`
(`diakrisis-16.10`).

**Jalur promosi**: mengganti badan `admit_confluence_of_modal_rewrite` dengan
komputasi struktural hasil-reduksi-bersama memindahkan lokasi pemanggilan
yang sebelumnya di-admit dari `audit = {diakrisis-16.10}` menjadi
`audit = {}`, memperkecil batas tepercaya secara monoton.

### Diakrisis 16.10 (`D_conv`) — Perwakilan Kanonik Kuosien {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Pernyataan**: pemilihan perwakilan kanonik yang dapat diputuskan untuk
`Quotient(base, equiv)` **yang dibatasi secara ketat pada fragmen konvergen
`D_conv`** (Definisi 16.3a, Teorema 16.5 & 16.10).

**Batas penting**: jembatan ini TIDAK BOLEH menyitir Teorema 16.7. Teorema
16.7 membuktikan sebaliknya — bahwa ekuivalensi `~_gauge` umum tidak dapat
diputuskan secara algoritmik bahkan untuk teori beraksioma hingga (melalui
Novikov–Boone / Adian–Rabin). Presentasi beraksioma hingga umum dan dapat
dienumerasi secara rekursif ditolak dengan
`QuotientSelectionError::UndecidableOutsideDConv` tanpa memutasi `BridgeAudit`.

**Prasyarat (`ConvergentFragmentCert`)**: `check_d_conv_membership` dan
`admit_quotient_canonical_representative` memverifikasi ketiga syarat
Definisi 16.3a sebelum mencatat `diakrisis-16.10-dconv`:

1. `presentation` adalah `EquationalPresentation::GroundCongruenceClosure`
   atau `EquationalPresentation::ConvergentTrs` bersertifikat (aturan
   terorientasi, sertifikat konfluensi tak kosong, dan ukuran terminasi
   berdasar baik) — tidak pernah `GeneralFinitelyAxiomatized` atau
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` adalah kerangka objek hingga yang tak kosong
   untuk `Syn_fin(α)`.
3. `gauge_orbit_bound` adalah batas atas hingga positif pada `|Orb_D(α)|`.

**Tempat pemanggilan**: `admit_quotient_canonical_representative` dan titik
masuk terpadu `select_quotient_representative` di bawah
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Saksi Ekuivalensi Tolok Umum {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Pernyataan**: di luar `D_conv`, ekuivalensi `~_gauge` umum tidak dapat
diputuskan secara algoritmik (Teorema 16.7) dan paling banter semi-dapat
diputuskan `Σ₁` melalui verifikasi sertifikat ekuivalensi hingga eksplisit
(Teorema 16.6).

**Validasi (`GaugeEquivalenceWitness`)**: pemanggil di luar `D_conv`
menyediakan `GaugeEquivalenceWitness` yang membawa titik ujung `(lhs, rhs)`,
`forward_morphism` / `inverse_morphism` tak kosong, dan saksi 2-sel dapat
dibalik `left_round_trip_cell` / `right_round_trip_cell` (menolak formasi
`CoreTerm::PathTy` yang belum terbukti serta titik ujung `Refl(_)` yang tidak
cocok melalui `QuotientSelectionError::InvalidGaugeWitness` tanpa memutasi
`BridgeAudit`).

**Tempat pemanggilan**: `admit_general_gauge_equivalence_with_witness` dan
`select_quotient_representative` di bawah
`QuotientSelectionGate::ExplicitGaugeWitness`, mencatat
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Unit/Kounit Adjungsi Kohesif {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Pernyataan**: naturalitas unit/kounit untuk rangkap tiga adjungsi kohesif
`(∫ ⊣ ♭ ⊣ ♯)`.

**Mengapa terblokir pracetak**: diperlukan untuk keruntuhan `Flat(Sharp(x))`
dan `Sharp(Flat(x))` pada sisi adjungsi yang sesuai. Diakrisis 14.3 memuat
buktinya.

**Tempat pemanggilan**: `admit_cohesive_adjunction_unit_counit` (belum
terhubung di `canonical_form`; dicadangkan untuk penulisan ulang
adjungsi kohesif).

### Diakrisis A-3 — Saksi-τ K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Pernyataan**: konstruksi saksi-`τ` `σ_α / π_α` untuk aturan naturalitas
`K-Eps-Mu` (Proposisi 5.1 [C] / MSFS `(O-AC2)` / Aksioma A-3). Secara
konkret: diberikan 2-fungtor `M` dan artikulasi `α`, konstruksikan
ekuivalensi natural `τ : ε ∘ M ≃ A ∘ ε`.

**Mengapa terblokir pracetak**: saksinya adalah morfisma `Code_S` yang
digabungkan dengan naturalitas `Perform_{ε_math}` melalui Aksioma A-3.
Pracetak tersebut memuat konstruksi lengkapnya; mekanisasi di dalam kernel
masih tertunda.

**Tempat pemanggilan**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
mencatat `EpsMuTauWitness` (`diakrisis-A-3`) untuk persegi naturalitas
kanonik non-identitas setelah gerbang struktural yang dapat diputuskan
menerimanya.

**Cakupan gerbang dapat diputuskan**: gerbang pemeliharaan kedalaman,
pemeliharaan variabel bebas, dan invariansi normalisasi-β bersifat dapat
diputuskan dan tidak memanggil jembatan — ketiganya mencakup fragmen inti
yang dapat diputuskan ditambah sub-kasus identitas `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Refleksi Drake Diperluas {#diakrisis-131-l4-extended-drake-reflection}

**Pernyataan**: refleksi Drake `κ_n → κ_n` pada tingkat tak tercapai
sembarang `n ≥ 3`, melampaui batas ketat `κ_2` Teorema 134.T.

**Mengapa terblokir pracetak**: Teorema 134.T menetapkan bahwa semesta `κ_2`
mencukupi untuk model tumpukan-`(∞,2)`; Lema 131.L4 memperluas penutupan
refleksi Drake ke tingkat menara-`κ` yang lebih tinggi melalui argumen
kenaikan multi-langkah yang tetap belum termekanisasi di dalam kernel.

**Tempat pemanggilan**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
meng-admit hal ini untuk setiap kenaikan yang melibatkan `KappaN(n)` dengan
`n ≥ 3` atau lompatan multi-langkah `κ_s → κ_t` dengan `t > s + 1`.

## API BridgeAudit {#bridgeaudit-api}

Jejak auditnya adalah `verum_kernel::diakrisis_bridge::BridgeAudit`.
Permukaannya:

`BridgeAudit` adalah pengumpul audit opak dengan operasi berikut:

| Operasi           | Efek |
|-------------------|------|
| `new()`           | Mengonstruksi audit kosong. |
| `record(bridge, context)` | Mencatat bahwa `bridge` diterima (admit) di `context`. Idempoten pada pasangan `(bridge, context)`. |
| `admits()`        | Mengembalikan entri `BridgeAdmit` yang tercatat sesuai urutan penyisipan. |
| `is_decidable()`  | Mengembalikan `true` jika dan hanya jika jejak audit kosong (tidak ada admit jembatan yang tercatat). |
| `bridges()`       | Mengembalikan pengenal `as_audit_str()` yang terurut dan terdeduplikasi yang tercatat dalam jejak audit ini. |

**Invarian idempotensi**: `record(bridge, ctx)` bersifat idempoten pada
pasangan `(bridge, context)`. Jembatan yang sama yang dipanggil dari titik
pemanggilan yang sama hanya dicatat sekali.

**Invarian keterputusan**: `audit.is_decidable() == audit.admits().is_empty()`.
Eksekusi yang selesai di dalam fragmen yang dapat diputuskan membiarkan
audit tetap kosong.

## Invarian Ketat-Lebih-Kuat {#strict-stronger-invariant}

Setiap pemeriksa yang diperluas dengan jembatan bersifat **lebih kuat secara
ketat** daripada fragmen inti yang dapat diputuskan:

> ∀ pasangan `p` yang diterima oleh pemeriksa inti yang dapat diputuskan, `p`
> juga diterima oleh pemeriksa yang diperluas dengan jembatan disertai audit
> kosong (`audit.is_decidable() == true`).

Pasangan yang memerlukan admit jembatan menghasilkan **jejak audit tak
kosong**. Batas tepercaya menyusut secara monoton seiring jembatan digantikan
oleh algoritma struktural di dalam kernel.

## Alur Kerja Auditor {#auditor-workflow}

Auditor eksternal menggunakan `verum audit --bridge-admits` (JSON versi
skema 1) untuk mengenumerasi setiap teorema dalam suatu korpus yang
bergantung pada admit jembatan. Eksekusi yang bersih melaporkan:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Jejak kaki yang tidak kosong:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Batas Ekspor Bukti Asing {#foreign-proof-export-boundary}

`verum export` saat ini **menolak** target bukti asing (`lean`, `coq`,
`agda`, `dedukti`, dan `metamath`) sebelum membuat atau memodifikasi
berkas keluaran (kode keluar `106`), karena penerjemahan proyek yang
mempertahankan pernyataan secara persis belum diaktifkan. Lihat
[Ekspor Bukti](proof-export.md) untuk persyaratan penerimaan serta target
yang saat ini diaktifkan (`typed-ir` dan `owl2-fs`).

Di dalam komponen perender `verum_codegen::proof_export` internal, admit
jembatan direpresentasikan sebagai asumsi eksplisit tingkat target
alih-alih derivasi tersembunyi:

| Perender target | Representasi admit jembatan |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (simbol tanpa badan) |
| Metamath | pernyataan aksioma `$a` pada label yang bersesuaian |

Hingga ekspor bukti asing memenuhi pelestarian pernyataan penuh dan
pemutaran ulang pemeriksa target, `verum audit --bridge-admits` adalah
jejak audit otoritatif untuk asumsi jembatan.

## Mempromosikan Jembatan menjadi Algoritma Struktural {#v3-promotion-roadmap}

Ketika jembatan Diakrisis menjadi dapat dimekanisasi, mempromosikannya
menjadi algoritma di dalam kernel merupakan perubahan yang terlokalisasi:

1. Ganti badan `admit_<bridge>` dengan algoritma struktural.
2. Perangkat `BridgeAudit` tidak berubah — setiap lokasi pemanggilan yang
   sebelumnya mencatat admit selesai tanpa memanggil `audit.record`.
3. Penelusur `verum audit --bridge-admits` melaporkan `0` untuk jembatan
   yang telah dituntaskan.
4. Jejak audit hilir maupun pengekspor bukti asing di masa mendatang tidak
   lagi membawa asumsi jembatan untuk aturan tersebut.

Batas tepercaya menyusut secara monoton.

## Laporan Audit {#audit-reports}

Audit admit jembatan memancarkan JSON yang dapat diurai mesin (`schema_version: 1`)
pada keluaran standar saat dipanggil dengan `--format json` (dapat dialihkan ke
berkas seperti `audit-reports/bridge-admits.json`). Contoh:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Konsumsi di CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Bandingkan terhadap garis dasar; gagalkan jika jumlah jembatan mana pun bertambah.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Lihat Juga {#see-also}

- [Kernel Tepercaya](trusted-kernel.md) — referensi aturan-K inti
- [Kejujuran Bukti](proof-honesty.md) — audit badan teorema di seluruh korpus
- [Ekspor Bukti](proof-export.md) — target ekspor yang diaktifkan, penolakan target bukti asing, dan batas sertifikat
- [Aksioma Kerangka Kerja](framework-axioms.md) — atribusi `@framework(name, "citation")`
