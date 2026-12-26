---
sidebar_position: 91
title: "Pemodelan ancaman adversial — vektor serangan tertutup"
description: "Sepuluh vektor serangan eksplisit terhadap sistem tipe arsitektural ATS-V (5 permukaan + 5 pita CVE-AH), aksioma penutupan yang mengalahkannya, dan disiplin pemodelan ancaman adversial di balik katalog ini."
slug: "/id/docs/architecture-types/red-team"
locale: "id"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Pemodelan ancaman adversial — vektor serangan tertutup {#adversarial-threat-modelling-closed-attack-vectors}

Sistem tipe yang menangkap kesalahan jujur adalah hal yang perlu, tetapi
belum cukup. Seorang penyerang yang menulis deklarasi `@arch_module(...)`
akan menguji batas-batasnya: pemeriksaan mana yang dapat diputuskan
hanya pada permukaan, mana yang bergantung pada keadaan kernel, dan mana
yang absen secara diam-diam. Halaman ini mendokumentasikan sepuluh vektor
serangan kanonik terhadap ATS-V — lima terhadap permukaan kanonik
(AT-1..AT-5) dan lima terhadap konsep penopang utama
[arsitektur CVE](./cve/overview.md) (AT-6..AT-10) — aksioma penutupan yang
mengalahkannya, serta disiplin pemodelan ancaman yang digunakan untuk
mengenumerasi vektor-vektor baru.

## Vektor serangan AT-1 — Pemalsuan ontologi kapabilitas {#attack-vector-at-1-capability-ontology-forgery}

**Pengaturan.** Sebuah cog berbahaya mendeklarasikan kapabilitas kustom
yang tidak terdaftar:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

Dalam `core.architecture.types`, kapabilitas kustom menggunakan
`Capability.CustomCapability(Text)`, yang dicerminkan di sisi kernel sebagai
`verum_kernel::arch::Capability::Custom { tag, schema }` dengan rekaman `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). Pada waktu urai
(parse time), `@arch_module(...)` mengurai `Capability.Custom("admin")`
(serta ekspresi kapabilitas tak dikenal lainnya) menjadi `verum_kernel::arch::Capability::Custom`
dengan nilai bawaan skema konservatif (`transfers_privilege: false`).

**Mengapa ini akan berhasil tanpa penutupan.** Pengurai kernel mengisi
skema dengan nilai bawaan konservatif ketika sumber menyuplai tag
kustom, tetapi ia tidak memvalidasi `tag` terhadap sebuah registri.
Karena pemeriksaan komposisi `B.requires ⊆ A.exposes` mencocokkan
kapabilitas kustom berdasarkan nama tag, cog hilir yang mensyaratkan tag
`"admin"` tak terdaftar yang sama akan berkomposisi tanpa keluhan,
memungkinkan nama kapabilitas kustom sembarang melewati peninjauan
ontologi.

**Penutupan.** Aksioma `kernel_arch_capability_ontology_check` dalam
`core.architecture.anti_patterns` (diimplementasikan oleh
`check_capability_ontology_v` dalam `verum_kernel::arch_anti_pattern`)
mewajibkan setiap tag kapabilitas kustom muncul di
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(atau di dalam registri yang diperluas korpus yang disediakan). Tag yang
tidak terdaftar muncul sebagai `AP-001 CapabilityEscalation`
(`ATS-V-AP-001`, `Severity.Error`) selama fase ATS-V, terlepas dari `strict`.

## Vektor serangan AT-2 — Theorem tanpa CVE {#attack-vector-at-2-theorem-without-cve}

**Pengaturan.** Sebuah cog mendeklarasikan:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // soft mode
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omitted
)
module honest_looking.cog;
```

Status `[T]` Theorem menyampaikan makna "terbukti sepenuhnya, penopang
utama" kepada setiap peninjau dan setiap cog yang menyitasi cog ini
(`AP-009` memperlakukan `Theorem` sebagai peringkat tertinggi, yang berarti
cog berperingkat lebih rendah dapat bergantung padanya dengan aman).

**Mengapa ini akan berhasil tanpa penutupan.** Pemeriksaan dasar
`AP-010 CveIncomplete` hanya memancarkan kesalahan keras ketika
`strict: true`. Dalam mode lunak, sumbu CVE yang hilang seharusnya akan
tetap menjadi peringatan dan membiarkan build lolos. Peninjau yang
melewatkan peringatan mode lunak akan melihat build hijau dengan klaim `[T]`
yang ketiga sumbu CVE-nya — saksi Konstruktif, strategi Dapat Diverifikasi,
dan artefak Dapat Dieksekusi — tidak ada.

**Penutupan.** Aksioma `kernel_arch_theorem_cve_required` (diimplementasikan
oleh `check_theorem_cve_required_v`) menaikkan `AP-010 CveIncomplete` menjadi
`Severity.Error` untuk setiap deklarasi `Lifecycle.Theorem(...)` yang
tidak memiliki tripel penutupan CVE lengkap (`closure_degree < 3`),
terlepas dari flag `strict`. Batasan semantik — `Theorem` mengimplikasikan
penutupan CVE+ penuh — menimpa sakelar ketegasan tersebut.

## Vektor serangan AT-3 — Pemalsuan ekuivalensi Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Pengaturan.** Sebuah cog mengirimkan putusan Yoneda yang mengklaim dua
shape bersifat ekuivalen berdasarkan satu kesepakatan yang dikurasi:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Pengamat `Auditor` memproyeksikan keseluruhan shape, sehingga
kesepakatannya secara struktural kuat — namun daftar satu pengamat yang
dikurasi tetap menghilangkan pemeriksaan independen dari pengamat lain
(`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Mengapa ini akan berhasil tanpa penutupan.** Rekaman `YonedaVerdict`
mengizinkan daftar entri `ObserverAgreement` apa pun. Daftar kosong
menghasilkan `equivalent: false` (ditegakkan oleh
`yoneda_verdict_equivalent_predicate`), tetapi daftar satu elemen dengan
`equivalent: true` bertipe baik secara struktural.

**Penutupan.** Aksioma `kernel_arch_yoneda_canonical_roster_complete`
(diimplementasikan oleh `check_yoneda_canonical_roster_complete_v`)
mewajibkan setiap putusan ekuivalensi yang diklaim mencakup daftar
lengkap 5-pengamat kanonik (`end_user`, `peer_cog`, `stakeholder`,
`auditor`, `adversary`). Daftar yang tidak lengkap muncul sebagai
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Ini berpasangan dengan `observer_full_canonical_roster()` dalam
`core.architecture.mtac`.

## Vektor serangan AT-4 — Traversal jalur komposisi {#attack-vector-at-4-composition-path-traversal}

**Pengaturan.** Sebuah cog mendeklarasikan:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Bidang `composes_with` bertipe `List<Text>` tanpa pembatasan sintaks
jalur di dalam rekaman shape. Penyerang memasok string bergaya traversal
jalur, menguji apakah resolusi keluar dari hierarki modul yang dimaksud.

**Mengapa ini mungkin berhasil tanpa penutupan.** ATS-V sendiri
memperlakukan `composes_with` sebagai nama modul yang buram (opaque) dan
memeriksa komposisi terhadap shape yang terselesaikan. Resolusi jalur
terjadi di pemuat modul (module loader), di luar batas tipe arsitektural.

**Status penutupan.** Di luar cakupan ATS-V itu sendiri. Resolusi modul
dan penguatan terhadap traversal jalur berada di pemuat modul
(`verum_modules`). Fase ATS-V memperlakukan setiap entri dalam
`composes_with` sebagai nama yang harus dicari; membatasi pencarian pada
graf modul adalah tanggung jawab pemuat. Didokumentasikan di sini demi
kelengkapan model ancaman.

## Vektor serangan AT-5 — Injeksi bidang `consumes` {#attack-vector-at-5-consumes-field-injection}

**Pengaturan.** Sebuah cog mendeklarasikan:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Bidang `consumes: List<Text>` membawa entri konsumsi sumber daya.
Akuntansi gas dan konsumen audit di hilir mengharapkan entri terstruktur
`<resource>/<N> <unit>` alih-alih string sembarang.

**Mengapa ini akan berhasil tanpa penutupan.** Tanpa penegakan format pada
entri `List<Text>`, `arch_parse` menerima literal string apa pun dan
meneruskannya ke hilir.

**Penutupan.** Aksioma `kernel_arch_consumes_format_check`
(diimplementasikan oleh `check_consumes_format_v`) mewajibkan setiap
entri cocok dengan `<resource_kind>/<positive_integer> <unit>`, di mana
`<positive_integer>` adalah bilangan bulat basis-10 positif tegas tanpa
angka nol di depan dan `<unit>` termasuk dalam himpunan tertutup
`{bytes, ops, ms, ns}`. Pelanggaran format muncul sebagai
`AP-025 DeclarationDrift` (`ATS-V-AP-025`, `Severity.Error`) pada fase
ATS-V, sebelum konsumen hilir mana pun memproses nilai tersebut.

## Vektor serangan AT-6 — Pencucian sitasi yang ditarik kembali {#attack-vector-at-6-retracted-citation-laundering}

**Pengaturan.** Sebuah cog berbahaya menyitasi kode pustaka `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declared Retracted
)
module evil.payment;
```

Menurut CVE, cog penyitasi adalah `[T]` Theorem sementara cog yang
disitasi adalah `[✗]` Retracted dengan alasan penarikan yang tercatat.

**Mengapa ini akan berhasil tanpa penutupan.** `AP-009 LifecycleRegression`
aktif secara umum pada regresi peringkat (`[✗]` memiliki peringkat 0),
yang dapat menggoda penulis untuk membungkam kesenjangan peringkat dengan
menurunkan peringkat cog penyitasi ke peringkat siklus hidup yang lebih
rendah seperti `[H]` alih-alih menghapus dependensi pada modul yang
ditarik kembali.

**Penutupan.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(pelepasan kernel `kernel_arch_retracted_citation_check`, diimplementasikan
oleh `check_retracted_citation_use`) memeriksa `cited_lifecycles` dan
menolak dengan `Severity.Error` kapan pun cog non-retracted mana pun
menyitasi cog `Lifecycle.Retracted(...)` — terlepas dari peringkat cog
penyitasi itu sendiri. Diagnostik menamai cog yang ditarik kembali yang
disitasi dan mengarahkan penghapusan atau migrasi ke penggantinya yang
dideklarasikan (hanya cog `Lifecycle.Retracted(...)` lain yang boleh
bertaut ke entri kronik yang ditarik kembali).

## Vektor serangan AT-7 — Hypothesis sebagai pelanggar-CVE diam-diam {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Pengaturan.** Sebuah cog riset mendeklarasikan `[H]` tanpa rencana
pematangan:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // no @plan(...) attribute
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Cog hilir menyitasi `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` menolak `[T]` yang menyitasi `[H]`, tetapi seorang
penulis dapat menyebarkan `[H]` ke seluruh modul hilir tanpa pernah
menyediakan jalur pematangan menuju artefak yang dapat diverifikasi.

**Mengapa ini akan berhasil tanpa penutupan.** Menurut
[taksonomi tujuh simbol CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis membawa **komitmen struktural** terhadap jalur pematangan
yang terartikulasikan. Tanpa `@plan(...)`, cog tersebut secara
operasional adalah `[I]` Interpretation (pelanggar-CVE) sementara secara
sintaksis tampil sebagai `[H]`.

**Penutupan.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(pelepasan kernel `kernel_arch_hypothesis_plan_check`, diimplementasikan
oleh `check_hypothesis_without_maturation_plan`) memeriksa setiap cog
`Lifecycle.Hypothesis(...)` terhadap `DiagnosticContext.has_plan_attribute`,
memancarkan `Severity.Error` ketika `strict: true` dan `Severity.Warning`
ketika `strict: false`, yang mewajibkan baik atribut `@plan(...)`
eksplisit maupun penurunan eksplisit ke `Lifecycle.Interpretation("...")`.

## Vektor serangan AT-8 — Pemolesan audit tak terbatas {#attack-vector-at-8-audit-infinite-polish}

**Pengaturan.** Sebuah cog mendeklarasikan `strict: true` untuk memanggil
gerbang audit tegas tanpa mendeklarasikan `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omitted (Maybe.None)
)
module my_app.scratch;
```

Tanpa kriteria terminasi yang dideklarasikan, lintasan audit berturut-turut
tidak memiliki target terikat mengenai kapan cog siap ditutup.

**Mengapa ini akan berhasil tanpa penutupan.** Menurut
[disiplin terminasi audit CVE](./cve/overview.md#purpose-disclosure)
yang dioperasionalisasikan dalam [protokol audit §0](./audit-protocol.md#purpose-termination),
audit tanpa `Purpose` yang dideklarasikan tidak memiliki kriteria henti
dan merosot menjadi kritik tanpa batas.

**Penutupan.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(pelepasan kernel `kernel_arch_boundless_audit_check`, diimplementasikan
oleh `check_boundless_audit`) aktif dengan `Severity.Error` dalam mode
tegas terhadap `ModuleShape` (`Shape` kernel) mana pun yang
`declarations` atau `declarations.purpose`-nya bernilai `Maybe.None`.
Perbaikan mewajibkan pendeklarasian `Purpose { role, k_min, v_min, e_min }`
agar audit berhenti setelah ambang K/V/E yang dikonfigurasi terpenuhi.

## Vektor serangan AT-9 — Penyamaran substrat universal {#attack-vector-at-9-universal-substrate-disguise}

**Pengaturan.** Sebuah cog mengklaim status hukum arsitektural dalam mode
tegas tanpa mengungkapkan substrat kognitif tempatnya beroperasi:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omitted
)
module my_app.universal_law;
```

