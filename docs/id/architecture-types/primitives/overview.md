---
sidebar_position: 1
title: "Delapan Primitif Arsitektural"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — delapan primitif asli Verum yang membentuk dasar ATS-V."
slug: "/id/docs/architecture-types/primitives"
locale: "id"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Primitif Arsitektural {#the-architectural-primitives}

Sistem Tipe Arsitektural untuk Verum (ATS-V) tidak mengimpor konsep
asing. Setiap klaim arsitektural — kapabilitas, batas, siklus hidup,
disiplin komposisi — diekspresikan dalam *sintaks Verum yang sudah ada*:
varian, rekaman, atribut, protokol. Primitif yang tercantum
di bawah ini merupakan kosakata kanoniknya.

Delapan primitif pertama (primitif per-cog) mendeskripsikan intensi
arsitektural satu cog. Yang kesembilan (CVE) adalah cara sebuah cog
mengatestasikan pelepasan (discharge) Konstruktif / Dapat Diverifikasi /
Dapat Dieksekusi miliknya sendiri. Yang kesepuluh (Corpus)
mencakup properti lintas-cog yang tidak dapat diatestasikan oleh satu cog saja.

Halaman ini adalah panduan ringkas. Setiap primitif memiliki dokumen
pendalamannya sendiri yang ditautkan dari tabel; pembaca yang baru mengenal
ATS-V sebaiknya membaca halaman ini secara berurutan, lalu mengikuti
pendalaman sesuai urutan kemunculannya dalam pekerjaan mereka sendiri.

## 1. Sekilas tentang primitif {#1-the-primitives-at-a-glance}

### Primitif per-cog {#per-cog-primitives}

| # | Primitif | Permukaan Verum | Pertanyaan yang dijawab | Pendalaman |
|---|----------|-----------------|-------------------------|------------|
| 1 | **Capability** | `type Capability is …` (varian) | Apa yang boleh *dilakukan* cog ini? | [detail](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (rekaman) | Apa yang melintasi tepi cog, dan bagaimana? | [detail](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Dengan cog rekan mana saja cog ini berkomposisi? | [detail](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (varian) | Pada tahap CVE mana artefak ini berada? | [detail](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (varian) | Profil meta-teoretis mana yang membawa korpus bukti? | [detail](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (varian) | Di mana kode ini dieksekusi? | [detail](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (varian) | Stratum keterterimaan logis mana yang ditempatinya? | [detail](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` kernel) | Pembawa agregat — sebuah `ModuleShape` *adalah* sidik jari arsitektural. | [detail](./shape.md) |

### Primitif atestasi pelepasan (discharge) {#discharge-attestation-primitive}

| # | Primitif | Permukaan Verum | Pertanyaan yang dijawab | Pendalaman |
|---|----------|-----------------|-------------------------|------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Bagaimana cog mengatestasikan pelepasan Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi miliknya? | [detail](./cve.md) |

### Primitif lintas-cog {#cross-cog-primitive}

| # | Primitif | Permukaan Verum | Pertanyaan yang dijawab | Pendalaman |
|---|----------|-----------------|-------------------------|------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Seperti apa *keseluruhan graf cog* secara bersama-sama? | [detail](./corpus.md) |

## 2. Agregat — `Shape` {#2-the-aggregate-shape}

Setiap cog mendeklarasikan intensi arsitekturalnya melalui atribut
`@arch_module(...)`. Kompilator membaca atribut tersebut ke dalam
pembawa kernel `verum_kernel::arch::Shape`, yang dicerminkan di pustaka
standar sebagai `core.architecture.types.ModuleShape` — rekaman 13-bidang
yang menggabungkan primitif per-cog, flag keberadaan kapabilitas yang
ditulis, tripel penutupan CVE, deklarasi CVE opsional, dan flag ketegasan:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` adalah tipe arsitektural dari cog. Dua cog dengan shape
yang kompatibel berkomposisi secara langsung di bawah `A ⊗ B`; cog yang
fondasi atau tingkat eksekusinya berbeda memerlukan jembatan eksplisit
(lihat [komposisi](./composition.md)).

## 3. Bagaimana `@arch_module` dibaca ke `Shape` {#3-how-archmodule-reads-onto-shape}

Anotasi ini menerima argumen bernama dalam urutan apa pun — setiap
bidang bersifat opsional dalam mode lunak (soft mode) dan secara bawaan
bernilai `shape_default_for_unannotated()`. Anotasi minimalnya adalah:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…yang menghasilkan shape dengan batasan `exposes` / `requires` yang
dihilangkan (`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (nilai
bawaan), `MsfsStratum.LFnd`, `strict: false`, dan `declarations: Maybe.None`.

Deklarasi `Theorem` mode tegas (strict mode) yang lengkap menyediakan
penutupan CVE dan `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Kompilator memvalidasi setiap bidang secara individual selama penguraian
(parsing) lalu memeriksa shape tersebut terhadap badan cog dan registri
rekan. Mendeklarasikan suatu kapabilitas dalam `requires` yang tidak
digunakan oleh badan cog bersifat konservatif (ditampilkan sebagai
`dead_rights` oleh `verum arch query` ketika graf panggilan tertutup,
atau diperingatkan oleh `AP-017 OrphanCapability` untuk kapabilitas yang
relevan); kebalikannya — badan cog menggunakan kapabilitas yang dikenali
di luar daftar `requires` yang ditulis — adalah
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Disiplin "tanpa tata bahasa baru" {#4-the-discipline-of-no-new-grammar}

Setiap primitif menggunakan salah satu dari tiga bentuk tata bahasa Verum
yang sudah ada sebelumnya:

- **Tipe varian** (`type X is A | B(T) | …`) membawa enumerasi:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, dll.
- **Tipe rekaman** (`type X is { … }`) membawa agregat: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Atribut** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) membawa anotasi yang melekat pada
  deklarasi.

Tidak ada kata kunci `architecture`. Tidak ada kata kunci `capability`.
Tidak ada bentuk deklarasi `module …` khusus untuk cog arsitektural.
Disiplinnya *ketat*: ekstensi yang memerlukan produksi tata bahasa baru
akan menjadi bukti bahwa primitif tersebut tidak termasuk dalam himpunan
kanonik.

Hal ini memberikan tiga keuntungan:

1. **Penggunaan ulang perkakas.** LSP, pemformat, pengurai (parser),
   pemeriksa tipe, dan pengembang makro semuanya bekerja pada kode ATS-V
   dengan nol aturan tata bahasa kasus khusus.
2. **Ergonomi migrasi.** Sebuah basis kode dapat mengadopsi ATS-V secara
   bertahap — memberi anotasi pada satu cog dalam satu waktu — tanpa
   perlu hari peralihan besar-besaran, tanpa pemecahan versi pengurai,
   dan tanpa pemutakhiran server bahasa.
3. **Penerapan diri sendiri.** Cog `core.architecture.types` milik ATS-V
   sendiri dianotasi dengan `@arch_module(...)`. Pemeriksa tipe yang
   memvalidasi kode aplikasi juga memvalidasi primitif milik ATS-V sendiri.
   Tidak ada jalur pintas istimewa.

## 5. Membaca primitif tanpa konteks {#5-reading-primitives-without-context}

Halaman pendalaman setiap primitif berdiri sendiri. Anda dapat membaca
[capability](./capability.md) tanpa membaca
[boundary](./boundary.md) terlebih dahulu. Semua referensi silang di dalam
pendalaman menunjuk ke dokumen lain dalam kategori ini dan ke tipe pustaka
standar `core/` terkait — tidak pernah ke spesifikasi internal.

Pembaca yang memasuki sistem tanpa paparan pengetikan arsitektural
sebelumnya akan memperoleh pemahaman paling besar dengan membaca:

1. **[Lifecycle](./lifecycle.md)** — taksonomi 7 simbol CVE.
   Lifecycle adalah primitif paling sederhana dan yang paling sering
   muncul dalam peninjauan kode.
2. **[Capability](./capability.md)** — tipe "izin" kelas satu.
   Kapabilitas adalah unit otoritas arsitektural dan bersifat kekal
   di seluruh komposisi.
3. **[Shape](./shape.md)** — agregatnya. Setelah Lifecycle dan
   Capability dipahami, bidang-bidang `ModuleShape` lainnya akan mudah
   dibaca.
4. **[Foundation](./foundation.md)** — profil meta-teoretis.
   Terutama penting bagi tim yang mencampur korpus bukti.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   penempatan eksekusi dan pemosisian keterterimaan logis. Sebagian besar
   cog menggunakan nilai bawaan (`MultiTier([Interp, Aot])` atau `Aot`, `LFnd`);
   keduanya terutama penting untuk jembatan lintas-tingkat dan stratifikasi
   korpus bukti.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   disiplin lalu lintas lintas-cog. Sebagian besar cog menggunakan nilai
   bawaan yang masuk akal; keduanya menjadi penopang utama dalam proyek
   multi-cog.

## 6. Disiplin melalui contoh {#6-the-discipline-by-example}

Sebuah contoh kecil yang utuh menunjukkan bagaimana primitif-primitif ini
saling mengunci. Kita memiliki cog penyelesaian pembayaran yang intensi
arsitekturalnya adalah:

- Artefak *kelas Theorem* (penopang utama, dengan penutupan CVE lengkap
  dan `Purpose` / `CognitiveSubstrate` yang dideklarasikan).
- Memerlukan pembacaan basis data buku besar, penulisan penyelesaian,
  gRPC keluar ke pendeteksi penipuan, serta pembacaan pencatat (logger)/konfigurasi,
  sambil menawarkan persistensi penyelesaian kepada pemanggil di hulu.
- Berkomposisi dengan `payment.fraud` dan `payment.audit`.
- Berjalan pada AOT Tingkat 1 dalam fondasi ZFC + 2-inacc, stratum `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Fase ATS-V membaca ini sebagai delapan kewajiban yang saling mengunci:

1. **Lifecycle** — mendeklarasikan `[T]` Theorem; penutupan CVE lengkap
   bersifat wajib (`AP-010`), dan dalam mode tegas `Purpose` (`AP-037`)
   serta `CognitiveSubstrate` (`AP-038`) diwajibkan.
2. **Foundation** — korpus bukti menggunakan `ZfcTwoInacc`; sitasi asing
   ke HoTT atau Cubical memerlukan jembatan funktor (`AP-005`,
   `AP-026`).
3. **Stratum** — bertumpu pada `LFnd`; mendeklarasikan `LAbs` ditolak
   tanpa syarat (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — badan menargetkan AOT Tingkat 1; tingkat rekan yang tidak kompatibel
   memicu `AP-004 TierMixing` (pengurai `@bridge_tier(...)` ada di
   `verum_kernel::arch_parse`, meskipun `check_tier_mixing` belum
   berkonsultasi dengan `@bridge_tier` untuk menekan ketidakcocokan).
5. **Capability `requires`** — mengunci apa yang boleh digunakan oleh
   badan cog (pembacaan buku besar, penulisan penyelesaian, gRPC keluar,
   pencatat, konfigurasi). Setiap kapabilitas badan yang dikenali di luar
   `requires` memicu `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — mendeklarasikan permukaan yang ditawarkan
   kepada rekan yang berkomposisi (`B.requires ⊆ A.exposes`, ditegakkan oleh
   `AP-018 MissingHandoff` di `verum_kernel::arch_composition` dan probe kernel;
   belum dihubungkan di `phase_ats_v`); ini tidak memperluas izin badan cog itu sendiri.
7. **Invarian batas (Boundary invariants)** — mendeklarasikan semantik
   semua-atau-tidak-sama-sekali, penanganan terautentikasi-terlebih-dahulu,
   dan kepatuhan terhadap tekanan balik (backpressure)
   (`AP-012 InvariantViolation` dan `AP-014 UnauthenticatedCrossing`
   berada di `verum_kernel::arch_anti_pattern` dan dijalankan oleh
   `arch_probe` / pengujian unit, alih-alih diisi dari penelusuran badan di
   `phase_ats_v` saat ini).
8. **Composition** — mendeklarasikan sisi rekan keluar ke `payment.fraud`
   dan `payment.audit` untuk pengurutan siklus hidup rekan (`AP-009` / `AP-024`)
   dan kompatibilitas fondasi rekan (`AP-005` / `AP-019`); deteksi
   siklus (`AP-003`) berjalan di `verum audit --arch-corpus` atas
   sisi `mount` yang terselesaikan (belum dihubungkan dari `composes_with` di
   `phase_ats_v`).

Kewajiban-kewajiban ini berada di dalam sistem tipe. Fase ATS-V
mengeluarkan diagnostik `ATS-V-AP-NNN` yang stabil untuk setiap
pelanggaran bersama kesalahan tipe biasa.

## 7. Tempat setiap primitif terhubung ke bagian lain sistem {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitif | Terhubung ke … |
|----------|----------------|
| **Capability** | sistem properti (`PropertySet`), sistem konteks (`using [...]`), inferensi kapabilitas berbasis baris (`verum arch query`), dan [Tiga sumbu ortogonal](../orthogonality.md). |
| **Boundary** | pengkodean kawat (`core.encoding`), tekanan balik (`core.runtime`), dan autentikasi (`core.security`). |
| **Composition** | sistem modul (`mount`), `core.architecture.composition`, dan dependensi paket cog (`verum package`). |
| **Lifecycle** | CVE ([tujuh simbol](../cve/seven-symbols.md)), laporan audit, dan pematangan korpus bukti. |
| **Foundation** | inventaris aksioma kerangka kerja (`verum audit --framework-axioms`), klasifikasi fondasi (`verum audit --foundation-profiles`), dan ekspor bukti. |
| **Tier** | alur bytecode VBC + LLVM AOT + GPU; `verum run --interp` vs `--aot`. |
| **Stratum** | keterterimaan logis (`AP-011`) dan disiplin [Koordinat MSFS](../../verification/msfs-coord.md). |
| **Shape** | pembawa agregat — dikonsumsi oleh `verum arch check`, `verum arch query`, `verum inspect`, dan setiap gerbang audit ATS-V. |

Setiap koneksi didokumentasikan di dalam pendalaman masing-masing.

## 8. Apa yang *bukan* merupakan anotasi ATS-V {#8-what-ats-v-annotation-is-not}

Beberapa klarifikasi yang mencegah kesalahpahaman umum.

- **`@arch_module(...)` bukan sistem izin waktu jalan (runtime).** Ini adalah
  *tipe* — spesifikasi arsitektural statis yang diperiksa terhadap badan
  cog dan graf rekan. Pengkabelan dependensi waktu jalan adalah tugas
  [sistem konteks](../../language/context-system.md).
- **`ModuleShape` tidak memiliki representasi waktu jalan per-panggilan.**
  Kompilator memeriksa `Shape` secara statis pada waktu kompilasi dengan
  nol overhead pengiriman (dispatch) waktu jalan. Untuk audit rantai pasok
  tanpa kode sumber, biner AOT menyematkan manifes JSON baca-saja
  `VERUM_SHAPE_MANIFEST_v1` yang dapat dibaca melalui
  `verum inspect <binary> [--json]`.
- **Deklarasi `requires` yang berlebih bersifat konservatif, bukan kesalahan eskalasi.**
  *Deklarasi kurang* (badan menggunakan X di luar daftar `requires` yang
  ditulis) memicu `AP-001`. Entri tak terpakai yang dideklarasikan berlebih
  muncul sebagai `dead_rights` di `verum arch query` setelah graf panggilan
  tertutup (dan kapabilitas tak terpakai yang relevan memancarkan
  peringatan melalui `AP-017`).
- **`requires: []` tidak sama dengan menghilangkan `requires`.** Daftar
  kosong eksplisit membatasi badan pada nol kapabilitas yang diperlukan
  (`capability_fields.requires == true`); menghilangkan `requires`
  membiarkan badan tidak dibatasi (`capability_fields.requires == false`).
  Sebaliknya, `composes_with: []` hanya mendeklarasikan tidak ada rekan
  komposisi keluar.

## 9. Referensi silang {#9-cross-references}

- [Capability — kemungkinan kelas satu](./capability.md)
- [Boundary — lalu lintas lintas-cog bertipe](./boundary.md)
- [Composition — aljabar komposisi cog](./composition.md)
- [Lifecycle — taksonomi 7 simbol CVE](./lifecycle.md)
- [Foundation — profil meta-teoretis](./foundation.md)
- [Tier — penempatan eksekusi](./tier.md)
- [Stratum — stratum keterterimaan logis](./stratum.md)
- [Shape — pembawa agregat](./shape.md)
- [CVE — primitif Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi](./cve.md)
- [Corpus — primitif lintas-cog](./corpus.md)
- [Tiga sumbu ortogonal](../orthogonality.md) — kapabilitas vs
  properti vs konteks.
- [Ikhtisar anti-pola](../anti-patterns/overview.md) — empat puluh enam
  cacat kanonik yang dideteksi ATS-V di lima pita (`AP-001`..`AP-046`).
- [Protokol audit](../audit-protocol.md) — cara menjalankan gerbang audit
  yang mengonsumsi Shape.
