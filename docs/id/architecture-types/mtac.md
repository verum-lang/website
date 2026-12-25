---
sidebar_position: 12
title: "Kalkulus Arsitektural Modal-Temporal (MTAC)"
description: "Bernalar tentang KAPAN keputusan arsitektural dibuat, SIAPA yang mengamatinya, dan di bawah modalitas MANA keputusan itu berlaku. Enam operator MAL, lima pengamat kanonis, enam anti-pola."
slug: "/id/docs/architecture-types/mtac"
locale: "id"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Kalkulus Arsitektural Modal-Temporal (MTAC) {#modal-temporal-architectural-calculus-mtac}

Pengetikan arsitektural statis menjawab *apa yang diizinkan saat ini*.
Sistem nyata juga membutuhkan jawaban atas *kapan ini diputuskan?*,
*siapa yang mengamatinya?*, dan *di bawah modalitas apa hal itu
berlaku?*. **Kalkulus Arsitektural Modal-Temporal (MTAC)** adalah
ekstensi ATS-V menuju waktu bercabang, keputusan arsitektural, pengamat
Yoneda, dan kualifikasi modal/temporal.

Notasi statis klasik memperlakukan arsitektur sebagai satu titik tunggal
dalam ruang-bentuk (*shape-space*). MTAC memperlakukan arsitektur sebagai
sebuah funktor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC menambahkan primitif dalam `core.architecture.mtac` (yang
mencerminkan `crates/verum_kernel/src/arch_mtac.rs`) yang menegakkan
kelas anti-pola khusus — cacat yang melibatkan *kapan*, *di bawah cabang
keputusan mana*, dan *untuk pengamat mana*, alih-alih sekadar *apa*.
Keenam anti-pola MTAC (`AP-027` .. `AP-032`) berada di lapisan ini.

Halaman ini membahas primitif, lima pengamat kanonis, enam operator
Logika Arsitektural Modal (MAL), dan bagaimana gerbang audit
mengonsumsinya.

## 1. Mengapa lapisan temporal/modal? {#1-why-a-temporal-modal-layer}

Tiga kelas bug konkret yang tidak dapat ditangkap oleh pengetikan statis
murni:

### 1.1 Inkonsistensi temporal {#1-1-temporal-inconsistency}

Properti arsitektural sebuah cog gagal bertahan stabil di seluruh
titik waktu yang disampel. Apa yang berlaku pada `t₀` menyimpang pada
`t₁`.

Contoh: `temporal_samples` milik suatu cog mencatat `Foundation.Hott`
pada `TimePoint.Now` dan `Foundation.Cubical` pada
`TimePoint.Future(...)` tanpa jembatan fondasi yang eksplisit —
invarian `Always(FoundationStable)` gagal di sepanjang lintasan.

Ini adalah [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Kerapuhan kontrafaktual {#1-2-counterfactual-brittleness}

Sepasang keputusan kontrafaktual dideklarasikan tanpa invarian
stabilitas eksplisit (`stability_invariants: []`), atau suatu invarian
stabilitas hanya berlaku di satu cabang pertukaran (`HoldsBaseOnly` /
`HoldsAltOnly`).

Contoh: mengevaluasi pertukaran antara dua pilihan transpor atau
fondasi tanpa mendeklarasikan `ArchProposition` mana (seperti
`PublicApiUnchanged` atau `FoundationStable`) yang harus bertahan dari
pertukaran tersebut berarti mengklaim stabilitas dari ketiadaan bukti.

Ini adalah [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Pelanggaran properti universal {#1-3-universal-property-violation}

Klaim ketunggalan properti universal dibuat tanpa saksi ketunggalan
(`claimed_universal_property` disetel dengan `uniqueness_witness: None`).
Tanpa menunjukkan saksinya, cog tidak dapat berfungsi sebagai model
kanonis Yoneda.

Contoh: sebuah cog mengklaim jaminan ketunggalan properti universal
untuk suatu faktorisasi tanpa menyertakan pengenal `uniqueness_witness`
yang melepaskan kewajiban ketunggalan tersebut.

Ini adalah [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Himpunan primitif MTAC {#2-the-mtac-primitive-set}

Modul `core.architecture.mtac` Verum (mencerminkan
`verum_kernel::arch_mtac`) mendefinisikan tipe-tipe kanonis MTAC:

```verum
public type TimePoint is
    | Past(Int)              // Detik epoch-Unix (masa lalu konkret)
    | Now                    // Momen saat ini
    | Future(Int)            // Stempel waktu terproyeksi
    | Counterfactual(Text);  // Tag cabang sejarah-alternatif

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // jenis
    | PeerCog(Text)          // jalur_modul
    | Stakeholder(Text)      // peran
    | Auditor(Text)          // jenis_audit
    | Adversary(Text);       // model_ancaman

public type ArchProposition is
    | HasCapability(Text)    // tag_kapabilitas
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // jendela_detik

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` membentuk urutan parsial non-linear (bukan urutan total
ketat): `time_point_precedes` mengurutkan `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, sedangkan label `Counterfactual(branch)` yang
berbeda tidak dapat diperbandingkan
(`time_counterfactual_branches_isolated()`).

Di sisi kernel (`verum_kernel::arch_mtac`),
`ModalAssertion::Counterfactual` dan `ArchProposition::Custom`
menggunakan ruas struct bernama yang cocok dengan tag yang sama
(`"counterfactual"` dan `"custom"`), yang dikunci di kedua sisi oleh
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. Himpunan lima daftar pengamat {#3-the-five-roster-observer-set}

Lima jenis pengamat kanonis MTAC bersifat menyeluruh (*exhaustive*) dan
dikembalikan oleh `observer_full_canonical_roster()` (ukurannya dikunci
ke 5 oleh `observer_roster_size_invariant()`). Berdasarkan lema Yoneda
algoritmis yang diterapkan pada arsitektur, `ModuleShape` milik suatu
cog dikarakterisasi secara unik oleh proyeksinya ke kelima pengamat
(lihat `core.architecture.yoneda.ShapeObservation`):

| Pengamat | Tag | Permukaan proyeksi |
|----------|-----|--------------------|
| **`EndUser(kind)`** | `end_user` | Antarmuka publik: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Keanggotaan komposisi + kapabilitas batas (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Profil tingkat penerapan (*deployment*): `at_tier`, `foundation`, `lifecycle`, kapabilitas persistensi. |
| **`Auditor(audit_kind)`** | `auditor` | Proyeksi `ModuleShape` penuh (pengamat paling ketat). |
| **`Adversary(threat_model)`** | `adversary` | Permukaan serangan: `exposes` + kapabilitas jaringan keluar / eksekusi. |

Para pengamat ini *bukan* sistem izin waktu-jalan — mereka adalah
proyeksi funktor-terwakili (*representable-functor*) yang digunakan
untuk ekuivalensi Yoneda dan atribusi audit. Suatu pemfaktoran ulang
ekuivalen-Yoneda hanya ketika setiap pengamat dalam daftar 5-pengamat
penuh sepakat (penutupan `AT-3`
`kernel_arch_yoneda_canonical_roster_complete` menolak himpunan bagian
yang dikurasi).

Ketidakcocokan register pengamat dalam prosa kronik audit ditangkap
oleh [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
milik pita CVE-AH, yang terpicu ketika suatu peran pengamat menegaskan
klaim dalam register yang bertentangan (misalnya, pengamatan `EndUser`
membuat klaim dalam register auditor atau hukum arsitektural). Hal ini
berbeda dengan [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029),
yang terpicu pada pemfaktoran ulang arsitektural yang dideklarasikan
tanpa adjungsi inversnya.

## 4. Enam operator modal {#4-the-six-modal-operators}

Keenam operator `ModalAssertion` membentuk **Logika Arsitektural Modal
(MAL)** — menggabungkan dua operator modal S4/S5, tiga operator
temporal LTL, dan satu kondisional kontrafaktual:

| Operator | Notasi | Klasifikasi | Makna operasional |
|----------|--------|-------------|-------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` harus berlaku di setiap kemungkinan masa depan / cabang keputusan. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` berlaku di setidaknya satu kemungkinan masa depan / cabang keputusan. |
| `Eventually(A)` | `◇F A` | Temporal (`modal_is_temporal`) | `A` berlaku pada suatu `TimePoint` masa depan. |
| `Always(A)` | `□G A` | Temporal (`modal_is_temporal`) | `A` berlaku pada setiap `TimePoint` masa depan. |
| `Until(A, B)` | `A U B` | Temporal (`modal_is_temporal`) | `A` berlaku hingga `B` berlaku. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Kontrafaktual (bukan modal maupun temporal) | Jika `A` berlaku di bawah keputusan alternatif, `B` akan berlaku; menjembatani ke [mesin kontrafaktual](./counterfactual.md). |

Pengunci keabsahan (*soundness pin*) `modal_temporal_disjoint()`
memastikan bahwa `modal_is_modal` dan `modal_is_temporal` saling lepas
secara ketat di seluruh keenam varian, dengan `CounterfactualImpl`
menempati lengannya sendiri.

## 5. Konteks diagnostik {#5-the-diagnostic-context}

`verum_kernel::arch_anti_pattern::DiagnosticContext` milik kernel
membawa slot masukan MTAC yang dikonsumsi oleh pemeriksa fase-bundel:

| Ruas di `DiagnosticContext` | Tipe (kernel) | Apa yang dilacak |
|-----------------------------|---------------|------------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Bentuk tersampel lintas titik waktu untuk stabilitas temporal. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Pertukaran keputusan dan `stability_invariants` terdeklarasinya. |
| `refactorings_without_adjoint` | `Vec<String>` | Pemfaktoran ulang yang diklaim tanpa saksi adjungsi invers. |
| `claimed_universal_property` | `Option<String>` | Klaim ketunggalan properti universal yang melekat pada cog. |
| `uniqueness_witness` | `Option<String>` | Term saksi yang melepaskan `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Evolusi masa depan yang dideklarasikan beserta string pemicunya. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Penanda kesepakatan per pengamat untuk pemfaktoran ulang yang diklaim ekuivalen-Yoneda. |

Setiap anti-pola MTAC mengonsumsi slot khususnya sendiri, sedangkan
`AP-036` dalam pita CVE-AH mengonsumsi
`observer_role_register_mismatches`:

| Anti-pola | Ruas yang dikonsumsi |
|-----------|----------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjungsi — pemfaktoran ulang sebagai transformasi bertipe {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` adalah titik masuk menuju
[penganalisis adjungsi](./adjunctions.md), yang mengenali **empat
adjungsi arsitektural kanonis** (ditambah `CustomAdjunction(Text)`) dan
melaporkan manifes pelestarian/perolehannya:

- **Inline ⊣ Extract** (`InlineExtract`) — melipat modul/pembantu
  secara sebaris (adjungsi kiri) vs mengekstraknya ke cog-nya sendiri
  (adjungsi kanan).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — menjadikan
  antarmuka generik konkret (kiri) vs mengangkat antarmuka konkret ke
  generik (kanan).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — memecah satu cog
  menjadi sub-cog (kiri) vs menggabungkan sub-cog menjadi satu (kanan).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — memperketat invarian
  batas di `preserves` (kiri) vs melonggarkannya (kanan).

Untuk setiap pasangan yang dikenali, penganalisis memverifikasi simetri
cermin (`adjunction_witness_is_adjoint_of(f, g)`) dan memancarkan
**manifes pelestarian/perolehan** (`PreservedCoverage` dan
`GainedCoverage`). Kronik audit mengarsipkan manifes ini sehingga
sejarah evolusi arsitektural proyek itu sendiri dapat diaudit.

## 7. Pita anti-pola MTAC {#7-the-mtac-anti-pattern-band}

Keenam anti-pola MTAC (`AP-027` .. `AP-032`) seluruhnya terpicu pada
**fase bundel** — semuanya memerlukan sampel temporal multi-titik,
pasangan keputusan, saksi pemfaktoran ulang, atau proyeksi pengamat
yang dipasok lintas graf proyek, alih-alih satu AST modul statis
tunggal.

Ringkasannya:

- **AP-027 TemporalInconsistency** — fondasi menyimpang melintasi dua
  atau lebih titik waktu yang disampel dalam `temporal_samples` (galat).
- **AP-028 CounterfactualBrittleness** — sebuah `CounterfactualPair`
  mendeklarasikan daftar `stability_invariants` yang kosong (peringatan).
- **AP-029 MissedAdjoint** — suatu pemfaktoran ulang dideklarasikan
  tanpa pasangan adjungsi inversnya (peringatan).
- **AP-030 UniversalPropertyViolation** — klaim ketunggalan properti
  universal dibuat dengan `uniqueness_witness: None` (galat).
- **AP-031 PhantomEvolution** — suatu `ArchEvolution` terdeklarasi
  memiliki pemicu kosong atau `"never"` (peringatan).
- **AP-032 YonedaInequivalentRefactor** — pemfaktoran ulang yang
  diklaim ekuivalen-Yoneda mengubah setidaknya satu proyeksi pengamat di
  `yoneda_observer_diff` (galat).

Ketidakcocokan register-peran pengamat dalam prosa kronik audit
ditangkap oleh
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
milik pita CVE-AH, bukan oleh anti-pola MTAC.

Masing-masing dispesifikasikan secara lengkap dalam
[Anti-pola modal-temporal](./anti-patterns/mtac.md).

## 8. Contoh terapan — evolusi dan komitmen modal {#8-worked-example-evolution-and-modal-commitments}

Menggunakan tipe data `core.architecture.mtac` secara langsung dalam
kode Verum untuk mendeklarasikan keputusan rotasi kunci yang sudah
diputuskan, jalur evolusi yang dapat dibalik, dan pasangan stabilitas
kontrafaktual:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Apa yang diverifikasi pemeriksaan MTAC pada data ini:

- `trigger` tidak kosong dan bukan `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` tidak terpicu.
- `stability_invariants` tidak kosong (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` tidak
  terpicu.
- Kedua nilai `Decision` mengarah ke opsi terdeklarasi
  (`decision_is_resolved` mengembalikan `true`).

Pada tingkat atribut, `verum_kernel::arch_parse::parse_mtac_decision`
juga mengurai bentuk bantu `@mtac_decision(...)` menggunakan nama varian
tanpa parameter (`TimePoint.Now`, salah satu dari lima nama `Observer`,
`ArchProposition.FoundationStable` / `PublicApiUnchanged`, dan salah
satu dari enam modalitas MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Mengapa MTAC adalah bagian dari ATS-V, bukan sistem properti {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Pertanyaan yang wajar: *mengapa MTAC bersifat arsitektural alih-alih
per-fungsi?* Dua alasan:

1. **Granularitas.** MTAC melacak keputusan dan jalur evolusi di
   sepanjang *masa hidup proyek* — keputusan fondasi atau komposisi yang
   dibuat pada v1.0 mungkin masih menjadi penopang utama pada v3.5.
   Anotasi modal per-fungsi akan melipatgandakan beban anotasi tanpa
   menambah ketepatan.
2. **Proyeksi pengamat.** Daftar lima-pengamat kanonis (`EndUser`,
   `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) memproyeksikan
   `ModuleShape` milik suatu cog (`exposes`, `requires`, `foundation`,
   `at_tier`, `lifecycle`, `composes_with`). Proyeksi-proyeksi tersebut
   pada dasarnya berada di tingkat cog dan tingkat korpus.

Oleh karena itu MTAC berada di permukaan arsitektural, tempat keputusan,
evolusi, dan ekuivalensi pengamat diperiksa atas bentuk (*shape*) dan
dicatat dalam kronik audit.

## 10. Referensi silang {#10-cross-references}

- [Anti-pola MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Penalaran kontrafaktual](./counterfactual.md) — mesin yang
  mengevaluasi `CounterfactualPair` dan `InvariantStatus`.
- [Adjungsi](./adjunctions.md) — empat adjungsi arsitektural kanonis.
- [Protokol audit](./audit-protocol.md) — gerbang
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) yang
  mengonsumsi primitif MTAC.
- [Operasionalisasi](./operationalisation.md) — pembantu MTAC data-murni
  dan pengunci keabsahan dalam `core.architecture.mtac`.
- [Tiga sumbu ortogonal](./orthogonality.md) — mengapa MTAC bersifat
  arsitektural, bukan per-fungsi.