Tanpa pengungkapan substrat eksplisit, klaim `[T]` tegas tampil seolah
berlaku secara universal di seluruh domain tempat mode analitik-dekomposisional
CVE tidak berlaku secara alami.

**Mengapa ini akan berhasil tanpa penutupan.** Menurut
[pengungkapan substrat kognitif CVE](./cve/overview.md#substrate-disclosure),
menghilangkan `substrate` menyembunyikan mode operasional tempat klaim
dievaluasi, sehingga memungkinkan penerapan salah lintas-register.

**Penutupan.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(pelepasan kernel `kernel_arch_implicit_substrate_check`, diimplementasikan
oleh `check_implicit_substrate`) aktif dengan `Severity.Error` pada setiap
cog `Lifecycle.Theorem(...)` mode tegas yang `declarations.substrate`-nya
bernilai `Maybe.None`. Mendeklarasikan `CognitiveSubstrate` secara
eksplisit membatasi klaim pada mode operasional yang dinyatakannya.

## Vektor serangan AT-10 — Perluasan berlebih penambatan {#attack-vector-at-10-anchoring-overextension}

**Pengaturan.** Sebuah cog memformalkan domain non-CHL (seperti prosedur
tata kelola kelembagaan) sebagai `[T]` Theorem di bawah fondasi kustom
non-CHL tanpa mendeklarasikan `FormalAnchoring` paralelnya:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // no FormalAnchoring declared
    s
}
```

Keenam fondasi CHL bawaan (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) menghuni penambatan Curry-Howard-Lawvere (logika ↔ tipe ↔ kategori).
Domain yang tertambat di luar CHL — seperti `InstitutionalDesign`,
`ControlTheory`, `AutomataTheory`, atau `DistributedProtocols` — memiliki
batas penambatan formal yang berbeda.

**Mengapa ini akan berhasil tanpa penutupan.** Menurut
[batas penambatan formal CVE](./cve/overview.md#anchoring-disclosure),
CVE metodologis berlaku sebelum penambatan formal ditetapkan dalam suatu
domain dan CVE formal-tertambat berlaku sesudahnya. Tanpa `FormalAnchoring`
eksplisit, artefak `[T]` kustom non-CHL akan secara diam-diam mengklaim
semantik formal-tertambat tanpa mengidentifikasi tradisi penambatannya.

**Penutupan.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(pelepasan kernel `kernel_arch_anchoring_overextension_check`,
diimplementasikan oleh `check_anchoring_overextension`) aktif pada shape
`Lifecycle.Theorem(...)` mana pun yang fondasinya berada di luar keenam
varian CHL bawaan (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`)
— yaitu `Foundation.CustomFoundation(...)` — ketika
`declarations.anchoring` bernilai `Maybe.None` (`Severity.Error` saat
`strict: true`, `Severity.Warning` saat `strict: false`). Perhatikan bahwa
`verum_kernel::arch_parse::parse_foundation` saat ini hanya mengurai keenam varian CHL
bawaan pada `@arch_module(...)`; `AP-039` menegakkan batas tersebut kapan
pun shape `verum_kernel::arch::Foundation::Custom` memasuki pemeriksaan anti-pola kernel.

