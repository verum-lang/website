---
sidebar_position: 1
title: "Arsitektur sebagai Tipe (ATS-V)"
description: "Sistem Tipe Arsitektural Verum — menjadikan arsitektur itu sendiri sebagai artefak bertipe yang diperiksa oleh kompilator. Delapan primitif, empat puluh enam anti-pola, permukaan audiens ganda."
slug: "/id/docs/architecture-types"
locale: "id"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Arsitektur sebagai Tipe (ATS-V) {#architecture-as-types-ats-v}

**Sistem Tipe Arsitektural untuk Verum (ATS-V)** adalah kerangka kerja
yang mengangkat maksud arsitektural — *siapa dapat melakukan apa,
melintasi batas mana, di bawah disiplin apa* — dari prosa ke dalam
sistem tipe. Sebuah diagram adalah cuplikan sesaat dalam waktu;
sebuah `Shape` ATS-V adalah kewajiban yang diperiksa kompilator dan
berjalan bersama kode.

Halaman ini adalah titik masuk konseptual. Ia memperkenalkan delapan
primitif, disiplin komposisionalnya, katalog kanonis berisi 46
anti-pola, dan permukaan audiens ganda (ergonomi untuk pengembang +
ketelitian untuk auditor) yang dipaparkan oleh ATS-V.

## Mulai cepat {#quick-start}

Anotasikan sebuah modul dengan `@arch_module(...)`, lalu inspeksi dan periksa bentuk arsitekturalnya dari CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # kapabilitas terinferensi vs pin @arch_module
verum arch check src/config_loader.vr              # jalankan katalog antipola terhadap @arch_module
verum arch explain [COG]                           # ringkasan Shape yang mudah dibaca (saat ini stub Shape bawaan)
verum arch catalog                                 # daftarkan kode kanonis ATS-V-AP-NNN
```

## 1. Masalah penyimpangan {#1-the-drift-problem}

Setiap sistem berumur panjang membawa dua artefak arsitektural:

- Sebuah **peta** — diagram (C4 / UML / ArchiMate), README prosa,
  gambar papan tulis.
- Sebuah **wilayah** — kode yang berjalan: tanda tangan fungsi, batas
  modul, kapabilitas waktu-jalan (*runtime*), biner yang diterapkan.

Keduanya mulai menyimpang begitu tim merilis. Peta tertinggal di
belakang pemfaktoran ulang; pemfaktoran ulang melanggar invarian yang
dikodifikasikan peta; basis kode menjadi satu-satunya sumber otoritatif,
tetapi basis kode tidak menarasikan *mengapa* ia dibentuk seperti itu.
Peninjau harus merekonstruksi maksud dari grep, blame, dan ingatan
kolektif tim.

ATS-V menghilangkan penyimpangan ini dengan **melipat peta ke dalam
wilayah**. Maksud arsitektural diekspresikan dalam sintaks permukaan
yang sama dengan tipe biasa — varian, tipe rekaman, protokol,
atribut — dan diperiksa oleh kompilator yang sama yang memeriksa
`Int + Int : Int`. Hanya ada satu sumber kebenaran, dan itu adalah
kode.

## 2. Delapan primitif arsitektural {#2-the-eight-architectural-primitives}

Setiap anotasi ATS-V dibangun dari delapan primitif inti per-cog
(dipasangkan dengan atestasi CVE dan permukaan tingkat korpus),
masing-masing diekspresikan melalui sintaks Verum yang sudah ada.
Tidak satu pun memperkenalkan produksi tata bahasa baru: varian, tipe
rekaman, atribut, dan protokol yang sudah ada di bahasa menanggung
seluruh bebannya.

| Primitif | Pembawa | Pertanyaan yang dijawab |
|----------|---------|-------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (varian) | Apa yang *boleh* dilakukan cog ini? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (rekaman) | Apa yang melintasi tepi cog, dan di bawah disiplin apa? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Cog lain mana yang boleh ber-komposisi secara sah dengan cog ini? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (varian) | Pada tahap kematangan mana artefak ini berada? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (varian) | Profil meta-teoretis mana yang dihuni korpus pembuktian? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (varian) | Di mana kode ini dieksekusi? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (varian) | Stratum keterterimaan logis mana (konstruktif → klasik → +refleksi → absolut) yang ditempatinya? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` kernel) | Pembawa agregat — sebuah `Shape` *adalah* sidik jari arsitektural bertipe. |

