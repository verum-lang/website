---
sidebar_position: 5
title: "CVE — tujuh lapisan (L0 .. L6)"
description: "Ketiga pertanyaan CVE yang sama menghasilkan jawaban berbeda pada lapisan objek, bukti, metode, fondasi, bentuk, komunikasi, dan kerangka. Stratifikasi tujuh lapisan mengorganisasikan gerbang audit Verum."
slug: "/id/docs/architecture-types/cve/seven-layers"
locale: "id"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — tujuh lapisan (L0 .. L6) {#cve-seven-layers-l0-l6}

## Penerapan diri CVE dokumen {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definisi stratifikasi tujuh lapisan
(lapisan-lapisan didefinisikan di sini; revisi dilakukan melalui
[kronik revisi arsitektural](./architectural-revisions.md)).

Kerangka CVE mengajukan tiga pertanyaan: *konstruktif? dapat diverifikasi?
dapat dieksekusi?* Mengajukan pertanyaan-pertanyaan ini terhadap *artefak yang sama* pada
lapisan abstraksi yang berbeda menghasilkan jawaban yang berbeda — dan
lapisan-lapisan tersebut harus dijaga tetap terpisah guna menghindari kesalahan kategori.

Stratifikasi memiliki makna operasional: pemeriksaan penutupan-CVE pada
satu lapisan menggunakan satu set alat, sementara pada lapisan lain menggunakan set yang berbeda.
**Mencampuradukkan lapisan** adalah sumber umum cacat yang sulit dilacak yang
bersembunyi dalam ketidakjelasan *pada tingkat mana* suatu pernyataan berada.
Himpunan tujuh lapisan adalah **himpunan kerja** (*working set*) yang memberi
pemisahan bersih antara jenis artefak yang ditangani setiap alat operasional;
stratifikasi yang lebih kasar mencampurkan kelas alat di dalam satu
lapisan, sedangkan stratifikasi yang lebih halus menghasilkan duplikasi lintas-lapisan.
Pilihan ini bersifat operasional, bukan dogmatis; revisi atas jumlah
lapisan didaftarkan melalui
[kronik revisi arsitektural](./architectural-revisions.md)
ketika pengamatan sistematis menunjukkan bahwa stratifikasi saat ini
menimbulkan kebocoran antar-lapisan atau duplikasi alat.

Verum menstratifikasikan penerapan CVE ke dalam **tujuh lapisan**,
L0 hingga L6. Setiap gerbang audit menyasar satu lapisan tertentu;
`verum audit --bundle` mengorkestrasi gerbang-gerbang yang dikonfigurasi dan mencatat
diagnostik eksekusi per gerbang tanpa mencampuradukkan kewajiban spesifik-lapisan
(lihat §9 di bawah).

Halaman ini memaparkan ketujuh lapisan tersebut, apa yang ditanyakan setiap lapisan, dan
gerbang audit mana yang beroperasi pada masing-masing lapisan.

## 1. Sekilas tujuh lapisan {#1-the-seven-layers-at-a-glance}

| Lapisan | Subjek pertanyaan CVE | Contoh penanya |
|---|---|---|
| **L0** | Objek itu sendiri — kode, nilai, pernyataan teorema | "Apakah `add(2, 3) = 5` bersifat C-V-E?" |
| **L1** | Bukti — term bukti atau sertifikat | "Apakah *bukti* dari `add(2, 3) = 5` bersifat C-V-E?" |
| **L2** | Metode pembuktian — taktik / strategi verifikasi | "Apakah *taktik* yang digunakan bersifat C-V-E?" |
| **L3** | Fondasi metode pembuktian — metateori | "Apakah ZFC + 2-inacc bersifat C-V-E?" |
| **L4** | Bentuk arsitektural yang membawa bukti | "Apakah `Shape` milik cog tersebut bersifat C-V-E?" |
| **L5** | Komunikasi bukti kepada pembaca | "Apakah laporan audit bersifat C-V-E?" |
| **L6** | Kerangka itu sendiri — CVE diterapkan pada CVE | "Apakah CVE bersifat C-V-E?" |

Setiap gerbang audit memiliki lapisan. Menggabungkan vonis sebuah gerbang dengan
gerbang pada lapisan berbeda tanpa normalisasi adalah kesalahan kategori.

## 2. L0 — objek {#2-l0-the-object}

**Subjek:** artefak yang kebenarannya dipertaruhkan — sebuah
badan fungsi, suatu nilai, suatu pernyataan teorema, suatu konstanta
konfigurasi.

**Pertanyaan C:** apakah artefak tersebut memiliki konstruktor — apakah ada
prosedur yang menghasilkannya?

**Pertanyaan V:** apakah artefak tersebut memiliki pemeriksaan — apakah ada
prosedur yang memverifikasinya?

**Pertanyaan E:** apakah artefak tersebut tereduksi menjadi kode yang dapat dijalankan?

**Gerbang audit pada lapisan ini:** `verum check` dan `verum verify`
beroperasi pada L0. Pemeriksa tipe mengonfirmasi C; mesin verifikasi
formal memeriksa V; kompilator AOT mengonfirmasi E.

**Contoh:** sebuah fungsi `@verify(formal)` dalam cog pemrosesan
pembayaran. L0 bertanya: *apakah fungsi ini didefinisikan secara konstruktif, dapat diperiksa
secara formal, dan dapat dikompilasi AOT?* Kompilator menjawab ketiganya.

## 3. L1 — bukti {#3-l1-the-proof}

**Subjek:** bukan artefaknya, melainkan buktinya — term bukti,
sertifikat bukti, saksi pelepasan kernel.

**Pertanyaan C:** apakah bukti tersebut memiliki term bukti konstruktif?

**Pertanyaan V:** apakah term bukti tersebut dapat diperiksa ulang?

**Pertanyaan E:** apakah term bukti tersebut tereduksi menjadi artefak komputasional (umumnya
*no-op*)?

**Gerbang audit pada lapisan ini:** `verum audit --kernel-recheck`
menelusuri setiap item yang dapat diperiksa ulang kernel di dalam himpunan modul proyek dan
memeriksa ulang term buktinya terhadap basis tepercaya.

**Mengapa lapisan ini berbeda dari L0:** sebuah fungsi dapat saja
benar (L0) tanpa ada bukti eksplisit yang disertakan (L1). Sebuah
fungsi dapat memiliki bukti (L1 bernilai C-positif) yang tidak diperiksa
ulang oleh kernel (L1 bernilai V-absen).

## 4. L2 — metode pembuktian {#4-l2-the-proof-method}

**Subjek:** *bagaimana* bukti tersebut dihasilkan — taktiknya,
backend verifikasinya, atau pencarian sintesisnya.

**Pertanyaan C:** apakah taktik tersebut konstruktif?

**Pertanyaan V:** apakah keluaran taktik tersebut dapat diperiksa ulang secara independen
dari mesin pencari spesifiknya?

**Pertanyaan E:** apakah taktik tersebut dapat dieksekusi?

**Gerbang audit pada lapisan ini:** `verum audit --kernel-soundness`
memeriksa penyimpangan daftar aturan dan memancarkan berkas model aturan abstrak untuk
**Coq** (`kernel_soundness.v`) dan **Lean 4** (`KernelSoundness.lean`)
di bawah `target/audit-reports/kernel-soundness/` (opsi terpisah
`--external-prover-replay` menggerakkan pembukti eksternal);
`verum smt-stats` membaca telemetri perutean sesi
(`smt-stats.json`) yang disimpan secara persisten oleh `verum build`
(subperintah `check` dan `verify` saat ini tidak memanggil
`smt_stats::persist_stats`) dan melaporkan jumlah sasaran, hasil,
pengiriman strategi yang dianonimkan (`Single-engine routing`,
`Parallel (thorough)`, `Cross-validated`), serta rincian per teori.

**Mengapa lapisan ini berbeda dari L1:** sebuah sertifikat bukti
(L1) dapat saja diperiksa ulang (L1 bernilai V-positif) secara independen dari apakah
backend verifikasi asalnya (L2 bernilai E-positif) masih
tersedia. Jika backend pencarian berubah, vonis L1 tidak terpengaruh
sedangkan vonis L2 berubah.

## 5. L3 — metateori {#5-l3-the-meta-theory}

**Subjek:** basis metateoretis tempat metode pembuktian tersebut
sahih — ZFC, ZFC + N tak-terjangkau (*inaccessibles*), HoTT, dll.

**Pertanyaan C:** apakah metateori itu sendiri konstruktif (misalnya
CIC) atau klasik (misalnya ZFC + LEM)?

**Pertanyaan V:** apakah konsistensi metateori tersebut dapat dibuktikan dari suatu
sistem yang lebih kuat?

**Pertanyaan E:** apakah metateori tersebut mengizinkan ekstraksi program?

**Gerbang audit pada lapisan ini:** `verum audit --reflection-tower`
memeriksa empat tahap refleksi bernama (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) dan memancarkan diagnostik struktural
(`proof_status: "structural_only"`, `load_bearing: false`, nol
pelepasan bukti — pembuktian teorema memerlukan pemutaran ulang yang terikat pernyataan).
`verum audit --framework-axioms` mencacah setiap kutipan
`@framework(...)` menuju korpus eksternal.

**Mengapa lapisan ini berbeda dari L2:** sebuah taktik (L2) dapat menggunakan
LEM secara internal; kesahihan LEM adalah pertanyaan L3 (apakah
metateori mengizinkannya?), bukan pertanyaan L2 (apakah taktiknya
dieksekusi?).

## 6. L4 — bentuk arsitektural {#6-l4-the-architectural-shape}

**Subjek:** `Shape` pada `@arch_module(...)` milik cog — kapabilitasnya,
siklus hidup, fondasi, tingkat, stratum, serta deklarasi CVE-nya.

**Pertanyaan C:** apakah `Shape` direalisasikan secara konstruktif?

**Pertanyaan V:** apakah pemeriksa tipe arsitektural menerima
`Shape` tersebut terhadap badannya?

**Pertanyaan E:** apakah `Shape` terhapus secara bersih pada waktu kompilasi
tanpa artefak waktu jalan?

**Gerbang audit pada lapisan ini:**

- `verum audit --arch-discharges` mengirimkan 20 intrinsik kernel
  ATS-V di `audit.rs` (berkorespondensi dengan daftar 28 entri
  `ARCH_CLAIMS` dan katalog 46 pola `AP-001`..`AP-046`).
- `verum audit --arch-corpus` dan fase kompilator `phase_ats_v`
  memeriksa cog yang dianotasi di seluruh proyek terhadap subhimpunan
  yang terhubung dari katalog 46 pola (deklarasi per cog, kapabilitas
  yang diinferensi, siklus sisi-mount, pemeriksaan fondasi/siklus hidup
  rekan, dan aturan kejujuran bukti; predikat kernel yang belum terhubung
  tetap dijalankan melalui `arch_probe` dan pengujian kernel).
- `verum audit --counterfactual` menjalankan baterai kesahihan
  kontrafaktual lima entri atas garis dasar 11 metrik.
- `verum audit --adjunctions` memverifikasi empat pengenal adjungsi
  refaktorisasi kanonis.

**Mengapa L4 berbeda:** L4 adalah tempat komitmen arsitektural bertemu dengan
badan cog. Lolosnya pemeriksaan struktural L4 mengonfirmasi bahwa bentuk yang
dideklarasikan dan predikat antipola selaras — hal ini tidak melepaskan
kewajiban bukti teorema L0/L1, dan `verum audit --bundle`
secara eksplisit menetapkan `l4_load_bearing: false` (lihat §9 di bawah).

## 7. L5 — komunikasi {#7-l5-the-communication}

**Subjek:** bagaimana vonis dikomunikasikan kepada pembaca — keluaran
JSON audit, teks hover LSP, pesan diagnostik.

**Pertanyaan C:** apakah laporan tersebut dapat diproduksi secara konstruktif?

**Pertanyaan V:** apakah laporan tersebut konsisten dengan dirinya sendiri (valid menurut skema,
bidang-bidangnya dirujuk silang)?

**Pertanyaan E:** apakah laporan tersebut dapat dieksekusi, dalam arti dapat
diurai oleh perkakas hilir?

**Gerbang audit pada lapisan ini:** setiap subperintah audit memancarkan sebuah
laporan JSON berversi di bawah `target/audit-reports/`; konsumen hilir
melakukan pengiriman berdasarkan bidang `schema_version` dan
otoritas bukti eksplisit milik setiap laporan.

**Mengapa lapisan ini penting:** sebuah proyek dapat lulus pemeriksaan L4-nya namun
menghasilkan JSON audit yang tidak konsisten (bidang hilang, pengkualifikasi cakupan
terlepas). L5 menangkap kesalahan pelaporan dan skema alih-alih kesalahan tingkat objek.

## 8. L6 — kerangka itu sendiri {#9-l6--the-frame-itself}

**Subjek:** CVE diterapkan pada CVE. *Apakah kerangka CVE bersifat C-V-E?*

**Pertanyaan C:** apakah kerangka ini dapat direalisasikan dalam kode? (Ya —
enum `Lifecycle` milik Verum, pengirim audit, pelaksana gerbang.)

**Pertanyaan V:** apakah kerangka ini mengizinkan pemeriksaan ulang? (Ya —
pengujian pin lintas-sisi memeriksa keselarasan varian, glif, dan pembantu
antara `core/architecture/*.vr` dan `crates/verum_kernel/src/arch*.rs`.)

**Pertanyaan E:** apakah kerangka ini dapat dieksekusi? (Ya — setiap gerbang audit
adalah subperintah yang dapat dijalankan.)

**Tata kelola pada lapisan ini:** larangan register L6 berfungsi sebagai
kriteria tinjauan artikulasi atas klaim audit dan kronik,
dilengkapi pada tingkat sistem tipe oleh pita higienitas artikulasi CVE
(`AP-033`..`AP-040`). `verum audit --bundle` menjalankan diagnostik
eksekusi terkonfigurasi (`l4_load_bearing: false`) dan tidak
mengimplementasikan pembuktian penerapan-diri L6 universal otomatis (lihat
[Higienitas artikulasi §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. Klaim penopang beban L4 {#9-the-l4-load-bearing-claim}

Ketujuh lapisan menjabarkan kewajiban yang berbeda; keluaran proses yang berhasil tidak
melepaskan kewajiban tersebut. `verum audit --bundle` memancarkan diagnostik eksekusi terikat-eksekusi
dan menetapkan `l4_load_bearing` ke `false`. Ia tidak mengimpor artefak lawas sebagai
bukti terkini maupun membuktikan klaim universal atas seluruh lapisan korpus.
Penerimaan bukti mensyaratkan pernyataan yang tepat, asumsi, serta saksi yang terperiksa
untuk setiap kewajiban. Lihat [pemutaran ulang bukti asli](../../tooling/native-proof-replay.md).

## 10. Mengapa perlu stratifikasi sama sekali? {#10-why-a-stratification-at-all}

Keberatan yang wajar: *"jika setiap lapisan mengajukan tiga pertanyaan yang
sama, mengapa tidak diratakan saja?"* Alasannya:

1. **Vonis berbeda pada lapisan yang berbeda.** Sebuah fungsi dapat saja
   sahih pada L0 (badannya benar) sementara belum memiliki sertifikat bukti
   yang diperiksa ulang pada L1. Perataan akan menghilangkan pembedaan itu.
2. **Gerbang berbeda pada lapisan yang berbeda.** Masukan dan keluaran setiap
   gerbang bersifat spesifik-lapisan. Kerangka yang diratakan tidak akan
   tahu cara menggabungkan `--kernel-recheck` (L1) dengan
   `--arch-discharges` (L4).
3. **Tanggung jawab berbeda pada lapisan yang berbeda.** L0 adalah
   tanggung jawab pengembang; L1 milik pemverifikasi; L3 milik
   metateori; L6 milik perancang kerangka. Perataan akan
   mencampuradukkan tanggung jawab tersebut.

Sebagaimana dicatat pada pendahuluan dan direkam dalam
[Cacat 6 dari kronik revisi arsitektural](./architectural-revisions.md#first-entry),
stratifikasi tujuh lapisan adalah **himpunan kerja** (*working set*) operasional
alih-alih dogma: ia menjaga kelas alat dan tanggung jawab ini
tetap terpisah dengan bersih, dan jumlah lapisannya tetap dapat
direvisi melalui kronik apabila kebocoran antar-lapisan atau duplikasi alat
yang sistematis teramati.

## 11. Pemetaan ke stratifikasi arsitektur-CVE universal {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Deklarasi bagian.** `FormalAnchoring`:
> `CurryHowardLawvere` — stratifikasi universal
> dibingkai dalam istilah kategoris-CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definisi
> (mendefinisikan pemetaan; bukan suatu teorema).

Ketujuh lapisan Verum di atas merupakan **penghalusan operasional** dari
stratifikasi arsitektur-CVE tujuh lapisan yang universal. Stratifikasi
universal tersebut, yang berlaku bagi setiap sistem pengetahuan
(teori matematika, korpus ilmiah, sistem hukum, arsitektur neural),
membedakan tujuh kelas objek menurut tingkat abstraksinya:

| Lapisan CVE universal | Kelas objek | Apa yang berada di sini |
|---|---|---|
| **CVE-L0 — Objek** | klaim konkret dengan konten subjek | teorema, definisi, program yang dapat dieksekusi beserta spesifikasi terperiksa, model fisika dengan prediksi tersurat, hukum yang berlaku, model terlatih dengan bobot tetap |
| **CVE-L1 — Metabangku/Metabahasa** | klaim TENTANG objek L0 | metateorema (Gödel, Tarski, Lawvere), klasifikasi sistem formal, teorema ketidakmungkinan (*no-go*), teorema tentang batas pembelajaran algoritmik |
| **CVE-L2 — Metodologis** | protokol penghasilan L0/L1 | [taksonomi status tujuh simbol](./seven-symbols.md), higienitas artikulasi, disiplin tujuan-terdeklarasi, protokol tinjauan kode, standar tinjauan sejawat |
| **CVE-L3 — Metametodologis** | disiplin pembangunan L2 | prosedur revisi arsitektur, kronik revisi, spesifikasi antisipatif bagi disiplin yang belum ada |
| **CVE-L4 — Arsitektural** | penjangkaran formal CVE itu sendiri | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), invariansi-Yoneda, penjangkaran domain paralel (teori automata, teori kontrol, protokol terdistribusi, sistem fungsional, desain kelembagaan) |
| **CVE-L5 — Struktural** | invarian tingkat korpus | regenerabilitas, antifragilitas, minimalitas, akses terstratifikasi, kronik audit sebagai properti korpus |
| **CVE-L6 — Antifilosofis** | larangan register struktural | deklarasi onto, seruan tradisional sebagai pembenaran, seruan fenomenologis, seruan otoritatif, gestur interpretatif (lihat [higienitas artikulasi](./articulation-hygiene.md)) |

Kedua stratifikasi tersebut merupakan **penghalusan yang kompatibel** dari
hukum arsitektural yang sama:

| Lapisan Verum | Lapisan CVE universal tempat ia beroperasi | Hubungan |
|---|---|---|
| Verum L0 (objek — kode, nilai, pernyataan teorema) | CVE-L0 | penghalusan klaim-konkret |
| Verum L1 (term bukti / sertifikat) | CVE-L0 | penghalusan klaim-konkret (bukti juga merupakan objek) |
| Verum L2 (metode pembuktian — taktik / strategi verifikasi) | CVE-L2 (metodologis) | taktik Verum ADALAH protokol metodologis |
| Verum L3 (metateori) | CVE-L4 (arsitektural) | metateori merupakan bagian dari penjangkaran formal |
| Verum L4 (bentuk arsitektural) | CVE-L4 (arsitektural) | kecocokan nama: bentuk Verum adalah hukum arsitektural yang dioperasionalkan |
| Verum L5 (laporan audit) | CVE-L5 (struktural) | laporan ADALAH artefak struktural tingkat korpus |
| Verum L6 (kerangka itu sendiri) | CVE-L6 (antifilosofis) | kecocokan nama: penerapan diri CVE pada dirinya sendiri |

Kedua stratifikasi bertemu pada L4 sebagai lapisan *bentuk arsitektural*;
diagnostik arsitektural per gerbang melaporkan pemeriksaan bentuk L4
secara terpisah dari pemutaran ulang bukti L0/L1, dan `verum audit --bundle`
mempertahankan `l4_load_bearing: false` sehingga ringkasan diagnostik
tidak pernah tertukar dengan bukti formal. Perbedaan di tempat lain merupakan
konvensi penyajian, bukan pertentangan arsitektural.

Untuk sebagian besar pekerjaan rekayasa Verum, stratifikasi lokal adalah
kosakata operasionalnya; untuk pekerjaan arsitektur-CVE lintas-domain
(misalnya, menerapkan CVE pada sistem pengetahuan non-Verum) pemetaan
universal bersifat kanonis.

## 12. Sublapisan L0..L7 milik ATS-V sendiri — klarifikasi {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V menggunakan *sublapisan internal* L0..L7 (misalnya, primitif
arsitektural L0, anotasi tingkat-cog L1, pemeriksaan lintas-cog L2,
pola katalog L3, ...) untuk mengorganisasikan implementasinya sendiri.
Sublapisan-sublapisan ini hidup *sepenuhnya di dalam* CVE-L4 —
mereka adalah granularitas tingkat implementasi bagi lapisan
bentuk-arsitektural.

Benturan penamaan didisambiguasi dengan awalan:

- Saat membahas kerangka CVE universal, beri awalan `CVE-Ln`:
  CVE-L0, CVE-L4, CVE-L6.
- Saat membahas tumpukan verifikasi Verum (stratifikasi utama
  halaman ini), beri awalan `Verum-Ln`: Verum-L0,
  Verum-L4 (cocok dengan CVE-L4 berdasarkan nama).
- Saat membahas organisasi internal ATS-V (sublapisan
  di dalam Verum-L4 = CVE-L4), beri awalan `ATS-V-Ln`: ATS-V-L0,
  ATS-V-L4.

Dokumentasi yang mencampurkan konvensi tanpa awalan menjadi kandidat
bagi pemeriksaan higienitas-artikulasi L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
dalam pita higienitas-artikulasi CVE (`CveAh`).

## 13. Rujukan silang {#13-cross-references}

Penanda relasi mengikuti konvensi yang diperkenalkan pada
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [Ikhtisar CVE](./overview.md) — hukum arsitektural
  CVE universal.
- *frame:* [Tiga sumbu](./three-axes.md) — sumbu C/V/E yang
  diorganisasikan oleh stratifikasi ini.
- *refinement:* [Tujuh konfigurasi](./seven-configurations.md)
  — tabel kebenaran yang mengkhususkan sumbu yang sama.
- *refinement:* [Tujuh simbol kanonis](./seven-symbols.md)
  — taksonomi glif yang mengkhususkan sumbu yang sama.
- *specialisation:* [Higienitas artikulasi](./articulation-hygiene.md)
  — disiplin pelarangan register CVE-L6 pada lapisan teratas.
- *operationalisation:* [Protokol audit](../audit-protocol.md)
  — pelaksana gerbang yang menggabungkan diagnostik lintas lapisan.
