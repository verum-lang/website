---
sidebar_position: 10
title: "Corpus — primitif lintas-cog"
description: "Sisi korpus ATS-V: varian CorpusInvariant, deklarasi @arch_corpus, penelusur sejawat transitif (AP-019 / AP-024), dan jembatan lintas-foundation. Primitif arsitektural yang berada satu tingkat di atas Shape per-cog."
slug: "/id/docs/architecture-types/primitives/corpus"
locale: "id"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — primitif lintas-cog {#corpus-cross-cog-primitives}

Kedelapan primitif per-cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
mendeskripsikan intensi arsitektural *satu cog*. Sebagian cacat
arsitektural tidak bersifat per-cog: cacat tersebut baru tampak ketika
dua cog atau lebih berkomposisi. **Primitif korpus** adalah mesin untuk
pemeriksaan lintas-cog tersebut.

Halaman ini melengkapi katalog primitif. Jika primitif per-cog menjawab
"seperti apa cog *ini*?", primitif korpus menjawab "seperti apa *seluruh
graf cog* secara bersama-sama?"

## 1. Mengapa primitif terpisah {#1-why-a-separate-primitive}

Pemeriksaan `@arch_module(...)` per-cog berjalan selama kompilasi cog itu
sendiri — disiplin capability, integritas lifecycle, dan katalog 46 pola
(`AP-001`..`AP-046`) cacat arsitektural. Namun sebuah cog tidak dapat,
dengan sendirinya, mengetahui hal-hal seperti:

- Apakah rantai `composes_with`-nya membentuk siklus multi-lompatan.
- Apakah foundation yang diklaimnya *konsisten* dengan setiap cog yang
  dijangkaunya secara transitif.
- Apakah capability yang berada di `requires`-nya *diekspos* oleh suatu
  cog lain di tempat lain dalam korpus (atau terdaftar sebagai eksternal).
- Apakah suatu cog dua lompatan atau lebih jauhnya mengalami regresi
  lifecycle di bawah peringkat yang diklaim cog ini.

Masing-masing dari hal tersebut adalah properti emergen dari keseluruhan
graf komposisi. ATS-V memodelkannya dengan skema atribut `@arch_corpus(...)`
dan `verum_kernel::arch_corpus::verify_corpus` (dijalankan oleh pengujian
kernel dan `verum audit --arch-discharges` melalui `arch_probe`), di samping
penelusur CLI seluruh korpus `verum audit --arch-corpus`. (Saat ini
`parse_arch_corpus` belum memiliki pemanggil kompilator/CLI, dan
`verum audit --arch-corpus` menjalankan mesin anti-pola per-cog pada
modul beranotasi alih-alih memanggil `verify_corpus` secara langsung.)
Permukaan sisi Verum berada di
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
implementasi sisi kernel berada di
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Empat invarian korpus kanonik {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Ukuran daftar ditetapkan tepat pada **4** (ditegakkan oleh
`corpus_invariant_roster_size_invariant()` di sisi Verum dan
`architectural_pin_4_invariants_in_canonical_list` di kernel; lihat
[cross-side-pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Penutupan transitif dari sisi `composes_with` adalah DAG. Hal ini
bersifat per-korpus alih-alih per-cog karena deteksi siklus memerlukan
graf lengkap: deklarasi lokal cog `A` bahwa ia berkomposisi dengan `B`
tidak membawa informasi mengenai apakah `B` (atau penutupan transitif
`B`) mencapai `A`.

Kernel menjalankan deteksi siklus depth-first (`check_no_circular_dependencies`)
atas graf `composes_with` mulai dari setiap cog dan melaporkan
`CorpusViolation` yang mencantumkan setiap cog yang berpartisipasi dalam
siklus di `affected_cogs` (mencakup baik loop-diri langsung maupun
cincin multi-lompatan).

**Catatan**: cacat per-cog [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
memeriksa partisipasi siklus untuk satu cog terhadap `composes_graph`
yang diberikan; `NoCircularDependencies` mengagregasi semua cog siklik
di seluruh korpus ke dalam satu laporan tingkat korpus.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Setiap pasangan cog `(A, B)` dalam korpus harus menempati foundation yang
kompatibel:

- Jika `A.foundation == B.foundation`, pasangan tersebut konsisten secara trivial.
- Jika `A.foundation` tercakup langsung oleh `B.foundation` (atau
  sebaliknya) di bawah inklusi kanonik `Mltt → Cic` dan `Hott → Cubical`,
  pasangan tersebut konsisten tanpa jembatan.
- Jika tidak, `check_foundation_consistency` melaporkan `CorpusViolation`
  (fungsi ini memeriksa kesamaan dan subsumsi langsung di seluruh shape
  korpus tanpa berkonsultasi dengan `foundation_bridges` atau penanda
  `@framework(...)`; jembatan eksplisit mendokumentasikan batas tersebut
  untuk audit manusia dan audit aksioma kerangka kerja).

Tanpa jembatan, penyempurnaan yang valid di foundation `A` dapat
dievaluasi secara tidak kompatibel di `B`. Ketidakcocokan sejawat
langsung memicu [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
rantai multi-lompatan memicu
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
melalui penelusur sejawat transitif (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Tidak ada cog dalam korpus yang boleh mendeklarasikan
`stratum: MsfsStratum.LAbs`. `LAbs` adalah batas absolut kosong yang
dikesampingkan oleh AFN-T α (Teorema MSFS 5.1) — tidak pernah dapat
diklaim oleh cog produktif. Cacat per-cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
menangkap deklarasi lokal; `NoLAbsClaim` adalah cerminan jaring pengaman
gerbang korpusnya di seluruh cog dalam registri.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Untuk setiap cog `A` dalam korpus, setiap entri dari `A.requires`
harus memenuhi setidaknya salah satu dari:

- Suatu cog `B` dalam korpus mengekspos capability yang cocok
  (`B.exposes` memuatnya).
- Capability tersebut adalah capability kustom yang tag-nya muncul dalam
  ontologi capability kanonik dasar
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 entri dasar: `logger`, `metrics`,
  `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`, dengan `config_admin` dan `kernel_intrinsic`
  menetapkan `transfers_privilege: true`).

Tanpa penutupan, korpus memiliki *persyaratan yang tidak terpenuhi* —
sebuah cog meminta capability yang tidak diekspos oleh cog sejawat mana
pun dan tidak terdaftar sebagai eksternal dalam ontologi dasar.

## 3. Tipe diagnostik terstruktur {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Di sisi kernel Rust (`verum_kernel::arch_corpus::CorpusViolation`),
bidang pertama bernama `invariant: CorpusInvariant`. `CorpusReport`
adalah hasil agregat. Daftar `violations` yang kosong berarti korpus
lolos keempat invarian:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Pembantu data murni pendamping dalam `core.architecture.corpus` meliputi
`corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
dan `corpus_report_empty`. Di CLI, `verum audit --arch-corpus`
menjalankan analisis lintas-cog seluruh korpus dan keluar dengan kode
bukan nol ketika pelanggaran ditemukan.

## 4. Anotasi — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Jika `@arch_module(...)` menganotasi satu cog, `@arch_corpus(...)`
adalah skema atribut tingkat akar untuk biner atau pustaka multi-cog.
Pengurai kernel (`verum_kernel::arch_parse::parse_arch_corpus` —
saat ini dijalankan oleh pengujian unit kernel dan belum dihubungkan ke
kompilator atau penggerak CLI) menguraikan dua bidang bernama opsional ke
dalam `verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` yang memilih invarian mana
  yang diperiksa (menghilangkannya atau memberikan `[]` secara bawaan
  memilih keempat invarian dasar).
- **`foundation_bridges`** — daftar tupel dua elemen `(peer_cog,
  framework_corpus_label)` yang mengotorisasi komposisi lintas-foundation
  untuk sejawat yang disebutkan.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Memberikan nama bidang yang tidak dikenali ke `@arch_corpus(...)`
menghasilkan `ArchParseError.UnknownField`. Ketika `invariants`
dihilangkan, daftar lengkap 4 invarian kanonik berlaku secara bawaan.

## 5. Penelusur sejawat transitif (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Dua anti-pola dalam katalog 46 pola melakukan analisis korpus
**multi-lompatan** — keduanya terpicu ketika rantai `composes_with`
dengan panjang `≥ 2` mencapai suatu cog yang melanggar predikat,
melengkapi pemeriksaan satu lompatan `AP-005` dan `AP-009`:

| Anti-pola | Predikat (kedalaman ≥ 2) | Penyelesai |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` dan tidak satu pun mencakup yang lain secara langsung | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` di sepanjang rantai | `resolve_transitive_lifecycle_regressions` |

Primitif teori graf bersama berada di
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
sebagai penelusur depth-first yang mengekspos `for_each_transitive_peer`:

| Parameter | Peran |
|-----------|-------|
| `start`    | Nama cog awal (`&str`). |
| `registry` | Registri shape cog (`&BTreeMap<String, Shape>`), dikunci menurut nama. |
| `visit`    | Callback yang dipanggil satu kali per sejawat yang dapat dijangkau, mengembalikan `ControlFlow<()>`. |

Penelusur memancarkan `PeerVisit { path, shape }` untuk setiap cog yang
dapat dijangkau pada kedalaman `≥ 1` (`start` sendiri tidak dipancarkan),
dengan `path` mencatat rantai dari `start` hingga cog yang dikunjungi
secara inklusif. Penyelesai per-AP menyaring berdasarkan
`visit.depth() >= 2` (setara dengan `path.len() >= 3`, karena kedalaman
1 sudah dicakup oleh `AP-005` dan `AP-009`).

### 5.1 Mengapa penelusur bersama {#5-1-why-a-shared-walker}

Mengonsolidasikan penelusuran DFS, deduplikasi siklus, dan pembatasan
kedalaman ke dalam satu modul kernel mencegah penyimpangan antar
pemeriksaan multi-lompatan:

- **Semantik siklus yang konsisten** — setiap pemeriksa transitif
  berbagi deduplikasi himpunan-dikunjungi yang sama.
- **Batas kedalaman bersama** — satu konstanta `MAX_TRANSITIVE_DEPTH`
  membatasi semua penelusuran transitif.
- **Titik guna ulang tunggal** — pemeriksaan multi-lompatan tambahan
  (seperti analisis multi-lompatan `AP-022 CapabilityLaundering`) dibangun
  di atas `for_each_transitive_peer` alih-alih menggandakan logika DFS.

### 5.2 Pencegahan siklus {#5-2-cycle-prevention}

Graf `composes_with` seharusnya asiklik (`AP-003` dan
`NoCircularDependencies` menegakkan asiklisitas). Penelusur tetap
bertahan terhadap siklus ketika `AP-003` belum terpicu atau registri
terisi sebagian: setiap nama cog yang dikunjungi dicatat dalam
`BTreeSet<String>`, dan mengunjungi ulang cog yang sudah terlihat akan
memutus jalur tersebut.

### 5.3 Batas kedalaman {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` menjepit kedalaman rekursi pada graf
adversarial atau degeneratif. Ketika `path.len() >= MAX_TRANSITIVE_DEPTH`,
penelusur berhenti turun lebih jauh di sepanjang cabang tersebut dan
melanjutkan sisa penelusuran tanpa memancarkan kunjungan yang lebih dalam.

## 6. Jembatan lintas-foundation — `@framework(...)` {#6-cross-foundation-bridges-framework}

Ketika suatu korpus mencampur foundation yang tidak berada dalam relasi
subsumsi kanonik (misalnya `Foundation.ZfcTwoInacc` dan
`Foundation.Cic`), rujukan jembatan dicatat pada deklarasi penjembatan
dengan `@framework(bridge_corpus, "...")`, sementara transisi
lintas-tingkat menggunakan atribut khusus `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Atribut / ragam | Melepaskan / menandai | Catatan |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Rujukan jembatan foundation | Dienumerasi oleh `verum audit --framework-axioms`; menyebutkan fungtor interpretasi yang dirujuk tanpa membuktikannya ulang di dalam kernel (tidak menekan `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Daftar jembatan `(peer_cog, corpus_label)` tingkat korpus | Diuraikan oleh `verum_kernel::arch_parse::parse_arch_corpus` (diuji unit kernel; belum dihubungkan ke pemeriksaan kompilator/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Anotasi pemanggilan lintas-tingkat | Diuraikan oleh `verum_kernel::arch_parse::parse_bridge_tier` (belum dikonsultasikan oleh `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Rujukan pelepasan kernel ATS-V | Mendokumentasikan kontrak pelepasan sisi kernel |

Penanda `@framework(...)` mencatat batas tepercaya secara transparan
sehingga auditor (atau artefak bukti eksternal di bawah
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
dapat meninjau setiap komitmen lintas-foundation melalui
`verum audit --framework-axioms` dan `verum audit --foundation-profiles`.

## 7. Disiplin per-cog yang menutup korpus {#7-per-cog-discipline-that-closes-the-corpus}

Beberapa anotasi ATS-V per-cog bersifat penopang beban bagi pemeriksaan
korpus meskipun mendeklarasikan fakta per-cog:

| Deklarasi per-cog | Penutupan korpus yang mengonsumsinya |
|---|---|
| `composes_with: [...]` | Sisi graf `NoCircularDependencies` + penelusur sejawat transitif |
| `foundation: F` | Pemeriksaan berpasangan `FoundationConsistency` + `AP-019` |
| `stratum: S` | Penyaring `NoLAbsClaim` (menolak `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Pemasangan produsen/konsumen `CapabilityClosure` |
| `lifecycle: L` | Analisis rantai regresi lifecycle transitif `AP-024` |

Inilah daya ungkit ATS-V: setiap klaim per-cog masuk secara langsung ke
dalam invarian tingkat korpus. Masing-masing cog hanya mendeklarasikan
`ModuleShape` lokalnya; pemeriksa korpus menurunkan properti lintas-cog
dari registri.

## 8. Komposisi dengan @arch_module {#8-composition-with-archmodule}

Setiap cog dalam korpus multi-cog mendeklarasikan intensi per-cog-nya
melalui `@arch_module(...)`; akar korpus mendeklarasikan disiplin
lintas-cog melalui `@arch_corpus(...)`. Keduanya berkomposisi *melalui
agregasi*:

```verum
// per-cog (setiap cog dalam korpus memilikinya)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// akar korpus (satu per biner/pustaka)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Selama kompilasi, fase ATS-V menjalankan
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` per modul,
menghasilkan diagnostik `AntiPatternViolation` yang membawa kode stabil
`ATS-V-AP-NNN`. Pada tingkat korpus kernel,
`verum_kernel::arch_corpus::verify_corpus(...)` (dijalankan oleh
`arch_probe` di bawah `verum audit --arch-discharges` dan pengujian unit
kernel) mengevaluasi keempat pemeriksaan `CorpusInvariant` atas registri
shape dan memancarkan rekaman `CorpusViolation` terstruktur yang membawa
tag invarian (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"`, atau `"capability_closure"`).

## 9. Integrasi bundel audit {#9-audit-bundle-integration}

Baik pemeriksaan per-cog maupun lintas-cog muncul melalui `verum audit`:

- **`verum audit --arch-corpus`** menelusuri setiap berkas `.vr` yang
  dianotasi, mengagregasi sisi `mount` yang terselesaikan ke dalam
  `composes_graph`, menjalankan pemeriksa anti-pola dengan sejawat yang
  terpasang, tier/foundation/lifecycle sejawat, serta resolusi sejawat
  transitif (tidak memanggil `verify_corpus` atau mengisi bidang
  penelusuran-badan yang belum dihubungkan), dan menulis
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** mengirimkan 20 intrinsik pelepasan
  kernel ATS-V (termasuk `kernel_arch_corpus_verify`, yang menjalankan
  `verify_corpus` melalui `arch_probe`) dan menulis
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** menjalankan rangkaian gerbang audit dan
  mencatat diagnostik terikat-eksekusi di
  `target/audit-reports/bundle.json`.

`CorpusReport` yang bersih (`corpus_report_is_load_bearing(r) == true`)
dan nol pelanggaran dalam `verum audit --arch-corpus` menetapkan
properti arsitektural lintas-cog yang diperiksa.

## 10. Aplikasi diri — korpus mengetik dirinya sendiri {#10-self-application-the-corpus-types-itself}

Cog `core.architecture.corpus` *itu sendiri* mendeklarasikan
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Korpus yang
menyertakan pemeriksa korpus diperiksa oleh pemeriksa korpus. Ini adalah
disiplin [aplikasi diri](../self-application.md): ATS-V mengetik
implementasinya sendiri dengan mesin yang sama dengan yang ia tawarkan
kepada kode pengguna. Keempat invarian kanonik berlaku untuk
`core.architecture.corpus` sama seperti untuk cog pengguna mana pun:

- **`NoCircularDependencies`** — `core.architecture.corpus` tidak
  berkomposisi dengan apa pun yang mengimpor ulang dirinya secara
  transitif.
- **`FoundationConsistency`** — setiap sejawat transitif dari
  `core.architecture.corpus` menggunakan `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` mendeklarasikan `LFnd`,
  bukan `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` tidak memerlukan
  capability yang tidak diproduksi.

## 11. Referensi silang {#11-cross-reference}

- [Ikhtisar katalog anti-pola](../anti-patterns/overview.md)
- [Primitif Capability — ontologi AT-1](./capability.md)
- [Pengujian pin lintas-sisi](../cross-side-pin.md)
- [Permukaan operasionalisasi](../operationalisation.md)
- [Aplikasi diri](../self-application.md)
- [Pemodelan ancaman adversarial](../red-team.md)
