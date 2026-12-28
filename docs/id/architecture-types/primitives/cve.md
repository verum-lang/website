---
sidebar_position: 9
title: "CVE — Primitif Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi"
description: "Sisi CVE dari ATS-V: deklarasi Purpose dengan ambang batas K/V/E, pembawa ShapeDeclarations, pengklasifikasi CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness dengan FixpointClass. Setiap nilai yang dapat ditempatkan sebuah cog di bawah declarations: ShapeDeclarations { ... }."
slug: "/id/docs/architecture-types/primitives/cve"
locale: "id"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Primitif Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi {#cve-constructive-verifiable-executable-primitives}

Delapan primitif per-cog ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) mendeskripsikan **apa yang dilakukan oleh sebuah cog**. **Primitif CVE**
yang dijelaskan pada halaman ini mendeskripsikan **bagaimana cog membuktikan
pelunasan kewajibannya** — apa yang diklaim *hadir* secara konstruktif, apa yang diklaim
*diperiksa* secara dapat diverifikasi, dan apa yang diklaim *siap* secara dapat dieksekusi.

Mekanisme CVE adalah hal yang mengubah maksud arsitektural menjadi kewajiban
yang dapat diaudit. Sebuah cog yang mendeklarasikan `lifecycle: Lifecycle.Theorem("v1.0")`
sedang mengajukan sebuah klaim; `CveClosure` beserta `ShapeDeclarations`-nya mencatat
kutipan pelunasan dan ambang batas K / V / E yang membatasi
audit atas klaim tersebut.

Halaman ini adalah **titik masuk primitif** untuk CVE — setiap varian,
setiap konstruktor cerdas, dan setiap tangga ambang batas di
`core.architecture.types` (dicerminkan di `verum_kernel::arch`). Untuk
kerangka konseptual (taksonomi Lifecycle tujuh simbol,
protokol audit tujuh lapis, dan penutupan CVE tiga sumbu), lihat
subdirektori [`cve/`](../cve/overview.md).

## 1. Pembawa — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Setiap deklarasi `@arch_module(...)` dapat menyertakan bidang tingkat atas
`declarations: ShapeDeclarations { ... }`. Rekaman pembawanya:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Kelima bidang bertipe `Maybe<...>` — setiap deklarasi CVE bersifat
**opsional** dalam mode lunak (`shape_declarations_empty()` mengisi setiap
slot dengan `Maybe.None`). Cog pada tahap Lifecycle awal (`Hypothesis`,
`Postulate`) dapat menghilangkan `declarations`; dalam mode `strict: true`, menghilangkan
`purpose` memicu
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), dan
untuk cog `[T]` `Theorem` yang ketat, menghilangkan `substrate` memicu
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Lima bidang, lima perhatian yang berbeda:

| Bidang | Pertanyaan yang dijawab |
|---|---|
| `purpose`        | Apa peran cog ini, dan ambang batas K/V/E minimum apa yang mengakhiri auditnya? |
| `substrate`      | Mode artikulasi kognitif mana yang diadopsi cog — dekomposisional-analitik, relasional-holistik, berpusat pada aksi, atau transmisi tradisi? |
| `anchoring`      | Tradisi formal mana yang menjamin penutupan tiga sumbu — Curry-Howard-Lawvere, teori otomata, teori kendali, protokol terdistribusi, sistem fungsional, atau desain kelembagaan? |
| `e_sense`        | Pengertian "dapat dieksekusi" mana yang berlaku — kesiapan struktural (kanonis untuk CVE-E), eksekusi saat ini, atau kronik pascafakta? |
| `self_reference` | Jika cog memperlihatkan bentuk swarujuk, operator `T_X`, titik tetap `Fix(T_X)`, dan teorema titik tetap (`Banach` / `Tarski` / `Adamek` / `Custom`) mana yang melunasinya? |