Sebuah cog (unit kompilasi) mendeklarasikan `Shape`-nya melalui atribut
`@arch_module(...)` pada pernyataan `module …;`-nya.

### Bentuk minimal {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Kompilator membaca ini sebagai kewajiban. Setiap klaim yang ditulis —
*saya mensyaratkan kapabilitas ini, saya memaparkan itu untuk
komposisi, saya menjaga invarian batas ini, saya berjalan pada tingkat
ini, korpus pembuktian saya bertumpu pada fondasi ini* — diperiksa
terhadap isi kode yang sebenarnya dan terhadap graf cog di sekitarnya.

### Bentuk ketat tingkat produksi {#production-grade-strict-form}

Cog produksi mode-ketat (*strict-mode*) menyertakan penutupan CVE penuh
bersama [primitif CVE](./primitives/cve.md) di bawah `declarations:`,
menggunakan konstruktor kanonis `Capability.<Variant>(...)` di dalam
atribut `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Ringkasan ruas kunci** (lihat
[primitives/overview](./primitives/overview.md) untuk pembahasan mendalam):

| Ruas | Tipe | Tempat membaca |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | primitif per-cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | daftar kapabilitas + invarian batas | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | sisi graf komposisi | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | permukaan atestasi CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (atau rekaman `cve_closure`) | sitasi pelepasan per sumbu (wajib di mode ketat) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | apakah cog memberlakukan penutupan-CVE penuh dan keberadaan CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Pemeriksaan tipe arsitektural — apa yang dilakukan kompilator {#3-architectural-type-checking-what-the-compiler-does}

Pemeriksa tipe biasa bertanya: *apakah nilai yang mengalir ke slot ini
memiliki tipe yang tepat?* Pemeriksa tipe arsitektural mengajukan
pertanyaan yang sama satu tingkat lebih tinggi: *apakah cog yang
mengalir ke slot komposisi ini memiliki Shape yang tepat, dan apakah isi
cog tetap berada dalam batasan kapabilitas yang dideklarasikannya?*

Pemeriksaan ini bersifat struktural, bukan nominal:

- **Isi vs `requires`** — inferensi kapabilitas transitif berbasis
  baris (*row-based*) mengekstrak kapabilitas yang dijalankan oleh
  pemanggilan yang dikenali dalam isi cog dan memeriksanya terhadap
  daftar `requires` yang ditulis secara eksplisit
  (`AP-001 CapabilityEscalation`). Menghilangkan `requires` tidak
  mengenakan batasan; `requires: []` mengunci isi pada nol kapabilitas
  yang disyaratkan.
- **Komposisi (`B.requires ⊆ A.exposes`)** — jika `Shape.exposes` milik
  cog A berisi `Capability.Read(ResourceTag.Database("ledger"))` dan
  `Shape.requires` milik cog B mencantumkannya, pemeriksaan komposisi
  struktural menerima serah terima (*handoff*) tersebut; jika tidak,
  komposisi menolak dengan kode RFC yang stabil (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …) yang menunjuk kedua cog berdasarkan
  namanya.

Periksa permukaan terinferensi vs terkunci secara langsung dengan
`verum arch query --at FILE [--json]` atau periksa sebuah berkas dengan
`verum arch check FILE [--strict]` (lihat
[arsitektur inferensi-terlebih-dahulu ATS-V-2](./ats-v2-direction.md)).

Diagnostik arsitektural muncul di bawah infrastruktur diagnostik yang
sama dengan galat tipe biasa — penunjuk rentang (*span*) yang sama,
integrasi LSP yang sama, alur kerja `verum check` yang sama. Arsitektur
bukan lagi tahap peninjauan terpisah; ia adalah bagian dari kompilator.

Fase ATS-V (`phase_ats_v`) berjalan pada **setiap jalur yang mengurai
sebuah modul** — `verum check`, `verum build`, `verum run`, mode berkas
tunggal maupun proyek — tepat saat deklarasi modul ada.
`@arch_module(...)` yang cacat bentuknya merupakan galat kompilasi,
tidak pernah diabaikan diam-diam: ruas yang tidak dikenal
(`UnknownField`, disertai saran ejaan), nilai enum yang tidak dikenal
(`UnknownVariant` — misalnya stratum di luar
`{LFnd, LCls, LClsTop, LAbs}`), atau argumen wajib yang hilang
masing-masing menyebutkan secara tepat apa yang tidak dapat diterima
pengurai. Modul tanpa `@arch_module(...)` sama sekali lolos secara
kosong (*vacuously*) — anotasi bersifat sukarela (*opt-in*), tetapi
penilaian atas apa yang Anda anotasikan tidak demikian.

## 4. Katalog empat puluh enam anti-pola {#4-the-forty-six-anti-pattern-catalog}

Pemeriksaan di atas adalah fondasinya; di atasnya ATS-V melapiskan
katalog kanonis berisi **empat puluh enam** cacat arsitektural, yang
masing-masing terdaftar sebagai predikat di
`verum_kernel::arch_anti_pattern` dan dicerminkan di
`core.architecture.anti_patterns`. Katalog ini terbagi menjadi lima
pita:

- **Inti kapabilitas / komposisi (`AP-001` .. `AP-010`)** — eskalasi
  kapabilitas, kebocoran kapabilitas, siklus ketergantungan, pencampuran
  tingkat, penyimpangan fondasi, pencampuran register, perentangan
  transaksi / sumber daya, regresi siklus hidup, kelengkapan
  penutupan-CVE. Lihat
  [anti-pola klasik](./anti-patterns/classical.md).

- **Ontologi batas / siklus hidup / kapabilitas (`AP-011` .. `AP-026`)** —
  keterterimaan stratum, invarian batas, tipe pesan menggantung,
  lintasan jaringan tanpa autentikasi, disiplin `@deterministic`,
  ragam kapabilitas linear / relevan, serah terima yang hilang,
  penurunan tingkat fondasi, kontrak persistensi dan batas waktu,
  pencucian kapabilitas, siklus hidup transitif, penyimpangan deklarasi
  vs isi, keselarasan fondasi-konten. Lihat
  [anti-pola ontologi batas / siklus hidup / kapabilitas](./anti-patterns/articulation.md).

- **Modal-temporal (`AP-027` .. `AP-032`)** — inkonsistensi temporal,
  kerapuhan kontrafaktual, adjungsi terlewat, pelanggaran properti
  universal, evolusi hantu, pemfaktoran ulang tak-ekuivalen-Yoneda.
  Lihat [anti-pola modal-temporal](./anti-patterns/mtac.md) dan
  [himpunan primitif MTAC](./mtac.md).

- **Kebersihan artikulasi CVE (`AP-033` .. `AP-040`)** —
  mengoperasionalkan konsep-konsep penopang utama
  [arsitektur-CVE](./cve/overview.md): penggunaan sitasi yang ditarik
  kembali, hipotesis tanpa rencana pematangan, interpretasi dalam korpus
  matang, peniruan pengamat, audit tanpa batas, substrat implisit,
  perluasan berlebihan penambatan, referensi-diri tanpa
  operator+titik-tetap. Lihat
  [pita kebersihan artikulasi CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Kejujuran pembuktian & anti-peretasan-imbalan (*anti-reward-hacking*) (`AP-041` .. `AP-046`)** —
  kontrak hampa (`ensures true`, `requires == ensures`, premis yang
  tidak dapat dipenuhi), kebocoran `admit`/`sorry` diam-diam, ruas saksi
  `Bool` polos, ketiadaan saksi ketidak-hampaan (*non-vacuity*),
  bawaan (*builtin*) atau aksioma tanpa sertifikasi, dan ketiadaan
  kontrol negatif semantik. Lihat
  [pita kejujuran pembuktian](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Setiap anti-pola memublikasikan:

1. **Kode RFC stabil** (`ATS-V-AP-NNN`) — kode tidak pernah berubah
   meski penjelasan prosanya ditulis ulang.
2. **Predikat pemeriksaan** — kondisi formal tempat pola tersebut
   terpicu.
3. **Probe yang dapat dieksekusi** — contoh tandingan sintetis terkecil
   `Shape` + `DiagnosticContext` yang dipasangkan dengan garis dasar
   bersih di `verum_kernel::arch_probe`.
4. **Resep remediasi** — transformasi kode konkret yang menyelesaikan
   cacat tersebut.

Katalog lengkap dapat dienumerasi melalui `verum audit --arch-discharges`
dan `verum arch catalog`, sehingga menjadi bagian dari antarmuka
eksternal korpus, bukan sekadar urusan internal kompilator.

## 5. Penyelarasan CVE — Konstruktif / Terverifikasi / Dapat Dieksekusi {#5-the-cve-alignment-constructive-verifiable-executable}

Primitif `Lifecycle` ATS-V membawa **taksonomi kanonis tujuh-simbol
CVE**:

| Glif | Varian | Konstruktif | Terverifikasi | Dapat Dieksekusi |
|------|--------|-------------|---------------|------------------|
| `[T]` | `Theorem(since)` | ya | ya | ya |
| `[D]` | `Definition` | ya | trivial | ya |
| `[C]` | `Conditional(conds)` | bersyarat | bersyarat | bersyarat |
| `[P]` | `Postulate(citation)` | ya | eksternal | ya |
| `[H]` | `Hypothesis(confidence)` | parsial | tidak ada | tidak ada |
| `[I]` | `Interpretation(reason)` | tidak ada | tidak ada | tidak ada |
| `[✗]` | `Retracted(reason, repl)` | t/b (ditarik kembali) | — | — |

CVE adalah *bingkai kebenaran universal* yang diterapkan Verum pada
setiap proposisi, bukan hanya pada arsitektur. Isi fungsi bertipe-CVE:
*apakah ia membawa konstruktor (C), apakah ia menerima pemeriksaan (V),
apakah ia mereduksi ke kode yang dapat dieksekusi (E)?* Pernyataan
teorema bertipe-CVE. Shape arsitektural bertipe-CVE. Ketujuh simbol
tersebut merupakan taksonomi lintas-bidang yang memungkinkan auditor
mengenumerasi, berdasarkan glif, slot mana saja yang sudah matang
(`[T]`/`[D]`) dan mana yang masih berutang pelepasan (`[H]`/`[I]`).

Kerangka kerja CVE lengkap — tiga sumbu, tujuh konfigurasi, tujuh
lapisan L0..L6 — didokumentasikan dalam:

- [CVE — tiga sumbu](./cve/three-axes.md) — Konstruktif,
  Terverifikasi, Dapat Dieksekusi sebagai dimensi ortogonal.
- [CVE — tujuh konfigurasi](./cve/seven-configurations.md) — tabel
  kebenaran di atas tiga sumbu dan arti setiap selnya.
- [CVE — tujuh simbol](./cve/seven-symbols.md) — taksonomi glif
  kanonis yang digunakan dalam Lifecycle, laporan audit, dan permukaan
  audiens ganda.
- [CVE — tujuh lapisan](./cve/seven-layers.md) — L0 (objek) hingga L6
  (anti-filosofis), dan mengapa sub-lapisan internal ATS-V L0..L7 hanya
  menghuni CVE-L4.
- [Kebersihan artikulasi](./cve/articulation-hygiene.md) — disiplin
  pelarangan-register CVE-L6.

## 6. Tiga sumbu ortogonal — Kapabilitas, Properti, Konteks {#6-three-orthogonal-axes-capability-property-context}

Verum membawa tiga dimensi independen yang sering kali tertukar. ATS-V
membuat ortogonalitas tersebut eksplisit dan dapat diperiksa.

| Sumbu | Pembawa | Fase | Biaya | Apa yang dilacak |
|-------|---------|------|-------|------------------|
| **Kapabilitas** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | waktu-kompilasi arsitektural | 0 ns | Apa yang *diizinkan* untuk dilakukan cog |
| **Properti** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | waktu-kompilasi pada tipe fungsi | 0 ns | Apa yang *sebenarnya* dilakukan isi fungsi |
| **Konteks** | `using [Database, Logger, Clock]` | injeksi dependensi (DI) waktu-jalan | pencarian ~5–30 ns | Penyedia mana yang dibutuhkan fungsi *saat ini* |

Ketiganya berkomposisi secara bebas. Sebuah fungsi dapat secara
bersamaan:

- Termasuk dalam cog yang dibatasi oleh
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (secara arsitektural diizinkan membuka koneksi TCP keluar).
- Membawa properti komputasional `{Async, Fallible, IO}` (isi fungsinya
  benar-benar melakukan I/O asinkron yang dapat gagal).
- Mensyaratkan konteks waktu-jalan `using [Logger, MetricsSink]`
  (pemanggil harus menyediakan dependensi ini dengan `provide`).

Setiap kegagalan termasuk ke lapisannya masing-masing:

- Isi yang menjalankan kapabilitas yang dikenali di luar daftar
  `requires` yang ditulis pada cog-nya memicu
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Sebuah `pure fn` yang memanggil operasi `{IO}` atau `{Mutates}`
  gagal pada pemeriksaan properti komputasional (`E503`).
- Titik pemanggilan yang memanggil fungsi `using [...]` tanpa `provide`
  yang melingkupinya gagal pada pemeriksaan konteks (`E600`).

Untuk pembahasan lengkapnya lihat
[Tiga sumbu ortogonal](./orthogonality.md).

## 7. Permukaan audiens ganda {#7-the-dual-audience-surface}

ATS-V memiliki dua audiens sekaligus, dan setiap artefak yang
dihasilkannya dirender untuk keduanya:

**Permukaan pengembang** — ringkas, ergonomis, opsional.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Anotasi terbaca dalam hitungan detik. Kompilator memancarkan nol
diagnostik ketika isinya cocok; pengembang tidak diminta mengulang
informasi apa pun yang sudah dapat diinferensi dari kode.

**Permukaan auditor** — lengkap, dapat dibaca mesin, wajib.

```bash
$ verum arch query --at src/checkout.vr --json # inferred vs pinned capability rows
$ verum audit --arch-discharges                # 46 anti-patterns + kernel architectural intrinsics
$ verum audit --counterfactual                 # what changes if we swap a decision?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3-slot check: substitution + NbE + kernel_v0 policy wrapper
$ verum audit --reflection-tower               # diagnostik refleksi struktural (structural_only; tanpa pemutaran ulang teorema)
$ verum audit --bundle                         # current gate execution diagnostics; no aggregate proof claim
```

Auditor melihat kode RFC yang stabil, sitasi, ketergantungan
graf-pembuktian transitif, dan inventaris aksioma kerangka kerja —
tidak satu pun di antaranya harus dipelihara secara manual oleh
pengembang. Sumber yang sama menghasilkan kedua tampilan.

Tata letak terperinci ada di
[Permukaan audiens ganda](./dual-audience.md); gerbang audit dikatalogkan
dalam [Protokol audit](./audit-protocol.md).

## 8. Melampaui pemeriksaan statis — penalaran modal & kontrafaktual {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V bukan sekadar pemeriksa bentuk statis. Ia membawa tiga mesin
penalaran yang beroperasi di atas graf arsitektural:

- **[Kalkulus Arsitektural Modal-Temporal (MTAC)](./mtac.md)** —
  primitif untuk membicarakan *kapan* keputusan arsitektural dibuat
  (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`), *siapa* yang
  mengamatinya, dan *di bawah modalitas mana* ia berlaku. Enam operator
  Logika Arsitektural Modal (`Necessity` □, `Possibility` ◇,
  `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨)
  berkomposisi dengan lima pengamat Yoneda kanonis (`EndUser`,
  `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

- **[Mesin penalaran kontrafaktual](./counterfactual.md)** — evaluator
  non-destruktif yang menjawab pertanyaan *bagaimana jika?* tentang graf
  arsitektural. Tukar sebuah keputusan, ubah sebuah Foundation, atau
  modifikasi himpunan kapabilitas — mesin melaporkan invarian mana yang
  berlaku di kedua skenario (`HoldsBoth` — stabil), hanya pada basis
  (`HoldsBaseOnly` — regresi), hanya pada alternatif (`HoldsAltOnly` —
  perbaikan), atau tidak pada keduanya (`HoldsNeither` — tidak
  stabil). Laporan kontrafaktual adalah artefak kelas satu; ia membawa
  bentuk JSON berversi-skema dan cocok untuk penyimpanan jangka panjang
  dalam kronik audit.

- **[Penganalisis adjungsi](./adjunctions.md)** — mengenali empat
  adjungsi kanonis dalam graf desain (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, ditambah `CustomAdjunction`). Setiap instans
  hadir dengan manifes pelestarian/perolehan yang menjelaskan invarian
  mana yang terjaga di sepanjang perpindahan dan kewajiban mana yang
  bertambah.

## 9. Penerapan-diri — ATS-V mengetikkan dirinya sendiri {#9-self-application-ats-v-types-itself}

Sesuai disiplin *tanpa-konsep-asing* (*no-foreign-concepts*), ATS-V
sendiri adalah sebuah cog Verum: `core.architecture.types`
mendeklarasikan anotasinya sendiri `@arch_module(...)`. Definisi tipe
untuk `Capability`, `Boundary`, `Lifecycle`, `ModuleShape`, dsb. hidup
di dalam berkas `.vr` yang divalidasi oleh pemeriksa tipe yang sama
persis. Tidak ada celah lolos istimewa (*escape hatch*). Jika sistem
tipe ATS-V menolak suatu Shape, itu termasuk Shape yang dimiliki oleh
implementasinya sendiri.

Ini lebih dari sekadar estetika. Penerapan-diri adalah *ujian* bahwa
primitif ATS-V mencukupi. Primitif yang dibutuhkan ATS-V sendiri tetapi
tidak dapat diekspresikan dalam permukaannya sendiri, secara
konstruksi, adalah primitif yang tidak termasuk dalam himpunan kanonis.

Untuk swaatestasi formal lihat
[Penerapan-diri](./self-application.md).

## 10. Apa yang tercakup dalam bagian ini {#10-what-this-section-contains}

Kategori ini bercabang dari ikhtisar ini ke dokumen-dokumen substantif
berikut. Masing-masing berdiri sendiri — Anda dapat membaca salah
satunya sebagai titik awal dan mengikuti referensi silang internal
kembali ke dokumen lainnya.

```text
architecture-types/
├── index.md                         (halaman ini)
│
├── primitives/
│   ├── overview.md                  · ringkasan primitif
│   ├── capability.md                · kemungkinan kelas satu
│   ├── boundary.md                  · disiplin lalu lintas bertipe lintas-cog
│   ├── composition.md               · aljabar komposisi-cog
│   ├── lifecycle.md                 · taksonomi 7-simbol CVE
│   ├── foundation.md                · profil meta-teoretis
│   ├── tier.md                      · penempatan eksekusi
│   ├── stratum.md                   · stratum keterterimaan logis
│   ├── shape.md                     · pembawa agregat
│   ├── cve.md                       · deklarasi atestasi CVE
│   └── corpus.md                    · invarian korpus lintas-cog
│
├── cve/
│   ├── overview.md                  · bingkai kebenaran universal
│   ├── three-axes.md                · dimensi C / V / E
│   ├── seven-configurations.md      · semantik tabel-kebenaran
│   ├── seven-symbols.md             · taksonomi glif kanonis
│   ├── seven-layers.md              · stratifikasi L0 .. L6
│   ├── articulation-hygiene.md      · disiplin penerapan-diri CVE-L6
│   └── architectural-revisions.md   · kronik revisi L4
│
├── anti-patterns/
│   ├── overview.md                  · katalog 46-pola + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · indeks pola lengkap AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Kapabilitas / Properti / Konteks — tiga sumbu
├── mtac.md                          · kalkulus arsitektural modal-temporal
├── counterfactual.md                · mesin penalaran kontrafaktual
├── adjunctions.md                   · adjungsi arsitektural kanonis
├── audit-protocol.md                · alur kerja audit-korpus
├── dual-audience.md                 · permukaan pengembang vs permukaan auditor
├── self-application.md              · ATS-V dianotasi oleh ATS-V
├── operationalisation.md            · pembantu data-murni & pengunci keabsahan
├── ats-v2-direction.md              · arsitektur inferensi-terlebih-dahulu & verum arch query
├── red-team.md                      · pemodelan ancaman adversial — vektor serangan dan penutupan
└── cross-side-pin.md                · disiplin keselarasan kernel ↔ Verum
```

Pustaka `core/architecture/` di sisi Verum memiliki sebelas berkas
submodul yang diekspor ulang oleh `mod.vr` yang memaparkan lapisan
operasional ATS-V: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr`, dan `parse.vr`.
Masing-masing menyertakan tipe, fungsi pembantu, dan jembatan-aksioma
`@kernel_discharge(...)` ke padanannya di sisi kernel pada
`crates/verum_kernel/src/arch*.rs`. Lihat
[operasionalisasi](./operationalisation.md) untuk katalog lengkapnya dan
[cross-side-pin](./cross-side-pin.md) untuk jaminan keselarasan yang
menjaga kedua sisi tetap selaras seirama.

Pembaca yang baru mengenal pengetikan arsitektural sebaiknya mengikuti
jalur
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Pembaca yang berasal dari latar belakang rekayasa verifikasi mungkin
lebih menyukai **[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Di mana posisi ATS-V dalam gambaran Verum yang lebih luas {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V adalah salah satu dari tiga dimensi sistem tipe yang saling
berpotongan di Verum:

- **Sistem tipe nilai** — Hindley-Milner dengan tipe penyempurnaan,
  tipe dependen, linearitas, dan polimorfisme baris (*row
  polymorphism*). Didokumentasikan di bawah
  [Bahasa → Tipe](/id/docs/language/types).
- **Tangga verifikasi** — strategi semantik terurut dari `runtime`
  hingga `certified` dan `synthesize` (dengan sembilan tingkat
  `VerifyStrategy` terurut di `core.architecture.types` dan tiga belas
  kata kunci tata bahasa `@verify(...)`). Didokumentasikan di bawah
  [Verifikasi](/id/docs/category/verification).
- **Sistem tipe arsitektural** — apa yang dibahas kategori *ini*.

Ketiga dimensi tersebut berbagi kompilator yang sama, infrastruktur
diagnostik yang sama, dan batas tepercaya yang sama. Sebuah bug dalam
perangkat verifikasi tidak dapat membuat ATS-V tidak sahih (*unsound*);
sebuah bug dalam pemeriksa arsitektural tidak dapat menyuntikkan teorema
palsu ke dalam korpus pembuktian. Ortogonalitas ini bersifat struktural,
bukan sekadar gaya penulisan.

Untuk visi tingkat tinggi yang mengikat ketiganya bersama-sama lihat
[Filosofi → Prinsip](/id/docs/foundations/principles).