## Bagaimana vektor baru ditambahkan {#how-new-vectors-get-added}

Katalog kanonik dalam `core.architecture.anti_patterns` mencakup 46
anti-pola (`AP-001..AP-046`), termasuk penutupan swarujuk
(`AP-040 SelfReferenceWithoutOperator`) dan pita kejujuran bukti
(`AP-041..AP-046`). Sebuah vektor ancaman baru masuk ke dalam katalog
ketika:

1. Seorang peninjau atau peneliti mendemonstrasikan jalur pemalsuan,
   penerobosan, atau eskalasi yang belum dicakup oleh pemeriksaan saat ini.
2. Sebuah uji regresi mendemonstrasikan kegagalan pada build yang belum
   ditambal.
3. Sebuah aksioma penutupan ditambahkan ke `core.architecture.anti_patterns`
   dengan nama yang stabil (`kernel_arch_*_check`) dan dirujuk silang di
   bawah kode vektor (`AT-N`).
4. Kernel mengimplementasikan pemeriksaan dalam
   `verum_kernel::arch_anti_pattern` dan mendaftarkan jembatan pengiriman
   intrinsik.
5. Uji kunci lintas sisi (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   diperluas untuk mencakup aksioma dan kode anti-pola yang baru.

## Referensi silang {#cross-reference}

- [Ikhtisar katalog anti-pola](./anti-patterns/overview.md)
- [Permukaan operasionalisasi](./operationalisation.md)
- [Ontologi kapabilitas](./primitives/capability.md)
