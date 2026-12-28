---
sidebar_position: 7
title: "CVE — kronik revisi arsitektural"
description: "Kronik aplikasi-diri §20.4 — bagaimana spesifikasi arsitektur-CVE berevolusi di bawah kritik, bagaimana cacat didaftarkan, dan bagaimana revisi mendarat pada L4 atau L2 sesuai cakupan."
slug: "/id/docs/architecture-types/cve/architectural-revisions"
locale: "id"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — kronik revisi arsitektural {#cve-architectural-revisions-chronicle}

## Aplikasi-diri CVE dokumen {#document-cve-declarations}

Halaman ini bersifat aplikasi-diri L4 menurut konstruksinya: halaman ini
mendokumentasikan prosedur bagaimana hukum arsitektural CVE-L4 berevolusi,
dan prosedur tersebut beroperasi pada dokumen ini sendiri.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // every defect record carries §3 schema
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema (§1 dari kronik ini sendiri membuktikan
ketertutupan CVE dari artefak kronik — lihat §1 di bawah). Deklarasi
`self_reference` tidak bernilai `Maybe.None` karena dokumen ini **adalah**
titik tetap dari operator tersebut di bawah dirinya sendiri.

Suatu hukum arsitektural CVE-L4 tanpa mekanisme revisi yang eksplisit
akan menjadi dogma secepat sistem pengetahuan induknya berevolusi.
Untuk mencegah pembekuan, arsitektur-CVE membawa **prosedur revisi
eksplisit** pada CVE-L4, yang simetris dengan kronik audit pada
CVE-L5 (sesuai [tujuh lapisan](./seven-layers.md)) tetapi beroperasi
pada hukum arsitektural itu sendiri. Cacat didaftarkan terhadap
arsitektur, diklasifikasikan menurut jenisnya, dan diselesaikan pada
stratum yang sesuai:

- **Revisi-L4** — memodifikasi hukum arsitektural itu sendiri
  (menulis ulang bagian, menambahkan primitif penjelas, menyatakan
  ulang sumbu-sumbu).
- **Penyempurnaan-L2** — menyempurnakan lapisan metodologi penerapan
  tanpa menyentuh hukum arsitektural (menambahkan pemeriksaan antipola,
  pelepasan kernel, pin lintas sisi, atau menyempurnakan kriteria
  spesifik-domain untuk suatu sumbu).

Halaman ini mendokumentasikan struktur kronik, rekaman
`ArchitecturalDefect` di sisi Verum yang mengoperasionalkannya,
aplikasi-diri pada revisi pertama (tujuh cacat dari arsitektur
sebelumnya, seluruhnya diselesaikan pada L4 — lihat §4 di bawah),
dan revisi kedua (operasionalisasi higienitas artikulasi §16 sebagai
properti terdeklarasi bertipe, menutup
[invarian terbuka 4](#open-invariant-4) — lihat §7 di bawah).

## 1. Kronik sebagai artefak tertutup-CVE {#1-the-chronicle-as-a-cve-closed-artefact}

Kronik revisi arsitektural itu sendiri tunduk pada ketertutupan CVE:

- **K (Konstruktif)** — format rekaman terspesifikasi sepenuhnya
  (lihat §3 di bawah) dan dicerminkan dalam rekaman
  `ArchitecturalDefect` di sisi Verum.
- **V (Dapat Diverifikasi)** — setiap revisi yang terdaftar divalidasi
  terhadap tiga kriteria penopang utama dari swa-audit hukum
  arsitektural:
  1. **Produktivitas.** Apakah penerapan prinsip tersebut menghasilkan
     artefak yang lolos audit-CVE? Jika korpus yang dibangun sesuai CVE
     secara sistematis menghasilkan artefak berstatus matang `[T]`,
     prinsip tersebut menunjukkan produktivitas. Jika sistem yang
     menyatakan kesetiaan pada CVE justru dipenuhi pelanggar `[I]`,
     prinsip tersebut sebenarnya tidak diterapkan atau terspesifikasi
     dengan buruk.
  2. **Antifragilitas terhadap kritik.** Serangkaian audit independen
     dan upaya penyangkalan yang tercatat dalam kronik ini harus
     meninggalkan arsitektur tersebut tetap utuh atau disempurnakan
     tanpa menghancurkan inti penopang utamanya. Jika setiap kritik
     menghancurkan bagian substansial, prinsip tersebut tidak stabil.
  3. **Minimalitas stratifikasi.** Tujuh lapisan dan tiga sumbu harus
     memberikan pemisahan artefak yang bersih tanpa kebocoran
     antarlapisan. Jika cacat secara sistematis gagal dilokalisasi
     pada satu lapisan tunggal, prinsip tersebut mengandung kategori
     yang redundan atau hilang.
- **E (Dapat Dieksekusi)** — prosedur penyelesaian dapat dieksekusi
  melalui pengiriman meta-metodologis L3: cacat yang diklasifikasikan
  sebagai revisi-L4 memodifikasi hukum arsitektural; cacat yang
  diklasifikasikan sebagai penyempurnaan-L2 memodifikasi lapisan
  metodologi tanpa menyentuh L4. Daftar
  [`AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  di sisi Verum (`core.architecture.anti_patterns.AntiPatternCode`)
  dan rekaman [`ArchitecturalDefect`](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) menjadikan
  prosedur ini dapat ditangani oleh mesin.

Hal ini menutup rekursi hukum arsitektural: evolusinya diatur oleh
dirinya sendiri, tanpa merujuk pada otoritas eksternal.

Verifikasi hukum arsitektural berada pada stratum yang berbeda dari
verifikasi teorema tingkat-objek. Klaim tingkat-objek (teorema,
program, undang-undang) tunduk pada ketertutupan-CVE⁺ penuh. Hukum
arsitektural — hukum yang **menjadi acuan** pengukuran ketertutupan
artefak lain — tunduk pada **verifikasi operasional**, bukan
verifikasi formal: yakni kriteria 1–3 di atas. Ini bukanlah
pengecualian atau celah; ini adalah **swatokalisasi** yang tepat
dari arsitektur pada lapisannya sendiri (L4). Di dalam L4 berlaku
kriteria kematangan yang berbeda: produktivitas operasional,
invariansi-alat, serta kemampuan menghasilkan sistem yang matang.
Arsitektur CVE memenuhi kriteria ini.

Verifikasi operasional semacam itu lazim bagi hukum arsitektural
(misalnya, ISO/IEC/IEEE 15288 diverifikasi melalui praktik industri,
bukan melalui teorema). Formalisasi CVE di masa depan sebagai
teorema-L0 dalam meta-kategori yang cukup kaya tetap dimungkinkan
(sebuah pernyataan teori-kategori tentang morfisma antar-kategori
artefak pengetahuan). Formalisasi semacam itu akan mengangkat CVE
dari L4 ke L0 dalam sistem yang lebih kaya tanpa mencabut perannya
sebagai L4 dalam sistem asal. Ini merupakan pola yang umum:
meta-klaim dari satu sistem menjadi objek dalam sistem yang lebih kaya.

## 2. Klasifikasi jenis cacat {#defect-kinds}

Setiap cacat yang terdaftar membawa salah satu dari empat jenis kanonik
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Jenis | Varian | Semantik |
|---|---|---|
| **Penolakan palsu** | `DefectKind.FalseRejection` | Prinsip secara sistematis menolak artefak yang terbukti matang dan tahan lama dalam praktik. Bukti bahwa predikat prinsip terlalu ketat. |
| **Penerimaan palsu** | `DefectKind.FalseAcceptance` | Prinsip secara sistematis meloloskan artefak ke status matang yang kemudian terbukti tidak stabil. Bukti bahwa predikat prinsip terlalu longgar. |
| **Kebocoran antarlapisan** | `DefectKind.InterLayerLeak` | Cacat yang tidak dapat dilokalisasi pada satu lapisan dalam stratifikasi tujuh lapisan — bukti bahwa stratifikasi saat ini terlalu kasar, terlalu halus, atau salah dipartisi. |
| **Lainnya** | `DefectKind.OtherDefect(reason)` | Cacat di luar tiga jenis kanonik; membawa deskripsi bebas untuk triase. |

Jenis tersebut menentukan jalur penyelesaiannya. Cacat penolakan palsu
dan penerimaan palsu biasanya diselesaikan pada L4 (predikatnya keliru);
cacat kebocoran antarlapisan biasanya diselesaikan pada L2 (pembacaan
lapisan metodologi atas batas lapisan keliru) tetapi dapat dieskalasi ke
L4 jika stratifikasi itu sendiri perlu direvisi.

## 3. Rekaman `ArchitecturalDefect` {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // brief identifier
    arch_version: Text,          // architecture version filed against
    submitted_on: Text,          // absolute date (ISO format)
    submitter: Text,             // submitter identifier
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // pointer to a concrete artefact
                                 // demonstrating the defect
    application_context: Text,   // domain and task in which the
                                 // defect manifested
    observed_result: Text,       // what happened
    expected_result: Text,       // what would have been correct
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Padanan di sisi Rust adalah `verum_kernel::arch::ArchitecturalDefect`,
yang dipin oleh `pin_architectural_defect_format` dalam
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. Entri kronik pertama — aplikasi-diri {#first-entry}

Prosedur revisi arsitektur sendiri pertama kali diterapkan pada
arsitektur itu sendiri. Tujuh cacat didaftarkan terhadap revisi
sebelumnya (v0.3) dan diselesaikan melalui kronik ini, menghasilkan
v0.4. Cacat pertama disajikan dalam bentuk rekaman lengkap untuk
mengilustrasikan disiplin tersebut; enam cacat sisanya disajikan dalam
bentuk ringkas (bidang rekaman lengkap sesuai §3 di atas dapat
dipulihkan dari narasi ringkas pada masing-masing kasus).

### Cacat 1 — Kekaburan semantik pada sumbu E {#defect-1-semantic-blur-on-the-e-axis}

**Rekaman (CVE-L4).**

| Bidang | Nilai |
|---|---|
| **Nama singkat** | Kekaburan semantik pada sumbu E |
| **Versi arsitektur** | v0.3 |
| **Jenis** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Artefak saksi** | §2.3 dari revisi sebelumnya; frasa telanjang "representasi yang bekerja" tanpa disambiguasi makna |
| **Konteks penerapan** | Audit-CVE terhadap program yang memiliki riwayat eksekusi tetapi tidak memiliki kesiapan struktural saat ini untuk penempatan ulang |
| **Hasil teramati** | Artefak memperoleh status "tertutup-E" berdasarkan eksekusi masa lalu, padahal dalam bentuknya saat ini tidak dapat ditempatkan — sumbu E formal tidak mencerminkan keadaan operasional aktual |
| **Hasil diharapkan** | Sumbu E menuntut **kesiapan struktural untuk penempatan**, berbeda dari fakta eksekusi saat ini dan dari kronik penggunaan masa lalu |
| **Resolusi diusulkan** | `Resolution.L4Revision` — memperkenalkan disambiguasi tiga-makna secara eksplisit, menetapkan `StructuralReadiness` sebagai pembacaan kanonik E |
| **Resolusi diterapkan** | Bagian baru yang mendisambiguasi `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; perambatan ke pernyataan prinsip, aturan penentu, format rekaman audit, dan hasil utama; tipe baru `ExecutabilitySense` pada kedua sisi; pin kesahihan `executability_sense_canonical_unique` menegakkan satu pembacaan kanonik tunggal; memastikan ketiga makna tersebut tidak dapat tertukar secara diam-diam saat audit |

**Operasionalisasi (CVE-L0).**

- tipe jumlah [`ExecutabilitySense`](./three-axes.md#three-senses)
  dengan tiga varian dalam `core/architecture/types.vr`;
- pin kesahihan `executability_sense_canonical_unique` dalam
  `core/architecture/types.vr`;
- bidang `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` dalam
  `core/architecture/types.vr`;
- format rekaman audit membawa `e_sense` secara eksplisit.

### Cacat 2 — Ketiadaan penghentian audit {#defect-2-audit-termination-missing}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — elemen operasional yang hilang.

**Saksi.** Aturan penentu dari §3.3 revisi sebelumnya menetapkan
tindakan yang harus diambil terhadap artefak cacat (lengkapi ulang,
turunkan tingkat, hapus) tetapi tidak menetapkan kriteria untuk
menutup prosedur audit itu sendiri.

**Teramati.** Audit-CVE hanyut menjadi pemolesan berkepanjangan
tanpa titik henti — antipola *audit tanpa batas*.

**Resolusi.** `Resolution.L4Revision` — memperkenalkan
[kriteria penghentian audit eksplisit melalui tujuan terdeklarasi](./overview.md#purpose-disclosure):
audit ditutup ketika konfigurasi artefak memenuhi ambang batas yang
dideklarasikan dalam `Purpose`-nya. Format rekaman audit memperoleh
bidang `Purpose` dan `audit_complete?`; aturan penentu memperjelas
bahwa tidak ada satu pun dari ketiga tindakan tersebut yang berlaku
ketika tujuan telah terpenuhi ([resolusi keempat](./seven-configurations.md#deciding-rule):
pelestarian tanpa perubahan).

**Operasionalisasi (CVE-L0).**

- tipe baru `Purpose`, `CveThresholdK`, `CveThresholdV`, dan
  `CveThresholdE` dalam `core/architecture/types.vr` dan
  `crates/verum_kernel/src/arch.rs`;
- bidang `ShapeDeclarations.purpose: Maybe<Purpose>` dalam
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  terpicu pada tingkat keparahan `Error` pada setiap cog
  `strict: true` tanpa `Purpose` terdeklarasi — predikat
  `check_boundless_audit` dalam
  `crates/verum_kernel/src/arch_anti_pattern.rs` (saat ini memeriksa
  `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` diurai dan disimpan pada
  `ShapeDeclarations` untuk konsumen audit hilir).

### Cacat 3 — Universalisme kognitif-metodologis implisit {#defect-3-implicit-cognitive-methodological-universalism}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.FalseRejection` — prinsip secara sistematis
menolak artefak matang di zona di luar artikulabilitas analitik
(pengalaman hidup seorang empu, gaya idiosinkratik, praktik
holistik-relasional).

**Saksi.** §1 dari revisi sebelumnya tidak mendeklarasikan substratnya
sendiri; ia tampil sebagai aparatus netral-universal tanpa zona
terbatas.

**Teramati.** Artefak di zona penguasaan non-artikulabel secara formal
diklasifikasikan sebagai pelanggar `[I]`, meskipun artefak tersebut
matang dalam substratnya sendiri (modus penilaian kematangan yang
berbeda dari modus analitik-dekomposisional milik CVE).

**Resolusi.** `Resolution.L4Revision` — mendeklarasikan
[substrat analitik-dekomposisional](./overview.md#substrate-disclosure)
secara eksplisit; menegaskan kesetaraan substrat-substrat alternatif;
membatasi zona-CVE pada *kontur yang dapat diartikulasikan* dari
setiap artefak; menjadikan batas
[zona-CVE vs luar-zona-CVE](./overview.md#cve-zone) eksplisit.

**Operasionalisasi (CVE-L0).**

- tipe baru `CognitiveSubstrate` dengan empat varian
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) dalam
  `core/architecture/types.vr` dan
  `crates/verum_kernel/src/arch.rs`;
- bidang `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` dalam
  `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  terpicu pada tingkat keparahan `Error` pada cog `[T]` mode ketat
  tanpa substrat terdeklarasi — predikat `check_implicit_substrate`
  dalam `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Cacat 4 — Ekstrapolasi berlebih Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Saksi.** §4 dari revisi sebelumnya berjudul "Basis formal"
(bukan "penambatan"); bagian itu menyiratkan bahwa CHL merupakan
penambatan universal bagi CVE, alih-alih penambatan yang paling
berkembang di antara beberapa penambatan paralel.

**Teramati.** Domain tanpa formalisasi CHL (teori kontrol, protokol
terdistribusi, desain kelembagaan) secara diam-diam mewarisi semantik
CHL yang tidak mereka penuhi; penambatan spesifik-domain mereka tetap
tidak diakui.

**Resolusi.** `Resolution.L4Revision` — mengganti judul §4 menjadi
"Penambatan formal"; menambahkan §4.5 dengan penambatan domain
paralel (teori otomata, teori kontrol, protokol terdistribusi, sistem
fungsional, desain kelembagaan); membedakan *CVE metodologis*
(sebelum penambatan formal) dari *CVE formal-tertambat* (sesudahnya).

**Operasionalisasi (CVE-L0).**

- tipe baru `FormalAnchoring` dengan tujuh varian dalam
  `core/architecture/types.vr` dan
  `crates/verum_kernel/src/arch.rs`;
- bidang `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` dalam
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  terpicu pada setiap cog `[T]` di bawah fondasi non-CHL
  (`CustomFoundation`) tanpa penambatan terdeklarasi (`Error` dalam
  mode ketat, `Warning` jika tidak) — predikat
  `check_anchoring_overextension` dalam
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Cacat 5 — Garis silsilah yang partikular secara budaya {#defect-5-culturally-particular-lineage}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.FalseRejection` — tidak dirujuknya tradisi
paralel yang matang dalam kerja pengetahuan yang ketat.

**Saksi.** §19 dari revisi sebelumnya mencantumkan lima garis
fondasional Barat tanpa mendeklarasikan lokalisasi budayanya.

**Teramati.** Tradisi paralel (Nyāya India Klasik, kalām/uṣūl al-fiqh
Islam Abad Pertengahan, kodifikasi hukum Tiongkok, analisis konseptual
Buddhis melalui Mādhyamika / Dignāga–Dharmakīrti, silogistik
Helenistik) secara diam-diam dihilangkan dari garis silsilah seolah-olah
tidak ada atau lebih rendah.

**Resolusi.** `Resolution.L4Revision` — menetapkan pilihan tersebut
sebagai konstatasi atas *kesiapan formal saat ini* (garis
matematis-rekayasa Barat tempat CHL mengkristal), bukan preferensi;
mendaftarkan [tradisi paralel](./overview.md#lineage-boundary) sebagai
arah riset terbuka; **tidak** mengklaim keunikan Barat; menyambut
penambatan paralel seiring matangnya formalisasi tradisi-tradisi tersebut.

**Operasionalisasi (CVE-L0).**

- bagian [batas garis silsilah](./overview.md#lineage-boundary)
  mendokumentasikan pilihan tersebut dan arah-arah terbuka;
- varian `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, dicerminkan oleh
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`) mendukung
  penambatan yang didaftarkan pengguna dari tradisi mana pun.

### Cacat 6 — Dogma stratifikasi {#defect-6-stratification-dogma}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Saksi.** §6 dari revisi sebelumnya menyebut tujuh lapisan sebagai
"himpunan minimal", menyiratkan bahwa inilah satu-satunya stratifikasi
yang benar.

**Teramati.** Stratifikasi yang lebih kasar atau lebih halus ditolak
tanpa pemeriksaan; merevisi jumlah lapisan tidak dianggap dapat
diterima.

**Resolusi.** `Resolution.L4Revision` — merumuskan ulang tujuh lapisan
sebagai **himpunan kerja** dengan kemungkinan eksplisit untuk direvisi
melalui kronik ini sendiri apabila pengamatan sistematis menunjukkan
adanya kebocoran antarlapisan atau duplikasi alat. Menjadikan eksplisit
bahwa pilihan ini bersifat operasional, bukan dogmatis.

**Operasionalisasi (CVE-L0).**

- [pengantar tujuh lapisan](./seven-layers.md) membingkai stratifikasi
  tersebut sebagai himpunan kerja;
- kronik merupakan mekanisme kanonik untuk merevisi jumlah lapisan
  apabila beralasan.

### Cacat 7 — Investasi berlebih prediktif dalam spesifikasi praktik masa depan {#defect-7-predictive-over-investment-in-future-practices-specification}

**Rekaman (CVE-L4).**

**Jenis.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Saksi.** §21 dari revisi sebelumnya menggunakan modus indikatif
("AGI X akan memerlukan ketertutupan-CVE Y") yang mengikat validitas
CVE pada terwujudnya skenario tertentu.

**Teramati.** Pembahasan tentang praktik masa depan terbaca sebagai
prediksi; jika suatu skenario gagal terwujud, keberlakuan CVE tampak
tergoyahkan.

**Resolusi.** `Resolution.L4Revision` — menyusun ulang §21 dalam **modus
kondisional**: "jika domain X muncul, ketertutupan-CVE-nya memerlukan Y".
Spesifikasi tersebut berdiri sebagai pernyataan metodologis L3 tentang
apa yang *akan diperlukan* bagi suatu disiplin yang belum ada, bukan
prediksi bahwa disiplin tersebut akan ada.

**Operasionalisasi (CVE-L0).** Tidak ada pada tingkat sistem tipe —
disiplin modus kondisional adalah konvensi penulisan bagi spesifikasi,
bukan predikat yang dapat diperiksa atas kode pengguna. Dilacak sebagai
[invarian terbuka 6](#finding-r6) pada §7 di bawah.

### Putusan ringkasan revisi pertama {#summary-verdict-of-the-first-revision}

Ketujuh cacat tersebut diselesaikan pada **L4 (revisi arsitektural)** —
semuanya menyangkut hukum arsitektural itu sendiri, bukan metodologi
penerapannya pada suatu domain tertentu. **Inti penopang utama** —
ketertutupan rangkap tiga K/V/E, stratifikasi tujuh lapisan, protokol
audit, taksonomi status — dipertahankan tanpa perubahan. Revisi ini
**memperluas kesadaran-diri eksplisit** dokumen tersebut:

- substrat kognitifnya sendiri (analitik-dekomposisional);
- batas penambatan formal (CHL eponim, penambatan paralel diakui);
- lokalisasi budaya garis silsilah (matematis-rekayasa Barat sebagai
  konstatasi, bukan preferensi);
- operasionalitas stratifikasi (tujuh lapisan sebagai himpunan kerja);
- kriteria penghentian audit (tujuan terdeklarasi);
- status modus kondisional bagi spesifikasi antisipatif.

Intinya tidak dibongkar ulang. Ini adalah **demonstrasi publik
pertama** dari kronik revisi arsitektural yang bekerja pada material
arsitektur itu sendiri — peralihan dari aplikasi-diri L4 sebagai
deskripsi menjadi aplikasi-diri L4 sebagai tindakan yang dapat diamati.

Operasionalisasi di sisi Verum atas perbaikan ketujuh cacat ini berada
dalam dua lapisan:

- **Lapisan sistem tipe** — tipe-tipe dalam `core/architecture/types.vr`
  (dicerminkan dalam `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Lapisan antipola** — entri `AP-037`, `AP-038`, `AP-039` dari
  daftar kanonik 46-pola untuk pengungkapan tujuan, substrat, dan
  penambatan (`AP-033`..`AP-036` mencakup higienitas sitasi, pematangan
  hipotesis, interpretasi dalam korpus matang, dan peniruan pengamat,
  sedangkan `AP-040` menutup invarian terbuka 4 pada §7 di bawah).

## 5. Bagaimana cacat baru didaftarkan {#5-how-a-new-defect-gets-registered}

Prosedurnya mencerminkan spesifikasi §20.4:

1. **Amati.** Seorang peninjau atau peneliti eksternal menunjukkan
   kasus di mana prinsip arsitektur (a) secara sistematis menolak
   artefak yang terbukti matang dalam praktik, (b) meloloskan ke
   status matang artefak yang kemudian terbukti tidak stabil, atau
   (c) menghasilkan kebocoran antarlapisan yang tidak terselesaikan
   oleh stratifikasi saat ini.
2. **Dokumentasikan.** Isi rekaman `ArchitecturalDefect` dengan
   artefak saksi, konteks penerapan, hasil teramati, dan hasil yang
   diharapkan.
3. **Triase.** Tinjauan meta-metodologis L3 mengklasifikasikan cacat
   tersebut: apakah ia terletak pada hukum arsitektural itu sendiri
   (diperlukan revisi-L4) atau pada metodologi penerapannya
   (penyempurnaan-L2 sudah memadai)? Bidang `proposed_resolution`
   menangkap putusan tersebut.
4. **Selesaikan.** Revisi-L4 mendarat pada versi publik baru dokumen
   arsitektur. Penyempurnaan-L2 mendarat pada lapisan metodologi
   (dokumentasi `architecture-types/*.md` di situs ini, predikat
   `check_*` pada `verum_kernel`, dsb.) tanpa menyentuh teks
   spesifikasi.
5. **Pin.** Setiap resolusi dipin oleh uji pin lintas sisi
   (kernel ↔ Verum) yang mencegah pergeseran diam-diam antara teks
   arsitektur dan implementasi operasionalnya.

## 6. Aplikasi-diri — kronik dari kronik {#6-self-application-the-chronicle-s-chronicle}

Kronik revisi arsitektural itu sendiri adalah artefak arsitektural
yang tunduk pada evolusi. Uji lintas sisi
[`pin_architectural_defect_format`](../cross-side-pin.md)
memverifikasi bahwa format kanonik tetap stabil lintas versi;
format itu sendiri dapat direvisi pada L4 tetapi hanya melalui entri
kronik yang terdokumentasi.

Hal ini menutup rekursi: mekanisme evolusi arsitektur berevolusi
melalui dirinya sendiri, dengan prosedur terdokumentasi, tanpa otoritas
eksternal. Sifat emergen yang dihasilkan adalah **antifragilitas
terhadap kritik** — setiap audit yang dipublikasikan, setiap analisis
serangan adversarial, setiap tinjauan eksternal mengalir kembali ke
dalam kronik dan memperkuat arsitektur alih-alih menggantikannya.

## 7. Invarian terbuka dan keterbatasan yang diakui {#7-open-invariants}

Prosedur revisi arsitektural beroperasi atas serangkaian
**invarian terbuka** yang terlacak — keterbatasan eksplisit dan
temuan terselesaikan yang dicatat bersama rumusan saat ini, masing-masing
dengan disposisi konkretnya.

### Invarian terbuka 1 — perumusan sumbu V Postulat `[P]` {#open-invariant-1}

Spesifikasi §3.5 mendeskripsikan `[P]` sebagai "C diterima, V absen,
E diterima", sedangkan pembacaan operasionalnya (dicerminkan dalam
`Lifecycle.Postulate(citation)` /
`verum_kernel::arch::Lifecycle::Postulate` dan ditampilkan pada
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
memperlakukan sumbu V sebagai **didelegasikan ke basis tepercaya eksternal**,
bukan absen. Kedua pembacaan sepakat secara operasional — sitasi
ADALAH V eksternal — sementara perumusannya berbeda antara "absen
secara internal" dan "eksternal". **Resolusi:** dokumentasi menggunakan
"V eksternal" secara konsisten; semantik operasionalnya tidak ambigu.

### Invarian terbuka 2 — sumbu E Definisi "dapat dieksekusi secara trivial" {#open-invariant-2}

Spesifikasi §3.5 mendeskripsikan `[D]` sebagai "E hadir";
`seven-symbols.md` merumuskannya sebagai "dapat dieksekusi dalam arti
trivial — definisi mereduksi ke dirinya sendiri". Keduanya setara:
saksi E dari sebuah definisi adalah tipe itu sendiri. **Resolusi:**
konsisten di seluruh spesifikasi dan implementasi; tidak ada cacat.

### Invarian terbuka 3 — perumusan klaim universal vs zona terbatas-substrat {#open-invariant-3}

Spesifikasi §22 mendeklarasikan CVE sebagai "hukum arsitektural
universal bagi rekayasa pengetahuan"; spesifikasi §1.5 membatasi
zona-CVE pada substrat analitik-dekomposisional. **Resolusi:**
"universal" dalam spesifikasi §22 dibaca sebagai "berlaku bagi setiap
artefak yang menerima artikulasi eksplisit"; penguasaan non-artikulabel
berada di luar zona-CVE menurut konstruksinya. Batas tersebut
dioperasionalkan oleh
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
dan diungkapkan melalui
[pengungkapan substrat](./overview.md#substrate-disclosure). Tidak ada
cacat; pembatasannya eksplisit.

### Invarian terbuka 4 — disiplin referensi-diri higienitas artikulasi (terselesaikan) {#open-invariant-4}

**Latar belakang:** Spesifikasi §16 memformalkan "jangan pernah self-X,
selalu operator + titik tetap" sebagai aturan higienitas artikulasi.
Semula, `AP-006 RegisterMixing` dan `AP-036 ObserverImpersonation`
mencakup tabrakan register, tanpa pemeriksaan khusus yang terpicu
pada `Shape` berreferensi-diri yang menanggalkan saksi operator.

**Resolusi:** Invarian terbuka 4 ditutup oleh tipe kelas-pertama dan
antipola khusus di kedua sisi:

1. **`FixpointClass`** — pengklasifikasi sifat universal dari sebuah
   teorema titik tetap, yakni rekaman
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   dengan tiga tipe jumlah komponen (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) dan empat konstruktor cerdas
   (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`). Lihat
   [higienitas artikulasi §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — rekaman `{ operator, fixed_point,
   fixpoint_class }` yang mengemas pasangan operator + titik tetap
   sebagai properti terdeklarasi kelas-pertama.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — mengemas saksi tersebut bersama `purpose`, `substrate`,
   `anchoring`, dan `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — predikat kernel
   (`check_self_reference_without_operator`) yang terpicu (`Error` dalam
   mode ketat, `Warning` jika tidak) ketika `ctx.self_module_path`
   disediakan dan `Shape` cog menunjukkan pola self-X (`self_path`
   dalam `composes_with`, tag sumber daya `Read`/`Write`, atau tag
   `CustomCapability` dalam `exposes`/`requires`) sementara
   `declarations.self_reference` bernilai `Maybe.None`. (Ketika
   `ctx.self_module_path` kosong, predikat mengembalikan `None`;
   penghubungan `self_module_path` dalam `phase_ats_v`,
   `verum arch check`, dan `verum audit --arch-corpus` dilacak secara
   terpisah dari predikat kernel dan probe.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   jembatan pelepasan-kernel dalam `core/architecture/anti_patterns.vr`.

Penutupan ini mengangkat §16 dari protokol tinjauan informal menjadi
properti arsitektural L4 bertipe di dalam katalog kernel dan rangkaian
probe. Lihat:

- entri [`AP-040`](../anti-patterns/articulation.md#ap-040) untuk
  predikat, cakupan deteksi, dan resep pemulihannya.
- [Higienitas artikulasi §8](./articulation-hygiene.md#self-reference-spec)
  untuk disiplin operator+titik-tetap dan contoh kerja.
- Sisi kernel: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` dan
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Pin lintas sisi: `pin_fixpoint_class_four_canonical` dan
  `pin_self_reference_witness_format` dalam
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Invarian terbuka 5 — keterulangan regenerasi L5 tanpa predikat eksplisit {#open-invariant-5}

Spesifikasi §6.6 mencantumkan "keterulangan regenerasi" (korpus dapat
dipulihkan dari primitif + aturan inferensi) sebagai properti L5
penopang utama. `verum audit --bundle` memancarkan diagnostik eksekusi
(`l4_load_bearing: false`) dan tidak mengevaluasi predikat untuk
**keterulangan regenerasi seluruh korpus**. **Resolusi:** ditangguhkan.
Mengonversi keterulangan regenerasi menjadi predikat yang dapat
dieksekusi memerlukan penetapan himpunan primitif dan aturan inferensi
secara tidak ambigu; hal ini tetap dilacak sebagai
`ArchitecturalDefect` dengan `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
dan `proposed_resolution: Resolution.L2Refinement`.

### Invarian terbuka 6 — konvensi skenario bermodus kondisional {#finding-r6}

Spesifikasi §21 menggunakan modus kondisional sesuai Cacat 7 di atas
("jika domain X muncul, ketertutupan-CVE-nya memerlukan Y"). Kompilator
tidak menegakkan modus gramatikal pada dokumentasi prosa; penulis yang
menuliskan prediksi indikatif melanggar konvensi penulisan spesifikasi
tanpa memicu antipola. **Resolusi:** disengaja. Disiplin modus
kondisional §21 adalah konvensi editorial bagi spesifikasi, bukan
predikat arsitektural yang dapat diperiksa atas kode pengguna.

Keenam butir ini membentuk **permukaan invarian terbuka** dari
arsitektur. Sistem pengetahuan yang matang memelihara kronik
eksplisit atas serangan, cacat, dan tanggapan — secara seragam merupakan
instans dari satu prinsip: **tetapkan riwayat kritik terhadap artefak
beserta tanggapannya**.

## 8. Rujukan silang {#8-cross-references}

Penanda relasi sesuai konvensi yang diperkenalkan pada
[tiga sumbu §5](./three-axes.md#5-cross-references):

- *bingkai:* [Ikhtisar CVE](./overview.md) — hukum arsitektural CVE
  universal (halaman ini mencatat kronik evolusinya).
- *penyempurnaan:* [Higienitas artikulasi](./articulation-hygiene.md)
  — disiplin larangan-register L6 yang dioperasionalkan oleh pita
  CVE-AH.
- *operasionalisasi:* [Katalog antipola — pita higienitas artikulasi CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — delapan antipola konkret yang mengimplementasikan primitif
  penopang utama arsitektur (higienitas sitasi, pematangan hipotesis,
  interpretasi dalam korpus matang, peniruan pengamat, audit tanpa
  batas, substrat implisit, ekstensi berlebih penambatan,
  referensi-diri tanpa operator+titik-tetap).
- *operasionalisasi:* [Pemodelan ancaman adversarial — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — penutupan vektor serangan terhadap primitif CVE-AH.
- *pin:* [Disiplin pin lintas sisi](../cross-side-pin.md) — invarian
  yang menjaga keselarasan antara spesifikasi, permukaan Verum, dan
  implementasi kernel.