## 2. `Purpose` — peran + ambang batas K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Sebuah `Purpose` adalah **kontrak penghentian audit** milik cog. Bidang `role`
adalah label ringkas yang dapat dibaca manusia untuk peran cog tersebut, dan
ketiga bidang ambang batas menyatakan tingkat K / V / E minimum yang memadai untuk
menutup audit bagi peran tersebut. Saat dihilangkan dalam mode lunak,
`purpose_default()` menyediakan `role: "unspecified"` dengan ambang batas
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 Sumbu-K — Konstruktif {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

Pembacaan: seberapa *hadir secara konstruktif* artefak tersebut harus ada untuk perannya?

| Ambang batas K | Pembacaan | Penggunaan umum |
|---|---|---|
| `FullWitness`            | Saksi konstruktif eksplisit, dapat dikomputasi, kelas satu tanpa lubang. | Cog setingkat teorema dengan saksi formal |
| `TypedSchema`            | Skema dengan parameter bertipe sudah memadai (misalnya, antarmuka generik di bawah batasan tipe). | Sebagian besar cog pustaka standar produksi |
| `ReferenceImplBounded`   | Implementasi referensi yang dibatasi pada domain tertentu sudah memadai. | Cog tahap awal atau berdomain terbatas |

### 2.2 Sumbu-V — Dapat Diverifikasi {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Pembacaan: pada ambang batas verifikasi apa audit ditutup pada sumbu V?

| Ambang batas V | Pembacaan | Penggunaan umum |
|---|---|---|
| `FullFormalProof`     | Pembuktian mesin yang diperiksa kernel dalam metateori terpilih melunasi klaim-klaim cog. | Primitif kriptografi, keandalan kernel |
| `TypecheckPlusTests`  | Pemeriksa tipe Verum ditambah rangkaian pengujian bernama dengan cakupan yang dideklarasikan. | Sebagian besar cog pustaka standar |
| `NamedCertification`  | Kelulusan audit eksternal bernama atau rangkaian kesesuaian (seperti FIPS atau Common Criteria). | Primitif tingkat kepatuhan |

### 2.3 Sumbu-E — Dapat Dieksekusi {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Pembacaan: dalam pengertian ketereksekusian yang mana (di dalam kerangka kanonis
`StructuralReadiness`) cog harus menutup pada sumbu E?

| Ambang batas E | Pembacaan | Penggunaan umum |
|---|---|---|
| `StructurallyReady`  | Dapat diterapkan di lingkungan mana pun dalam kelas yang dideklarasikan. | Pustaka portabel dan cog produksi |
| `DeployedInOneEnv`   | Keterterapan di satu lingkungan target tertentu sudah memadai. | Layanan dan integrasi yang terikat lingkungan |
| `FunctorialOnly`     | Sebuah funktor dalam suatu kategori sudah memadai; tidak diperlukan penerapan runtime mandiri. | Cog matematika murni atau metateoretis |

### 2.4 Menyusun ketiga ambang batas {#2-4-composing-the-three-thresholds}

Ketiga ambang batas bersama-sama membentuk **rangkap tiga (K, V, E)** yang membatasi
audit. Sebuah cog yang mendeklarasikan
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
berkomitmen pada pelunasan portabel terkuat.

Komposisi konvensional:

