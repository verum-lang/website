---
sidebar_position: 13
title: "Protokol audit — menjalankan gerbang"
description: "Cara menjalankan, menafsirkan, dan mengarsipkan gerbang audit arsitektural. Agregator bundel, semantik per gerbang, dan permukaan putusan ganda."
slug: "/id/docs/architecture-types/audit-protocol"
locale: "id"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Protokol audit — menjalankan gerbang {#audit-protocol-running-the-gates}

Mekanisme waktu kompilasi ATS-V memancarkan diagnostik; **protokol audit**
adalah alur kerja waktu jalan yang mengubah diagnostik tersebut menjadi laporan
arsip yang layak untuk persetujuan resmi (*sign-off*). Protokol ini berpusat pada
satu permukaan CLI (`verum audit ...`) dengan sekumpulan kecil gerbang yang menyusun
**agregator bundel** tingkat atas.

Halaman ini mendokumentasikan:

1. Katalog gerbang audit dan hal yang diverifikasi oleh masing-masing gerbang.
2. Agregator bundel dan cakupan buktinya.
3. Cara membaca keluaran JSON, mengarsipkannya, dan mengintegrasikannya ke CI.
4. Permukaan putusan ganda (ringkasan untuk pengembang + perincian untuk auditor).

## 0. Terminasi melalui Purpose yang dideklarasikan {#purpose-termination}

Audit yang naif tidak memiliki kriteria terminasi bawaan: setiap inspeksi dapat
menyingkap penyempurnaan baru, dan protokol melenceng menjadi pemolesan tanpa akhir.
Sesuai [CVE — terminasi audit melalui Purpose yang dideklarasikan](./cve/overview.md#purpose-disclosure),
audit ditutup relatif terhadap **tujuan yang dideklarasikan** (*declared purpose*)
untuk setiap artefak: peran yang mendasari pembuatannya, beserta ambang batas
eksplisit pada sumbu K/V/E.

`Shape.declarations.purpose: Maybe<Purpose>` di sisi-Verum membawa deklarasi ini:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

Audit dinyatakan **selesai** ketika konfigurasi setiap artefak memenuhi ambang batas
yang dideklarasikan. Pemanggilan mode ketat terhadap Shape tanpa `Purpose` yang
dideklarasikan adalah tabrakan register kanonis
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): audit tidak memiliki
kriteria terminasi dan merosot menjadi kritik berkepanjangan.

**Empat fungsi dari setiap putaran audit** (sesuai
[CVE — terminasi audit melalui Purpose yang dideklarasikan](./cve/overview.md#purpose-disclosure)):

1. **Membedakan** — menentukan pada sumbu mana artefak telah tertutup dan pada sumbu
   mana ia belum tertutup.
2. **Mengarahkan sasaran** — membandingkan konfigurasi teramati terhadap ambang batas
   yang dideklarasikan.
3. **Menerjemahkan** — mengonversi cacat teramati menjadi salah satu dari tiga
   tindakan: isi ulang (Aksi A), turunkan peringkat (Aksi B), hapus (Aksi C).
4. **Mengakhiri** — menerbitkan putusan "audit selesai" atau "diperlukan putaran
   berikutnya".

Fungsi keempatlah yang membedakan audit dari kritik berkepanjangan. Tanpa fungsi
pengakhiran yang eksplisit, ketiga fungsi pertama berjalan sia-sia.

## 1. Katalog gerbang audit — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` mengekspos setiap gerbang sebagai bendera (*flag*). Bendera
gerbang dikirimkan melalui rantai `if / else if` yang saling meniadakan
(*mutually exclusive*) (satu gerbang per pemanggilan; hanya bendera pengubah
seperti `--format`, `--backend`, `--strict`, `--docker`, `--no-coord`,
`--details`, dan `--direct-only` yang dapat digabungkan dengan sebuah gerbang).
Katalog ini mengelompokkan gerbang-gerbangnya ke dalam delapan pita:

### 1.1 Pita keabsahan kernel {#1-1-kernel-soundness-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--kernel-rules` | Daftar aturan inferensi basis tepercaya (satu baris per aturan beserta sitasi) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Memeriksa ulang setiap teorema dalam proyek terhadap basis tepercaya | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Inventaris aturan abstrak, cakupan per backend, dan berkas skema Lean / Coq | `kernel-soundness/` (multi-berkas) |
| `--trust-extension-report` | Cuplikan per aturan yang mengklasifikasikan setiap aturan kernel berdasarkan status penuntasan / sitasi | `trust-extension/report.json` |
| `--external-prover-replay` | Menjalankan katalog skema keabsahan kernel melalui Lake (Lean 4), `coqc` (Coq/Rocq), dan Isabelle; mendukung `--backend` dan `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Kesepakatan `ReferenceChecker` Rust ↔ Lean sertifikat demi sertifikat atas rangkaian kanonis | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Manifes swa-inang Verum `kernel_v0` vs sistem berkas | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Registri intrinsik kernel — setiap entri pengiriman `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inventaris bukti intrinsik; status struktural dan nol penuntasan bukti | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Kesepakatan kernel tiga-slot (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer properti mutasi atas registri kernel | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Jejak kaki terdeklarasi dan diagnostik refleksi hingga, tanpa pemutaran ulang teorema | `reflection-tower.json` |
| `--codegen-attestation` | Status penuntasan-kernel pembangkitan kode per lintasan (6 lintasan codegen) | `codegen-attestation.json` |

### 1.2 Pita ATS-V (tipe arsitektural) {#1-2-ats-v-architectural-types-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--arch-discharges` | Katalog antipola 46 pola dan 20 intrinsik kernel ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Kepadatan anotasi + laporan Shape yang hilang | `arch-coverage.json` |
| `--arch-corpus` | Inventaris per-Lifecycle dari cog beranotasi | `arch-corpus.json` |
| `--counterfactual` | Rangkaian skenario nondestruktif atas Shape | `counterfactual.json` |
| `--adjunctions` | Deteksi adjungsi arsitektural (4 pasangan kanonis) | `adjunctions.json` |
| `--yoneda` | Pemeriksa ekuivalensi-Yoneda sesuai spec §20.7 | `yoneda.json` |

### 1.3 Pita aksioma kerangka kerja + sitasi {#1-3-framework-axiom-citation-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--framework-axioms` | Daftar sitasi — setiap penanda `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Mendeteksi pasangan sitasi yang buktinya saling tidak konsisten | stdout (`--format plain\|json`) |
| `--framework-soundness` | Pengklasifikasi metadata sitasi sisi korpus; referensi tidak mensertifikasi bukti | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Inventaris fondasi per-cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Enumerasi penanda `@accessibility(λ)` Diakrisis Axi-4 | stdout (`--format plain\|json`) |
| `--soundness-iou` | Aturan belum terselesaikan menurut kategori, dengan hitungan terpisah untuk pengakuan, referensi tak terverifikasi, operasi tak didukung, dan penilaian model yang hilang | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Penelusur graf-penerapan untuk dampak teorema hilir | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Resolusi dependensi, kewajiban teorema tak terverifikasi yang dilaporkan terpisah | `apply-graph.json` |
| `--bridge-discharge` | Pemutaran ulang situs panggilan `apply kernel_*_strict(...)` di badan pembuktian melalui `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Pengakuan penanda-jembatan + IOU sitasinya | stdout (`--format plain\|json`) |

### 1.4 Pita higienitas + koherensi {#1-4-hygiene-coherence-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--hygiene` | Pemeriksaan higienitas-artikulasi: setiap self-X terfaktorisasi sebagai `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Menelusuri fungsi bebas tingkat atas dan menolak kemunculan `self` mentah yang tidak terfaktorisasi (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Enumerasi koordinat MSFS per cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Konsistensi koordinat-MSFS lintas-cog (gerbang supremum-dari-koordinat-tersitasi) | stdout (`--format plain\|json`) |
| `--no-coord` | Pengubah pada `verum audit` polos yang melewati audit koordinat per teorema bawaan | pengubah untuk `verum audit` polos |
| `--coherent` | Koherensi operasional: putusan sertifikat dua arah α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Audit pemberlakuan sisi-ε (dualitas Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Klasifikasi badan-pembuktian sintaktis di 9 kategori (tanpa pemutaran ulang bukti); berpasangan dengan `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Pita lintas format + ekspor {#1-5-cross-format-export-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--round-trip` | Klasifikasi status perjalanan bolak-balik dualitas 108.T AC/OC (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Pemancaran Coq (`.v`) dan Lean 4 (`.lean`) per teorema yang diperiksa oleh `coqc` / `lean` (mendukung `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Gerbang keras CI lintas format di seluruh backend asing yang diwajibkan (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Graf klasifikasi ontologi OWL 2 FS untuk korpus | stdout (`--format plain\|json`) |

### 1.6 Pita mekanisasi dan cakupan {#16-roadmap-coverage-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--htt-roadmap` | Cakupan mekanisasi Lurie Higher Topos Theory (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Cakupan mekanisasi kategori dapat diakses dan dapat disajikan secara lokal Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Status penyambungan bidang manifes `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Topologi klasifikasi Multi-Level Security (MLS) (fungsi/parameter terklasifikasi, batas `@declassify`, konteks sink) | `mls-coverage.json` |
| `--verify-ladder` | Enumerasi tangga strategi-verifikasi per-cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Pemeriksaan monotonisitas ν-ordinal pada tangga verifikasi | stdout (`--format plain\|json`) |

### 1.7 Pita sisi perkakas {#1-7-tooling-side-band}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--proof-term-library` | Inventaris contoh suku-pembuktian kanonis | `proof-term-library.json` |
| `--signatures` | Audit tanda tangan asal-usul perjalanan-bolak-balik lintas-format | `signatures.json` |
| `--attribute-registry` | Ekspor registri atribut kompilator (`name`, `category`, `doc`) | `attribute-registry.json` (dengan `--format json`) |
| `--stdlib-layers` | Klasifikasi lapisan stdlib tertanam (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Tanda terima teorema arsip bukti VBC tertanam dan audit integritas | `proof-archive.{md,json}` |
| `--docker` | Pengubah backend kontainer untuk `--cross-format-roundtrip` (menjalankan `coqc` / `lean` dalam citra kanonis) | pengubah untuk `--cross-format-roundtrip` |

### 1.8 Agregator {#1-8-aggregator}

| Bendera | Memverifikasi | Keluaran |
|---|---|---|
| `--bundle` | Diagnostik eksekusi gerbang saat ini dengan identitas eksekusi dan eksekutabel; tanpa klaim bukti agregat | `bundle.json` |

Tanda terima terikat-eksekusi memiliki identitas pemanggilan yang berbeda
meskipun masukannya tidak berubah. Hasil semantik yang deterministik tidak
menjadikan dua eksekusi sebagai satu eksekusi yang sama.

## 2. Agregator bundel {#2-the-bundle-aggregator}

`verum audit --bundle` mengorkestrasi gerbang audit yang dikonfigurasi dan mencatat
hasil eksekusinya di bawah ID eksekusi dan hash eksekutabel yang baru. Perintah ini
tidak mengimpor berkas laporan lama, yang masukan serta pemanggilannya tidak terikat.
`checks_passed` melaporkan eksekusi gerbang yang dikonfigurasi; `l4_load_bearing`
bernilai false. Bundel bukanlah bukti pembuktian ataupun pemutaran ulang implisit
atas setiap teorema dalam suatu repositori. Lihat
[pemutaran ulang asli](../tooling/native-proof-replay.md) untuk tanda terima bukti
eksekusi-tepat.

Makna keberhasilan bersifat spesifik bagi setiap gerbang. Resolusi dependensi,
konsistensi metadata, sampel diagnostik hingga, dan pemutaran ulang sertifikat
menjawab pertanyaan yang berbeda. Hasil positif pada salah satunya tidak menuntaskan
kewajiban yang belum terverifikasi pada yang lain. `verum_kernel::verdict::VerificationVerdict::StructuralOnly`
menjaga pembedaan tersebut selama agregasi putusan.

Untuk alur kerja penerimaan-bukti (*proof-admission*), arsipkan pernyataan sumber
yang persis, asumsi eksplisitnya, tanda terima elaborasi, dan hasil sertifikat asli.
Audit arsitektural yang hijau atau keberhasilan kompilasi eksternal dari kerangka
yang dihasilkan tidak dapat menggantikan artefak-artefak tersebut.

## 3. Semantik gerbang demi gerbang {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — gerbang katalog {#3-1-arch-discharges-the-catalog-gate}

Mengirimkan ke-20 intrinsik penuntasan kernel ATS-V (8 intrinsik dasar, 4
permukaan, 4 mesin operasional, dan 4 penutupan adversarial) serta mengenumerasi
seluruh 46 entri dalam [katalog 46 pola](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) beserta kode RFC stabil dan URL dokumentasinya, lalu
menulis `target/audit-reports/arch-discharges.json`. Gerbang keluar dengan status
bukan-nol jika ada intrinsik terdaftar yang gagal dikirimkan.

Pemeriksaan antipola per-cog berjalan di `phase_ats_v` selama kompilasi dan
di seluruh korpus di bawah `--arch-corpus`. ATS-V **tidak** memiliki atribut
penekanan maupun penimpaan penekanan global: persilangan yang disengaja
dideklarasikan melalui jembatan bertipe atau saksi (lihat
[Jembatan eksplisit dan saksi](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — rangkaian skenario nondestruktif {#3-2-counterfactual-non-destructive-scenario-battery}

Gerbang kontrafaktual menjalankan rangkaian sintetis yang mencakup setiap produk
silang kanonis [`ArchProposition`](./mtac.md) dengan
[himpunan garis dasar 11-metrik `ArchMetric`](./counterfactual.md). Setiap entri
rangkaian menanyakan:

> *Diberikan Shape ini, jika kita mengubah satu primitif, apakah invarian tetap
> berlaku?*

Gerbang CLI menjalankan rangkaian pin tetap berisi 5 entri yang secara sengaja
menguji keempat hasil `InvariantStatus` (`HoldsBoth` pada entri 1, `HoldsNeither`
pada entri 2 dan 3, `HoldsAltOnly` pada entri 4, serta `HoldsBaseOnly` pada
entri 5), dan dinyatakan lulus (`load_bearing: true`) jika dan hanya jika setiap
entri cocok dengan `expected_status`-nya (`pin_ok: true`).

Keluaran JSON memuat `InvariantStatus` teramati dan yang diharapkan untuk setiap
entri rangkaian (empat cabang: `HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` /
`HoldsNeither`) agar auditor dapat memastikan keempat cabang tetap hidup tanpa
menjalankan ulang gerbang.

### 3.3 `--differential-kernel` — kesepakatan kernel tiga-slot {#3-3-differential-kernel-two-kernel-agreement}

Menjalankan rangkaian sertifikat kanonis melalui registri **3-slot**
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algoritma A) — pemeriksaan tipe dua arah dengan
   substitusi eksplisit + WHNF (`verum_proof::proof_checker`, diekspor ulang di
   `verum_kernel::proof_checker`), basis tepercaya bergaya LCF.
2. **`proof_checker_nbe`** (Algoritma B) — *normalisation-by-evaluation*
   independen dengan closure + kutipan terindeks-tingkat
   (`verum_proof::proof_checker_nbe`, diekspor ulang di
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — pembungkus konsistensi metadata bootstrap di atas
   Algoritma A (`verum_kernel::kernel_registry::KernelV0Kernel`), yang memeriksa
   penerimaan sertifikat ditambah kebersihan manifes, jejak kaki fondasional
   terbatas, dan pengiriman intrinsik-ketat (bukan implementasi pemeriksa
   suku independen).

Per sertifikat, gerbang memancarkan `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (tag JSON `"unanimous_accept"`) — semua kernel terdaftar menerima
  sertifikat.
- `UnanimousReject` (tag JSON `"unanimous_reject"`) — semua kernel terdaftar
  menolak (kontrol negatif yang disengaja).
- `Disagreement` (tag JSON `"disagreement"`) — kernel tidak sepakat, mencantumkan
  nama kernel `accepting` dan `rejecting` (menggagalkan gerbang; menandakan bug
  divergensi pemeriksa).
- `Incomplete` (tag JSON `"incomplete"`) — pemeriksa gagal selesai secara
  operasional atau kurang dari dua kernel berbeda yang berjalan.

Kesepakatan menyangkut sertifikat yang dipasok. Hal ini tidak berarti setiap teorema
sumber telah dielaborasi dan diperiksa, serta bukan merupakan bukti atas keabsahan
pemeriksa itu sendiri. Ketidaksepakatan menggagalkan audit.

### 3.4 `--differential-kernel-fuzz` — fuzzing properti mutasi {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Dilapiskan di atas `--differential-kernel`. Mengambil daftar sertifikat kanonis,
menerapkan tata bahasa mutasi 11-varian (pengangkatan semesta, pertukaran sub-suku,
penulisan ulang pengikat, injeksi aplikasi, ...), dan menjalankan setiap mutan melalui
setiap kernel. Invarian properti: setiap mutan menghasilkan kesepakatan bulat di
antara semua kernel. Setiap ketidaksepakatan merupakan bug kernel.

Kampanye ini dibatasi (bawaan 500 iterasi, benih xorshift64* deterministik)
sehingga ketidaksepakatan dapat direproduksi di berbagai eksekusi.

### 3.5 `--reflection-tower` — diagnostik struktural {#3-5-reflection-tower-structural-diagnostics}

Memeriksa empat tahap bernama dalam model: `Base`, `StableUnderUniverseAscent`,
`BoundedByOneInaccessible`, dan `AbsoluteBoundaryEmpty`. Datanya terdiri dari jejak
kaki aturan yang dideklarasikan, sampel saksi hingga, dan sitasi.

Laporan membawa `proof_status: "structural_only"` dan `load_bearing: false`.
Hitungan tahap dan sampel yang positif tetap tersedia sebagai diagnostik; kedua
hitungan penuntasan bukti bernilai nol. Perintah mengembalikan status bukan-nol karena
tidak ada bukti atas kewajiban matematis bernama yang diputar ulang.

Membandingkan indeks kardinal yang dideklarasikan tidak menetapkan batas konsistensi.
Memeriksa indeks semesta secara hingga tidak menetapkan stabilisasi universal. Lihat
[Menara refleksi](../verification/reflection-tower.md) untuk kontrak bidang lengkapnya.

### 3.6 `--codegen-attestation` — status penuntasan per lintasan {#3-6-codegen-attestation-per-pass-discharge-status}

Alur pembangkitan kode (*codegen*) Verum merupakan rantai lintasan (penurunan VBC,
konstruksi SSA, alokasi register, alokasi register pindaian linear, pemancaran LLVM,
pemancaran kode mesin). Setiap lintasan memiliki invarian keabsahan yang dipublikasikan
(misalnya, "alokasi register mempertahankan semantik program"). Gerbang atestasi
codegen melaporkan per lintasan:

- `Discharged` — invarian memiliki bukti terpublikasi di dalam internal Verum.
- `DischargedByFramework` — invarian diselesaikan oleh bukti hulu tersitasi dalam
  kerangka kerja terdaftar `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — invarian diakui dengan IOU bernama tetapi belum terselesaikan
  yang mensitasi literatur eksternal terpublikasi (CompCert, Vellvm,
  CompCertELF, ...) serta deklarasi `core/verify/codegen_soundness/<tag>.vr` yang
  sesuai.
- `NotYetAttested` — invarian dipercaya hanya melalui tinjauan kode, tanpa atestasi
  yang tercatat.

Keenam lintasan dalam `verum_kernel::codegen_attestation::manifest()` membawa
`AdmittedWithIou` dengan sitasi literatur dan deklarasi `.vr` yang sesuai; masing-masing
entri berlanjut ke `DischargedByFramework` atau `Discharged` seiring bukti simulasinya
dimekanisasi.

### 3.7 `--framework-axioms` — daftar sitasi {#3-7-framework-axioms-citation-roster}

Menelusuri setiap penanda `@framework(name, "citation")` pada aksioma, teorema, dan
lema; mengelompokkan menurut kerangka kerja; memancarkan inventaris terstruktur.
Inilah batas kepercayaan eksternal proyek.

Auditor yang membaca inventaris tersebut harus dapat mengenumerasi, berdasarkan
sitasi, korpus eksternal mana saja yang menjadi sandaran keabsahan bukti proyek.
Ketidakcocokan fondasi dan sitasi ditangkap oleh
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(fondasi yang dideklarasikan bertentangan dengan korpus `@framework` yang disitasi)
dan [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(badan kode menggunakan konstruk dari fondasi asing tanpa jembatan), sementara
`--coord-consistency` menandai teorema terverifikasi yang tidak memiliki sitasi
`@framework(...)`.

### 3.8 `--kernel-soundness` — model aturan eksternal {#3-8-kernel-soundness-external-rule-models}

Memancarkan berkas model aturan di bawah `target/audit-reports/kernel-soundness/`.
Model-model ini beserta asumsinya harus ditinjau secara terpisah. Asisten eksternal
yang menerima definisi atau aksiomatisasi yang dihasilkan tidak membuktikan bahwa
hal tersebut mewakili implementasi Verum atau teorema sumber secara setia. Audit ini
berbeda dari perintah publik `verum export`, yang menolak ekspor teorema asing yang
tidak didukung. Lihat [Ekspor bukti](../verification/proof-export.md).


## 4. Skema JSON {#4-json-schema}

Versi skema merupakan milik masing-masing jenis laporan. Konsumen harus mengirimkan
pemrosesan berdasarkan jenis laporan dan versi yang didukungnya, bukan mengasumsikan
bahwa semua perintah audit berbagi satu skema yang sama.

| Laporan | Versi | Bidang otoritas-bukti |
|---|---|---|
| `--proof-honesty` | `3` | Klasifikasi sintaktis di sembilan kategori badan-pembuktian (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); tanpa hasil pemutaran ulang bukti. Kejujuran spesifikasi (`ARH-001` proposisi `true` kosong/bawaan, `ARH-002` pascakondisi/tautologi hampa, `ARH-003` pengulangan asumsi `ensures ⊆ requires`, `ARH-004` prakondisi kontradiktif) ditegakkan secara terpisah dalam `crates/verum_verification/src/contract_honesty.rs` dengan penelusuran berbatas kedalaman (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` menghitung derivasi skema pengetikan abstrak. `external_replay` bernilai `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies`, dan `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Klasifikasi aturan, sitasi belum terselesaikan, dan alasannya. |
| `--soundness-iou` | `3` | Total terpisah dan baris untuk setiap jenis aturan yang belum terselesaikan. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, hitungan diagnostik positif, dan hitungan penuntasan nol terpisah. |

Laporan graf-penerapan mengekspos `dependencies_resolved` untuk setiap teorema secara
terpisah dari `proof_status` dan total `unverified_theorems`. Skema yang tidak dikenal
memerlukan adaptor eksplisit; jangan menafsirkan status bukti yang hilang secara
diam-diam sebagai sertifikasi yang berhasil.

Untuk laporan intrinsik, `computed`, `cited`, dan `needs_structural_args` menjelaskan
asal-usul bukti. Untuk laporan refleksi, `diagnostic_holds` menjelaskan suatu
pengamatan dan `discharges: false` menyatakan batas buktinya. Pertahankan
pembedaan ini di dasbor dan arsip.

## 5. Integrasi CI {#5-ci-integration}

Alur CI tipikal menjalankan `verum audit --bundle` pada setiap PR dan pada ujung
cabang utama (*main*):

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Dua pola yang layak dibangun:

1. **Arsipkan setiap `bundle.json` di main.** Berkas `bundle.json` membentuk *kronik
   audit* proyek — catatan terurut secara kronologis atas putusan setiap revisi.
   Auditor meninjau kronik tersebut, bukan sekadar cuplikan terbaru.
2. **Bandingkan selisih putusan per gerbang antar-PR.** PR yang membalikkan
   `arch-discharges` dari `ok` menjadi `violations` lebih informatif daripada jumlah
   absolut pelanggaran. CI semestinya memunculkan selisih (*delta*) tersebut.

## 6. Permukaan putusan ganda {#6-the-dual-verdict-surface}

Keluaran teks polos menyajikan ringkasan ringkas bagi pengembang; JSON mempertahankan
pengamatan terperinci untuk peninjauan dan pengarsipan. Keduanya harus mempertahankan
cakupan hasilnya. Antarmuka pengguna tidak boleh mengubah `structural_only` menjadi
lencana terverifikasi semata-mata karena seluruh penanda diagnostiknya positif.

## 7. Apa arti "load-bearing" {#7-what-load-bearing-means}

Tafsirkan `load_bearing` di bawah kontrak laporan yang menghasilkannya. Pemeriksaan
konsistensi arsitektural bukanlah bukti atas setiap teorema dalam proyek. Pemutaran
ulang asli yang berhasil menetapkan suatu penilaian formal tertentu di bawah asumsi
yang dideklarasikannya; korespondensi sumber adalah bagian terpisah dari sertifikasi
tingkat sumber.

Audit intrinsik, refleksi, dan graf-penerapan tidak membawa suku pembuktian yang
dibutuhkan bagi kewajiban matematis bernama mereka. Pengamatan strukturalnya tetap
berguna, namun tidak dapat memperoleh otoritas bukti melalui ringkasan bundel,
sitasi, atau pemeriksaan berhasil atas pernyataan yang berbeda.

## 8. Pin keaktifan — audit atas audit {#8-liveness-pins-the-audit-s-audit}

Pertanyaan wajar: *"bagaimana saya tahu gerbang audit tidak lolos secara diam-diam?"*
Jawaban Verum adalah **pin keaktifan** (*liveness pins*) — masukan sintetis yang
dirancang untuk *menggagalkan* gerbang. Setiap gerbang dikirimkan dengan setidaknya
satu pin keaktifan:

- Rangkaian uji unit `verum_kernel` (`crates/verum_kernel/src/kernel_registry.rs`)
  mengunci sebuah `AlwaysAcceptKernel` sintetis di samping kernel sebenarnya
  sehingga setiap regresi penerimaan diam-diam pada `KernelRegistry::verify_all`
  menggagalkan CI (sementara gerbang CLI `--differential-kernel` menjalankan
  `KernelRegistry::default()` dengan tiga slot sebenarnya: `proof_checker`,
  `proof_checker_nbe`, dan `kernel_v0`).

Kontrol negatif ini mendeteksi penerimaan diam-diam dan diagnostik yang rusak pada
kasus yang dijalankan. Mereka memperkuat bukti pengujian namun tidak merupakan bukti
keabsahan pemeriksa ataupun mensertifikasi deklarasi korpus yang tidak diuji.

## 9. Intrinsik diagnostik adversarial {#9-adversarial-diagnostic-intrinsics}

Registri intrinsik mencakup pemeriksaan yang menangani pola serangan terhadap
permukaan deklaratif ATS-V. Hasilnya adalah diagnostik struktural, bukan bukti atas
deklarasi aksioma yang dianotasi. Lihat
[pemodelan ancaman adversarial](./red-team.md) untuk katalog serangan:

| Intrinsik | Pola | Tujuan diagnostik |
|---|---|---|
| `kernel_arch_capability_ontology_check` | AT-1 | Setiap `Capability.CustomCapability(tag)` harus memiliki `tag` yang terdaftar sebelum melewati fase ATS-V. Memblokir injeksi kapabilitas hak istimewa tinggi palsu. |
| `kernel_arch_theorem_cve_required` | AT-2 | `Lifecycle.Theorem(...)` memerlukan penutupan-CVE penuh terlepas dari bendera `strict` — status Theorem secara semantik mengimplikasikan CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete` | AT-3 | Putusan ekuivalensi Yoneda hanya mengikat bila daftar `agreements` mencakup daftar kanonis 5-pengamat secara penuh. Memblokir fabrikasi pengamat tunggal. |
| `kernel_arch_consumes_format_check` | AT-5 | Entri bidang `consumes` harus cocok dengan `<resource>/<positive_int> <unit>`. Pelanggaran format muncul sebagai AP-025 DeclarationDrift. |

AT-4 (penjelajahan jalur komposisi dalam resolusi `composes_with`) didelegasikan
ke pemuat modul; didokumentasikan demi kelengkapan dalam
[pemodelan ancaman adversarial](./red-team.md).

Nama-nama ini memiliki deklarasi Verum dan cabang `dispatch_intrinsic` yang sesuai.
Pemeriksaan penyelarasan lintas-sisi, termasuk
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, dapat mendeteksi pergeseran di
antara registri tersebut. Penyelarasan tidak memasok bukti atas teorema yang
dianotasi: pernyataan, premis, dan suku pembuktiannya tetap memerlukan verifikasi
aktual.

## 10. Lapisan resolusi rekan transitif {#10-the-transitive-peer-resolution-layer}

Sebagian besar pemeriksaan ATS-V bersifat *lokal* — memeriksa bentuk yang
dideklarasikan oleh satu cog terhadap badannya sendiri. Dua pemeriksaan beroperasi
pada tingkat *lintas-cog*: AP-019 `FoundationDowngrade` dan AP-024
`TransitiveLifecycleRegression`. Keduanya menelusuri graf `composes_with`, namun
penelusuran tersebut berperilaku berbeda dari pemeriksaan lokal dalam dua hal:

1. **Graf dibangun secara inkremental.** Bentuk `@arch_module(...)` setiap cog yang
   telah diurai didaftarkan saat dikompilasi, membangun registri rekan bercakupan sesi.
   Rekan yang belum terdaftar saat resolver berjalan dilewati secara diam-diam (tanpa
   positif palsu). Arsitektur satu-lintasan tetap dipertahankan.
2. **Penelusuran sadar-kedalaman.** Pergeseran langsung satu-lompatan sudah ditangkap
   oleh pemeriksaan resolusi rekan standar. Lapisan transitif menelusuri *lebih dalam*
   — hanya kedalaman `≥ 2` — sehingga menghasilkan kelas diagnostik yang berbeda
   secara ketat.

### 10.1 Penelusur transitif {#10-1-the-transitive-walker}

Penelusur *depth-first* mengiterasi graf rekan dari suatu cog awal, mengunjungi
setiap cog yang dapat dijangkau dengan pencegahan siklus dan sekering kedalaman
**32** lompatan (memadai untuk setiap graf dunia nyata yang teramati). Setiap
kunjungan membawa `path` yang ditempuh, `shape` cog yang dikunjungi, dan `depth`
saat ini; pemanggil menyaring berdasarkan `depth ≥ 2` untuk mengisolasi kelas
transitif.

Dua adaptor kebijakan menggunakan penelusur ini:

- `resolve_transitive_lifecycle_regressions` — melaporkan setiap rekan yang dapat
  dijangkau yang `Lifecycle.rank()`-nya secara ketat **lebih kecil daripada** cog
  awal (`Theorem(6) > ... > Retracted(0)`), memunculkan tupel
  `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — melaporkan setiap rekan yang dapat
  dijangkau yang `foundation`-nya berbeda dari dan tidak saling mencakup (*mutually
  non-subsumed*) dengan fondasi cog awal, memunculkan tupel
  `(peer, peer_foundation, self_foundation)`.

Kedua adaptor merupakan *fungsi murni* atas cuplikan registri rekan — dapat
dijalankan ulang, deterministik, dan idempoten.

### 10.2 Penyambungan ke alur audit {#10-2-wiring-into-the-audit-pipeline}

Fase ATS-V setiap cog memanggil kedua adaptor terhadap registri rekan sesi, mengisi
dua bidang konteks-diagnostik baru. Pemancar AP-019 dan AP-024 reguler kemudian
mengonsumsi bidang tersebut bersama temuan sisi-langsung, sehingga laporan audit satu
cog memuat pelanggaran langsung maupun transitif.

Jalur cepat per-atribut (digunakan bila tidak ada registri rekan yang tersedia)
membiarkan bidang-bidang ini kosong: klaim lintas-cog hanya didukung pada titik masuk
sadar-registri yang mengambil cuplikan graf rekan sebelum melakukan resolusi.

### 10.3 Memverifikasi lapisan {#10-3-verifying-the-layer}

Rangkaian pin lintas-sisi menyertakan empat pin yang dikhususkan bagi lapisan ini;
lihat
[Pengujian pin lintas-sisi §7](./cross-side-pin#7-transitive-peer-walker-pins) untuk
kontrak lengkapnya.

Perhatikan bahwa `verum audit --arch-discharges` mengirimkan ke-20
`arch_intrinsics` statis dan mengenumerasi `AntiPatternCode::full_list()` tanpa
menelusuri graf per-cog; resolusi siklus hidup dan fondasi transitif berjalan
melalui `verum_kernel::arch_transitive` selama lintasan kompilasi sadar-sesi
(`phase_ats_v`), sementara `verum audit --arch-corpus` melaporkan ringkasan
pelanggaran per-cog (`{"code", "name", "summary"}`) atas korpus yang diurai.

### 10.4 Menggunakan kembali penelusur {#10-4-reusing-the-walker}

Antipola lintas-cog yang memerlukan penjelajahan sadar-kedalaman dapat berbagi
penelusur ini agar pencegahan siklus dan batas kedalaman 32-lompatan tetap seragam
di seluruh katalog audit:

- AP-018 `MissingHandoff` — memeriksa sisi langsung untuk kapabilitas rekan
  yang disyaratkan namun tidak ada dalam `exposes`; serah terima kapabilitas
  transitif lintas cog perantara berada di luar pemeriksaan sisi langsungnya.
- AP-022 `CapabilityLaundering` — melakukan penelusuran multi-lompatannya sendiri
  pada rantai hak istimewa alih-alih berbagi penelusur rekan transitif.

Adaptor yang hanya membutuhkan pelanggaran *pertama* dapat memutus arus penjelajahan
lebih awal — optimasi yang berguna bagi graf rekan ber-fanout tinggi.

## 11. Referensi silang {#11-cross-references}

- [Ringkasan antipola](./anti-patterns/overview.md) — katalog 46-pola yang dikonsumsi
  gerbang `--arch-discharges`.
- [Pemodelan ancaman adversarial](./red-team.md) — pemaparan terperinci vektor
  serangan AT-1..AT-10 beserta penutupannya.
- [Pengujian pin lintas-sisi](./cross-side-pin.md) — disiplin penyelarasan kernel ↔
  Verum yang mencegah pergeseran dalam katalog penuntasan.
- [Permukaan operasionalisasi](./operationalisation.md) — pembantu data murni yang
  disitasi laporan audit.
- [Penalaran kontrafaktual](./counterfactual.md) — mesin yang mendasari gerbang
  `--counterfactual`.
- [Adjungsi](./adjunctions.md) — pengenal untuk gerbang `--adjunctions`.
- [Verifikasi → gerbang keabsahan](../verification/soundness-gates.md) — formalisasi
  tingkat predikat untuk setiap gerbang.
- [Verifikasi → kernel tepercaya](../verification/trusted-kernel.md) — basis tepercaya
  yang menjadi acuan verifikasi gerbang kernel-recheck dan differential-kernel.
- [Perkakas → CLI](../tooling/cli.md) — permukaan CLI `verum audit` lengkap.