| Jenis cog | (K, V, E) Umum |
|---|---|
| Cog produksi pustaka standar | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Layanan terikat lingkungan | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitif kriptografi | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog teori murni       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog eksploratif       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — gaya penjelasan {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Empat substrat kanonis. CVE sendiri beroperasi di bawah
`AnalyticDecompositional`; substrat alternatif bersifat setara dalam
domain validitasnya masing-masing, dan pengungkapan diri atas substrat adalah bagian
dari higienitas operasional CVE:

| Substrat | Pembacaan | Fokus audit |
|---|---|---|
| `AnalyticDecompositional` | Artefak didekomposisi menjadi proyeksi K / V / E terpisah yang putusannya dirakit bersama. | Struktur tipe, disiplin dekomposisi (bawaan CVE) |
| `HolisticRelational`      | Artefak dievaluasi sebagai simpul tak terdekomposisi dalam suatu jaringan relasi. | Komposisi lintas cog, kesepakatan pengamat |
| `ActionCentric`           | Aksi itu sendiri adalah objek utamanya (penguasaan keahlian, kinerja). | Disiplin kapabilitas, perilaku runtime yang dapat diamati |
| `TraditionTransmitting`   | Identitas dipertahankan melalui reproduksi multigenerasi di sepanjang suatu silsilah. | Disiplin kutipan, keselarasan silsilah |

Pembantu bawaan:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

Dalam mode ketat, cog `[T]` `Lifecycle.Theorem` tanpa `substrate` yang dideklarasikan
memicu [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — fondasi teori pembuktian {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Tujuh varian (enam tradisi bernama ditambah pintu keluar terbuka). Masing-masing
menamai penjangkaran tiga register formal bagi penutupan K / V / E milik cog:

| Penjangkaran | Perangkat tiga register |
|---|---|
| `CurryHowardLawvere`   | Logika ↔ tipe ↔ kategori — penjangkaran kanonis untuk artefak matematika dan rekayasa perangkat lunak |
| `AutomataTheory`       | Tata bahasa ↔ otomata ↔ bahasa — bahasa formal dan parser |
| `ControlTheory`        | Persamaan keadaan ↔ fungsi alih ↔ realisasi — sistem dinamik |
| `DistributedProtocols` | Spesifikasi ↔ model eksekusi ↔ jejak teramati — sistem terdistribusi |
| `FunctionalSystems`    | Sintesis aferen ↔ program aksi ↔ akseptor hasil — sistem fisiologi perilaku dan kognitif |
| `InstitutionalDesign`  | Struktur normatif ↔ prosedur keputusan ↔ praktik yang terstabilkan — institusi sosial dan tata kelola |
| `CustomAnchoring(name)`| Penjangkaran yang didaftarkan pengguna di luar enam tradisi bernama |

Bawaan:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Ketika cog `[T]` `Lifecycle.Theorem` menggunakan `Foundation` di luar
enam profil domain CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) tanpa mendeklarasikan `anchoring`,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
akan aktif (`Error` dalam mode ketat, `Warning` dalam mode lunak). Perhatikan bahwa
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
mengurai enam varian unit secara langsung melalui resolusi nama serde.

## 5. `ExecutabilitySense` — arti "dapat dieksekusi" {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Tiga pengertian yang mendisambiguasi sumbu CVE-E (lihat
[tiga sumbu CVE §3.0](../cve/three-axes.md#three-senses)):

| Pengertian | Pembacaan |
|---|---|
| `StructuralReadiness`  | Artefak memiliki representasi kerja yang dapat diterapkan di lingkungan yang sesuai. **Satu-satunya pengertian kanonis** bagi CVE-E. |
| `CurrentExecution`     | Artefak sedang berjalan di produksi pada saat deklarasi. Lebih kuat daripada E, tetapi tidak setara dengan keterterapan ulang secara struktural. |
| `PostFactumChronicle`  | Riwayat akumulasi eksekusi masa lalu (bahan untuk kronik antifragilitas, bukan bukti CVE-E). |

Pembantu `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(dipasak oleh `executability_sense_canonical_unique()`) mengembalikan `true`
secara eksklusif untuk `StructuralReadiness`.

## 6. `SelfReferenceWitness` — pelunasan titik tetap {#6-selfreferencewitness-fixed-point-discharge}

Ketika `ModuleShape` milik suatu cog memperlihatkan pola swarujuk — jalur
modulnya sendiri muncul di `composes_with`, atau jalurnya sendiri muncul pada
target kapabilitas di `exposes` atau `requires` — cog tersebut harus mendeklarasikan
`SelfReferenceWitness` yang menamai operator `T_X`, titik tetap
`Fix(T_X)`, dan kelas teorema titik tetap yang melunasi rekursinya:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Tiga subpengklasifikasi menyandikan rangkap tiga sifat universal
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` menyediakan empat konstruktor cerdas yang mencerminkan
`verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Di dalam `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` menerima keempat
pemanggilan konstruktor cerdas ini (misalnya `fixpoint_class: fixpoint_class_banach()`).

### 6.1 Tiga teorema kanonis {#6-1-the-three-canonical-theorems}

| Kategori | Endomorfisma | Teorema | Konstruktor cerdas | Kapan digunakan |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorfisma kontraktif dalam ruang metrik (titik tetap konvergen tunggal) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Operator monoton pada kekisi lengkap (titik tetap terkecil / terbesar) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Endofunktor kontinu pada kategori kokomplit (titik tetap aljabar awal) |

Untuk teorema titik tetap kustom (`fixpoint_class_custom_fixpoint("...")`),
pasangkan kutipan tersebut dengan `@framework(...)` agar
`verum audit --framework-axioms` merinci basis yang dikutip. (Perhatikan
bahwa `check_self_reference_without_operator` sendiri hanya memeriksa
`d.self_reference.is_some()` ketika `ctx.self_module_path` tidak kosong
— pemeriksaan ini tidak memeriksa lifecycle cog operator atau melakukan
pemeriksaan silang `@framework(...)` secara otomatis.)

### 6.2 Cog nonswarujuk {#6-2-non-self-referential-cogs}

Cog nonswarujuk membiarkan `self_reference: Maybe.None`. Dalam
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
aktif (`Error` dalam mode ketat, `Warning` dalam mode lunak) kapan pun
`ctx.self_module_path` tidak kosong dan muncul dalam `composes_with` atau
dalam target kapabilitas `exposes` / `requires` sementara `self_reference`
bernilai `Maybe.None`. (`ctx.self_module_path` dijalankan oleh pengujian
kernel dan `arch_probe`; bidang ini belum diisi oleh `phase_ats_v`,
`verum arch check`, atau `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — penanda kehadiran per sumbu {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` memodelkan tiga valuasi per sumbu di seluruh ruang konfigurasi
3³ = 27 sel `CveAxisMode³`. Pembantu total 27 cabang
`seven_configurations_closure_witness(c, v, e) -> Text` (dipasak
oleh `seven_configurations_closure_exhaustive()`) memetakan setiap sel ke
glif CVE produktif kanonisnya (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"`, atau `"[I]"`; `"[✗]"` Retracted adalah metastatus penarikan
di luar `CveAxisMode³`).

## 8. `CveClosure` — rekaman bentuk ganda {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Rangkap tiga pelunasan untuk ketiga sumbu CVE:

| Bidang | Membawa |
|---|---|
| `constructive`          | Jalur fungsi atau konstruktor yang menghasilkan saksi konstruktif |
| `verifiable_strategy`   | Strategi dari tangga `VerifyStrategy` sembilan anak tangga yang terurut ketat: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Titik masuk yang dapat dieksekusi atau perintah build/audit yang mendemonstrasikan saksi |

Di dalam `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
menerima baik ejaan rekaman `cve_closure: CveClosure { ... }` maupun
tiga bidang datar `cve_closure_C`, `cve_closure_V_strategy`, dan
`cve_closure_E`. Pembantu `cve_closure_degree(cve) -> Int` (0..=3) dan
`cve_closure_is_fully_closed(cve) -> Bool` memeriksa kelengkapan penutupan
secara langsung. Lihat [verifikasi bertahap](../../verification/gradual-verification.md)
untuk semantik tangga verifikasi.

## 9. Membaca dan menulis CVE — contoh lengkap {#9-reading-and-writing-cve-full-example}

Sebuah cog penangan registri yang mendeklarasikan baik `cve_closure` maupun
`ShapeDeclarations` lengkap:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Membaca deklarasi tersebut:

- Cog tersebut membawa `cve_closure` lengkap (`constructive`,
  `verifiable_strategy`, `executable`), memenuhi `AP-010` dan persyaratan
  penguraian ketat.
- `purpose`-nya berkomitmen pada ambang batas `(TypedSchema, TypecheckPlusTests,
  DeployedInOneEnv)`, memenuhi `AP-037`.
- `substrate`-nya adalah `ActionCentric`, memenuhi `AP-038`.
- `anchoring`-nya adalah `DistributedProtocols`, menamai disiplin verifikasi
  jejak protokol.
- `e_sense`-nya adalah `StructuralReadiness` yang kanonis.
- Saksi `self_reference`-nya menamai cog operator, cog titik tetap,
  dan `fixpoint_class_banach()`, memenuhi `AP-040` (`d.self_reference.is_some()`).

## 10. Tag diagnostik stabil dan pembantu {#10-stable-diagnostic-tags-and-helpers}

Setiap primitif CVE mengirimkan pembantu tag dan konstruktor data murni di
`core.architecture.types` (dicerminkan di sisi kernel dalam
`verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Setiap string tag diuji pasak untuk keselarasan lintas sisi melalui
[`cross-side-pin`](../cross-side-pin.md).

## 11. Nilai bawaan — apa yang terjadi ketika CVE dihilangkan {#11-defaults-what-happens-when-cve-is-omitted}

Sebuah cog yang mendeklarasikan `@arch_module(...)` tanpa bidang `declarations:`
mendapatkan `declarations: Maybe.None`. Pada saat audit, nilai bawaan dan
aturan mode ketat yang berlaku adalah:

| Bidang | Bawaan saat dihilangkan | Perilaku mode ketat / pemeriksaan |
|---|---|---|
| `purpose`        | `Maybe.None` (cadangan `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` tanpa `purpose` memicu `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (bawaan `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` tanpa `substrate` memicu `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (bawaan `CurryHowardLawvere`) | `Lifecycle.Theorem` di bawah fondasi non-CHL tanpa `anchoring` memicu `AP-039 AnchoringOverextension` (`Error` di mode ketat, `Warning` di mode lunak); perhatikan bahwa `parse_foundation` hanya menerima 6 fondasi CHL saat ini, sehingga `AP-039` dijalankan secara terprogram |
| `e_sense`        | `Maybe.None` (bawaan kanonis `StructuralReadiness`) | Pengertian nonkanonis dibedakan dari CVE-E oleh `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (nonswarujuk) | Bentuk swarujuk tanpa saksi memicu `AP-040 SelfReferenceWithoutOperator` (`Error` di mode ketat, `Warning` di mode lunak) ketika `ctx.self_module_path` disediakan (belum dihubungkan di kompilator/CLI) |

## 12. Penerapan diri — mekanisme CVE mengetik dirinya sendiri {#12-self-application-the-cve-machinery-types-itself}

Seperti setiap primitif ATS-V lainnya, mekanisme CVE mengetik dirinya sendiri:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
mendeklarasikan `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — cog yang
mendefinisikan `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness`, dan `ShapeDeclarations` itu sendiri
diperiksa oleh pemeriksa tipe arsitektural yang sama.

Lihat [penerapan diri](../self-application.md) untuk mengetahui bagaimana ATS-V memberi anotasi
pada implementasinya sendiri.

## 13. Referensi silang {#13-cross-reference}

- [Taksonomi Lifecycle tujuh simbol CVE](../cve/seven-symbols.md)
- [Protokol audit tujuh lapis CVE](../cve/seven-layers.md)
- [Tujuh konfigurasi CVE](../cve/seven-configurations.md)
- [Penutupan tiga sumbu CVE](../cve/three-axes.md)
- [Higienitas artikulasi — pendalaman `FixpointClass`](../cve/articulation-hygiene.md)
- [Kronik revisi arsitektural](../cve/architectural-revisions.md)
- [Protokol audit — terminasi dan gerbang](../audit-protocol.md)
- [Penerapan diri](../self-application.md)
- [Pengujian pasak lintas sisi](../cross-side-pin.md)
